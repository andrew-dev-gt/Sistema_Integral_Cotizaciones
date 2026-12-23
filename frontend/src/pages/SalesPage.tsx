import React, { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  Pencil,
  FileDown,
  X,
  CheckCircle2,
  Tag,
  UserPlus,
  Image as ImageIcon,
  History,
} from 'lucide-react';
import { apiFetch } from '../api';
import { exportSalePDF, formatCurrency } from '../utils/exports';
import { QuickClientModal } from '../components/QuickClientModal';
import type {
  AuthUser,
  Client,
  ColorOption,
  CompanySettings,
  InventoryItem,
  SalesAuditEntry,
  SalesOrder,
  SalesProduct,
  SubcategoryOption,
  UserRecord,
} from '../types';

interface SalesPageProps {
  user: AuthUser;
  settings: CompanySettings;
}

const ALL_CATEGORIES = ['ventanas', 'puertas', 'barandas', 'portones', 'estructuras', 'herrajes', 'perfiles', 'vidrios', 'laminas'];

export const SalesPage: React.FC<SalesPageProps> = ({ user, settings }) => {
  const [subTab, setSubTab] = useState<'catalog' | 'history' | 'audit'>('catalog');
  const [products, setProducts] = useState<SalesProduct[]>([]);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [salesAudit, setSalesAudit] = useState<SalesAuditEntry[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [staff, setStaff] = useState<UserRecord[]>([]);
  const [colors, setColors] = useState<ColorOption[]>([]);
  const [subcategories, setSubcategories] = useState<SubcategoryOption[]>([]);

  const [search, setSearch] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [sellerFilter, setSellerFilter] = useState('todos');
  const [clientFilter, setClientFilter] = useState(0);
  const [toast, setToast] = useState('');
  const [showQuickClient, setShowQuickClient] = useState(false);

  // Cart state (per-item discount + tax_mode)
  const [cart, setCart] = useState<Array<{ product: SalesProduct; quantity: number; discount_amount: number }>>([]);
  const [cartClientId, setCartClientId] = useState(0);
  const [cartTaxMode, setCartTaxMode] = useState<'add' | 'included' | 'none'>('add');
  const [cartPayMethod, setCartPayMethod] = useState('efectivo');
  const [cartNotes, setCartNotes] = useState('');

  // Product Modal
  const [showProdModal, setShowProdModal] = useState(false);
  const [editingProdId, setEditingProdId] = useState<number | null>(null);
  const [pForm, setPForm] = useState({
    sku: '',
    name: '',
    category: 'ventanas',
    subcategory: '',
    color_finish: 'Negro Mate',
    price: 0,
    unit: 'unidad',
    stock: 10,
    inventory_item_id: 0,
    image_path: '',
    description: '',
    active: 1,
  });

  // Super Admin Edit/Delete Sale Modals
  const [editingSale, setEditingSale] = useState<SalesOrder | null>(null);
  const [editSaleForm, setEditSaleForm] = useState({ payment_method: 'efectivo', notes: '', reason: '' });
  const [deletingSale, setDeletingSale] = useState<SalesOrder | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  const sym = settings.currency_symbol || 'Q';
  const canManage = user.role === 'super_admin' || user.role === 'admin';
  const isSuper = user.role === 'super_admin';
  const canSell = user.role !== 'lector' && user.role !== 'taller';

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadAll = async () => {
    const [pData, oData, cData, uData, catData, invData] = await Promise.all([
      apiFetch<SalesProduct[]>('/api/sales/products'),
      apiFetch<SalesOrder[]>('/api/sales/orders'),
      apiFetch<Client[]>('/api/clients'),
      apiFetch<UserRecord[]>('/api/users'),
      apiFetch<{ colors: ColorOption[]; subcategories: SubcategoryOption[] }>('/api/catalogs'),
      apiFetch<{ items: InventoryItem[] }>('/api/inventory'),
    ]);
    setProducts(pData);
    setOrders(oData);
    setClients(cData);
    setStaff(uData);
    setColors(catData.colors);
    setSubcategories(catData.subcategories);
    setInventoryItems(invData.items);
    if (isSuper) {
      const aData = await apiFetch<SalesAuditEntry[]>('/api/sales/audit').catch(() => []);
      setSalesAudit(aData);
    }
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  };

  const addToCart = (prod: SalesProduct) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === prod.id);
      if (idx >= 0) {
        return prev.map((i, k) => (k === idx ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, { product: prod, quantity: 1, discount_amount: 0 }];
    });
  };

  const updateCartItem = (id: number, patch: { quantity?: number; discount_amount?: number }) => {
    setCart((prev) =>
      prev
        .map((i) => (i.product.id === id ? { ...i, ...patch } : i))
        .filter((i) => i.quantity > 0)
    );
  };

  const removeFromCart = (id: number) => {
    setCart((prev) => prev.filter((i) => i.product.id !== id));
  };

  const rawCartSum = cart.reduce((s, i) => s + Math.max(0, i.product.price * i.quantity - i.discount_amount), 0);
  const taxRate = Number(settings.tax_rate || 12);
  let cartSubtotal = rawCartSum;
  let cartTax = 0;
  let cartTotal = rawCartSum;

  if (cartTaxMode === 'add') {
    cartTax = Number(((rawCartSum * taxRate) / 100).toFixed(2));
    cartTotal = Number((rawCartSum + cartTax).toFixed(2));
  } else if (cartTaxMode === 'included') {
    cartSubtotal = Number((rawCartSum / (1 + taxRate / 100)).toFixed(2));
    cartTax = Number((rawCartSum - cartSubtotal).toFixed(2));
    cartTotal = Number(rawCartSum.toFixed(2));
  } else {
    cartSubtotal = Number(rawCartSum.toFixed(2));
    cartTax = 0;
    cartTotal = cartSubtotal;
  }

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    const res = await apiFetch<{ sale_number: string }>('/api/sales/orders', {
      method: 'POST',
      body: JSON.stringify({
        client_id: cartClientId || null,
        tax_mode: cartTaxMode,
        payment_method: cartPayMethod,
        notes: cartNotes,
        items: cart.map((i) => ({ product_id: i.product.id, quantity: i.quantity, discount_amount: i.discount_amount })),
      }),
    });
    setCart([]);
    setCartNotes('');
    showToast(`¡Venta ${res.sale_number} registrada y stock descontado automáticamente!`);
    await loadAll();
  };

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
        setPForm((prev) => ({ ...prev, image_path: res.path }));
        showToast('Imagen subida al servidor correctamente.');
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Error al subir imagen');
      }
    };
    reader.readAsDataURL(file);
  };

  const openNewProduct = () => {
    setEditingProdId(null);
    setPForm({
      sku: '',
      name: '',
      category: 'ventanas',
      subcategory: '',
      color_finish: colors[0]?.name || 'Negro Mate',
      price: 0,
      unit: 'unidad',
      stock: 10,
      inventory_item_id: 0,
      image_path: '',
      description: '',
      active: 1,
    });
    setShowProdModal(true);
  };

  const openEditProduct = (p: SalesProduct) => {
    setEditingProdId(p.id);
    setPForm({
      sku: p.sku,
      name: p.name,
      category: p.category,
      subcategory: p.subcategory || '',
      color_finish: p.color_finish,
      price: p.price,
      unit: p.unit,
      stock: p.stock,
      inventory_item_id: p.inventory_item_id || 0,
      image_path: p.image_path || '',
      description: p.description,
      active: p.active,
    });
    setShowProdModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...pForm, inventory_item_id: pForm.inventory_item_id || null };
    if (editingProdId) {
      await apiFetch(`/api/sales/products/${editingProdId}`, { method: 'PUT', body: JSON.stringify(payload) });
      showToast('Producto actualizado.');
    } else {
      await apiFetch('/api/sales/products', { method: 'POST', body: JSON.stringify(payload) });
      showToast('Producto agregado al catálogo.');
    }
    setShowProdModal(false);
    await loadAll();
  };

  const handleDeleteProduct = async (id: number) => {
    if (!confirm('¿Eliminar este producto del catálogo?')) return;
    await apiFetch(`/api/sales/products/${id}`, { method: 'DELETE' });
    showToast('Producto eliminado.');
    await loadAll();
  };

  const handleEditSaleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSale) return;
    await apiFetch(`/api/sales/orders/${editingSale.id}`, { method: 'PUT', body: JSON.stringify(editSaleForm) });
    setEditingSale(null);
    showToast('Venta actualizada y registrada en auditoría.');
    await loadAll();
  };

  const handleDeleteSaleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletingSale || !deleteReason.trim()) return;
    await apiFetch(`/api/sales/orders/${deletingSale.id}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason: deleteReason }),
    });
    setDeletingSale(null);
    setDeleteReason('');
    showToast('Venta eliminada y registrada en auditoría.');
    await loadAll();
  };

  const filteredProducts = products.filter((p) => {
    if (selectedCategories.length > 0 && !selectedCategories.includes(p.category)) return false;
    const text = `${p.sku} ${p.name} ${p.category} ${p.subcategory} ${p.color_finish} ${p.description}`.toLowerCase();
    return text.includes(search.toLowerCase());
  });

  const filteredOrders = orders.filter((o) => {
    if (sellerFilter !== 'todos' && o.seller_name !== sellerFilter) return false;
    if (clientFilter && o.client_id !== clientFilter) return false;
    const text = `${o.sale_number} ${o.first_name || ''} ${o.last_name || ''} ${o.seller_name || ''}`.toLowerCase();
    return text.includes(search.toLowerCase());
  });

  const catSubs = subcategories.filter((s) => s.category === pForm.category);

  return (
    <div className="space-y-5">
      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
          <span>✓ {toast}</span>
          <button onClick={() => setToast('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Header & Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setSubTab('catalog')} className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer ${subTab === 'catalog' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
              <ShoppingBag className="w-4 h-4" />
              Catálogo y Punto de Venta
            </button>
            <button onClick={() => setSubTab('history')} className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer ${subTab === 'history' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
              <ShoppingCart className="w-4 h-4" />
              Historial de Ventas ({orders.length})
            </button>
            {isSuper && (
              <button onClick={() => setSubTab('audit')} className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer ${subTab === 'audit' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
                <History className="w-4 h-4" />
                Auditoría Ventas ({salesAudit.length})
              </button>
            )}
          </div>

          {canSell && subTab === 'catalog' && (
            <button onClick={openNewProduct} className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Plus className="w-4 h-4" />
              Nuevo Producto / Pieza
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={subTab === 'catalog' ? 'Buscar pieza, SKU, color o descripción...' : 'Buscar venta por número, vendedor o cliente...'}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
          />
        </div>

        {subTab === 'catalog' && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
              <Tag className="w-3 h-3" />
              Filtrado Multicategoría:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold capitalize border transition cursor-pointer ${
                      active ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
              {selectedCategories.length > 0 && (
                <button type="button" onClick={() => setSelectedCategories([])} className="px-2.5 py-1 rounded-full text-xs text-rose-600 hover:bg-rose-50 font-semibold cursor-pointer">
                  Limpiar
                </button>
              )}
            </div>
          </div>
        )}

        {subTab === 'history' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select value={sellerFilter} onChange={(e) => setSellerFilter(e.target.value)} className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
              <option value="todos">Vendedor / Admin: Todos</option>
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
          </div>
        )}
      </div>

      {/* CATALOG + CART */}
      {subTab === 'catalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filteredProducts.map((p) => (
              <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3">
                <div className="flex gap-3">
                  {p.image_path ? (
                    <img src={p.image_path} alt={p.name} className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0" />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-300 shrink-0">
                      <ImageIcon className="w-6 h-6" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500 uppercase">{p.sku}</span>
                      {canManage && (
                        <div className="flex gap-1">
                          <button onClick={() => openEditProduct(p)} className="p-1 text-slate-400 hover:text-blue-700 cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={() => handleDeleteProduct(p.id)} className="p-1 text-rose-400 hover:text-rose-700 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 mt-0.5 truncate">{p.name}</h3>
                    <p className="text-xs text-slate-500 capitalize">
                      {p.category}{p.subcategory ? ` / ${p.subcategory}` : ''} • {p.color_finish}
                    </p>
                    {p.linked_inv_name && (
                      <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">Vinculado a inventario: {p.linked_inv_name}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <div>
                    <p className="text-base font-bold text-blue-700">{formatCurrency(p.price, sym)}</p>
                    <p className="text-[11px] text-slate-500">Stock: {p.stock} {p.unit}</p>
                  </div>
                  {canSell && (
                    <button onClick={() => addToCart(p)} className="px-3 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer">
                      + Agregar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Cart / Checkout */}
          {canSell && (
            <form onSubmit={handleCheckout} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit sticky top-20">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <ShoppingCart className="w-4 h-4 text-blue-700" />
                <h3 className="text-sm font-bold text-slate-900">Orden de Venta ({cart.length})</h3>
              </div>

              {cart.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">Agregue productos del catálogo para facturar.</p>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto">
                  {cart.map((item) => (
                    <div key={item.product.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 truncate">{item.product.name}</p>
                          <p className="text-slate-500">{formatCurrency(item.product.price, sym)} c/u</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.product.id)}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="Eliminar ítem"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Cantidad</label>
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) => updateCartItem(item.product.id, { quantity: Number(e.target.value) })}
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Desc. ítem ({sym})</label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={item.discount_amount}
                            onChange={(e) => updateCartItem(item.product.id, { discount_amount: Number(e.target.value) })}
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2.5 text-xs pt-2 border-t border-slate-100">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700">Cliente</label>
                    <button type="button" onClick={() => setShowQuickClient(true)} className="text-[11px] font-bold text-blue-700 hover:underline flex items-center gap-0.5 cursor-pointer">
                      <UserPlus className="w-3 h-3" />
                      Nuevo
                    </button>
                  </div>
                  <select value={cartClientId} onChange={(e) => setCartClientId(Number(e.target.value))} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                    <option value={0}>Consumidor Final (Sin cliente)</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Cálculo de IVA ({taxRate}%)</label>
                  <select value={cartTaxMode} onChange={(e) => setCartTaxMode(e.target.value as 'add' | 'included' | 'none')} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                    <option value="add">Sumar IVA al precio base</option>
                    <option value="included">Precio ya incluye IVA (desglosar)</option>
                    <option value="none">Sin IVA (Exento)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Método de Pago</label>
                  <select value={cartPayMethod} onChange={(e) => setCartPayMethod(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                    <option value="efectivo">Efectivo</option>
                    <option value="tarjeta">Tarjeta</option>
                    <option value="transferencia">Transferencia</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Notas</label>
                  <input value={cartNotes} onChange={(e) => setCartNotes(e.target.value)} placeholder="Observaciones de venta..." className="w-full px-3 py-1.5 border border-slate-200 rounded-xl" />
                </div>
              </div>

              <div className="space-y-1 text-xs pt-2 border-t border-slate-100">
                <div className="flex justify-between text-slate-600"><span>Subtotal base:</span><span>{formatCurrency(cartSubtotal, sym)}</span></div>
                <div className="flex justify-between text-slate-600"><span>IVA ({cartTaxMode === 'included' ? 'desglosado' : cartTaxMode === 'add' ? 'agregado' : 'exento'}):</span><span>{formatCurrency(cartTax, sym)}</span></div>
                <div className="flex justify-between font-bold text-slate-900 text-base pt-1"><span>Total:</span><span>{formatCurrency(cartTotal, sym)}</span></div>
              </div>

              <button type="submit" disabled={cart.length === 0} className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <CheckCircle2 className="w-4 h-4" />
                Registrar Venta
              </button>
            </form>
          )}
        </div>
      )}

      {/* SALES HISTORY */}
      {subTab === 'history' && (
        <div className="space-y-3">
          {filteredOrders.map((o) => (
            <div key={o.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-blue-700">{o.sale_number}</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase">{o.payment_method}</span>
                  <span className="text-xs text-slate-400">{o.created_at.slice(0, 16)}</span>
                </div>
                <p className="text-xs text-slate-700 mt-1">
                  Cliente: <strong>{o.first_name ? `${o.first_name} ${o.last_name}` : 'Consumidor Final'}</strong> • Vendedor: <strong>{o.seller_name}</strong>
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {o.items.map((it) => `${it.quantity}x ${it.product_name}`).join(' • ')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-bold text-slate-900 mr-1">{formatCurrency(o.total, sym)}</span>
                <button onClick={() => exportSalePDF(o, settings)} className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold flex items-center gap-1 cursor-pointer">
                  <FileDown className="w-3.5 h-3.5" />
                  PDF
                </button>
                {isSuper && (
                  <>
                    <button
                      onClick={() => {
                        setEditingSale(o);
                        setEditSaleForm({ payment_method: o.payment_method, notes: o.notes || '', reason: '' });
                      }}
                      className="p-1.5 rounded-xl text-amber-700 hover:bg-amber-50 cursor-pointer"
                      title="Editar venta (Super Admin)"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        setDeletingSale(o);
                        setDeleteReason('');
                      }}
                      className="p-1.5 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Eliminar venta con motivo (Super Admin)"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SALES AUDIT LOG (SUPER ADMIN) */}
      {subTab === 'audit' && isSuper && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Historial de Auditoría de Ventas (Ediciones y Eliminaciones)</h3>
          {salesAudit.length === 0 ? (
            <p className="text-xs text-slate-500">Sin registros de auditoría en ventas.</p>
          ) : (
            <div className="space-y-2">
              {salesAudit.map((a) => (
                <div key={a.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase mr-2 ${a.action === 'ELIMINACIÓN' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>
                      {a.action}
                    </span>
                    <strong className="text-slate-900">{a.sale_number}</strong> por <strong>{a.user_name}</strong>
                    <p className="text-slate-600 mt-1">Motivo: {a.reason}</p>
                  </div>
                  <span className="text-slate-400 text-[11px]">{a.created_at.slice(0, 16)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal New / Edit Product */}
      {showProdModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{editingProdId ? 'Editar Producto' : 'Nuevo Producto / Pieza de Venta'}</h3>
                <p className="text-xs text-slate-500">Vincula con inventario para descuento automático de stock y sube imagen opcional.</p>
              </div>
              <button onClick={() => setShowProdModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveProduct} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SKU *</label>
                  <input required value={pForm.sku} onChange={(e) => setPForm({ ...pForm, sku: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre de pieza *</label>
                  <input required value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Categoría *</label>
                  <select value={pForm.category} onChange={(e) => setPForm({ ...pForm, category: e.target.value, subcategory: '' })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                    {ALL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Subcategoría</label>
                  <select value={pForm.subcategory} onChange={(e) => setPForm({ ...pForm, subcategory: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                    <option value="">General</option>
                    {catSubs.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Color / Acabado</label>
                  <select value={pForm.color_finish} onChange={(e) => setPForm({ ...pForm, color_finish: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                    {colors.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Vincular con Inventario (Opcional — descuenta stock real al vender)</label>
                <select value={pForm.inventory_item_id} onChange={(e) => setPForm({ ...pForm, inventory_item_id: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                  <option value={0}>-- Sin vinculación (usar stock propio del catálogo) --</option>
                  {inventoryItems.map((inv) => (
                    <option key={inv.id} value={inv.id}>[{inv.sku}] {inv.name} (Stock: {inv.current_stock})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Precio *</label>
                  <input type="number" step="0.01" required value={pForm.price || ''} onChange={(e) => setPForm({ ...pForm, price: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Stock</label>
                  <input type="number" required value={pForm.stock} onChange={(e) => setPForm({ ...pForm, stock: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Unidad</label>
                  <input value={pForm.unit} onChange={(e) => setPForm({ ...pForm, unit: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Imagen del Producto (Opcional)</label>
                <input type="file" accept="image/*" onChange={handleImageUpload} className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:font-semibold" />
                {pForm.image_path && <p className="text-[11px] text-emerald-700 mt-1">Ruta guardada: {pForm.image_path}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Descripción</label>
                <textarea rows={2} value={pForm.description} onChange={(e) => setPForm({ ...pForm, description: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowProdModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold cursor-pointer">Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit Sale (Super Admin) */}
      {editingSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Editar Venta {editingSale.sale_number}</h3>
              <p className="text-xs text-slate-500">Acción exclusiva de Super Admin con registro de auditoría.</p>
            </div>
            <form onSubmit={handleEditSaleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Método de Pago</label>
                <select value={editSaleForm.payment_method} onChange={(e) => setEditSaleForm({ ...editSaleForm, payment_method: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                  <option value="efectivo">Efectivo</option>
                  <option value="tarjeta">Tarjeta</option>
                  <option value="transferencia">Transferencia</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notas</label>
                <input value={editSaleForm.notes} onChange={(e) => setEditSaleForm({ ...editSaleForm, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Motivo del cambio *</label>
                <input required value={editSaleForm.reason} onChange={(e) => setEditSaleForm({ ...editSaleForm, reason: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingSale(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold cursor-pointer">Guardar Cambios</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Delete Sale (Super Admin) */}
      {deletingSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-rose-700">Eliminar Venta {deletingSale.sale_number}</h3>
              <p className="text-xs text-slate-500">Esta acción quedará registrada permanentemente en la auditoría de ventas.</p>
            </div>
            <form onSubmit={handleDeleteSaleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Motivo obligatorio de eliminación *</label>
                <textarea required rows={3} value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} placeholder="Indique el motivo por el cual se elimina esta venta..." className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setDeletingSale(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer">Eliminar Venta</button>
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
          setCartClientId(cl.id);
          showToast(`Cliente ${cl.first_name} ${cl.last_name} registrado y seleccionado.`);
        }}
      />
    </div>
  );
};
