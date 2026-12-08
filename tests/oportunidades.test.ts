import { describe, expect, it } from 'vitest';
import { concentracionClientes } from '@/lib/concentracion';
import { huecosDeSurtido, productosAbandonados, rankingProductos, zonaPorLinea } from '@/lib/oportunidades';
import { venta } from './helpers/filas';

describe('concentracionClientes', () => {
  const rows = [
    venta({ nroCliente: 'A', razonSocial: 'FARMACIA A', importeNetoSinIva: 500 }),
    venta({ nroCliente: 'B', importeNetoSinIva: 300 }),
    venta({ nroCliente: 'C', importeNetoSinIva: 100 }),
    venta({ nroCliente: 'D', importeNetoSinIva: 60 }),
    venta({ nroCliente: 'E', importeNetoSinIva: 40 }),
    venta({ nroCliente: 'A', periodo: '2025-11', importeNetoSinIva: 1000 }),
  ];

  it('ordena de mayor a menor con participación, acumulado y clase ABC', () => {
    const c = concentracionClientes(rows, '', ['2026-11']);
    expect(c.total).toBe(1000);
    expect(c.filas.map((f) => [f.nroCliente, f.participacion, f.clase])).toEqual([
      ['A', 50, 'A'],
      ['B', 30, 'A'],
      ['C', 10, 'B'],
      ['D', 6, 'B'],
      ['E', 4, 'C'],
    ]);
    expect(c.filas[1].acumulada).toBe(80);
    expect(c.clientesParaOchenta).toBe(2);
    expect(c.top10).toBe(100);
  });

  it('compara cada cliente con los mismos meses del año anterior', () => {
    const [a, b] = concentracionClientes(rows, '', ['2026-11']).filas;
    expect(a).toMatchObject({ razonSocial: 'FARMACIA A', ventaAnterior: 1000, variacion: -50 });
    expect(b.variacion).toBeNull();
  });

  it('sin ventas devuelve todo en cero', () => {
    expect(concentracionClientes([], '', ['2026-11'])).toMatchObject({ total: 0, filas: [], top10: null, clientesParaOchenta: 0 });
  });
});

const grupos = new Map([
  ['1201', 'ANTIHIPERTENSIVOS Y ANTIANGINOSOS'],
  ['1401', 'HIPOLIPEMIANTES'],
  ['1301', 'ANTIAGREGANTE PLAQUETARIO'],
]);

describe('zonaPorLinea', () => {
  const rows = [
    venta({ zona: '15', codigo: '1201', importeNetoSinIva: 600 }),
    venta({ zona: '15', codigo: '1401', importeNetoSinIva: 200 }),
    venta({ zona: '15', codigo: '9999', importeNetoSinIva: 200 }),
    venta({ zona: '16', codigo: '1201', importeNetoSinIva: 100 }),
    venta({ zona: '16', codigo: '1401', importeNetoSinIva: 900 }),
  ];

  it('da la participación de cada línea en cada zona y su índice contra el total', () => {
    const r = zonaPorLinea(rows, grupos, ['15', '16'], ['2026-11']);
    expect(r.lineas).toEqual(['HIPOLIPEMIANTES', 'ANTIHIPERTENSIVOS Y ANTIANGINOSOS']);
    const z15 = r.filas[0];
    expect(z15.total).toBe(1000);
    const hipo15 = z15.celdas.find((c) => c.linea === 'HIPOLIPEMIANTES')!;
    expect(hipo15.participacion).toBe(20);
    // total: hipolipemiantes 1100 de 2000 = 55 %; índice de la zona 15 = 20 / 55 × 100
    expect(hipo15.indice).toBeCloseTo(36.36, 1);
    expect(r.total.celdas.find((c) => c.linea === 'HIPOLIPEMIANTES')!.participacion).toBeCloseTo(55, 9);
  });
});

describe('huecosDeSurtido', () => {
  const lineas = ['ANTIHIPERTENSIVOS Y ANTIANGINOSOS', 'HIPOLIPEMIANTES', 'ANTIAGREGANTE PLAQUETARIO'];
  const rows = [
    venta({ nroCliente: 'A', codigo: '1201', importeNetoSinIva: 500 }),
    venta({ nroCliente: 'A', codigo: '1401', importeNetoSinIva: 100 }),
    venta({ nroCliente: 'B', codigo: '1201', importeNetoSinIva: 900 }),
    venta({ nroCliente: 'C', codigo: '1201' }),
    venta({ nroCliente: 'C', codigo: '1401' }),
    venta({ nroCliente: 'C', codigo: '1301' }),
    venta({ nroCliente: 'D', codigo: '1401', periodo: '2026-01' }),
  ];

  it('lista los clientes con líneas que no compran, de mayor a menor venta', () => {
    const h = huecosDeSurtido(rows, grupos, lineas, ['2026-10', '2026-11']);
    expect(h.map((x) => x.nroCliente)).toEqual(['B', 'A']);
    expect(h[1]).toMatchObject({ venta: 600, compra: ['ANTIHIPERTENSIVOS Y ANTIANGINOSOS', 'HIPOLIPEMIANTES'], faltan: ['ANTIAGREGANTE PLAQUETARIO'] });
  });

  it('filtra por zona', () => {
    expect(huecosDeSurtido([...rows, venta({ nroCliente: 'Z', zona: '16', codigo: '1201' })], grupos, lineas, ['2026-11'], '16').map((x) => x.nroCliente)).toEqual(['Z']);
  });
});

describe('rankingProductos', () => {
  const rows = [
    venta({ codigo: '1201', referencia: 'ENALAPRIL', zona: '15', fac: 10, importeNetoSinIva: 1000 }),
    venta({ codigo: '1201', referencia: 'ENALAPRIL', zona: '15', periodo: '2025-11', fac: 10, importeNetoSinIva: 500 }),
    venta({ codigo: '1401', referencia: 'ATORVASTATINA', zona: '15', fac: 2, importeNetoSinIva: 300 }),
    venta({ codigo: '1401', referencia: 'ATORVASTATINA', zona: '16', fac: 1, importeNetoSinIva: 150 }),
  ];

  it('ordena por venta y marca en qué zonas no se vendió', () => {
    const r = rankingProductos(rows, grupos, ['15', '16'], ['2026-11']);
    expect(r.map((p) => p.codigo)).toEqual(['1201', '1401']);
    expect(r[0]).toMatchObject({ referencia: 'ENALAPRIL', linea: 'ANTIHIPERTENSIVOS Y ANTIANGINOSOS', unidades: 10, unidadesAnterior: 10, variacionUnidades: 0, venta: 1000, variacionVenta: 100, clientes: 1, zonasSinVenta: ['16'] });
    expect(r[1].zonasSinVenta).toEqual([]);
  });
});

describe('productosAbandonados', () => {
  // Hoy: diciembre 2026. Meses cerrados recientes: oct y nov. Ventana del hábito: abril a septiembre.
  const habito = ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'];
  it('detecta el producto que el cliente compraba siempre y dejó, aunque siga comprando otros', () => {
    const rows = [
      ...habito.map((p) => venta({ nroCliente: 'A', codigo: '1401', referencia: 'ATORVASTATINA', periodo: p, importeNetoSinIva: 200 })),
      venta({ nroCliente: 'A', codigo: '1201', periodo: '2026-10' }),
      venta({ nroCliente: 'A', codigo: '1201', periodo: '2026-11' }),
    ];
    const r = productosAbandonados(rows, '2026-12');
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ nroCliente: 'A', codigo: '1401', referencia: 'ATORVASTATINA', mesesConCompra: 6, ultimaCompra: '2026-09', ventaMensual: 200 });
  });

  it('no avisa si el cliente dejó de comprar todo (eso ya es inactividad) ni si la compra era esporádica', () => {
    const todoCortado = habito.map((p) => venta({ nroCliente: 'A', codigo: '1401', periodo: p }));
    expect(productosAbandonados(todoCortado, '2026-12')).toEqual([]);
    const esporadico = [
      ...habito.slice(0, 3).map((p) => venta({ nroCliente: 'B', codigo: '1401', periodo: p })),
      venta({ nroCliente: 'B', codigo: '1201', periodo: '2026-11' }),
    ];
    expect(productosAbandonados(esporadico, '2026-12')).toEqual([]);
  });
});
