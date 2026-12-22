import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Edit2,
  Package,
  Plus,
  Search,
  RefreshCw,
  X,
  Archive,
  ChevronDown,
} from 'lucide-react';

import {
  createProduct,
  deactivateProduct,
  getProducts,
  recordInventoryMovement,
  updateProduct,
} from '../services/api.js';
import { formatMinor, parseMoneyToMinor } from '../utils/currency.js';
import { useAutoDismissNotice } from '../utils/useAutoDismissNotice.js';

import './ProductsPage.css';

const PRODUCTS_CACHE_KEY = 'ethioBiz.products.cache';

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
    // ignore storage write failures
  }
}

const emptyForm = {
  name: '',
  category: 'General',
  unit: 'piece',
  customUnit: '',
  costPrice: '',
  sellingPrice: '',
  stockQuantity: '',
  minimumStockLevel: '5',
  unitVariants: [],
};

const units = ['piece', 'kg', 'g', 'litre', 'ml', 'box', 'pack', 'dozen', 'meter', 'bottle', 'carton', 'other'];

const unitLabels = {
  piece: 'Piece',
  kg: 'kg',
  g: 'g',
  litre: 'L',
  ml: 'ml',
  box: 'Box',
  pack: 'Pack',
  dozen: 'Dozen',
  meter: 'Meter',
  bottle: 'Bottle',
  carton: 'Carton',
  other: 'Other',
};

function normalizeProductName(name) {
  return String(name || '').trim().replace(/\s+/g, ' ');
}

function findExistingProduct(products, name, excludeId) {
  const normalized = normalizeProductName(name).toLocaleLowerCase();

  if (!normalized) return null;

  return products.find((product) => {
    if (excludeId && String(product._id) === String(excludeId)) {
      return false;
    }

    return normalizeProductName(product.name).toLocaleLowerCase() === normalized;
  }) || null;
}

const categoryOptions = [
  'General',
  'Groceries',
  'Beverages',
  'Dairy & Eggs',
  'Fruits & Vegetables',
  'Meat & Poultry',
  'Bakery',
  'Snacks & Sweets',
  'Household Items',
  'Cleaning Supplies',
  'Personal Care',
  'Cosmetics',
  'Medicine & Pharmacy',
  'Clothing',
  'Electronics',
  'Stationery',
  'Hardware & Tools',
  'Other',
];

export default function ProductsPage({ token }) {
  const { t } = useTranslation();
  const [products, setProducts] = useState(() => readStoredJson(PRODUCTS_CACHE_KEY, []));
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [nameDropdownOpen, setNameDropdownOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(emptyForm);

  useAutoDismissNotice(notice, setNotice);

  function toMinor(value, fieldName) {
    if (value === '' || !Number.isFinite(Number(value)) || Number(value) < 0) {
      throw new Error(fieldName === 'Cost price' ? t('products.errCost') : t('products.errSelling'));
    }

    const minor = parseMoneyToMinor(value);

    if (!Number.isSafeInteger(minor)) {
      throw new Error(fieldName === 'Cost price' ? t('products.errCostLarge') : t('products.errSellingLarge'));
    }

    return minor;
  }

  const loadProducts = useCallback(async () => {
    const cachedProducts = readStoredJson(PRODUCTS_CACHE_KEY, null);
    if (cachedProducts) {
      setProducts(cachedProducts);
      setLoading(false);
    } else {
      setLoading(true);
    }

    setError('');

    try {
      const result = await getProducts(token);
      const nextProducts = result.products || [];
      writeStoredJson(PRODUCTS_CACHE_KEY, nextProducts);
      setProducts(nextProducts);
    } catch (requestError) {
      setError(requestError.message || t('products.errLoad'));
    } finally {
      setLoading(false);
    }
  }, [token, t]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const matchedExisting = useMemo(() => {
    if (!formOpen || editingProduct) return null;
    return findExistingProduct(products, form.name);
  }, [formOpen, editingProduct, products, form.name]);

  const nameSuggestions = useMemo(() => {
    const query = normalizeProductName(form.name).toLocaleLowerCase();
    if (!formOpen || editingProduct || query.length < 1) return [];

    return products
      .filter((product) => String(product.name || '').toLocaleLowerCase().includes(query))
      .slice(0, 6);
  }, [formOpen, editingProduct, products, form.name]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return products;

    return products.filter((product) =>
      `${product.name} ${product.category} ${product.unit}`
        .toLowerCase()
        .includes(query)
    );
  }, [products, search]);

  function openCreateForm() {
    setEditingProduct(null);
    setForm(emptyForm);
    setError('');
    setNotice('');
    setCategoryDropdownOpen(false);
    setNameDropdownOpen(false);
    setFormOpen(true);
  }

  function openEditForm(product) {
    const existingUnit = product.unit || 'piece';
    setEditingProduct(product);
    setForm({
      name: product.name || '',
      category: product.category || 'General',
      unit: units.includes(existingUnit) ? existingUnit : 'other',
      customUnit: units.includes(existingUnit) ? '' : existingUnit,
      costPrice: String((Number(product.costPriceMinor || 0) / 100)),
      sellingPrice: String((Number(product.sellingPriceMinor || 0) / 100)),
      stockQuantity: String(product.stockQuantity ?? 0),
      minimumStockLevel: String(product.minimumStockLevel ?? 0),
      unitVariants: (product.units || []).map((variant) => ({
        name: variant.name || '',
        baseQuantity: String(variant.baseQuantity || 1),
        costPrice: String((Number(variant.costPriceMinor || 0) / 100)),
        sellingPrice: String((Number(variant.sellingPriceMinor || 0) / 100)),
      })),
    });
    setError('');
    setNotice('');
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setCategoryDropdownOpen(false);
    setNameDropdownOpen(false);
    setEditingProduct(null);
    setForm(emptyForm);
  }

  function updateField(event) {
    const { name, value } = event.target;

    setForm((current) => ({ ...current, [name]: value }));
    if (name === 'name') setNameDropdownOpen(true);
  }

  function addUnitVariant() {
    setForm((current) => ({
      ...current,
      unitVariants: [
        ...current.unitVariants,
        { name: '', baseQuantity: '1', costPrice: '', sellingPrice: '' },
      ],
    }));
  }

  function updateUnitVariant(index, field, value) {
    setForm((current) => ({
      ...current,
      unitVariants: current.unitVariants.map((variant, variantIndex) =>
        variantIndex === index ? { ...variant, [field]: value } : variant
      ),
    }));
  }

  function removeUnitVariant(index) {
    setForm((current) => ({
      ...current,
      unitVariants: current.unitVariants.filter((_, variantIndex) => variantIndex !== index),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    try {
      const minimumStockLevel = Number(form.minimumStockLevel);
      const stockQuantity = form.stockQuantity === '' ? 0 : Number(form.stockQuantity);

      if (!Number.isFinite(minimumStockLevel) || minimumStockLevel < 0) {
        throw new Error(t('products.errMinStock'));
      }

      if (!Number.isFinite(stockQuantity) || stockQuantity < 0) {
        throw new Error(t('products.errStockQuantity'));
      }

      const unit = form.unit === 'other'
        ? normalizeProductName(form.customUnit)
        : form.unit;

      if (!unit) {
        throw new Error('Please enter a custom unit.');
      }

      if (unit.length > 50) {
        throw new Error('Unit name cannot exceed 50 characters.');
      }

      const unitVariants = form.unitVariants.map((variant) => {
        const name = normalizeProductName(variant.name);
        const baseQuantity = Number(variant.baseQuantity);

        if (!name) throw new Error('Please enter a name for every additional unit.');
        if (!Number.isFinite(baseQuantity) || baseQuantity <= 0) {
          throw new Error('Unit conversion quantity must be greater than zero.');
        }

        return {
          name,
          baseQuantity,
          costPriceMinor: toMinor(variant.costPrice, 'Cost price'),
          sellingPriceMinor: toMinor(variant.sellingPrice, 'Selling price'),
        };
      });

      const productData = {
        name: normalizeProductName(form.name),
        category: form.category.trim() || 'General',
        unit,
        units: unitVariants,
        costPriceMinor: toMinor(form.costPrice, 'Cost price'),
        sellingPriceMinor: toMinor(form.sellingPrice, 'Selling price'),
        minimumStockLevel,
      };

      if (!productData.name) {
        throw new Error(t('products.errName'));
      }

      const existingProduct = findExistingProduct(
        products,
        productData.name,
        editingProduct?._id
      );

      if (existingProduct && editingProduct) {
        throw new Error(t('products.errDuplicateName'));
      }

      const variantNames = unitVariants.map((variant) => variant.name.toLowerCase());
      if (variantNames.includes(unit.toLowerCase()) || new Set(variantNames).size !== variantNames.length) {
        throw new Error('Each unit name must be unique.');
      }

      if (editingProduct) {
        await updateProduct(token, editingProduct._id, productData);
        setNotice(t('products.updated'));
      } else if (existingProduct) {
        await updateProduct(token, existingProduct._id, productData);

        const reorderedProducts = [
          existingProduct,
          ...products.filter((product) => String(product._id) !== String(existingProduct._id)),
        ];
        setProducts(reorderedProducts);
        writeStoredJson(PRODUCTS_CACHE_KEY, reorderedProducts);

        if (stockQuantity > 0) {
          await recordInventoryMovement(token, {
            productId: existingProduct._id,
            movementType: 'RECEIVED',
            quantity: stockQuantity,
            reason: t('products.restockReason'),
          });
          setNotice(t('products.alreadyExistsRestocked'));
        } else {
          setNotice(t('products.alreadyExistsUpdated'));
        }
      } else {
        await createProduct(token, {
          ...productData,
          stockQuantity,
        });
        setNotice(t('products.created'));
      }

      closeForm();
      await loadProducts();
    } catch (requestError) {
      setError(requestError.message || t('products.errSave'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate(product) {
    const confirmed = window.confirm(
      t('products.confirmDeactivate', { name: product.name })
    );

    if (!confirmed) return;

    setError('');
    setNotice('');

    try {
      await deactivateProduct(token, product._id);
      setNotice(t('products.deactivated', { name: product.name }));
      await loadProducts();
    } catch (requestError) {
      setError(requestError.message || t('products.errDeactivate'));
    }
  }

  return (
    <section className="products-workspace">
      <div className="products-summary">
        <div className="products-summary-icon">
          <Package size={22} />
        </div>
        <div>
          <span>{t('products.activeProducts')}</span>
          <strong>{loading ? t('common.loadingEllipsis') : products.length}</strong>
        </div>
        <button
          className="secondary-button products-refresh"
          onClick={loadProducts}
          disabled={loading}
        >
          <RefreshCw size={15} />
          {t('common.refresh')}
        </button>
      </div>

      {error && (
        <div className="products-message products-message-error" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="products-message products-message-success" role="status">
          {notice}
        </div>
      )}

      <section className="panel products-panel">
        <div className="panel-header products-toolbar">
          <div>
            <h2 className="panel-title">{t('products.catalogue')}</h2>
            <p className="panel-subtitle">
              {t('products.catalogueLead')}
            </p>
          </div>
          <button className="primary-button" onClick={openCreateForm}>
            <Plus size={16} />
            {t('products.addProduct')}
          </button>
        </div>

        <label className="products-search">
          <button
            type="button"
            className="search-icon-button"
            onClick={(event) => event.currentTarget.parentElement?.querySelector('input')?.focus()}
            aria-label={t('products.searchAria')}
          >
            <Search size={17} />
          </button>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('products.searchPh')}
            aria-label={t('products.searchAria')}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label={t('products.clearSearchAria')}
            >
              <X size={15} />
            </button>
          )}
        </label>

        <div className="table-scroll">
          <table className="data-table products-table">
            <thead>
              <tr>
                <th>{t('products.thProduct')}</th>
                <th>{t('products.thCategory')}</th>
                <th>{t('products.thCostPrice')}</th>
                <th>{t('products.thSellingPrice')}</th>
                <th>{t('products.thStock')}</th>
                <th>{t('products.thReorderAt')}</th>
                <th>{t('products.thStockStatus')}</th>
                <th>{t('products.thActions')}</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((product) => {
                const lowStock =
                  Number(product.stockQuantity) <=
                  Number(product.minimumStockLevel ?? 0);

                return (
                  <tr key={product._id}>
                    <td>
                      <span className="table-primary">{product.name}</span>
                    </td>
                    <td>{product.category || 'General'}</td>
                    <td>{formatMinor(product.costPriceMinor)}</td>
                    <td>
                      <strong>{formatMinor(product.sellingPriceMinor)}</strong>
                    </td>
                    <td>
                      {product.stockQuantity} {product.unit}
                    </td>
                    <td>{product.minimumStockLevel ?? 0}</td>
                    <td>
                      <span className={`product-stock-badge ${lowStock ? 'low' : 'good'}`}>
                        {lowStock ? t('products.lowStock') : t('products.inStock')}
                      </span>
                    </td>
                    <td>
                      <div className="product-row-actions">
                        <button
                          type="button"
                          className="product-action-button"
                          onClick={() => openEditForm(product)}
                          aria-label={t('products.editAria', { name: product.name })}
                          title={t('products.editTitle')}
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          type="button"
                          className="product-action-button deactivate"
                          onClick={() => handleDeactivate(product)}
                          aria-label={t('products.deactivateAria', { name: product.name })}
                          title={t('products.deactivateTitle')}
                        >
                          <Archive size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {!loading && filteredProducts.length === 0 && (
                <tr>
                  <td colSpan="8" className="products-empty">
                    {search
                      ? t('products.noMatch')
                      : t('products.none')}
                  </td>
                </tr>
              )}

              {loading && (
                <tr>
                  <td colSpan="8" className="products-empty">
                    {t('products.loadingProducts')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="products-table-footer">
          {t('products.showingActive', { shown: filteredProducts.length, total: products.length })}
        </div>
      </section>

      {formOpen && (
        <div
          className="products-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) closeForm();
          }}
        >
          <section
            className="products-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-form-title"
          >
            <div className="products-modal-header">
              <div>
                <span className="products-form-eyebrow">{t('products.formEyebrow')}</span>
                <h2 id="product-form-title">
                  {editingProduct
                    ? t('products.editTitle2')
                    : matchedExisting
                      ? t('products.updateExistingTitle')
                      : t('products.addTitle')}
                </h2>
                <p>
                  {editingProduct
                    ? t('products.editLead')
                    : matchedExisting
                      ? t('products.updateExistingLead', { name: matchedExisting.name })
                      : t('products.addLead')}
                </p>
              </div>
            </div>

            <form className="products-form" onSubmit={handleSubmit}>
              <label>
                {t('products.name')}
                <div className="products-name-dropdown">
                  <input
                    name="name"
                    value={form.name}
                    onChange={updateField}
                    onFocus={() => setNameDropdownOpen(true)}
                    onBlur={() => setNameDropdownOpen(false)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') setNameDropdownOpen(false);
                    }}
                    maxLength={150}
                    placeholder={t('products.namePh')}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="words"
                    spellCheck="false"
                    required
                  />

                  {nameDropdownOpen && nameSuggestions.length > 0 && (
                    <div className="products-name-menu" role="listbox" aria-label={t('products.name')}>
                      {nameSuggestions.map((product) => (
                        <button
                          type="button"
                          role="option"
                          aria-selected={false}
                          key={String(product._id || product.name)}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setForm((current) => ({
                              ...current,
                              name: product.name || '',
                              category: product.category || current.category,
                              unit: units.includes(product.unit) ? product.unit : current.unit,
                            }));
                            setNameDropdownOpen(false);
                          }}
                        >
                          <span className="products-name-option-title">{product.name}</span>
                          <span className="products-name-option-meta">
                            {product.category || 'General'} · {unitLabels[product.unit] || product.unit || 'Piece'}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </label>

              <div className="products-form-grid">
                <label>
                  {t('products.category')}
                  <div className="products-category-dropdown">
                    <button
                      type="button"
                      className={`products-category-trigger${categoryDropdownOpen ? ' is-open' : ''}`}
                      onClick={() => setCategoryDropdownOpen((open) => !open)}
                      aria-haspopup="listbox"
                      aria-expanded={categoryDropdownOpen}
                    >
                      <span>{form.category}</span>
                      <ChevronDown size={15} aria-hidden="true" />
                    </button>

                    {categoryDropdownOpen && (
                      <div
                        className="products-category-menu"
                        role="listbox"
                        aria-label={t('products.category')}
                      >
                        {!categoryOptions.includes(form.category) && form.category && (
                          <button
                            type="button"
                            role="option"
                            aria-selected={true}
                            className="is-selected"
                            onClick={() => {
                              setCategoryDropdownOpen(false);
                            }}
                          >
                            {form.category}
                          </button>
                        )}
                        {categoryOptions.map((category) => (
                          <button
                            type="button"
                            role="option"
                            aria-selected={form.category === category}
                            className={form.category === category ? 'is-selected' : ''}
                            key={category}
                            onClick={() => {
                              setForm((current) => ({ ...current, category }));
                              setCategoryDropdownOpen(false);
                            }}
                          >
                            {category}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </label>

                <label>
                  {t('products.costPrice')}
                  <input
                    name="costPrice"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.costPrice}
                    onChange={updateField}
                    placeholder="0.00"
                    required
                  />
                </label>

                <label>
                  {t('products.sellingPrice')}
                  <input
                    name="sellingPrice"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.sellingPrice}
                    onChange={updateField}
                    placeholder="0.00"
                    required
                  />
                </label>

                {!editingProduct && (
                  <label>
                    {t('products.initialStock')}
                    <div className="products-quantity-unit">
                      <input
                        name="stockQuantity"
                        type="number"
                        min="0"
                        step="any"
                        value={form.stockQuantity}
                        onChange={updateField}
                        required
                      />
                      <select
                        name="unit"
                        value={form.unit}
                        onChange={updateField}
                        aria-label={t('products.unit')}
                        required
                      >
                        {units.map((unit) => (
                          <option key={unit} value={unit}>
                            {unitLabels[unit]}
                          </option>
                        ))}
                      </select>
                    </div>
                    {form.unit === 'other' && (
                      <input
                        name="customUnit"
                        value={form.customUnit}
                        onChange={updateField}
                        maxLength={50}
                        placeholder="Enter unit (example: carton)"
                        required
                      />
                    )}
                  </label>
                )}

                <label className={editingProduct ? 'products-form-full' : ''}>
                  {t('products.reorderLevel')}
                  <input
                    name="minimumStockLevel"
                    type="number"
                    min="0"
                    step="any"
                    value={form.minimumStockLevel}
                    onChange={updateField}
                    required
                  />
                </label>
              </div>

              {!editingProduct && (
                <p className="products-form-note">
                  {t('products.formNote')}
                </p>
              )}

              {error && (
                <div className="products-message products-message-error" role="alert">
                  {error}
                </div>
              )}

              <div className="products-form-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                >
                  {t('common.cancel')}
                </button>
                <button className="primary-button" type="submit" disabled={saving}>
                  {saving
                    ? t('common.saving')
                    : editingProduct || matchedExisting
                      ? t('common.saveChanges')
                      : t('products.createProduct')}
                </button>
              </div>
            </form>

            <div className="products-unit-variants">
              <div className="products-unit-variants-heading">
                <strong>Additional units</strong>
                <button type="button" className="secondary-button" onClick={addUnitVariant}>
                  + Add unit
                </button>
              </div>

              {form.unitVariants.map((variant, index) => (
                <div className="products-unit-variant" key={index}>
                  <input
                    value={variant.name}
                    onChange={(event) => updateUnitVariant(index, 'name', event.target.value)}
                    placeholder="Unit name (pack, carton...)"
                    maxLength={50}
                    required
                  />
                  <input
                    type="number"
                    min="0.001"
                    step="any"
                    value={variant.baseQuantity}
                    onChange={(event) => updateUnitVariant(index, 'baseQuantity', event.target.value)}
                    placeholder={`${unit || 'Base'} units per variant`}
                    required
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={variant.costPrice}
                    onChange={(event) => updateUnitVariant(index, 'costPrice', event.target.value)}
                    placeholder="Cost price"
                    required
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={variant.sellingPrice}
                    onChange={(event) => updateUnitVariant(index, 'sellingPrice', event.target.value)}
                    placeholder="Selling price"
                    required
                  />
                  <button
                    type="button"
                    className="product-action-button deactivate"
                    onClick={() => removeUnitVariant(index)}
                    aria-label="Remove unit"
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
