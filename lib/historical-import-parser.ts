import * as XLSX from 'xlsx';
import { CommercialRow, HistoricalImportSummary, HistoricalImportWarning } from '@/lib/types';
import { hashKey, safeNumber, safeString, shortHash, monthKey } from '@/lib/utils';
import { fechaComoSheetJS018 } from '@/lib/sheetjs-fechas';

// --- Lectura de fechas ----------------------------------------------------
// Date() de JavaScript NO entiende nombres de mes en español, y además es
// peligroso: si el texto trae solo el mes ("Feb", "Feb-26", "Sept") lo
// interpreta con año 2001 por defecto, y si no lo reconoce ("Ene", "Abr",
// "Ago", "Dic") devuelve fecha inválida y la fila se descartaba en
// silencio. Por eso los meses se resuelven acá, con un mapeo explícito de
// nombres completos y abreviaturas en español.
const MESES_ES: Record<string, number> = {
  enero: 1, ene: 1, febrero: 2, feb: 2, marzo: 3, mar: 3, abril: 4, abr: 4, mayo: 5, may: 5, junio: 6, jun: 6,
  julio: 7, jul: 7, agosto: 8, ago: 8, septiembre: 9, setiembre: 9, sept: 9, sep: 9, set: 9,
  octubre: 10, oct: 10, noviembre: 11, nov: 11, diciembre: 12, dic: 12,
};

const ANIO_MIN_PLAUSIBLE = 2010;
const ANIO_MAX_PLAUSIBLE = 2100;

function esFechaPlausible(date: Date): boolean {
  const anio = date.getFullYear();
  return !Number.isNaN(date.getTime()) && anio >= ANIO_MIN_PLAUSIBLE && anio <= ANIO_MAX_PLAUSIBLE;
}

/** "2025-2026" (o "2025/26") -> { desde: 2025, hasta: 2026 }. El ejercicio fiscal va de julio a junio. */
function parseEjercicio(ejercicio?: string): { desde: number; hasta: number } | null {
  const match = /(\d{4})\s*[-/]\s*(\d{2,4})/.exec(ejercicio ?? '');
  if (!match) return null;
  const desde = Number(match[1]);
  const fin = Number(match[2]);
  const hasta = match[2].length === 2 ? Math.floor(desde / 100) * 100 + fin : fin;
  return { desde, hasta };
}

/**
 * Reconoce textos de mes en español: "Agosto 2025", "Agosto de 2025",
 * "Ago-25", "Ago/2025", "Sept." y también el mes solo ("Ago"), en cuyo
 * caso el año sale del ejercicio fiscal (julio-diciembre = primer año,
 * enero-junio = segundo año).
 * Devuelve: fecha ISO del día 1 del mes; null si el texto NO es un mes
 * (para que el llamador pruebe otros formatos); '' si es un mes pero no
 * se puede determinar el año (la fila se descarta y se cuenta como salteada).
 */
function parseMesEspanol(text: string, ejercicio?: string): string | null {
  const match = /^([a-záéíóúñ]+)\.?(?:\s*(?:de|[-/])?\s*(\d{4}|\d{2}))?$/i.exec(text.trim());
  if (!match) return null;
  const nombre = match[1]
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, ''); // saca acentos
  const mesNum = MESES_ES[nombre];
  if (!mesNum) return null;

  let anio: number;
  if (match[2]) {
    anio = match[2].length === 2 ? 2000 + Number(match[2]) : Number(match[2]);
  } else {
    const fiscal = parseEjercicio(ejercicio);
    if (!fiscal) return '';
    anio = mesNum >= 7 ? fiscal.desde : fiscal.hasta;
  }
  const fecha = new Date(anio, mesNum - 1, 1);
  return esFechaPlausible(fecha) ? fecha.toISOString() : '';
}

function normalizeFecha(value: unknown, ejercicio?: string): string {
  // Igual que en excel-parser.ts: se conserva la fecha exacta que entregaba
  // SheetJS 0.18.5 para que lo guardado en la base no cambie (ver lib/sheetjs-fechas.ts).
  if (value instanceof Date) return esFechaPlausible(value) ? fechaComoSheetJS018(value).toISOString() : '';
  if (typeof value === 'number') {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) {
      const fecha = new Date(parsed.y, parsed.m - 1, parsed.d);
      return esFechaPlausible(fecha) ? fecha.toISOString() : '';
    }
  }
  const text = safeString(value);
  const mesEspanol = parseMesEspanol(text, ejercicio);
  if (mesEspanol !== null) return mesEspanol;
  const date = new Date(text);
  return esFechaPlausible(date) ? date.toISOString() : '';
}

// Detección de columnas por palabras clave, no por posición ni por
// nombre exacto. Cubre variantes reales vistas en archivos de FECOFAR:
// "CLIENTE N°" vs "CLIENTE", "PROD. N°" vs "DETALLE",
// "UDS. FACT." vs "$ FACT.", etc.

function includesAny(header: string, keys: string[]): boolean {
  return keys.some((key) => header.includes(key));
}

type ColMap = {
  fecha: number;
  nroCliente: number;
  razonSocial: number;
  codigo: number;
  referencia: number;
  unidades: number;
  importe: number;
  zona: number;
  vendedor: number;
};

/**
 * Detecta las columnas relevantes en un encabezado, resolviendo
 * ambigüedades típicas (ej: "CLIENTE N°" y "CLIENTE" contienen ambas la
 * palabra "cliente", pero una es el número y otra la razón social).
 * Se asigna cada índice de columna una sola vez, en orden de
 * especificidad: primero las columnas con marcadores fuertes ($ / n° /
 * uds), y recién después las genéricas (cliente, producto).
 */
function detectColumns(headers: string[]): { cols: ColMap; isValid: boolean } {
  const used = new Set<number>();
  const take = (predicate: (h: string) => boolean): number => {
    const idx = headers.findIndex((h, i) => !used.has(i) && predicate(h));
    if (idx >= 0) used.add(idx);
    return idx;
  };

  // 1) Columnas con marcador fuerte e inequívoco
  const zona = take((h) => h.includes('zona'));
  const vendedor = take((h) => includesAny(h, ['vendedor', 'representante']));
  const importe = take((h) => includesAny(h, ['$', 'pesos', 'neto', 'importe', 'monto']));
  const unidades = take((h) => includesAny(h, ['uds', 'unid', 'cant']));
  const fecha = take((h) => includesAny(h, ['mes', 'fecha', 'periodo', 'período']));

  // 2) Cliente: primero la columna de NÚMERO (tiene "cliente" + marcador
  // numérico), luego la de nombre (tiene "cliente" a secas, o "razon social")
  const nroCliente = take(
    (h) =>
      (h.includes('cliente') && includesAny(h, ['n°', 'no', 'nro', 'numero', 'número', 'codigo', 'código', '#'])) ||
      includesAny(h, ['codigo cliente', 'código cliente', 'cod cliente']),
  );
  const razonSocial = take((h) => h.includes('cliente') || includesAny(h, ['razon social', 'razón social', 'nombre']));

  // 3) Producto: primero el CÓDIGO (tiene "prod" + marcador numérico),
  // luego la descripción ("detalle", "descripcion", o "producto" a secas)
  const codigo = take(
    (h) =>
      (includesAny(h, ['prod']) && includesAny(h, ['n°', 'no', 'nro', 'numero', 'número', 'codigo', 'código', '#'])) ||
      includesAny(h, ['codigo producto', 'código producto']),
  );
  const referencia = take((h) => includesAny(h, ['detalle', 'descripcion', 'descripción', 'producto']));

  const cols: ColMap = { fecha, nroCliente, razonSocial, codigo, referencia, unidades, importe, zona, vendedor };
  const isValid = cols.nroCliente >= 0 && cols.importe >= 0 && (cols.codigo >= 0 || cols.referencia >= 0) && cols.fecha >= 0;
  return { cols, isValid };
}

/** Extrae zona/vendedor de un nombre de archivo tipo "05_CONSUMO_NOVIEMBRE_25.xlsx" -> zona "05". */
export function guessZonaFromFileName(fileName: string): string {
  const match = /^(\d{1,3})[_\-\s]/.exec(fileName);
  return match ? match[1] : '';
}

export function parseHistoricalConsumptionWorkbook(
  file: File,
  workbook: XLSX.WorkBook,
  options?: { fileHash?: string; zonaFallback?: string; vendedorFallback?: string; ejercicioFiscal?: string },
): { rows: CommercialRow[]; summary: HistoricalImportSummary } {
  const importedAt = new Date().toISOString();
  // Hash temporal, solo para llenar el campo mientras se arman las
  // filas. Se pisa más abajo con el hash de contenido real, calculado a
  // partir de las filas ya parseadas — ver comentario junto a
  // "contentHash" al final de esta función.
  const tempFileHash = '';
  const allRows: CommercialRow[] = [];
  const sheetsSkipped: string[] = [];
  const warnings: HistoricalImportWarning[] = [];
  let sheetsProcessed = 0;
  let skipped = 0;

  workbook.SheetNames.forEach((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<Array<unknown>>(sheet, { header: 1, raw: true, defval: '' });
    if (!rawRows.length) {
      sheetsSkipped.push(sheetName);
      return;
    }

    const headers = (rawRows[0] || []).map((cell) => safeString(cell).toLowerCase());
    const { cols, isValid } = detectColumns(headers);
    if (!isValid) {
      sheetsSkipped.push(sheetName);
      return;
    }

    sheetsProcessed += 1;

    rawRows.slice(1).forEach((row) => {
      const nroCliente = safeString(row[cols.nroCliente]);
      if (!nroCliente) return;

      const razonSocial = cols.razonSocial >= 0 ? safeString(row[cols.razonSocial]) : '';
      const codigo = cols.codigo >= 0 ? safeString(row[cols.codigo]) : '';
      const referencia = cols.referencia >= 0 ? safeString(row[cols.referencia]) : codigo;
      const fac = cols.unidades >= 0 ? safeNumber(row[cols.unidades]) : 0;
      const importe = safeNumber(row[cols.importe]);
      const fecha = cols.fecha >= 0 ? normalizeFecha(row[cols.fecha], options?.ejercicioFiscal) : '';
      const zona = cols.zona >= 0 ? safeString(row[cols.zona]) : (options?.zonaFallback ?? '');
      const vendedor = cols.vendedor >= 0 ? safeString(row[cols.vendedor]) : (options?.vendedorFallback ?? '');

      if (!referencia && !codigo) return;
      if (!fecha) {
        skipped += 1;
        return;
      }

      const periodo = monthKey(fecha);
      const precioUnitario = fac > 0 ? importe / fac : 0;

      const commercialRow: CommercialRow = {
        // IMPORTANTE: igual que en excel-parser.ts, este identificador
        // (que termina siendo "hash_unico" en Supabase) se calcula SOLO
        // con datos de negocio — hoja, cliente, producto, período e
        // importe — sin incluir ningún hash derivado del archivo. Si se
        // incluyera el hash del archivo acá, el mismo consumo histórico
        // re-exportado con bytes distintos (aunque el contenido sea
        // idéntico) generaría un hash_unico distinto cada vez, y la
        // protección ON CONFLICT (hash_unico) dejaría de detectar
        // duplicados reales.
        // Los clientes "ALTA" (farmacias nuevas todavía sin número) comparten el
        // mismo "número": sin el nombre en la clave, ventas de farmacias
        // distintas con igual producto, mes e importe chocaban entre sí (y
        // entre zonas). Para números reales la clave NO cambia.
        importKey: hashKey([
          sheetName,
          /^\d+$/.test(nroCliente) ? nroCliente : `${nroCliente}:${razonSocial}`,
          codigo || referencia,
          periodo,
          importe,
        ]),
        fileHash: tempFileHash,
        sourceFile: file.name,
        importedAt,
        operationDate: fecha,
        periodo,
        pedidoSheet: sheetName,
        fecha,
        nroCliente,
        razonSocial,
        zona,
        fac,
        referencia,
        precioUnitario: Number(precioUnitario.toFixed(2)),
        precioTotalRenglon: importe,
        nroCtaDrog: '',
        descuentoDrogueria7: 0,
        importeNetoSinIva: importe,
        codigo,
        vendedor,
        origen: 'consumo_historico',
      };

      allRows.push(commercialRow);
    });
  });

  // Dos líneas con la MISMA hoja, cliente, producto, mes e importe no son
  // necesariamente un duplicado: pueden ser dos pedidos reales iguales del
  // mismo mes (en Z43 hay 70 así, ~$3,17 M). Antes se colapsaban en una sola
  // y se perdía esa venta. Ahora la 2ª, 3ª... aparición recibe un sufijo
  // "#2", "#3" en su clave: la primera conserva la clave de siempre (por lo
  // que lo ya cargado sigue siendo compatible) y volver a subir el mismo
  // archivo sigue dando exactamente las mismas claves.
  const seenKeys = new Map<string, number>();
  allRows.forEach((row) => {
    const n = (seenKeys.get(row.importKey) ?? 0) + 1;
    seenKeys.set(row.importKey, n);
    if (n > 1) row.importKey = `${row.importKey}||#${n}`;
  });
  const deduped = allRows;

  // Hash de CONTENIDO DE NEGOCIO: igual que en excel-parser.ts, se
  // calcula a partir de la lista ordenada de importKey de todas las
  // filas ya parseadas, en vez de los bytes crudos del archivo. Esto
  // reemplaza al viejo "fileHash" (que venía de hashear el archivo) como
  // identificador de "este consumo histórico ya fue cargado".
  const contentHash = shortHash([...deduped.map((row) => row.importKey)].sort().join('||'));
  const finalRows: CommercialRow[] = deduped.map((row) => ({ ...row, fileHash: contentHash }));

  const summary: HistoricalImportSummary = {
    fileName: file.name,
    fileHash: contentHash,
    periodLabel: finalRows[0]?.periodo ?? '',
    importedAt,
    operationDate: importedAt,
    loadMode: 'monthly',
    sheetsProcessed,
    rowsImported: finalRows.length,
    rowsSkipped: skipped,
    duplicateRows: allRows.length - finalRows.length,
    notes: options?.ejercicioFiscal ? `Ejercicio fiscal: ${options.ejercicioFiscal}` : undefined,
    sheetsSkipped,
    warnings,
  };

  return { rows: finalRows, summary };
}
