import * as XLSX from 'xlsx';
import { CommercialRow, ImportSummary, ClientBaseRow } from '@/lib/types';
import { hashKey, safeNumber, safeString, shortHash, toPeriodLabel } from '@/lib/utils';
import { fechaComoSheetJS018 } from '@/lib/sheetjs-fechas';
import { claveCliente, esProspecto, normalizarZona } from '@/lib/clientes';

const LEFT_BLOCK = { code: 0, fac: 1, referencia: 2, price: 4 };
const RIGHT_BLOCK = { code: 8, fac: 9, referencia: 10, price: 12 };

function normalizeDate(value: unknown): string {
  // Ver lib/sheetjs-fechas.ts: la fecha entra en importKey y tiene que
  // seguir saliendo igual que con SheetJS 0.18.5.
  if (value instanceof Date && !Number.isNaN(value.getTime())) return fechaComoSheetJS018(value).toISOString();
  if (typeof value === 'number') {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) return new Date(parsed.y, parsed.m - 1, parsed.d).toISOString();
  }
  const text = safeString(value);
  if (!text) return new Date().toISOString();
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function buildPriceMap(sheet: XLSX.WorkSheet | undefined): Map<string, number> {
  const priceMap = new Map<string, number>();
  if (!sheet) return priceMap;
  const rows = XLSX.utils.sheet_to_json<Array<unknown>>(sheet, { header: 1, raw: true, defval: '' });
  rows.forEach((row) => {
    const codigo = safeString(row[0]);
    const precio = safeNumber(row[3]);
    if (codigo && precio > 0) priceMap.set(codigo, precio);
  });
  return priceMap;
}

function extractHeaderValue(rows: Array<Array<unknown>>, cellRef: string): unknown {
  const match = /^([A-Z]+)(\d+)$/.exec(cellRef);
  if (!match) return '';
  const [, letters, rowNo] = match;
  const colIndex = XLSX.utils.decode_col(letters);
  const rowIndex = Number(rowNo) - 1;
  return rows[rowIndex]?.[colIndex] ?? '';
}

function isDetailRow(referencia: unknown, fac: unknown): boolean {
  const ref = safeString(referencia);
  return ref !== '' && safeNumber(fac) > 0;
}

function buildLine(
  rows: Array<Array<unknown>>,
  rowIndex: number,
  block: typeof LEFT_BLOCK,
  shared: {
    fileHash: string;
    fileName: string;
    importedAt: string;
    operationDate: string;
    periodLabel: string;
    sheetName: string;
    fecha: string;
    nroCliente: string;
    razonSocial: string;
    zona: string;
    nroCtaDrog: string;
    discountActive: boolean;
    priceMap: Map<string, number>;
  },
): CommercialRow | null {
  const row = rows[rowIndex] || [];
  const codigo = safeString(row[block.code]);
  const fac = safeNumber(row[block.fac]);
  const referencia = safeString(row[block.referencia]);

  if (!isDetailRow(referencia, fac)) return null;

  const explicitPrice = safeNumber(row[block.price]);
  const precioUnitario = explicitPrice || shared.priceMap.get(codigo) || 0;
  const precioTotalRenglon = precioUnitario * fac;
  const descuentoDrogueria7 = shared.discountActive ? precioTotalRenglon * 0.07 : 0;
  const importeNetoSinIva = precioTotalRenglon - descuentoDrogueria7;

  return {
    importKey: hashKey([shared.periodLabel, shared.sheetName, shared.nroCliente, codigo || referencia, fac, shared.fecha]),
    fileHash: shared.fileHash,
    sourceFile: shared.fileName,
    importedAt: shared.importedAt,
    operationDate: shared.operationDate,
    periodo: shared.periodLabel,
    pedidoSheet: shared.sheetName,
    fecha: shared.fecha,
    nroCliente: shared.nroCliente,
    razonSocial: shared.razonSocial,
    zona: shared.zona,
    fac,
    referencia,
    precioUnitario,
    precioTotalRenglon,
    nroCtaDrog: shared.nroCtaDrog,
    descuentoDrogueria7,
    importeNetoSinIva,
    codigo,
  };
}

export async function hashFile(file: File) {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function parseCommercialWorkbook(
  file: File,
  workbook: XLSX.WorkBook,
  options?: { operationDate?: string; notes?: string; loadMode?: 'daily' | 'monthly' },
) {
  const priceMap = buildPriceMap(workbook.Sheets['LP VIGENTE']);
  const pedidoSheets = workbook.SheetNames.filter((name) => /^PEDIDO\s+\d+/i.test(name));
  const importedAt = new Date().toISOString();
  const operationDate = options?.operationDate ? new Date(`${options.operationDate}T12:00:00`).toISOString() : importedAt;
  const loadMode = options?.loadMode ?? 'daily';
  const allRows: CommercialRow[] = [];
  let skipped = 0;

  const tempFileHash = '';

  pedidoSheets.forEach((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Array<unknown>>(sheet, { header: 1, raw: true, defval: '' });
    const fecha = normalizeDate(extractHeaderValue(rows, 'L7'));
    const periodLabel = toPeriodLabel(fecha);
    const nroCliente = safeString(extractHeaderValue(rows, 'A7'));
    const razonSocial = safeString(extractHeaderValue(rows, 'C7'));
    const zona = safeString(extractHeaderValue(rows, 'O7'));
    const nroCtaDrog = safeString(extractHeaderValue(rows, 'I13'));
    const shared = {
      fileHash: tempFileHash,
      fileName: file.name,
      importedAt,
      operationDate,
      periodLabel,
      sheetName,
      fecha,
      nroCliente,
      razonSocial,
      zona,
      nroCtaDrog,
      discountActive: nroCtaDrog !== '',
      priceMap,
    };

    rows.forEach((_, idx) => {
      if (idx < 22) return;
      const left = buildLine(rows, idx, LEFT_BLOCK, shared);
      const right = buildLine(rows, idx, RIGHT_BLOCK, shared);
      if (left) allRows.push(left);
      else if (safeString(rows[idx]?.[LEFT_BLOCK.referencia])) skipped += 1;
      if (right) allRows.push(right);
      else if (safeString(rows[idx]?.[RIGHT_BLOCK.referencia])) skipped += 1;
    });
  });

  const deduped = Array.from(new Map(allRows.map((row) => [row.importKey, row])).values());

  const contentHash = shortHash([...deduped.map((row) => row.importKey)].sort().join('||'));

  const finalRows: CommercialRow[] = deduped.map((row) => ({ ...row, fileHash: contentHash }));

  const summary: ImportSummary = {
    fileName: file.name,
    fileHash: contentHash,
    periodLabel: finalRows[0]?.periodo ?? '',
    importedAt,
    operationDate,
    loadMode,
    sheetsProcessed: pedidoSheets.length,
    rowsImported: finalRows.length,
    rowsSkipped: skipped,
    duplicateRows: allRows.length - finalRows.length,
    notes: options?.notes,
  };

  return { rows: finalRows, summary };
}

export function parseClientBaseWorkbook(file: File, workbook: XLSX.WorkBook): ClientBaseRow[] {
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Array<unknown>>(firstSheet, {
    header: 1,
    raw: true,
    defval: '',
  });

  if (!rawRows.length) return [];

  let headerRowIndex = rawRows.findIndex((row) =>
    row.some((cell) => {
      const text = safeString(cell).toLowerCase();
      return (
        text.includes('cliente') ||
        text.includes('razon') ||
        text.includes('zona')
      );
    })
  );

  if (headerRowIndex < 0) headerRowIndex = 0;

  const headers = (rawRows[headerRowIndex] || []).map((cell) =>
    safeString(cell).toLowerCase()
  );

  const used = new Set<number>();
  const take = (predicate: (h: string) => boolean): number => {
    const idx = headers.findIndex((h, i) => !used.has(i) && predicate(h));
    if (idx >= 0) used.add(idx);
    return idx;
  };
  const includesAny = (h: string, keys: string[]) => keys.some((k) => h.includes(k));
  const NUM_MARKERS = ['n°', 'nº', 'nro', 'numero', 'número', 'codigo', 'código', '#'];

  const nroIdx = take(
    (h) => (h.includes('cliente') && includesAny(h, NUM_MARKERS)) || (includesAny(h, NUM_MARKERS) && !h.includes('razon')),
  );

  const razonIdx = take((h) => h.includes('cliente') || includesAny(h, ['razon social', 'razón social', 'razon', 'nombre']));

  const vendedorIdx = take((h) => includesAny(h, ['vendedor', 'representante']));

  const domicilioIdx = take((h) => includesAny(h, ['domicilio', 'direccion', 'dirección']));

  const cpIdx = take((h) => includesAny(h, ['codigo postal', 'código postal', 'c.p.', 'cp']));

  const localidadIdx = take((h) => includesAny(h, ['localidad', 'ciudad']));

  const provinciaIdx = take((h) => h.includes('provincia') || h.includes('prov'));

  const telefonoIdx = take((h) => includesAny(h, ['telefono', 'teléfono', 'tel']));

  const cuitIdx = take((h) => h.includes('cuit'));

  const zonaIdx = take((h) => includesAny(h, ['zona', 'region', 'región']));

  const activoIdx = take((h) => includesAny(h, ['activo', 'estado', 'habilitado']));

  const zonaFromFileName = (() => {
    const match = /zona[_\s-]*?(\d{1,3})/i.exec(file.name);
    return match ? match[1] : '';
  })();

  const importedAt = new Date().toISOString();

  const rows = rawRows
    .slice(headerRowIndex + 1)
    .map((row) => {
      const nroCliente = safeString(row[nroIdx]);
      if (!nroCliente) return null;

      const activoRaw = safeString(
        row[activoIdx >= 0 ? activoIdx : -1]
      ).toLowerCase();

      const zona = zonaIdx >= 0 ? safeString(row[zonaIdx]) : zonaFromFileName;

      return {
        // Los prospectos "ALTA n" se repiten en cada zona: su id lleva la zona
        // para que no choquen. Los clientes reales conservan el id de siempre.
        id: esProspecto(nroCliente) ? hashKey([normalizarZona(zona), nroCliente, file.name]) : hashKey([nroCliente, file.name]),

        nroCliente,
        razonSocial: safeString(row[razonIdx]),

        domicilio: safeString(row[domicilioIdx]),
        codigoPostal: safeString(row[cpIdx]),

        localidad: safeString(row[localidadIdx]),
        provincia: safeString(row[provinciaIdx]),

        telefono: safeString(row[telefonoIdx]),
        cuit: safeString(row[cuitIdx]),

        zona,
        vendedor: vendedorIdx >= 0 ? safeString(row[vendedorIdx]) : undefined,

        activo:
          activoRaw === ''
            ? true
            : !['no', 'false', 'inactivo', '0'].includes(activoRaw),

        importedAt,
        sourceFile: file.name,

        manualState: undefined,
        manualReason: '',
        manualUpdatedAt: undefined,
      } as ClientBaseRow;
    })
    .filter((item): item is ClientBaseRow => item !== null);

  // Se deduplica por cliente: los reales por número y los prospectos por
  // zona + número (antes "ALTA 1" de una zona pisaba al de otra).
  return Array.from(
    new Map(rows.map((row) => [claveCliente(row), row])).values()
  );
}

export function readWorkbook(file: File): Promise<XLSX.WorkBook> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        const workbook = XLSX.read(data, { type: 'array', cellDates: true, raw: true });
        resolve(workbook);
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsArrayBuffer(file);
  });
}