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
} from 'lucide-react';
import { apiFetch } from '../api';
import { exportSalePDF, formatCurrency } from '../utils/exports';
import type {
  AuthUser,
  Client,
  ColorOption,
  CompanySettings,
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
  const [subTab, setSubTab] = useState<'catalog' | 'history'>('catalog');
  const [products, setProducts] = useState<SalesProduct[]>([]);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [staff, setStaff] = useState<UserRecord[]>([]);
  const [colors, setColors] = useState<ColorOption[]>([]);
  const [subcategories, setSubcategories] = useState<SubcategoryOption[]>([]);

  // Multi-category & search filters
  const [search, setSearch] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [sellerFilter, setSellerFilter] = useState('todos');
  const [clientFilter, setClientFilter] = useState(0);
  const [toast, setToast] = useState('');

  // Cart state
  const [cart, setCart] = useState<Array<{ product: SalesProduct; quantity: number }>>([]);
  const [cartClientId, setCartClientId] = useState(0);
  const [cartDiscountType, setCartDiscountType] = useState<'amount' | 'percent'>('amount');
  const [cartDiscountVal, setCartDiscountVal] = useState(0);
  const [cartApplyTax, setCartApplyTax] = useState(true);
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
    description: '',
    active: 1,
  });

  const sym = settings.currency_symbol || 'Q';
  const canManage = user.role === 'super_admin' || user.role === 'admin';
  const canSell = user.role !== 'lector';

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadAll = async () => {
    const [pData, oData, cData, uData, catData] = await Promise.all([
      apiFetch<SalesProduct[]>('/api/sales/products'),
      apiFetch<SalesOrder[]>('/api/sales/orders'),
      apiFetch<Client[]>('/api/clients'),
      apiFetch<UserRecord[]>('/api/users'),
      apiFetch<{ colors: ColorOption[]; subcategories: SubcategoryOption[] }>('/api/catalogs'),
    ]);
    setProducts(pData);
    setOrders(oData);
    setClients(cData);
    setStaff(uData);
    setColors(catData.colors);
    setSubcategories(catData.subcategories);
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
      return [...prev, { product: prod, quantity: 1 }];
    });
  };

  const updateCartQty = (id: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== id));
    } else {
      setCart((prev) => prev.map((i) => (i.product.id === id ? { ...i, quantity: qty } : i)));
    }
  };

  const cartSubtotal = cart.reduce((s, i) => s + i.product.price * i.quantity, 0);
  const cartDiscountAmt =
    cartDiscountType === 'percent' ? (cartSubtotal * Math.min(100, cartDiscountVal)) / 100 : Math.min(cartSubtotal, cartDiscountVal);
  const cartTaxable = Math.max(0, cartSubtotal - cartDiscountAmt);
  const cartTax = cartApplyTax ? (cartTaxable * settings.tax_rate) / 100 : 0;
  const cartTotal = cartTaxable + cartTax;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    const res = await apiFetch<{ sale_number: string }>('/api/sales/orders', {
      method: 'POST',
      body: JSON.stringify({
        client_id: cartClientId || null,
        discount_type: cartDiscountType,
        discount_value: cartDiscountVal,
        apply_tax: cartApplyTax,
        payment_method: cartPayMethod,
        notes: cartNotes,
        items: cart.map((i) => ({ product_id: i.product.id, quantity: i.quantity })),
      }),
    });
    setCart([]);
    setCartDiscountVal(0);
    setCartNotes('');
    showToast(`¡Venta ${res.sale_number} registrada con éxito!`);
    await loadAll();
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
      description: p.description,
      active: p.active,
    });
    setShowProdModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingProdId) {
      await apiFetch(`/api/sales/products/${editingProdId}`, { method: 'PUT', body: JSON.stringify(pForm) });
      showToast('Producto actualizado.');
    } else {
      await apiFetch('/api/sales/products', { method: 'POST', body: JSON.stringify(pForm) });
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
          <div className="flex gap-1.5">
            <button
              onClick={() => setSubTab('catalog')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                subTab === 'catalog' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              Catálogo y Punto de Venta
            </button>
            <button
              onClick={() => setSubTab('history')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                subTab === 'history' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <ShoppingCart className="w-4 h-4" />
              Historial de Ventas ({orders.length})
            </button>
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
            placeholder={
              subTab === 'catalog'
                ? 'Buscar pieza, SKU, color o descripción...'
                : 'Buscar venta por número, vendedor o cliente...'
            }
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
          />
        </div>

        {/* Multi-Category Filter Chips */}
        {subTab === 'catalog' && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
              <Tag className="w-3 h-3" />
              Filtrado Multicategoría (seleccione una o varias simultáneamente):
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
                      active
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
              {selectedCategories.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedCategories([])}
                  className="px-2.5 py-1 rounded-full text-xs text-rose-600 hover:bg-rose-50 font-semibold cursor-pointer"
                >
                  Limpiar filtros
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
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 uppercase">{p.sku}</span>
                    {canManage && (
                      <div className="flex gap-1">
                        <button onClick={() => openEditProduct(p)} className="p-1 text-slate-400 hover:text-blue-700 cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
                        <button onClick={() => handleDeleteProduct(p.id)} className="p-1 text-rose-400 hover:text-rose-700 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1">{p.name}</h3>
                  <p className="text-xs text-slate-500 capitalize">
                    {p.category}{p.subcategory ? ` / ${p.subcategory}` : ''} • {p.color_finish}
                  </p>
                  {p.description && <p className="text-xs text-slate-600 mt-1">{p.description}</p>}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <div>
                    <p className="text-base font-bold text-blue-700">{formatCurrency(p.price, sym)}</p>
                    <p className="text-[11px] text-slate-500">Stock: {p.stock} {p.unit}</p>
                  </div>
                  {canSell && (
                    <button
                      onClick={() => addToCart(p)}
                      className="px-3 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      + Agregar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Cart / Order Checkout */}
          {canSell && (
            <form onSubmit={handleCheckout} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit sticky top-20">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <ShoppingCart className="w-4 h-4 text-blue-700" />
                <h3 className="text-sm font-bold text-slate-900">Orden de Venta ({cart.length})</h3>
              </div>

              {cart.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">Agregue productos del catálogo para facturar.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {cart.map((item) => (
                    <div key={item.product.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 truncate">{item.product.name}</p>
                        <p className="text-slate-500">{formatCurrency(item.product.price, sym)} c/u</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          value={item.quantity}
                          onChange={(e) => updateCartQty(item.product.id, Number(e.target.value))}
                          className="w-14 px-1.5 py-1 border border-slate-200 rounded-lg text-center bg-white"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
                <select value={cartClientId} onChange={(e) => setCartClientId(Number(e.target.value))} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                  <option value={0}>Consumidor Final (Sin cliente)</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select value={cartDiscountType} onChange={(e) => setCartDiscountType(e.target.value as 'amount' | 'percent')} className="px-2 py-1.5 border border-slate-200 rounded-xl bg-white">
                    <option value="amount">Desc. {sym}</option>
                    <option value="percent">Desc. %</option>
                  </select>
                  <input type="number" min={0} step="0.01" value={cartDiscountVal} onChange={(e) => setCartDiscountVal(Number(e.target.value))} placeholder="Descuento" className="px-2 py-1.5 border border-slate-200 rounded-xl" />
                </div>
                <select value={cartPayMethod} onChange={(e) => setCartPayMethod(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                  <option value="efectivo">Efectivo</option>
                  <option value="tarjeta">Tarjeta</option>
                  <option value="transferencia">Transferencia</option>
                </select>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={cartApplyTax} onChange={(e) => setCartApplyTax(e.target.checked)} />
                  Aplicar IVA ({settings.tax_rate}%)
                </label>
                <input value={cartNotes} onChange={(e) => setCartNotes(e.target.value)} placeholder="Notas de venta..." className="w-full px-3 py-1.5 border border-slate-200 rounded-xl" />
              </div>

              <div className="space-y-1 text-xs pt-2 border-t border-slate-100">
                <div className="flex justify-between text-slate-600"><span>Subtotal:</span><span>{formatCurrency(cartSubtotal, sym)}</span></div>
                <div className="flex justify-between text-slate-600"><span>IVA:</span><span>{formatCurrency(cartTax, sym)}</span></div>
                <div className="flex justify-between font-bold text-slate-900 text-base pt-1"><span>Total:</span><span>{formatCurrency(cartTotal, sym)}</span></div>
              </div>

              <button
                type="submit"
                disabled={cart.length === 0}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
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
                <div className="flex items-center gap-2">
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
              <div className="flex items-center gap-3">
                <span className="text-lg font-bold text-slate-900">{formatCurrency(o.total, sym)}</span>
                <button
                  onClick={() => exportSalePDF(o, settings)}
                  className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  PDF
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal New / Edit Product */}
      {showProdModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">{editingProdId ? 'Editar Producto' : 'Nuevo Producto / Pieza de Venta'}</h3>
              <button onClick={() => setShowProdModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveProduct} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input required placeholder="SKU *" value={pForm.sku} onChange={(e) => setPForm({ ...pForm, sku: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input required placeholder="Nombre de pieza *" value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <select value={pForm.category} onChange={(e) => setPForm({ ...pForm, category: e.target.value, subcategory: '' })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                  {ALL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select value={pForm.subcategory} onChange={(e) => setPForm({ ...pForm, subcategory: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                  <option value="">Subcategoría...</option>
                  {catSubs.map((s) => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                </select>
                <select value={pForm.color_finish} onChange={(e) => setPForm({ ...pForm, color_finish: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                  {colors.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <input type="number" step="0.01" required placeholder="Precio *" value={pForm.price || ''} onChange={(e) => setPForm({ ...pForm, price: Number(e.target.value) })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input type="number" required placeholder="Stock" value={pForm.stock} onChange={(e) => setPForm({ ...pForm, stock: Number(e.target.value) })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input placeholder="Unidad" value={pForm.unit} onChange={(e) => setPForm({ ...pForm, unit: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <textarea rows={2} placeholder="Descripción" value={pForm.description} onChange={(e) => setPForm({ ...pForm, description: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowProdModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold cursor-pointer">Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
