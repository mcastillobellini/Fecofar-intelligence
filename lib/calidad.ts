import type { ClientBaseRow, CommercialRow } from '@/lib/types';
import { claveCliente, normalizarZona } from '@/lib/clientes';
import { dayKey } from '@/lib/utils';

/**
 * ¿Los datos están completos? Todos los reportes valen lo que valen las
 * cargas: estos controles muestran lo que falta o no cruza.
 */

const esParteDiario = (row: CommercialRow) => row.origen !== 'consumo_historico';

/** historico: el mes de esa zona ya está en el consumo histórico, no necesita partes. */
export type EstadoDia = 'ok' | 'falta' | 'pendiente' | 'historico';

/** Días hábiles de `periodo` hasta `hoy` y, por zona, si llegó el parte diario de cada uno. Hoy, si falta, queda pendiente. */
export function controlPartes(rows: CommercialRow[], zonas: string[], periodo: string, hoy: string) {
  const [y, m] = periodo.split('-').map(Number);
  const ultimoDia = hoy.slice(0, 7) === periodo ? Number(hoy.slice(8, 10)) : new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dias: string[] = [];
  for (let d = 1; d <= ultimoDia; d += 1) {
    const semana = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (semana !== 0 && semana !== 6) dias.push(`${periodo}-${String(d).padStart(2, '0')}`);
  }
  const cargados = new Set<string>();
  const conHistorico = new Set<string>();
  rows.forEach((row) => {
    if (esParteDiario(row)) cargados.add(`${normalizarZona(row.zona)}|${dayKey(row.operationDate)}`);
    else if (row.periodo === periodo) conHistorico.add(normalizarZona(row.zona));
  });
  const filas = zonas.map((zona) => {
    const z = normalizarZona(zona);
    const historico = conHistorico.has(z);
    const estados: Record<string, EstadoDia> = {};
    let faltan = 0;
    dias.forEach((dia) => {
      const estado: EstadoDia = cargados.has(`${z}|${dia}`) ? 'ok' : historico ? 'historico' : dia === hoy ? 'pendiente' : 'falta';
      if (estado === 'falta') faltan += 1;
      estados[dia] = estado;
    });
    return { zona, estados, faltan, historico };
  });
  return { dias, filas, faltantes: filas.reduce((acc, f) => acc + f.faltan, 0) };
}

const enVentana = (periodos: string[]) => {
  const set = new Set(periodos);
  return (row: CommercialRow) => set.has(row.periodo);
};

/**
 * Productos vendidos en `periodos` que no están en la lista vigente: la
 * revaluación a precios vigentes usa para ellos el importe original y el
 * reporte de líneas no los ve.
 */
export function productosSinPrecio(rows: CommercialRow[], precios: Map<string, number>, periodos: string[]) {
  const filas = rows.filter(enVentana(periodos));
  const total = filas.reduce((acc, row) => acc + row.importeNetoSinIva, 0);
  const porProducto = new Map<string, { codigo: string; referencia: string; venta: number; renglones: number }>();
  filas.forEach((row) => {
    if (row.codigo && precios.has(row.codigo)) return;
    const clave = row.codigo || row.referencia;
    const p = porProducto.get(clave) ?? { codigo: row.codigo ?? '', referencia: row.referencia, venta: 0, renglones: 0 };
    p.venta += row.importeNetoSinIva;
    p.renglones += 1;
    porProducto.set(clave, p);
  });
  const productos = Array.from(porProducto.values()).sort((a, b) => b.venta - a.venta || a.referencia.localeCompare(b.referencia));
  const venta = productos.reduce((acc, p) => acc + p.venta, 0);
  return { sinLista: precios.size === 0, productos, venta, porcentaje: total > 0 ? (venta / total) * 100 : 0 };
}

/** Quién compró en `periodos` y no está en la base de clientes (por la clave de siempre). */
export function clientesFueraDeBase(rows: CommercialRow[], clientBase: ClientBaseRow[], periodos: string[]) {
  const enBase = new Set(clientBase.map(claveCliente));
  const fuera = new Map<string, { clave: string; nroCliente: string; razonSocial: string; zona: string; venta: number; ultimaCompra: string }>();
  rows.filter(enVentana(periodos)).forEach((row) => {
    const clave = claveCliente(row);
    if (enBase.has(clave)) return;
    const c = fuera.get(clave) ?? { clave, nroCliente: row.nroCliente, razonSocial: row.razonSocial, zona: row.zona, venta: 0, ultimaCompra: '' };
    c.venta += row.importeNetoSinIva;
    if (row.periodo > c.ultimaCompra) c.ultimaCompra = row.periodo;
    fuera.set(clave, c);
  });
  return { sinBase: clientBase.length === 0, clientes: Array.from(fuera.values()).sort((a, b) => b.venta - a.venta) };
}

/** Renglones con venta y sin unidades (un histórico sin la columna "UDS. FACT."): no entran al análisis en unidades. */
export function renglonesSinUnidades(rows: CommercialRow[], periodos: string[]) {
  const filas = rows.filter(enVentana(periodos));
  const total = filas.reduce((acc, row) => acc + row.importeNetoSinIva, 0);
  const sin = filas.filter((row) => row.fac <= 0 && row.importeNetoSinIva !== 0);
  const venta = sin.reduce((acc, row) => acc + row.importeNetoSinIva, 0);
  return { renglones: sin.length, venta, porcentaje: total > 0 ? (venta / total) * 100 : 0 };
}

/** Renglones sin zona: no aparecen en ningún reporte por zona. */
export function ventasSinZona(rows: CommercialRow[], periodos: string[]) {
  const sin = rows.filter(enVentana(periodos)).filter((row) => !row.zona?.trim());
  return { renglones: sin.length, venta: sin.reduce((acc, row) => acc + row.importeNetoSinIva, 0) };
}
