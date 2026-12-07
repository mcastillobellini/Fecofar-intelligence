import { describe, expect, it } from 'vitest';
import { cargasPorZona, diasDelMes, resumenDia } from '@/components/cargas/modelo';
import type { CommercialRow, ImportSummary } from '@/lib/types';

const carga = (fileHash: string, operationDate: string, over: Partial<ImportSummary> = {}): ImportSummary => ({
  fileName: `${fileHash}.xlsx`,
  fileHash,
  periodLabel: operationDate.slice(0, 7),
  importedAt: `${operationDate}T12:00:00.000Z`,
  operationDate,
  loadMode: 'daily',
  sheetsProcessed: 1,
  rowsImported: 10,
  rowsSkipped: 0,
  duplicateRows: 0,
  ...over,
});

const fila = (fileHash: string, zona: string, operationDate: string, neto: number): CommercialRow => ({
  importKey: `${fileHash}-${neto}-${Math.random()}`,
  fileHash,
  sourceFile: `${fileHash}.xlsx`,
  importedAt: operationDate,
  operationDate,
  periodo: operationDate.slice(0, 7),
  pedidoSheet: 'PEDIDO 1',
  fecha: operationDate,
  nroCliente: '1',
  razonSocial: 'FARMACIA',
  zona,
  fac: 1,
  referencia: 'X',
  precioUnitario: neto,
  precioTotalRenglon: neto,
  nroCtaDrog: '',
  descuentoDrogueria7: 0,
  importeNetoSinIva: neto,
});

describe('historial de cargas por zona', () => {
  const imports = [carga('a', '2026-12-05'), carga('b', '2026-12-07'), carga('c', '2026-12-06'), carga('d', '2026-12-07')];
  const rows = [fila('a', '16', '2026-12-05', 10), fila('b', '16', '2026-12-07', 20), fila('c', '15', '2026-12-06', 5)];

  it('agrupa por la zona de las filas del archivo, ordena zonas y deja "Sin zona" al final', () => {
    const grupos = cargasPorZona(imports, rows);
    expect(grupos.map(([zona]) => zona)).toEqual(['15', '16', 'Sin zona']);
  });

  it('dentro de cada zona, la carga más nueva primero', () => {
    const grupos = new Map(cargasPorZona(imports, rows));
    expect(grupos.get('16')!.map((c) => c.fileHash)).toEqual(['b', 'a']);
  });
});

describe('resumen de un día de carga', () => {
  const imports = [carga('a', '2026-12-07'), carga('b', '2026-12-07'), carga('c', '2026-12-06')];
  const rows = [fila('a', '15', '2026-12-07', 100), fila('a', '15', '2026-12-07', 50), fila('b', '39', '2026-12-07', 25), fila('c', '16', '2026-12-06', 999)];

  it('cuenta archivos, renglones, neto y zonas con parte de ese día', () => {
    expect(resumenDia(imports, rows, '2026-12-07')).toEqual({ archivos: 2, renglones: 3, neto: 175, zonas: ['15', '39'] });
  });

  it('un día sin cargas da todo en cero', () => {
    expect(resumenDia(imports, rows, '2026-12-01')).toEqual({ archivos: 0, renglones: 0, neto: 0, zonas: [] });
  });
});

describe('días del mes', () => {
  it('devuelve un punto por día del mes, con cero en los días sin carga', () => {
    const rows = [fila('a', '15', '2026-11-03', 40), fila('b', '15', '2026-11-03', 60), fila('c', '16', '2026-11-30', 7)];
    const dias = diasDelMes(rows, '2026-11');
    expect(dias).toHaveLength(30);
    expect(dias[2]).toEqual({ fecha: '2026-11-03', dia: 3, neto: 100, archivos: 2 });
    expect(dias[0].neto).toBe(0);
    expect(dias[29]).toEqual({ fecha: '2026-11-30', dia: 30, neto: 7, archivos: 1 });
  });
});
