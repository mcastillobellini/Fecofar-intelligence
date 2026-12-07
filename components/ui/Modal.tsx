'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useFocoAtrapado } from './foco';

type Props = {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  descripcion?: ReactNode;
  icono?: ReactNode;
  children: ReactNode;
  pie?: ReactNode;
  ancho?: number;
  /** Cambiar este número sacude el diálogo (error). */
  sacudir?: number;
};

export function Modal({ abierto, alCerrar, titulo, descripcion, icono, children, pie, ancho = 560, sacudir = 0 }: Props) {
  const id = useId();
  const dialogo = useRef<HTMLDivElement>(null);
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  useFocoAtrapado(abierto && montado, dialogo, alCerrar);

  useEffect(() => {
    const nodo = dialogo.current;
    if (!sacudir || !nodo) return;
    nodo.classList.remove('a-temblor', 'a-modal');
    void nodo.offsetWidth;
    nodo.classList.add('a-temblor');
  }, [sacudir]);

  if (!abierto || !montado) return null;

  return createPortal(
    <div
      className="a-velo fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-6"
      style={{ background: 'rgba(8,18,44,.55)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) alCerrar();
      }}
    >
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-titulo`}
        aria-describedby={descripcion ? `${id}-desc` : undefined}
        tabIndex={-1}
        className="a-modal flex w-full flex-col gap-[18px] rounded-[28px] bg-white p-7 shadow-modal outline-none"
        style={{ maxWidth: ancho }}
      >
        <div className="flex items-start gap-3.5">
          {icono && (
            <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-azul-suave text-azul-texto">{icono}</span>
          )}
          <div className="min-w-0 flex-auto">
            <h2 id={`${id}-titulo`} className="m-0 font-serif text-[22px] font-semibold leading-tight">
              {titulo}
            </h2>
            {descripcion && (
              <p id={`${id}-desc`} className="mt-1 text-[13px] text-tenue">
                {descripcion}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={alCerrar}
            aria-label="Cerrar"
            className="flex h-10 w-10 flex-none items-center justify-center rounded-xl text-tenue transition-colors hover:bg-neutro"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {children}
        {pie && <div className="flex flex-wrap justify-end gap-2.5">{pie}</div>}
      </div>
    </div>,
    document.body,
  );
}
