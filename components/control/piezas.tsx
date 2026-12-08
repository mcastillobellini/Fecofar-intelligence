'use client';

import type { ReactNode } from 'react';
import { Boton } from '@/components/ui/Boton';
import { Chip } from '@/components/ui/Chip';
import { Numero } from '@/components/ui/Numero';
import { descargarCsv } from '@/lib/exportar';
import { etiquetaPeriodo } from '@/lib/ejercicio';
import { formatoPorcentaje } from '@/lib/formato';
import { tonos, type Tono } from '@/lib/paleta';
import { marcasEje } from '@/components/reportes/piezas';

/** Bloque blanco con título, bajada opcional y acciones a la derecha. */
export function Tarjeta({
  titulo,
  bajada,
  acciones,
  children,
  retraso = 0.1,
  sinRelleno = false,
}: {
  titulo: ReactNode;
  bajada?: ReactNode;
  acciones?: ReactNode;
  children: ReactNode;
  retraso?: number;
  sinRelleno?: boolean;
}) {
  return (
    <section className="a-subir overflow-hidden rounded-3xl border border-linea bg-white shadow-calida" style={{ animationDelay: `${retraso}s` }}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-[22px] pt-5">
        <div className="min-w-0">
          <h2 className="m-0 font-serif text-xl font-semibold">{titulo}</h2>
          {bajada && <p className="m-0 mt-1 max-w-[760px] text-[13px] leading-snug text-tenue">{bajada}</p>}
        </div>
        {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
      </div>
      <div className={sinRelleno ? 'mt-4' : 'p-[22px] pt-4'}>{children}</div>
    </section>
  );
}

/** Indicador grande con nota debajo. */
export function Kpi({ titulo, valor, formato, nota, extra, retraso = 0 }: { titulo: string; valor: number | null; formato: (v: number) => string; nota?: ReactNode; extra?: ReactNode; retraso?: number }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 p-5">
      <span className="text-xs font-bold uppercase tracking-[.08em] text-tenue">{titulo}</span>
      {valor === null ? (
        <span className="font-serif text-[28px] font-semibold leading-tight text-tenue">—</span>
      ) : (
        <Numero valor={valor} formato={formato} className="font-serif text-[28px] font-semibold leading-tight" retraso={150 + retraso * 1000} />
      )}
      {extra}
      {nota && <span className="text-[13px] leading-snug text-tenue">{nota}</span>}
    </div>
  );
}

/** Fila de indicadores separados por líneas, como el encabezado de Objetivos. */
export function FilaKpis({ children, columnas = 4, retraso = 0.08 }: { children: ReactNode; columnas?: 2 | 3 | 4 | 5; retraso?: number }) {
  const grilla = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4', 5: 'sm:grid-cols-3 lg:grid-cols-5' }[columnas];
  return (
    <section
      className={`a-subir grid grid-cols-1 divide-y divide-linea overflow-hidden rounded-3xl border border-linea bg-white shadow-calida sm:divide-y-0 ${grilla} sm:[&>*+*]:border-l sm:[&>*+*]:border-linea`}
      style={{ animationDelay: `${retraso}s` }}
    >
      {children}
    </section>
  );
}

export function BotonCsv({ nombre, filas }: { nombre: string; filas: () => Record<string, string | number>[] }) {
  return (
    <Boton variante="secundario" className="h-9 text-[13px]" onClick={() => descargarCsv(nombre, filas())}>
      Exportar CSV
    </Boton>
  );
}

/** Aviso en azul suave (o ámbar) dentro de una pestaña. */
export function Aviso({ children, tono = 'info' }: { children: ReactNode; tono?: 'info' | 'alto' }) {
  const t = tonos[tono];
  return (
    <p className="a-subir m-0 rounded-2xl px-4 py-3 text-sm leading-snug" style={{ background: t.fondo, color: t.texto, animationDelay: '.06s' }}>
      {children}
    </p>
  );
}

/** Porcentaje con una barrita horizontal (cobertura, participación). */
export function BarraPorcentaje({ valor, tono = 'info', ancho = 96 }: { valor: number | null; tono?: Tono; ancho?: number }) {
  if (valor === null) return <span className="text-tenue">—</span>;
  return (
    <span className="flex items-center justify-end gap-2">
      <span className="tabular-nums">{formatoPorcentaje(valor, 0)}</span>
      <span className="h-1.5 flex-none overflow-hidden rounded-full bg-neutro" style={{ width: ancho }} aria-hidden="true">
        <span className="block h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, valor))}%`, background: tonos[tono].solido }} />
      </span>
    </span>
  );
}

/** Número con signo y color: verde si suma, rojo si resta. */
export function Saldo({ valor, formato }: { valor: number | null; formato: (v: number) => string }) {
  if (valor === null) return <span className="text-tenue">—</span>;
  const tono: Tono = valor > 0 ? 'exito' : valor < 0 ? 'critico' : 'atencion';
  return (
    <span className="font-bold tabular-nums" style={{ color: tonos[tono].texto }}>
      {valor > 0 ? '+' : valor < 0 ? '−' : ''}
      {formato(Math.abs(valor))}
    </span>
  );
}

export function ChipEstado({ tono, children }: { tono: Tono; children: ReactNode }) {
  return (
    <Chip tono={tono} punto>
      {children}
    </Chip>
  );
}

/** Barras mes a mes del ejercicio contra el anterior, con cualquier formato (pesos, unidades). */
export function BarrasComparadas({
  serie,
  formato,
  etiquetaActual,
  etiquetaAnterior,
  alto = 220,
}: {
  serie: { mes: string; periodo: string; actual: number; anterior: number }[];
  formato: (v: number) => string;
  etiquetaActual: string;
  etiquetaAnterior: string;
  alto?: number;
}) {
  const marcas = marcasEje(Math.max(0, ...serie.flatMap((p) => [p.actual, p.anterior])));
  const tope = marcas[marcas.length - 1] || 1;
  const altura = (v: number) => `${Math.max(0, (v / tope) * 100)}%`;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-3.5 text-[13px] text-marino-medio" aria-hidden="true">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-azul" />
          {etiquetaActual}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-punteado" />
          {etiquetaAnterior}
        </span>
      </div>
      <div className="flex gap-3" aria-hidden="true">
        <div className="relative w-16 flex-none text-right text-xs text-tenue" style={{ height: alto }}>
          {marcas.map((m) => (
            <span key={m} className="absolute right-0 translate-y-1/2 whitespace-nowrap" style={{ bottom: `${(m / tope) * 100}%` }}>
              {formato(m)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative flex items-end gap-2.5 border-b border-linea" style={{ height: alto }}>
            {marcas.slice(1).map((m) => (
              <span key={m} className="absolute inset-x-0 border-t border-dashed border-neutro" style={{ bottom: `${(m / tope) * 100}%` }} />
            ))}
            {serie.map((p, i) => (
              <div key={p.periodo} className="relative flex h-full flex-1 items-end justify-center gap-1" title={`${etiquetaPeriodo(p.periodo)}: ${formato(p.actual)} · un año antes ${formato(p.anterior)}`}>
                <span className="a-crecerY w-[42%] rounded-t-md bg-punteado" style={{ height: altura(p.anterior), animationDelay: `${0.2 + i * 0.03}s` }} />
                <span className="a-crecerY w-[42%] rounded-t-md bg-azul" style={{ height: altura(p.actual), animationDelay: `${0.25 + i * 0.03}s`, animationTimingFunction: 'var(--e-rebote)' }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-2.5">
            {serie.map((p) => (
              <span key={p.periodo} className="flex-1 text-center text-xs text-tenue">
                {p.mes}
              </span>
            ))}
          </div>
        </div>
      </div>
      <table className="solo-lector">
        <caption>
          {etiquetaActual} contra {etiquetaAnterior}, mes a mes
        </caption>
        <thead>
          <tr>
            <th scope="col">Mes</th>
            <th scope="col">{etiquetaActual}</th>
            <th scope="col">{etiquetaAnterior}</th>
          </tr>
        </thead>
        <tbody>
          {serie.map((p) => (
            <tr key={p.periodo}>
              <th scope="row">{etiquetaPeriodo(p.periodo)}</th>
              <td>{formato(p.actual)}</td>
              <td>{formato(p.anterior)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
