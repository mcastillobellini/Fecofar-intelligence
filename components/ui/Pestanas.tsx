'use client';

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

export type Pestana = { id: string; etiqueta: string; contador?: string | number };

type Props = {
  pestanas: Pestana[];
  activa: string;
  alCambiar: (id: string) => void;
  etiqueta: string;
  /** Prefijo para los id de los paneles (aria-controls). */
  idPanel?: string;
  chica?: boolean;
  className?: string;
};

/** Pestañas segmentadas con un indicador blanco que se desliza (IndicadorDeslizante de Cody). */
export function Pestanas({ pestanas, activa, alCambiar, etiqueta, idPanel, chica = false, className = '' }: Props) {
  const contenedor = useRef<HTMLDivElement>(null);
  const botones = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicador, setIndicador] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const medir = () => {
      const boton = botones.current[activa];
      if (!boton) return;
      setIndicador({ x: boton.offsetLeft, y: boton.offsetTop, w: boton.offsetWidth, h: boton.offsetHeight });
    };
    medir();
    const observador = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null;
    if (observador && contenedor.current) observador.observe(contenedor.current);
    return () => observador?.disconnect();
  }, [activa, pestanas]);

  const alTeclear = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const i = pestanas.findIndex((p) => p.id === activa);
    const siguiente =
      e.key === 'Home' ? 0 : e.key === 'End' ? pestanas.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + pestanas.length) % pestanas.length;
    const id = pestanas[siguiente].id;
    alCambiar(id);
    botones.current[id]?.focus();
  };

  return (
    <div
      ref={contenedor}
      role="tablist"
      aria-label={etiqueta}
      onKeyDown={alTeclear}
      className={`relative flex w-fit max-w-full flex-wrap gap-1.5 rounded-2xl bg-lavanda p-1.5 ${className}`}
    >
      {indicador && (
        <span
          aria-hidden="true"
          className="absolute rounded-xl bg-white"
          style={{
            left: indicador.x,
            top: indicador.y,
            width: indicador.w,
            height: indicador.h,
            boxShadow: '0 6px 16px -8px rgba(15,33,78,.35)',
            transition: 'left .45s var(--e-rebote), top .45s var(--e-rebote), width .45s var(--e-rebote)',
          }}
        />
      )}
      {pestanas.map((p) => {
        const sel = p.id === activa;
        return (
          <button
            key={p.id}
            ref={(el) => {
              botones.current[p.id] = el;
            }}
            type="button"
            role="tab"
            id={idPanel ? `${idPanel}-tab-${p.id}` : undefined}
            aria-selected={sel}
            aria-controls={idPanel ? `${idPanel}-panel` : undefined}
            tabIndex={sel ? 0 : -1}
            onClick={() => alCambiar(p.id)}
            className={`relative z-[1] flex items-center gap-2 rounded-xl border-0 bg-transparent font-bold transition-colors duration-300 ${
              chica ? 'h-10 px-3.5 text-[13px]' : 'h-[42px] px-4 text-sm'
            } ${sel ? 'text-marino' : 'text-tenue hover:text-marino'}`}
          >
            {p.etiqueta}
            {p.contador !== undefined && <span className="text-xs opacity-70">{p.contador}</span>}
          </button>
        );
      })}
    </div>
  );
}
