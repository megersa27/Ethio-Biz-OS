
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  Bot,
  AlertTriangle,
  Boxes,
  ClipboardList,
  CreditCard,
  Download,
  LayoutDashboard,
  Package,
  RefreshCw,
  Settings,
  ShoppingCart,
  TrendingUp,
  Users,
  UserCog,
  Wallet,
} from 'lucide-react';
import './App.css';
import AuthPage from './pages/AuthPage.jsx';
import ProductsPage from './pages/ProductsPage.jsx';
import InventoryPage from './pages/InventoryPage.jsx';
import SalesPage from './pages/SalesPage.jsx';
import CustomersPage from './pages/CustomersPage.jsx';
import ExpensesPage from './pages/ExpensesPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import HelpPage from './pages/HelpPage.jsx';
import AIAssistantPage from './pages/AIAssistantPage.jsx';
import EmployeesPage from './pages/EmployeesPage.jsx';
import { StatCard, SalesChart, StockAlerts, RecentSales } from './components/dashboard/DashboardWidgets.jsx';
import { formatMinor } from './utils/currency.js';
import Sidebar from './components/layout/Sidebar.jsx';
import Topbar from './components/layout/Topbar.jsx';
import {
  getDashboardSummary,
  getRecentSales,
  getCustomers,
} from './services/api.js';
import { useAuth } from './context/AuthContext.jsx';
import { canAccessPage } from './utils/permissions.js';

// Each nav item carries a stable `key` used for routing; the visible label is
// resolved through i18n so the whole UI switches language together.
// Items with a `permission` are hidden from roles that lack it.
const navItems = [
  { key: 'dashboard', icon: LayoutDashboard },
  { key: 'sales', icon: ShoppingCart },
  { key: 'products', icon: Package },
  { key: 'inventory', icon: Boxes },
  { key: 'customers', icon: Users },
  { key: 'expenses', icon: CreditCard },
  { key: 'reports', icon: ClipboardList },
  { key: 'employees', icon: UserCog },
];

function PlaceholderPage({ page, setActivePage }) {
  const { t } = useTranslation();
  const PageIcon = navItems.find((item) => item.key === page)?.icon || Settings;

  return (
    <section className="panel section-placeholder">
      <div>
        <div className="placeholder-icon"><PageIcon size={28} /></div>
        <h2>{t(`nav.${page}`, { defaultValue: page })}</h2>
        <p>{t(`placeholder.${page}`, { defaultValue: t('placeholder.default') })}</p>
        <p className="placeholder-note">{t('placeholder.note')}</p>
        <button className="primary-button" onClick={() => setActivePage('dashboard')}>
          <LayoutDashboard size={16} /> {t('common.backToDashboard')}
        </button>
      </div>
    </section>
  );
}


function getDashboardPeriodFilters(period, now = new Date()) {
  const formatDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start = new Date(end);

  if (period === 'This week') {
    const mondayOffset = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - mondayOffset);
  } else if (period === 'This month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
  } else if (period === 'This year') {
    start = new Date(now.getFullYear(), 0, 1);
  }

  return {
    startDate: formatDate(start),
    endDate: formatDate(end),
  };
}

export default function App() {
  const { t } = useTranslation();
  const [activePage, setActivePage] = useState(() => {
    if (typeof window === 'undefined') return 'dashboard';
    return sessionStorage.getItem('ethioBizActivePage') || 'dashboard';
  });
  const [period, setPeriod] = useState(() => {
    if (typeof window === 'undefined') return 'This week';
    return sessionStorage.getItem('ethioBizDashboardPeriod') || 'This week';
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [sales, setSales] = useState([]);
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');
  const [dashboardRefresh, setDashboardRefresh] = useState(0);
  const { auth, authChecking, login, logout, updateProfile } = useAuth();
  const userRole = auth?.user?.role || '';
  const isOwner = userRole === 'OWNER';
  // Only show navigation items the user's role may access.
  const visibleNavItems = navItems.filter((item) => canAccessPage(userRole, item.key));

  // If the active page is not permitted for this role, fall back to the dashboard.
  useEffect(() => {
    if (auth && !canAccessPage(userRole, activePage)) {
      setActivePage('dashboard');
    }
  }, [auth, userRole, activePage]);

  const [theme, setTheme] = useState(() => {
    if (typeof window === 'undefined') return 'light';
    return window.localStorage.getItem('ethioBizTheme') === 'dark' ? 'dark' : 'light';
  });

  const toggleTheme = () =>
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('ethioBizTheme', theme);
  }, [theme]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('ethioBizActivePage', activePage);
    }
  }, [activePage]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('ethioBizDashboardPeriod', period);
    }
  }, [period]);

  useEffect(() => {
    const token = auth?.accessToken;

    if (!token || activePage !== 'dashboard') return undefined;

    let cancelled = false;

    async function loadDashboardData() {
      setDashboardLoading(true);
      setDashboardError('');

      try {
        const [summaryResult, salesResult, customersResult] =
          await Promise.all([
            getDashboardSummary(token, getDashboardPeriodFilters(period)),
            getRecentSales(token, 5),
            getCustomers(token),
          ]);

        if (cancelled) return;

        const summary = summaryResult.report || summaryResult || {};
        const customerRows = customersResult.customers || [];

        const customerNames = new Map(
          customerRows.map((customer) => [
            String(customer._id || customer.id),
            customer.name || t('sales.customerGeneric'),
          ])
        );

        const fallbackSales = salesResult.sales || [];
        const fallbackTotalSalesMinor = fallbackSales.reduce(
          (sum, sale) => sum + Number(sale.totalAmountMinor || 0),
          0
        );

        const normalizedSummary = {
          ...summary,
          totalSalesMinor:
            Number(summary.totalSalesMinor ?? 0) > 0
              ? Number(summary.totalSalesMinor)
              : fallbackTotalSalesMinor,
          totalExpensesMinor: Number(summary.totalExpensesMinor ?? 0),
          netProfitMinor: Number(summary.netProfitMinor ?? 0),
          outstandingCreditMinor: Number(summary.outstandingCreditMinor ?? 0),
          outstandingSaleCount: Number(summary.outstandingSaleCount ?? 0),
        };

        setDashboardSummary(normalizedSummary);

        setLowStockItems(
          (summary.lowStockItems || []).map((item) => ({
            id: String(item._id || item.id || item.name),
            name: item.name,
            category: t('stockAlerts.belowReorder'),
            quantity: item.stockQuantity,
            unit: item.unit || 'units',
            critical:
              Number(item.stockQuantity) <=
              Number(item.minimumStockLevel ?? 0),
          }))
        );

        setSales(
          (salesResult.sales || []).map((sale) => {
            const paymentStatus = String(sale.paymentStatus || '').toUpperCase();

            let status = 'Pending';
            if (sale.saleStatus === 'CANCELLED') {
              status = 'Cancelled';
            } else if (paymentStatus === 'PAID') {
              status = 'Paid';
            } else if (Number(sale.paidAmountMinor || 0) > 0) {
              status = 'Partial';
            }

            const rawCustomerId = sale.customerId?._id || sale.customerId;

            return {
              id: `SAL-${String(sale._id || sale.id).slice(-6).toUpperCase()}`,
              customer: rawCustomerId
                ? customerNames.get(String(rawCustomerId)) || t('sales.customerGeneric')
                : t('sales.walkInCustomer'),
              date: sale.createdAt
                ? new Date(sale.createdAt).toLocaleString('en-ET', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })
                : t('common.dateUnavailable'),
              amountMinor: Number(sale.totalAmountMinor) || 0,
              status,
            };
          })
        );
      } catch (error) {
        if (!cancelled) {
          setDashboardError(error.message || t('dashboard.dataErrorLabel'));
        }
      } finally {
        if (!cancelled) setDashboardLoading(false);
      }
    }

    loadDashboardData();

    return () => {
      cancelled = true;
    };
  }, [auth?.accessToken, activePage, dashboardRefresh, period, t]);

  if (authChecking) {
    return (
      <main className="auth-session-checking">
        {t('auth.checkingSession')}
      </main>
    );
  }

  if (!auth) {
    return <AuthPage onLogin={login} />;
  }

  const salesLabel = period === 'Today'
    ? t('dashboard.salesToday')
    : period === 'This month'
      ? t('dashboard.salesMonth')
      : period === 'This year'
        ? t('dashboard.salesYear')
        : t('dashboard.salesWeek');
  const expensesLabel = period === 'Today'
    ? t('dashboard.expensesToday')
    : period === 'This month'
      ? t('dashboard.expensesMonth')
      : period === 'This year'
        ? t('dashboard.expensesYear')
        : t('dashboard.expensesWeek');
  const profitLabel = period === 'Today'
    ? t('dashboard.profitToday')
    : period === 'This month'
      ? t('dashboard.profitMonth')
      : period === 'This year'
        ? t('dashboard.profitYear')
        : t('dashboard.profitWeek');

  return (
    <div className="app-shell">
      <Sidebar
        navItems={visibleNavItems}
        activePage={activePage}
        setActivePage={setActivePage}
        isOpen={isSidebarOpen}
        closeSidebar={() => setIsSidebarOpen(false)}
        lowStockCount={lowStockItems.length}
        businessName={auth.business?.name}
        userName={auth.user?.name}
        onLogout={logout}
      />

      <main className="main-area">
        <Topbar
          activePage={activePage}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenMenu={() => setIsSidebarOpen(true)}
          onNavigate={(page) => {
            if (canAccessPage(userRole, page)) setActivePage(page);
          }}
          userName={auth.user?.name}
          userPhoto={auth.user?.photo}
          userRole={userRole}
          businessName={auth.business?.name}
          onSettings={() => setActivePage('settings')}
          onLogout={logout}
          recentSales={sales}
          lowStockItems={lowStockItems}
          outstandingCreditMinor={dashboardSummary?.outstandingCreditMinor ?? 0}
          outstandingSaleCount={dashboardSummary?.outstandingSaleCount ?? 0}
          businessDataNote={dashboardError || (dashboardLoading ? t('dashboard.dataLoading') : t('dashboard.dataReady'))}
          businessDataLabel={dashboardError ? t('dashboard.dataErrorLabel') : dashboardLoading ? t('dashboard.dataLoadingLabel') : t('dashboard.dataLabel')}
        />

        <div className="content">
          {activePage === 'dashboard' ? (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">{t('dashboard.eyebrow')}</p>
                  <h1>{t('dashboard.welcome', { name: auth.user?.name || t('dashboard.welcomeThere') })}</h1>
                  <p>{t('dashboard.today')}</p>
                </div>
                <div className="heading-actions">
                  <button className="secondary-button" onClick={() => window.print()}>
                    <Download size={15} /> {t('dashboard.export')}
                  </button>
                  <button
                    className="primary-button"
                    onClick={() => setDashboardRefresh((value) => value + 1)}
                  >
                    <RefreshCw size={16} />
                    {dashboardLoading ? t('common.refreshing') : t('dashboard.refreshData')}
                  </button>
                </div>
              </div>

              <div className="stats-grid">
                <StatCard
                  label={salesLabel}
                  value={dashboardLoading && !dashboardSummary
                    ? t('common.loading')
                    : formatMinor(dashboardSummary?.totalSalesMinor ?? 0)}
                  change=""
                  note={t('dashboard.fromRecords')}
                  icon={Wallet}
                />
                <StatCard
                  label={expensesLabel}
                  value={dashboardLoading && !dashboardSummary
                    ? t('common.loading')
                    : formatMinor(dashboardSummary?.totalExpensesMinor ?? 0)}
                  change=""
                  note={t('dashboard.fromRecords')}
                  icon={CreditCard}
                  color="orange"
                />
                <StatCard
                  label={profitLabel}
                  value={dashboardLoading && !dashboardSummary
                    ? t('common.loading')
                    : formatMinor(dashboardSummary?.netProfitMinor ?? 0)}
                  change=""
                  note={t('dashboard.profitNote')}
                  icon={TrendingUp}
                  color="blue"
                />
                <StatCard
                  label={t('dashboard.creditOutstanding')}
                  value={dashboardLoading && !dashboardSummary
                    ? t('common.loading')
                    : formatMinor(dashboardSummary?.outstandingCreditMinor ?? 0)}
                  change=""
                  note={t('dashboard.outstandingSalesNote', { count: dashboardSummary?.outstandingSaleCount ?? 0 })}
                  icon={Users}
                  color="purple"
                />
              </div>

              <div className="dashboard-grid">
                <SalesChart
                  token={auth.accessToken}
                  period={period}
                  setPeriod={setPeriod}
                  refreshKey={dashboardRefresh}
                />
                <StockAlerts
                  items={lowStockItems}
                  loading={dashboardLoading}
                  setActivePage={setActivePage}
                />
              </div>

              <RecentSales
                sales={sales}
                loading={dashboardLoading}
                setActivePage={setActivePage}
              />

              <div className="footer-note">
                {t('dashboard.footer')}
              </div>
            </>
          ) : activePage === 'sales' ? (
            <SalesPage token={auth.accessToken} />
          ) : activePage === 'settings' ? (
            <SettingsPage token={auth.accessToken} onProfileUpdated={updateProfile} />
          ) : activePage === 'reports' ? (
            <ReportsPage token={auth.accessToken} />
            ) : activePage === 'aiAssistant' ? (
  <AIAssistantPage token={auth.accessToken} />
          ) : activePage === 'expenses' ? (
            <ExpensesPage token={auth.accessToken} />
          ) : activePage === 'customers' ? (
            <CustomersPage token={auth.accessToken} />
          ) : activePage === 'products' ? (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">{t('products.eyebrow')}</p>
                  <h1>{t('nav.products')}</h1>
                  <p>{t('products.lead')}</p>
                </div>
                <button className="secondary-button dashboard-link-button" onClick={() => setActivePage('dashboard')}>
                  <LayoutDashboard size={15} /> {t('common.dashboard')}
                </button>
              </div>
              <ProductsPage token={auth.accessToken} />
            </>
          ) : activePage === 'inventory' ? (
            <InventoryPage token={auth.accessToken} />
          ) : activePage === 'employees' ? (
            <EmployeesPage token={auth.accessToken} />
          ) : activePage === 'help' ? (
            <HelpPage
              onGoToDashboard={() => setActivePage('dashboard')}
              onOpenSettings={() => setActivePage('settings')}
            />
          ) : (
            <PlaceholderPage page={activePage} setActivePage={setActivePage} />
          )}
        </div>

        {canAccessPage(userRole, 'aiAssistant') && activePage !== 'aiAssistant' && (
          <button
            type="button"
            className="ai-fab"
            onClick={() => setActivePage('aiAssistant')}
            aria-label={t('nav.aiAssistant')}
            title={t('nav.aiAssistant')}
          >
            <Bot size={22} />
          </button>
        )}
      </main>
    </div>
  );
}
