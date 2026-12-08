/** Ejercicio fiscal FECOFAR (julio a junio), zonas y nombres de meses. */

export const ZONAS = ['15', '16', '17', '36', '39', '43'];

export const MES_CORTO = ['Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun'];

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const capitalizar = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Los 12 períodos "YYYY-MM" del ejercicio que contiene `hoy` ("YYYY-MM-DD" o "YYYY-MM"). */
export function periodosEjercicio(hoy: string): string[] {
  const [y, m] = hoy.split('-').map(Number);
  const inicio = m >= 7 ? y : y - 1;
  return Array.from({ length: 12 }, (_, i) => {
    const mes = ((6 + i) % 12) + 1;
    const anio = i < 6 ? inicio : inicio + 1;
    return `${anio}-${String(mes).padStart(2, '0')}`;
  });
}

/** "2026-12" → "Diciembre 2026". */
export function etiquetaPeriodo(periodo: string): string {
  const [y, m] = periodo.split('-');
  return `${capitalizar(MESES[Number(m) - 1] ?? m)} ${y}`;
}

/** "2026-12" → "diciembre". */
export function nombreMes(periodo: string): string {
  return MESES[Number(periodo.split('-')[1]) - 1] ?? periodo;
}

/** "2026-12" → "dic". */
export function mesCorto(periodo: string): string {
  return MESES_CORTOS[Number(periodo.split('-')[1]) - 1] ?? periodo;
}

/** "2026-08" → "2025-08": mismo mes, un año antes. */
export function periodoAnioAnterior(periodo: string): string {
  const [anio, mes] = periodo.split('-');
  return `${Number(anio) - 1}-${mes}`;
}

/** "2026-01" + (−1) → "2025-12": corre un período n meses. */
export function sumarMeses(periodo: string, n: number): string {
  const [anio, mes] = periodo.split('-').map(Number);
  const total = anio * 12 + (mes - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Número de mes dentro del ejercicio (julio = 1 … junio = 12). */
export function mesDelEjercicio(hoy: string): number {
  const m = Number(hoy.split('-')[1]);
  return m >= 7 ? m - 6 : m + 6;
}

/** "2026–27" para el ejercicio que contiene `hoy`. */
export function etiquetaEjercicio(hoy: string): string {
  const [primero] = periodosEjercicio(hoy);
  const desde = Number(primero.slice(0, 4));
  return `${desde}–${String(desde + 1).slice(2)}`;
}

/** Orden de zonas: numérico cuando se puede. */
export function ordenarZonas(a: string, b: string): number {
  const na = Number(a);
  const nb = Number(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  return a.localeCompare(b);
}

/** "2026-12-07" → "lunes 7 de diciembre". */
export function fechaLarga(dia: string): string {
  const [y, m, d] = dia.split('-').map(Number);
  const nombreDia = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${nombreDia} ${d} de ${MESES[m - 1]}`;
}

/** "2026-12-07" → "7/12". */
export function fechaCorta(dia: string): string {
  const [, m, d] = dia.split('-').map(Number);
  return `${d}/${m}`;
}
