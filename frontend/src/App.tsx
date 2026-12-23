import React, { useEffect, useState } from 'react';
import { apiFetch, clearToken, getToken } from './api';
import { LoginPage } from './components/LoginPage';
import { MaintenancePage } from './components/MaintenancePage';
import { NotFoundPage } from './components/NotFoundPage';
import { GlobalPreloader } from './components/GlobalPreloader';
import { Layout, type NavTab } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { QuotesPage } from './pages/QuotesPage';
import { SalesPage } from './pages/SalesPage';
import { ClientsVisitsPage } from './pages/ClientsVisitsPage';
import { InventoryPage } from './pages/InventoryPage';
import { PayrollPage } from './pages/PayrollPage';
import { CreditsPage } from './pages/CreditsPage';
import { ReportsPage } from './pages/ReportsPage';
import { AdminSettingsPage } from './pages/AdminSettingsPage';
import type { AuthUser, CompanySettings } from './types';

const DEFAULT_SETTINGS: CompanySettings = {
  id: 1,
  company_name: 'Sistema Integral de Cotizaciones',
  company_subtitle: 'Ventanas, Puertas, Barandas y Portones',
  company_phone: '',
  company_email: '',
  company_address: '',
  company_nit: '',
  currency_symbol: 'Q',
  tax_rate: 12,
  default_margin: 30,
  logo_data_url: '',
};

export function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [inactivityMessage, setInactivityMessage] = useState('');
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_SETTINGS);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [focusedVisitId, setFocusedVisitId] = useState<number | null>(null);
  const [focusedInventoryId, setFocusedInventoryId] = useState<number | null>(null);
  const [notifications, setNotifications] = useState<{
    lowStock: Array<{ id: number; sku: string; name: string; current_stock: number; min_stock: number; unit: string }>;
    upcomingVisits: Array<{ id: number; title: string; scheduled_date: string; scheduled_time: string; first_name: string; last_name: string }>;
  }>({ lowStock: [], upcomingVisits: [] });

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const loadBootstrap = async () => {
    const [sData, nData] = await Promise.all([
      apiFetch<CompanySettings>('/api/settings'),
      apiFetch<typeof notifications>('/api/notifications'),
    ]);
    setSettings(sData);
    setNotifications(nData);
  };

  useEffect(() => {
    const handleUnauth = () => {
      setUser(null);
    };
    window.addEventListener('sic:unauthorized', handleUnauth);

    const token = getToken();
    if (!token) {
      setCheckingAuth(false);
      return () => window.removeEventListener('sic:unauthorized', handleUnauth);
    }

    apiFetch<{ user: AuthUser }>('/api/auth/me')
      .then((res) => {
        setUser(res.user);
        const allowed = res.user.permissions?.modules || ['dashboard'];
        if (res.user.role !== 'super_admin' && !allowed.includes('dashboard') && allowed.length > 0) {
          setActiveTab(allowed[0] as NavTab);
        }
        return loadBootstrap();
      })
      .catch(() => {
        clearToken();
        setUser(null);
      })
      .finally(() => setCheckingAuth(false));

    return () => window.removeEventListener('sic:unauthorized', handleUnauth);
  }, []);

  const handleLogin = async (loggedUser: AuthUser) => {
    setInactivityMessage('');
    setUser(loggedUser);
    const allowed = loggedUser.permissions?.modules || ['dashboard'];
    if (loggedUser.role !== 'super_admin' && !allowed.includes('dashboard') && allowed.length > 0) {
      setActiveTab(allowed[0] as NavTab);
    } else {
      setActiveTab('dashboard');
    }
    await loadBootstrap();
  };

  const handleLogout = () => {
    clearToken();
    setUser(null);
    if (window.location.pathname !== '/login') {
      window.history.pushState({}, '', '/login');
      setPathname('/login');
    }
  };

  const handleAlertSelect = (tab: NavTab, targetId: number) => {
    setActiveTab(tab);
    if (tab === 'visits') {
      setFocusedVisitId(targetId);
    } else if (tab === 'inventory') {
      setFocusedInventoryId(targetId);
    }
  };

  // Auto-logout after 1 hour (3,600,000 ms) of inactivity
  useEffect(() => {
    if (!user) return;
    const INACTIVITY_LIMIT_MS = 60 * 60 * 1000;
    let timerId: number;

    const resetTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        clearToken();
        setUser(null);
        setInactivityMessage('Tu sesión se cerró automáticamente por inactividad (1 hora). Inicia sesión nuevamente.');
      }, INACTIVITY_LIMIT_MS);
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      window.clearTimeout(timerId);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [user]);

  const normalizedPath = pathname.replace(/\/+$/, '') || '/';

  // Root route (/) shows Maintenance / Coming Soon page
  if (normalizedPath === '/') {
    return (
      <>
        <GlobalPreloader />
        <MaintenancePage />
      </>
    );
  }

  // Unknown routes show 404 Not Found page
  if (normalizedPath !== '/login') {
    return (
      <>
        <GlobalPreloader />
        <NotFoundPage
          onGoHome={() => {
            window.history.pushState({}, '', '/');
            setPathname('/');
          }}
        />
      </>
    );
  }

  if (checkingAuth) {
    return (
      <>
        <GlobalPreloader />
        <div className="min-h-screen bg-white flex items-center justify-center text-sm text-slate-500">
          Cargando Sistema Integral de Cotizaciones...
        </div>
      </>
    );
  }

  if (!user) {
    return (
      <>
        <GlobalPreloader />
        <LoginPage onLogin={handleLogin} inactivityMessage={inactivityMessage} />
      </>
    );
  }

  return (
    <>
      <GlobalPreloader />
      <Layout
        user={user}
        settings={settings}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onAlertSelect={handleAlertSelect}
        onLogout={handleLogout}
        notifications={notifications}
      >
        {activeTab === 'dashboard' && <DashboardPage user={user} settings={settings} onNavigate={setActiveTab} />}
        {activeTab === 'quotes' && <QuotesPage user={user} settings={settings} />}
        {activeTab === 'sales' && <SalesPage user={user} settings={settings} />}
        {activeTab === 'visits' && (
          <ClientsVisitsPage
            user={user}
            settings={settings}
            focusedVisitId={focusedVisitId}
            onClearFocusedVisit={() => setFocusedVisitId(null)}
          />
        )}
        {activeTab === 'inventory' && (
          <InventoryPage
            user={user}
            settings={settings}
            focusedItemId={focusedInventoryId}
            onClearFocusedItem={() => setFocusedInventoryId(null)}
          />
        )}
        {activeTab === 'payroll' && <PayrollPage settings={settings} />}
        {activeTab === 'credits' && <CreditsPage settings={settings} />}
        {activeTab === 'reports' && <ReportsPage settings={settings} />}
        {activeTab === 'admin' && (
          <AdminSettingsPage user={user} settings={settings} onSettingsUpdated={setSettings} />
        )}
      </Layout>
    </>
  );
}

export default App;
