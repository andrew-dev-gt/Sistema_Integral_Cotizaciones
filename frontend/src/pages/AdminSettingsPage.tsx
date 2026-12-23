import React, { useEffect, useState } from 'react';
import { Shield, Users, Building2, History, Plus, X, CheckCircle2, Sliders } from 'lucide-react';
import { apiFetch } from '../api';
import type { AuthUser, CompanySettings, UserPermissions, UserRecord, UserRole } from '../types';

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

const KPI_OPTIONS = [
  { id: 'kpi_sales', label: 'KPI: Ventas Cotizaciones' },
  { id: 'kpi_conversion', label: 'KPI: Ventas Directas Catálogo' },
  { id: 'kpi_visits_stock', label: 'KPI: Visitas y Alertas Bodega' },
  { id: 'kpi_categories', label: 'KPI: Gráfico por Categorías' },
  { id: 'kpi_sellers', label: 'KPI: Rendimiento Vendedores' },
  { id: 'kpi_finance', label: 'KPI: Resumen Planilla/Créditos' },
];

export const AdminSettingsPage: React.FC<AdminSettingsPageProps> = ({ user, settings, onSettingsUpdated }) => {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: number; user_name: string; action: string; module: string; details: string; created_at: string }>>([]);
  const [sForm, setSForm] = useState<CompanySettings>(settings);
  const [toast, setToast] = useState('');

  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [permModalUser, setPermModalUser] = useState<UserRecord | null>(null);
  const [permDraft, setPermDraft] = useState<UserPermissions>({ modules: [], kpis: [] });

  const [uForm, setUForm] = useState({
    username: '',
    password: '',
    full_name: '',
    email: '',
    phone: '',
    role: 'vendedor' as UserRole,
    remuneration_type: 'mensual' as 'semanal' | 'mensual' | 'por_obra',
    base_salary: 0,
    next_payment_date: '',
    permissions: {
      modules: ['dashboard', 'quotes', 'sales', 'visits', 'inventory', 'payroll', 'reports'],
      kpis: ['kpi_sales', 'kpi_conversion', 'kpi_visits_stock', 'kpi_categories', 'kpi_sellers'],
    } as UserPermissions,
  });

  const isSuper = user.role === 'super_admin';

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const load = async () => {
    const uList = await apiFetch<UserRecord[]>('/api/users');
    setUsers(uList);
    if (isSuper) {
      const logs = await apiFetch<typeof auditLogs>('/api/audit');
      setAuditLogs(logs);
    }
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await apiFetch<CompanySettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(sForm),
    });
    onSettingsUpdated(updated);
    showToast('Configuración global guardada correctamente.');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSForm((prev) => ({ ...prev, logo_data_url: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/users', { method: 'POST', body: JSON.stringify(uForm) });
    setShowUserModal(false);
    showToast('Usuario creado con sus permisos configurados.');
    await load();
  };

  const toggleUserActive = async (u: UserRecord) => {
    await apiFetch(`/api/users/${u.id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...u, active: u.active ? 0 : 1 }),
    });
    showToast(`Estado de ${u.full_name} actualizado.`);
    await load();
  };

  const openPermEditor = (u: UserRecord) => {
    setPermModalUser(u);
    setPermDraft({
      modules: u.permissions?.modules || [],
      kpis: u.permissions?.kpis || [],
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

  const savePermissions = async () => {
    if (!permModalUser) return;
    await apiFetch(`/api/users/${permModalUser.id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...permModalUser, permissions: permDraft }),
    });
    setPermModalUser(null);
    showToast('Permisos de apartados y KPIs actualizados.');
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

      {/* Users Management */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-700" />
            <h2 className="text-base font-bold text-slate-900">Usuarios, Roles y Permisos Granulares</h2>
          </div>
          <button
            onClick={() => setShowUserModal(true)}
            className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo Usuario
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="pb-2">Usuario</th>
                <th className="pb-2">Nombre Completo</th>
                <th className="pb-2">Rol</th>
                <th className="pb-2">Apartados / KPIs</th>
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
                  <td className="py-2.5 text-slate-600">
                    {u.permissions?.modules.length || 0} módulos • {u.permissions?.kpis.length || 0} KPIs
                  </td>
                  <td className="py-2.5">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                      {u.active ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="py-2.5 text-right space-x-2">
                    {!(u.role === 'super_admin' && !isSuper) && (
                      <>
                        <button
                          onClick={() => openPermEditor(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100 cursor-pointer"
                        >
                          <Sliders className="w-3 h-3" />
                          Permisos
                        </button>
                        <button onClick={() => toggleUserActive(u)} className="text-xs font-semibold text-slate-600 hover:underline cursor-pointer">
                          {u.active ? 'Desactivar' : 'Activar'}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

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
              <input value={sForm.company_email} onChange={(e) => setSForm({ ...sForm, company_email: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">Margen %</label>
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
            <table className="w-full text-left text-xs">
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

      {/* Modal: Edit Granular Permissions */}
      {permModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Permisos de {permModalUser.full_name}</h3>
                <p className="text-xs text-slate-500">Habilite o deshabilite apartados y secciones de KPIs.</p>
              </div>
              <button onClick={() => setPermModalUser(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <div className="space-y-3">
              <div>
                <p className="text-xs font-bold text-slate-800 mb-2">Apartados del Sistema:</p>
                <div className="grid grid-cols-2 gap-2">
                  {MODULE_OPTIONS.map((m) => (
                    <label key={m.id} className="flex items-center gap-2 text-xs text-slate-700 p-2 rounded-xl bg-slate-50 border border-slate-100 cursor-pointer">
                      <input type="checkbox" checked={permDraft.modules.includes(m.id)} onChange={() => toggleDraftModule(m.id)} />
                      {m.label}
                    </label>
                  ))}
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

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setPermModalUser(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
              <button onClick={savePermissions} className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer">
                <CheckCircle2 className="w-4 h-4" />
                Guardar Permisos
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Create User */}
      {showUserModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Crear Nuevo Usuario</h3>
              <button onClick={() => setShowUserModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreateUser} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input required placeholder="Usuario *" value={uForm.username} onChange={(e) => setUForm({ ...uForm, username: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input required type="password" placeholder="Contraseña *" value={uForm.password} onChange={(e) => setUForm({ ...uForm, password: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <input required placeholder="Nombre Completo *" value={uForm.full_name} onChange={(e) => setUForm({ ...uForm, full_name: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <input required type="email" placeholder="Correo *" value={uForm.email} onChange={(e) => setUForm({ ...uForm, email: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input placeholder="Teléfono" value={uForm.phone} onChange={(e) => setUForm({ ...uForm, phone: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select value={uForm.role} onChange={(e) => setUForm({ ...uForm, role: e.target.value as UserRole })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                  {isSuper && <option value="super_admin">Super Admin</option>}
                  <option value="admin">Administrador</option>
                  <option value="vendedor">Vendedor / Técnico</option>
                  <option value="lector">Lector</option>
                </select>
                <select value={uForm.remuneration_type} onChange={(e) => setUForm({ ...uForm, remuneration_type: e.target.value as 'semanal' | 'mensual' | 'por_obra' })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                  <option value="mensual">Pago Mensual</option>
                  <option value="semanal">Pago Semanal</option>
                  <option value="por_obra">Pago Por Obra</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="number" placeholder="Sueldo Base" value={uForm.base_salary || ''} onChange={(e) => setUForm({ ...uForm, base_salary: Number(e.target.value) })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input type="date" value={uForm.next_payment_date} onChange={(e) => setUForm({ ...uForm, next_payment_date: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>

              <div>
                <p className="text-xs font-bold text-slate-700 mb-1.5">Apartados habilitados:</p>
                <div className="grid grid-cols-2 gap-1.5 max-h-32 overflow-y-auto">
                  {MODULE_OPTIONS.map((m) => (
                    <label key={m.id} className="flex items-center gap-1.5 text-[11px] text-slate-700">
                      <input
                        type="checkbox"
                        checked={uForm.permissions.modules.includes(m.id)}
                        onChange={() =>
                          setUForm((prev) => ({
                            ...prev,
                            permissions: {
                              ...prev.permissions,
                              modules: prev.permissions.modules.includes(m.id)
                                ? prev.permissions.modules.filter((x) => x !== m.id)
                                : [...prev.permissions.modules, m.id],
                            },
                          }))
                        }
                      />
                      {m.label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowUserModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold cursor-pointer">Crear Usuario</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
