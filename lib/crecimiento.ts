import type { CommercialRow } from '@/lib/types';
import { claveCliente, normalizarZona } from '@/lib/clientes';
import { MES_CORTO, periodoAnioAnterior } from '@/lib/ejercicio';

/**
 * ¿Crecemos de verdad o es la inflación? Mismos meses transcurridos del
 * ejercicio contra el anterior ("manzanas con manzanas", como los
 * comparativos), en unidades además de pesos.
 *
 * Las unidades salen de la columna FAC del parte diario y de "UDS. FACT." del
 * consumo histórico. Si un archivo histórico no trae esa columna, sus renglones
 * quedan con 0 unidades: se informan aparte y no entran al precio por unidad.
 */

export type Par = { actual: number; anterior: number; variacion: number | null };

const par = (actual: number, anterior: number): Par => ({ actual, anterior, variacion: anterior > 0 ? (actual / anterior - 1) * 100 : null });

const deZona = (zona: string) => {
  const z = normalizarZona(zona);
  return (row: CommercialRow) => zona === '' || normalizarZona(row.zona) === z;
};

type Acumulado = { pesos: number; pesosConUnidades: number; unidades: number; clientesMes: number; mesesConVenta: number };

function acumular(filas: CommercialRow[], periodos: Set<string>): Acumulado {
  const acc: Acumulado = { pesos: 0, pesosConUnidades: 0, unidades: 0, clientesMes: 0, mesesConVenta: 0 };
  const clientes = new Map<string, Set<string>>();
  filas.forEach((row) => {
    if (!periodos.has(row.periodo)) return;
    acc.pesos += row.importeNetoSinIva;
    if (row.fac > 0) {
      acc.unidades += row.fac;
      acc.pesosConUnidades += row.importeNetoSinIva;
    }
    if (!clientes.has(row.periodo)) clientes.set(row.periodo, new Set());
    clientes.get(row.periodo)!.add(claveCliente(row));
  });
  clientes.forEach((set) => {
    acc.clientesMes += set.size;
    acc.mesesConVenta += 1;
  });
  return acc;
}

function ventanas(periodos: string[], periodoHoy: string) {
  const transcurridos = periodos.filter((p) => p <= periodoHoy);
  return { transcurridos, actuales: new Set(transcurridos), anteriores: new Set(transcurridos.map(periodoAnioAnterior)) };
}

export type ComparativoUnidades = {
  serie: { mes: string; periodo: string; actual: number; anterior: number }[];
  unidades: Par;
  pesos: Par;
  /** Pesos por unidad, solo con los renglones que traen unidades. */
  precioUnidad: Par;
  /** % de la venta comparada (los dos ejercicios) que llegó sin unidades; null sin ventas. */
  porcentajeSinUnidades: number | null;
};

/** Unidades contra pesos de una zona ('' = todas), en los meses transcurridos del ejercicio. */
export function comparativoUnidades(rows: CommercialRow[], zona: string, periodos: string[], periodoHoy: string): ComparativoUnidades {
  const filas = rows.filter(deZona(zona));
  const { actuales, anteriores } = ventanas(periodos, periodoHoy);
  const unidadesPorPeriodo = new Map<string, number>();
  filas.forEach((row) => {
    if (row.fac > 0) unidadesPorPeriodo.set(row.periodo, (unidadesPorPeriodo.get(row.periodo) ?? 0) + row.fac);
  });
  const a = acumular(filas, actuales);
  const b = acumular(filas, anteriores);
  const pesosTotales = a.pesos + b.pesos;
  return {
    serie: periodos.map((periodo, i) => ({
      mes: MES_CORTO[i] ?? periodo,
      periodo,
      actual: unidadesPorPeriodo.get(periodo) ?? 0,
      anterior: unidadesPorPeriodo.get(periodoAnioAnterior(periodo)) ?? 0,
    })),
    unidades: par(a.unidades, b.unidades),
    pesos: par(a.pesos, b.pesos),
    precioUnidad: par(a.unidades ? a.pesosConUnidades / a.unidades : 0, b.unidades ? b.pesosConUnidades / b.unidades : 0),
    porcentajeSinUnidades: pesosTotales > 0 ? ((pesosTotales - a.pesosConUnidades - b.pesosConUnidades) / pesosTotales) * 100 : null,
  };
}

export type Descomposicion = {
  venta: Par;
  /** Clientes con compra por mes (promedio de los meses con venta). */
  clientes: Par;
  ventaPorCliente: Par;
  /** null si en alguno de los dos ejercicios no hay unidades. */
  unidadesPorCliente: Par | null;
  precioPorUnidad: Par | null;
};

/**
 * De dónde vino la variación: venta = clientes × unidades por cliente × precio
 * por unidad. Las tres variaciones multiplicadas dan la de la venta.
 */
export function descomposicionVariacion(rows: CommercialRow[], zona: string, periodos: string[], periodoHoy: string): Descomposicion {
  const filas = rows.filter(deZona(zona));
  const { actuales, anteriores } = ventanas(periodos, periodoHoy);
  const a = acumular(filas, actuales);
  const b = acumular(filas, anteriores);
  const porMes = (x: Acumulado) => (x.mesesConVenta ? x.clientesMes / x.mesesConVenta : 0);
  const porCliente = (valor: number, x: Acumulado) => (x.clientesMes ? valor / x.clientesMes : 0);
  const conUnidades = a.unidades > 0 && b.unidades > 0;
  return {
    venta: par(a.pesos, b.pesos),
    clientes: par(porMes(a), porMes(b)),
    ventaPorCliente: par(porCliente(a.pesos, a), porCliente(b.pesos, b)),
    unidadesPorCliente: conUnidades ? par(porCliente(a.unidades, a), porCliente(b.unidades, b)) : null,
    precioPorUnidad: conUnidades ? par(a.pesos / a.unidades, b.pesos / b.unidades) : null,
  };
}
