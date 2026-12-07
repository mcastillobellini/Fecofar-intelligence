'use client';

import type { CommercialRow } from '@/lib/types';
import { Boton } from '@/components/ui/Boton';
import { Chip } from '@/components/ui/Chip';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { etiquetaPeriodo } from '@/lib/ejercicio';
import { formatoEntero, formatoPesos } from '@/lib/formato';
import { totalNeto, type FiltrosDetalle } from './modelo';

export const POR_PAGINA_DETALLE = 50;

type Props = {
  filas: CommercialRow[];
  hayVentas: boolean;
  filtros: FiltrosDetalle;
  alCambiar: (f: Partial<FiltrosDetalle>) => void;
  opciones: { periodos: string[]; zonas: string[]; fechas: string[] };
  pagina: number;
  alPagina: (p: number) => void;
};

/** "2026-12-05" → "05/12/26". */
const fechaTabla = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return d && m && y ? `${d}/${m}/${y.slice(2)}` : iso;
};

const columnas: Columna<CommercialRow>[] = [
  { id: 'fecha', titulo: 'Fecha', ancho: '92px', celda: (r) => <span className="whitespace-nowrap">{fechaTabla(r.fecha)}</span> },
  {
    id: 'cliente',
    titulo: 'Cliente',
    ancho: 'minmax(0, 1.4fr)',
    celda: (r) => (
      <div className="min-w-0">
        <div className="truncate font-bold" title={r.razonSocial}>
          {r.razonSocial || '—'}
        </div>
        <div className="truncate text-xs text-tenue">N° {r.nroCliente}</div>
      </div>
    ),
  },
  { id: 'zona', titulo: 'Zona', ancho: '72px', celda: (r) => <Chip tono="marino">{r.zona || '—'}</Chip> },
  {
    id: 'producto',
    titulo: 'Producto',
    ancho: 'minmax(0, 1.6fr)',
    celda: (r) => (
      <span className="truncate" title={r.referencia}>
        {r.referencia || '—'}
      </span>
    ),
  },
  { id: 'unid', titulo: 'Unid.', ancho: '72px', alinear: 'der', celda: (r) => formatoEntero(r.fac) },
  { id: 'dcto', titulo: 'Dcto. 7 %', ancho: '112px', alinear: 'der', celda: (r) => <span className="text-tenue">{formatoPesos(r.descuentoDrogueria7)}</span> },
  { id: 'neto', titulo: 'Neto s/IVA', ancho: '128px', alinear: 'der', celda: (r) => <span className="font-bold">{formatoPesos(r.importeNetoSinIva)}</span> },
];

function Selector({ etiqueta, valor, alCambiar, todas, opciones }: { etiqueta: string; valor: string; alCambiar: (v: string) => void; todas: string; opciones: { valor: string; texto: string }[] }) {
  return (
    <label className="flex flex-[1_1_170px] flex-col gap-1.5 text-xs font-bold uppercase tracking-[.08em] text-azul-oscuro">
      {etiqueta}
      <select className="campo normal-case tracking-normal" value={valor} onChange={(e) => alCambiar(e.target.value)}>
        <option value="">{todas}</option>
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ReporteDetalle({ filas, hayVentas, filtros, alCambiar, opciones, pagina, alPagina }: Props) {
  if (!hayVentas) {
    return (
      <div className="a-subir rounded-3xl border border-linea bg-white">
        <EstadoVacio titulo="Todavía no hay ventas cargadas" texto="Cuando cargues un parte diario o un consumo histórico, acá vas a ver cada renglón." />
      </div>
    );
  }

  const paginas = Math.max(1, Math.ceil(filas.length / POR_PAGINA_DETALLE));
  const actual = Math.min(pagina, paginas);
  const desde = (actual - 1) * POR_PAGINA_DETALLE;
  const visibles = filas.slice(desde, desde + POR_PAGINA_DETALLE);
  // "Clientes con ventas" de la página anterior: números de cliente distintos en lo filtrado.
  const clientes = new Set(filas.map((r) => r.nroCliente)).size;
  const hayFiltro = !!(filtros.q || filtros.periodo || filtros.zona || filtros.fechaCarga);

  return (
    <section className="flex flex-col gap-4">
      <div className="a-subir flex flex-wrap items-end gap-3 rounded-3xl border border-linea bg-white p-[18px]">
        <label className="flex flex-[2_1_260px] flex-col gap-1.5 text-xs font-bold uppercase tracking-[.08em] text-azul-oscuro">
          Buscar
          <span className="campo-caja flex h-11 items-center gap-2 rounded-xl border border-control bg-white px-3.5 normal-case tracking-normal transition-shadow">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#56627e" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="M20 20l-4-4" />
            </svg>
            <input
              type="search"
              value={filtros.q}
              onChange={(e) => alCambiar({ q: e.target.value })}
              placeholder="Cliente, número, producto, zona…"
              className="flex-auto border-0 bg-transparent text-sm font-normal text-marino outline-none"
            />
          </span>
        </label>
        <Selector
          etiqueta="Período"
          valor={filtros.periodo}
          alCambiar={(v) => alCambiar({ periodo: v })}
          todas="Todos los períodos"
          opciones={opciones.periodos.map((p) => ({ valor: p, texto: etiquetaPeriodo(p) }))}
        />
        <Selector etiqueta="Zona" valor={filtros.zona} alCambiar={(v) => alCambiar({ zona: v })} todas="Todas las zonas" opciones={opciones.zonas.map((z) => ({ valor: z, texto: `Zona ${z}` }))} />
        <Selector
          etiqueta="Fecha de carga"
          valor={filtros.fechaCarga}
          alCambiar={(v) => alCambiar({ fechaCarga: v })}
          todas="Todas las fechas"
          opciones={opciones.fechas.map((f) => ({ valor: f, texto: fechaTabla(f) }))}
        />
        {hayFiltro && (
          <Boton variante="fantasma" className="h-11 text-[13px]" onClick={() => alCambiar({ q: '', periodo: '', zona: '', fechaCarga: '' })}>
            Limpiar filtros
          </Boton>
        )}
      </div>

      <div className="a-subir overflow-hidden rounded-3xl border border-linea bg-white shadow-calida" style={{ animationDelay: '.08s' }}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linea bg-fondo px-[18px] py-3 text-[13px]" aria-live="polite">
          <span className="font-bold">
            {formatoEntero(filas.length)} {filas.length === 1 ? 'renglón' : 'renglones'} · {formatoEntero(clientes)} {clientes === 1 ? 'cliente' : 'clientes'}
            {hayFiltro && <span className="font-normal text-tenue"> con estos filtros</span>}
          </span>
          <span>
            Neto sin IVA: <span className="font-bold text-azul-texto">{formatoPesos(totalNeto(filas))}</span>
          </span>
        </div>
        <TablaGrilla
          etiqueta="Detalle de ventas"
          columnas={columnas}
          filas={visibles}
          clave={(r) => r.importKey}
          minimo={900}
          claseFila={(_, i) => (i < 16 ? 'a-subir' : '')}
          estiloFila={(_, i) => (i < 16 ? { animationDelay: `${0.12 + i * 0.025}s`, animationDuration: '.5s' } : undefined)}
          vacio={<EstadoVacio compacto titulo="Ningún renglón con esos filtros" texto="Probá con otro período, otra zona o borrá la búsqueda." />}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutro px-[18px] py-3.5 text-[13px] text-tenue">
          <span>
            {filas.length === 0
              ? 'Sin renglones'
              : `${formatoEntero(desde + 1)}–${formatoEntero(desde + visibles.length)} de ${formatoEntero(filas.length)} renglones`}
          </span>
          {paginas > 1 && (
            <div className="flex items-center gap-2">
              <Boton variante="secundario" className="h-10 text-[13px]" disabled={actual <= 1} onClick={() => alPagina(actual - 1)}>
                Anterior
              </Boton>
              <span className="px-1">
                Página {formatoEntero(actual)} de {formatoEntero(paginas)}
              </span>
              <Boton variante="secundario" className="h-10 text-[13px]" disabled={actual >= paginas} onClick={() => alPagina(actual + 1)}>
                Siguiente
              </Boton>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
