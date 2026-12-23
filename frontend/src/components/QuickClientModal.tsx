import React, { useState } from 'react';
import { X, UserPlus } from 'lucide-react';
import { apiFetch } from '../api';
import { sanitizeDigits, sanitizeTextOnly } from '../utils/validators';
import type { Client } from '../types';

interface QuickClientModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (client: Client) => void;
}

export const QuickClientModal: React.FC<QuickClientModalProps> = ({ open, onClose, onCreated }) => {
  const [form, setForm] = useState({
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
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const created = await apiFetch<Client>('/api/clients', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setForm({ first_name: '', last_name: '', address: '', phone: '', whatsapp: '', email: '', nit: '', location_ref: '', notes: '' });
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al registrar cliente');
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl border border-slate-200">
        <div className="flex justify-between items-start border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-blue-700" />
            <div>
              <h3 className="text-base font-bold text-slate-900">Registro Rápido de Cliente</h3>
              <p className="text-xs text-slate-500">Agrega un nuevo cliente sin perder el progreso del formulario actual.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre *</label>
              <input
                required
                value={form.first_name}
                onChange={(e) => setForm({ ...form, first_name: sanitizeTextOnly(e.target.value) })}
                placeholder="Solo letras"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Apellido *</label>
              <input
                required
                value={form.last_name}
                onChange={(e) => setForm({ ...form, last_name: sanitizeTextOnly(e.target.value) })}
                placeholder="Solo letras"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Dirección Exacta *</label>
            <input
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Teléfono *</label>
              <input
                required
                inputMode="numeric"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: sanitizeDigits(e.target.value) })}
                placeholder="Solo números"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp (con código país) *</label>
              <input
                required
                inputMode="numeric"
                value={form.whatsapp}
                onChange={(e) => setForm({ ...form, whatsapp: sanitizeDigits(e.target.value) })}
                placeholder="Ej. 50255443322"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Correo Electrónico *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="correo@ejemplo.com"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NIT / ID Fiscal (Opcional)</label>
              <input
                value={form.nit}
                onChange={(e) => setForm({ ...form, nit: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer">
              Cancelar
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer">
              Guardar y Seleccionar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
