import React, { useEffect, useState } from 'react';
import { Building2, Lock, User, ArrowRight, ShieldCheck } from 'lucide-react';
import { apiFetch, setToken } from '../api';
import type { AuthUser } from '../types';

interface LoginPageProps {
  onLogin: (user: AuthUser) => void;
  inactivityMessage?: string;
}

const REMEMBER_USER_KEY = 'sic_remembered_username';

export const LoginPage: React.FC<LoginPageProps> = ({ onLogin, inactivityMessage }) => {
  const [username, setUsername] = useState(() => localStorage.getItem(REMEMBER_USER_KEY) || '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => Boolean(localStorage.getItem(REMEMBER_USER_KEY)));
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [branding, setBranding] = useState({
    company_name: 'Sistema Integral de Cotizaciones',
    company_subtitle: 'Ventanas, Puertas, Barandas y Portones',
    logo_data_url: '',
  });

  useEffect(() => {
    fetch('/api/public/branding')
      .then((r) => r.json())
      .then((data) => {
        if (data?.company_name) setBranding(data);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password, rememberMe }),
      });
      if (rememberMe) {
        localStorage.setItem(REMEMBER_USER_KEY, username.trim());
      } else {
        localStorage.removeItem(REMEMBER_USER_KEY);
      }
      setToken(res.token);
      onLogin(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        {/* Corporate Header */}
        <div className="bg-white px-6 pt-8 pb-6 border-b border-slate-100 text-center">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center mb-4 overflow-hidden">
            {branding.logo_data_url ? (
              <img src={branding.logo_data_url} alt="Logo" className="w-full h-full object-contain p-1" />
            ) : (
              <Building2 className="w-8 h-8 text-blue-700" />
            )}
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">{branding.company_name}</h1>
          <p className="text-xs text-slate-500 mt-1">{branding.company_subtitle}</p>
          <div className="inline-flex items-center gap-1.5 mt-3 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-[11px] font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            Portal Corporativo Privado
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {inactivityMessage && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
              {inactivityMessage}
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Usuario
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                name="username"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ingrese su usuario"
                className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            Recordar usuario y mantener sesión activa
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold rounded-xl text-sm flex items-center justify-center gap-2 transition shadow-sm cursor-pointer"
          >
            {loading ? 'Ingresando...' : 'Iniciar Sesión'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Quick access demo credentials */}
        <div className="px-6 pb-6 pt-2 border-t border-slate-100 bg-slate-50/60">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
            Accesos rápidos por rol (Demo)
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => quickFill('superadmin', 'Super123!')}
              className="text-left px-2.5 py-1.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg text-xs transition cursor-pointer"
            >
              <span className="font-semibold text-slate-800 block">Super Admin</span>
              <span className="text-[10px] text-slate-500">superadmin</span>
            </button>
            <button
              type="button"
              onClick={() => quickFill('admin', 'Admin123!')}
              className="text-left px-2.5 py-1.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg text-xs transition cursor-pointer"
            >
              <span className="font-semibold text-slate-800 block">Administrador</span>
              <span className="text-[10px] text-slate-500">admin</span>
            </button>
            <button
              type="button"
              onClick={() => quickFill('vendedor', 'Vendedor123!')}
              className="text-left px-2.5 py-1.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg text-xs transition cursor-pointer"
            >
              <span className="font-semibold text-slate-800 block">Vendedor / Técnico</span>
              <span className="text-[10px] text-slate-500">vendedor</span>
            </button>
            <button
              type="button"
              onClick={() => quickFill('lector', 'Lector123!')}
              className="text-left px-2.5 py-1.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg text-xs transition cursor-pointer"
            >
              <span className="font-semibold text-slate-800 block">Lector (Taller)</span>
              <span className="text-[10px] text-slate-500">lector</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
