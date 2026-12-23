import React, { useEffect, useState } from 'react';
import { Landmark, Plus, FileSpreadsheet, X, CheckCircle2, Search, Pencil, Trash2, TrendingUp } from 'lucide-react';
import { apiFetch } from '../api';
import { exportToExcel, formatCurrency } from '../utils/exports';
import type { CompanySettings, Credit } from '../types';

interface CreditsPageProps {
  settings: CompanySettings;
}

export const CreditsPage: React.FC<CreditsPageProps> = ({ settings }) => {
  const [credits, setCredits] = useState<Credit[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [toast, setToast] = useState('');

  const [showCreditModal, setShowCreditModal] = useState(false);
  const [editingCreditId, setEditingCreditId] = useState<number | null>(null);
  const [payCredit, setPayCredit] = useState<Credit | null>(null);
  const [extendCredit, setExtendCredit] = useState<Credit | null>(null);

  const [cForm, setCForm] = useState({
    lender_name: '',
    concept: '',
    total_amount: 0,
    start_date: new Date().toISOString().slice(0, 10),
    due_date: '',
    notes: '',
  });

  const [pForm, setPForm] = useState({
    amount: 0,
    payment_date: new Date().toISOString().slice(0, 10),
    payment_method: 'transferencia',
    reference: '',
    notes: '',
  });

  const [extForm, setExtForm] = useState({ added_amount: 0, reason: '' });

  const sym = settings.currency_symbol || 'Q';

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 5500);
  };

  const load = async () => {
    const data = await apiFetch<Credit[]>('/api/credits');
    setCredits(data);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const openNew = () => {
    setEditingCreditId(null);
    setCForm({ lender_name: '', concept: '', total_amount: 0, start_date: new Date().toISOString().slice(0, 10), due_date: '', notes: '' });
    setShowCreditModal(true);
  };

  const openEdit = (c: Credit) => {
    setEditingCreditId(c.id);
    setCForm({
      lender_name: c.lender_name,
      concept: c.concept,
      total_amount: Number(c.total_amount || 0),
      start_date: c.start_date,
      due_date: c.due_date || '',
      notes: c.notes || '',
    });
    setShowCreditModal(true);
  };

  const handleSaveCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingCreditId) {
      await apiFetch(`/api/credits/${editingCreditId}`, { method: 'PUT', body: JSON.stringify(cForm) });
      showToast('Línea de crédito actualizada.');
    } else {
      await apiFetch('/api/credits', { method: 'POST', body: JSON.stringify(cForm) });
      showToast('Línea de crédito creada.');
    }
    setShowCreditModal(false);
    await load();
  };

  const handleDeleteCredit = async (id: number) => {
    if (!confirm('¿Eliminar esta línea de crédito y su historial?')) return;
    await apiFetch(`/api/credits/${id}`, { method: 'DELETE' });
    showToast('Crédito eliminado.');
    await load();
  };

  const handleExtendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extendCredit) return;
    await apiFetch(`/api/credits/${extendCredit.id}/extend`, { method: 'PATCH', body: JSON.stringify(extForm) });
    setExtendCredit(null);
    setExtForm({ added_amount: 0, reason: '' });
    showToast('Crédito ampliado correctamente.');
    await load();
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payCredit) return;
    const res = await apiFetch<{ ok: boolean; liquidated: boolean }>(`/api/credits/${payCredit.id}/payments`, {
      method: 'POST',
      body: JSON.stringify(pForm),
    });
    const lender = payCredit.lender_name;
    setPayCredit(null);
    setPForm({ amount: 0, payment_date: new Date().toISOString().slice(0, 10), payment_method: 'transferencia', reference: '', notes: '' });
    if (res.liquidated) {
      showToast(`¡Felicidades! El crédito con ${lender} ha sido pagado y liquidado en su totalidad.`);
    } else {
      showToast('Abono registrado correctamente.');
    }
    await load();
  };

  const filtered = credits.filter((c) => {
    if (statusFilter !== 'todos' && c.status !== statusFilter) return false;
    const text = `${c.lender_name} ${c.concept} ${c.notes}`.toLowerCase();
    return text.includes(search.toLowerCase());
  });

  // Safe numeric summation (fixes Q NaN bug)
  const totalApproved = filtered.reduce((s, c) => s + Number(c.total_amount || 0), 0);
  const totalPaid = filtered.reduce((s, c) => s + Number(c.paid_total || 0), 0);
  const totalPending = filtered.reduce((s, c) => s + Number(c.pending_balance || 0), 0);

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
            <h2 className="text-base font-bold text-slate-900">Control de Créditos y Cuentas por Pagar</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Líneas de crédito, ampliaciones, abonos auditados por usuario y liquidaciones.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() =>
                exportToExcel(
                  'Creditos_Cuentas_Pagar_SIC.xlsx',
                  'Creditos',
                  filtered.map((c) => ({
                    Empresa_Otorgante: c.lender_name,
                    Concepto: c.concept,
                    Monto_Aprobado: Number(c.total_amount || 0),
                    Subtotal_Abonado: Number(c.paid_total || 0),
                    Saldo_Pendiente: Number(c.pending_balance || 0),
                    Fecha_Inicio: c.start_date,
                    Vencimiento: c.due_date,
                    Estado: c.status.toUpperCase(),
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
              Nuevo Crédito
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por empresa otorgante o concepto..." className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <option value="todos">Estado: Todos</option>
            <option value="activo">Activos</option>
            <option value="liquidado">Liquidados</option>
          </select>
        </div>
      </div>

      {/* Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Total Créditos Aprobados</p>
          <p className="text-2xl font-bold text-slate-900 mt-2">{formatCurrency(totalApproved, sym)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Subtotal Abonado</p>
          <p className="text-2xl font-bold text-emerald-700 mt-2">{formatCurrency(totalPaid, sym)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Saldo Total Pendiente</p>
          <p className="text-2xl font-bold text-rose-600 mt-2">{formatCurrency(totalPending, sym)}</p>
        </div>
      </div>

      {/* Credit Cards */}
      <div className="space-y-4">
        {filtered.map((c) => {
          const totalAmt = Number(c.total_amount || 0);
          const paidAmt = Number(c.paid_total || 0);
          const pendingAmt = Number(c.pending_balance || 0);
          const pct = totalAmt > 0 ? Math.min(100, Math.round((paidAmt / totalAmt) * 100)) : 0;

          return (
            <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Landmark className="w-4 h-4 text-blue-700" />
                    <h3 className="text-base font-bold text-slate-900">{c.lender_name}</h3>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${c.status === 'liquidado' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}>
                      {c.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{c.concept}</p>
                  <p className="text-[11px] text-slate-400">
                    Inicio: {c.start_date} {c.due_date ? `• Vence: ${c.due_date}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-xs">
                    <span className="text-slate-500 block">Aprobado</span>
                    <span className="font-bold text-slate-900">{formatCurrency(totalAmt, sym)}</span>
                  </div>
                  <div className="text-xs">
                    <span className="text-slate-500 block">Abonado</span>
                    <span className="font-bold text-emerald-700">{formatCurrency(paidAmt, sym)}</span>
                  </div>
                  <div className="text-xs">
                    <span className="text-slate-500 block">Pendiente</span>
                    <span className="font-bold text-rose-600 text-sm">{formatCurrency(pendingAmt, sym)}</span>
                  </div>

                  {c.status === 'activo' && (
                    <button onClick={() => setPayCredit(c)} className="px-3 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer">
                      + Abonar
                    </button>
                  )}

                  <button onClick={() => setExtendCredit(c)} className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold flex items-center gap-1 cursor-pointer">
                    <TrendingUp className="w-3.5 h-3.5" />
                    Ampliar
                  </button>

                  <button onClick={() => openEdit(c)} className="p-1.5 text-slate-500 hover:text-blue-700 cursor-pointer"><Pencil className="w-4 h-4" /></button>
                  <button onClick={() => handleDeleteCredit(c.id)} className="p-1.5 text-rose-500 hover:text-rose-700 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                  <span>Progreso de liquidación</span>
                  <span className="font-semibold">{pct}%</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>

              {c.extensions && c.extensions.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-100 text-xs space-y-1">
                  <p className="font-bold text-amber-900">Ampliaciones registradas:</p>
                  {c.extensions.map((ex) => (
                    <p key={ex.id} className="text-amber-800">
                      +{formatCurrency(Number(ex.added_amount), sym)} el {ex.created_at.slice(0, 10)} por {ex.user_name} — {ex.reason}
                    </p>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-slate-100">
                <p className="text-xs font-bold text-slate-700 mb-2">Bitácora de Abonos ({c.payments.length})</p>
                {c.payments.length === 0 ? (
                  <p className="text-xs text-slate-400">Aún no se han registrado abonos.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {c.payments.map((p) => (
                      <div key={p.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs flex justify-between items-start gap-2">
                        <div>
                          <p className="font-semibold text-slate-800">{p.payment_date}</p>
                          <p className="text-[11px] text-slate-500 capitalize">{p.payment_method} {p.reference ? `• ${p.reference}` : ''}</p>
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            Registró: <strong>{p.registered_by_name || 'Sistema'}</strong>
                            {p.created_at ? ` • ${p.created_at.slice(0, 16)}` : ''}
                          </p>
                        </div>
                        <span className="font-bold text-emerald-700 shrink-0">{formatCurrency(Number(p.amount), sym)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal New / Edit Credit */}
      {showCreditModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{editingCreditId ? 'Editar Línea de Crédito' : 'Nueva Línea de Crédito'}</h3>
                <p className="text-xs text-slate-500">Registra los datos del proveedor o entidad financiera y monto aprobado.</p>
              </div>
              <button onClick={() => setShowCreditModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveCredit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Empresa Otorgante / Banco *</label>
                <input required value={cForm.lender_name} onChange={(e) => setCForm({ ...cForm, lender_name: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Concepto / Referencia *</label>
                <input required value={cForm.concept} onChange={(e) => setCForm({ ...cForm, concept: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Monto Total Aprobado ({sym}) *</label>
                <input type="number" step="0.01" required value={cForm.total_amount || ''} onChange={(e) => setCForm({ ...cForm, total_amount: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha Inicio *</label>
                  <input type="date" required value={cForm.start_date} onChange={(e) => setCForm({ ...cForm, start_date: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha Vencimiento</label>
                  <input type="date" value={cForm.due_date} onChange={(e) => setCForm({ ...cForm, due_date: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notas</label>
                <input value={cForm.notes} onChange={(e) => setCForm({ ...cForm, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreditModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold cursor-pointer">Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Extend Credit */}
      {extendCredit && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Ampliar Crédito: {extendCredit.lender_name}</h3>
              <p className="text-xs text-slate-500">Aumenta el monto aprobado registrando la fecha y motivo.</p>
            </div>
            <form onSubmit={handleExtendSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Monto Adicional ({sym}) *</label>
                <input type="number" step="0.01" min={1} required value={extForm.added_amount || ''} onChange={(e) => setExtForm({ ...extForm, added_amount: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Motivo de Ampliación *</label>
                <input required value={extForm.reason} onChange={(e) => setExtForm({ ...extForm, reason: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setExtendCredit(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold cursor-pointer">Confirmar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Add Payment */}
      {payCredit && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Registrar Abono a Crédito</h3>
              <p className="text-xs text-slate-500">
                {payCredit.lender_name} • Saldo pendiente: {formatCurrency(Number(payCredit.pending_balance), sym)}
              </p>
            </div>
            <form onSubmit={handleAddPayment} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Monto del Abono ({sym}) *</label>
                <input type="number" step="0.01" required value={pForm.amount || ''} onChange={(e) => setPForm({ ...pForm, amount: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha *</label>
                  <input type="date" required value={pForm.payment_date} onChange={(e) => setPForm({ ...pForm, payment_date: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Método de Pago</label>
                  <select value={pForm.payment_method} onChange={(e) => setPForm({ ...pForm, payment_method: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                    <option value="transferencia">Transferencia</option>
                    <option value="cheque">Cheque</option>
                    <option value="efectivo">Efectivo</option>
                    <option value="deposito">Depósito</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Referencia / Boleta</label>
                <input value={pForm.reference} onChange={(e) => setPForm({ ...pForm, reference: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayCredit(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer">
                  <CheckCircle2 className="w-4 h-4" />
                  Registrar Abono
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
