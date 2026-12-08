import type { CommercialRow } from '@/lib/types';
import { claveCliente, normalizarZona } from '@/lib/clientes';
import { periodoAnioAnterior, sumarMeses } from '@/lib/ejercicio';

/**
 * ¿Qué le falta comprar a cada cliente? Líneas terapéuticas por zona, huecos
 * de surtido por cliente, ranking de productos y productos que un cliente
 * compraba siempre y dejó. Las líneas salen de la lista de Estuchados más
 * reciente (código → línea), como en el reporte de líneas.
 */

const claveProducto = (row: CommercialRow) => row.codigo || row.referencia;

const deZona = (zona: string) => {
  const z = normalizarZona(zona);
  return (row: CommercialRow) => zona === '' || normalizarZona(row.zona) === z;
};

export type CeldaLinea = {
  linea: string;
  venta: number;
  /** % de la venta total de la zona (todos los productos). */
  participacion: number | null;
  /** Participación de la zona sobre la participación de la empresa × 100: 100 = igual al promedio. */
  indice: number | null;
};

export type FilaZonaLinea = { zona: string; total: number; celdas: CeldaLinea[] };

/** Participación de cada línea en cada zona, en `periodos`, y su índice contra el total de las zonas. */
export function zonaPorLinea(rows: CommercialRow[], grupos: Map<string, string>, zonas: string[], periodos: string[]) {
  const ventana = new Set(periodos);
  const normalizadas = new Map(zonas.map((z) => [normalizarZona(z), z]));
  const porZona = new Map<string, { total: number; lineas: Map<string, number> }>();
  const totalLineas = new Map<string, number>();
  let totalGeneral = 0;

  rows.forEach((row) => {
    if (!ventana.has(row.periodo)) return;
    const zona = normalizadas.get(normalizarZona(row.zona));
    if (zona === undefined) return;
    const z = porZona.get(zona) ?? { total: 0, lineas: new Map<string, number>() };
    z.total += row.importeNetoSinIva;
    totalGeneral += row.importeNetoSinIva;
    const linea = row.codigo ? grupos.get(row.codigo) : undefined;
    if (linea) {
      z.lineas.set(linea, (z.lineas.get(linea) ?? 0) + row.importeNetoSinIva);
      totalLineas.set(linea, (totalLineas.get(linea) ?? 0) + row.importeNetoSinIva);
    }
    porZona.set(zona, z);
  });

  const lineas = Array.from(totalLineas.entries())
    .sort(([, a], [, b]) => b - a)
    .map(([l]) => l);
  const participacionTotal = (linea: string) => (totalGeneral > 0 ? ((totalLineas.get(linea) ?? 0) / totalGeneral) * 100 : null);

  const fila = (zona: string, total: number, ventas: Map<string, number>): FilaZonaLinea => ({
    zona,
    total,
    celdas: lineas.map((linea) => {
      const venta = ventas.get(linea) ?? 0;
      const participacion = total > 0 ? (venta / total) * 100 : null;
      const deTodas = participacionTotal(linea);
      return { linea, venta, participacion, indice: participacion !== null && deTodas ? (participacion / deTodas) * 100 : null };
    }),
  });

  return {
    lineas,
    filas: zonas.map((zona) => {
      const z = porZona.get(zona);
      return fila(zona, z?.total ?? 0, z?.lineas ?? new Map());
    }),
    total: fila('', totalGeneral, totalLineas),
  };
}

export type Hueco = { clave: string; nroCliente: string; razonSocial: string; zona: string; venta: number; compra: string[]; faltan: string[] };

/**
 * Clientes con compras en `periodos` a los que les falta alguna de `lineas`,
 * de mayor a menor venta: la lista para que el vendedor ofrezca lo que falta.
 */
export function huecosDeSurtido(rows: CommercialRow[], grupos: Map<string, string>, lineas: string[], periodos: string[], zona = ''): Hueco[] {
  const ventana = new Set(periodos);
  const porCliente = new Map<string, { row: CommercialRow; venta: number; lineas: Set<string> }>();
  rows.filter(deZona(zona)).forEach((row) => {
    if (!ventana.has(row.periodo)) return;
    const clave = claveCliente(row);
    const c = porCliente.get(clave) ?? { row, venta: 0, lineas: new Set<string>() };
    if (row.periodo >= c.row.periodo) c.row = row;
    c.venta += row.importeNetoSinIva;
    const linea = row.codigo ? grupos.get(row.codigo) : undefined;
    if (linea) c.lineas.add(linea);
    porCliente.set(clave, c);
  });
  return Array.from(porCliente.entries())
    .map(([clave, c]) => ({
      clave,
      nroCliente: c.row.nroCliente,
      razonSocial: c.row.razonSocial,
      zona: c.row.zona,
      venta: c.venta,
      compra: lineas.filter((l) => c.lineas.has(l)),
      faltan: lineas.filter((l) => !c.lineas.has(l)),
    }))
    .filter((h) => h.faltan.length > 0)
    .sort((a, b) => b.venta - a.venta || a.razonSocial.localeCompare(b.razonSocial));
}

export type FilaProducto = {
  codigo: string;
  referencia: string;
  linea?: string;
  unidades: number;
  unidadesAnterior: number;
  variacionUnidades: number | null;
  venta: number;
  ventaAnterior: number;
  variacionVenta: number | null;
  /** Clientes distintos que lo compraron en `periodos`. */
  clientes: number;
  /** Con todas las zonas: zonas de `zonas` donde no se vendió en `periodos`. */
  zonasSinVenta: string[];
};

const variacion = (actual: number, anterior: number) => (anterior > 0 ? (actual / anterior - 1) * 100 : null);

/** Productos de mayor a menor venta en `periodos`, contra los mismos meses del año anterior. */
export function rankingProductos(rows: CommercialRow[], grupos: Map<string, string>, zonas: string[], periodos: string[], zona = ''): FilaProducto[] {
  const actuales = new Set(periodos);
  const anteriores = new Set(periodos.map(periodoAnioAnterior));
  const porProducto = new Map<string, { codigo: string; referencia: string; periodo: string; unidades: number; unidadesAnterior: number; venta: number; ventaAnterior: number; clientes: Set<string>; zonas: Set<string> }>();
  rows.filter(deZona(zona)).forEach((row) => {
    const enActual = actuales.has(row.periodo);
    if (!enActual && !anteriores.has(row.periodo)) return;
    const clave = claveProducto(row);
    if (!clave) return;
    const p = porProducto.get(clave) ?? { codigo: row.codigo ?? '', referencia: row.referencia, periodo: '', unidades: 0, unidadesAnterior: 0, venta: 0, ventaAnterior: 0, clientes: new Set<string>(), zonas: new Set<string>() };
    if (row.periodo >= p.periodo) {
      p.referencia = row.referencia || p.referencia;
      p.periodo = row.periodo;
    }
    if (enActual) {
      p.unidades += Math.max(0, row.fac);
      p.venta += row.importeNetoSinIva;
      p.clientes.add(claveCliente(row));
      p.zonas.add(normalizarZona(row.zona));
    } else {
      p.unidadesAnterior += Math.max(0, row.fac);
      p.ventaAnterior += row.importeNetoSinIva;
    }
    porProducto.set(clave, p);
  });
  return Array.from(porProducto.entries())
    .map(([clave, p]) => ({
      codigo: p.codigo || clave,
      referencia: p.referencia,
      linea: p.codigo ? grupos.get(p.codigo) : undefined,
      unidades: p.unidades,
      unidadesAnterior: p.unidadesAnterior,
      variacionUnidades: variacion(p.unidades, p.unidadesAnterior),
      venta: p.venta,
      ventaAnterior: p.ventaAnterior,
      variacionVenta: variacion(p.venta, p.ventaAnterior),
      clientes: p.clientes.size,
      zonasSinVenta: zona === '' && p.venta > 0 ? zonas.filter((z) => !p.zonas.has(normalizarZona(z))) : [],
    }))
    .sort((a, b) => b.venta - a.venta || b.ventaAnterior - a.ventaAnterior);
}

export type ProductoAbandonado = {
  clave: string;
  nroCliente: string;
  razonSocial: string;
  zona: string;
  codigo: string;
  referencia: string;
  /** En cuántos de los 6 meses del hábito lo compró. */
  mesesConCompra: number;
  ultimaCompra: string;
  /** Venta promedio del producto en los meses en que lo compró. */
  ventaMensual: number;
};

/** Meses que tiene que haberlo comprado, de los 6 de la ventana, para que cuente como hábito. */
export const MESES_HABITO = 4;

/**
 * Productos que el cliente compraba siempre (al menos 4 de 6 meses) y no
 * compró en los 2 últimos meses cerrados, aunque siguió comprando otras
 * cosas. Si dejó de comprar todo, ya lo cubre el control de inactividad.
 */
export function productosAbandonados(rows: CommercialRow[], periodoHoy: string, zona = ''): ProductoAbandonado[] {
  const recientes = new Set([sumarMeses(periodoHoy, -2), sumarMeses(periodoHoy, -1)]);
  const habito = new Set(Array.from({ length: 6 }, (_, i) => sumarMeses(periodoHoy, -8 + i)));
  const activos = new Set<string>();
  const pares = new Map<string, { row: CommercialRow; meses: Set<string>; venta: number; reciente: boolean; ultima: string }>();

  rows.filter(deZona(zona)).forEach((row) => {
    const cliente = claveCliente(row);
    const enReciente = recientes.has(row.periodo) || row.periodo === periodoHoy;
    if (recientes.has(row.periodo)) activos.add(cliente);
    if (!enReciente && !habito.has(row.periodo)) return;
    const producto = claveProducto(row);
    if (!producto) return;
    const clave = `${cliente}##${producto}`;
    const p = pares.get(clave) ?? { row, meses: new Set<string>(), venta: 0, reciente: false, ultima: '' };
    if (enReciente) p.reciente = true;
    else {
      p.meses.add(row.periodo);
      p.venta += row.importeNetoSinIva;
      if (row.periodo >= p.ultima) {
        p.ultima = row.periodo;
        p.row = row;
      }
    }
    pares.set(clave, p);
  });

  return Array.from(pares.entries())
    .filter(([clave, p]) => !p.reciente && p.meses.size >= MESES_HABITO && activos.has(clave.split('##')[0]))
    .map(([clave, p]) => ({
      clave,
      nroCliente: p.row.nroCliente,
      razonSocial: p.row.razonSocial,
      zona: p.row.zona,
      codigo: p.row.codigo ?? '',
      referencia: p.row.referencia,
      mesesConCompra: p.meses.size,
      ultimaCompra: p.ultima,
      ventaMensual: p.venta / p.meses.size,
    }))
    .sort((a, b) => b.ventaMensual - a.ventaMensual);
}
