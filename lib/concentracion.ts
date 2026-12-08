import type { CommercialRow } from '@/lib/types';
import { claveCliente, normalizarZona } from '@/lib/clientes';
import { periodoAnioAnterior } from '@/lib/ejercicio';

/**
 * ¿Dónde está la venta y dónde el riesgo? Cuánto de la venta hacen los
 * primeros clientes, con la clasificación ABC de siempre: A hasta el 80 % de
 * la venta acumulada, B hasta el 95 % y C el resto.
 */

export type FilaConcentracion = {
  clave: string;
  nroCliente: string;
  razonSocial: string;
  zona: string;
  venta: number;
  /** % de la venta total. */
  participacion: number;
  /** % acumulado hasta este cliente inclusive. */
  acumulada: number;
  clase: 'A' | 'B' | 'C';
  ventaAnterior: number;
  variacion: number | null;
};

export type Concentracion = {
  filas: FilaConcentracion[];
  total: number;
  /** % de la venta de los 10 / 20 primeros clientes; null sin ventas. */
  top10: number | null;
  top20: number | null;
  /** Cuántos clientes hacen el 80 % de la venta (los de clase A). */
  clientesParaOchenta: number;
};

/** Concentración de la venta de una zona ('' = todas) en `periodos`, contra los mismos meses del año anterior. */
export function concentracionClientes(rows: CommercialRow[], zona: string, periodos: string[]): Concentracion {
  const z = normalizarZona(zona);
  const actuales = new Set(periodos);
  const anteriores = new Set(periodos.map(periodoAnioAnterior));
  const porCliente = new Map<string, { nroCliente: string; razonSocial: string; zona: string; periodo: string; venta: number; ventaAnterior: number }>();

  rows.forEach((row) => {
    if (zona !== '' && normalizarZona(row.zona) !== z) return;
    const enActual = actuales.has(row.periodo);
    if (!enActual && !anteriores.has(row.periodo)) return;
    const clave = claveCliente(row);
    const c = porCliente.get(clave) ?? { nroCliente: row.nroCliente, razonSocial: row.razonSocial, zona: row.zona, periodo: '', venta: 0, ventaAnterior: 0 };
    if (row.periodo >= c.periodo) {
      c.razonSocial = row.razonSocial || c.razonSocial;
      c.zona = row.zona;
      c.periodo = row.periodo;
    }
    if (enActual) c.venta += row.importeNetoSinIva;
    else c.ventaAnterior += row.importeNetoSinIva;
    porCliente.set(clave, c);
  });

  const ordenados = Array.from(porCliente.entries())
    .filter(([, c]) => c.venta > 0)
    .sort(([, a], [, b]) => b.venta - a.venta);
  const total = ordenados.reduce((acc, [, c]) => acc + c.venta, 0);

  let acumulada = 0;
  const filas = ordenados.map(([clave, c]): FilaConcentracion => {
    const participacion = (c.venta / total) * 100;
    const previa = acumulada;
    acumulada += participacion;
    return {
      clave,
      nroCliente: c.nroCliente,
      razonSocial: c.razonSocial,
      zona: c.zona,
      venta: c.venta,
      participacion,
      acumulada,
      clase: previa < 80 ? 'A' : previa < 95 ? 'B' : 'C',
      ventaAnterior: c.ventaAnterior,
      variacion: c.ventaAnterior > 0 ? (c.venta / c.ventaAnterior - 1) * 100 : null,
    };
  });

  const primeros = (n: number) => (total > 0 ? filas.slice(0, n).reduce((acc, f) => acc + f.participacion, 0) : null);
  return { filas, total, top10: primeros(10), top20: primeros(20), clientesParaOchenta: filas.filter((f) => f.clase === 'A').length };
}
