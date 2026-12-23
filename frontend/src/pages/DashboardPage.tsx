import React, { useEffect, useState } from 'react';
import {
  FileCheck2,
  TrendingUp,
  AlertTriangle,
  CalendarClock,
  Landmark,
  Users,
  ArrowUpRight,
  FileDown,
  ShoppingBag,
  Timer,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../api';
import { exportKPIsPDF, formatCurrency } from '../utils/exports';
import type { AuthUser, CompanySettings, ServiceRenewal } from '../types';
import type { NavTab } from '../components/Layout';

interface DashboardData {
  quoteStats: {
    total_quotes: number;
    sent_count: number;
    approved_count: number;
    approved_amount: number;
    pipeline_amount: number;
  };
  salesStats: {
    direct_sales_count: number;
    direct_sales_amount: number;
  };
  categoryBreakdown: Array<{ category: string; items_count: number; total_amount: number }>;
  sellerPerformance: Array<{
    full_name: string;
    role: string;
    quotes_count: number;
    approved_count: number;
    total_sales: number;
    direct_sales: number;
  }>;
  lowStockCount: number;
  upcomingVisitsCount: number;
  payrollOutflow: number;
  creditsPending: number;
}

interface DashboardPageProps {
  user: AuthUser;
  settings: CompanySettings;
  onNavigate: (tab: NavTab) => void;
}

const COLOR_MAP: Record<string, string> = {
  blue: 'bg-blue-50 border-blue-200 text-blue-900',
  emerald: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  amber: 'bg-amber-50 border-amber-200 text-amber-900',
  rose: 'bg-rose-50 border-rose-200 text-rose-900',
  indigo: 'bg-indigo-50 border-indigo-200 text-indigo-900',
};

export const DashboardPage: React.FC<DashboardPageProps> = ({ user, settings, onNavigate }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [renewals, setRenewals] = useState<ServiceRenewal[]>([]);
  const [error, setError] = useState('');
  const sym = settings.currency_symbol || 'Q';

  const loadDashboard = async () => {
    setError('');
    try {
      const [d, r] = await Promise.all([
        apiFetch<DashboardData>('/api/dashboard'),
        apiFetch<ServiceRenewal[]>('/api/renewals').catch(() => []),
      ]);
      setData(d);
      setRenewals(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las métricas del tablero.');
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (error) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-6 text-center space-y-3">
        <p className="text-sm font-semibold text-rose-700">{error}</p>
        <button
          onClick={loadDashboard}
          className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Reintentar carga
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 bg-white rounded-2xl border border-slate-200" />
        ))}
      </div>
    );
  }

  const totalQuotes = Number(data.quoteStats?.total_quotes || 0);
  const approvedCount = Number(data.quoteStats?.approved_count || 0);
  const approvedAmount = Number(data.quoteStats?.approved_amount || 0);
  const sentCount = Number(data.quoteStats?.sent_count || 0);
  const directSalesAmount = Number(data.salesStats?.direct_sales_amount || 0);
  const directSalesCount = Number(data.salesStats?.direct_sales_count || 0);

  const conversionRate = totalQuotes > 0 ? Math.round((approvedCount / totalQuotes) * 100) : 0;
  const maxCatAmount = Math.max(1, ...data.categoryBreakdown.map((c) => Number(c.total_amount || 0)));

  const kpiPerms = user.permissions?.kpis || [];
  const hasKpi = (key: string) => user.role === 'super_admin' || kpiPerms.length === 0 || kpiPerms.includes(key);

  const daysRemaining = (dueDate: string) => {
    const diff = new Date(`${dueDate}T23:59:59`).getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const handleDownloadKPIs = () => {
    exportKPIsPDF(
      {
        approvedAmount,
        directSalesAmount,
        totalQuotes,
        approvedCount,
        conversionRate,
        lowStockCount: Number(data.lowStockCount || 0),
        upcomingVisitsCount: Number(data.upcomingVisitsCount || 0),
        payrollOutflow: Number(data.payrollOutflow || 0),
        creditsPending: Number(data.creditsPending || 0),
        categories: data.categoryBreakdown,
        sellers: data.sellerPerformance,
      },
      settings
    );
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">Bienvenido, {user.full_name}</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tablero de Indicadores Clave (KPIs) — {settings.company_name}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleDownloadKPIs}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            Descargar KPIs PDF
          </button>
          {user.role !== 'lector' && user.role !== 'taller' && (
            <button
              onClick={() => onNavigate('quotes')}
              className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              Cotizaciones
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={() => onNavigate('visits')}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold transition cursor-pointer"
          >
            Ver Agenda
          </button>
        </div>
      </div>

      {/* Service Renewal Countdowns */}
      {renewals.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-blue-700" />
              <h2 className="text-sm font-bold text-slate-900">Contadores de Renovación de Servicios</h2>
            </div>
            {user.role === 'super_admin' && (
              <button
                onClick={() => onNavigate('admin')}
                className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                Administrar →
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {renewals.map((r) => {
              const days = daysRemaining(r.due_date);
              const style = COLOR_MAP[r.color] || COLOR_MAP.blue;
              return (
                <div key={r.id} className={`rounded-2xl border p-4 space-y-1.5 ${style}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold truncate">{r.title}</span>
                    <span className="px-2 py-0.5 rounded-full bg-white/80 text-[11px] font-bold shrink-0">
                      {days > 0 ? `${days} días` : days === 0 ? 'Vence hoy' : `Vencido (${Math.abs(days)}d)`}
                    </span>
                  </div>
                  <p className="text-[11px] opacity-80">Vencimiento: {r.due_date} • Avisos configurados: {r.reminder_count}</p>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                    {r.notify_email ? <span className="px-1.5 py-0.5 rounded bg-white/70">Correo</span> : null}
                    {r.notify_whatsapp ? <span className="px-1.5 py-0.5 rounded bg-white/70">WhatsApp</span> : null}
                    {r.notify_system ? <span className="px-1.5 py-0.5 rounded bg-white/70">Sistema</span> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {hasKpi('kpi_sales') && (
          <div
            onClick={() => onNavigate('quotes')}
            className="bg-white rounded-2xl border border-slate-200 p-5 cursor-pointer hover:border-blue-300 transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Cotizaciones Aprobadas</span>
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3">{formatCurrency(approvedAmount, sym)}</p>
            <p className="text-xs text-slate-500 mt-1">
              {approvedCount} de {totalQuotes} cotizaciones ({conversionRate}% cierre)
            </p>
          </div>
        )}

        {hasKpi('kpi_conversion') && (
          <div
            onClick={() => onNavigate('sales')}
            className="bg-white rounded-2xl border border-slate-200 p-5 cursor-pointer hover:border-emerald-300 transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Ventas Directas Catálogo</span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <ShoppingBag className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-3">{formatCurrency(directSalesAmount, sym)}</p>
            <p className="text-xs text-slate-500 mt-1">
              {directSalesCount} órdenes • En seguimiento: {sentCount} cotiz.
            </p>
          </div>
        )}

        {hasKpi('kpi_visits_stock') && (
          <>
            <div
              onClick={() => onNavigate('visits')}
              className="bg-white rounded-2xl border border-slate-200 p-5 cursor-pointer hover:border-blue-300 transition"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Visitas Activas</span>
                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <CalendarClock className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-3">{data.upcomingVisitsCount}</p>
              <p className="text-xs text-slate-500 mt-1">Clic para abrir calendario operativo →</p>
            </div>

            <div
              onClick={() => onNavigate('inventory')}
              className="bg-white rounded-2xl border border-slate-200 p-5 cursor-pointer hover:border-amber-300 transition"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Alertas Bodega</span>
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    data.lowStockCount > 0 ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-3">{data.lowStockCount}</p>
              <p className="text-xs text-slate-500 mt-1">Materiales en stock mínimo →</p>
            </div>
          </>
        )}
      </div>

      {/* Charts & Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {hasKpi('kpi_categories') && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900">Cotizado por Categoría</h3>
              <FileCheck2 className="w-4 h-4 text-slate-400" />
            </div>
            <div className="space-y-4">
              {data.categoryBreakdown.length === 0 && (
                <p className="text-xs text-slate-500">No hay elementos cotizados aún.</p>
              )}
              {data.categoryBreakdown.map((cat) => {
                const pct = Math.round((Number(cat.total_amount) / maxCatAmount) * 100);
                return (
                  <div key={cat.category}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-slate-800 capitalize">
                        {cat.category} ({cat.items_count} ítems)
                      </span>
                      <span className="font-bold text-slate-900">{formatCurrency(cat.total_amount, sym)}</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {hasKpi('kpi_sellers') && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900">Rendimiento por Vendedor / Técnico</h3>
              <Users className="w-4 h-4 text-slate-400" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="pb-2 font-semibold">Colaborador</th>
                    <th className="pb-2 font-semibold text-center">Cotiz.</th>
                    <th className="pb-2 font-semibold text-center">Aprob.</th>
                    <th className="pb-2 font-semibold text-right">Cotiz. Venta</th>
                    <th className="pb-2 font-semibold text-right">Venta Directa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.sellerPerformance.map((sp) => (
                    <tr key={sp.full_name}>
                      <td className="py-2.5 font-medium text-slate-800">{sp.full_name}</td>
                      <td className="py-2.5 text-center text-slate-600">{sp.quotes_count}</td>
                      <td className="py-2.5 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                          {sp.approved_count}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-semibold text-slate-900">
                        {formatCurrency(sp.total_sales, sym)}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-emerald-700">
                        {formatCurrency(sp.direct_sales, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Financial Quick Summary */}
      {hasKpi('kpi_finance') && (user.role === 'super_admin' || user.role === 'admin') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div
            onClick={() => onNavigate('payroll')}
            className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between cursor-pointer hover:border-blue-300 transition"
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Egresos en Planilla (Pagados)</p>
              <p className="text-xl font-bold text-slate-900 mt-1">{formatCurrency(data.payrollOutflow, sym)}</p>
            </div>
            <span className="text-xs font-semibold text-blue-700">Ver Planillas →</span>
          </div>

          <div
            onClick={() => onNavigate('credits')}
            className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between cursor-pointer hover:border-blue-300 transition"
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Saldo Pendiente en Créditos</p>
              <p className="text-xl font-bold text-slate-900 mt-1">{formatCurrency(data.creditsPending, sym)}</p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
              <Landmark className="w-4 h-4" />
              Gestionar →
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
