'use client';

import Link from 'next/link';
import type { CumplimientoZona, EstadoZona } from '@/lib/inicio';
import { Chip } from '@/components/ui/Chip';
import { Numero } from '@/components/ui/Numero';
import { formatoMillones, formatoPorcentaje } from '@/lib/formato';
import type { Tono } from '@/lib/paleta';

const estados: Record<EstadoZona, { texto: string; tono: Tono }> = {
  adelantada: { texto: '↗ Adelantada', tono: 'exito' },
  en_ritmo: { texto: '→ En ritmo', tono: 'info' },
  atrasada: { texto: '↘ Atrasada', tono: 'critico' },
  sin_objetivo: { texto: 'Sin objetivo', tono: 'atencion' },
};

export function CumplimientoZonas({ zonas, ritmo }: { zonas: CumplimientoZona[]; ritmo: number }) {
  return (
    <section className="flex flex-col gap-3.5" aria-labelledby="titulo-zonas">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="titulo-zonas" className="m-0 font-serif text-[22px] font-semibold">
          Cumplimiento por zona
        </h2>
        <span className="text-[13px] text-tenue">La marca vertical es el ritmo esperado hoy ({formatoPorcentaje(ritmo, 0)})</span>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {zonas.map((z, i) => {
          const retraso = 0.15 + i * 0.07;
          const estado = estados[z.estado];
          return (
            <article
              key={z.zona}
              className="a-subir flex flex-col gap-3 rounded-[20px] border border-linea bg-white p-[18px]"
              style={{ animationDelay: `${retraso}s` }}
            >
              <div className="flex items-center justify-between">
                <Chip tono="marino" className="text-[13px]">
                  Zona {z.zona}
                </Chip>
                <Chip tono={estado.tono}>{estado.texto}</Chip>
              </div>
              {z.porcentaje !== null && z.objetivo !== null ? (
                <>
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-serif text-[30px] font-semibold">
                      <Numero valor={z.porcentaje} formato={(n) => formatoPorcentaje(n, 0)} retraso={retraso * 1000} />
                    </span>
                    <span className="text-[13px] text-tenue">
                      {formatoMillones(z.vendido)} de {formatoMillones(z.objetivo)}
                    </span>
                  </div>
                  <div className="relative h-2.5 rounded-full bg-neutro">
                    <div
                      className="a-crecerX h-full rounded-full bg-azul"
                      style={{ width: `${Math.min(100, z.porcentaje)}%`, animationDelay: `${retraso}s` }}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute -top-1 h-[18px] w-0.5 rounded-sm bg-marino"
                      style={{ left: `${Math.min(100, ritmo)}%` }}
                    />
                  </div>
                  <span className="text-[13px] text-marino-medio">
                    Proyección al cierre: <strong>{z.proyeccion === null ? '—' : formatoPorcentaje(z.proyeccion, 0)}</strong>
                  </span>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-serif text-[30px] font-semibold">{formatoMillones(z.vendido)}</span>
                    <span className="text-[13px] text-tenue">vendidos este mes</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-neutro" />
                  <Link href="/objetivos" className="text-[13px] font-bold text-azul-oscuro underline-offset-2 hover:underline">
                    Cargá el objetivo de la zona →
                  </Link>
                </>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
