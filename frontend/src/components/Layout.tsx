import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  FileSpreadsheet,
  ShoppingBag,
  CalendarDays,
  Package,
  Wallet,
  Landmark,
  BarChart3,
  Settings,
  Bell,
  LogOut,
  Menu,
  X,
  AlertTriangle,
  Clock,
  Building2,
} from 'lucide-react';
import { Footer } from './Footer';
import type { AuthUser, CompanySettings, UserRole } from '../types';

export type NavTab =
  | 'dashboard'
  | 'quotes'
  | 'sales'
  | 'visits'
  | 'inventory'
  | 'payroll'
  | 'credits'
  | 'reports'
  | 'admin';

interface NotificationPayload {
  lowStock: Array<{ id: number; sku: string; name: string; current_stock: number; min_stock: number; unit: string }>;
  upcomingVisits: Array<{ id: number; title: string; scheduled_date: string; scheduled_time: string; first_name: string; last_name: string }>;
}

interface LayoutProps {
  user: AuthUser;
  settings: CompanySettings;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onAlertSelect: (tab: NavTab, targetId: number) => void;
  onLogout: () => void;
  notifications: NotificationPayload;
  children: React.ReactNode;
}

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Administrador',
  vendedor: 'Vendedor / Técnico',
  lector: 'Lector',
  taller: 'Taller',
};

export const Layout: React.FC<LayoutProps> = ({
  user,
  settings,
  activeTab,
  onSelectTab,
  onAlertSelect,
  onLogout,
  notifications,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [popupDismissed, setPopupDismissed] = useState(false);

  const totalAlerts = notifications.lowStock.length + notifications.upcomingVisits.length;

  useEffect(() => {
    setPopupDismissed(false);
  }, [totalAlerts]);

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Inicio & KPIs', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'quotes', label: 'Cotizaciones y Medidas', icon: <FileSpreadsheet className="w-4 h-4" /> },
    { id: 'sales', label: 'Ventas y Catálogo', icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'visits', label: 'Clientes y Agenda', icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'inventory', label: 'Inventario y Bodega', icon: <Package className="w-4 h-4" /> },
    { id: 'payroll', label: 'Planillas y Sueldos', icon: <Wallet className="w-4 h-4" /> },
    { id: 'credits', label: 'Créditos y Cuentas', icon: <Landmark className="w-4 h-4" /> },
    { id: 'reports', label: 'Reportes PDF / Excel', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'admin', label: 'Roles y Configuración', icon: <Settings className="w-4 h-4" /> },
  ];

  const allowedModules = user.permissions?.modules || [];
  const visibleNav = navItems.filter((item) => {
    if (user.role === 'super_admin') return true;
    return allowedModules.includes(item.id);
  });

  const handleNav = (id: NavTab) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-4 flex items-center gap-3 border-b border-slate-100">
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0 overflow-hidden">
            {settings.logo_data_url ? (
              <img src={settings.logo_data_url} alt="Logo" className="w-full h-full object-contain p-0.5" />
            ) : (
              <Building2 className="w-5 h-5 text-blue-700" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">{settings.company_name}</p>
            <p className="text-[11px] text-slate-500 truncate">{ROLE_LABELS[user.role]}</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-700 border border-blue-100'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 bg-white">
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 mb-2">
            <p className="text-xs font-semibold text-slate-900 truncate">{user.full_name}</p>
            <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
          </div>
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-100 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Cerrar Sesión
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-14 lg:pb-0">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 truncate max-w-[180px] sm:max-w-xs">
                {settings.company_name}
              </span>
            </div>
            <h2 className="hidden lg:block text-base font-semibold text-slate-800">
              {visibleNav.find((n) => n.id === activeTab)?.label || 'Sistema'}
            </h2>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 relative">
            <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
              {ROLE_LABELS[user.role]}
            </span>

            <button
              onClick={() => setNotifOpen((v) => !v)}
              className="relative p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 transition cursor-pointer"
              aria-label="Notificaciones"
            >
              <Bell className="w-4 h-4" />
              {totalAlerts > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {totalAlerts > 9 ? '9+' : totalAlerts}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white rounded-2xl shadow-lg border border-slate-200 p-4 z-50">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-bold text-slate-900">Alertas del Sistema</span>
                  <button onClick={() => setNotifOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {totalAlerts === 0 && <p className="text-xs text-slate-500 py-4 text-center">Sin alertas pendientes.</p>}
                  {notifications.upcomingVisits.map((v) => (
                    <div
                      key={`v-${v.id}`}
                      onClick={() => {
                        setNotifOpen(false);
                        onAlertSelect('visits', v.id);
                      }}
                      className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-100 flex items-start gap-2.5 cursor-pointer hover:bg-blue-50"
                    >
                      <Clock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <div className="text-xs">
                        <p className="font-semibold text-slate-800">{v.title}</p>
                        <p className="text-slate-600">
                          {v.first_name} {v.last_name} • {v.scheduled_date} {v.scheduled_time}
                        </p>
                      </div>
                    </div>
                  ))}
                  {notifications.lowStock.map((s) => (
                    <div
                      key={`s-${s.id}`}
                      onClick={() => {
                        setNotifOpen(false);
                        onAlertSelect('inventory', s.id);
                      }}
                      className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 cursor-pointer hover:bg-amber-100/70"
                    >
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div className="text-xs">
                        <p className="font-semibold text-slate-800">Stock mínimo: {s.name}</p>
                        <p className="text-slate-600">
                          Actual: {s.current_stock} {s.unit} (Mín: {s.min_stock})
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
        <Footer />
      </div>

      {/* Floating Notification Pop-up */}
      {totalAlerts > 0 && !popupDismissed && (
        <div className="fixed bottom-16 lg:bottom-5 right-4 z-40 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-blue-200 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
              <span className="text-xs font-bold text-slate-900">Recordatorios Activos ({totalAlerts})</span>
            </div>
            <button onClick={() => setPopupDismissed(true)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
            {notifications.upcomingVisits.slice(0, 2).map((v) => (
              <button
                key={`pop-v-${v.id}`}
                onClick={() => {
                  setPopupDismissed(true);
                  onAlertSelect('visits', v.id);
                }}
                className="w-full text-left p-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 transition cursor-pointer"
              >
                <span className="font-semibold block">Visita: {v.title}</span>
                <span className="text-[11px] text-blue-700">{v.scheduled_date} {v.scheduled_time} • {v.first_name} {v.last_name}</span>
              </button>
            ))}
            {notifications.lowStock.slice(0, 2).map((s) => (
              <button
                key={`pop-s-${s.id}`}
                onClick={() => {
                  setPopupDismissed(true);
                  onAlertSelect('inventory', s.id);
                }}
                className="w-full text-left p-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 transition cursor-pointer"
              >
                <span className="font-semibold block">Stock bajo: {s.name}</span>
                <span className="text-[11px] text-amber-700">Quedan {s.current_stock} {s.unit} (Mín: {s.min_stock})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col shadow-xl z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-100">
              <span className="font-bold text-slate-900 text-sm truncate">{settings.company_name}</span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                      active ? 'bg-blue-50 text-blue-700 border border-blue-100' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-900">{user.full_name}</p>
              <p className="text-[11px] text-slate-500 mb-3">{ROLE_LABELS[user.role]}</p>
              <button
                onClick={onLogout}
                className="w-full py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-semibold flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Cerrar Sesión
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Quick Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 flex justify-around items-center h-14 z-30 px-1">
        {visibleNav.slice(0, 4).map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium ${
                active ? 'text-blue-700' : 'text-slate-500'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-[64px]">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
