'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { etiquetaPeriodo } from '@/lib/ejercicio';
import { formatoMillones, formatoPesos } from '@/lib/formato';
import { marcasEje } from '@/components/reportes/piezas';
import type { PuntoDia } from './modelo';

type Props = {
  dias: PuntoDia[];
  periodo: string;
  elegida: string;
  hoy: string;
  alElegir: (fecha: string) => void;
  alMoverMes: (delta: number) => void;
};

/** "Resumen diario de importaciones": neto por fecha de carga, un mes por vez. Tocar un día lo elige arriba. */
export function GraficoDiario({ dias, periodo, elegida, hoy, alElegir, alMoverMes }: Props) {
  const marcas = marcasEje(Math.max(0, ...dias.map((d) => d.neto)));
  const tope = marcas[marcas.length - 1] || 1;
  const hayCargas = dias.some((d) => d.neto > 0);
  const esMesActual = periodo >= hoy.slice(0, 7);

  return (
    <div className="a-subir flex flex-col gap-3.5 rounded-3xl border border-linea bg-white p-[22px]" style={{ animationDelay: '.22s' }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="m-0 font-serif text-xl font-semibold">Resumen diario de importaciones</h2>
          <span className="text-[13px] text-tenue">Neto sin IVA por fecha de carga. Tocá un día para ver su detalle arriba.</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => alMoverMes(-1)}
            aria-label="Mes anterior"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-control bg-white text-marino transition-colors hover:border-azul-texto"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span className="min-w-[132px] text-center text-sm font-bold" aria-live="polite">
            {etiquetaPeriodo(periodo)}
          </span>
          <button
            type="button"
            onClick={() => alMoverMes(1)}
            aria-label="Mes siguiente"
            disabled={esMesActual}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-control bg-white text-marino transition-colors hover:border-azul-texto disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      {!hayCargas ? (
        <p className="m-0 rounded-2xl bg-fondo px-4 py-8 text-center text-sm text-tenue">Sin cargas en {etiquetaPeriodo(periodo).toLowerCase()}.</p>
      ) : (
        <div className="flex gap-3">
          <div className="relative h-[200px] w-16 flex-none text-right text-xs text-tenue" aria-hidden="true">
            {marcas.map((m) => (
              <span key={m} className="absolute right-0 translate-y-1/2 whitespace-nowrap" style={{ bottom: `${(m / tope) * 100}%` }}>
                {formatoMillones(m)}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div key={periodo} className="relative flex h-[200px] items-end gap-[3px] border-b border-linea" role="group" aria-label={`Días de ${etiquetaPeriodo(periodo)}`}>
              {marcas.slice(1).map((m) => (
                <span key={m} aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-neutro" style={{ bottom: `${(m / tope) * 100}%` }} />
              ))}
              {dias.map((d, i) => {
                const activa = d.fecha === elegida;
                const futuro = d.fecha > hoy;
                return (
                  <button
                    key={d.fecha}
                    type="button"
                    disabled={futuro}
                    aria-pressed={activa}
                    aria-label={`${d.dia} de ${etiquetaPeriodo(periodo).toLowerCase()}: ${d.neto > 0 ? `${formatoPesos(d.neto)}, ${d.archivos} ${d.archivos === 1 ? 'archivo' : 'archivos'}` : 'sin cargas'}`}
                    title={d.neto > 0 ? `${d.dia}/${Number(periodo.slice(5))}: ${formatoPesos(d.neto)} · ${d.archivos} ${d.archivos === 1 ? 'archivo' : 'archivos'}` : `${d.dia}/${Number(periodo.slice(5))}: sin cargas`}
                    onClick={() => alElegir(d.fecha)}
                    className="group relative flex h-full flex-1 items-end justify-center rounded-t-md disabled:cursor-default"
                  >
                    <span
                      className={`a-crecerY w-full rounded-t-[4px] transition-colors ${activa ? 'bg-marino' : d.neto > 0 ? 'bg-azul group-hover:bg-azul-oscuro' : 'bg-neutro'}`}
                      style={{ height: d.neto > 0 ? `${Math.max(1.5, (d.neto / tope) * 100)}%` : '3px', animationDelay: `${0.25 + i * 0.015}s` }}
                    />
                  </button>
                );
              })}
            </div>
            <div className="mt-1.5 flex gap-[3px]" aria-hidden="true">
              {dias.map((d) => (
                <span key={d.fecha} className={`flex-1 text-center text-[10px] ${d.fecha === elegida ? 'font-bold text-marino' : 'text-tenue'}`}>
                  {d.dia === 1 || d.dia % 5 === 0 || d.fecha === elegida ? d.dia : ''}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
