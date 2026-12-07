/**
 * Compatibilidad de fechas con SheetJS 0.18.5.
 *
 * Hasta diciembre de 2026 la app leía los Excel con `xlsx` 0.18.5. Esa
 * versión convertía las celdas de fecha calculando contra el 30/12/1899 en
 * hora local, y en Argentina la hora local de 1899 tenía un desfasaje de
 * 4:16:48 (hora media de Córdoba). Resultado: cada fecha leída quedaba 48
 * segundos corrida (ej. "2026-12-01T03:00:48.000Z" en vez de
 * "2026-12-01T03:00:00.000Z").
 *
 * Esa fecha forma parte de la clave de cada renglón del parte diario
 * (`importKey`, que en la base es `hash_unico`) y del hash de contenido del
 * archivo (`file_hash`). SheetJS 0.20 ya no tiene el desfasaje, así que sin
 * esta función el mismo archivo daría claves nuevas: dejaría de detectarse
 * como repetido y se duplicarían ventas en la base.
 *
 * Por eso se reconstruye exactamente lo que devolvía 0.18.5 (función
 * `numdate` de su código), a partir de la fecha que entrega la versión nueva.
 */
const BASE_1899 = new Date(1899, 11, 30, 0, 0, 0);
const REFERENCIA = new Date();
const DNTHRESH = BASE_1899.getTime() + (REFERENCIA.getTimezoneOffset() - BASE_1899.getTimezoneOffset()) * 60000;
const REF_OFFSET = REFERENCIA.getTimezoneOffset();
const MS_POR_DIA = 24 * 60 * 60 * 1000;

/** Número de serie de Excel de una fecha, según sus componentes locales (como la muestra Excel). */
function serieExcel(fecha: Date): number {
  const utc = Date.UTC(
    fecha.getFullYear(),
    fecha.getMonth(),
    fecha.getDate(),
    fecha.getHours(),
    fecha.getMinutes(),
    fecha.getSeconds(),
    fecha.getMilliseconds(),
  );
  return (utc - Date.UTC(1899, 11, 30)) / MS_POR_DIA;
}

/** Copia literal de `numdate` de SheetJS 0.18.5. */
function numdate018(serie: number): Date {
  const out = new Date();
  out.setTime(serie * MS_POR_DIA + DNTHRESH);
  if (out.getTimezoneOffset() !== REF_OFFSET) {
    out.setTime(out.getTime() + (out.getTimezoneOffset() - REF_OFFSET) * 60000);
  }
  return out;
}

/** Devuelve la fecha tal como la habría entregado SheetJS 0.18.5 para la misma celda. */
export function fechaComoSheetJS018(fecha: Date): Date {
  return numdate018(serieExcel(fecha));
}
