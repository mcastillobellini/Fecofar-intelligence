import type { ClientInactivityRow, CommercialRow } from '@/lib/types';
import { claveCliente } from '@/lib/clientes';
import { dayKey, safeString } from '@/lib/utils';

/** Lógica pura de Reportes: pestañas, filtros del detalle, niveles de inactividad y filas para CSV. */

export type PestanaReporte = 'zona' | 'lineas' | 'inactividad' | 'detalle' | 'alertas';

export const PESTANAS_REPORTE: { id: PestanaReporte; etiqueta: string }[] = [
  { id: 'zona', etiqueta: 'Zona vs. ejercicio anterior' },
  { id: 'lineas', etiqueta: 'Líneas terapéuticas' },
  { id: 'inactividad', etiqueta: 'Inactividad' },
  { id: 'detalle', etiqueta: 'Detalle de ventas' },
  { id: 'alertas', etiqueta: 'Alertas' },
];

export function pestanaValida(tab: string | null): PestanaReporte {
  return PESTANAS_REPORTE.some((p) => p.id === tab) ? (tab as PestanaReporte) : 'zona';
}

export type FiltrosDetalle = { q: string; periodo: string; zona: string; fechaCarga: string };

const normalizar = (texto: unknown) =>
  safeString(texto)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();

/**
 * Mismo filtro que tenía la tabla de DashboardClient (texto sin tildes sobre
 * número, razón social, referencia, zona, cuenta de droguería y FAC; período;
 * zona; fecha de carga). Lo nuevo es el orden: del pedido más nuevo al más viejo.
 */
export function filtrarDetalle(rows: CommercialRow[], f: FiltrosDetalle): CommercialRow[] {
  const q = normalizar(f.q);
  const zona = normalizar(f.zona);
  return rows
    .filter((row) => {
      const texto =
        !q ||
        [row.nroCliente, row.razonSocial, row.referencia, row.zona, row.nroCtaDrog, row.fac].some((campo) => normalizar(campo).includes(q));
      return (
        texto &&
        (!f.periodo || row.periodo === f.periodo) &&
        (!zona || normalizar(row.zona) === zona) &&
        (!f.fechaCarga || dayKey(row.operationDate) === f.fechaCarga)
      );
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.operationDate.localeCompare(a.operationDate));
}

/** Clientes distintos con la clave de cruce de siempre: los prospectos "ALTA n" de cada zona son clientes distintos (hallazgo 7). */
export const clientesDistintos = (rows: CommercialRow[]) => new Set(rows.map(claveCliente)).size;

export const totalNeto = (rows: CommercialRow[]) => rows.reduce((acc, row) => acc + row.importeNetoSinIva, 0);

export type NivelInactividad = 'critico' | 'alto' | 'atencion';

const NIVEL: Partial<Record<ClientInactivityRow['statusLevel'], NivelInactividad>> = {
  critical: 'critico',
  danger: 'alto',
  warning: 'atencion',
};

/** Crítico (6+ meses), alto (3–5) o atención (2). Las bajas y los activos no tienen nivel. */
export function nivelDe(row: ClientInactivityRow): NivelInactividad | null {
  return row.currentMonthInactive ? NIVEL[row.statusLevel] ?? null : null;
}

export function contarNiveles(inactivos: ClientInactivityRow[]): Record<NivelInactividad, number> {
  const cuenta = { critico: 0, alto: 0, atencion: 0 };
  inactivos.forEach((r) => {
    const n = nivelDe(r);
    if (n) cuenta[n] += 1;
  });
  return cuenta;
}

/** Los inactivos de un nivel, o de todos con ''. Conserva el orden de la analítica (más meses primero). */
export function inactivosDeNivel(inactivos: ClientInactivityRow[], nivel: NivelInactividad | ''): ClientInactivityRow[] {
  return inactivos.filter((r) => {
    const n = nivelDe(r);
    return n !== null && (!nivel || n === nivel);
  });
}

/** Columnas de exportCsv de DashboardClient, sin cambios. */
export function filasCsvDetalle(rows: CommercialRow[]): Record<string, string | number>[] {
  return rows.map((row) => ({
    'Fecha pedido': row.fecha.slice(0, 10),
    'Fecha carga': row.operationDate.slice(0, 10),
    Archivo: row.sourceFile,
    'Nro. Cliente': row.nroCliente,
    'Razón Social': row.razonSocial,
    Zona: row.zona,
    FAC: row.fac,
    Referencia: row.referencia,
    'Precio total por renglón': row.precioTotalRenglon,
    'N° CTA.DROG': row.nroCtaDrog,
    'Dcto. Droguería 7%': row.descuentoDrogueria7,
    'Importe neto sin IVA': row.importeNetoSinIva,
  }));
}

/** Columnas de exportInactiveCsv de DashboardClient, sin cambios: un estado por período al final. */
export function filasCsvInactivos(rows: ClientInactivityRow[], periodos: string[]): Record<string, string | number>[] {
  return rows.map((row) => {
    const base: Record<string, string | number> = {
      'Nro. Cliente': row.nroCliente,
      'Razón Social': row.razonSocial,
      Zona: row.zona,
      'Meses inactivos': row.inactiveMonths,
      'Meses consecutivos inactivos': row.consecutiveInactiveMonths,
      'Último mes activo': row.lastActivePeriod ?? '-',
      'Estado manual': row.manualState,
      'Motivo manual': row.manualReason || '-',
      'Aviso automático': row.autoNotice || '-',
    };
    periodos.forEach((p) => {
      base[p] = row.monthlyStatus[p] ?? 'sin datos';
    });
    return base;
  });
}

/** ['Jul', …, 'Dic'] → "jul–dic". */
export function rangoMeses(meses: string[]): string {
  if (meses.length === 0) return '';
  const primero = meses[0].toLowerCase();
  const ultimo = meses[meses.length - 1].toLowerCase();
  return meses.length === 1 ? primero : `${primero}–${ultimo}`;
}
