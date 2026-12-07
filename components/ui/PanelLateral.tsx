'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useFocoAtrapado } from './foco';

type Props = {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  subtitulo?: ReactNode;
  children: ReactNode;
  pie?: ReactNode;
};

export function PanelLateral({ abierto, alCerrar, titulo, subtitulo, children, pie }: Props) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  useFocoAtrapado(abierto && montado, panel, alCerrar);

  if (!abierto || !montado) return null;

  return createPortal(
    <div
      className="a-velo fixed inset-0 z-50 flex justify-end"
      style={{ background: 'rgba(8,18,44,.45)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) alCerrar();
      }}
    >
      <aside
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-titulo`}
        tabIndex={-1}
        className="a-panel flex h-full w-full max-w-[440px] flex-col bg-white shadow-panel outline-none"
      >
        <div className="flex items-start gap-3 border-b border-linea p-6">
          <div className="min-w-0 flex-auto">
            <h2 id={`${id}-titulo`} className="m-0 font-serif text-[22px] font-semibold leading-tight">
              {titulo}
            </h2>
            {subtitulo && <div className="mt-1 text-[13px] text-tenue">{subtitulo}</div>}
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
        <div className="scroll-fino flex-auto overflow-y-auto p-6">{children}</div>
        {pie && <div className="flex flex-wrap justify-end gap-2.5 border-t border-linea p-5">{pie}</div>}
      </aside>
    </div>,
    document.body,
  );
}
