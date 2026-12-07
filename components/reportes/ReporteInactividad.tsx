'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { ClientInactivityRow } from '@/lib/types';
import { Boton } from '@/components/ui/Boton';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { Numero } from '@/components/ui/Numero';
import { etiquetaPeriodo, mesCorto } from '@/lib/ejercicio';
import { formatoEntero } from '@/lib/formato';
import { tonos } from '@/lib/paleta';
import { contarNiveles, inactivosDeNivel, nivelDe, type NivelInactividad } from './modelo';
import { meses } from './piezas';

export type InactivosMes = { period: string; activos: number; inactivos: number; totalBase: number };

type Props = {
  inactivos: ClientInactivityRow[];
  porMes: InactivosMes[];
  nivel: NivelInactividad | '';
  alElegirNivel: (n: NivelInactividad | '') => void;
  hayBase: boolean;
  alExportar: () => void;
};

const NIVELES: { id: NivelInactividad; titulo: string; detalle: string; tono: 'critico' | 'alto' | 'atencion' }[] = [
  { id: 'critico', titulo: 'Crítico', detalle: '6 meses o más sin compra', tono: 'critico' },
  { id: 'alto', titulo: 'Alto', detalle: '3 a 5 meses sin compra', tono: 'alto' },
  { id: 'atencion', titulo: 'Atención', detalle: '2 meses sin compra', tono: 'atencion' },
];

const POR_TANDA = 30;
const COLUMNAS = '220px repeat(12, minmax(28px, 1fr))';

function MapaCompras({ filas, periodos, nivel }: { filas: ClientInactivityRow[]; periodos: string[]; nivel: NivelInactividad | '' }) {
  const [cantidad, setCantidad] = useState(POR_TANDA);
  const visibles = filas.slice(0, cantidad);
  const relleno = Math.max(0, 12 - periodos.length);
  const titulo = nivel ? NIVELES.find((n) => n.id === nivel)!.titulo.toLowerCase() : '';

  return (
    <div className="a-subir flex min-w-0 flex-col gap-3.5 rounded-3xl border border-linea bg-white p-[22px]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 font-serif text-xl font-semibold">Compras mes a mes</h2>
        <span className="text-[13px] text-tenue">
          {formatoEntero(filas.length)} {filas.length === 1 ? 'cliente inactivo' : 'clientes inactivos'}
          {titulo && ` · nivel ${titulo}`}
        </span>
      </div>
      {filas.length === 0 ? (
        <EstadoVacio compacto titulo="Nadie en este nivel" texto="Elegí otro nivel o mirá todos los inactivos." />
      ) : (
        <div className="scroll-fino overflow-x-auto">
          <div role="table" aria-label="Compras mes a mes de los clientes inactivos" className="flex min-w-[680px] flex-col gap-1.5 text-xs text-tenue">
            <div role="row" className="grid items-center gap-1.5" style={{ gridTemplateColumns: COLUMNAS }}>
              <span role="columnheader">
                <span className="solo-lector">Cliente</span>
              </span>
              {Array.from({ length: relleno }, (_, i) => (
                <span key={`r${i}`} aria-hidden="true" />
              ))}
              {periodos.map((p) => (
                <span key={p} role="columnheader" className="text-center capitalize" title={etiquetaPeriodo(p)}>
                  {mesCorto(p)}
                </span>
              ))}
            </div>
            {visibles.map((r, fila) => {
              const n = nivelDe(r);
              return (
                <div key={r.id} role="row" className="fila grid items-center gap-1.5 rounded-[10px] py-0.5" style={{ gridTemplateColumns: COLUMNAS }}>
                  <div role="rowheader" className="flex min-w-0 items-center gap-2 leading-tight">
                    {n && <span aria-hidden="true" className="h-2 w-2 flex-none rounded-full" style={{ background: tonos[n].solido }} />}
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-marino" title={r.razonSocial}>
                        {r.razonSocial || r.nroCliente}
                      </div>
                      <div className="text-xs text-tenue">
                        N° {r.nroCliente} · zona {r.zona || '—'} · {r.lastActivePeriod ? meses(r.consecutiveInactiveMonths) : 'sin compras'}
                      </div>
                    </div>
                  </div>
                  {Array.from({ length: relleno }, (_, i) => (
                    <span key={`r${i}`} aria-hidden="true" />
                  ))}
                  {periodos.map((p, col) => {
                    const estado = r.monthlyStatus[p];
                    return (
                      <span
                        key={p}
                        role="cell"
                        title={`${etiquetaPeriodo(p)}: ${estado === 'activo' ? 'compró' : 'sin compra'}`}
                        className={`${fila < 15 ? 'a-pop' : ''} h-7 rounded-[7px] ${estado === 'activo' ? 'bg-azul' : 'border border-control bg-neutro'}`}
                        style={fila < 15 ? { animationDelay: `${0.15 + fila * 0.03 + col * 0.02}s`, animationTimingFunction: 'var(--e-rebote)' } : undefined}
                      >
                        <span className="solo-lector">{estado === 'activo' ? 'Compró' : 'Sin compra'}</span>
                      </span>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-4 text-[13px] text-marino-medio" aria-hidden="true">
          <span className="flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded bg-azul" />
            Compró
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded border border-control bg-neutro" />
            Sin compra
          </span>
        </div>
        {visibles.length < filas.length && (
          <Boton variante="secundario" className="h-10 text-[13px]" onClick={() => setCantidad((c) => c + POR_TANDA)}>
            Ver más ({formatoEntero(filas.length - visibles.length)})
          </Boton>
        )}
      </div>
    </div>
  );
}

function InactivosPorMes({ porMes }: { porMes: InactivosMes[] }) {
  const ultimos = porMes.slice(-12);
  const tope = Math.max(1, ...ultimos.map((m) => m.totalBase));
  return (
    <div className="a-subir flex flex-col gap-3.5 rounded-3xl border border-linea bg-white p-[22px]" style={{ animationDelay: '.3s' }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="m-0 font-serif text-xl font-semibold">Clientes inactivos por mes</h2>
          <span className="text-[13px] text-tenue">Sobre la base activa, sin las bajas manuales</span>
        </div>
        <div className="flex gap-3.5 text-[13px] text-marino-medio" aria-hidden="true">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] bg-azul" />
            Compraron
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] bg-punteado" />
            Sin compra
          </span>
        </div>
      </div>
      <div className="flex h-[200px] items-end gap-2.5 border-b border-linea" aria-hidden="true">
        {ultimos.map((m, i) => (
          <div key={m.period} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${etiquetaPeriodo(m.period)}: ${m.activos} compraron, ${m.inactivos} sin compra`}>
            <span className="text-[11px] font-bold text-marino-medio">{formatoEntero(m.inactivos)}</span>
            <div className="a-crecerY flex w-full max-w-[44px] flex-col overflow-hidden rounded-t-md" style={{ height: `calc(${(m.totalBase / tope) * 100}% - 20px)`, animationDelay: `${0.35 + i * 0.04}s` }}>
              <span className="bg-punteado" style={{ flex: `${m.inactivos} 0 0` }} />
              <span className="bg-azul" style={{ flex: `${m.activos} 0 0` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="-mt-1.5 flex gap-2.5" aria-hidden="true">
        {ultimos.map((m) => (
          <span key={m.period} className="flex-1 text-center text-xs capitalize text-tenue">
            {mesCorto(m.period)}
          </span>
        ))}
      </div>
      <table className="solo-lector">
        <caption>Clientes que compraron y que no compraron, por mes</caption>
        <thead>
          <tr>
            <th scope="col">Mes</th>
            <th scope="col">Compraron</th>
            <th scope="col">Sin compra</th>
          </tr>
        </thead>
        <tbody>
          {ultimos.map((m) => (
            <tr key={m.period}>
              <th scope="row">{etiquetaPeriodo(m.period)}</th>
              <td>{m.activos}</td>
              <td>{m.inactivos}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReporteInactividad({ inactivos, porMes, nivel, alElegirNivel, hayBase, alExportar }: Props) {
  if (!hayBase) {
    return (
      <div className="a-subir rounded-3xl border border-linea bg-white">
        <EstadoVacio
          titulo="Importá la base para ver inactividad"
          texto="La inactividad sale de cruzar la base de clientes con las ventas de cada mes."
          accion={
            <Link href="/clientes" className="text-sm font-bold text-azul-oscuro underline">
              Ir a Clientes
            </Link>
          }
        />
      </div>
    );
  }

  const cuenta = contarNiveles(inactivos);
  const filas = inactivosDeNivel(inactivos, nivel);
  const periodos = porMes.slice(-12).map((m) => m.period);

  return (
    <section className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)]">
        <MapaCompras key={nivel} filas={filas} periodos={periodos} nivel={nivel} />
        <div className="flex flex-col gap-3">
          {NIVELES.map((n, i) => {
            const t = tonos[n.tono];
            const activo = nivel === n.id;
            return (
              <button
                key={n.id}
                type="button"
                aria-pressed={activo}
                onClick={() => alElegirNivel(activo ? '' : n.id)}
                className="a-entrarIzq flex items-center justify-between rounded-[20px] border-2 p-[18px] text-left transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-calida"
                style={{ background: t.fondo, borderColor: activo ? t.texto : 'transparent', animationDelay: `${0.1 + i * 0.08}s` }}
              >
                <span>
                  <span className="block text-sm font-bold" style={{ color: t.texto }}>
                    {n.titulo}
                  </span>
                  <span className="block text-[13px] text-marino-medio">{n.detalle}</span>
                </span>
                <Numero valor={cuenta[n.id]} className="font-serif text-[32px] font-semibold" retraso={100 + i * 80} />
              </button>
            );
          })}
          <p className="m-0 text-[13px] leading-snug text-tenue">
            {nivel ? 'Tocá otra vez la tarjeta para ver todos los niveles.' : 'Tocá un nivel para filtrar el mapa.'} Las bajas manuales no cuentan como inactivas.
          </p>
          <Boton variante="secundario" onClick={alExportar} disabled={filas.length === 0}>
            Exportar inactivos (CSV)
          </Boton>
        </div>
      </div>
      {porMes.length > 0 && <InactivosPorMes porMes={porMes} />}
    </section>
  );
}
