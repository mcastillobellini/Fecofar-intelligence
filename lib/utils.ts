import { partesFechaAR } from '@/lib/fechas';

export const formatCurrency = (value: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 }).format(value || 0);

export const formatNumber = (value: number) =>
  new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(value || 0);

export const formatPercent = (value: number) => `${value.toFixed(1)}%`;

/**
 * "YYYY-MM" de una fecha. Una fecha solo-día ("2026-12-01", como devuelve
 * la base) se toma como texto; un timestamp, en la hora de Argentina
 * (ver lib/fechas.ts). Devuelve '' si el texto no es una fecha.
 */
export const monthKey = (dateText: string) => {
  const partes = partesFechaAR(dateText);
  return partes ? `${partes.y}-${String(partes.m).padStart(2, '0')}` : '';
};

/** "YYYY-MM-DD" de una fecha, con la misma regla que monthKey. */
export const dayKey = (dateText: string) => {
  const partes = partesFechaAR(dateText);
  return partes ? `${partes.y}-${String(partes.m).padStart(2, '0')}-${String(partes.d).padStart(2, '0')}` : '';
};

export const toPeriodLabel = (dateText: string) => monthKey(dateText);

export const safeString = (value: unknown) => String(value ?? '').trim();

export const safeNumber = (value: unknown) => {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const normalized = String(value).replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const hashKey = (parts: Array<string | number>) => parts.map((item) => String(item).trim()).join('||');

export function fileHashLabel(hash: string) {
  return hash ? `${hash.slice(0, 8)}…${hash.slice(-6)}` : '';
}

/**
 * Hash corto (8 caracteres hex, FNV-1a de 32 bits) para condensar un
 * string largo en un identificador de tamaño fijo. Se usa para calcular
 * el "hash de contenido" de un archivo importado a partir de miles de
 * importKey concatenados — sin esto, guardar el string concatenado
 * completo en cada fila (en vez de un hash corto) puede consumir varios
 * GB de memoria en archivos con muchas filas.
 */
export function shortHash(input: string): string {
  let hash = 0x811c9dc5; // FNV-1a 32-bit offset basis
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193); // FNV prime
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
