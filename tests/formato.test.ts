import { describe, expect, it } from 'vitest';
import { formatoMillones, formatoPesos, formatoPorcentaje, formatoVariacion } from '@/lib/formato';
import { etiquetaEjercicio, etiquetaPeriodo, mesDelEjercicio, periodosEjercicio } from '@/lib/ejercicio';

describe('formatos es-AR', () => {
  it('millones con un decimal, miles y pesos sin centavos', () => {
    // Espacios de no separación: el símbolo nunca queda solo en otro renglón.
    const n = (t: string) => t.replace(/\u00a0/g, ' ');
    expect(n(formatoMillones(11_900_000))).toBe('$ 11,9 M');
    expect(n(formatoMillones(845_400))).toBe('$ 845 mil');
    expect(n(formatoMillones(NaN))).toBe('$ 0');
    expect(n(formatoPesos(1_234_567.89))).toBe('$ 1.234.568');
    expect(n(formatoPorcentaje(98.44))).toBe('98,4 %');
    expect(n(formatoVariacion(12.34))).toBe('+12,3 %');
    expect(n(formatoVariacion(-4))).toBe('−4,0 %');
    expect(formatoPorcentaje(98.44)).toBe('98,4\u00a0%');
  });
});

describe('ejercicio julio–junio', () => {
  it('arma los 12 períodos y ubica el mes', () => {
    const periodos = periodosEjercicio('2026-12-07');
    expect(periodos[0]).toBe('2026-07');
    expect(periodos[11]).toBe('2027-06');
    expect(periodosEjercicio('2027-03-01')[0]).toBe('2026-07');
    expect(mesDelEjercicio('2026-12-07')).toBe(6);
    expect(mesDelEjercicio('2027-06-30')).toBe(12);
    expect(etiquetaEjercicio('2026-12-07')).toBe('2026–27');
    expect(etiquetaPeriodo('2026-12')).toBe('Diciembre 2026');
  });
});
