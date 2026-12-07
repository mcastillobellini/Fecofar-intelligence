'use client';

import type { CSSProperties } from 'react';
import type { PuntoEjercicio } from '@/lib/inicio';
import { formatoMillones } from '@/lib/formato';
import { etiquetaEjercicio, mesCorto, periodoAnioAnterior } from '@/lib/ejercicio';
import { paleta } from '@/lib/paleta';

const ANCHO = 720;
const ALTO = 240;
const IZQ = 56;
const DER = 700;
const ARRIBA = 30;
const ABAJO = 210;

/** Escala "linda": tope redondeado a 1, 2, 2,5 o 5 × 10^n. */
function tope(maximo: number): number {
  if (maximo <= 0) return 1;
  const potencia = Math.pow(10, Math.floor(Math.log10(maximo)));
  for (const paso of [1, 2, 2.5, 5, 10]) if (paso * potencia >= maximo) return paso * potencia;
  return 10 * potencia;
}

const largo = (puntos: [number, number][]) =>
  puntos.slice(1).reduce((acc, [x, y], i) => acc + Math.hypot(x - puntos[i][0], y - puntos[i][1]), 0);
/** Rótulo del eje: montos enteros ("$ 50 M"). */
const rotuloEje = (v: number) => (v >= 1_000_000 ? `$\u00a0${Math.round(v / 1_000_000)}\u00a0M` : formatoMillones(v));
const camino = (puntos: [number, number][]) => puntos.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

export function GraficoEjercicio({ serie, hoy }: { serie: PuntoEjercicio[]; hoy: string }) {
  const periodoHoy = hoy.slice(0, 7);
  const maximo = tope(Math.max(...serie.flatMap((p) => [p.actual ?? 0, p.anterior, p.proyeccion ?? 0])) * 1.08);
  const x = (i: number) => IZQ + ((DER - IZQ) / 11) * i;
  const y = (v: number) => ABAJO - (v / maximo) * (ABAJO - ARRIBA);

  const indiceHoy = serie.findIndex((p) => p.periodo === periodoHoy);
  const cerrados = serie.filter((p, i) => p.actual !== null && i < indiceHoy).map((p, i): [number, number] => [x(i), y(p.actual ?? 0)]);
  const anterior = serie.map((p, i): [number, number] => [x(i), y(p.anterior)]);
  const proyeccion = indiceHoy >= 0 ? serie[indiceHoy].proyeccion : null;
  const largoTrazo = Math.ceil(largo(cerrados)) + 10;

  const ejercicio = etiquetaEjercicio(hoy);
  const ejercicioAnterior = etiquetaEjercicio(`${periodoAnioAnterior(periodoHoy)}-01`);
  const hayAlgo = serie.some((p) => (p.actual ?? 0) > 0 || p.anterior > 0);

  const resumen = `Venta mensual del ejercicio ${ejercicio} contra ${ejercicioAnterior}. ${serie
    .filter((p) => p.actual !== null)
    .map((p) => `${p.mes}: ${formatoMillones(p.actual ?? 0)} contra ${formatoMillones(p.anterior)}`)
    .join('; ')}.`;

  return (
    <div className="flex flex-col gap-2.5 rounded-3xl border border-linea bg-white p-[22px]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 font-serif text-xl font-semibold">Ejercicio actual vs. anterior</h2>
        <div className="flex flex-wrap gap-3.5 text-[13px] text-marino-medio">
          <span className="flex items-center gap-1.5">
            <span className="h-[3px] w-4 rounded bg-azul" aria-hidden="true" />
            {ejercicio} · por fecha de pedido
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-[#9aa6bf]" aria-hidden="true" />
            {ejercicioAnterior}
          </span>
        </div>
      </div>
      {!hayAlgo ? (
        <p className="m-0 py-10 text-center text-[13px] text-tenue">Cuando cargues partes diarios y consumo histórico, acá vas a ver los dos ejercicios mes a mes.</p>
      ) : (
        <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} role="img" aria-label={resumen} className="h-auto w-full">
          <g stroke={paleta.linea} strokeWidth="1">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <path key={i} d={`M${IZQ} ${ARRIBA + i * 36}H${DER}`} />
            ))}
          </g>
          <g className="text-[11px]" fill={paleta.tenue}>
            {[maximo, maximo / 2, 0].map((v, i) => (
              <text key={i} x="0" y={y(v) + 4}>
                {rotuloEje(v)}
              </text>
            ))}
          </g>

          {cerrados.length > 1 && (
            <path
              d={`${camino(cerrados)}L${cerrados[cerrados.length - 1][0]} ${ABAJO}L${cerrados[0][0]} ${ABAJO}Z`}
              fill={paleta.azul}
              fillOpacity=".13"
              style={{ animation: 'velo 1s ease 1.2s both' }}
            />
          )}
          <path d={camino(anterior)} fill="none" stroke="#9aa6bf" strokeWidth="2" strokeDasharray="5 5" style={{ animation: 'velo 1.2s ease .2s both' }} />
          {cerrados.length > 1 && (
            <path
              d={camino(cerrados)}
              fill="none"
              stroke={paleta.azul}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={largoTrazo}
              style={{ animation: 'trazo 1.6s var(--e-entrada) .4s both', '--trazo-desde': String(largoTrazo) } as CSSProperties}
            />
          )}
          {proyeccion !== null && indiceHoy >= 0 && (
            <>
              <path
                d={`M${cerrados.length ? cerrados[cerrados.length - 1].join(' ') : `${x(indiceHoy)} ${y(proyeccion)}`}L${x(indiceHoy)} ${y(proyeccion)}`}
                fill="none"
                stroke={paleta.azul}
                strokeWidth="2.5"
                strokeDasharray="2 6"
                strokeLinecap="round"
                style={{ animation: 'velo .6s ease 1.8s both' }}
              />
              <circle cx={x(indiceHoy)} cy={y(proyeccion)} r="5" fill="#fff" stroke={paleta.azul} strokeWidth="2" strokeDasharray="3 3" style={{ animation: 'velo .6s ease 1.8s both' }}>
                <title>
                  Proyección de {mesCorto(periodoHoy)}: {formatoMillones(proyeccion)}
                </title>
              </circle>
              <text
                x={Math.min(x(indiceHoy) + 6, DER - 90)}
                y={Math.max(y(proyeccion) - 10, 14)}
                className="text-[11px] font-bold"
                fill={paleta.azulOscuro}
                style={{ animation: 'velo .6s ease 1.8s both' }}
              >
                proyección {mesCorto(periodoHoy)}.
              </text>
            </>
          )}
          <g fill="#fff" stroke={paleta.azul} strokeWidth="3">
            {cerrados.map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r="5" style={{ transformOrigin: `${cx}px ${cy}px`, animation: `pop .5s ease ${0.6 + i * 0.15}s both` }}>
                <title>
                  {serie[i].mes}: {formatoMillones(serie[i].actual ?? 0)} (anterior {formatoMillones(serie[i].anterior)})
                </title>
              </circle>
            ))}
          </g>
          <g className="text-xs" fill={paleta.tenue} textAnchor="middle">
            {serie.map((p, i) => (
              <text key={p.periodo} x={x(i)} y="232" fontWeight={p.periodo === periodoHoy ? 700 : 400}>
                {p.mes}
              </text>
            ))}
          </g>
        </svg>
      )}
    </div>
  );
}
