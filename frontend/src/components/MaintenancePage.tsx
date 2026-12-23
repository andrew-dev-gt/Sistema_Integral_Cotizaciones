import React from 'react';
import { Clock, ShieldCheck } from 'lucide-react';
import { Footer } from './Footer';

export const MaintenancePage: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg bg-white rounded-3xl shadow-sm border border-slate-200 p-8 sm:p-10 text-center space-y-5">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center">
            <Clock className="w-8 h-8 text-blue-700" />
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Próximamente / Mantenimiento
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Sistema Integral de Cotizaciones
          </h1>

          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Estamos preparando una mejor experiencia para ti. Nuestra plataforma estará disponible el{' '}
            <strong className="text-slate-900">17 de febrero de 2027</strong>.
          </p>

          <div className="pt-2">
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full w-3/4 bg-blue-700 rounded-full" />
            </div>
            <p className="text-[11px] text-slate-400 mt-2">
              Actualizando servicios y plataforma operativa...
            </p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};
