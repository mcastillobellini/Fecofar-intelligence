'use client';

import type { ComparativoLinea } from '@/lib/comparativos';
import { Boton } from '@/components/ui/Boton';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { Numero } from '@/components/ui/Numero';
import { etiquetaPeriodo } from '@/lib/ejercicio';
import { formatoMillones, formatoPesos, formatoPorcentaje } from '@/lib/formato';
import { rangoMeses } from './modelo';
import { ChipPuntos, ChipVariacion, FiltroZonas } from './piezas';

export type LineaReporte = { nombre: string; c: ComparativoLinea };

type Props = {
  lineas: LineaReporte[];
  hayGrupos: boolean;
  zona: string;
  zonas: string[];
  alElegirZona: (z: string) => void;
  alCargarLista: () => void;
};

const nombreLindo = (t: string) => t.charAt(0) + t.slice(1).toLowerCase();

function TarjetaLinea({ linea, retraso }: { linea: LineaReporte; retraso: number }) {
  const { c } = linea;
  const transcurridos = c.serie.filter((p) => c.mesesTranscurridos.includes(p.mes));
  const tope = Math.max(1, ...transcurridos.flatMap((p) => [p.actual, p.anterior]));
  const delta = c.participacionActual !== null && c.participacionAnterior !== null ? c.participacionActual - c.participacionAnterior : null;
  const rango = rangoMeses(c.mesesTranscurridos);
  const rangoLindo = rango.charAt(0).toUpperCase() + rango.slice(1);

  return (
    <article className="a-subir flex flex-col gap-3 rounded-[22px] border border-linea bg-white p-[22px]" style={{ animationDelay: `${retraso}s` }}>
      <div className="flex items-start justify-between gap-2.5">
        <h2 className="m-0 text-base font-bold leading-snug">{nombreLindo(linea.nombre)}</h2>
        <ChipPuntos valor={delta} />
      </div>
      <div className="flex flex-wrap items-baseline gap-2.5">
        <Numero
          valor={c.participacionActual ?? 0}
          formato={(v) => formatoPorcentaje(v)}
          className="font-serif text-[34px] font-semibold leading-none"
          retraso={retraso * 1000}
        />
        <span className="text-[13px] text-tenue">
          del total vendido{c.participacionAnterior !== null && <> · antes {formatoPorcentaje(c.participacionAnterior)}</>}
        </span>
      </div>
      <div className="flex h-16 items-end gap-1.5" aria-hidden="true">
        {transcurridos.map((p, i) => (
          <div
            key={p.periodo}
            className="flex h-full flex-1 items-end justify-center gap-0.5"
            title={`${etiquetaPeriodo(p.periodo)}: ${formatoPesos(p.actual)} · un año antes ${formatoPesos(p.anterior)}`}
          >
            <span className="a-crecerY w-[44%] rounded-t bg-punteado" style={{ height: `${(p.anterior / tope) * 100}%`, animationDelay: `${retraso + 0.1 + i * 0.05}s` }} />
            <span className="a-crecerY w-[44%] rounded-t bg-azul" style={{ height: `${(p.actual / tope) * 100}%`, animationDelay: `${retraso + 0.14 + i * 0.05}s` }} />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-tenue">
        <span>
          {rangoLindo} ·{' '}
          {c.totalActualRevaluado !== null
            ? `${formatoMillones(c.totalActualRevaluado)} revaluado a la lista vigente`
            : `${formatoMillones(c.totalActualComparable)} a precio real`}
        </span>
        <span className="flex items-center gap-1.5">
          Ventas <ChipVariacion valor={c.variacionComparable} sinDato="—" />
        </span>
      </div>
    </article>
  );
}

export function ReporteLineas({ lineas, hayGrupos, zona, zonas, alElegirZona, alCargarLista }: Props) {
  if (!hayGrupos) {
    return (
      <div className="a-subir rounded-3xl border border-linea bg-white">
        <EstadoVacio
          titulo="Sin líneas terapéuticas"
          texto="Las líneas salen de la lista de precios: cada producto trae su grupo terapéutico. Cargá la lista vigente para ver la participación de cada una."
          accion={<Boton onClick={alCargarLista}>Cargar lista de precios</Boton>}
        />
      </div>
    );
  }
  return (
    <section className="flex flex-col gap-[18px]">
      <FiltroZonas zonas={zonas} zona={zona} alElegir={alElegirZona} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {lineas.map((l, i) => (
          <TarjetaLinea key={`${zona}-${l.nombre}`} linea={l} retraso={0.08 + i * 0.07} />
        ))}
      </div>
      <p className="a-subir m-0 text-[13px] text-tenue" style={{ animationDelay: '.4s' }}>
        Participación: lo vendido de cada línea sobre el total de la zona, en los mismos meses de cada ejercicio. Barras grises: un año antes.
      </p>
    </section>
  );
}
