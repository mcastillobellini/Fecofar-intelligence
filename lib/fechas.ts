/**
 * Fechas en la hora de Argentina.
 *
 * Antes el código usaba `new Date(texto)` y `toISOString()` (UTC): una fecha
 * solo-día que viene de la base ("2026-12-01") se leía como medianoche UTC y
 * en Argentina caía en el día y el mes anterior, y "hoy" pasaba a ser mañana
 * después de las 21 h (hallazgo 3 de la auditoría).
 */
export const ZONA_HORARIA = 'America/Argentina/Buenos_Aires';

type Partes = { y: number; m: number; d: number };

const SOLO_DIA = /^(\d{4})-(\d{2})-(\d{2})$/;
const formateador = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const dos = (n: number) => String(n).padStart(2, '0');

function partesDeDate(date: Date): Partes {
  const partes = formateador.formatToParts(date);
  const valor = (tipo: string) => Number(partes.find((p) => p.type === tipo)?.value);
  return { y: valor('year'), m: valor('month'), d: valor('day') };
}

// Las filas comparten muchísimo las mismas fechas: se cachea la conversión.
const cache = new Map<string, Partes | null>();
const CACHE_MAX = 50_000;

/** Año, mes y día de una fecha en texto: solo-día se toma tal cual; un timestamp, en hora de Argentina. */
export function partesFechaAR(texto: string): Partes | null {
  const t = String(texto ?? '').trim();
  const enCache = cache.get(t);
  if (enCache !== undefined) return enCache;
  let resultado: Partes | null;
  const soloDia = SOLO_DIA.exec(t);
  if (soloDia) {
    resultado = { y: Number(soloDia[1]), m: Number(soloDia[2]), d: Number(soloDia[3]) };
  } else {
    const date = new Date(t);
    resultado = Number.isNaN(date.getTime()) ? null : partesDeDate(date);
  }
  if (cache.size >= CACHE_MAX) cache.clear();
  cache.set(t, resultado);
  return resultado;
}

/** "YYYY-MM-DD" de hoy en Argentina. */
export function hoyAR(ahora: Date = new Date()): string {
  const { y, m, d } = partesDeDate(ahora);
  return `${y}-${dos(m)}-${dos(d)}`;
}

/** "YYYY-MM" del mes en curso en Argentina. */
export function periodoAR(ahora: Date = new Date()): string {
  return hoyAR(ahora).slice(0, 7);
}

function esHabil(y: number, m: number, d: number): boolean {
  const dia = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dia !== 0 && dia !== 6;
}

function diasDelMes(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Días hábiles (lunes a viernes; todavía no descuenta los feriados) de un período "YYYY-MM". */
export function diasHabiles(periodo: string): number {
  const [y, m] = periodo.split('-').map(Number);
  let total = 0;
  for (let d = 1; d <= diasDelMes(y, m); d += 1) if (esHabil(y, m, d)) total += 1;
  return total;
}

/** Días hábiles de `periodo` transcurridos al día `hoy` ("YYYY-MM-DD"), incluido hoy si es hábil. */
export function diasHabilesTranscurridos(periodo: string, hoy: string): number {
  const periodoHoy = hoy.slice(0, 7);
  if (periodo < periodoHoy) return diasHabiles(periodo);
  if (periodo > periodoHoy) return 0;
  const [y, m, dHoy] = hoy.split('-').map(Number);
  let total = 0;
  for (let d = 1; d <= dHoy; d += 1) if (esHabil(y, m, d)) total += 1;
  return total;
}
