import React from 'react';
import { Home, SearchX } from 'lucide-react';
import { Footer } from './Footer';

interface NotFoundPageProps {
  onGoHome: () => void;
}

export const NotFoundPage: React.FC<NotFoundPageProps> = ({ onGoHome }) => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-sm border border-slate-200 p-8 text-center space-y-5">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center">
            <SearchX className="w-8 h-8 text-slate-500" />
          </div>

          <div>
            <p className="text-xs font-bold text-blue-700 uppercase tracking-widest">Error 404</p>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">Página no encontrada</h1>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            La dirección que intentaste visitar no existe o fue movida. Verifica la URL o regresa al inicio.
          </p>

          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition shadow-sm cursor-pointer"
          >
            <Home className="w-4 h-4" />
            Volver al inicio
          </button>
        </div>
      </main>
      <Footer />
    </div>
  );
};
