import { describe, expect, it } from 'vitest';
import { alertasPriorizadas, cumplimientoZona, resumenInicio, serieEjercicio } from '@/lib/inicio';
import type { ClientInactivityRow, CommercialRow } from '@/lib/types';

const fila = (zona: string, operationDate: string, neto: number, periodo = operationDate.slice(0, 7), nroCliente = '1'): CommercialRow => ({
  importKey: `${zona}-${operationDate}-${neto}-${nroCliente}`,
  fileHash: 'h',
  sourceFile: 'f.xlsx',
  importedAt: operationDate,
  operationDate,
  periodo,
  pedidoSheet: 'PEDIDO 1',
  fecha: operationDate,
  nroCliente,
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

describe('cumplimiento por zona', () => {
  const ventas = new Map([['15', 300_000]]);

  it('calcula %, ritmo esperado, proyección y estado', () => {
    const z = cumplimientoZona(ventas, { '15::2026-12': 1_000_000 }, '15', '2026-12', '2026-12-07');
    expect(z.porcentaje).toBeCloseTo(30);
    expect(z.ritmo).toBeCloseTo((5 / 23) * 100);
    expect(z.proyeccion).toBeCloseTo(138, 0);
    expect(z.estado).toBe('adelantada');
  });

  it('en ritmo y atrasada según la proyección', () => {
    expect(cumplimientoZona(new Map([['15', 217_391]]), { '15::2026-12': 1_000_000 }, '15', '2026-12', '2026-12-07').estado).toBe('en_ritmo');
    expect(cumplimientoZona(new Map([['15', 100_000]]), { '15::2026-12': 1_000_000 }, '15', '2026-12', '2026-12-07').estado).toBe('atrasada');
  });

  it('sin objetivo no inventa porcentajes', () => {
    const z = cumplimientoZona(ventas, {}, '15', '2026-12', '2026-12-07');
    expect(z.estado).toBe('sin_objetivo');
    expect(z.porcentaje).toBeNull();
    expect(z.proyeccion).toBeNull();
  });
});

describe('resumen del Inicio', () => {
  it('sin ventas ni objetivos no da NaN ni Infinity', () => {
    const r = resumenInicio([], [], [], {}, '2026-12-07');
    const numeros = [r.totalVendido, r.totalObjetivo, r.ventaMes, r.clientesConCompra, r.acumuladoEjercicio, r.ritmo];
    numeros.forEach((n) => expect(Number.isFinite(n)).toBe(true));
    expect(r.porcentajeTotal).toBeNull();
    expect(r.ventaMesAnteriorProrrateada).toBeNull();
    expect(r.cumplimiento.map((z) => z.zona)).toEqual(['15', '16', '17', '36', '39', '43']);
  });

  it('venta del mes por fecha de carga y comparación prorrateada por días hábiles', () => {
    const filas = [
      fila('15', '2026-12-02T15:00:00.000Z', 100),
      fila('16', '2026-12-07T15:00:00.000Z', 50, '2026-12', '2'),
      fila('15', '2026-11-30T15:00:00.000Z', 999, '2026-12'), // cargado en noviembre
      fila('15', '2025-12-01T03:00:00.000Z', 2300), // mismo mes del ejercicio anterior
    ];
    const r = resumenInicio(filas, [], [], { '15::2026-12': 1000 }, '2026-12-07');
    expect(r.ventaMes).toBe(150);
    expect(r.clientesConCompra).toBe(2);
    expect(r.ventaMesAnteriorProrrateada).toBeCloseTo(2300 * (5 / 23));
    expect(r.totalVendido).toBe(100);
    expect(r.porcentajeTotal).toBeCloseTo(10);
    // El acumulado va por período (fecha del pedido): incluye la fila cargada en noviembre.
    expect(r.acumuladoEjercicio).toBe(1149);
  });

  it('el acumulado comparable usa solo los meses cerrados de los dos ejercicios', () => {
    const filas = [
      fila('15', '2026-12-02T15:00:00.000Z', 100), // diciembre en curso: no entra
      fila('15', '2026-08-10T15:00:00.000Z', 300, '2026-08'),
      fila('15', '2025-08-10T15:00:00.000Z', 200, '2025-08'),
      fila('15', '2025-12-10T15:00:00.000Z', 900, '2025-12'), // diciembre del anterior: tampoco
    ];
    const r = resumenInicio(filas, [], [], {}, '2026-12-07');
    expect(r.mesesCerrados).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
    expect(r.acumuladoCerrado).toBe(300);
    expect(r.acumuladoCerradoAnterior).toBe(200);
  });

  it('la línea del ejercicio deja en blanco los meses que no llegaron y proyecta el actual', () => {
    const serie = serieEjercicio([fila('15', '2026-12-02T15:00:00.000Z', 500)], '2026-12-07');
    expect(serie[5]).toMatchObject({ mes: 'Dic', actual: 500 });
    expect(serie[5].proyeccion).toBeCloseTo(500 / (5 / 23));
    expect(serie[6].actual).toBeNull();
  });
});

describe('alertas priorizadas', () => {
  const inactivo = (id: string, statusLevel: ClientInactivityRow['statusLevel'], meses: number): ClientInactivityRow => ({
    id,
    nroCliente: id,
    razonSocial: `FARMACIA ${id}`,
    zona: '15',
    inactiveMonths: meses,
    consecutiveInactiveMonths: meses,
    currentMonthInactive: true,
    lastActivePeriod: '2026-05',
    monthlyStatus: {},
    statusLevel,
    autoNotice: null,
    effectiveActive: true,
    manualState: 'sin_cambio',
    manualReason: '',
    exclusion: null,
  });

  it('ordena críticos, caídas, altos y atención', () => {
    const alertas = alertasPriorizadas(
      [inactivo('a', 'warning', 2), inactivo('b', 'critical', 7), inactivo('c', 'danger', 3)],
      [{ dimension: 'cliente', clave: 'FARMACIA X', promedioSemestreActual: 50, promedioSemestreAnterior: 100, variacion: -50, alert: true }],
    );
    expect(alertas.map((a) => a.nivel)).toEqual(['critico', 'caida', 'alto', 'atencion']);
    expect(alertas[0].detalle).toContain('7 meses sin compra');
  });

  it('un cliente sin ninguna compra no dice "N meses sin compra"', () => {
    const [alerta] = alertasPriorizadas([{ ...inactivo('ALTA 1', 'critical', 18), lastActivePeriod: null }], []);
    expect(alerta.detalle).toBe('Sin compras registradas · zona 15');
  });
});
