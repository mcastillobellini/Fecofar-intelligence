import { describe, expect, it } from 'vitest';
import { comparativoUnidades, descomposicionVariacion } from '@/lib/crecimiento';
import { periodosEjercicio } from '@/lib/ejercicio';
import { venta } from './helpers/filas';

const periodos = periodosEjercicio('2026-12-07');
const hasta = '2026-11';

// Noviembre 2025: A 2 u. por $200 y B 1 u. por $100. Noviembre 2026: A 2 u. $300, B 2 u. $300 y C 1 u. $150.
const rows = [
  venta({ nroCliente: 'A', periodo: '2025-11', fac: 2, importeNetoSinIva: 200 }),
  venta({ nroCliente: 'B', periodo: '2025-11', fac: 1, importeNetoSinIva: 100 }),
  venta({ nroCliente: 'A', periodo: '2026-11', fac: 2, importeNetoSinIva: 300 }),
  venta({ nroCliente: 'B', periodo: '2026-11', fac: 2, importeNetoSinIva: 300 }),
  venta({ nroCliente: 'C', periodo: '2026-11', fac: 1, importeNetoSinIva: 150 }),
  // diciembre todavía no entra: es posterior al mes que se compara
  venta({ nroCliente: 'A', periodo: '2026-12', fac: 50, importeNetoSinIva: 5000 }),
];

describe('comparativoUnidades', () => {
  it('compara unidades, pesos y precio por unidad en los mismos meses', () => {
    const c = comparativoUnidades(rows, '', periodos, hasta);
    expect(c.unidades).toMatchObject({ actual: 5, anterior: 3 });
    expect(c.unidades.variacion).toBeCloseTo(66.67, 1);
    expect(c.pesos).toMatchObject({ actual: 750, anterior: 300, variacion: 150 });
    expect(c.precioUnidad).toMatchObject({ actual: 150, anterior: 100, variacion: 50 });
    expect(c.serie.find((p) => p.periodo === '2026-11')).toMatchObject({ actual: 5, anterior: 3 });
    expect(c.porcentajeSinUnidades).toBe(0);
  });

  it('avisa qué parte de la venta no trae unidades y la deja fuera del precio por unidad', () => {
    const conHueco = [...rows, venta({ nroCliente: 'B', periodo: '2025-11', fac: 0, importeNetoSinIva: 100 })];
    const c = comparativoUnidades(conHueco, '', periodos, hasta);
    expect(c.porcentajeSinUnidades).toBeCloseTo((100 / 1150) * 100, 5);
    expect(c.precioUnidad.anterior).toBe(100);
    expect(c.pesos.anterior).toBe(400);
  });

  it('filtra por zona', () => {
    const c = comparativoUnidades([...rows, venta({ zona: '16', periodo: '2026-11', fac: 9 })], '16', periodos, hasta);
    expect(c.unidades).toMatchObject({ actual: 9, anterior: 0, variacion: null });
  });
});

describe('descomposicionVariacion', () => {
  it('reparte la variación entre clientes, unidades por cliente y precio', () => {
    const d = descomposicionVariacion(rows, '', periodos, hasta);
    expect(d.venta.variacion).toBe(150);
    expect(d.clientes).toMatchObject({ actual: 3, anterior: 2, variacion: 50 });
    expect(d.ventaPorCliente.variacion).toBeCloseTo(66.67, 1);
    expect(d.unidadesPorCliente!.variacion).toBeCloseTo(11.11, 1);
    expect(d.precioPorUnidad!.variacion).toBe(50);
    const producto = (1 + d.clientes.variacion! / 100) * (1 + d.unidadesPorCliente!.variacion! / 100) * (1 + d.precioPorUnidad!.variacion! / 100);
    expect(producto).toBeCloseTo(2.5, 6);
  });

  it('sin unidades en un año no separa precio de volumen', () => {
    const sinUnidades = rows.map((r) => (r.periodo === '2025-11' ? { ...r, fac: 0 } : r));
    const d = descomposicionVariacion(sinUnidades, '', periodos, hasta);
    expect(d.unidadesPorCliente).toBeNull();
    expect(d.precioPorUnidad).toBeNull();
    expect(d.ventaPorCliente.variacion).toBeCloseTo(66.67, 1);
  });
});
