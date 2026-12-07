import type { CommercialRow, ImportSummary } from '@/lib/types';
import { ordenarZonas } from '@/lib/ejercicio';
import { dayKey } from '@/lib/utils';

export const SIN_ZONA = 'Sin zona';

/**
 * Historial agrupado por zona, como lo armaba DashboardClient: la zona de un
 * archivo es la de su primera fila; sin filas, "Sin zona". Dentro de cada
 * zona, la carga más nueva primero.
 */
export function cargasPorZona(imports: ImportSummary[], rows: CommercialRow[]): [string, ImportSummary[]][] {
  const zonaDeArchivo = new Map<string, string>();
  rows.forEach((r) => {
    if (!zonaDeArchivo.has(r.fileHash) && r.zona) zonaDeArchivo.set(r.fileHash, r.zona);
  });
  const grupos = new Map<string, ImportSummary[]>();
  imports.forEach((item) => {
    const zona = zonaDeArchivo.get(item.fileHash) ?? SIN_ZONA;
    if (!grupos.has(zona)) grupos.set(zona, []);
    grupos.get(zona)!.push(item);
  });
  grupos.forEach((lista) => lista.sort((a, b) => b.operationDate.localeCompare(a.operationDate) || b.importedAt.localeCompare(a.importedAt)));
  return Array.from(grupos.entries()).sort(([a], [b]) => (a === SIN_ZONA ? 1 : b === SIN_ZONA ? -1 : ordenarZonas(a, b)));
}

export type ResumenDia = { archivos: number; renglones: number; neto: number; zonas: string[] };

/** "Archivos del día" y "Neto del día" de la página anterior, más las zonas que tienen parte ese día. */
export function resumenDia(imports: ImportSummary[], rows: CommercialRow[], fecha: string): ResumenDia {
  const delDia = rows.filter((r) => dayKey(r.operationDate) === fecha);
  return {
    archivos: imports.filter((i) => dayKey(i.operationDate) === fecha).length,
    renglones: delDia.length,
    neto: delDia.reduce((acc, r) => acc + r.importeNetoSinIva, 0),
    zonas: Array.from(new Set(delDia.map((r) => r.zona).filter(Boolean))).sort(ordenarZonas),
  };
}

export type PuntoDia = { fecha: string; dia: number; neto: number; archivos: number };

/** Neto y archivos por fecha de carga, un punto por cada día del mes (los días sin carga en cero). */
export function diasDelMes(rows: CommercialRow[], periodo: string): PuntoDia[] {
  const [y, m] = periodo.split('-').map(Number);
  const cantidad = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const porDia = new Map<string, { neto: number; archivos: Set<string> }>();
  rows.forEach((r) => {
    const fecha = dayKey(r.operationDate);
    if (!fecha.startsWith(periodo)) return;
    if (!porDia.has(fecha)) porDia.set(fecha, { neto: 0, archivos: new Set() });
    const d = porDia.get(fecha)!;
    d.neto += r.importeNetoSinIva;
    d.archivos.add(r.fileHash);
  });
  return Array.from({ length: cantidad }, (_, i) => {
    const fecha = `${periodo}-${String(i + 1).padStart(2, '0')}`;
    const d = porDia.get(fecha);
    return { fecha, dia: i + 1, neto: d?.neto ?? 0, archivos: d?.archivos.size ?? 0 };
  });
}
