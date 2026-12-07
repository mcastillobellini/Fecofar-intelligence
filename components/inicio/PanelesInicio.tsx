'use client';

import Link from 'next/link';
import type { Alerta, NivelAlerta } from '@/lib/inicio';
import type { CommercialRow, ImportSummary } from '@/lib/types';
import { Chip } from '@/components/ui/Chip';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { formatoEntero, formatoPorcentaje } from '@/lib/formato';
import { dayKey } from '@/lib/utils';
import { fechaCorta } from '@/lib/ejercicio';
import { ZONA_HORARIA } from '@/lib/fechas';
import type { Tono } from '@/lib/paleta';

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: ZONA_HORARIA, hour12: false });

/** Zonas que trae cada archivo, por su hash. */
export function zonasPorArchivo(rows: CommercialRow[]): Map<string, string[]> {
  const mapa = new Map<string, Set<string>>();
  rows.forEach((r) => {
    if (!mapa.has(r.fileHash)) mapa.set(r.fileHash, new Set());
    if (r.zona) mapa.get(r.fileHash)!.add(r.zona);
  });
  return new Map(Array.from(mapa, ([hash, zonas]) => [hash, Array.from(zonas).sort()]));
}

export function UltimasCargas({ imports, rows, hoy, alNuevaCarga }: { imports: ImportSummary[]; rows: CommercialRow[]; hoy: string; alNuevaCarga: () => void }) {
  const zonas = zonasPorArchivo(rows);
  const ultimas = [...imports]
    .sort((a, b) => b.importedAt.localeCompare(a.importedAt) || b.operationDate.localeCompare(a.operationDate))
    .slice(0, 4);
  const ayer = (() => {
    const [y, m, d] = hoy.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  })();

  return (
    <div className="flex flex-col gap-3.5 rounded-3xl border border-linea bg-white p-[22px]">
      <h2 className="m-0 font-serif text-xl font-semibold">Últimas cargas</h2>
      {ultimas.length === 0 && <p className="m-0 text-[13px] text-tenue">Todavía no hay cargas. Empezá por el parte diario de hoy.</p>}
      {ultimas.map((c, i) => {
        const diario = c.loadMode === 'daily';
        const zonasCarga = zonas.get(c.fileHash) ?? [];
        const dia = dayKey(c.importedAt);
        const cuando = dia === hoy ? `Hoy ${hora(c.importedAt)}` : dia === ayer ? 'Ayer' : fechaCorta(dia);
        return (
          <div key={`${c.fileHash}-${i}`} className="a-entrarIzq flex items-start gap-3" style={{ animationDelay: `${0.3 + i * 0.08}s` }}>
            <span
              className={`flex h-9 w-9 flex-none items-center justify-center rounded-xl text-xs font-bold ${diario ? 'bg-azul-suave text-azul-texto' : 'bg-neutro text-marino-medio'}`}
              aria-hidden="true"
            >
              {diario ? `Z${zonasCarga[0] ?? '?'}` : 'H'}
            </span>
            <div className="min-w-0 leading-snug">
              <div className="text-sm font-bold">
                {diario ? 'Parte diario' : 'Consumo histórico'} · {zonasCarga.length ? `zona ${zonasCarga.join(', ')}` : 'sin zona'}
              </div>
              <div className="text-[13px] text-tenue">
                {cuando} · {formatoEntero(c.rowsImported)} {diario ? 'renglones' : 'filas'}
              </div>
            </div>
          </div>
        );
      })}
      <button
        type="button"
        onClick={alNuevaCarga}
        className="mt-auto h-11 rounded-xl border border-dashed border-punteado bg-fondo text-sm font-bold text-azul-oscuro transition-colors hover:border-azul-texto"
      >
        + Nueva carga
      </button>
    </div>
  );
}

export const nivelesAlerta: Record<NivelAlerta, { texto: string; tono: Tono }> = {
  critico: { texto: 'Crítico', tono: 'critico' },
  caida: { texto: 'Caída', tono: 'critico' },
  alto: { texto: 'Alto', tono: 'alto' },
  atencion: { texto: 'Atención', tono: 'atencion' },
};

export function FilaAlerta({ alerta, retraso }: { alerta: Alerta; retraso: number }) {
  const nivel = nivelesAlerta[alerta.nivel];
  return (
    <div className="fila a-subir flex items-center gap-3 rounded-[14px] border border-neutro p-3" style={{ animationDelay: `${retraso}s` }}>
      <Chip tono={nivel.tono}>{nivel.texto}</Chip>
      <div className="min-w-0 flex-auto leading-snug">
        <div className="truncate text-sm font-bold">{alerta.titulo}</div>
        <div className="text-[13px] text-tenue">{alerta.detalle}</div>
      </div>
    </div>
  );
}

export function AlertasHoy({ alertas, hayBase }: { alertas: Alerta[]; hayBase: boolean }) {
  return (
    <div className="flex flex-col gap-3 rounded-3xl border border-linea bg-white p-[22px]">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="m-0 font-serif text-xl font-semibold">Alertas para hoy</h2>
        {alertas.length > 0 && (
          <Link href="/reportes?tab=alertas" className="text-[13px] font-bold text-azul-oscuro underline-offset-2 hover:underline">
            Ver todas ({formatoEntero(alertas.length)})
          </Link>
        )}
      </div>
      {alertas.length === 0 ? (
        <EstadoVacio
          compacto
          titulo={hayBase ? 'Sin alertas por ahora' : 'Importá la base para ver inactividad'}
          texto={hayBase ? 'Ningún cliente lleva 2 meses sin comprar ni cayó 30 % en el semestre.' : 'Las alertas salen de cruzar la base de clientes con las ventas.'}
          accion={
            !hayBase && (
              <Link href="/clientes" className="text-[13px] font-bold text-azul-oscuro underline">
                Ir a Clientes
              </Link>
            )
          }
        />
      ) : (
        alertas.slice(0, 4).map((a, i) => <FilaAlerta key={a.id} alerta={a} retraso={0.2 + i * 0.08} />)
      )}
    </div>
  );
}

export type LineaResumen = { nombre: string; participacion: number | null; delta: number | null };

const nombreLinda = (t: string) => t.charAt(0) + t.slice(1).toLowerCase();

export function LineasSeguimiento({ lineas, alCargarLista }: { lineas: LineaResumen[]; alCargarLista: () => void }) {
  const maximo = Math.max(1, ...lineas.map((l) => l.participacion ?? 0));
  const hayDatos = lineas.some((l) => (l.participacion ?? 0) > 0);
  return (
    <div className="flex flex-col gap-3.5 rounded-3xl border border-linea bg-white p-[22px]">
      <div>
        <h2 className="m-0 font-serif text-xl font-semibold">Líneas de seguimiento</h2>
        <span className="text-[13px] text-tenue">Participación sobre el total vendido, julio a hoy</span>
      </div>
      {!hayDatos ? (
        <EstadoVacio
          compacto
          titulo="Sin líneas terapéuticas"
          texto="Las líneas salen de la lista de precios vigente. Cargala y se calculan solas."
          accion={
            <button type="button" onClick={alCargarLista} className="text-[13px] font-bold text-azul-oscuro underline">
              Cargar lista de precios
            </button>
          }
        />
      ) : (
        lineas.map((l, i) => (
          <div key={l.nombre} className="flex flex-col gap-1.5">
            <div className="flex justify-between gap-2.5 text-[13px]">
              <span className="font-bold">{nombreLinda(l.nombre)}</span>
              <span className="whitespace-nowrap">
                <strong>{l.participacion === null ? '—' : formatoPorcentaje(l.participacion)}</strong>{' '}
                {l.delta !== null && (
                  <span className={`font-bold ${l.delta >= 0 ? 'text-exito-texto' : 'text-critico-texto'}`}>
                    {l.delta >= 0 ? '+' : '−'}
                    {Math.abs(l.delta).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} pts
                  </span>
                )}
              </span>
            </div>
            <div className="h-2 rounded-full bg-neutro">
              <div
                className="a-crecerX h-full rounded-full bg-marino"
                style={{ width: `${((l.participacion ?? 0) / maximo) * 85}%`, animationDelay: `${0.3 + i * 0.08}s`, animationDuration: '1.1s' }}
              />
            </div>
          </div>
        ))
      )}
    </div>
  );
}
