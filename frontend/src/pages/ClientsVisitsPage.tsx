import React, { useEffect, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Users,
  Plus,
  MessageCircle,
  RefreshCw,
  CheckCircle2,
  MapPin,
  Clock,
  X,
  Phone,
  Mail,
  Search,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Pencil,
  List,
  UserPlus,
  FileSpreadsheet,
} from 'lucide-react';
import { apiFetch } from '../api';
import { buildWhatsAppUrl } from '../utils/exports';
import { QuickClientModal } from '../components/QuickClientModal';
import { sanitizeDigits, sanitizeTextOnly } from '../utils/validators';
import type { AuthUser, Client, CompanySettings, Quote, UserRecord, Visit } from '../types';

interface ClientsVisitsPageProps {
  user: AuthUser;
  settings: CompanySettings;
  focusedVisitId?: number | null;
  onClearFocusedVisit?: () => void;
}

type CalendarView = 'dia' | 'semana' | 'mes' | 'lista';

const TODAY_ISO = new Date().toISOString().slice(0, 10);

export const ClientsVisitsPage: React.FC<ClientsVisitsPageProps> = ({
  user,
  settings,
  focusedVisitId,
  onClearFocusedVisit,
}) => {
  const [subTab, setSubTab] = useState<'visits' | 'clients'>('visits');
  const [calView, setCalView] = useState<CalendarView>(() => (window.innerWidth < 768 ? 'lista' : 'mes'));
  const [selectedDate, setSelectedDate] = useState<string>(TODAY_ISO);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [staff, setStaff] = useState<UserRecord[]>([]);

  const [search, setSearch] = useState('');
  const [workerFilter, setWorkerFilter] = useState(0);
  const [statusFilter, setStatusFilter] = useState('todas');
  const [quoteSearch, setQuoteSearch] = useState('');
  const [toast, setToast] = useState('');

  // Modals
  const [showVisitModal, setShowVisitModal] = useState(false);
  const [showClientModal, setShowClientModal] = useState(false);
  const [showQuickClient, setShowQuickClient] = useState(false);
  const [editingClientId, setEditingClientId] = useState<number | null>(null);
  const [activeVisit, setActiveVisit] = useState<Visit | null>(null);
  const [rescheduleVisit, setRescheduleVisit] = useState<Visit | null>(null);
  const [completeVisit, setCompleteVisit] = useState<Visit | null>(null);
  const [rescheduledNotice, setRescheduledNotice] = useState<{ visit: Visit; date: string; time: string } | null>(null);

  // Visit Form
  const [vClientId, setVClientId] = useState(0);
  const [vQuoteId, setVQuoteId] = useState(0);
  const [vType, setVType] = useState<'toma_medidas' | 'instalacion' | 'seguimiento'>('toma_medidas');
  const [vTitle, setVTitle] = useState('');
  const [vDate, setVDate] = useState(TODAY_ISO);
  const [vTime, setVTime] = useState('09:00');
  const [vAddress, setVAddress] = useState('');
  const [vNotes, setVNotes] = useState('');
  const [vAssignees, setVAssignees] = useState<number[]>([]);

  // Client Form
  const [cForm, setCForm] = useState({
    first_name: '',
    last_name: '',
    address: '',
    phone: '',
    whatsapp: '',
    email: '',
    nit: '',
    location_ref: '',
    notes: '',
  });

  // Reschedule & Complete Form
  const [rDate, setRDate] = useState('');
  const [rTime, setRTime] = useState('');
  const [rNotes, setRNotes] = useState('');
  const [fObs, setFObs] = useState('');
  const [fMeas, setFMeas] = useState('');

  const canEdit = user.role !== 'lector' && user.role !== 'taller';
  const canEditClient = user.role === 'super_admin' || user.role === 'admin' || Boolean(user.permissions?.actions?.clients?.edit);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadAll = async () => {
    const [vData, cData, uData, qData] = await Promise.all([
      apiFetch<Visit[]>('/api/visits'),
      apiFetch<Client[]>('/api/clients'),
      apiFetch<UserRecord[]>('/api/users'),
      apiFetch<Quote[]>('/api/quotes'),
    ]);
    setVisits(vData);
    setClients(cData);
    setStaff(uData);
    setQuotes(qData);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  // Direct alert redirection: open specific visit modal
  useEffect(() => {
    if (focusedVisitId && visits.length > 0) {
      const target = visits.find((v) => v.id === focusedVisitId);
      if (target) {
        setSubTab('visits');
        setActiveVisit(target);
        onClearFocusedVisit?.();
      }
    }
  }, [focusedVisitId, visits]);

  const toggleAssignee = (id: number) => {
    setVAssignees((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreateVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vClientId) return alert('Seleccione un cliente.');
    await apiFetch('/api/visits', {
      method: 'POST',
      body: JSON.stringify({
        client_id: vClientId,
        quote_id: vQuoteId || null,
        visit_type: vType,
        title: vTitle,
        scheduled_date: vDate,
        scheduled_time: vTime,
        address: vAddress,
        notes: vNotes,
        assignee_ids: vAssignees,
      }),
    });
    setShowVisitModal(false);
    setVTitle('');
    setVQuoteId(0);
    setVNotes('');
    setVAssignees([]);
    showToast('Visita programada correctamente.');
    await loadAll();
  };

  const openNewClient = () => {
    setEditingClientId(null);
    setCForm({ first_name: '', last_name: '', address: '', phone: '', whatsapp: '', email: '', nit: '', location_ref: '', notes: '' });
    setShowClientModal(true);
  };

  const openEditClient = (c: Client) => {
    setEditingClientId(c.id);
    setCForm({
      first_name: c.first_name,
      last_name: c.last_name,
      address: c.address,
      phone: c.phone,
      whatsapp: c.whatsapp,
      email: c.email,
      nit: c.nit || '',
      location_ref: c.location_ref || '',
      notes: c.notes || '',
    });
    setShowClientModal(true);
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingClientId) {
      await apiFetch(`/api/clients/${editingClientId}`, { method: 'PUT', body: JSON.stringify(cForm) });
      showToast('Cliente actualizado correctamente.');
    } else {
      await apiFetch('/api/clients', { method: 'POST', body: JSON.stringify(cForm) });
      showToast('Cliente registrado correctamente.');
    }
    setShowClientModal(false);
    await loadAll();
  };

  const handleDeleteClient = async (id: number) => {
    if (!confirm('¿Eliminar este cliente?')) return;
    await apiFetch(`/api/clients/${id}`, { method: 'DELETE' });
    showToast('Cliente eliminado.');
    await loadAll();
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleVisit) return;
    await apiFetch(`/api/visits/${rescheduleVisit.id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({ scheduled_date: rDate, scheduled_time: rTime, notes: rNotes }),
    });
    const savedVisit = rescheduleVisit;
    setRescheduleVisit(null);
    setActiveVisit(null);
    setRescheduledNotice({ visit: savedVisit, date: rDate, time: rTime });
    showToast('Cita reprogramada.');
    await loadAll();
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeVisit) return;
    await apiFetch(`/api/visits/${completeVisit.id}/complete`, {
      method: 'PATCH',
      body: JSON.stringify({ field_observations: fObs, field_measurements: fMeas }),
    });
    setCompleteVisit(null);
    setActiveVisit(null);
    setFObs('');
    setFMeas('');
    showToast('Visita marcada como realizada.');
    await loadAll();
  };

  const openWhatsAppNotify = (v: Visit) => {
    const techs = v.assignees.map((a) => a.full_name).join(', ') || 'Equipo técnico';
    const msg = `Hola ${v.first_name} ${v.last_name}, le saludamos de ${settings.company_name}. Le confirmamos su visita "${v.title}" programada para el día ${v.scheduled_date} a las ${v.scheduled_time} hrs en ${v.address}. Técnico(s) asignado(s): ${techs}.`;
    window.open(buildWhatsAppUrl(v.client_whatsapp, msg), '_blank');
  };

  const openWhatsAppReschedule = (v: Visit, newDate: string, newTime: string) => {
    const msg = `Hola ${v.first_name} ${v.last_name}, de ${settings.company_name}. Le informamos que su cita "${v.title}" ha sido reprogramada para el día ${newDate} a las ${newTime} hrs. Agradecemos su confirmación.`;
    window.open(buildWhatsAppUrl(v.client_whatsapp, msg), '_blank');
  };

  const filteredVisits = visits.filter((v) => {
    if (statusFilter !== 'todas' && v.status !== statusFilter) return false;
    if (workerFilter && !v.assignees.some((a) => a.id === workerFilter)) return false;
    const text = `${v.title} ${v.first_name} ${v.last_name} ${v.address} ${v.quote_number || ''}`.toLowerCase();
    return text.includes(search.toLowerCase());
  });

  const filteredClients = clients.filter((c) => {
    const text = `${c.first_name} ${c.last_name} ${c.phone} ${c.email} ${c.address} ${c.nit}`.toLowerCase();
    return text.includes(search.toLowerCase());
  });

  const matchingQuotes = quotes.filter((q) => {
    const txt = `${q.quote_number} ${q.project_name} ${q.first_name} ${q.last_name}`.toLowerCase();
    return txt.includes(quoteSearch.toLowerCase());
  });

  const shiftDate = (days: number) => {
    const d = new Date(`${selectedDate}T12:00:00`);
    d.setDate(d.getDate() + days);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const getMonthGridDays = () => {
    const [y, m] = selectedDate.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const startOffset = first.getDay();
    const daysInMonth = new Date(y, m, 0).getDate();
    const cells: Array<{ iso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ iso: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, dayNum: d });
    }
    return cells;
  };

  const getWeekDays = () => {
    const base = new Date(`${selectedDate}T12:00:00`);
    const sunday = new Date(base);
    sunday.setDate(base.getDate() - base.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + i);
      return d.toISOString().slice(0, 10);
    });
  };

  const monthLabel = new Date(`${selectedDate}T12:00:00`).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-5">
      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
          <span>✓ {toast}</span>
          <button onClick={() => setToast('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Top Switcher + Search */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            <button onClick={() => setSubTab('visits')} className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${subTab === 'visits' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
              <CalendarIcon className="w-4 h-4" />
              Calendario Operativo
            </button>
            {user.role !== 'taller' && (
              <button onClick={() => setSubTab('clients')} className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${subTab === 'clients' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
                <Users className="w-4 h-4" />
                Clientes ({clients.length})
              </button>
            )}
          </div>

          {canEdit && (
            <button onClick={() => (subTab === 'visits' ? setShowVisitModal(true) : openNewClient())} className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Plus className="w-4 h-4" />
              {subTab === 'visits' ? 'Programar Visita' : 'Nuevo Cliente'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={subTab === 'visits' ? 'Buscar visita, cliente, cotización...' : 'Buscar cliente, teléfono, NIT...'}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
            />
          </div>
          {subTab === 'visits' && (
            <>
              <select value={workerFilter} onChange={(e) => setWorkerFilter(Number(e.target.value))} className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                <option value={0}>Técnico / Trabajador: Todos</option>
                {staff.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                <option value="todas">Estado: Todos</option>
                <option value="programada">Programada</option>
                <option value="reprogramada">Reprogramada</option>
                <option value="realizada">Realizada</option>
              </select>
            </>
          )}
        </div>
      </div>

      {/* Reschedule WhatsApp Prompt */}
      {rescheduledNotice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-emerald-900">
            <p className="font-bold">Cita reprogramada para el {rescheduledNotice.date} a las {rescheduledNotice.time}.</p>
            <p>¿Desea enviar el aviso automático de reprogramación vía WhatsApp?</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                openWhatsAppReschedule(rescheduledNotice.visit, rescheduledNotice.date, rescheduledNotice.time);
                setRescheduledNotice(null);
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              Enviar Aviso WhatsApp
            </button>
            <button onClick={() => setRescheduledNotice(null)} className="px-3 py-2 rounded-xl bg-white border border-emerald-200 text-emerald-800 text-xs font-semibold">Cerrar</button>
          </div>
        </div>
      )}

      {/* CALENDAR VIEW */}
      {subTab === 'visits' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <button onClick={() => setSelectedDate(TODAY_ISO)} className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                Hoy
              </button>
              <button onClick={() => shiftDate(calView === 'mes' ? -30 : calView === 'semana' ? -7 : -1)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button onClick={() => shiftDate(calView === 'mes' ? 30 : calView === 'semana' ? 7 : 1)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="text-sm font-bold text-slate-900 capitalize ml-1">{monthLabel}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['dia', 'semana', 'mes', 'lista'] as CalendarView[]).map((v) => (
                <button
                  key={v}
                  onClick={() => setCalView(v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize flex items-center gap-1 cursor-pointer ${
                    calView === v ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {v === 'lista' && <List className="w-3.5 h-3.5" />}
                  {v}
                </button>
              ))}
            </div>
          </div>

          {/* LIST VIEW (great for mobile & quick scan) */}
          {calView === 'lista' && (
            <div className="space-y-2.5">
              {filteredVisits.length === 0 && (
                <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-xl">No hay eventos programados.</p>
              )}
              {filteredVisits.map((v) => (
                <div
                  key={v.id}
                  onClick={() => setActiveVisit(v)}
                  className="p-3.5 rounded-xl border border-slate-200 hover:border-blue-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-blue-700">{v.scheduled_date} • {v.scheduled_time}</span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">{v.visit_type.replace('_', ' ')}</span>
                      {v.quote_number && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">{v.quote_number}</span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-slate-900">{v.title}</p>
                    <p className="text-xs text-slate-600">{v.first_name} {v.last_name} • {v.address}</p>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase w-fit ${v.status === 'realizada' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}>
                    {v.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* MONTH GRID (desktop grid + mobile compact calendar) */}
          {calView === 'mes' && (
            <div className="space-y-3">
              <div className="grid grid-cols-7 text-center text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase pb-1">
                {['D', 'L', 'M', 'X', 'J', 'V', 'S'].map((d) => <div key={d}>{d}</div>)}
              </div>
              <div className="grid grid-cols-7 border-t border-l border-slate-200 rounded-xl overflow-hidden">
                {getMonthGridDays().map((cell, i) => {
                  const dayVisits = cell.iso ? filteredVisits.filter((v) => v.scheduled_date === cell.iso) : [];
                  const isToday = cell.iso === TODAY_ISO;
                  const isSelected = cell.iso === selectedDate;
                  return (
                    <div
                      key={i}
                      onClick={() => cell.iso && setSelectedDate(cell.iso)}
                      className={`min-h-[60px] sm:min-h-[96px] p-1 sm:p-1.5 border-r border-b border-slate-200 transition cursor-pointer ${
                        !cell.iso ? 'bg-slate-50/70' : isSelected ? 'bg-blue-50/50' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      {cell.dayNum && (
                        <div className="flex items-center justify-between mb-1">
                          <span className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full text-[11px] sm:text-xs font-bold flex items-center justify-center ${isToday ? 'bg-blue-700 text-white' : isSelected ? 'bg-slate-900 text-white' : 'text-slate-700'}`}>
                            {cell.dayNum}
                          </span>
                          {dayVisits.length > 0 && <span className="sm:hidden w-2 h-2 rounded-full bg-blue-600" />}
                        </div>
                      )}
                      <div className="hidden sm:block space-y-1">
                        {dayVisits.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveVisit(v);
                            }}
                            className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] font-semibold truncate cursor-pointer ${
                              v.status === 'realizada' ? 'bg-emerald-100 text-emerald-800' : v.status === 'reprogramada' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {v.scheduled_time} {v.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Mobile selected-day events below grid */}
              <div className="sm:hidden space-y-2 pt-2 border-t border-slate-100">
                <p className="text-xs font-bold text-slate-700">Eventos del {selectedDate}:</p>
                {filteredVisits.filter((v) => v.scheduled_date === selectedDate).length === 0 ? (
                  <p className="text-xs text-slate-400">Sin eventos para este día.</p>
                ) : (
                  filteredVisits
                    .filter((v) => v.scheduled_date === selectedDate)
                    .map((v) => (
                      <div key={v.id} onClick={() => setActiveVisit(v)} className="p-2.5 rounded-xl bg-blue-50 border border-blue-100 text-xs">
                        <p className="font-bold text-blue-900">{v.scheduled_time} • {v.title}</p>
                        <p className="text-blue-700">{v.first_name} {v.last_name}</p>
                      </div>
                    ))
                )}
              </div>
            </div>
          )}

          {/* WEEK VIEW */}
          {calView === 'semana' && (
            <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
              {getWeekDays().map((iso) => {
                const dayVisits = filteredVisits.filter((v) => v.scheduled_date === iso);
                const isToday = iso === TODAY_ISO;
                const dObj = new Date(`${iso}T12:00:00`);
                return (
                  <div key={iso} onClick={() => setSelectedDate(iso)} className={`rounded-xl border p-2.5 min-h-[120px] sm:min-h-[180px] space-y-2 cursor-pointer ${isToday ? 'border-blue-500 bg-blue-50/30' : 'border-slate-200 bg-white'}`}>
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <span className="text-xs font-bold text-slate-700 capitalize">{dObj.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' })}</span>
                      {isToday && <span className="px-1.5 py-0.5 rounded bg-blue-700 text-white text-[9px] font-bold">HOY</span>}
                    </div>
                    <div className="space-y-1.5">
                      {dayVisits.length === 0 && <p className="text-[11px] text-slate-400">Sin citas</p>}
                      {dayVisits.map((v) => (
                        <div key={v.id} onClick={(e) => { e.stopPropagation(); setActiveVisit(v); }} className="p-2 rounded-lg bg-blue-50 border border-blue-100 text-[11px] hover:bg-blue-100 cursor-pointer">
                          <p className="font-bold text-blue-900">{v.scheduled_time} • {v.title}</p>
                          <p className="text-blue-700 truncate">{v.first_name} {v.last_name}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* DAY VIEW */}
          {calView === 'dia' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900">Agenda del {selectedDate}</span>
                {selectedDate === TODAY_ISO && <span className="px-2 py-0.5 rounded-full bg-blue-700 text-white text-[10px] font-bold">HOY</span>}
              </div>
              {filteredVisits.filter((v) => v.scheduled_date === selectedDate).length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-xl">No hay visitas programadas para este día.</p>
              ) : (
                <div className="space-y-2">
                  {filteredVisits.filter((v) => v.scheduled_date === selectedDate).map((v) => (
                    <div key={v.id} onClick={() => setActiveVisit(v)} className="p-3.5 rounded-xl border border-slate-200 hover:border-blue-300 flex items-center justify-between cursor-pointer">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{v.scheduled_time} — {v.title}</p>
                        <p className="text-xs text-slate-600">{v.first_name} {v.last_name} • {v.address}</p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold uppercase">{v.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* CLIENTS DIRECTORY */}
      {subTab === 'clients' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredClients.map((c) => (
            <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{c.first_name} {c.last_name}</h3>
                  <p className="text-xs text-slate-500">NIT: {c.nit || 'CF'}</p>
                </div>
                <div className="flex gap-1">
                  <a href={buildWhatsAppUrl(c.whatsapp, `Hola ${c.first_name}, le saludamos de ${settings.company_name}.`)} target="_blank" rel="noreferrer" className="p-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100">
                    <MessageCircle className="w-4 h-4" />
                  </a>
                  {canEditClient && (
                    <button onClick={() => openEditClient(c)} className="p-2 rounded-xl text-blue-700 hover:bg-blue-50 cursor-pointer" title="Editar cliente">
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}
                  {(user.role === 'super_admin' || user.role === 'admin') && (
                    <button onClick={() => handleDeleteClient(c.id)} className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 cursor-pointer" title="Eliminar cliente">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              <div className="space-y-1 text-xs text-slate-600">
                <p className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />{c.address}</p>
                <p className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />Tel: {c.phone} | WA: {c.whatsapp}</p>
                <p className="flex items-center gap-1.5"><Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />{c.email}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Visit Detail */}
      {activeVisit && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold uppercase">
                  {activeVisit.visit_type.replace('_', ' ')} • {activeVisit.status}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">{activeVisit.title}</h3>
                <p className="text-xs text-slate-500">Detalle de visita operativa y acciones rápidas.</p>
              </div>
              <button onClick={() => setActiveVisit(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="space-y-2 text-xs text-slate-700">
              <p><strong>Cliente:</strong> {activeVisit.first_name} {activeVisit.last_name} ({activeVisit.client_phone})</p>
              {activeVisit.quote_number && (
                <p className="flex items-center gap-1.5 text-indigo-700 font-semibold">
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Cotización vinculada: {activeVisit.quote_number} — {activeVisit.quote_project_name}
                </p>
              )}
              <p className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-blue-600" /> {activeVisit.scheduled_date} • {activeVisit.scheduled_time}</p>
              <p className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-slate-400" /> {activeVisit.address}</p>
              <p><strong>Asignados:</strong> {activeVisit.assignees.map((a) => a.full_name).join(', ') || 'Sin asignar'}</p>
              {activeVisit.notes && <p className="p-2 rounded-xl bg-slate-50">{activeVisit.notes}</p>}
              {activeVisit.status === 'realizada' && (
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-900 space-y-1">
                  <p><strong>Medidas:</strong> {activeVisit.field_measurements || '-'}</p>
                  <p><strong>Observaciones:</strong> {activeVisit.field_observations || '-'}</p>
                </div>
              )}
            </div>
            {canEdit && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                <button onClick={() => openWhatsAppNotify(activeVisit)} className="flex-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                  <MessageCircle className="w-3.5 h-3.5" />
                  Notificar Cliente
                </button>
                {activeVisit.status !== 'realizada' && (
                  <>
                    <button
                      onClick={() => {
                        setRescheduleVisit(activeVisit);
                        setRDate(activeVisit.scheduled_date);
                        setRTime(activeVisit.scheduled_time);
                        setRNotes(activeVisit.notes);
                      }}
                      className="px-3 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reprogramar
                    </button>
                    <button onClick={() => setCompleteVisit(activeVisit)} className="px-3 py-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold flex items-center gap-1 cursor-pointer">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Realizada
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: New Visit (linked to Quotes + Quick Client) */}
      {showVisitModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Programar Visita</h3>
                <p className="text-xs text-slate-500">Asigna cliente, técnicos y vincula opcionalmente una cotización.</p>
              </div>
              <button onClick={() => setShowVisitModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreateVisit} className="space-y-3">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-semibold text-slate-700">Cliente *</label>
                  <button type="button" onClick={() => setShowQuickClient(true)} className="text-[11px] font-bold text-blue-700 hover:underline flex items-center gap-0.5 cursor-pointer">
                    <UserPlus className="w-3 h-3" />
                    Nuevo Cliente
                  </button>
                </div>
                <select
                  required
                  value={vClientId}
                  onChange={(e) => {
                    const cid = Number(e.target.value);
                    setVClientId(cid);
                    const cl = clients.find((x) => x.id === cid);
                    if (cl) setVAddress(cl.address);
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                >
                  <option value={0}>-- Seleccionar Cliente --</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Vincular Cotización (buscar por número o cliente)</label>
                <input
                  value={quoteSearch}
                  onChange={(e) => setQuoteSearch(e.target.value)}
                  placeholder="Filtrar cotizaciones..."
                  className="w-full px-3 py-1.5 mb-1.5 border border-slate-200 rounded-xl text-xs bg-slate-50"
                />
                <select
                  value={vQuoteId}
                  onChange={(e) => {
                    const qid = Number(e.target.value);
                    setVQuoteId(qid);
                    const found = quotes.find((q) => q.id === qid);
                    if (found) {
                      setVClientId(found.client_id);
                      setVAddress(found.project_address);
                      if (!vTitle) setVTitle(`Visita ${found.quote_number} - ${found.project_name}`);
                    }
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                >
                  <option value={0}>-- Sin cotización vinculada --</option>
                  {matchingQuotes.map((q) => (
                    <option key={q.id} value={q.id}>{q.quote_number} — {q.first_name} {q.last_name} ({q.project_name})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo de Visita</label>
                  <select value={vType} onChange={(e) => setVType(e.target.value as 'toma_medidas' | 'instalacion' | 'seguimiento')} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                    <option value="toma_medidas">Toma de Medidas</option>
                    <option value="instalacion">Instalación</option>
                    <option value="seguimiento">Seguimiento</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Título *</label>
                  <input required value={vTitle} onChange={(e) => setVTitle(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha *</label>
                  <input type="date" required value={vDate} onChange={(e) => setVDate(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hora *</label>
                  <input type="time" required value={vTime} onChange={(e) => setVTime(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Dirección *</label>
                <input required value={vAddress} onChange={(e) => setVAddress(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Técnicos Asignados</label>
                <div className="flex flex-wrap gap-2">
                  {staff.map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      onClick={() => toggleAssignee(s.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                        vAssignees.includes(s.id) ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {s.full_name}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notas</label>
                <input value={vNotes} onChange={(e) => setVNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowVisitModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold cursor-pointer">Guardar Visita</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: New / Edit Client */}
      {showClientModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{editingClientId ? 'Editar Cliente' : 'Registro de Cliente'}</h3>
                <p className="text-xs text-slate-500">Complete los datos de contacto y ubicación del cliente.</p>
              </div>
              <button onClick={() => setShowClientModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveClient} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre *</label>
                  <input required value={cForm.first_name} onChange={(e) => setCForm({ ...cForm, first_name: sanitizeTextOnly(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Apellido *</label>
                  <input required value={cForm.last_name} onChange={(e) => setCForm({ ...cForm, last_name: sanitizeTextOnly(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Dirección Exacta *</label>
                <input required value={cForm.address} onChange={(e) => setCForm({ ...cForm, address: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Teléfono *</label>
                  <input required inputMode="numeric" value={cForm.phone} onChange={(e) => setCForm({ ...cForm, phone: sanitizeDigits(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp *</label>
                  <input required inputMode="numeric" value={cForm.whatsapp} onChange={(e) => setCForm({ ...cForm, whatsapp: sanitizeDigits(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Correo Electrónico *</label>
                  <input type="email" required value={cForm.email} onChange={(e) => setCForm({ ...cForm, email: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">NIT (Opcional)</label>
                  <input value={cForm.nit} onChange={(e) => setCForm({ ...cForm, nit: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Referencias de Ubicación</label>
                <input value={cForm.location_ref} onChange={(e) => setCForm({ ...cForm, location_ref: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notas Adicionales</label>
                <textarea rows={2} value={cForm.notes} onChange={(e) => setCForm({ ...cForm, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowClientModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold cursor-pointer">Guardar Cliente</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Reschedule */}
      {rescheduleVisit && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Reprogramar Cita</h3>
              <p className="text-xs text-slate-500">Define la nueva fecha y hora para esta visita.</p>
            </div>
            <form onSubmit={handleRescheduleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nueva Fecha *</label>
                  <input type="date" required value={rDate} onChange={(e) => setRDate(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nueva Hora *</label>
                  <input type="time" required value={rTime} onChange={(e) => setRTime(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Motivo</label>
                <input value={rNotes} onChange={(e) => setRNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRescheduleVisit(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold cursor-pointer">Confirmar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Complete Visit */}
      {completeVisit && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Registrar Visita Realizada</h3>
              <p className="text-xs text-slate-500">Documenta las medidas y observaciones técnicas tomadas en campo.</p>
            </div>
            <form onSubmit={handleCompleteSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Medidas Tomadas</label>
                <textarea rows={3} value={fMeas} onChange={(e) => setFMeas(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Observaciones Técnicas *</label>
                <textarea rows={3} required value={fObs} onChange={(e) => setFObs(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCompleteVisit(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer">Marcar Realizada</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <QuickClientModal
        open={showQuickClient}
        onClose={() => setShowQuickClient(false)}
        onCreated={(cl) => {
          setClients((prev) => [cl, ...prev]);
          setVClientId(cl.id);
          setVAddress(cl.address);
          showToast(`Cliente ${cl.first_name} ${cl.last_name} creado y seleccionado.`);
        }}
      />
    </div>
  );
};
