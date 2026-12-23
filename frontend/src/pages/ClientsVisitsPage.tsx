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
} from 'lucide-react';
import { apiFetch } from '../api';
import { buildWhatsAppUrl } from '../utils/exports';
import type { AuthUser, Client, CompanySettings, UserRecord, Visit } from '../types';

interface ClientsVisitsPageProps {
  user: AuthUser;
  settings: CompanySettings;
}

type CalendarView = 'dia' | 'semana' | 'mes';

const TODAY_ISO = new Date().toISOString().slice(0, 10);

export const ClientsVisitsPage: React.FC<ClientsVisitsPageProps> = ({ user, settings }) => {
  const [subTab, setSubTab] = useState<'visits' | 'clients'>('visits');
  const [calView, setCalView] = useState<CalendarView>('mes');
  const [selectedDate, setSelectedDate] = useState<string>(TODAY_ISO);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [staff, setStaff] = useState<UserRecord[]>([]);

  // Search & filters
  const [search, setSearch] = useState('');
  const [workerFilter, setWorkerFilter] = useState(0);
  const [statusFilter, setStatusFilter] = useState('todas');
  const [toast, setToast] = useState('');

  // Modals
  const [showVisitModal, setShowVisitModal] = useState(false);
  const [showClientModal, setShowClientModal] = useState(false);
  const [activeVisit, setActiveVisit] = useState<Visit | null>(null);
  const [rescheduleVisit, setRescheduleVisit] = useState<Visit | null>(null);
  const [completeVisit, setCompleteVisit] = useState<Visit | null>(null);
  const [rescheduledNotice, setRescheduledNotice] = useState<{ visit: Visit; date: string; time: string } | null>(null);

  // Visit Form
  const [vClientId, setVClientId] = useState(0);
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

  const canEdit = user.role !== 'lector';

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadAll = async () => {
    const [vData, cData, uData] = await Promise.all([
      apiFetch<Visit[]>('/api/visits'),
      apiFetch<Client[]>('/api/clients'),
      apiFetch<UserRecord[]>('/api/users'),
    ]);
    setVisits(vData);
    setClients(cData);
    setStaff(uData);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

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
    setVNotes('');
    setVAssignees([]);
    showToast('Visita programada correctamente.');
    await loadAll();
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/clients', {
      method: 'POST',
      body: JSON.stringify(cForm),
    });
    setShowClientModal(false);
    setCForm({ first_name: '', last_name: '', address: '', phone: '', whatsapp: '', email: '', nit: '', location_ref: '', notes: '' });
    showToast('Cliente registrado correctamente.');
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
    const text = `${v.title} ${v.first_name} ${v.last_name} ${v.address}`.toLowerCase();
    return text.includes(search.toLowerCase());
  });

  const filteredClients = clients.filter((c) => {
    const text = `${c.first_name} ${c.last_name} ${c.phone} ${c.email} ${c.address} ${c.nit}`.toLowerCase();
    return text.includes(search.toLowerCase());
  });

  // Google Calendar style helpers
  const shiftDate = (days: number) => {
    const d = new Date(`${selectedDate}T12:00:00`);
    d.setDate(d.getDate() + days);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const getMonthGridDays = () => {
    const [y, m] = selectedDate.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const startOffset = first.getDay(); // 0=Sun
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
    const dayOfWeek = base.getDay();
    const sunday = new Date(base);
    sunday.setDate(base.getDate() - dayOfWeek);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + i);
      return d.toISOString().slice(0, 10);
    });
  };

  const monthLabel = new Date(`${selectedDate}T12:00:00`).toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  });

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
            <button
              onClick={() => setSubTab('visits')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                subTab === 'visits' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <CalendarIcon className="w-4 h-4" />
              Calendario Operativo
            </button>
            <button
              onClick={() => setSubTab('clients')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                subTab === 'clients' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Users className="w-4 h-4" />
              Clientes ({clients.length})
            </button>
          </div>

          {canEdit && (
            <button
              onClick={() => (subTab === 'visits' ? setShowVisitModal(true) : setShowClientModal(true))}
              className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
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
              placeholder={subTab === 'visits' ? 'Buscar visita, cliente o dirección...' : 'Buscar cliente, teléfono, NIT...'}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
            />
          </div>
          {subTab === 'visits' && (
            <>
              <select value={workerFilter} onChange={(e) => setWorkerFilter(Number(e.target.value))} className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                <option value={0}>Técnico / Trabajador: Todos</option>
                {staff.map((u) => (
                  <option key={u.id} value={u.id}>{u.full_name}</option>
                ))}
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

      {/* Reschedule WhatsApp Prompt Banner */}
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
            <button onClick={() => setRescheduledNotice(null)} className="px-3 py-2 rounded-xl bg-white border border-emerald-200 text-emerald-800 text-xs font-semibold">
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* GOOGLE CALENDAR-STYLE VIEW */}
      {subTab === 'visits' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          {/* Calendar Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSelectedDate(TODAY_ISO)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                Hoy ({TODAY_ISO})
              </button>
              <button onClick={() => shiftDate(calView === 'mes' ? -30 : calView === 'semana' ? -7 : -1)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button onClick={() => shiftDate(calView === 'mes' ? 30 : calView === 'semana' ? 7 : 1)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="text-sm font-bold text-slate-900 capitalize ml-1">{monthLabel}</span>
            </div>

            <div className="flex items-center gap-1.5">
              {(['dia', 'semana', 'mes'] as CalendarView[]).map((v) => (
                <button
                  key={v}
                  onClick={() => setCalView(v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer ${
                    calView === v ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          {/* MONTH GRID */}
          {calView === 'mes' && (
            <div className="overflow-x-auto">
              <div className="min-w-[640px]">
                <div className="grid grid-cols-7 text-center text-[11px] font-bold text-slate-500 uppercase pb-2">
                  {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map((d) => (
                    <div key={d}>{d}</div>
                  ))}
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
                        className={`min-h-[96px] p-1.5 border-r border-b border-slate-200 transition cursor-pointer ${
                          !cell.iso ? 'bg-slate-50/70' : isSelected ? 'bg-blue-50/40' : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        {cell.dayNum && (
                          <div className="flex items-center justify-between mb-1">
                            <span
                              className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                                isToday ? 'bg-blue-700 text-white' : isSelected ? 'bg-slate-900 text-white' : 'text-slate-700'
                              }`}
                            >
                              {cell.dayNum}
                            </span>
                            {isToday && <span className="text-[9px] font-bold text-blue-700 uppercase">Hoy</span>}
                          </div>
                        )}
                        <div className="space-y-1">
                          {dayVisits.map((v) => (
                            <button
                              key={v.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveVisit(v);
                              }}
                              className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] font-semibold truncate cursor-pointer ${
                                v.status === 'realizada'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : v.status === 'reprogramada'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-blue-100 text-blue-800'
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
                  <div
                    key={iso}
                    onClick={() => setSelectedDate(iso)}
                    className={`rounded-xl border p-2.5 min-h-[180px] space-y-2 cursor-pointer ${
                      isToday ? 'border-blue-500 bg-blue-50/30' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <span className="text-xs font-bold text-slate-700 capitalize">
                        {dObj.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' })}
                      </span>
                      {isToday && <span className="px-1.5 py-0.5 rounded bg-blue-700 text-white text-[9px] font-bold">HOY</span>}
                    </div>
                    <div className="space-y-1.5">
                      {dayVisits.length === 0 && <p className="text-[11px] text-slate-400">Sin citas</p>}
                      {dayVisits.map((v) => (
                        <div
                          key={v.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveVisit(v);
                          }}
                          className="p-2 rounded-lg bg-blue-50 border border-blue-100 text-[11px] hover:bg-blue-100 cursor-pointer"
                        >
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
                {selectedDate === TODAY_ISO && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-700 text-white text-[10px] font-bold">DÍA ACTUAL</span>
                )}
              </div>
              {filteredVisits.filter((v) => v.scheduled_date === selectedDate).length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-xl">No hay visitas programadas para este día.</p>
              ) : (
                <div className="space-y-2">
                  {filteredVisits
                    .filter((v) => v.scheduled_date === selectedDate)
                    .map((v) => (
                      <div
                        key={v.id}
                        onClick={() => setActiveVisit(v)}
                        className="p-3.5 rounded-xl border border-slate-200 hover:border-blue-300 flex items-center justify-between cursor-pointer"
                      >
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
                  <a
                    href={buildWhatsAppUrl(c.whatsapp, `Hola ${c.first_name}, le saludamos de ${settings.company_name}.`)}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </a>
                  {(user.role === 'super_admin' || user.role === 'admin') && (
                    <button onClick={() => handleDeleteClient(c.id)} className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 cursor-pointer">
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
              {(c.location_ref || c.notes) && (
                <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-xl">{c.location_ref} {c.notes ? `• ${c.notes}` : ''}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal: Visit Detail & Quick Actions */}
      {activeVisit && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold uppercase">
                  {activeVisit.visit_type.replace('_', ' ')} • {activeVisit.status}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">{activeVisit.title}</h3>
              </div>
              <button onClick={() => setActiveVisit(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="space-y-2 text-xs text-slate-700">
              <p><strong>Cliente:</strong> {activeVisit.first_name} {activeVisit.last_name} ({activeVisit.client_phone})</p>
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
                <button
                  onClick={() => openWhatsAppNotify(activeVisit)}
                  className="flex-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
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
                    <button
                      onClick={() => setCompleteVisit(activeVisit)}
                      className="px-3 py-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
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

      {/* Modal: New Visit */}
      {showVisitModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Programar Visita</h3>
              <button onClick={() => setShowVisitModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreateVisit} className="space-y-3">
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
                <option value={0}>-- Seleccionar Cliente * --</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select value={vType} onChange={(e) => setVType(e.target.value as 'toma_medidas' | 'instalacion' | 'seguimiento')} className="px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                  <option value="toma_medidas">Toma de Medidas</option>
                  <option value="instalacion">Instalación</option>
                  <option value="seguimiento">Seguimiento</option>
                </select>
                <input required value={vTitle} onChange={(e) => setVTitle(e.target.value)} placeholder="Título *" className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="date" required value={vDate} onChange={(e) => setVDate(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input type="time" required value={vTime} onChange={(e) => setVTime(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <input required value={vAddress} onChange={(e) => setVAddress(e.target.value)} placeholder="Dirección *" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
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
              <input value={vNotes} onChange={(e) => setVNotes(e.target.value)} placeholder="Notas" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowVisitModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold cursor-pointer">Guardar Visita</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: New Client */}
      {showClientModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Registro Estandarizado de Cliente</h3>
              <button onClick={() => setShowClientModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreateClient} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input required placeholder="Nombre *" value={cForm.first_name} onChange={(e) => setCForm({ ...cForm, first_name: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input required placeholder="Apellido *" value={cForm.last_name} onChange={(e) => setCForm({ ...cForm, last_name: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <input required placeholder="Dirección Exacta *" value={cForm.address} onChange={(e) => setCForm({ ...cForm, address: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <input required placeholder="Teléfono *" value={cForm.phone} onChange={(e) => setCForm({ ...cForm, phone: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input required placeholder="WhatsApp (ej. 50255443322) *" value={cForm.whatsapp} onChange={(e) => setCForm({ ...cForm, whatsapp: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="email" required placeholder="Correo *" value={cForm.email} onChange={(e) => setCForm({ ...cForm, email: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input placeholder="NIT (Opcional)" value={cForm.nit} onChange={(e) => setCForm({ ...cForm, nit: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <input placeholder="Referencias de Ubicación (Opcional)" value={cForm.location_ref} onChange={(e) => setCForm({ ...cForm, location_ref: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              <textarea rows={2} placeholder="Notas Adicionales (Opcional)" value={cForm.notes} onChange={(e) => setCForm({ ...cForm, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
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
            <h3 className="text-base font-bold text-slate-900">Reprogramar Cita</h3>
            <form onSubmit={handleRescheduleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input type="date" required value={rDate} onChange={(e) => setRDate(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input type="time" required value={rTime} onChange={(e) => setRTime(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <input value={rNotes} onChange={(e) => setRNotes(e.target.value)} placeholder="Motivo" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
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
            <h3 className="text-base font-bold text-slate-900">Registrar Visita Realizada</h3>
            <form onSubmit={handleCompleteSubmit} className="space-y-3">
              <textarea rows={3} value={fMeas} onChange={(e) => setFMeas(e.target.value)} placeholder="Medidas tomadas en campo..." className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              <textarea rows={3} required value={fObs} onChange={(e) => setFObs(e.target.value)} placeholder="Observaciones técnicas..." className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCompleteVisit(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer">Marcar Realizada</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
