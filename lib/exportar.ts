import Papa from 'papaparse';
import * as XLSX from 'xlsx';

/**
 * Descarga filas como CSV. Lleva BOM para que Excel abra bien las tildes;
 * el separador sigue siendo la coma, como en la exportación anterior.
 */
export function descargarCsv(nombre: string, filas: Record<string, string | number>[]) {
  // escapeFormulae: un texto del Excel subido que empiece con =, +, -, @ no se ejecuta como fórmula al abrir el CSV.
  const csv = Papa.unparse(filas, { escapeFormulae: true });
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nombre;
  link.click();
  URL.revokeObjectURL(url);
}

export type HojaExcel = { nombre: string; filas: Record<string, string | number | null>[] };

/** Nombre de hoja válido para Excel: sin \ / ? * [ ] :, hasta 31 caracteres y sin repetir. */
function nombreHoja(nombre: string, usados: Set<string>): string {
  const base = nombre.replace(/[\/?*[\]:]/g, '').slice(0, 31).trim() || 'Hoja';
  let candidato = base;
  for (let i = 2; usados.has(candidato); i += 1) candidato = `${base.slice(0, 28)} ${i}`;
  usados.add(candidato);
  return candidato;
}

/**
 * Libro de Excel con una hoja por tabla. Los textos se escriben como texto
 * (nunca como fórmula), así un "=…" que venga de un archivo subido no se ejecuta.
 */
export function libroExcel(hojas: HojaExcel[]): XLSX.WorkBook {
  const libro = XLSX.utils.book_new();
  const usados = new Set<string>();
  hojas.forEach((hoja) => {
    const filas = hoja.filas.length ? hoja.filas : [{ '': 'Sin datos' }];
    XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(filas), nombreHoja(hoja.nombre, usados));
  });
  return libro;
}

/** Descarga un .xlsx con una hoja por tabla. */
export function descargarExcel(nombre: string, hojas: HojaExcel[]) {
  XLSX.writeFile(libroExcel(hojas), nombre, { compression: true });
}
