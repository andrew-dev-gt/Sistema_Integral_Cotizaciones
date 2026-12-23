import React, { useEffect, useState } from 'react';
import {
  Shield,
  Users,
  Building2,
  History,
  Plus,
  X,
  CheckCircle2,
  Sliders,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Timer,
  Send,
} from 'lucide-react';
import { apiFetch } from '../api';
import type { AuthUser, CompanySettings, CrudPermission, ServiceRenewal, UserPermissions, UserRecord, UserRole } from '../types';

interface AdminSettingsPageProps {
  user: AuthUser;
  settings: CompanySettings;
  onSettingsUpdated: (s: CompanySettings) => void;
}

const MODULE_OPTIONS = [
  { id: 'dashboard', label: 'Inicio & KPIs' },
  { id: 'quotes', label: 'Cotizaciones' },
  { id: 'sales', label: 'Ventas y Catálogo' },
  { id: 'visits', label: 'Clientes y Agenda' },
  { id: 'inventory', label: 'Inventario y Bodega' },
  { id: 'payroll', label: 'Planillas y Sueldos' },
  { id: 'credits', label: 'Créditos y Cuentas' },
  { id: 'reports', label: 'Reportes PDF/Excel' },
  { id: 'admin', label: 'Roles y Configuración' },
];

const CRUD_MODULES = [
  { id: 'quotes', label: 'Cotizaciones' },
  { id: 'sales', label: 'Ventas' },
  { id: 'clients', label: 'Clientes' },
  { id: 'visits', label: 'Agenda / Visitas' },
  { id: 'inventory', label: 'Inventario' },
  { id: 'payroll', label: 'Planillas' },
  { id: 'credits', label: 'Créditos' },
];

const KPI_OPTIONS = [
  { id: 'kpi_sales', label: 'KPI: Ventas Cotizaciones' },
  { id: 'kpi_conversion', label: 'KPI: Ventas Directas' },
  { id: 'kpi_visits_stock', label: 'KPI: Visitas y Stock' },
  { id: 'kpi_categories', label: 'KPI: Categorías' },
  { id: 'kpi_sellers', label: 'KPI: Vendedores' },
  { id: 'kpi_finance', label: 'KPI: Planilla/Créditos' },
];

const DEFAULT_CRUD: CrudPermission = { view: true, create: false, edit: false, delete: false };

export const AdminSettingsPage: React.FC<AdminSettingsPageProps> = ({ user, settings, onSettingsUpdated }) => {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [renewals, setRenewals] = useState<ServiceRenewal[]>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: number; user_name: string; action: string; module: string; details: string; created_at: string }>>([]);
  const [sForm, setSForm] = useState<CompanySettings>(settings);
  const [toast, setToast] = useState('');

  // Modals
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [showPw, setShowPw] = useState(false);

  const [permModalUser, setPermModalUser] = useState<UserRecord | null>(null);
  const [permDraft, setPermDraft] = useState<UserPermissions>({ modules: [], kpis: [], actions: {} });

  // Service Renewal Modal (Super Admin)
  const [showRenewalModal, setShowRenewalModal] = useState(false);
  const [rForm, setRForm] = useState({
    title: '',
    due_date: '',
    reminder_count: 3,
    color: 'blue' as 'blue' | 'emerald' | 'amber' | 'rose' | 'indigo',
    visible_roles: ['super_admin', 'admin'] as string[],
    notify_email: true,
    notify_whatsapp: true,
    notify_system: true,
  });

  const [uForm, setUForm] = useState({
    username: '',
    password: '',
    full_name: '',
    email: '',
    phone: '',
    role: 'vendedor' as UserRole,
    active: 1,
    remuneration_type: 'mensual' as 'semanal' | 'mensual' | 'por_obra',
    base_salary: 0,
    next_payment_date: '',
  });

  const isSuper = user.role === 'super_admin';

  const canModifyTarget = (target: UserRecord) => {
    if (isSuper) return true;
    // Admin cannot modify or delete other Admins or Super Admin
    return target.role !== 'super_admin' && target.role !== 'admin';
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const load = async () => {
    const uList = await apiFetch<UserRecord[]>('/api/users');
    setUsers(uList);
    if (isSuper) {
      const [logs, ren] = await Promise.all([
        apiFetch<typeof auditLogs>('/api/audit'),
        apiFetch<ServiceRenewal[]>('/api/renewals'),
      ]);
      setAuditLogs(logs);
      setRenewals(ren);
    }
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await apiFetch<CompanySettings>('/api/settings', { method: 'PUT', body: JSON.stringify(sForm) });
    onSettingsUpdated(updated);
    showToast('Configuración global guardada correctamente.');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setSForm((prev) => ({ ...prev, logo_data_url: String(reader.result || '') }));
    reader.readAsDataURL(file);
  };

  const openNewUser = () => {
    setEditingUserId(null);
    setShowPw(false);
    setUForm({
      username: '',
      password: '',
      full_name: '',
      email: '',
      phone: '',
      role: 'vendedor',
      active: 1,
      remuneration_type: 'mensual',
      base_salary: 0,
      next_payment_date: '',
    });
    setShowUserModal(true);
  };

  const openEditUser = (u: UserRecord) => {
    setEditingUserId(u.id);
    setShowPw(false);
    setUForm({
      username: u.username,
      password: '',
      full_name: u.full_name,
      email: u.email,
      phone: u.phone || '',
      role: u.role,
      active: u.active,
      remuneration_type: u.remuneration_type,
      base_salary: Number(u.base_salary || 0),
      next_payment_date: u.next_payment_date || '',
    });
    setShowUserModal(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingUserId) {
      const target = users.find((x) => x.id === editingUserId);
      await apiFetch(`/api/users/${editingUserId}`, {
        method: 'PUT',
        body: JSON.stringify({ ...uForm, permissions: target?.permissions }),
      });
      showToast('Usuario actualizado correctamente.');
    } else {
      await apiFetch('/api/users', { method: 'POST', body: JSON.stringify(uForm) });
      showToast('Usuario creado correctamente.');
    }
    setShowUserModal(false);
    await load();
  };

  const handleDeleteUser = async (u: UserRecord) => {
    if (!confirm(`¿Eliminar al usuario ${u.full_name}?`)) return;
    await apiFetch(`/api/users/${u.id}`, { method: 'DELETE' });
    showToast('Usuario eliminado.');
    await load();
  };

  const openPermEditor = (u: UserRecord) => {
    setPermModalUser(u);
    setPermDraft({
      modules: u.permissions?.modules || [],
      kpis: u.permissions?.kpis || [],
      actions: u.permissions?.actions || {},
    });
  };

  const toggleDraftModule = (id: string) => {
    setPermDraft((prev) => ({
      ...prev,
      modules: prev.modules.includes(id) ? prev.modules.filter((x) => x !== id) : [...prev.modules, id],
    }));
  };

  const toggleDraftKpi = (id: string) => {
    setPermDraft((prev) => ({
      ...prev,
      kpis: prev.kpis.includes(id) ? prev.kpis.filter((x) => x !== id) : [...prev.kpis, id],
    }));
  };

  const toggleCrud = (mod: string, action: keyof CrudPermission) => {
    setPermDraft((prev) => {
      const curr = prev.actions?.[mod] || { ...DEFAULT_CRUD };
      return {
        ...prev,
        actions: {
          ...(prev.actions || {}),
          [mod]: { ...curr, [action]: !curr[action] },
        },
      };
    });
  };

  const savePermissions = async () => {
    if (!permModalUser) return;
    await apiFetch(`/api/users/${permModalUser.id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...permModalUser, permissions: permDraft }),
    });
    setPermModalUser(null);
    showToast('Permisos CRUD y KPIs actualizados.');
    await load();
  };

  const handleCreateRenewal = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/renewals', { method: 'POST', body: JSON.stringify(rForm) });
    setShowRenewalModal(false);
    setRForm({
      title: '',
      due_date: '',
      reminder_count: 3,
      color: 'blue',
      visible_roles: ['super_admin', 'admin'],
      notify_email: true,
      notify_whatsapp: true,
      notify_system: true,
    });
    showToast('Contador de renovación creado.');
    await load();
  };

  const handleLogRenewalAlert = async (id: number, channel: string) => {
    await apiFetch(`/api/renewals/${id}/log-alert`, {
      method: 'POST',
      body: JSON.stringify({ channel, note: `Alerta enviada vía ${channel}` }),
    });
    showToast(`Constancia de alerta (${channel}) registrada.`);
    await load();
  };

  const handleDeleteRenewal = async (id: number) => {
    if (!confirm('¿Eliminar este contador de renovación?')) return;
    await apiFetch(`/api/renewals/${id}`, { method: 'DELETE' });
    showToast('Contador eliminado.');
    await load();
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
          <span>✓ {toast}</span>
          <button onClick={() => setToast('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Users & Roles Management (Responsive Cards on Mobile + Table on Desktop) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-700" />
            <h2 className="text-base font-bold text-slate-900">Usuarios, Roles y Permisos CRUD</h2>
          </div>
          <button onClick={openNewUser} className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" />
            Nuevo Usuario
          </button>
        </div>

        {/* Mobile Stacked Cards */}
        <div className="md:hidden space-y-3">
          {users.map((u) => (
            <div key={u.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-bold text-slate-900">{u.full_name}</p>
                  <p className="text-slate-500">@{u.username} • {u.email}</p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold uppercase">
                  {u.role.replace('_', ' ')}
                </span>
              </div>
              {canModifyTarget(u) && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                  <button onClick={() => openPermEditor(u)} className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-semibold flex items-center gap-1">
                    <Sliders className="w-3 h-3" /> Permisos CRUD
                  </button>
                  <button onClick={() => openEditUser(u)} className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold flex items-center gap-1">
                    <Pencil className="w-3 h-3" /> Editar
                  </button>
                  {u.id !== user.id && (
                    <button onClick={() => handleDeleteUser(u)} className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-semibold flex items-center gap-1">
                      <Trash2 className="w-3 h-3" /> Eliminar
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="pb-2">Usuario</th>
                <th className="pb-2">Nombre / Correo</th>
                <th className="pb-2">Rol</th>
                <th className="pb-2">Estado</th>
                <th className="pb-2 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 font-semibold text-slate-900">{u.username}</td>
                  <td className="py-2.5 text-slate-700">
                    {u.full_name}
                    <span className="block text-[11px] text-slate-400">{u.email}</span>
                  </td>
                  <td className="py-2.5 uppercase font-semibold text-blue-700">{u.role.replace('_', ' ')}</td>
                  <td className="py-2.5">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                      {u.active ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="py-2.5 text-right space-x-2">
                    {canModifyTarget(u) ? (
                      <>
                        <button onClick={() => openPermEditor(u)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100 cursor-pointer">
                          <Sliders className="w-3 h-3" /> Permisos
                        </button>
                        <button onClick={() => openEditUser(u)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold hover:bg-amber-100 cursor-pointer">
                          <Pencil className="w-3 h-3" /> Editar
                        </button>
                        {u.id !== user.id && (
                          <button onClick={() => handleDeleteUser(u)} className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer" title="Eliminar">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="text-[11px] text-slate-400">Protegido por jerarquía</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Service Renewal Countdowns Manager (Super Admin Only) */}
      {isSuper && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-blue-700" />
              <div>
                <h2 className="text-base font-bold text-slate-900">Contadores de Renovación de Servicios (Super Admin)</h2>
                <p className="text-xs text-slate-500">Configura vencimientos visibles en el Panel de Inicio y registra constancias de alertas.</p>
              </div>
            </div>
            <button onClick={() => setShowRenewalModal(true)} className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Plus className="w-4 h-4" />
              Nuevo Contador
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {renewals.map((r) => (
              <div key={r.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-bold text-slate-900 text-sm">{r.title}</p>
                    <p className="text-slate-500">Vence: {r.due_date} • Avisos: {r.reminder_count} • Color: {r.color}</p>
                    <p className="text-[11px] text-slate-500">Visible para: {r.visible_roles.join(', ')}</p>
                  </div>
                  <button onClick={() => handleDeleteRenewal(r.id)} className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {r.notify_email ? (
                    <button onClick={() => handleLogRenewalAlert(r.id, 'Correo')} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-blue-50 text-[11px] font-semibold flex items-center gap-1 cursor-pointer">
                      <Send className="w-3 h-3 text-blue-700" /> Constancia Correo
                    </button>
                  ) : null}
                  {r.notify_whatsapp ? (
                    <button onClick={() => handleLogRenewalAlert(r.id, 'WhatsApp')} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-emerald-50 text-[11px] font-semibold flex items-center gap-1 cursor-pointer">
                      <Send className="w-3 h-3 text-emerald-700" /> Constancia WhatsApp
                    </button>
                  ) : null}
                  {r.notify_system ? (
                    <button onClick={() => handleLogRenewalAlert(r.id, 'Sistema')} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-indigo-50 text-[11px] font-semibold flex items-center gap-1 cursor-pointer">
                      <Send className="w-3 h-3 text-indigo-700" /> Constancia Sistema
                    </button>
                  ) : null}
                </div>
                {r.alert_logs.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 space-y-1 max-h-24 overflow-y-auto">
                    {r.alert_logs.map((al, i) => (
                      <p key={i} className="text-[10px] text-slate-600">
                        [{al.sent_at}] <strong>{al.channel}</strong> por {al.sent_by}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Global Settings (Super Admin Only) */}
      {isSuper && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-700" />
            <h2 className="text-base font-bold text-slate-900">Configuración Global de la Empresa</h2>
          </div>

          <form onSubmit={handleSaveSettings} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre de la Empresa</label>
              <input value={sForm.company_name} onChange={(e) => setSForm({ ...sForm, company_name: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Subtítulo / Giro</label>
              <input value={sForm.company_subtitle} onChange={(e) => setSForm({ ...sForm, company_subtitle: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Teléfono</label>
              <input value={sForm.company_phone} onChange={(e) => setSForm({ ...sForm, company_phone: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Correo Corporativo</label>
              <input type="email" value={sForm.company_email} onChange={(e) => setSForm({ ...sForm, company_email: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Dirección</label>
              <input value={sForm.company_address} onChange={(e) => setSForm({ ...sForm, company_address: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NIT</label>
              <input value={sForm.company_nit} onChange={(e) => setSForm({ ...sForm, company_nit: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Moneda</label>
                <input value={sForm.currency_symbol} onChange={(e) => setSForm({ ...sForm, currency_symbol: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">IVA %</label>
                <input type="number" step="0.1" value={sForm.tax_rate} onChange={(e) => setSForm({ ...sForm, tax_rate: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Margen</label>
                <input type="number" step="1" value={sForm.default_margin} onChange={(e) => setSForm({ ...sForm, default_margin: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Logotipo Corporativo</label>
              <input type="file" accept="image/*" onChange={handleLogoUpload} className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:font-semibold" />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button type="submit" className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                <Shield className="w-4 h-4" />
                Guardar Configuración Global
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Audit Log */}
      {isSuper && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-blue-700" />
            <h2 className="text-base font-bold text-slate-900">Bitácora de Auditoría del Sistema</h2>
          </div>
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs min-w-[540px]">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="pb-2">Fecha</th>
                  <th className="pb-2">Usuario</th>
                  <th className="pb-2">Módulo</th>
                  <th className="pb-2">Acción</th>
                  <th className="pb-2">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 text-slate-500">{l.created_at.slice(0, 16)}</td>
                    <td className="py-2 font-semibold text-slate-800">{l.user_name}</td>
                    <td className="py-2 text-blue-700 font-medium">{l.module}</td>
                    <td className="py-2 text-slate-800">{l.action}</td>
                    <td className="py-2 text-slate-500">{l.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Granular CRUD Permissions */}
      {permModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-xl">
            <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-start">
              <div>
                <h3 className="text-base font-bold text-slate-900">Permisos CRUD de {permModalUser.full_name}</h3>
                <p className="text-xs text-slate-500">Define qué módulos puede ver y sus acciones exactas (Ver, Crear, Editar, Eliminar).</p>
              </div>
              <button onClick={() => setPermModalUser(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div>
                <p className="text-xs font-bold text-slate-800 mb-2">Módulos visibles en el menú:</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {MODULE_OPTIONS.map((m) => (
                    <label key={m.id} className="flex items-center gap-2 text-xs text-slate-700 p-2 rounded-xl bg-slate-50 border border-slate-100 cursor-pointer">
                      <input type="checkbox" checked={permDraft.modules.includes(m.id)} onChange={() => toggleDraftModule(m.id)} />
                      {m.label}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-800 mb-2">Nivel de acceso CRUD por módulo (incluye Editar Clientes):</p>
                <div className="space-y-2">
                  {CRUD_MODULES.map((m) => {
                    const curr = permDraft.actions?.[m.id] || DEFAULT_CRUD;
                    return (
                      <div key={m.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-800">{m.label}</span>
                        <div className="flex flex-wrap gap-3">
                          {(['view', 'create', 'edit', 'delete'] as Array<keyof CrudPermission>).map((act) => (
                            <label key={act} className="flex items-center gap-1 capitalize cursor-pointer">
                              <input type="checkbox" checked={Boolean(curr[act])} onChange={() => toggleCrud(m.id, act)} />
                              {act === 'view' ? 'Ver' : act === 'create' ? 'Crear' : act === 'edit' ? 'Editar' : 'Eliminar'}
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-800 mb-2">Secciones visibles dentro de KPIs:</p>
                <div className="grid grid-cols-2 gap-2">
                  {KPI_OPTIONS.map((k) => (
                    <label key={k.id} className="flex items-center gap-2 text-xs text-slate-700 p-2 rounded-xl bg-blue-50/50 border border-blue-100 cursor-pointer">
                      <input type="checkbox" checked={permDraft.kpis.includes(k.id)} onChange={() => toggleDraftKpi(k.id)} />
                      {k.label}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-100 flex justify-end gap-2">
              <button onClick={() => setPermModalUser(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
              <button onClick={savePermissions} className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer">
                <CheckCircle2 className="w-4 h-4" />
                Guardar Permisos
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit User (with Password Eye Toggle) */}
      {showUserModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{editingUserId ? 'Editar Usuario' : 'Crear Nuevo Usuario'}</h3>
                <p className="text-xs text-slate-500">Gestiona correo, rol y credenciales de acceso al portal.</p>
              </div>
              <button onClick={() => setShowUserModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveUser} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Usuario *</label>
                  <input required disabled={Boolean(editingUserId)} value={uForm.username} onChange={(e) => setUForm({ ...uForm, username: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {editingUserId ? 'Nueva Contraseña (Opcional)' : 'Contraseña *'}
                  </label>
                  <div className="relative">
                    <input
                      required={!editingUserId}
                      type={showPw ? 'text' : 'password'}
                      value={uForm.password}
                      onChange={(e) => setUForm({ ...uForm, password: e.target.value })}
                      placeholder={editingUserId ? 'Dejar vacío para no cambiar' : '••••••••'}
                      className="w-full pl-3 pr-9 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                    <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer">
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre Completo *</label>
                <input required value={uForm.full_name} onChange={(e) => setUForm({ ...uForm, full_name: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Correo Electrónico *</label>
                  <input required type="email" value={uForm.email} onChange={(e) => setUForm({ ...uForm, email: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Teléfono</label>
                  <input value={uForm.phone} onChange={(e) => setUForm({ ...uForm, phone: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Rol *</label>
                  <select value={uForm.role} onChange={(e) => setUForm({ ...uForm, role: e.target.value as UserRole })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                    {isSuper && <option value="super_admin">Super Admin</option>}
                    {isSuper && <option value="admin">Administrador</option>}
                    <option value="vendedor">Vendedor / Técnico</option>
                    <option value="taller">Taller</option>
                    <option value="lector">Lector</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Esquema de Pago</label>
                  <select value={uForm.remuneration_type} onChange={(e) => setUForm({ ...uForm, remuneration_type: e.target.value as 'semanal' | 'mensual' | 'por_obra' })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                    <option value="mensual">Pago Mensual</option>
                    <option value="semanal">Pago Semanal</option>
                    <option value="por_obra">Pago Por Obra</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowUserModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold cursor-pointer">Guardar Usuario</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: New Service Renewal Countdown */}
      {showRenewalModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Nuevo Contador de Renovación</h3>
                <p className="text-xs text-slate-500">Aparecerá en el Panel de Inicio para los roles seleccionados.</p>
              </div>
              <button onClick={() => setShowRenewalModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreateRenewal} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Título del Servicio *</label>
                <input required value={rForm.title} onChange={(e) => setRForm({ ...rForm, title: e.target.value })} placeholder="Ej. Renovación Hosting & Dominio" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha Vencimiento *</label>
                  <input type="date" required value={rForm.due_date} onChange={(e) => setRForm({ ...rForm, due_date: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Avisos Previos</label>
                  <input type="number" min={1} max={30} value={rForm.reminder_count} onChange={(e) => setRForm({ ...rForm, reminder_count: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Color del Contador</label>
                <select value={rForm.color} onChange={(e) => setRForm({ ...rForm, color: e.target.value as typeof rForm.color })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                  <option value="blue">Azul</option>
                  <option value="emerald">Verde</option>
                  <option value="amber">Ámbar</option>
                  <option value="rose">Rojo</option>
                  <option value="indigo">Índigo</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Visible para roles:</label>
                <div className="flex flex-wrap gap-2 text-xs">
                  {['super_admin', 'admin', 'vendedor', 'taller', 'lector'].map((role) => (
                    <label key={role} className="flex items-center gap-1 capitalize cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rForm.visible_roles.includes(role)}
                        onChange={() =>
                          setRForm((prev) => ({
                            ...prev,
                            visible_roles: prev.visible_roles.includes(role)
                              ? prev.visible_roles.filter((x) => x !== role)
                              : [...prev.visible_roles, role],
                          }))
                        }
                      />
                      {role.replace('_', ' ')}
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-3 text-xs pt-1">
                <label className="flex items-center gap-1"><input type="checkbox" checked={rForm.notify_email} onChange={(e) => setRForm({ ...rForm, notify_email: e.target.checked })} /> Correo</label>
                <label className="flex items-center gap-1"><input type="checkbox" checked={rForm.notify_whatsapp} onChange={(e) => setRForm({ ...rForm, notify_whatsapp: e.target.checked })} /> WhatsApp</label>
                <label className="flex items-center gap-1"><input type="checkbox" checked={rForm.notify_system} onChange={(e) => setRForm({ ...rForm, notify_system: e.target.checked })} /> Sistema</label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowRenewalModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold cursor-pointer">Crear Contador</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
