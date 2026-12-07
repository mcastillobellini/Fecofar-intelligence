'use client';

import type { Comparativo } from '@/lib/comparativos';
import { Boton } from '@/components/ui/Boton';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { Numero } from '@/components/ui/Numero';
import { etiquetaPeriodo } from '@/lib/ejercicio';
import { formatoMillones, formatoPesos } from '@/lib/formato';
import { rangoMeses } from './modelo';
import { ChipVariacion, FiltroZonas, marcasEje, meses } from './piezas';

type Props = {
  comparativo: Comparativo;
  zona: string;
  zonas: string[];
  alElegirZona: (z: string) => void;
  ejercicio: string;
  ejercicioAnterior: string;
  /** Promedio mensual de todo lo cargado (KPI "Promedio mensual" de la página anterior). */
  promedioMensual: number;
  alCargarLista: () => void;
};

type Tarjeta = {
  titulo: string;
  actual: number | null;
  anterior: number | null;
  variacion: number | null;
  nota: string;
  extra?: string;
  destacada?: boolean;
};

function TarjetaComparativo({ t, retraso, ejercicioAnterior, alCargarLista }: { t: Tarjeta; retraso: number; ejercicioAnterior: string; alCargarLista: () => void }) {
  return (
    <article
      className={`a-subir flex flex-col gap-2 rounded-[22px] border border-linea p-5 ${t.destacada ? 'bg-lavanda' : 'bg-white'}`}
      style={{ animationDelay: `${retraso}s` }}
    >
      <span className="text-xs font-bold uppercase tracking-[.12em] text-azul-texto">{t.titulo}</span>
      {t.actual === null ? (
        <>
          <span className="font-serif text-[22px] font-semibold leading-tight">Sin lista de precios</span>
          <span className="text-[13px] leading-snug text-tenue">Cargá la lista vigente para ver el volumen real, sin el efecto de los aumentos.</span>
          <Boton variante="secundario" className="mt-1 h-10 w-fit text-[13px]" onClick={alCargarLista}>
            Cargar lista de precios
          </Boton>
        </>
      ) : (
        <>
          <Numero valor={t.actual} formato={formatoMillones} className="font-serif text-[30px] font-semibold leading-tight" retraso={retraso * 1000} />
          <span className="text-sm text-marino-medio">
            contra {formatoMillones(t.anterior ?? 0)} en {ejercicioAnterior}
          </span>
          <ChipVariacion valor={t.variacion} className="self-start" />
          <span className="text-[13px] leading-snug text-tenue">{t.nota}</span>
          {t.extra && <span className="border-t border-neutro pt-2 text-[13px] font-bold text-marino-medio">{t.extra}</span>}
        </>
      )}
    </article>
  );
}

function BarrasMensuales({ comparativo, titulo, ejercicio, ejercicioAnterior }: { comparativo: Comparativo; titulo: string; ejercicio: string; ejercicioAnterior: string }) {
  const { serie } = comparativo;
  const marcas = marcasEje(Math.max(0, ...serie.flatMap((p) => [p.actual, p.anterior])));
  const tope = marcas[marcas.length - 1] || 1;
  const alto = (v: number) => `${Math.max(0, (v / tope) * 100)}%`;

  return (
    <div className="a-subir flex flex-col gap-3.5 rounded-3xl border border-linea bg-white p-[22px]" style={{ animationDelay: '.25s' }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 font-serif text-xl font-semibold">{titulo} · mes a mes</h2>
        <div className="flex gap-3.5 text-[13px] text-marino-medio" aria-hidden="true">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] bg-azul" />
            {ejercicio}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] bg-punteado" />
            {ejercicioAnterior}
          </span>
        </div>
      </div>
      <div className="flex gap-3" aria-hidden="true">
        <div className="relative h-[240px] w-16 flex-none text-right text-xs text-tenue">
          {marcas.map((m) => (
            <span key={m} className="absolute right-0 translate-y-1/2 whitespace-nowrap" style={{ bottom: `${(m / tope) * 100}%` }}>
              {formatoMillones(m)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative flex h-[240px] items-end gap-2.5 border-b border-linea">
            {marcas.slice(1).map((m) => (
              <span key={m} className="absolute inset-x-0 border-t border-dashed border-neutro" style={{ bottom: `${(m / tope) * 100}%` }} />
            ))}
            {serie.map((p, i) => (
              <div
                key={p.periodo}
                className="relative flex h-full flex-1 items-end justify-center gap-1"
                title={`${etiquetaPeriodo(p.periodo)}: ${formatoPesos(p.actual)} · un año antes ${formatoPesos(p.anterior)}`}
              >
                <span className="a-crecerY w-[42%] rounded-t-md bg-punteado" style={{ height: alto(p.anterior), animationDelay: `${0.3 + i * 0.04}s` }} />
                <span
                  className="a-crecerY w-[42%] rounded-t-md bg-azul"
                  style={{ height: alto(p.actual), animationDelay: `${0.36 + i * 0.04}s`, animationTimingFunction: 'var(--e-rebote)' }}
                />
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
          {titulo}: ventas por mes, {ejercicio} contra {ejercicioAnterior}
        </caption>
        <thead>
          <tr>
            <th scope="col">Mes</th>
            <th scope="col">{ejercicio}</th>
            <th scope="col">{ejercicioAnterior}</th>
          </tr>
        </thead>
        <tbody>
          {serie.map((p) => (
            <tr key={p.periodo}>
              <th scope="row">{etiquetaPeriodo(p.periodo)}</th>
              <td>{formatoPesos(p.actual)}</td>
              <td>{formatoPesos(p.anterior)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReporteZona({ comparativo: c, zona, zonas, alElegirZona, ejercicio, ejercicioAnterior, promedioMensual, alCargarLista }: Props) {
  const hayVentas = c.serie.some((p) => p.actual > 0 || p.anterior > 0);
  const n = c.mesesTranscurridos.length;
  const tarjetas: Tarjeta[] = [
    {
      titulo: 'Acumulado del ejercicio',
      actual: c.totalActual,
      anterior: c.totalAnterior,
      variacion: c.variacion,
      nota: `${meses(n)} contra el ejercicio anterior completo: sirve como avance, no para comparar.`,
      extra: `Promedio mensual de todo lo cargado: ${formatoMillones(promedioMensual)}`,
    },
    {
      titulo: `Comparación real · ${rangoMeses(c.mesesTranscurridos)}`,
      actual: c.totalActualComparable,
      anterior: c.totalAnteriorComparable,
      variacion: c.variacionComparable,
      nota: 'Los mismos meses en los dos ejercicios.',
    },
    {
      titulo: 'Revaluado a precios vigentes',
      actual: c.totalActualRevaluado,
      anterior: c.totalAnteriorRevaluado,
      variacion: c.variacionRevaluada,
      nota: 'Unidades × lista vigente en los dos ejercicios: muestra el volumen real.',
      destacada: true,
    },
  ];

  return (
    <section className="flex flex-col gap-[18px]">
      <FiltroZonas zonas={zonas} zona={zona} alElegir={alElegirZona} />
      {!hayVentas ? (
        <div className="a-subir rounded-3xl border border-linea bg-white" style={{ animationDelay: '.08s' }}>
          <EstadoVacio
            titulo={zona ? `Sin ventas de la zona ${zona}` : 'Todavía no hay ventas para comparar'}
            texto="Cargá el parte diario y el consumo histórico del ejercicio anterior para ver la comparación."
          />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {tarjetas.map((t, i) => (
              <TarjetaComparativo key={t.titulo} t={t} retraso={0.1 + i * 0.06} ejercicioAnterior={ejercicioAnterior} alCargarLista={alCargarLista} />
            ))}
          </div>
          <BarrasMensuales key={zona} comparativo={c} titulo={zona ? `Zona ${zona}` : 'Todas las zonas'} ejercicio={ejercicio} ejercicioAnterior={ejercicioAnterior} />
        </>
      )}
    </section>
  );
}
