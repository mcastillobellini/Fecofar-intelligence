import { describe, expect, it } from 'vitest';
import { codigosDeGrupo, comparativoLinea, comparativoZona, GRUPOS_SEGUIMIENTO, TODOS_LOS_GRUPOS } from '@/lib/comparativos';
import { periodosEjercicio, periodoAnioAnterior } from '@/lib/ejercicio';
import { parseHistoricalConsumptionWorkbook, guessZonaFromFileName } from '@/lib/historical-import-parser';
import { parseListaPrecios } from '@/lib/precios';
import type { CommercialRow } from '@/lib/types';
import { cargarLibro, leerManifiesto } from './helpers/archivos';

const manifiesto = leerManifiesto();
const filas: CommercialRow[] = manifiesto.historicos.flatMap(({ archivo, ejercicio }) => {
  const { file, workbook } = cargarLibro(archivo);
  return parseHistoricalConsumptionWorkbook(file, workbook, { zonaFallback: guessZonaFromFileName(archivo), ejercicioFiscal: ejercicio }).rows;
});
const estuchados = parseListaPrecios(cargarLibro('LISTA_ESTUCHADOS_2026-12.xlsx').workbook, 'estuchados');
const precios = new Map(estuchados.map((p) => [p.codigo, p.precioDrogSinIva]));
const grupos = new Map(estuchados.filter((p) => p.grupoTerapeutico).map((p) => [p.codigo, p.grupoTerapeutico!]));
const periodos = periodosEjercicio('2026-12-07');
const suma = (f: CommercialRow[]) => f.reduce((acc, r) => acc + r.importeNetoSinIva, 0);

describe('comparativo por zona sobre el set de ejemplo', () => {
  it('suma por período del ejercicio actual y del anterior', () => {
    const c = comparativoZona(filas, '15', periodos, precios, '2026-12');
    const z15 = filas.filter((r) => r.zona === '15');
    expect(c.totalActual).toBeCloseTo(suma(z15.filter((r) => periodos.includes(r.periodo))));
    expect(c.totalAnterior).toBeCloseTo(suma(z15.filter((r) => periodos.map(periodoAnioAnterior).includes(r.periodo))));
    expect(c.mesesTranscurridos).toEqual(['Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']);
    expect(c.totalActualRevaluado).not.toBeNull();
  });

  it("'' es todas las zonas", () => {
    const todas = comparativoZona(filas, '', periodos, undefined, '2026-12');
    expect(todas.totalActual).toBeCloseTo(suma(filas.filter((r) => periodos.includes(r.periodo))));
    expect(todas.totalActualRevaluado).toBeNull();
  });
});

describe('comparativo por línea terapéutica', () => {
  it('las 4 líneas juntas suman lo mismo que cada una por separado', () => {
    const total = comparativoLinea(filas, codigosDeGrupo(grupos, TODOS_LOS_GRUPOS), '', periodos, precios, '2026-12');
    const porLinea = GRUPOS_SEGUIMIENTO.map((g) => comparativoLinea(filas, codigosDeGrupo(grupos, g), '', periodos, precios, '2026-12'));
    expect(total.totalActualComparable).toBeCloseTo(porLinea.reduce((acc, l) => acc + l.totalActualComparable, 0));
    expect(total.participacionActual!).toBeGreaterThan(0);
    expect(total.participacionActual!).toBeLessThan(100);
  });
});
