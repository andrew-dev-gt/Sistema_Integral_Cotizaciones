import React, { useEffect, useState } from 'react';
import { Wallet, Plus, Calendar, FileSpreadsheet, X, Search, Pencil, Trash2, AlertOctagon, History } from 'lucide-react';
import { apiFetch } from '../api';
import { exportToExcel, formatCurrency } from '../utils/exports';
import type { CompanySettings, PayrollHistoryEntry, PayrollPayment, UserRecord } from '../types';

interface PayrollPageProps {
  settings: CompanySettings;
}

export const PayrollPage: React.FC<PayrollPageProps> = ({ settings }) => {
  const [isAdmin, setIsAdmin] = useState(false);
  const [employees, setEmployees] = useState<UserRecord[]>([]);
  const [payments, setPayments] = useState<PayrollPayment[]>([]);
  const [history, setHistory] = useState<PayrollHistoryEntry[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [toast, setToast] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editingPaymentId, setEditingPaymentId] = useState<number | null>(null);
  const [adjustPayment, setAdjustPayment] = useState<PayrollPayment | null>(null);
  const [adjustForm, setAdjustForm] = useState<{ action_type: 'descontado' | 'anulado'; deduction_amount: number; justification: string }>({
    action_type: 'descontado',
    deduction_amount: 0,
    justification: '',
  });

  const [form, setForm] = useState({
    user_id: 0,
    payment_type: 'egreso_sueldo',
    remuneration_scheme: 'mensual',
    amount: 0,
    payment_date: new Date().toISOString().slice(0, 10),
    next_scheduled_date: '',
    project_ref: '',
    status: 'pagado',
    notes: '',
  });

  const sym = settings.currency_symbol || 'Q';

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 5000);
  };

  const load = async () => {
    const res = await apiFetch<{
      isAdmin: boolean;
      employees: UserRecord[];
      payments: PayrollPayment[];
      history?: PayrollHistoryEntry[];
    }>('/api/payroll/summary');
    setIsAdmin(res.isAdmin);
    setEmployees(res.employees);
    setPayments(res.payments);
    setHistory(res.history || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const openNew = () => {
    setEditingPaymentId(null);
    setForm({
      user_id: 0,
      payment_type: 'egreso_sueldo',
      remuneration_scheme: 'mensual',
      amount: 0,
      payment_date: new Date().toISOString().slice(0, 10),
      next_scheduled_date: '',
      project_ref: '',
      status: 'pagado',
      notes: '',
    });
    setShowModal(true);
  };

  const openEdit = (p: PayrollPayment) => {
    setEditingPaymentId(p.id);
    setForm({
      user_id: p.user_id,
      payment_type: p.payment_type,
      remuneration_scheme: p.remuneration_scheme,
      amount: Number(p.amount || 0),
      payment_date: p.payment_date,
      next_scheduled_date: p.next_scheduled_date || '',
      project_ref: p.project_ref || '',
      status: p.status,
      notes: p.notes || '',
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingPaymentId) {
      await apiFetch(`/api/payroll/payments/${editingPaymentId}`, { method: 'PUT', body: JSON.stringify(form) });
      showToast(form.status === 'pagado' ? '¡Sueldo pagado y actualizado con éxito!' : 'Registro de planilla actualizado.');
    } else {
      if (!form.user_id) return alert('Seleccione un colaborador.');
      await apiFetch('/api/payroll/payments', { method: 'POST', body: JSON.stringify(form) });
      showToast(form.status === 'pagado' ? '¡Sueldo pagado y registrado con éxito!' : 'Pago programado registrado.');
    }
    setShowModal(false);
    await load();
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustPayment) return;
    await apiFetch(`/api/payroll/payments/${adjustPayment.id}/adjust`, {
      method: 'PATCH',
      body: JSON.stringify(adjustForm),
    });
    setAdjustPayment(null);
    setAdjustForm({ action_type: 'descontado', deduction_amount: 0, justification: '' });
    showToast('Descuento aplicado correctamente manteniendo el saldo restante.');
    await load();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Eliminar este registro de planilla?')) return;
    await apiFetch(`/api/payroll/payments/${id}`, { method: 'DELETE' });
    showToast('Registro eliminado.');
    await load();
  };

  const filtered = payments.filter((p) => {
    if (statusFilter !== 'todos' && p.status !== statusFilter) return false;
    const text = `${p.employee_name || ''} ${p.project_ref || ''} ${p.notes || ''} ${p.justification || ''}`.toLowerCase();
    return text.includes(search.toLowerCase());
  });

  // Include 'pagado' and 'descontado' (remaining paid amount) in totalPaid so deducting doesn't wipe total!
  const totalPaid = filtered
    .filter((p) => p.status === 'pagado' || p.status === 'descontado')
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  const totalScheduled = filtered.filter((p) => p.status === 'programado').reduce((s, p) => s + Number(p.amount || 0), 0);

  return (
    <div className="space-y-5">
      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
          <span>✓ {toast}</span>
          <button onClick={() => setToast('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Header & Search */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {isAdmin ? 'Gestión Administrativa de Planillas y Sueldos' : 'Mi Portal Salarial y Fechas de Pago'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdmin
                ? 'Control de desembolsos, descuentos con justificación e historial de cambios.'
                : 'Consulta privada de su historial salarial, montos recibidos y próximas fechas programadas.'}
            </p>
          </div>

          {isAdmin && (
            <div className="flex gap-2">
              <button
                onClick={() =>
                  exportToExcel(
                    'Planilla_Sueldos_SIC.xlsx',
                    'Planilla',
                    filtered.map((p) => ({
                      Colaborador: p.employee_name || '-',
                      Esquema: p.remuneration_scheme,
                      Monto_Final: Number(p.amount || 0),
                      Descuento: Number(p.deduction_amount || 0),
                      Fecha_Pago: p.payment_date,
                      Estado: p.status,
                      Justificación: p.justification || '',
                      Notas: p.notes,
                    }))
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                Excel
              </button>
              <button onClick={openNew} className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                <Plus className="w-4 h-4" />
                Agregar Pago
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por colaborador, obra o justificación..." className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <option value="todos">Estado: Todos</option>
            <option value="pagado">Pagado</option>
            <option value="programado">Programado</option>
            <option value="descontado">Descontado</option>
            <option value="anulado">Anulado</option>
          </select>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Total Pagado (Neto)</p>
          <p className="text-2xl font-bold text-slate-900 mt-2">{formatCurrency(totalPaid, sym)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Pagos Programados</p>
          <p className="text-2xl font-bold text-blue-700 mt-2">{formatCurrency(totalScheduled, sym)}</p>
        </div>
        {!isAdmin && employees[0] && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-xs font-semibold text-slate-500 uppercase">Próxima Fecha Programada</p>
            <p className="text-lg font-bold text-emerald-700 mt-2 flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              {employees[0].next_payment_date || 'Por definir'}
            </p>
            <p className="text-xs text-slate-500 capitalize">Modalidad: {employees[0].remuneration_type.replace('_', ' ')}</p>
          </div>
        )}
      </div>

      {/* Payment History Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex items-center gap-2 mb-3">
          <Wallet className="w-4 h-4 text-blue-700" />
          <h3 className="text-sm font-bold text-slate-900">Pagos y Desembolsos</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                {isAdmin && <th className="pb-2">Colaborador</th>}
                <th className="pb-2">Fecha</th>
                <th className="pb-2">Esquema</th>
                <th className="pb-2">Detalle / Justificación</th>
                <th className="pb-2">Estado</th>
                <th className="pb-2 text-right">Monto Neto</th>
                {isAdmin && <th className="pb-2 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => (
                <tr key={p.id}>
                  {isAdmin && <td className="py-2.5 font-semibold text-slate-800">{p.employee_name}</td>}
                  <td className="py-2.5 text-slate-600">{p.payment_date}</td>
                  <td className="py-2.5 capitalize text-slate-600">{p.remuneration_scheme.replace('_', ' ')}</td>
                  <td className="py-2.5 text-slate-600">
                    {p.payment_type.replace('_', ' ')} {p.project_ref ? `(${p.project_ref})` : ''}
                    {p.notes ? <span className="block text-[11px] text-slate-400">{p.notes}</span> : null}
                    {p.justification ? (
                      <span className="block text-[11px] text-rose-600 font-medium">
                        Descuento ({formatCurrency(Number(p.deduction_amount || 0), sym)}): {p.justification}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2.5">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${p.status === 'pagado' ? 'bg-emerald-50 text-emerald-700' : p.status === 'programado' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-800'}`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="py-2.5 text-right font-bold text-slate-900">{formatCurrency(Number(p.amount || 0), sym)}</td>
                  {isAdmin && (
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button onClick={() => openEdit(p)} className="p-1 text-slate-500 hover:text-blue-700 cursor-pointer" title="Editar"><Pencil className="w-3.5 h-3.5" /></button>
                        <button onClick={() => { setAdjustPayment(p); setAdjustForm({ action_type: 'descontado', deduction_amount: 0, justification: '' }); }} className="p-1 text-amber-600 hover:text-amber-800 cursor-pointer" title="Descontar o Anular"><AlertOctagon className="w-3.5 h-3.5" /></button>
                        <button onClick={() => handleDelete(p.id)} className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer" title="Eliminar"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payroll Change History (Admin) */}
      {isAdmin && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-blue-700" />
            <h3 className="text-sm font-bold text-slate-900">Historial de Cambios en Planilla</h3>
          </div>
          {history.length === 0 ? (
            <p className="text-xs text-slate-500">Sin cambios registrados aún.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {history.map((h) => (
                <div key={h.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <strong className="text-slate-800">{h.user_name}:</strong> <span className="text-slate-600">{h.action_summary}</span>
                  </div>
                  <span className="text-[11px] text-slate-400">{h.created_at.slice(0, 16)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Register / Edit Payment */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{editingPaymentId ? 'Editar Registro de Planilla' : 'Agregar Pago de Planilla'}</h3>
                <p className="text-xs text-slate-500">Registra o actualiza un desembolso de sueldo, bono o pago por obra.</p>
              </div>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSave} className="space-y-3">
              {!editingPaymentId && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Colaborador *</label>
                  <select
                    required
                    value={form.user_id}
                    onChange={(e) => {
                      const uid = Number(e.target.value);
                      const emp = employees.find((x) => x.id === uid);
                      setForm({ ...form, user_id: uid, remuneration_scheme: emp?.remuneration_type || 'mensual', amount: Number(emp?.base_salary || 0) });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                  >
                    <option value={0}>-- Seleccionar Colaborador --</option>
                    {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.full_name}</option>)}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Esquema de Pago</label>
                  <select value={form.remuneration_scheme} onChange={(e) => setForm({ ...form, remuneration_scheme: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                    <option value="semanal">Semanal</option>
                    <option value="mensual">Mensual</option>
                    <option value="por_obra">Por Obra</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Estado</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                    <option value="pagado">Pagado</option>
                    <option value="programado">Programado</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Monto ({sym}) *</label>
                  <input type="number" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha de Pago *</label>
                  <input type="date" required value={form.payment_date} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Próxima Fecha</label>
                  <input type="date" value={form.next_scheduled_date} onChange={(e) => setForm({ ...form, next_scheduled_date: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ref. Obra / Proyecto</label>
                  <input value={form.project_ref} onChange={(e) => setForm({ ...form, project_ref: e.target.value })} placeholder="Ej. COT-2026-001" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Observaciones</label>
                <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold cursor-pointer">Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Deduct / Cancel */}
      {adjustPayment && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Aplicar Descuento o Anulación</h3>
              <p className="text-xs text-slate-500">
                Colaborador: <strong>{adjustPayment.employee_name}</strong> • Monto actual: {formatCurrency(Number(adjustPayment.amount), sym)}
              </p>
            </div>
            <form onSubmit={handleAdjustSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo de Ajuste *</label>
                <select value={adjustForm.action_type} onChange={(e) => setAdjustForm({ ...adjustForm, action_type: e.target.value as 'descontado' | 'anulado' })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                  <option value="descontado">Aplicar Descuento Parcial (resta solo este monto)</option>
                  <option value="anulado">Anular Pago Total</option>
                </select>
              </div>
              {adjustForm.action_type === 'descontado' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Monto a Descontar ({sym}) *</label>
                  <input type="number" step="0.01" required min={0.01} max={Number(adjustPayment.amount)} value={adjustForm.deduction_amount || ''} onChange={(e) => setAdjustForm({ ...adjustForm, deduction_amount: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Justificación Obligatoria *</label>
                <textarea rows={3} required value={adjustForm.justification} onChange={(e) => setAdjustForm({ ...adjustForm, justification: e.target.value })} placeholder="Motivo del descuento o anulación..." className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAdjustPayment(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer">Registrar Ajuste</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
