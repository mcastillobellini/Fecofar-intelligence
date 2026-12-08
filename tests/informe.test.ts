import { describe, expect, it } from 'vitest';
import { informeMes } from '@/lib/informe';
import { libroExcel } from '@/lib/exportar';
import { cliente, venta } from './helpers/filas';

describe('informeMes', () => {
  const rows = [
    venta({ nroCliente: 'A', periodo: '2026-11', operationDate: '2026-11-10', fac: 4, importeNetoSinIva: 400, codigo: '1201' }),
    venta({ nroCliente: 'B', periodo: '2026-11', operationDate: '2026-11-12', zona: '16', fac: 1, importeNetoSinIva: 100, codigo: '9' }),
    venta({ nroCliente: 'A', periodo: '2026-10', operationDate: '2026-10-10', importeNetoSinIva: 50 }),
    venta({ nroCliente: 'A', periodo: '2025-11', operationDate: '2025-11-10', fac: 2, importeNetoSinIva: 250 }),
  ];
  const informe = informeMes({
    rows,
    clientBase: [cliente({ nroCliente: 'A' }), cliente({ nroCliente: 'C' })],
    objetivos: { '15::2026-10': 100, '15::2026-11': 500 },
    aumentos: new Map(),
    grupos: new Map([['1201', 'ANTIHIPERTENSIVOS Y ANTIANGINOSOS']]),
    zonas: ['15', '16'],
    periodo: '2026-11',
  });

  it('resume el mes contra el mismo mes del año anterior, en pesos y unidades', () => {
    expect(informe.venta).toMatchObject({ actual: 500, anterior: 250, variacion: 100 });
    expect(informe.unidades).toMatchObject({ actual: 5, anterior: 2, variacion: 150 });
    expect(informe).toMatchObject({ objetivoTotal: 500, vendidoConObjetivo: 400, cumplimientoTotal: 80 });
  });

  it('da una fila por zona con cumplimiento, cobertura, cartera y deuda al cierre del mes', () => {
    const [z15, z16] = informe.zonas;
    expect(z15).toMatchObject({ zona: '15', vendido: 400, objetivo: 500, cumplimiento: 80, cobertura: 50, saldoCartera: 0, deuda: 150 });
    expect(z15.variacion).toBeCloseTo(60, 9);
    expect(z16).toMatchObject({ zona: '16', vendido: 100, objetivo: null, cumplimiento: null });
  });

  it('la deuda es la del cierre del mes: no suma la actualización de la lista del mes siguiente', () => {
    const conAumento = informeMes({
      rows,
      clientBase: [cliente({ nroCliente: 'A' })],
      objetivos: { '15::2026-10': 100, '15::2026-11': 500 },
      aumentos: new Map([['2026-12', 0.1]]),
      grupos: new Map(),
      zonas: ['15'],
      periodo: '2026-11',
    });
    expect(conAumento.zonas[0].deuda).toBeCloseTo(150);
  });

  it('incluye la cartera, las líneas y los primeros clientes del mes', () => {
    expect(informe.cartera).toMatchObject({ compradores: 2, nuevos: 1 });
    expect(informe.lineas).toEqual([{ linea: 'ANTIHIPERTENSIVOS Y ANTIANGINOSOS', venta: 400, participacion: 80 }]);
    expect(informe.topClientes.map((c) => c.nroCliente)).toEqual(['A', 'B']);
  });
});

describe('libroExcel', () => {
  it('arma una hoja por tabla, con nombres de hoja válidos y los textos como texto', () => {
    const libro = libroExcel([
      { nombre: 'Zonas: cumplimiento del mes / noviembre 2026', filas: [{ Zona: '15', Venta: 400 }] },
      { nombre: 'Clientes', filas: [{ Cliente: '=HYPERLINK("x")' }] },
    ]);
    expect(libro.SheetNames).toEqual(['Zonas cumplimiento del mes  nov', 'Clientes']);
    const celda = libro.Sheets.Clientes.A2;
    expect(celda.t).toBe('s');
    expect(celda.f).toBeUndefined();
    expect(libro.Sheets[libro.SheetNames[0]].B2.v).toBe(400);
  });
});
