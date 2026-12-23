import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

export const GlobalPreloader: React.FC = () => {
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<boolean>;
      setLoading(Boolean(custom.detail));
    };
    window.addEventListener('sic:loading', handler);
    return () => window.removeEventListener('sic:loading', handler);
  }, []);

  if (!loading) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-white/40 backdrop-blur-[1px] flex items-center justify-center cursor-wait"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="bg-white border border-slate-200 shadow-lg rounded-2xl px-5 py-3.5 flex items-center gap-3">
        <Loader2 className="w-5 h-5 text-blue-700 animate-spin" />
        <span className="text-xs font-semibold text-slate-700">Procesando solicitud...</span>
      </div>
    </div>
  );
};
