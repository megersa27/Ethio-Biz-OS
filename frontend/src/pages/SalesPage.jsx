import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDollarSign,
  History,
  Plus,
  RefreshCw,
  ShoppingCart,
  Trash2,
  Wallet,
} from 'lucide-react';

import {
  createCustomer,
  createSale,
  getCustomers,
  getProducts,
  getSales,
  isTransientRequestError,
  registerSaleUnit,
  recordSalePayment,
} from '../services/api.js';

import { formatMinor, parseMoneyToMinor } from '../utils/currency.js';
import { groupSalesByDay } from '../utils/salesHistory.js';
import { useAutoDismissNotice } from '../utils/useAutoDismissNotice.js';
import './SalesPage.css';

const paymentMethods = [
  { value: 'cash', label: 'Cash' },
  { value: 'mobile_money', label: 'Mobile money' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'other', label: 'Other' },
];

const SALES_CACHE_KEY = 'ethioBiz.sales.cache';
const SALES_TODAY_CACHE_KEY = 'ethioBiz.sales.today.cache';

function readStoredJson(key, fallback) {
  try {
    const value = sessionStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function writeStoredJson(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage write issues
  }
}

const moneyToMinor = parseMoneyToMinor;

const hasWholeNumberInput = (value) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) && Number.isInteger(numeric) && numeric > 0;
};

const normalizePhone = (value) => String(value ?? '').replace(/\D/g, '').slice(0, 10);

const validateCustomerInfo = (name, phone, paymentMode, paidAmount, t) => {
  const cleanName = String(name ?? '').trim();
  const cleanPhone = normalizePhone(phone);

  if (cleanName.length < 2 || !/^[\p{L}\p{N}\s'’\-\.]+$/u.test(cleanName)) {
    return t('sales.customerInfoRequired');
  }

  if (!/^\d{10}$/.test(cleanPhone)) {
    return t('sales.phoneMustBeTenDigits');
  }

  if (paymentMode === 'partial' && !hasWholeNumberInput(paidAmount)) {
    return t('sales.partialAmountRequired');
  }

  return '';
};

const formatDate = (value) => {
  if (!value) return '—';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleString('en-ET', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
};

function getPaymentStatus(sale) {
  if (!sale || sale.saleStatus === 'CANCELLED') {
    return 'cancelled';
  }

  const paymentStatus = String(sale.paymentStatus || '').toUpperCase();
  const paidAmountMinor = Number(sale.paidAmountMinor || 0);
  const balanceDueMinor = Number(sale.balanceDueMinor || 0);
  const totalAmountMinor = Number(sale.totalAmountMinor || 0);

  if (paymentStatus === 'PAID' || (
    totalAmountMinor > 0 && paidAmountMinor >= totalAmountMinor
  )) {
    return 'paid';
  }

  if (paymentStatus === 'PARTIAL' || (
    paidAmountMinor > 0 && balanceDueMinor > 0
  )) {
    return 'partial';
  }

  if (paymentStatus === 'UNPAID' || paidAmountMinor === 0) {
    return 'unpaid';
  }

  return 'unpaid';
}

function getPaymentLabel(sale, t) {
  switch (getPaymentStatus(sale)) {
    case 'paid':
      return t('sales.statusPaid');
    case 'partial':
      return t('sales.statusPartial');
    case 'cancelled':
      return t('sales.statusCancelled');
    default:
      return t('sales.statusUnpaid');
  }
}


function ethiopiaDateKey(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(value));

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function loadTodaysSales(token) {
  const today = ethiopiaDateKey();
  const [year, month, day] = today.split('-').map(Number);
  const yesterday = new Date(Date.UTC(year, month - 1, day - 1))
    .toISOString().slice(0, 10);

  // Fetch a broad UTC range, then retain only sales created on today's
  // Ethiopian calendar date.
  const filters = { startDate: yesterday, endDate: today };
  const first = await getSales(token, {
    ...filters,
    page: 1,
    limit: 100,
  });

  const rows = [...(first.sales || [])];
  const totalPages = Number(first.pagination?.totalPages || 1);

  for (let page = 2; page <= totalPages; page += 1) {
    const result = await getSales(token, {
      ...filters,
      page,
      limit: 100,
    });
    rows.push(...(result.sales || []));
  }

  return rows.filter((sale) =>
    sale.saleStatus !== 'CANCELLED' &&
    sale.createdAt &&
    ethiopiaDateKey(sale.createdAt) === today
  );
}

function getAvailableSaleUnits(product) {
  if (!product) return [];

  const baseUnit = String(product.unit || '').trim();
  const registeredUnits = (product.units || [])
    .map((unit) => String(unit?.name || '').trim())
    .filter(Boolean);

  return Array.from(new Set([baseUnit, ...registeredUnits, 'other'].filter(Boolean)));
}

export default function SalesPage({ token, setActivePage }) {
  const { t } = useTranslation();
  const [products, setProducts] = useState(() => readStoredJson('ethioBiz.sales.products', []));
  const [customers, setCustomers] = useState(() => readStoredJson('ethioBiz.sales.customers', []));
  const [sales, setSales] = useState(() => readStoredJson(SALES_CACHE_KEY, []));
  const [todaySales, setTodaySales] = useState(() => readStoredJson(SALES_TODAY_CACHE_KEY, []));
  const [pagination, setPagination] = useState(null);
  const [historyPage, setHistoryPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useAutoDismissNotice(notice, setNotice);

  const [items, setItems] = useState([
    { productId: '', productSearch: '', unitName: '', newUnitName: '', referenceUnitName: '', referenceQuantity: '1', newUnitQuantity: '', quantity: '' },
  ]);
  const [openProductIndex, setOpenProductIndex] = useState(null);
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [customerCreateError, setCustomerCreateError] = useState('');

  const [customerId, setCustomerId] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('full');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [notes, setNotes] = useState('');

  const [paymentSale, setPaymentSale] = useState(null);
  const [additionalPayment, setAdditionalPayment] = useState('');
  const [additionalPaymentMethod, setAdditionalPaymentMethod] =
    useState('cash');
  const [additionalReference, setAdditionalReference] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadSalesData() {
      const cachedSales = readStoredJson(SALES_CACHE_KEY, null);
      const cachedTodaySales = readStoredJson(SALES_TODAY_CACHE_KEY, null);
      const cachedProducts = readStoredJson('ethioBiz.sales.products', null);
      const cachedCustomers = readStoredJson('ethioBiz.sales.customers', null);

      const hasCachedData = [
        cachedSales,
        cachedTodaySales,
        cachedProducts,
        cachedCustomers,
      ].some((value) => Array.isArray(value) ? value.length > 0 : Boolean(value));

      if (hasCachedData) {
        setProducts(Array.isArray(cachedProducts) ? cachedProducts : []);
        setCustomers(Array.isArray(cachedCustomers) ? cachedCustomers : []);
        setSales(Array.isArray(cachedSales) ? cachedSales : []);
        setTodaySales(Array.isArray(cachedTodaySales) ? cachedTodaySales : []);
        setLoading(false);
      } else {
        setLoading(true);
      }

      setPageError('');

      try {
        const [productResult, customerResult, salesResult, todaySalesRows] =
          await Promise.all([
            getProducts(token),
            getCustomers(token),
            getSales(token, { page: historyPage, limit: 20 }),
            loadTodaysSales(token),
          ]);

        if (cancelled) return;

        const productRows = productResult.products || [];
        const nextCustomers = customerResult.customers || [];
        const nextSales = salesResult.sales || [];

        writeStoredJson('ethioBiz.sales.products', productRows);
        writeStoredJson('ethioBiz.sales.customers', nextCustomers);
        writeStoredJson(SALES_CACHE_KEY, nextSales);
        writeStoredJson(SALES_TODAY_CACHE_KEY, todaySalesRows);

        setProducts(productRows);
        setCustomers(nextCustomers);
        setSales(nextSales);
        setTodaySales(todaySalesRows);
        setPagination(salesResult.pagination || null);

        setItems((current) =>
          current.map((item) => {
            const selectedProduct = productRows.find(
              (product) => String(product._id) === item.productId
            );

            if (!selectedProduct) {
              return {
                ...item,
                productId: '',
                productSearch: '',
                quantity: item.productId ? '' : item.quantity,
              };
            }

            return {
              ...item,
              productSearch: selectedProduct.name,
              unitName: getAvailableSaleUnits(selectedProduct).includes(item.unitName)
                ? item.unitName
                : (selectedProduct.unit || ''),
            };
          })
        );
      } catch (error) {
        if (!cancelled) {
          const message = error?.message || t('sales.errLoad');

          if (isTransientRequestError(message)) {
            setPageError('');
            setNotice('');
            return;
          }

          setPageError(message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadSalesData();

    return () => {
      cancelled = true;
    };
  }, [token, reloadKey, historyPage, t]);

  const totalAmountMinor = useMemo(
    () =>
      items.reduce((sum, item) => {
        const product = products.find(
          (row) => String(row._id) === item.productId
        );
        const quantity = Number(item.quantity);

        if (
          !product ||
          !Number.isFinite(quantity) ||
          quantity <= 0
        ) {
          return sum;
        }

        if (item.unitName === 'other') {
          const referenceUnit = (product.units || []).find(
            (unit) => unit.name === (item.referenceUnitName || product.unit)
          );
          const referencePriceMinor = referenceUnit?.sellingPriceMinor ?? product.sellingPriceMinor;
          const referenceQuantity = Number(item.referenceQuantity);
          const newUnitQuantity = Number(item.newUnitQuantity);

          if (Number.isFinite(referenceQuantity) && referenceQuantity > 0 &&
              Number.isFinite(newUnitQuantity) && newUnitQuantity > 0) {
            const customPriceMinor = Math.round(referencePriceMinor * referenceQuantity / newUnitQuantity);
            return sum + Math.round(customPriceMinor * quantity);
          }
        }

        const selectedUnit = (product.units || []).find((unit) => unit.name === item.unitName);
        const sellingPriceMinor = selectedUnit?.sellingPriceMinor ?? product.sellingPriceMinor;

        return sum + Math.round(Number(sellingPriceMinor || 0) * quantity);
      }, 0),
    [items, products]
  );

  const productTypesSoldToday = useMemo(() => {
    const uniqueNames = new Set();

    todaySales.forEach((sale) => {
      if (!Array.isArray(sale.items)) return;

      sale.items.forEach((item) => {
        const name = item.productName || item.productId;
        if (name) uniqueNames.add(String(name));
      });
    });

    return uniqueNames.size;
  }, [todaySales]);

  const totalOutstandingMinor = todaySales.reduce(
    (sum, sale) =>
      sale.saleStatus === 'CANCELLED'
        ? sum
        : sum + Number(sale.balanceDueMinor || 0),
    0
  );

  const totalCollectedOnPageMinor = todaySales.reduce(
    (sum, sale) => sum + Number(sale.paidAmountMinor || 0),
    0
  );

  function matchProductByName(name, excludeProductIds = []) {
    const query = String(name || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

    if (!query) return null;

    const excluded = new Set(excludeProductIds.map((id) => String(id)));
    const matches = products.filter((product) => {
      if (excluded.has(String(product._id))) return false;
      return String(product.name || '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLocaleLowerCase() === query;
    });

    return matches.length === 1 ? matches[0] : null;
  }

  function updateItem(index, field, value) {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [field]: value }
          : item
      )
    );
  }

  function handleProductSearchChange(index, value) {
    setItems((current) => {
      const excluded = current
        .filter((_, itemIndex) => itemIndex !== index)
        .map((item) => item.productId)
        .filter(Boolean);
      const match = matchProductByName(value, excluded);

      return current.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              productSearch: value,
              productId: match ? String(match._id) : '',
              unitName: match ? (match.unit || '') : '',
              quantity: '',
              newUnitName: '',
              referenceUnitName: match ? match.unit || '' : '',
              referenceQuantity: '1',
              newUnitQuantity: '',
            }
          : item
      );
    });
    setOpenProductIndex(index);
  }

  function chooseProduct(index, product) {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              productId: String(product._id),
              productSearch: product.name,
              quantity: '',
              unitName: product.unit,
              newUnitName: '',
              referenceUnitName: product.unit,
              referenceQuantity: '1',
              newUnitQuantity: '',
            }
          : item
      )
    );
    setOpenProductIndex(null);
  }
  function addItem() {
    setItems((current) => [
      ...current,
      { productId: '', productSearch: '', unitName: '', newUnitName: '', referenceUnitName: '', referenceQuantity: '1', newUnitQuantity: '', quantity: '' },
    ]);
  }

  function removeItem(index) {
    setItems((current) => {
      const remaining = current.filter(
        (_, itemIndex) => itemIndex !== index
      );

      return remaining.length
        ? remaining
        : [{ productId: '', productSearch: '', unitName: '', newUnitName: '', referenceUnitName: '', referenceQuantity: '1', newUnitQuantity: '', quantity: '' }];
    });
  }

  function resetSaleForm() {
    setItems([
      { productId: '', productSearch: '', unitName: '', newUnitName: '', referenceUnitName: '', referenceQuantity: '1', newUnitQuantity: '', quantity: '' },
    ]);
    setCustomerId('');
    setNewCustomerOpen(false);
    setNewCustomerName('');
    setNewCustomerPhone('');
    setCustomerCreateError('');

    setOpenProductIndex(null);
    setPaymentMode('full');
    setPaidAmount('');
    setPaymentMethod('cash');
    setNotes('');
  }

  async function handleQuickCustomerCreate() {
    setCustomerCreateError('');

    const name = newCustomerName.trim();
    const phone = normalizePhone(newCustomerPhone);
    const customerValidationError = validateCustomerInfo(name, phone, paymentMode, paidAmount, t);

    if (customerValidationError) {
      setCustomerCreateError(customerValidationError);
      return;
    }

    const existing = customers.find(
      (customer) =>
        String(customer.name || '').trim().toLowerCase() === name.toLowerCase() &&
        String(customer.phone || '').trim() === phone
    );

    if (existing) {
      setCustomerId(String(existing._id));
      setNewCustomerOpen(false);
      setNewCustomerName('');
      setNewCustomerPhone('');
      setNotice(t('sales.customerAlreadyExists'));
      return;
    }

    setCreatingCustomer(true);

    try {
      const result = await createCustomer(token, { name, phone });

      const refreshed = await getCustomers(token);
      const rows = refreshed.customers || [];
      setCustomers(rows);

      const returnedCustomer =
        result?.customer ||
        result?.data?.customer ||
        result?.data ||
        result;

      const savedCustomer = rows.find(
        (customer) =>
          String(customer._id) ===
          String(returnedCustomer?._id || returnedCustomer?.id || '')
      ) || [...rows].reverse().find(
        (customer) =>
          String(customer.name || '').trim().toLowerCase() === name.toLowerCase() &&
          String(customer.phone || '').trim() === phone
      );

      if (!savedCustomer) {
        throw new Error(t('sales.customerReloadError'));
      }

      setCustomerId(String(savedCustomer._id));
      setNewCustomerOpen(false);
      setNewCustomerName('');
      setNewCustomerPhone('');
      setNotice(t('sales.customerSaved'));
    } catch (error) {
      setCustomerCreateError(
        error.message || t('sales.customerCreateError')
      );
    } finally {
      setCreatingCustomer(false);
    }
  }

  async function handleSaveUnitRelationship() {
    setFormError('');
    setNotice('');

    const itemIndex = items.findIndex((item) => item.unitName === 'other');
    if (itemIndex < 0) return;

    const item = items[itemIndex];
    const product = products.find((row) => String(row._id) === item.productId);
    if (!product) {
      setFormError(t('sales.errProductNotFound'));
      return;
    }

    const name = String(item.newUnitName || '').trim();
    const referenceUnitName = String(item.referenceUnitName || product.unit).trim();
    const referenceQuantity = Number(item.referenceQuantity);
    const newUnitQuantity = Number(item.newUnitQuantity);

    if (!name || name.length > 50 || name.toLowerCase() === 'other') {
      setFormError('Enter a valid new unit name (up to 50 characters).');
      return;
    }
    if ([product.unit, ...(product.units || []).map((unit) => unit.name)]
      .some((unitName) => String(unitName).trim().toLowerCase() === name.toLowerCase())) {
      setFormError('This unit is already registered for the selected product.');
      return;
    }
    if (!Number.isFinite(referenceQuantity) || referenceQuantity <= 0 ||
        !Number.isFinite(newUnitQuantity) || newUnitQuantity <= 0) {
      setFormError('Enter valid quantities for the unit relationship.');
      return;
    }

    setSaving(true);
    try {
      const result = await registerSaleUnit(token, product._id, {
        name,
        referenceUnitName,
        referenceQuantity,
        newUnitQuantity,
      });
      const updatedProduct = result.product;
      if (!updatedProduct) throw new Error('The saved product could not be loaded.');

      const updatedProducts = products.map((row) =>
        String(row._id) === String(updatedProduct._id) ? updatedProduct : row
      );
      setProducts(updatedProducts);
      writeStoredJson('ethioBiz.sales.products', updatedProducts);
      setItems((current) => current.map((row, index) =>
        index === itemIndex
          ? {
              ...row,
              unitName: name,
              newUnitName: '',
              referenceUnitName: updatedProduct.unit,
              referenceQuantity: '1',
              newUnitQuantity: '',
            }
          : row
      ));
      setNotice(`Saved "${name}". It is now available as a product unit.`);
    } catch (error) {
      setFormError(error.message || 'Unable to save the unit relationship.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateSale(event) {
    event.preventDefault();
    if (items.some((item) => item.unitName === 'other')) {
      await handleSaveUnitRelationship();
      return;
    }
    setFormError('');
    setNotice('');

    const resolvedItems = items.map((item, index) => {
      if (item.productId) return item;

      const excluded = items
        .filter((_, itemIndex) => itemIndex !== index)
        .map((row) => row.productId)
        .filter(Boolean);
      const match = matchProductByName(item.productSearch, excluded);

      return match
        ? { ...item, productId: String(match._id) }
        : item;
    });

    if (!resolvedItems.length || resolvedItems.some((item) => !item.productId)) {
      setFormError(t('sales.errSelectProducts'));
      return;
    }

    const productIds = resolvedItems.map((item) => item.productId);
    if (new Set(productIds).size !== productIds.length) {
      setFormError(t('sales.errDuplicate'));
      return;
    }

    const requestedItems = [];

    for (const item of resolvedItems) {
      const product = products.find(
        (row) => String(row._id) === item.productId
      );
      const quantity = Number(item.quantity);

      if (!product) {
        setFormError(t('sales.errProductNotFound'));
        return;
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        setFormError(t('sales.errQuantity'));
        return;
      }

      let unitName = item.unitName || product.unit;
      let baseQuantity = 1;
      let sellingPriceMinor = Number(product.sellingPriceMinor || 0);

      if (unitName === 'other') {
        const newUnitName = String(item.newUnitName || '').trim();
        const referenceQuantity = Number(item.referenceQuantity);
        const newUnitQuantity = Number(item.newUnitQuantity);

        if (!newUnitName) {
          setFormError('Please enter the new unit name.');
          return;
        }

        if (!Number.isFinite(referenceQuantity) || referenceQuantity <= 0 ||
            !Number.isFinite(newUnitQuantity) || newUnitQuantity <= 0) {
          setFormError('Please enter a valid quantity relationship.');
          return;
        }

        const referenceUnitName = item.referenceUnitName || product.unit;
        const referenceUnit = (product.units || []).find((unit) => unit.name === referenceUnitName);
        const referenceBaseQuantity = referenceUnit?.baseQuantity || 1;
        const referenceSellingPriceMinor = referenceUnit?.sellingPriceMinor ?? product.sellingPriceMinor;

        baseQuantity = referenceBaseQuantity * referenceQuantity / newUnitQuantity;
        sellingPriceMinor = Math.round(referenceSellingPriceMinor * referenceQuantity / newUnitQuantity);
        unitName = newUnitName;

        requestedItems.push({
          productId: item.productId,
          unitName: 'other',
          newUnitName,
          referenceUnitName,
          referenceQuantity,
          newUnitQuantity,
          quantity,
        });

        if (quantity * baseQuantity > Number(product.stockQuantity || 0)) {
          setFormError(t('sales.errStock', { name: product.name, stock: product.stockQuantity }));
          return;
        }

        continue;
      }

      requestedItems.push({
        productId: item.productId,
        unitName,
        quantity,
      });
    }

    const paidEtb = paymentMode === 'partial'
      ? Number(paidAmount)
      : paymentMode === 'credit'
        ? 0
        : totalAmountMinor / 100;

    if (paymentMode === 'partial' && !hasWholeNumberInput(paidAmount)) {
      setFormError(t('sales.partialAmountRequired'));
      return;
    }

    if (
      !Number.isFinite(paidEtb) ||
      paidEtb < 0 ||
      !Number.isFinite(moneyToMinor(paidEtb))
    ) {
      setFormError(t('sales.errAmountPaid'));
      return;
    }

    const paidAmountMinor = paymentMode === 'partial'
      ? moneyToMinor(paidEtb)
      : paymentMode === 'credit'
        ? 0
        : totalAmountMinor;

    if (paidAmountMinor > totalAmountMinor) {
      setFormError(t('sales.errPaidExceeds'));
      return;
    }

    if (paymentMode !== 'full' && notes.length > 500) {
      setFormError(t('sales.errNotesLen'));
      return;
    }

    let resolvedCustomerId = customerId;

    if (paymentMode !== 'full') {
      const name = newCustomerName.trim();
      const phone = normalizePhone(newCustomerPhone);
      const customerValidationError = validateCustomerInfo(name, phone, paymentMode, paidAmount, t);

      if (customerValidationError) {
        if (phone.length !== 10) {
          setNotice(t('sales.phoneMustBeTenDigits'));
        } else {
          setFormError(customerValidationError);
        }
        return;
      }

      try {
        const existingCustomer = customers.find(
          (customer) =>
            String(customer.name || '').trim().toLowerCase() === name.toLowerCase() &&
            String(customer.phone || '').trim() === phone
        );

        if (existingCustomer) {
          resolvedCustomerId = String(existingCustomer._id);
        } else {
          const result = await createCustomer(token, { name, phone });
          const refreshed = await getCustomers(token);
          const rows = refreshed.customers || [];
          setCustomers(rows);

          const returnedCustomer =
            result?.customer ||
            result?.data?.customer ||
            result?.data ||
            result;

          const savedCustomer = rows.find(
            (customer) =>
              String(customer._id) ===
              String(returnedCustomer?._id || returnedCustomer?.id || '')
          ) || [...rows].reverse().find(
            (customer) =>
              String(customer.name || '').trim().toLowerCase() === name.toLowerCase() &&
              String(customer.phone || '').trim() === phone
          );

          if (!savedCustomer) {
            throw new Error(t('sales.customerReloadError'));
          }

          resolvedCustomerId = String(savedCustomer._id);
        }

        setCustomerId(resolvedCustomerId);
      } catch (error) {
        setFormError(error.message || t('sales.customerCreateError'));
        return;
      }
    }

    if (paidAmountMinor < totalAmountMinor && !resolvedCustomerId) {
      setFormError(t('sales.errCreditCustomer'));
      return;
    }

    const saleData = {
      items: requestedItems,
      paidAmountMinor,
      notes: paymentMode !== 'full' ? notes.trim() : '',
    };

    if (resolvedCustomerId) saleData.customerId = resolvedCustomerId;

    if (paidAmountMinor > 0) {
      saleData.paymentMethod = paymentMethod;
    }

    setSaving(true);

    try {
      await createSale(token, saleData);
      setNotice(t('sales.saleSuccess'));
      resetSaleForm();
      setReloadKey((value) => value + 1);
    } catch (error) {
      setFormError(error.message || t('sales.errSaleFailed'));
    } finally {
      setSaving(false);
    }
  }

  function openPaymentForm(sale) {
    setPaymentSale(sale);
    setAdditionalPayment(
      String(Number(sale.balanceDueMinor || 0) / 100)
    );
    setAdditionalPaymentMethod('cash');
    setAdditionalReference('');
    setFormError('');
    setNotice('');
  }

  async function handleAdditionalPayment(event) {
    event.preventDefault();
    setFormError('');
    setNotice('');

    if (!paymentSale) return;

    const paidEtb = Number(additionalPayment);
    const amountMinor = moneyToMinor(paidEtb);
    const balanceMinor = Number(paymentSale.balanceDueMinor || 0);

    if (!Number.isFinite(paidEtb) || paidEtb <= 0 || amountMinor <= 0) {
      setFormError(t('sales.errPaymentZero'));
      return;
    }

    if (amountMinor > balanceMinor) {
      setFormError(t('sales.errPaymentExceeds'));
      return;
    }

    setSaving(true);

    try {
      await recordSalePayment(token, paymentSale._id, {
        amountMinor,
        paymentMethod: additionalPaymentMethod,
        reference: additionalReference.trim(),
      });

      setNotice(t('sales.paymentSuccess'));
      setPaymentSale(null);
      setReloadKey((value) => value + 1);
    } catch (error) {
      setFormError(error.message || t('sales.errPaymentFailed'));
    } finally {
      setSaving(false);
    }
  }

  const customerName = (sale) => {
    const rawId = sale.customerId?._id || sale.customerId;
    if (!rawId) return t('sales.walkInCustomer');

    return (
      customers.find(
        (customer) => String(customer._id) === String(rawId)
      )?.name ||
      sale.customerId?.name ||
      t('sales.customerGeneric')
    );
  };

  const paymentBalanceLabel = t('sales.saleBalance', { amount: '' })
    .replace(/[:፦].*$/, '')
    .trim();

  const groupedSales = useMemo(() => groupSalesByDay(sales), [sales]);
  const noticeTone = isTransientRequestError(notice) ||
    notice === t('sales.phoneMustBeTenDigits')
    ? 'warning'
    : 'success';
  const hasPendingUnitRelationship = items.some((item) => item.unitName === 'other');

  return (
    <section className="sales-page">
      <div className="sales-heading">
        <div>
          <p className="eyebrow">{t('sales.eyebrow')}</p>
          <h1>{t('sales.title')}</h1>
          <p>{t('sales.lead')}</p>
        </div>
        <button
          type="button"
          className="secondary-button"
          onClick={() => setReloadKey((value) => value + 1)}
          disabled={loading}
        >
          <RefreshCw size={16} />
          {loading ? t('common.loading') : t('common.refresh')}
        </button>
      </div>

      {pageError && (
        <div className="sales-alert sales-alert-error" role="alert">
          <AlertTriangle size={18} />
          <span>{pageError}</span>
        </div>
      )}

      {notice && (
        <div
          className={`sales-alert sales-alert-${noticeTone}`}
          role={noticeTone === 'warning' ? 'alert' : 'status'}
        >
          {noticeTone === 'warning' ? (
            <AlertTriangle size={18} />
          ) : (
            <CheckCircle2 size={18} />
          )}
          <span>{notice}</span>
        </div>
      )}

      <div className="sales-summary">
        <article className="sales-summary-card">
          <div className="sales-summary-icon"><ShoppingCart size={20} /></div>
          <div>
            <p>{t('sales.productTypesSoldToday')}</p>
            <strong>{loading ? t('common.loadingEllipsis') : productTypesSoldToday}</strong>
          </div>
        </article>

        <article className="sales-summary-card">
          <div className="sales-summary-icon"><Wallet size={20} /></div>
          <div>
            <p>{t('sales.collectedToday')}</p>
            <strong>
              {loading ? t('common.loadingEllipsis') : formatMinor(totalCollectedOnPageMinor)}
            </strong>
          </div>
        </article>

        <article className="sales-summary-card">
          <div className="sales-summary-icon sales-summary-warning"><CircleDollarSign size={20} /></div>
          <div>
            <p>{t('sales.outstandingToday')}</p>
            <strong>
              {loading ? t('common.loadingEllipsis') : formatMinor(totalOutstandingMinor)}
            </strong>
          </div>
        </article>
      </div>

      <div className="sales-panel">
        <div className="sales-panel-heading">
          <div className="sales-panel-icon"><ShoppingCart size={19} /></div>
          <div>
            <h2>{t('sales.recordSale')}</h2>
            <p>{t('sales.recordSaleLead')}</p>
          </div>
        </div>

        {products.length === 0 && !loading ? (
          <div className="sales-empty-products">
            <AlertTriangle size={19} />
            <div>
              <strong>{t('sales.noProductsTitle')}</strong>
              <p>{t('sales.noProductsBody')}</p>
              {setActivePage && (
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setActivePage('Products')}
                  style={{ marginTop: '0.9rem' }}
                >
                  {t('nav.products')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <form className="sales-form" onSubmit={handleCreateSale}>
            <div className="sales-lines-heading">
              <span>{t('sales.productItems')}</span>
              <button
                type="button"
                className="sales-add-line"
                onClick={addItem}
                disabled={saving || items.length >= products.length}
              >
                <Plus size={15} /> {t('sales.addProduct')}
              </button>
            </div>

            <div className="sales-lines">
              {items.map((item, index) => {
                const selectedProduct = products.find(
                  (product) => String(product._id) === item.productId
                );
                const searchValue = String(
                  item.productSearch ?? selectedProduct?.name ?? ''
                );
                const searchTerm = searchValue.trim().toLocaleLowerCase();

                const matchingProducts = products.filter((product) => {
                  const alreadySelected = items.some(
                    (other, otherIndex) =>
                      otherIndex !== index &&
                      other.productId === String(product._id)
                  );
                  const productName = String(product.name || '')
                    .toLocaleLowerCase();

                  return (
                    !alreadySelected &&
                    (!searchTerm || productName.includes(searchTerm))
                  );
                });

                const quantity = Number(item.quantity);
                let lineUnitPriceMinor = selectedProduct?.sellingPriceMinor || 0;

                if (selectedProduct && item.unitName === 'other') {
                  const referenceUnit = (selectedProduct.units || []).find(
                    (unit) => unit.name === (item.referenceUnitName || selectedProduct.unit)
                  );
                  const referencePriceMinor = referenceUnit?.sellingPriceMinor ?? selectedProduct.sellingPriceMinor;
                  const referenceQuantity = Number(item.referenceQuantity);
                  const newUnitQuantity = Number(item.newUnitQuantity);

                  if (Number.isFinite(referenceQuantity) && referenceQuantity > 0 &&
                      Number.isFinite(newUnitQuantity) && newUnitQuantity > 0) {
                    lineUnitPriceMinor = Math.round(referencePriceMinor * referenceQuantity / newUnitQuantity);
                  }
                } else if (selectedProduct) {
                  const selectedUnit = (selectedProduct.units || []).find(
                    (unit) => unit.name === (item.unitName || selectedProduct.unit)
                  );
                  lineUnitPriceMinor = selectedUnit?.sellingPriceMinor ?? selectedProduct.sellingPriceMinor;
                }

                const lineTotal = selectedProduct &&
                  Number.isFinite(quantity) &&
                  quantity > 0
                  ? Math.round(lineUnitPriceMinor * quantity)
                  : 0;

                return (
                  <div className="sales-line" key={index}>
                    <div className="sales-product-field">
                      <label htmlFor={`sales-product-${index}`}>
                        {t('sales.product')}
                      </label>

                      <div className="sales-product-search">
                        <input
                          id={`sales-product-${index}`}
                          type="text"
                          value={item.productSearch ?? selectedProduct?.name ?? ''}
                          onFocus={() => setOpenProductIndex(index)}
                          onClick={() => setOpenProductIndex(index)}
                          onBlur={(event) => {
                            if (!event.currentTarget.parentElement?.contains(event.relatedTarget)) {
                              setOpenProductIndex(null);
                            }
                          }}
                          onChange={(event) => {
                            handleProductSearchChange(index, event.target.value);
                          }}
                          placeholder={t('sales.selectProduct')}
                          autoComplete="off"
                          required
                          disabled={saving}
                        />

                        {openProductIndex === index && matchingProducts.length > 0 && (
                            <div
                              className="sales-product-options"
                              role="listbox"
                            >
                              {matchingProducts.map((product) => (
                                <button
                                  key={product._id}
                                  type="button"
                                  className="sales-product-option"
                                  role="option"
                                  aria-selected={false}
                                  onClick={() => chooseProduct(index, product)}
                                  disabled={saving}
                                >
                                  <span>{product.name}</span>
                                  <small>
                                    {t('products.thStock')} {product.stockQuantity} {product.unit}
                                  </small>
                                </button>
                              ))}
                            </div>
                          )}
                      </div>

                      {selectedProduct && (
                        <span className="sales-field-help">
                          {t('sales.unitPrice', {
                            price: (() => {
                              const selectedUnit = (selectedProduct.units || []).find((unit) => unit.name === (item.unitName || selectedProduct.unit));
                              return formatMinor(selectedUnit?.sellingPriceMinor ?? selectedProduct.sellingPriceMinor);
                            })(),
                          })}
                        </span>
                      )}
                    </div>

                    <label className="sales-quantity-field">
                      {t('sales.quantity')}
                      <div className="sales-quantity-control">
                        <input
                          type="number"
                          min={
                            selectedProduct &&
                            ['piece', 'box', 'pack', 'g', 'ml'].includes(item.unitName || selectedProduct.unit)
                              ? '1'
                              : undefined
                          }
                          step={
                            selectedProduct &&
                            ['piece', 'box', 'pack', 'g', 'ml'].includes(item.unitName || selectedProduct.unit)
                              ? '1'
                              : 'any'
                          }
                          value={item.quantity}
                          onChange={(event) =>
                            updateItem(index, 'quantity', event.target.value)
                          }
                          required
                          disabled={saving}
                        />
                        {selectedProduct && (
                          <select
                            className="sales-quantity-unit"
                            aria-label="Quantity unit"
                            value={item.unitName || selectedProduct.unit || ''}
                            onChange={(event) => {
                              updateItem(index, 'unitName', event.target.value);
                              if (event.target.value !== 'other') {
                                updateItem(index, 'newUnitName', '');
                              }
                            }}
                            disabled={saving}
                          >
                            {getAvailableSaleUnits(selectedProduct).map((unitName) => (
                              <option key={unitName} value={unitName}>
                                {unitName === 'other' ? 'Other' : unitName}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </label>

                    <div className="sales-payment-type-cell">
                      <label htmlFor={`sales-payment-mode-${index}`}>
                        {t('sales.paymentType')}
                      </label>
                      <select
                        id={`sales-payment-mode-${index}`}
                        value={paymentMode}
                        onChange={(event) => {
                          const mode = event.target.value;
                          setPaymentMode(mode);
                          setPaidAmount(mode === 'partial' ? '' : '');

                          if (mode === 'full') {
                            setCustomerId('');
                            setNotes('');
                          }
                        }}
                        disabled={saving}
                      >
                        <option value="full">{t('sales.fullPayment')}</option>
                        <option value="partial">{t('sales.partialPayment')}</option>
                        <option value="credit">{t('sales.creditSale')}</option>
                      </select>
                    </div>

                    <div className="sales-line-total">
                      <span>{t('sales.lineTotal')}</span>
                      <strong>{formatMinor(lineTotal)}</strong>
                    </div>

                    {item.productId && (
                      <button
                        type="button"
                        className="sales-remove-line"
                        onClick={() => removeItem(index)}
                        disabled={saving}
                        aria-label={t('sales.removeLineAria', { index: index + 1 })}
                        title={t('sales.removeItem')}
                      >
                        <Trash2 size={17} />
                      </button>
                    )}

                    {selectedProduct && item.unitName === 'other' && (
                      <div className="sales-new-unit-fields">
                        <div className="sales-new-unit-field">
                          <label>
                            New unit name
                            <input
                              type="text"
                              value={item.newUnitName}
                              onChange={(event) => updateItem(index, 'newUnitName', event.target.value)}
                              placeholder="Example: malakia"
                              maxLength={50}
                              disabled={saving}
                              required
                            />
                          </label>
                        </div>

                        <div className="sales-new-unit-field">
                          <label>
                            Relation unit
                            <select
                              value={item.referenceUnitName || selectedProduct.unit}
                              onChange={(event) => updateItem(index, 'referenceUnitName', event.target.value)}
                              disabled={saving}
                            >
                              <option value={selectedProduct.unit}>{selectedProduct.unit}</option>
                              {(selectedProduct.units || []).map((unit) => (
                                <option key={unit.name} value={unit.name}>{unit.name}</option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <div className="sales-new-unit-field">
                          <label>
                            Quantity of relation unit
                            <input
                              type="number"
                              min="0.001"
                              step="any"
                              value={item.referenceQuantity}
                              onChange={(event) => updateItem(index, 'referenceQuantity', event.target.value)}
                              disabled={saving}
                              required
                            />
                          </label>
                        </div>

                        <div className="sales-new-unit-field">
                          <label>
                            Equals quantity in new unit
                            <input
                              type="number"
                              min="0.001"
                              step="any"
                              value={item.newUnitQuantity}
                              onChange={(event) => updateItem(index, 'newUnitQuantity', event.target.value)}
                              placeholder="Example: 100"
                              disabled={saving}
                              required
                            />
                          </label>
                        </div>

                        {Number(item.referenceQuantity) > 0 && Number(item.newUnitQuantity) > 0 && (() => {
                          const referenceUnit = (selectedProduct.units || []).find((unit) => unit.name === item.referenceUnitName);
                          const referenceSellingPriceMinor = referenceUnit?.sellingPriceMinor ?? selectedProduct.sellingPriceMinor;
                          const referenceCostPriceMinor = referenceUnit?.costPriceMinor ?? selectedProduct.costPriceMinor;
                          const ratio = Number(item.referenceQuantity) / Number(item.newUnitQuantity);
                          const newSellingPriceMinor = Math.round(referenceSellingPriceMinor * ratio);
                          const newCostPriceMinor = Math.round(referenceCostPriceMinor * ratio);
                          return (
                            <div className="sales-new-unit-preview">
                              <span>Calculated cost: {formatMinor(newCostPriceMinor)}</span>
                              <strong>Calculated selling price: {formatMinor(newSellingPriceMinor)}</strong>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="sales-form-grid">
              {paymentMode !== 'full' && (
                <div className="sales-customer-field sales-customer-inline">
                  <div className="sales-new-customer-form">
                    <label>
                      {t('customers.thCustomer')}
                      <input
                        type="text"
                        value={newCustomerName}
                        onChange={(event) => setNewCustomerName(event.target.value)}
                        maxLength={150}
                        required
                        autoComplete="name"
                        placeholder={t('customers.thCustomer')}
                        disabled={creatingCustomer}
                      />
                    </label>

                    <label>
                      {t('customers.thPhone')}
                      <input
                        type="tel"
                        value={newCustomerPhone}
                        onChange={(event) => {
                          setNewCustomerPhone(normalizePhone(event.target.value));
                          setNotice('');
                        }}
                        onBlur={() => {
                          const phone = normalizePhone(newCustomerPhone);
                          if (phone.length > 0 && phone.length < 10) {
                            setNotice(t('sales.phoneMustBeTenDigits'));
                          }
                        }}
                        maxLength={10}
                        autoComplete="tel"
                        placeholder={t('customers.thPhone')}
                        disabled={creatingCustomer}
                      />
                    </label>

                    {paymentMode === 'partial' && (
                      <label className="sales-partial-amount-field">
                        {t('sales.amountPaid')}
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={paidAmount}
                          onChange={(event) => {
                            const value = event.target.value;
                            if (value === '') {
                              setPaidAmount('');
                              return;
                            }
                            const rounded = Math.round(Number(value));
                            setPaidAmount(Number.isFinite(rounded) ? String(rounded) : '');
                          }}
                          required
                          disabled={saving}
                        />
                      </label>
                    )}

                    {paymentMode !== 'full' && (
                      <label className="sales-notes-field">
                        {t('sales.notesOptional')}
                        <textarea
                          value={notes}
                          onChange={(event) => setNotes(event.target.value)}
                          maxLength={500}
                          rows={2}
                          placeholder={t('sales.notesPh')}
                          disabled={saving}
                        />
                      </label>
                    )}

                    {customerCreateError && (
                      <div className="sales-alert sales-alert-error" role="alert">
                        {customerCreateError}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <button
                className="primary-button sales-record-sale-button"
                type={hasPendingUnitRelationship ? 'button' : 'submit'}
                onClick={hasPendingUnitRelationship ? handleSaveUnitRelationship : undefined}
                disabled={saving || loading}
              >
                {saving
                  ? t('common.saving')
                  : hasPendingUnitRelationship
                    ? 'Save relationship'
                    : <><ShoppingCart size={16} /> {t('sales.recordSaleBtn')}</>}
              </button>
            </div>

            {notice && !paymentSale && (
              <div
                className={`sales-alert sales-alert-${noticeTone}`}
                role={noticeTone === 'warning' ? 'alert' : 'status'}
              >
                {noticeTone === 'warning' ? (
                  <AlertTriangle size={17} />
                ) : (
                  <CheckCircle2 size={17} />
                )}
                <span>{notice}</span>
              </div>
            )}
          </form>
        )}
      </div>

      {paymentSale && (
        <div
          className="sales-payment-overlay"
          onClick={() => {
            setPaymentSale(null);
            setFormError('');
          }}
        >
          <div
            className="sales-payment-modal"
            role="dialog"
            aria-modal="true"
            aria-label={t('sales.recordPayment')}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sales-payment-header">
              <div>
                <p className="eyebrow">{t('sales.recordPayment')}</p>
                <h3>{customerName(paymentSale)}</h3>
              </div>
              <button
                type="button"
                className="sales-payment-close"
                onClick={() => {
                  setPaymentSale(null);
                  setFormError('');
                }}
                aria-label={t('common.cancel')}
              >
                ×
              </button>
            </div>

            <div className="sales-payment-summary">
              <div>
                <span>{t('sales.customer')}</span>
                <strong>{customerName(paymentSale)}</strong>
              </div>
              <div>
                <span>{t('sales.saleTotal')}</span>
                <strong>{formatMinor(paymentSale.totalAmountMinor)}</strong>
              </div>
              <div>
                <span>{t('sales.amountPaid')}</span>
                <strong>{formatMinor(Number(paymentSale.paidAmountMinor || 0))}</strong>
              </div>
              <div className="sales-payment-balance-item">
                <span>{paymentBalanceLabel}</span>
                <strong>{formatMinor(Number(paymentSale.balanceDueMinor || 0))}</strong>
              </div>
            </div>

            <form className="sales-form" onSubmit={handleAdditionalPayment}>
              <div className="sales-form-grid">
                <label>
                  {t('sales.amountDue')}
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={additionalPayment}
                    onChange={(event) => setAdditionalPayment(event.target.value)}
                    required
                    disabled={saving}
                    autoFocus
                  />
                </label>

                <label>
                  {t('sales.paymentMethod')}
                  <select
                    value={additionalPaymentMethod}
                    onChange={(event) => setAdditionalPaymentMethod(event.target.value)}
                    disabled={saving}
                  >
                    {paymentMethods.map((method) => (
                      <option key={method.value} value={method.value}>
                        {t(`paymentMethods.${method.value}`)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="sales-notes-field">
                  {t('sales.referenceOptional')}
                  <input
                    value={additionalReference}
                    onChange={(event) => setAdditionalReference(event.target.value)}
                    maxLength={120}
                    placeholder={t('sales.referencePh')}
                    disabled={saving}
                  />
                </label>
              </div>

              {formError && paymentSale && (
                <div className="sales-alert sales-alert-error" role="alert">
                  <AlertTriangle size={17} />
                  <span>{formError}</span>
                </div>
              )}

              <div className="sales-form-footer">
                <button
                  type="button"
                  className="secondary-button sales-payment-cancel"
                  onClick={() => {
                    setPaymentSale(null);
                    setFormError('');
                  }}
                  disabled={saving}
                >
                  {t('common.cancel')}
                </button>
                <button className="primary-button sales-payment-submit" type="submit" disabled={saving}>
                  {saving ? t('common.saving') : t('sales.recordPaymentBtn')}
                </button>
              </div>

              {notice && paymentSale && (
                <div className="sales-alert sales-alert-success" role="status">
                  <CheckCircle2 size={17} />
                  <span>{notice}</span>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      <div className="sales-panel sales-history-panel">
        <div className="sales-panel-heading">
          <div className="sales-panel-icon"><History size={19} /></div>
          <div>
            <h2>{t('sales.salesHistory')}</h2>
          </div>
        </div>

        <div className="sales-table-scroll">
          <table className="sales-table">
            <thead>
              <tr>
                <th>{t('sales.thDate')}</th>
                <th>{t('sales.thSaleId')}</th>
                <th>{t('sales.thCustomer')}</th>
                <th>{t('sales.thItems')}</th>
                <th>{t('sales.thUnit')}</th>
                <th>{t('sales.thTotal')}</th>
                <th>{t('sales.thPaid')}</th>
                <th>{t('sales.thBalance')}</th>
                <th>{t('sales.thStatus')}</th>
                <th>{t('sales.thAction')}</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="sales-table-empty">
                    {t('sales.loadingSales')}
                  </td>
                </tr>
              ) : sales.length === 0 ? (
                <tr>
                  <td colSpan={10} className="sales-table-empty">
                    {t('sales.noSales')}
                  </td>
                </tr>
              ) : (
                groupedSales.flatMap((group) => [
                  <tr key={`${group.key}-header`} className="sales-day-header-row">
                    <td colSpan={10} className="sales-day-header-cell">
                      <div className="sales-day-header-content">
                        <span>{t(group.label)}</span>
                        <small>{group.sales.length}</small>
                      </div>
                    </td>
                  </tr>,
                  ...group.sales.map((sale) => (
                    <tr key={sale._id}>
                      <td>{formatDate(sale.createdAt)}</td>
                      <td className="sales-id">
                        {String(sale._id || '').slice(-8).toUpperCase()}
                      </td>
                      <td>{customerName(sale)}</td>
                      <td>
                        {Array.isArray(sale.items)
                          ? sale.items.map((item) => `${item.productName} × ${item.quantity}`).join(', ')
                          : '—'}
                      </td>
                      <td>
                        {Array.isArray(sale.items)
                          ? sale.items.map((item) => item.unit || '—').join(', ')
                          : '—'}
                      </td>
                      <td><strong>{formatMinor(sale.totalAmountMinor)}</strong></td>
                      <td>{formatMinor(sale.paidAmountMinor)}</td>
                      <td>{formatMinor(sale.balanceDueMinor)}</td>
                      <td>
                        <span className={`sales-status sales-status-${getPaymentStatus(sale)}`}>
                          {getPaymentLabel(sale, t)}
                        </span>
                      </td>
                      <td>
                        {Number(sale.balanceDueMinor || 0) > 0 && sale.saleStatus !== 'CANCELLED' ? (
                          <button
                            type="button"
                            className="sales-payment-button"
                            onClick={() => openPaymentForm(sale)}
                            disabled={saving}
                          >
                            <Wallet size={14} />
                            {t('sales.recordPaymentBtn')}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  )),
                ])
              )}
            </tbody>
          </table>
        </div>

        <div className="sales-table-footer">
          <span>{t('sales.showingRecent')}</span>
          {pagination?.totalPages > 1 && (
            <div className="history-pagination">
              <button
                type="button"
                onClick={() => setHistoryPage((page) => Math.max(1, page - 1))}
                disabled={pagination.page <= 1}
                aria-label="Previous page"
              >
                ‹
              </button>
              <span>{t('common.pageOf', { page: pagination.page, total: pagination.totalPages })}</span>
              <button
                type="button"
                onClick={() => setHistoryPage((page) => Math.min(pagination.totalPages, page + 1))}
                disabled={pagination.page >= pagination.totalPages}
                aria-label="Next page"
              >
                ›
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
