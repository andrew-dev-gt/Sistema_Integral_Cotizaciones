import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, FileDown, Filter, ChevronDown, ChevronUp, Play } from 'lucide-react';
import { apiFetch } from '../api';
import { exportQuotePDF, exportReportPDF, exportToExcel, formatCurrency } from '../utils/exports';
import type { Client, CompanySettings, InventoryItem, Quote, SalesOrder, UserRecord, Visit } from '../types';

interface ReportsPageProps {
  settings: CompanySettings;
}

type ReportTab = 'quotes' | 'visits' | 'sales' | 'inventory';

export const ReportsPage: React.FC<ReportsPageProps> = ({ settings }) => {
  const [activeTab, setActiveTab] = useState<ReportTab>('quotes');
  const [filtersOpenMobile, setFiltersOpenMobile] = useState(false);
  const [generatedAt, setGeneratedAt] = useState<string>(new Date().toLocaleTimeString());

  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [sales, setSales] = useState<SalesOrder[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [staff, setStaff] = useState<UserRecord[]>([]);

  // Module-specific filters
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [status, setStatus] = useState('todas');
  const [clientId, setClientId] = useState(0);
  const [category, setCategory] = useState('todas');
  const [worker, setWorker] = useState('todos');
  const [payMethod, setPayMethod] = useState('todos');
  const [stockOnlyLow, setStockOnlyLow] = useState(false);

  const sym = settings.currency_symbol || 'Q';

  const loadAll = async () => {
    const [q, v, s, inv, c, u] = await Promise.all([
      apiFetch<Quote[]>('/api/quotes'),
      apiFetch<Visit[]>('/api/visits'),
      apiFetch<SalesOrder[]>('/api/sales/orders'),
      apiFetch<{ items: InventoryItem[] }>('/api/inventory'),
      apiFetch<Client[]>('/api/clients'),
      apiFetch<UserRecord[]>('/api/users'),
    ]);
    setQuotes(q);
    setVisits(v);
    setSales(s);
    setInventory(inv.items);
    setClients(c);
    setStaff(u);
    setGeneratedAt(new Date().toLocaleTimeString());
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const filteredQuotes = quotes.filter((q) => {
    const d = q.created_at.slice(0, 10);
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    if (status !== 'todas' && q.status !== status) return false;
    if (clientId && q.client_id !== clientId) return false;
    if (worker !== 'todos' && q.creator_name !== worker) return false;
    if (category !== 'todas' && !q.items.some((it) => it.category === category)) return false;
    return true;
  });

  const filteredVisits = visits.filter((v) => {
    if (dateFrom && v.scheduled_date < dateFrom) return false;
    if (dateTo && v.scheduled_date > dateTo) return false;
    if (status !== 'todas' && v.status !== status) return false;
    if (worker !== 'todos' && !v.assignees.some((a) => a.full_name === worker)) return false;
    return true;
  });

  const filteredSales = sales.filter((s) => {
    const d = s.created_at.slice(0, 10);
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    if (clientId && s.client_id !== clientId) return false;
    if (worker !== 'todos' && s.seller_name !== worker) return false;
    if (payMethod !== 'todos' && s.payment_method !== payMethod) return false;
    return true;
  });

  const filteredInventory = inventory.filter((i) => {
    if (category !== 'todas' && i.category !== category) return false;
    if (stockOnlyLow && i.current_stock > i.min_stock) return false;
    return true;
  });

  const handleExportExcel = () => {
    if (activeTab === 'quotes') {
      exportToExcel(
        'Reporte_Cotizaciones.xlsx',
        'Cotizaciones',
        filteredQuotes.map((q) => ({
          Número: q.quote_number,
          Fecha: q.created_at.slice(0, 10),
          Cliente: `${q.first_name} ${q.last_name}`,
          Proyecto: q.project_name,
          Estado: q.status.toUpperCase(),
          Total: q.total,
          Responsable: q.creator_name,
        }))
      );
    } else if (activeTab === 'visits') {
      exportToExcel(
        'Reporte_Visitas.xlsx',
        'Visitas',
        filteredVisits.map((v) => ({
          Fecha: v.scheduled_date,
          Hora: v.scheduled_time,
          Tipo: v.visit_type,
          Título: v.title,
          Cliente: `${v.first_name} ${v.last_name}`,
          Estado: v.status,
          Técnicos: v.assignees.map((a) => a.full_name).join(', '),
        }))
      );
    } else if (activeTab === 'sales') {
      exportToExcel(
        'Reporte_Ventas.xlsx',
        'Ventas',
        filteredSales.map((s) => ({
          Venta: s.sale_number,
          Fecha: s.created_at.slice(0, 10),
          Cliente: s.first_name ? `${s.first_name} ${s.last_name}` : 'Consumidor Final',
          Vendedor: s.seller_name,
          Método: s.payment_method,
          Total: s.total,
        }))
      );
    } else {
      exportToExcel(
        'Reporte_Inventario.xlsx',
        'Inventario',
        filteredInventory.map((i) => ({
          SKU: i.sku,
          Material: i.name,
          Categoría: i.category,
          Stock: i.current_stock,
          Mínimo: i.min_stock,
          Unidad: i.unit,
          Costo: i.unit_cost,
        }))
      );
    }
  };

  const handleExportPDF = () => {
    if (activeTab === 'quotes') {
      exportReportPDF(
        'Reporte de Cotizaciones',
        ['Número', 'Fecha', 'Cliente', 'Proyecto', 'Estado', 'Responsable', 'Total'],
        filteredQuotes.map((q) => [q.quote_number, q.created_at.slice(0, 10), `${q.first_name} ${q.last_name}`, q.project_name, q.status.toUpperCase(), q.creator_name, formatCurrency(q.total, sym)]),
        settings,
        'Reporte_Cotizaciones.pdf'
      );
    } else if (activeTab === 'visits') {
      exportReportPDF(
        'Reporte de Visitas en Campo',
        ['Fecha', 'Hora', 'Tipo', 'Título', 'Cliente', 'Estado', 'Técnicos'],
        filteredVisits.map((v) => [v.scheduled_date, v.scheduled_time, v.visit_type, v.title, `${v.first_name} ${v.last_name}`, v.status.toUpperCase(), v.assignees.map((a) => a.full_name).join(', ')]),
        settings,
        'Reporte_Visitas.pdf'
      );
    } else if (activeTab === 'sales') {
      exportReportPDF(
        'Reporte de Ventas Directas',
        ['Venta #', 'Fecha', 'Cliente', 'Vendedor', 'Método', 'Total'],
        filteredSales.map((s) => [s.sale_number, s.created_at.slice(0, 10), s.first_name ? `${s.first_name} ${s.last_name}` : 'Consumidor Final', s.seller_name, s.payment_method.toUpperCase(), formatCurrency(s.total, sym)]),
        settings,
        'Reporte_Ventas.pdf'
      );
    } else {
      exportReportPDF(
        'Reporte de Inventario y Bodega',
        ['SKU', 'Material', 'Categoría', 'Stock', 'Mínimo', 'Costo Unit.'],
        filteredInventory.map((i) => [i.sku, i.name, i.category.toUpperCase(), `${i.current_stock} ${i.unit}`, String(i.min_stock), formatCurrency(i.unit_cost, sym)]),
        settings,
        'Reporte_Inventario.pdf'
      );
    }
  };

  const resetTab = (t: ReportTab) => {
    setActiveTab(t);
    setStatus('todas');
    setCategory('todas');
    setClientId(0);
    setWorker('todos');
    setPayMethod('todos');
    setStockOnlyLow(false);
  };

  return (
    <div className="space-y-5">
      {/* Report Type Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2 flex flex-wrap gap-1.5">
        {[
          { id: 'quotes', label: 'Cotizaciones' },
          { id: 'visits', label: 'Visitas' },
          { id: 'sales', label: 'Ventas' },
          { id: 'inventory', label: 'Inventario' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => resetTab(t.id as ReportTab)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              activeTab === t.id ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            Reporte de {t.label}
          </button>
        ))}
      </div>

      {/* Filters Card (Collapsible on Mobile) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-blue-700" />
            <h2 className="text-sm font-bold text-slate-900">Filtros del Reporte</h2>
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpenMobile((v) => !v)}
            className="sm:hidden px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            {filtersOpenMobile ? 'Ocultar Filtros' : 'Mostrar Filtros'}
            {filtersOpenMobile ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className={`${filtersOpenMobile ? 'grid' : 'hidden'} sm:grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3`}>
          {activeTab !== 'inventory' && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Desde</label>
                <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Hasta</label>
                <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs" />
              </div>
            </>
          )}

          {activeTab === 'quotes' && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Estado</label>
                <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white">
                  <option value="todas">Todos</option>
                  <option value="borrador">Borrador</option>
                  <option value="enviada">Enviada</option>
                  <option value="aprobada">Aprobada</option>
                  <option value="en_taller">En Taller</option>
                  <option value="finalizada">Finalizada</option>
                  <option value="rechazada">Rechazada</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cliente</label>
                <select value={clientId} onChange={(e) => setClientId(Number(e.target.value))} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white">
                  <option value={0}>Todos</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Vendedor</label>
                <select value={worker} onChange={(e) => setWorker(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white">
                  <option value="todos">Todos</option>
                  {staff.map((u) => <option key={u.id} value={u.full_name}>{u.full_name}</option>)}
                </select>
              </div>
            </>
          )}

          {activeTab === 'visits' && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Estado Visita</label>
                <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white">
                  <option value="todas">Todas</option>
                  <option value="programada">Programada</option>
                  <option value="reprogramada">Reprogramada</option>
                  <option value="realizada">Realizada</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Técnico Asignado</label>
                <select value={worker} onChange={(e) => setWorker(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white">
                  <option value="todos">Todos</option>
                  {staff.map((u) => <option key={u.id} value={u.full_name}>{u.full_name}</option>)}
                </select>
              </div>
            </>
          )}

          {activeTab === 'sales' && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cliente</label>
                <select value={clientId} onChange={(e) => setClientId(Number(e.target.value))} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white">
                  <option value={0}>Todos</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Método de Pago</label>
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white">
                  <option value="todos">Todos</option>
                  <option value="efectivo">Efectivo</option>
                  <option value="tarjeta">Tarjeta</option>
                  <option value="transferencia">Transferencia</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Vendedor</label>
                <select value={worker} onChange={(e) => setWorker(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white">
                  <option value="todos">Todos</option>
                  {staff.map((u) => <option key={u.id} value={u.full_name}>{u.full_name}</option>)}
                </select>
              </div>
            </>
          )}

          {activeTab === 'inventory' && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Categoría</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white">
                  <option value="todas">Todas</option>
                  <option value="perfiles">Perfiles</option>
                  <option value="laminas">Láminas</option>
                  <option value="vidrios">Vidrios</option>
                  <option value="herrajes">Herrajes</option>
                  <option value="otros">Otros</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-5 cursor-pointer">
                <input type="checkbox" checked={stockOnlyLow} onChange={(e) => setStockOnlyLow(e.target.checked)} />
                Solo materiales en stock mínimo
              </label>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <p className="text-xs text-slate-500">Última actualización: {generatedAt}</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={loadAll} className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Play className="w-3.5 h-3.5" />
              Generar Reporte
            </button>
            <button onClick={handleExportPDF} className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <FileDown className="w-4 h-4" />
              Exportar PDF
            </button>
            <button onClick={handleExportExcel} className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <FileSpreadsheet className="w-4 h-4" />
              Exportar Excel
            </button>
          </div>
        </div>
      </div>

      {/* Results Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 overflow-x-auto">
        {activeTab === 'quotes' && (
          <table className="w-full text-left text-xs min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="pb-2">Número</th>
                <th className="pb-2">Fecha</th>
                <th className="pb-2">Cliente</th>
                <th className="pb-2">Proyecto</th>
                <th className="pb-2">Estado</th>
                <th className="pb-2 text-right">Total</th>
                <th className="pb-2 text-right">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredQuotes.map((q) => (
                <tr key={q.id}>
                  <td className="py-2.5 font-bold text-blue-700">{q.quote_number}</td>
                  <td className="py-2.5 text-slate-500">{q.created_at.slice(0, 10)}</td>
                  <td className="py-2.5 text-slate-800">{q.first_name} {q.last_name}</td>
                  <td className="py-2.5 text-slate-700">{q.project_name}</td>
                  <td className="py-2.5 uppercase font-semibold">{q.status.replace('_', ' ')}</td>
                  <td className="py-2.5 text-right font-bold">{formatCurrency(q.total, sym)}</td>
                  <td className="py-2.5 text-right">
                    <button onClick={() => exportQuotePDF(q, settings, 'quote')} className="text-blue-700 hover:underline font-semibold cursor-pointer">PDF</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'visits' && (
          <table className="w-full text-left text-xs min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="pb-2">Fecha / Hora</th>
                <th className="pb-2">Título</th>
                <th className="pb-2">Cliente</th>
                <th className="pb-2">Técnicos</th>
                <th className="pb-2">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredVisits.map((v) => (
                <tr key={v.id}>
                  <td className="py-2.5 font-semibold text-blue-700">{v.scheduled_date} {v.scheduled_time}</td>
                  <td className="py-2.5 text-slate-800">{v.title}</td>
                  <td className="py-2.5 text-slate-700">{v.first_name} {v.last_name}</td>
                  <td className="py-2.5 text-slate-600">{v.assignees.map((a) => a.full_name).join(', ') || '-'}</td>
                  <td className="py-2.5 uppercase font-semibold">{v.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'sales' && (
          <table className="w-full text-left text-xs min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="pb-2">Venta #</th>
                <th className="pb-2">Fecha</th>
                <th className="pb-2">Cliente</th>
                <th className="pb-2">Vendedor</th>
                <th className="pb-2">Método</th>
                <th className="pb-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSales.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 font-bold text-blue-700">{s.sale_number}</td>
                  <td className="py-2.5 text-slate-500">{s.created_at.slice(0, 10)}</td>
                  <td className="py-2.5 text-slate-800">{s.first_name ? `${s.first_name} ${s.last_name}` : 'Consumidor Final'}</td>
                  <td className="py-2.5 text-slate-700">{s.seller_name}</td>
                  <td className="py-2.5 uppercase">{s.payment_method}</td>
                  <td className="py-2.5 text-right font-bold">{formatCurrency(s.total, sym)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'inventory' && (
          <table className="w-full text-left text-xs min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="pb-2">SKU</th>
                <th className="pb-2">Material</th>
                <th className="pb-2">Categoría</th>
                <th className="pb-2 text-right">Stock</th>
                <th className="pb-2 text-right">Mínimo</th>
                <th className="pb-2 text-right">Costo Unit.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInventory.map((i) => (
                <tr key={i.id}>
                  <td className="py-2.5 font-bold text-slate-700">{i.sku}</td>
                  <td className="py-2.5 text-slate-900">{i.name}</td>
                  <td className="py-2.5 uppercase text-slate-600">{i.category}</td>
                  <td className="py-2.5 text-right font-bold">{i.current_stock} {i.unit}</td>
                  <td className="py-2.5 text-right text-slate-500">{i.min_stock}</td>
                  <td className="py-2.5 text-right font-semibold">{formatCurrency(i.unit_cost, sym)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
