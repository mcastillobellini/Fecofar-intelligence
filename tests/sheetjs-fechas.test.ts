import { describe, expect, it } from 'vitest';
import { fechaComoSheetJS018 } from '@/lib/sheetjs-fechas';

describe('fechaComoSheetJS018 (hora de Argentina)', () => {
  it('reproduce el corrimiento de 48 segundos de SheetJS 0.18.5', () => {
    expect(fechaComoSheetJS018(new Date(2026, 11, 1)).toISOString()).toBe('2026-12-01T03:00:48.000Z');
    expect(fechaComoSheetJS018(new Date(2025, 6, 1)).toISOString()).toBe('2025-07-01T03:00:48.000Z');
  });

  it('no cambia el día ni el mes', () => {
    const d = fechaComoSheetJS018(new Date(2026, 0, 31));
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 0, 31]);
  });
});
