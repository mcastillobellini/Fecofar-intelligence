import type { CommercialRow } from '@/lib/types';
import { MES_CORTO, periodoAnioAnterior } from '@/lib/ejercicio';

/**
 * Comparativos contra el ejercicio anterior. La lógica es la que calculaban
 * VentasPorZonaComparativo y VentasPorGrupoTerapeutico, extraída sin cambios:
 * el mes lo decide `periodo` (fecha del pedido) y el mes en curso entra hasta
 * hoy (`periodo <= periodoHoy`). Lo único nuevo es que `periodoHoy` llega de
 * afuera, en hora de Argentina, en vez de salir de toISOString (UTC).
 */

// Las 4 líneas de seguimiento especial, en el orden en que se muestran.
export const GRUPOS_SEGUIMIENTO = [
  'ANTIHIPERGLUCEMIANTES',
  'ANTIHIPERTENSIVOS Y ANTIANGINOSOS',
  'ANTIAGREGANTE PLAQUETARIO',
  'HIPOLIPEMIANTES',
];
export const TODOS_LOS_GRUPOS = 'TODOS';

export type PuntoComparativo = { mes: string; periodo: string; actual: number; anterior: number };

export type Comparativo = {
  serie: PuntoComparativo[];
  totalActual: number;
  totalAnterior: number;
  variacion: number | null;
  totalActualComparable: number;
  totalAnteriorComparable: number;
  variacionComparable: number | null;
  mesesTranscurridos: string[];
  totalActualRevaluado: number | null;
  totalAnteriorRevaluado: number | null;
  variacionRevaluada: number | null;
};

const variacionDe = (actual: number, anterior: number) => (anterior > 0 ? ((actual - anterior) / anterior) * 100 : null);
const sumar = (filas: CommercialRow[]) => filas.reduce((acc, row) => acc + row.importeNetoSinIva, 0);

function calcular(filas: CommercialRow[], periodos: string[], precios: Map<string, number> | undefined, periodoHoy: string): Comparativo {
  const serie = periodos.map((periodo, idx) => {
    const periodoAnterior = periodoAnioAnterior(periodo);
    return {
      mes: MES_CORTO[idx],
      periodo,
      actual: sumar(filas.filter((row) => row.periodo === periodo)),
      anterior: sumar(filas.filter((row) => row.periodo === periodoAnterior)),
    };
  });

  const totalActual = serie.reduce((acc, m) => acc + m.actual, 0);
  const totalAnterior = serie.reduce((acc, m) => acc + m.anterior, 0);

  // "Manzanas con manzanas": solo los meses ya transcurridos del ejercicio.
  const transcurridos = serie.filter((m) => m.periodo <= periodoHoy);
  const totalActualComparable = transcurridos.reduce((acc, m) => acc + m.actual, 0);
  const totalAnteriorComparable = transcurridos.reduce((acc, m) => acc + m.anterior, 0);

  let totalActualRevaluado: number | null = null;
  let totalAnteriorRevaluado: number | null = null;
  let variacionRevaluada: number | null = null;
  if (precios && precios.size > 0) {
    // Cada fila se revalúa como unidades × precio de la lista más reciente; si
    // el código no está en la lista, se usa el importe real de la fila.
    const revaluar = (row: CommercialRow) => {
      const precio = row.codigo ? precios.get(row.codigo) : undefined;
      return precio !== undefined ? precio * row.fac : row.importeNetoSinIva;
    };
    const actuales = new Set(transcurridos.map((m) => m.periodo));
    const anteriores = new Set(transcurridos.map((m) => periodoAnioAnterior(m.periodo)));
    totalActualRevaluado = filas.filter((row) => actuales.has(row.periodo)).reduce((acc, row) => acc + revaluar(row), 0);
    totalAnteriorRevaluado = filas.filter((row) => anteriores.has(row.periodo)).reduce((acc, row) => acc + revaluar(row), 0);
    variacionRevaluada = variacionDe(totalActualRevaluado, totalAnteriorRevaluado);
  }

  return {
    serie,
    totalActual,
    totalAnterior,
    variacion: variacionDe(totalActual, totalAnterior),
    totalActualComparable,
    totalAnteriorComparable,
    variacionComparable: variacionDe(totalActualComparable, totalAnteriorComparable),
    mesesTranscurridos: transcurridos.map((m) => m.mes),
    totalActualRevaluado,
    totalAnteriorRevaluado,
    variacionRevaluada,
  };
}

/** Comparativo de una zona ('' = todas) contra el mismo mes del ejercicio anterior. */
export function comparativoZona(
  rows: CommercialRow[],
  zona: string,
  periodos: string[],
  precios: Map<string, number> | undefined,
  periodoHoy: string,
): Comparativo {
  const filas = zona === '' ? rows : rows.filter((row) => row.zona === zona);
  return calcular(filas, periodos, precios, periodoHoy);
}

/** Códigos de producto de una línea terapéutica, o de las 4 juntas con TODOS_LOS_GRUPOS. */
export function codigosDeGrupo(grupos: Map<string, string>, grupo: string): Set<string> {
  const set = new Set<string>();
  grupos.forEach((g, codigo) => {
    if (grupo === TODOS_LOS_GRUPOS ? GRUPOS_SEGUIMIENTO.includes(g) : g === grupo) set.add(codigo);
  });
  return set;
}

export type ComparativoLinea = Comparativo & { participacionActual: number | null; participacionAnterior: number | null };

/** Comparativo de una línea terapéutica (códigos) en una zona ('' = todas), con su participación sobre el total. */
export function comparativoLinea(
  rows: CommercialRow[],
  codigos: Set<string>,
  zona: string,
  periodos: string[],
  precios: Map<string, number> | undefined,
  periodoHoy: string,
): ComparativoLinea {
  const filasZona = zona === '' ? rows : rows.filter((row) => row.zona === zona);
  const filasGrupo = filasZona.filter((row) => row.codigo && codigos.has(row.codigo));
  const base = calcular(filasGrupo, periodos, precios, periodoHoy);

  // Participación sobre el total de todos los productos (misma zona, mismos meses transcurridos).
  const transcurridos = periodos.filter((p) => p <= periodoHoy);
  const actuales = new Set(transcurridos);
  const anteriores = new Set(transcurridos.map(periodoAnioAnterior));
  const totalGeneralActual = sumar(filasZona.filter((row) => actuales.has(row.periodo)));
  const totalGeneralAnterior = sumar(filasZona.filter((row) => anteriores.has(row.periodo)));

  return {
    ...base,
    participacionActual: totalGeneralActual > 0 ? (base.totalActualComparable / totalGeneralActual) * 100 : null,
    participacionAnterior: totalGeneralAnterior > 0 ? (base.totalAnteriorComparable / totalGeneralAnterior) * 100 : null,
  };
}
