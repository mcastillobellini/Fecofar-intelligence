import { describe, expect, it } from 'vitest';
import { clientesFueraDeBase, controlPartes, productosSinPrecio, renglonesSinUnidades } from '@/lib/calidad';
import { resumenPedidos } from '@/lib/pedidos';
import { cliente, venta } from './helpers/filas';

describe('controlPartes', () => {
  // Diciembre 2026 hasta el lunes 7: hábiles 1, 2, 3, 4 y 7.
  const rows = [
    ...['01', '02', '03', '04', '07'].map((d) => venta({ zona: '15', periodo: '2026-12', operationDate: `2026-12-${d}T12:00:00.000Z` })),
    ...['01', '02', '04'].map((d) => venta({ zona: '16', periodo: '2026-12', operationDate: `2026-12-${d}T12:00:00.000Z` })),
    venta({ zona: '17', periodo: '2026-12', operationDate: '2026-12-01', origen: 'consumo_historico' }),
  ];

  it('marca por zona los días hábiles sin parte diario; hoy queda pendiente', () => {
    const c = controlPartes(rows, ['15', '16', '17'], '2026-12', '2026-12-07');
    expect(c.dias).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07']);
    const [z15, z16, z17] = c.filas;
    expect(z15.faltan).toBe(0);
    expect(z16.estados['2026-12-03']).toBe('falta');
    expect(z16.estados['2026-12-07']).toBe('pendiente');
    expect(z16.faltan).toBe(1);
    // la zona 17 tiene ese mes en el consumo histórico: no le faltan partes
    expect(z17.faltan).toBe(0);
    expect(z17.estados['2026-12-03']).toBe('historico');
    expect(c.faltantes).toBe(1);
  });

  it('un mes cubierto por el consumo histórico no pide partes; otra zona sin nada, sí', () => {
    const conHistorico = [venta({ zona: '15', periodo: '2026-11', operationDate: '2026-11-01', origen: 'consumo_historico' })];
    const c = controlPartes(conHistorico, ['15', '16'], '2026-11', '2026-12-07');
    // Noviembre 2026: 21 días hábiles (el 1 es domingo).
    expect(c.dias).toHaveLength(21);
    expect(c.filas[0]).toMatchObject({ zona: '15', faltan: 0, historico: true });
    expect(c.filas[1]).toMatchObject({ zona: '16', faltan: 21, historico: false });
    expect(c.faltantes).toBe(21);
  });
});

describe('productosSinPrecio', () => {
  it('lista los productos vendidos que no están en la lista vigente y cuánto pesan', () => {
    const rows = [venta({ codigo: '1201', importeNetoSinIva: 900 }), venta({ codigo: '7777', referencia: 'PRODUCTO NUEVO', importeNetoSinIva: 100 }), venta({ codigo: '', referencia: 'SIN CODIGO', importeNetoSinIva: 0 })];
    const r = productosSinPrecio(rows, new Map([['1201', 50]]), ['2026-11']);
    expect(r.sinLista).toBe(false);
    expect(r.productos.map((p) => p.referencia)).toEqual(['PRODUCTO NUEVO', 'SIN CODIGO']);
    expect(r.porcentaje).toBe(10);
    expect(productosSinPrecio(rows, new Map(), ['2026-11']).sinLista).toBe(true);
  });
});

describe('clientesFueraDeBase', () => {
  it('lista quién compró y no está en la base', () => {
    const rows = [venta({ nroCliente: '15001' }), venta({ nroCliente: '99999', razonSocial: 'FARMACIA NUEVA', importeNetoSinIva: 70 })];
    const r = clientesFueraDeBase(rows, [cliente({ nroCliente: '15001' })], ['2026-11']);
    expect(r.sinBase).toBe(false);
    expect(r.clientes).toEqual([expect.objectContaining({ nroCliente: '99999', razonSocial: 'FARMACIA NUEVA', venta: 70, ultimaCompra: '2026-11' })]);
    expect(clientesFueraDeBase(rows, [], ['2026-11']).sinBase).toBe(true);
  });
});

describe('renglonesSinUnidades', () => {
  it('cuenta los renglones con venta pero sin unidades', () => {
    const r = renglonesSinUnidades([venta({ fac: 0, importeNetoSinIva: 25 }), venta({ fac: 3, importeNetoSinIva: 75 })], ['2026-11']);
    expect(r).toEqual({ renglones: 1, venta: 25, porcentaje: 25 });
  });
});

describe('resumenPedidos', () => {
  const rows = [
    venta({ fileHash: 'h1', pedidoSheet: 'PEDIDO 1', nroCliente: 'A', nroCtaDrog: 'D1', importeNetoSinIva: 100, fac: 2, descuentoDrogueria7: 7 }),
    venta({ fileHash: 'h1', pedidoSheet: 'PEDIDO 1', nroCliente: 'A', nroCtaDrog: 'D1', importeNetoSinIva: 200, fac: 1, descuentoDrogueria7: 14 }),
    venta({ fileHash: 'h1', pedidoSheet: 'PEDIDO 2', nroCliente: 'B', nroCtaDrog: '', importeNetoSinIva: 50, fac: 5 }),
    venta({ fileHash: 'h2', pedidoSheet: 'PEDIDO 1', nroCliente: 'C', zona: '16', nroCtaDrog: 'X', importeNetoSinIva: 300, fac: 3, descuentoDrogueria7: 21 }),
    venta({ zona: '15', origen: 'consumo_historico', importeNetoSinIva: 999 }),
  ];

  it('arma los pedidos de cada zona solo con los partes diarios', () => {
    const r = resumenPedidos(rows, null, ['15', '16']);
    const [z15, z16, total] = r.filas;
    expect(z15).toMatchObject({ zona: '15', pedidos: 2, venta: 350, ticket: 175, renglonesPorPedido: 1.5, unidadesPorPedido: 4, conCuenta: 50, descuento: 21, clientes: 2 });
    expect(z16).toMatchObject({ pedidos: 1, ticket: 300, conCuenta: 100 });
    expect(total).toMatchObject({ zona: '', pedidos: 3, venta: 650, descuento: 42 });
    expect(r.desde).toBe('2026-11-10');
  });

  it('filtra por períodos', () => {
    expect(resumenPedidos(rows, ['2026-10'], ['15']).filas[0].pedidos).toBe(0);
  });
});
