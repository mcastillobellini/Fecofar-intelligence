/** Formatos es-AR de la interfaz: millones con un decimal en KPIs y pesos sin centavos en tablas. */

const conDecimales = (valor: number, decimales: number) =>
  valor.toLocaleString('es-AR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

/** 11.900.000 → "$ 11,9 M"; 845.000 → "$ 845 mil"; 900 → "$ 900". */
export function formatoMillones(valor: number): string {
  const v = Number.isFinite(valor) ? valor : 0;
  const signo = v < 0 ? '−' : '';
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `${signo}$ ${conDecimales(abs / 1_000_000, 1)} M`;
  if (abs >= 1_000) return `${signo}$ ${Math.round(abs / 1_000).toLocaleString('es-AR')} mil`;
  return `${signo}$ ${Math.round(abs).toLocaleString('es-AR')}`;
}

/** 1234567,89 → "$ 1.234.568". */
export function formatoPesos(valor: number): string {
  const v = Number.isFinite(valor) ? valor : 0;
  const signo = v < 0 ? '−' : '';
  return `${signo}$ ${Math.round(Math.abs(v)).toLocaleString('es-AR')}`;
}

/** 98.44 → "98,4 %". */
export function formatoPorcentaje(valor: number, decimales = 1): string {
  return `${conDecimales(Number.isFinite(valor) ? valor : 0, decimales)} %`;
}

/** Variación con signo: 12.3 → "+12,3 %", −4 → "−4,0 %". */
export function formatoVariacion(valor: number, decimales = 1): string {
  const v = Number.isFinite(valor) ? valor : 0;
  const signo = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${signo}${conDecimales(Math.abs(v), decimales)} %`;
}

/** Entero con separador de miles: 1287 → "1.287". */
export function formatoEntero(valor: number): string {
  return Math.round(Number.isFinite(valor) ? valor : 0).toLocaleString('es-AR');
}
