import React, { useEffect, useState } from 'react';
import {
  Plus,
  Search,
  FileDown,
  Wrench,
  Trash2,
  X,
  CheckCircle2,
  FileSpreadsheet,
  Pencil,
  History,
  Layers,
  PackageSearch,
  MessageCircle,
  UserPlus,
} from 'lucide-react';
import { apiFetch } from '../api';
import { buildWhatsAppUrl, exportQuotePDF, exportToExcel, formatCurrency } from '../utils/exports';
import { QuickClientModal } from '../components/QuickClientModal';
import type {
  AuthUser,
  Client,
  ColorOption,
  CompanySettings,
  InventoryItem,
  Quote,
  QuoteCategory,
  QuoteItem,
  QuoteStatus,
  SubcategoryOption,
  UserRecord,
} from '../types';

interface QuotesPageProps {
  user: AuthUser;
  settings: CompanySettings;
}

const STATUS_STYLES: Record<QuoteStatus, string> = {
  borrador: 'bg-slate-100 text-slate-700',
  enviada: 'bg-blue-50 text-blue-700 border border-blue-200',
  aprobada: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  en_taller: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
  finalizada: 'bg-teal-50 text-teal-700 border border-teal-200',
  rechazada: 'bg-rose-50 text-rose-700 border border-rose-200',
};

const CATEGORIES: Array<{ value: QuoteCategory; label: string }> = [
  { value: 'ventanas', label: 'Ventanas' },
  { value: 'puertas', label: 'Puertas' },
  { value: 'barandas', label: 'Barandas' },
  { value: 'portones', label: 'Portones' },
  { value: 'estructuras', label: 'Estructuras Personalizadas' },
];

const ROOM_SUGGESTIONS = ['Sala', 'Comedor', 'Cocina', 'Dormitorio Principal', 'Dormitorio Secundario', 'Baño', 'Balcón / Terraza', 'Garaje / Fachada', 'Oficina', 'Bodega'];

export const QuotesPage: React.FC<QuotesPageProps> = ({ user, settings }) => {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [staff, setStaff] = useState<UserRecord[]>([]);
  const [colors, setColors] = useState<ColorOption[]>([]);
  const [subcategories, setSubcategories] = useState<SubcategoryOption[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todas');
  const [workerFilter, setWorkerFilter] = useState('todos');
  const [clientFilter, setClientFilter] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState('todas');

  // UI state
  const [toast, setToast] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [showQuickClient, setShowQuickClient] = useState(false);
  const [editingQuoteId, setEditingQuoteId] = useState<number | null>(null);
  const [historyQuote, setHistoryQuote] = useState<Quote | null>(null);
  const [invPickerIdx, setInvPickerIdx] = useState<number | null>(null);
  const [newColorInput, setNewColorInput] = useState('');
  const [newSubcatInput, setNewSubcatInput] = useState('');

  // Quote form state
  const [clientId, setClientId] = useState<number>(0);
  const [projectName, setProjectName] = useState('');
  const [projectAddress, setProjectAddress] = useState('');
  const [totalLevels, setTotalLevels] = useState(1);
  const [discountType, setDiscountType] = useState<'amount' | 'percent'>('amount');
  const [discountValue, setDiscountValue] = useState(0);
  const [applyTax, setApplyTax] = useState(true);
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [changeNote, setChangeNote] = useState('');
  const [items, setItems] = useState<QuoteItem[]>([]);

  const sym = settings.currency_symbol || 'Q';
  const canEdit = user.role !== 'lector' && user.role !== 'taller';

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadData = async () => {
    const [qData, cData, uData, catData, invData] = await Promise.all([
      apiFetch<Quote[]>('/api/quotes'),
      apiFetch<Client[]>('/api/clients'),
      apiFetch<UserRecord[]>('/api/users'),
      apiFetch<{ colors: ColorOption[]; subcategories: SubcategoryOption[] }>('/api/catalogs'),
      apiFetch<{ items: InventoryItem[] }>('/api/inventory'),
    ]);
    setQuotes(qData);
    setClients(cData);
    setStaff(uData);
    setColors(catData.colors);
    setSubcategories(catData.subcategories);
    setInventoryItems(invData.items);
  };

  useEffect(() => {
    loadData().catch(() => {});
  }, []);

  // Exact requested formula: (Total Metros * Costo de material) + Mano de obra + Margen
  const recalcItem = (it: QuoteItem): QuoteItem => {
    const w = it.width === '' ? 0 : Number(it.width);
    const h = it.height === '' ? 0 : Number(it.height);
    const lm = it.linear_meters === '' ? 0 : Number(it.linear_meters);
    const totalMeters = it.measure_mode === 'lineal' ? Math.max(0, lm) : Math.max(0, Number((w * h).toFixed(4)));
    const mat = it.material_cost === '' ? 0 : Number(it.material_cost);
    const lab = it.labor_cost === '' ? 0 : Number(it.labor_cost);
    const margin = it.margin_pct === '' ? 0 : Number(it.margin_pct);

    const unit = Number((totalMeters * mat + lab + margin).toFixed(2));
    const ppm = totalMeters > 0 ? Number((unit / totalMeters).toFixed(2)) : 0;
    const line = Number((unit * Math.max(1, Number(it.quantity || 1))).toFixed(2));
    return { ...it, total_meters: totalMeters, price_per_meter: ppm, unit_price: unit, line_total: line };
  };

  const blankItem = (idx = 1): QuoteItem => ({
    category: 'ventanas',
    subcategory: 'Corrediza',
    floor_level: 'Nivel 1',
    room_area: '',
    code: `EL-${String(idx).padStart(2, '0')}`,
    name: '',
    measure_mode: 'area',
    width: '',
    height: '',
    linear_meters: '',
    total_meters: 0,
    price_per_meter: 0,
    color_finish: colors[0]?.name || 'Blanco',
    material_spec: '',
    quantity: 1,
    material_cost: '',
    labor_cost: '',
    margin_pct: '',
    unit_price: 0,
    line_total: 0,
  });

  const openNewModal = () => {
    setEditingQuoteId(null);
    setClientId(0);
    setProjectName('');
    setProjectAddress('');
    setTotalLevels(1);
    setDiscountType('amount');
    setDiscountValue(0);
    setApplyTax(true);
    setValidUntil('');
    setNotes('');
    setChangeNote('');
    setItems([blankItem(1)]);
    setShowModal(true);
  };

  const openEditModal = (q: Quote) => {
    setEditingQuoteId(q.id);
    setClientId(q.client_id);
    setProjectName(q.project_name);
    setProjectAddress(q.project_address);
    setTotalLevels(q.total_levels || 1);
    setDiscountType(q.discount_type || 'amount');
    setDiscountValue(q.discount_value ?? q.discount ?? 0);
    setApplyTax(Boolean(q.apply_tax));
    setValidUntil(q.valid_until || '');
    setNotes(q.notes || '');
    setChangeNote('');
    setItems(q.items.map((it) => recalcItem({ ...it })));
    setShowModal(true);
  };

  const updateItem = (idx: number, patch: Partial<QuoteItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? recalcItem({ ...it, ...patch }) : it)));
  };

  const addItem = () => {
    setItems((prev) => [...prev, blankItem(prev.length + 1)]);
  };

  const removeItem = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddColor = async () => {
    if (!newColorInput.trim()) return;
    const created = await apiFetch<ColorOption>('/api/colors', {
      method: 'POST',
      body: JSON.stringify({ name: newColorInput.trim() }),
    });
    setColors((prev) => [...prev, created]);
    setNewColorInput('');
    showToast(`Color "${created.name}" agregado.`);
  };

  const handleAddSubcategory = async (cat: QuoteCategory) => {
    if (!newSubcatInput.trim()) return;
    const created = await apiFetch<SubcategoryOption>('/api/subcategories', {
      method: 'POST',
      body: JSON.stringify({ category: cat, name: newSubcatInput.trim() }),
    });
    setSubcategories((prev) => [...prev, created]);
    setNewSubcatInput('');
    showToast(`Subcategoría "${created.name}" agregada.`);
  };

  const formSubtotal = items.reduce((s, it) => s + it.line_total, 0);
  const formDiscountAmt =
    discountType === 'percent' ? (formSubtotal * Math.min(100, discountValue)) / 100 : Math.min(formSubtotal, discountValue);
  const formTaxable = Math.max(0, formSubtotal - formDiscountAmt);
  const formTax = applyTax ? (formTaxable * settings.tax_rate) / 100 : 0;
  const formTotal = formTaxable + formTax;

  const handleSaveQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) return alert('Seleccione un cliente.');
    const payload = {
      client_id: clientId,
      project_name: projectName,
      project_address: projectAddress,
      total_levels: totalLevels,
      status: 'enviada',
      discount_type: discountType,
      discount_value: discountValue,
      apply_tax: applyTax,
      valid_until: validUntil,
      notes,
      items: items.map((it) => ({
        ...it,
        width: it.width === '' ? 0 : Number(it.width),
        height: it.height === '' ? 0 : Number(it.height),
        linear_meters: it.linear_meters === '' ? 0 : Number(it.linear_meters),
        material_cost: it.material_cost === '' ? 0 : Number(it.material_cost),
        labor_cost: it.labor_cost === '' ? 0 : Number(it.labor_cost),
        margin_pct: it.margin_pct === '' ? 0 : Number(it.margin_pct),
      })),
      change_note: changeNote,
    };

    if (editingQuoteId) {
      await apiFetch(`/api/quotes/${editingQuoteId}`, { method: 'PUT', body: JSON.stringify(payload) });
      showToast('Cotización actualizada y registrada en bitácora.');
    } else {
      await apiFetch('/api/quotes', { method: 'POST', body: JSON.stringify(payload) });
      showToast('Cotización guardada correctamente.');
    }
    setShowModal(false);
    await loadData();
  };

  const handleSendWhatsAppPDF = (q: Quote) => {
    exportQuotePDF(q, settings, 'quote');
    const msg = `Hola ${q.first_name} ${q.last_name}, le saludamos de ${settings.company_name}. Le enviamos la cotización ${q.quote_number} para el proyecto "${q.project_name}" por un total de ${formatCurrency(q.total, sym)}. Adjuntamos el archivo PDF descargado con el detalle completo por nivel y ambiente.`;
    window.open(buildWhatsAppUrl(q.client_whatsapp, msg), '_blank');
  };

  const handleStatusChange = async (id: number, status: QuoteStatus) => {
    await apiFetch(`/api/quotes/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    showToast('Estado de cotización actualizado.');
    await loadData();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Eliminar esta cotización?')) return;
    await apiFetch(`/api/quotes/${id}`, { method: 'DELETE' });
    showToast('Cotización eliminada.');
    await loadData();
  };

  const levelOptions = Array.from({ length: Math.max(1, totalLevels) }, (_, i) => `Nivel ${i + 1}`).concat(['Sótano', 'Azotea']);

  const filtered = quotes.filter((q) => {
    if (statusFilter !== 'todas' && q.status !== statusFilter) return false;
    if (workerFilter !== 'todos' && q.creator_name !== workerFilter) return false;
    if (clientFilter && q.client_id !== clientFilter) return false;
    if (categoryFilter !== 'todas' && !q.items.some((it) => it.category === categoryFilter)) return false;
    const text = `${q.quote_number} ${q.project_name} ${q.first_name} ${q.last_name} ${q.creator_name}`.toLowerCase();
    return text.includes(search.toLowerCase());
  });

  const handleExportExcel = () => {
    const rows = filtered.map((q) => ({
      Número: q.quote_number,
      Fecha: q.created_at.slice(0, 10),
      Cliente: `${q.first_name} ${q.last_name}`,
      Proyecto: q.project_name,
      Niveles: q.total_levels || 1,
      Estado: q.status.toUpperCase(),
      Subtotal: q.subtotal,
      Descuento: q.discount,
      IVA: q.tax_amount,
      Total: q.total,
      Elaboró: q.creator_name,
    }));
    exportToExcel('Cotizaciones_SIC.xlsx', 'Cotizaciones', rows);
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
          <span>✓ {toast}</span>
          <button onClick={() => setToast('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por número, proyecto, cliente o trabajador..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={handleExportExcel} className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Excel
            </button>
            {canEdit && (
              <button onClick={openNewModal} className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                <Plus className="w-4 h-4" />
                Nueva Cotización
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <option value="todas">Estado: Todos</option>
            <option value="borrador">Borrador</option>
            <option value="enviada">Enviada</option>
            <option value="aprobada">Aprobada</option>
            <option value="en_taller">En Taller</option>
            <option value="finalizada">Finalizada</option>
            <option value="rechazada">Rechazada</option>
          </select>
          <select value={workerFilter} onChange={(e) => setWorkerFilter(e.target.value)} className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <option value="todos">Trabajador: Todos</option>
            {staff.map((u) => (
              <option key={u.id} value={u.full_name}>{u.full_name}</option>
            ))}
          </select>
          <select value={clientFilter} onChange={(e) => setClientFilter(Number(e.target.value))} className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <option value={0}>Cliente: Todos</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>
            ))}
          </select>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <option value="todas">Categoría: Todas</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Quotes List */}
      <div className="space-y-4">
        {filtered.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            No se encontraron cotizaciones con los filtros seleccionados.
          </div>
        )}

        {filtered.map((q) => {
          const groupedByLevel = q.items.reduce<Record<string, QuoteItem[]>>((acc, it) => {
            const lvl = it.floor_level || 'Nivel 1';
            if (!acc[lvl]) acc[lvl] = [];
            acc[lvl].push(it);
            return acc;
          }, {});

          return (
            <div key={q.id} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-blue-700">{q.quote_number}</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase ${STATUS_STYLES[q.status]}`}>
                      {q.status.replace('_', ' ')}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
                      <Layers className="w-3 h-3" />
                      {q.total_levels || 1} nivel(es)
                    </span>
                    <span className="text-xs text-slate-400">{q.created_at.slice(0, 10)}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{q.project_name}</h3>
                  <p className="text-xs text-slate-600">
                    Cliente: <strong className="text-slate-800">{q.first_name} {q.last_name}</strong> • {q.project_address}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Realizada por: <strong>{q.creator_name}</strong>
                    {q.updater_name && q.updater_name !== q.creator_name ? ` • Última edición: ${q.updater_name}` : ''}
                    {!q.apply_tax ? ' • Sin IVA' : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {user.role !== 'taller' && (
                    <div className="text-left sm:text-right mr-2">
                      <p className="text-[11px] text-slate-500 uppercase font-semibold">Total</p>
                      <p className="text-lg font-bold text-slate-900">{formatCurrency(q.total, sym)}</p>
                    </div>
                  )}

                  {canEdit && (
                    <>
                      <select
                        value={q.status}
                        onChange={(e) => handleStatusChange(q.id, e.target.value as QuoteStatus)}
                        className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
                      >
                        <option value="borrador">Borrador</option>
                        <option value="enviada">Enviada</option>
                        <option value="aprobada">Aprobada</option>
                        <option value="en_taller">En Taller</option>
                        <option value="finalizada">Finalizada</option>
                        <option value="rechazada">Rechazada</option>
                      </select>

                      <button onClick={() => openEditModal(q)} className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold flex items-center gap-1 cursor-pointer">
                        <Pencil className="w-3.5 h-3.5" />
                        Editar
                      </button>

                      <button
                        onClick={() => handleSendWhatsAppPDF(q)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        title="Descargar PDF y abrir WhatsApp del cliente"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp PDF
                      </button>
                    </>
                  )}

                  <button onClick={() => setHistoryQuote(q)} className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer">
                    <History className="w-3.5 h-3.5" />
                    Bitácora ({q.history?.length || 0})
                  </button>

                  {user.role !== 'taller' && (
                    <button onClick={() => exportQuotePDF(q, settings, 'quote')} className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold flex items-center gap-1 cursor-pointer">
                      <FileDown className="w-3.5 h-3.5" />
                      PDF
                    </button>
                  )}

                  <button onClick={() => exportQuotePDF(q, settings, 'workshop')} className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer">
                    <Wrench className="w-3.5 h-3.5" />
                    Taller
                  </button>

                  {(user.role === 'super_admin' || user.role === 'admin') && (
                    <button onClick={() => handleDelete(q.id)} className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-50 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Structured by Levels & Rooms */}
              <div className="pt-3 border-t border-slate-100 space-y-3">
                {Object.entries(groupedByLevel).map(([level, lvlItems]) => (
                  <div key={level} className="space-y-1.5">
                    <p className="text-xs font-bold text-blue-800 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      {level} ({lvlItems.length} elemento{lvlItems.length > 1 ? 's' : ''})
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {lvlItems.map((it, idx) => (
                        <div key={idx} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                          <div className="flex justify-between font-semibold text-slate-800">
                            <span>[{it.code}] {it.name}</span>
                            <span>x{it.quantity}</span>
                          </div>
                          {it.room_area && (
                            <p className="text-[11px] font-semibold text-indigo-700">Ambiente / Cuarto: {it.room_area}</p>
                          )}
                          <p className="text-slate-500 text-[11px] capitalize">
                            {it.category}{it.subcategory ? ` / ${it.subcategory}` : ''} • {it.color_finish}
                          </p>
                          <p className="text-slate-600 mt-0.5">
                            {it.measure_mode === 'lineal'
                              ? `${it.linear_meters} m lineales`
                              : `${it.width}×${it.height}m (${(Number(it.width || 0) * Number(it.height || 0)).toFixed(2)} m²)`}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Create / Edit Quote */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[94vh] flex flex-col shadow-xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingQuoteId ? 'Editar Cotización Existente' : 'Nueva Cotización y Ficha Técnica'}
                </h2>
                <p className="text-xs text-slate-500">
                  Fórmula: (Total Metros × Costo Material) + Mano de Obra + Margen. Ancho, Alto y Material son obligatorios.
                </p>
              </div>
              <button onClick={() => setShowModal(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuote} className="p-5 overflow-y-auto space-y-5 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">Cliente (Dueño de la obra) *</label>
                    <button
                      type="button"
                      onClick={() => setShowQuickClient(true)}
                      className="text-[11px] font-bold text-blue-700 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3 h-3" />
                      Nuevo Cliente
                    </button>
                  </div>
                  <select
                    required
                    value={clientId}
                    onChange={(e) => {
                      const cid = Number(e.target.value);
                      setClientId(cid);
                      const cl = clients.find((c) => c.id === cid);
                      if (cl && !projectAddress) setProjectAddress(cl.address);
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                  >
                    <option value={0}>-- Seleccionar Cliente --</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>{c.first_name} {c.last_name} ({c.phone})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre del Proyecto *</label>
                  <input required value={projectName} onChange={(e) => setProjectName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Niveles del Lugar *</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={totalLevels}
                    onChange={(e) => setTotalLevels(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Dirección del Proyecto</label>
                  <input value={projectAddress} onChange={(e) => setProjectAddress(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Válida hasta</label>
                  <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                {editingQuoteId && (
                  <div>
                    <label className="block text-xs font-semibold text-amber-700 mb-1">Motivo de Actualización</label>
                    <input
                      value={changeNote}
                      onChange={(e) => setChangeNote(e.target.value)}
                      placeholder="Ej. Se agregó ventana Nivel 2"
                      className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-xl text-sm"
                    />
                  </div>
                )}
              </div>

              {/* Quick Catalog Helpers */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <input value={newColorInput} onChange={(e) => setNewColorInput(e.target.value)} placeholder="Nuevo color..." className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
                  <button type="button" onClick={handleAddColor} className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer">+ Color</button>
                </div>
                <div className="flex items-center gap-1.5">
                  <input value={newSubcatInput} onChange={(e) => setNewSubcatInput(e.target.value)} placeholder="Nueva subcategoría..." className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
                  <button type="button" onClick={() => handleAddSubcategory(items[0]?.category || 'ventanas')} className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer">+ Subcategoría</button>
                </div>
              </div>

              {/* Items Builder */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Elementos por Nivel y Cuarto / Ambiente</h3>
                  <button type="button" onClick={addItem} className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold flex items-center gap-1 cursor-pointer">
                    <Plus className="w-3.5 h-3.5" />
                    Agregar Elemento
                  </button>
                </div>

                <datalist id="room-suggestions">
                  {ROOM_SUGGESTIONS.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>

                {items.map((it, idx) => {
                  const catSubs = subcategories.filter((s) => s.category === it.category);
                  return (
                    <div key={idx} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">Elemento #{idx + 1}</span>
                        {items.length > 1 && (
                          <button type="button" onClick={() => removeItem(idx)} className="text-xs text-rose-600 hover:underline cursor-pointer">Quitar</button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nivel *</label>
                          <select value={it.floor_level} onChange={(e) => updateItem(idx, { floor_level: e.target.value })} className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs">
                            {levelOptions.map((lvl) => (
                              <option key={lvl} value={lvl}>{lvl}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cuarto / Ambiente *</label>
                          <input
                            list="room-suggestions"
                            required
                            value={it.room_area}
                            onChange={(e) => updateItem(idx, { room_area: e.target.value })}
                            placeholder="Ej. Sala, Cocina..."
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Categoría</label>
                          <select value={it.category} onChange={(e) => updateItem(idx, { category: e.target.value as QuoteCategory, subcategory: '' })} className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs">
                            {CATEGORIES.map((c) => (
                              <option key={c.value} value={c.value}>{c.label}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Subcategoría</label>
                          <select value={it.subcategory} onChange={(e) => updateItem(idx, { subcategory: e.target.value })} className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs">
                            <option value="">-- General --</option>
                            {catSubs.map((s) => (
                              <option key={s.id} value={s.name}>{s.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Código</label>
                          <input value={it.code} onChange={(e) => updateItem(idx, { code: e.target.value })} className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nombre *</label>
                          <input required value={it.name} onChange={(e) => updateItem(idx, { name: e.target.value })} placeholder="Ej. Ventana Corrediza" className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Medición</label>
                          <select value={it.measure_mode} onChange={(e) => updateItem(idx, { measure_mode: e.target.value as 'area' | 'lineal' })} className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs">
                            <option value="area">Por m² (Ancho×Alto)</option>
                            <option value="lineal">Por Metro Lineal</option>
                          </select>
                        </div>

                        {it.measure_mode === 'area' ? (
                          <>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Ancho (m) *</label>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                required
                                value={it.width}
                                onChange={(e) => updateItem(idx, { width: e.target.value === '' ? '' : Number(e.target.value) })}
                                placeholder="0.00"
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Alto (m) *</label>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                required
                                value={it.height}
                                onChange={(e) => updateItem(idx, { height: e.target.value === '' ? '' : Number(e.target.value) })}
                                placeholder="0.00"
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                              />
                            </div>
                          </>
                        ) : (
                          <div className="col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Metros Lineales *</label>
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              required
                              value={it.linear_meters}
                              onChange={(e) => updateItem(idx, { linear_meters: e.target.value === '' ? '' : Number(e.target.value) })}
                              placeholder="0.00"
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                            />
                          </div>
                        )}

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Color / Acabado</label>
                          <select value={it.color_finish} onChange={(e) => updateItem(idx, { color_finish: e.target.value })} className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs">
                            {colors.map((col) => (
                              <option key={col.id} value={col.name}>{col.name}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cantidad *</label>
                          <input type="number" min={1} required value={it.quantity} onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })} className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Total Metros</label>
                          <div className="px-2.5 py-1.5 bg-slate-100 rounded-lg text-xs font-semibold text-slate-700">
                            {it.total_meters.toFixed(2)} {it.measure_mode === 'lineal' ? 'm' : 'm²'}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Material / Especificación *</label>
                          <input required value={it.material_spec} onChange={(e) => updateItem(idx, { material_spec: e.target.value })} placeholder="Ej. Aluminio S80 + Vidrio 6mm" className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[11px] font-semibold text-slate-600">Costo Material/m *</label>
                            <button
                              type="button"
                              onClick={() => setInvPickerIdx(invPickerIdx === idx ? null : idx)}
                              className="text-[10px] font-bold text-blue-700 hover:underline flex items-center gap-0.5 cursor-pointer"
                            >
                              <PackageSearch className="w-3 h-3" />
                              Inventario
                            </button>
                          </div>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={it.material_cost}
                            onChange={(e) => updateItem(idx, { material_cost: e.target.value === '' ? '' : Number(e.target.value) })}
                            placeholder="0.00"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Mano de Obra (Opcional)</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={it.labor_cost}
                            onChange={(e) => updateItem(idx, { labor_cost: e.target.value === '' ? '' : Number(e.target.value) })}
                            placeholder="0.00"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Margen {sym} (Subtotal: {formatCurrency(it.line_total, sym)})
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={it.margin_pct}
                            onChange={(e) => updateItem(idx, { margin_pct: e.target.value === '' ? '' : Number(e.target.value) })}
                            placeholder="0.00"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      {invPickerIdx === idx && (
                        <div className="p-2.5 bg-white border border-blue-200 rounded-xl space-y-1.5">
                          <p className="text-[11px] font-bold text-blue-800">Seleccionar precio establecido de Inventario:</p>
                          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                            {inventoryItems.map((inv) => (
                              <button
                                key={inv.id}
                                type="button"
                                onClick={() => {
                                  updateItem(idx, { material_cost: inv.unit_cost, material_spec: inv.name });
                                  setInvPickerIdx(null);
                                }}
                                className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[11px] text-blue-900 border border-blue-100 cursor-pointer"
                              >
                                {inv.name} ({formatCurrency(inv.unit_cost, sym)})
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notas / Condiciones</label>
                  <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-2 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal:</span>
                    <span>{formatCurrency(formSubtotal, sym)}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600 gap-2">
                    <span>Descuento:</span>
                    <div className="flex items-center gap-1.5">
                      <select value={discountType} onChange={(e) => setDiscountType(e.target.value as 'amount' | 'percent')} className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs">
                        <option value="amount">{sym} Monto</option>
                        <option value="percent">% Porc.</option>
                      </select>
                      <input type="number" min={0} step="0.01" value={discountValue} onChange={(e) => setDiscountValue(Number(e.target.value))} className="w-24 px-2 py-1 text-right bg-white border border-slate-200 rounded-lg text-xs" />
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-slate-600">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold">
                      <input type="checkbox" checked={applyTax} onChange={(e) => setApplyTax(e.target.checked)} className="rounded" />
                      Aplicar IVA ({settings.tax_rate}%)
                    </label>
                    <span>{formatCurrency(formTax, sym)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-900 text-base pt-2 border-t border-slate-200">
                    <span>Total Cotización:</span>
                    <span>{formatCurrency(formTotal, sym)}</span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                  <CheckCircle2 className="w-4 h-4" />
                  {editingQuoteId ? 'Actualizar Cotización' : 'Guardar Cotización'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Quote History */}
      {historyQuote && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Bitácora de Cambios — {historyQuote.quote_number}</h3>
                <p className="text-xs text-slate-500">Registro histórico de actualizaciones por usuario y fecha.</p>
              </div>
              <button onClick={() => setHistoryQuote(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {(historyQuote.history || []).length === 0 && <p className="text-xs text-slate-500">Sin registros de cambios.</p>}
              {(historyQuote.history || []).map((h) => (
                <div key={h.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                  <div className="flex justify-between font-bold text-slate-800">
                    <span>{h.user_name}</span>
                    <span className="text-slate-400 font-normal">{h.created_at.slice(0, 16)}</span>
                  </div>
                  <p className="text-slate-600 mt-1">{h.action_summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <QuickClientModal
        open={showQuickClient}
        onClose={() => setShowQuickClient(false)}
        onCreated={(cl) => {
          setClients((prev) => [cl, ...prev]);
          setClientId(cl.id);
          if (!projectAddress) setProjectAddress(cl.address);
          showToast(`Cliente ${cl.first_name} ${cl.last_name} registrado y seleccionado.`);
        }}
      />
    </div>
  );
};
