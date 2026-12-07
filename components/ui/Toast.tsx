'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type Aviso = { id: number; texto: string; tono: 'exito' | 'error' };
type Contexto = { mostrar: (texto: string, tono?: Aviso['tono']) => void };

const ContextoToast = createContext<Contexto>({ mostrar: () => {} });

export function useToast() {
  return useContext(ContextoToast);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const timer = useRef<number>(0);

  const mostrar = useCallback((texto: string, tono: Aviso['tono'] = 'exito') => {
    window.clearTimeout(timer.current);
    setAviso({ id: Date.now(), texto, tono });
    timer.current = window.setTimeout(() => setAviso(null), tono === 'error' ? 5200 : 3600);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <ContextoToast.Provider value={{ mostrar }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-7 right-7 z-[60]">
        {aviso && (
          <div
            key={aviso.id}
            role="status"
            className="pointer-events-auto flex max-w-[420px] items-center gap-3 rounded-2xl bg-marino px-[18px] py-3.5 text-sm font-semibold text-white shadow-toast"
            style={{ animation: 'subir .45s var(--e-rebote) both' }}
          >
            <span
              aria-hidden="true"
              className="a-pop flex h-[26px] w-[26px] flex-none items-center justify-center rounded-full"
              style={{ background: aviso.tono === 'exito' ? '#15805a' : '#d2453a', animationDelay: '.1s' }}
            >
              {aviso.tono === 'exito' ? '✓' : '!'}
            </span>
            {aviso.texto}
          </div>
        )}
      </div>
    </ContextoToast.Provider>
  );
}
