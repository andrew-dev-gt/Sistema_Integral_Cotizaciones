import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, FileDown, Filter } from 'lucide-react';
import { apiFetch } from '../api';
import { exportQuotePDF, exportReportPDF, exportToExcel, formatCurrency } from '../utils/exports';
import type { Client, CompanySettings, Quote, SalesOrder, UserRecord, Visit } from '../types';

interface ReportsPageProps {
  settings: CompanySettings;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ settings }) => {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [sales, setSales] = useState<SalesOrder[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [staff, setStaff] = useState<UserRecord[]>([]);

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [status, setStatus] = useState('todas');
  const [clientId, setClientId] = useState(0);
  const [category, setCategory] = useState('todas');
  const [worker, setWorker] = useState('todos');

  const sym = settings.currency_symbol || 'Q';

  useEffect(() => {
    Promise.all([
      apiFetch<Quote[]>('/api/quotes'),
      apiFetch<Visit[]>('/api/visits'),
      apiFetch<SalesOrder[]>('/api/sales/orders'),
      apiFetch<Client[]>('/api/clients'),
      apiFetch<UserRecord[]>('/api/users'),
    ])
      .then(([q, v, s, c, u]) => {
        setQuotes(q);
        setVisits(v);
        setSales(s);
        setClients(c);
        setStaff(u);
      })
      .catch(() => {});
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

  const exportQuotesExcel = () => {
    exportToExcel(
      'Reporte_Cotizaciones_Filtrado.xlsx',
      'Cotizaciones',
      filteredQuotes.map((q) => ({
        Cotización: q.quote_number,
        Fecha: q.created_at.slice(0, 10),
        Cliente: `${q.first_name} ${q.last_name}`,
        Proyecto: q.project_name,
        Niveles: q.total_levels || 1,
        Estado: q.status.toUpperCase(),
        Subtotal: q.subtotal,
        IVA: q.tax_amount,
        Total: q.total,
        Responsable: q.creator_name,
      }))
    );
  };

  const exportQuotesReportPDF = () => {
    exportReportPDF(
      'Reporte General de Cotizaciones',
      ['Número', 'Fecha', 'Cliente', 'Proyecto', 'Estado', 'Responsable', 'Total'],
      filteredQuotes.map((q) => [
        q.quote_number,
        q.created_at.slice(0, 10),
        `${q.first_name} ${q.last_name}`,
        q.project_name,
        q.status.toUpperCase(),
        q.creator_name,
        formatCurrency(q.total, sym),
      ]),
      settings,
      'Reporte_Cotizaciones.pdf'
    );
  };

  const exportVisitsExcel = () => {
    exportToExcel(
      'Reporte_Visitas_SIC.xlsx',
      'Visitas',
      visits.map((v) => ({
        Fecha: v.scheduled_date,
        Hora: v.scheduled_time,
        Tipo: v.visit_type,
        Título: v.title,
        Cliente: `${v.first_name} ${v.last_name}`,
        Dirección: v.address,
        Estado: v.status,
        Técnicos: v.assignees.map((a) => a.full_name).join(', '),
      }))
    );
  };

  const exportVisitsReportPDF = () => {
    exportReportPDF(
      'Reporte de Visitas en Campo',
      ['Fecha', 'Hora', 'Tipo', 'Título', 'Cliente', 'Estado', 'Técnicos'],
      visits.map((v) => [
        v.scheduled_date,
        v.scheduled_time,
        v.visit_type,
        v.title,
        `${v.first_name} ${v.last_name}`,
        v.status.toUpperCase(),
        v.assignees.map((a) => a.full_name).join(', '),
      ]),
      settings,
      'Reporte_Visitas.pdf'
    );
  };

  const exportSalesReportPDF = () => {
    exportReportPDF(
      'Reporte de Ventas Directas',
      ['Venta #', 'Fecha', 'Cliente', 'Vendedor', 'Método', 'Total'],
      sales.map((s) => [
        s.sale_number,
        s.created_at.slice(0, 10),
        s.first_name ? `${s.first_name} ${s.last_name}` : 'Consumidor Final',
        s.seller_name,
        s.payment_method.toUpperCase(),
        formatCurrency(s.total, sym),
      ]),
      settings,
      'Reporte_Ventas.pdf'
    );
  };

  const totalFiltered = filteredQuotes.reduce((s, q) => s + q.total, 0);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-blue-700" />
          <h2 className="text-base font-bold text-slate-900">Reportes Avanzados (PDF y Excel)</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Desde</label>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Hasta</label>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Estado</label>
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
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Cliente</label>
            <select value={clientId} onChange={(e) => setClientId(Number(e.target.value))} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white">
              <option value={0}>Todos</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Categoría</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white">
              <option value="todas">Todas</option>
              <option value="ventanas">Ventanas</option>
              <option value="puertas">Puertas</option>
              <option value="barandas">Barandas</option>
              <option value="portones">Portones</option>
              <option value="estructuras">Estructuras</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Trabajador</label>
            <select value={worker} onChange={(e) => setWorker(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white">
              <option value="todos">Todos</option>
              {staff.map((u) => (
                <option key={u.id} value={u.full_name}>{u.full_name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <p className="text-xs text-slate-600">
            Mostrando <strong>{filteredQuotes.length}</strong> cotizaciones • Total filtrado:{' '}
            <strong className="text-slate-900">{formatCurrency(totalFiltered, sym)}</strong>
          </p>
          <div className="flex flex-wrap gap-2">
            <button onClick={exportQuotesReportPDF} className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <FileDown className="w-4 h-4" />
              Cotizaciones PDF
            </button>
            <button onClick={exportQuotesExcel} className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <FileSpreadsheet className="w-4 h-4" />
              Cotizaciones Excel
            </button>
            <button onClick={exportVisitsReportPDF} className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <FileDown className="w-4 h-4 text-blue-700" />
              Visitas PDF
            </button>
            <button onClick={exportVisitsExcel} className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Visitas Excel
            </button>
            <button onClick={exportSalesReportPDF} className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <FileDown className="w-4 h-4 text-blue-700" />
              Ventas PDF
            </button>
          </div>
        </div>
      </div>

      {/* Preview Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 overflow-x-auto">
        <table className="w-full text-left text-xs">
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
                  <button onClick={() => exportQuotePDF(q, settings, 'quote')} className="inline-flex items-center gap-1 text-blue-700 hover:underline font-semibold cursor-pointer">
                    <FileDown className="w-3.5 h-3.5" />
                    PDF
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
