import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';

export const DIR_EJEMPLO = path.resolve(process.cwd(), 'public/datos-ejemplo');

export type Manifiesto = {
  partesDiarios: { archivo: string; zona: string; fechaCarga: string }[];
  historicos: { archivo: string; zona: string; ejercicio: string }[];
  base: string;
  precios: { archivo: string; categoria: 'estuchados' | 'hospitalarios'; periodo: string }[];
  objetivos: string;
  bajasManuales: { nroCliente: string; zona: string; motivo: string }[];
};

export function leerManifiesto(): Manifiesto {
  return JSON.parse(readFileSync(path.join(DIR_EJEMPLO, 'manifiesto.json'), 'utf8'));
}

export function leerObjetivos(): Record<string, number> {
  return JSON.parse(readFileSync(path.join(DIR_EJEMPLO, 'objetivos.json'), 'utf8'));
}

/** Lee un archivo del set de ejemplo con las mismas opciones que readWorkbook() en el navegador. */
export function cargarLibro(nombre: string): { file: File; workbook: XLSX.WorkBook } {
  const buf = readFileSync(path.join(DIR_EJEMPLO, nombre));
  const bytes = new Uint8Array(buf);
  const file = new File([bytes], nombre);
  const workbook = XLSX.read(bytes, { type: 'array', cellDates: true, raw: true });
  return { file, workbook };
}
