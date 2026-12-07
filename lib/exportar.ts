import Papa from 'papaparse';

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
