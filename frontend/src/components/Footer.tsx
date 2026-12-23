import React, { useState } from 'react';
import { X, FileText } from 'lucide-react';

export const Footer: React.FC = () => {
  const [showTerms, setShowTerms] = useState(false);

  return (
    <>
      <footer className="w-full border-t border-slate-200 bg-white py-4 px-4 sm:px-6 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowTerms(true)}
          className="text-slate-600 hover:text-blue-700 underline underline-offset-2 font-medium cursor-pointer"
        >
          Términos y condiciones
        </button>
        <p className="text-center sm:text-right">
          © 2027 Hecho por{' '}
          <a
            href="https://landixweb.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-blue-700 hover:underline"
          >
            Landixweb
          </a>
        </p>
      </footer>

      {showTerms && (
        <div className="fixed inset-0 z-[90] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col shadow-xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-700" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">Términos y Condiciones</h3>
                  <p className="text-[11px] text-slate-500">Condiciones de uso del Sistema Integral de Cotizaciones</p>
                </div>
              </div>
              <button onClick={() => setShowTerms(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3 text-xs text-slate-600 leading-relaxed">
              <p>
                <strong>1. Uso Autorizado:</strong> Esta plataforma es un portal corporativo privado destinado exclusivamente al personal autorizado para la gestión de cotizaciones, ventas, clientes, inventario, agenda operativa, planillas y finanzas.
              </p>
              <p>
                <strong>2. Confidencialidad y Seguridad:</strong> Cada usuario es responsable de resguardar sus credenciales de acceso. Toda operación relevante queda registrada en la bitácora de auditoría del sistema.
              </p>
              <p>
                <strong>3. Privacidad de Datos:</strong> La información de clientes, presupuestos y registros financieros se utiliza únicamente para la operación interna de la empresa y no debe compartirse con terceros no autorizados.
              </p>
              <p>
                <strong>4. Sesiones por Inactividad:</strong> Por motivos de seguridad, las sesiones se cierran automáticamente tras 60 minutos continuos de inactividad.
              </p>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 flex justify-end">
              <button onClick={() => setShowTerms(false)} className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold cursor-pointer">
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
