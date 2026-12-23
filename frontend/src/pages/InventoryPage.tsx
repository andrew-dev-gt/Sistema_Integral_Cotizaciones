import React, { useEffect, useState } from 'react';
import { Package, AlertTriangle, Plus, ArrowUpDown, FileSpreadsheet, X, Search, Pencil, Trash2, Image as ImageIcon } from 'lucide-react';
import { apiFetch } from '../api';
import { exportToExcel, formatCurrency } from '../utils/exports';
import type { AuthUser, CompanySettings, InventoryItem, InventoryMovement, SubcategoryOption } from '../types';

interface InventoryPageProps {
  user: AuthUser;
  settings: CompanySettings;
  focusedItemId?: number | null;
  onClearFocusedItem?: () => void;
}

export const InventoryPage: React.FC<InventoryPageProps> = ({ user, settings, focusedItemId, onClearFocusedItem }) => {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [subcategories, setSubcategories] = useState<SubcategoryOption[]>([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('todas');
  const [stockFilter, setStockFilter] = useState('todos');
  const [toast, setToast] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [moveItem, setMoveItem] = useState<InventoryItem | null>(null);

  const [form, setForm] = useState({
    sku: '',
    name: '',
    category: 'perfiles',
    subcategory: '',
    material: '',
    unit: 'barra',
    current_stock: 0,
    min_stock: 5,
    unit_cost: 0,
    supplier: '',
    location: '',
    image_path: '',
  });

  const [moveForm, setMoveForm] = useState<{ movement_type: 'entrada' | 'salida' | 'ajuste'; quantity: number; reason: string }>({
    movement_type: 'entrada',
    quantity: 1,
    reason: '',
  });

  const sym = settings.currency_symbol || 'Q';
  const canManage = user.role === 'super_admin' || user.role === 'admin';
  const canMove = user.role !== 'lector' && user.role !== 'taller';

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const load = async () => {
    const [res, catRes] = await Promise.all([
      apiFetch<{ items: InventoryItem[]; movements: InventoryMovement[] }>('/api/inventory'),
      apiFetch<{ subcategories: SubcategoryOption[] }>('/api/catalogs'),
    ]);
    setItems(res.items);
    setMovements(res.movements);
    setSubcategories(catRes.subcategories);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  useEffect(() => {
    if (focusedItemId && items.length > 0) {
      const target = items.find((i) => i.id === focusedItemId);
      if (target) {
        setMoveItem(target);
        onClearFocusedItem?.();
      }
    }
  }, [focusedItemId, items]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await apiFetch<{ path: string }>('/api/upload/product-image', {
          method: 'POST',
          body: JSON.stringify({ filename: file.name, dataUrl: String(reader.result || '') }),
        });
        setForm((prev) => ({ ...prev, image_path: res.path }));
        showToast('Imagen subida al servidor.');
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Error al subir imagen');
      }
    };
    reader.readAsDataURL(file);
  };

  const openNew = () => {
    setEditingId(null);
    setForm({ sku: '', name: '', category: 'perfiles', subcategory: '', material: '', unit: 'barra', current_stock: 0, min_stock: 5, unit_cost: 0, supplier: '', location: '', image_path: '' });
    setShowModal(true);
  };

  const openEdit = (it: InventoryItem) => {
    setEditingId(it.id);
    setForm({
      sku: it.sku,
      name: it.name,
      category: it.category,
      subcategory: it.subcategory || '',
      material: it.material,
      unit: it.unit,
      current_stock: it.current_stock,
      min_stock: it.min_stock,
      unit_cost: it.unit_cost,
      supplier: it.supplier,
      location: it.location,
      image_path: it.image_path || '',
    });
    setShowModal(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      await apiFetch(`/api/inventory/${editingId}`, { method: 'PUT', body: JSON.stringify(form) });
      showToast('Material actualizado correctamente.');
    } else {
      await apiFetch('/api/inventory', { method: 'POST', body: JSON.stringify(form) });
      showToast('Material agregado a bodega.');
    }
    setShowModal(false);
    await load();
  };

  const handleDeleteItem = async (id: number) => {
    if (!confirm('¿Eliminar este material de inventario?')) return;
    await apiFetch(`/api/inventory/${id}`, { method: 'DELETE' });
    showToast('Material eliminado.');
    await load();
  };

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveItem) return;
    await apiFetch(`/api/inventory/${moveItem.id}/movements`, { method: 'POST', body: JSON.stringify(moveForm) });
    setMoveItem(null);
    setMoveForm({ movement_type: 'entrada', quantity: 1, reason: '' });
    showToast('Movimiento de bodega registrado.');
    await load();
  };

  const lowStockItems = items.filter((i) => i.current_stock <= i.min_stock);
  const filtered = items.filter((i) => {
    if (catFilter !== 'todas' && i.category !== catFilter) return false;
    if (stockFilter === 'critico' && i.current_stock > i.min_stock) return false;
    const text = `${i.sku} ${i.name} ${i.material} ${i.supplier} ${i.subcategory}`.toLowerCase();
    return text.includes(search.toLowerCase());
  });

  const handleExport = () => {
    exportToExcel(
      'Inventario_Bodega_SIC.xlsx',
      'Inventario',
      filtered.map((i) => ({
        SKU: i.sku,
        Material: i.name,
        Categoría: i.category,
        Subcategoría: i.subcategory,
        Stock_Actual: i.current_stock,
        Stock_Mínimo: i.min_stock,
        Unidad: i.unit,
        Costo_Unitario: i.unit_cost,
        Proveedor: i.supplier,
        Ubicación: i.location,
      }))
    );
  };

  const catSubs = subcategories.filter((s) => s.category === form.category);

  return (
    <div className="space-y-5">
      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
          <span>✓ {toast}</span>
          <button onClick={() => setToast('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      {lowStockItems.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900">
            <p className="font-bold">Alerta de Stock Mínimo ({lowStockItems.length} materiales críticos)</p>
            <p className="mt-0.5">{lowStockItems.map((i) => `${i.name} (${i.current_stock} ${i.unit})`).join(' • ')}</p>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por SKU, material, proveedor..." className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm" />
          </div>
          <div className="flex gap-2">
            <button onClick={handleExport} className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Excel
            </button>
            {canManage && (
              <button onClick={openNew} className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                <Plus className="w-4 h-4" />
                Nuevo Material
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {['todas', 'perfiles', 'laminas', 'vidrios', 'herrajes', 'otros'].map((cat) => (
              <button key={cat} onClick={() => setCatFilter(cat)} className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer ${catFilter === cat ? 'bg-blue-700 text-white' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}>
                {cat}
              </button>
            ))}
          </div>
          <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <option value="todos">Todo el stock</option>
            <option value="critico">Solo stock crítico</option>
          </select>
        </div>
      </div>

      {/* Inventory Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((item) => {
          const isLow = item.current_stock <= item.min_stock;
          return (
            <div key={item.id} className={`bg-white rounded-2xl border p-5 flex flex-col justify-between gap-3 ${isLow ? 'border-amber-300 ring-1 ring-amber-200' : 'border-slate-200'}`}>
              <div className="flex gap-3">
                {item.image_path ? (
                  <img src={item.image_path} alt={item.name} className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0" />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-300 shrink-0">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-slate-500 uppercase truncate">{item.sku}</span>
                    <div className="flex items-center gap-1">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${isLow ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}>
                        {isLow ? 'Crítico' : 'OK'}
                      </span>
                      {canManage && (
                        <>
                          <button onClick={() => openEdit(item)} className="p-1 text-slate-500 hover:text-blue-700 cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={() => handleDeleteItem(item.id)} className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                        </>
                      )}
                    </div>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1 truncate">{item.name}</h3>
                  <p className="text-xs text-slate-500">{item.category.toUpperCase()}{item.subcategory ? ` / ${item.subcategory}` : ''} • {item.location || 'Bodega'}</p>
                </div>
              </div>

              <div className="flex items-end justify-between pt-2 border-t border-slate-100">
                <div>
                  <p className="text-[11px] text-slate-500">Stock Actual / Mínimo</p>
                  <p className="text-lg font-bold text-slate-900">
                    {item.current_stock} <span className="text-xs font-normal text-slate-500">{item.unit}</span>
                    <span className="text-xs font-normal text-slate-400"> / {item.min_stock}</span>
                  </p>
                  <p className="text-[11px] text-slate-500">Costo: {formatCurrency(item.unit_cost, sym)}</p>
                </div>

                {canMove && (
                  <button onClick={() => setMoveItem(item)} className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold flex items-center gap-1 cursor-pointer">
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    Mover
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Movements */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex items-center gap-2 mb-3">
          <Package className="w-4 h-4 text-blue-700" />
          <h3 className="text-sm font-bold text-slate-900">Últimos Movimientos de Bodega</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="pb-2">Fecha</th>
                <th className="pb-2">Material</th>
                <th className="pb-2">Tipo</th>
                <th className="pb-2 text-right">Cantidad</th>
                <th className="pb-2">Motivo</th>
                <th className="pb-2">Usuario</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="py-2 text-slate-500">{m.created_at.slice(0, 16)}</td>
                  <td className="py-2 font-medium text-slate-800">{m.item_name}</td>
                  <td className="py-2 uppercase font-semibold">{m.movement_type}</td>
                  <td className="py-2 text-right font-bold">{m.quantity}</td>
                  <td className="py-2 text-slate-600">{m.reason || '-'}</td>
                  <td className="py-2 text-slate-500">{m.user_name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal New / Edit Item */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{editingId ? 'Editar Material' : 'Registrar Material en Bodega'}</h3>
                <p className="text-xs text-slate-500">Complete los datos técnicos y existencias mínimas de control.</p>
              </div>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveItem} className="space-y-3">
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SKU *</label>
                  <input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Categoría *</label>
                  <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value, subcategory: '' })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                    <option value="perfiles">Perfiles</option>
                    <option value="laminas">Láminas</option>
                    <option value="vidrios">Vidrios</option>
                    <option value="herrajes">Herrajes</option>
                    <option value="otros">Otros</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Subcategoría</label>
                  <select value={form.subcategory} onChange={(e) => setForm({ ...form, subcategory: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                    <option value="">General</option>
                    {catSubs.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre del Material *</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Material</label>
                  <input value={form.material} onChange={(e) => setForm({ ...form, material: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Unidad de Medida</label>
                  <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Stock Actual</label>
                  <input type="number" step="0.1" value={form.current_stock} onChange={(e) => setForm({ ...form, current_stock: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Stock Mínimo</label>
                  <input type="number" step="0.1" value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Costo Unitario</label>
                  <input type="number" step="0.01" value={form.unit_cost} onChange={(e) => setForm({ ...form, unit_cost: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Proveedor</label>
                  <input value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ubicación en Bodega</label>
                  <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Imagen del Producto (Opcional)</label>
                <input type="file" accept="image/*" onChange={handleImageUpload} className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:font-semibold" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold cursor-pointer">Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Movement */}
      {moveItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Registrar Movimiento de Bodega</h3>
              <p className="text-xs text-slate-500">Material: {moveItem.name} (Stock actual: {moveItem.current_stock} {moveItem.unit})</p>
            </div>
            <form onSubmit={handleMovement} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo de Movimiento *</label>
                <select value={moveForm.movement_type} onChange={(e) => setMoveForm({ ...moveForm, movement_type: e.target.value as 'entrada' | 'salida' | 'ajuste' })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                  <option value="entrada">Entrada (Compra / Reposición)</option>
                  <option value="salida">Salida (Consumo en Obra / Taller)</option>
                  <option value="ajuste">Ajuste Directo</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Cantidad *</label>
                <input type="number" step="0.1" required value={moveForm.quantity} onChange={(e) => setMoveForm({ ...moveForm, quantity: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Motivo / Referencia</label>
                <input value={moveForm.reason} onChange={(e) => setMoveForm({ ...moveForm, reason: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setMoveItem(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold cursor-pointer">Aplicar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
