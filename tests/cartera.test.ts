import { describe, expect, it } from 'vitest';
import { sumarMeses } from '@/lib/ejercicio';
import { coberturaPorZona, coberturaMensual, movimientoCartera, ventasPorLocalidad } from '@/lib/cartera';
import { cliente, venta } from './helpers/filas';

describe('sumarMeses', () => {
  it('cruza el año hacia atrás y hacia adelante', () => {
    expect(sumarMeses('2026-01', -1)).toBe('2025-12');
    expect(sumarMeses('2026-12', 1)).toBe('2027-01');
    expect(sumarMeses('2026-07', -13)).toBe('2025-06');
  });
});

describe('movimientoCartera', () => {
  // A compra sep, oct y nov · B compra sep y nov (vuelve) · C solo sep (se pierde en oct) · D primera compra en nov.
  const rows = [
    venta({ nroCliente: 'A', periodo: '2026-09' }),
    venta({ nroCliente: 'A', periodo: '2026-10' }),
    venta({ nroCliente: 'A', periodo: '2026-11' }),
    venta({ nroCliente: 'B', periodo: '2026-09' }),
    venta({ nroCliente: 'B', periodo: '2026-11' }),
    venta({ nroCliente: 'C', periodo: '2026-09' }),
    venta({ nroCliente: 'D', periodo: '2026-11' }),
  ];
  const periodos = ['2026-09', '2026-10', '2026-11'];

  it('el primer mes con datos no tiene con qué comparar', () => {
    const [sep] = movimientoCartera(rows, periodos);
    expect(sep).toMatchObject({ periodo: '2026-09', compradores: 3, sinMesAnterior: true, saldo: null });
  });

  it('separa nuevos, recuperados, perdidos y los que siguen, y el saldo cierra', () => {
    const [, oct, nov] = movimientoCartera(rows, periodos);
    expect(oct).toMatchObject({ compradores: 1, nuevos: 0, recuperados: 0, perdidos: 2, continuan: 1, saldo: -2, sinMesAnterior: false });
    expect(nov).toMatchObject({ compradores: 3, nuevos: 1, recuperados: 1, perdidos: 0, continuan: 1, saldo: 2 });
    expect(nov.nuevos + nov.recuperados - nov.perdidos).toBe(nov.saldo);
  });

  it('filtra por zona y cuenta los prospectos de cada zona por separado', () => {
    const conProspectos = [
      venta({ nroCliente: 'ALTA 1', zona: '15', periodo: '2026-10' }),
      venta({ nroCliente: 'ALTA 1', zona: '16', periodo: '2026-10' }),
      venta({ nroCliente: 'X', zona: '16', periodo: '2026-09' }),
    ];
    expect(movimientoCartera(conProspectos, ['2026-10'])[0].compradores).toBe(2);
    expect(movimientoCartera(conProspectos, ['2026-10'], '16')[0]).toMatchObject({ compradores: 1, nuevos: 1, perdidos: 1 });
  });
});

describe('coberturaPorZona', () => {
  const base = [
    cliente({ nroCliente: 'A', zona: '15' }),
    cliente({ nroCliente: 'B', zona: '15' }),
    cliente({ nroCliente: 'C', zona: '15', activo: false }),
    cliente({ nroCliente: 'D', zona: '15', manualState: 'inactivo' }),
    cliente({ nroCliente: 'ALTA 1', zona: '15' }),
    cliente({ nroCliente: 'E', zona: '05' }),
  ];
  const rows = [
    venta({ nroCliente: 'A', periodo: '2026-11' }),
    venta({ nroCliente: 'C', periodo: '2026-11' }),
    venta({ nroCliente: 'A', periodo: '2025-11' }),
    venta({ nroCliente: 'B', periodo: '2025-11' }),
  ];

  it('mide sobre la base activa: sin bajas, sin inactivos de la base y sin prospectos', () => {
    const [z15] = coberturaPorZona(rows, base, '2026-11', ['15']);
    expect(z15).toMatchObject({ zona: '15', base: 2, compradores: 1, cobertura: 50, coberturaAnterior: 100 });
  });

  it('normaliza la zona de la base y agrega el total al final', () => {
    const filas = coberturaPorZona(rows, base, '2026-11', ['15', '5']);
    expect(filas.map((f) => f.zona)).toEqual(['15', '5', '']);
    expect(filas[1]).toMatchObject({ base: 1, compradores: 0, cobertura: 0 });
    expect(filas[2]).toMatchObject({ base: 3, compradores: 1 });
  });

  it('sin base en la zona o sin ventas del año anterior no inventa porcentajes', () => {
    const [z39] = coberturaPorZona(rows, base, '2026-11', ['39']);
    expect(z39).toMatchObject({ base: 0, cobertura: null });
    const [z15] = coberturaPorZona(rows, base, '2026-10', ['15']);
    expect(z15.coberturaAnterior).toBeNull();
  });
});

describe('coberturaMensual', () => {
  it('da la cobertura de cada mes de una zona', () => {
    const base = [cliente({ nroCliente: 'A' }), cliente({ nroCliente: 'B' })];
    const rows = [venta({ nroCliente: 'A', periodo: '2026-10' }), venta({ nroCliente: 'A', periodo: '2026-11' }), venta({ nroCliente: 'B', periodo: '2026-11' })];
    expect(coberturaMensual(rows, base, ['2026-10', '2026-11'], '15').map((m) => m.cobertura)).toEqual([50, 100]);
  });
});

describe('ventasPorLocalidad', () => {
  const base = [
    cliente({ nroCliente: 'A', localidad: 'Rosario', provincia: 'Santa Fe' }),
    cliente({ nroCliente: 'B', localidad: 'Rosario', provincia: 'Santa Fe' }),
    cliente({ nroCliente: 'C', localidad: 'Paraná', provincia: 'Entre Ríos', zona: '17' }),
  ];
  const rows = [
    venta({ nroCliente: 'A', importeNetoSinIva: 300, periodo: '2026-11' }),
    venta({ nroCliente: 'C', zona: '17', importeNetoSinIva: 100, periodo: '2026-11' }),
    venta({ nroCliente: 'C', zona: '17', importeNetoSinIva: 50, periodo: '2025-11' }),
    venta({ nroCliente: 'Z', importeNetoSinIva: 70, periodo: '2026-11' }),
  ];

  it('agrupa por localidad, de mayor a menor venta, con cobertura y variación', () => {
    const r = ventasPorLocalidad(rows, base, ['2026-11']);
    expect(r.filas[0]).toMatchObject({ localidad: 'Rosario', provincia: 'Santa Fe', clientes: 2, compradores: 1, cobertura: 50, venta: 300, ventaAnterior: 0, variacion: null });
    expect(r.filas[1]).toMatchObject({ localidad: 'Paraná', venta: 100, ventaAnterior: 50, variacion: 100 });
    expect(r.ventaSinLocalidad).toBe(70);
  });

  it('filtra por zona', () => {
    const r = ventasPorLocalidad(rows, base, ['2026-11'], '17');
    expect(r.filas.map((f) => f.localidad)).toEqual(['Paraná']);
    expect(r.ventaSinLocalidad).toBe(0);
  });
});
