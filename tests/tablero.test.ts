import { describe, expect, it } from 'vitest';
import { buildInactiveClients } from '@/lib/analytics';
import { tableroZonas } from '@/lib/tablero';
import { cliente, venta } from './helpers/filas';

describe('tableroZonas', () => {
  it('junta en una fila por zona cumplimiento, crecimiento, cobertura, cartera, concentración, inactivos y deuda', () => {
    const rows = [
      venta({ nroCliente: 'A', periodo: '2026-12', operationDate: '2026-12-03', importeNetoSinIva: 500 }),
      venta({ nroCliente: 'A', periodo: '2026-11', importeNetoSinIva: 100 }),
      venta({ nroCliente: 'A', periodo: '2025-11', importeNetoSinIva: 50 }),
    ];
    const clientBase = [cliente({ nroCliente: 'A' }), cliente({ nroCliente: 'B' })];
    const [z15] = tableroZonas({
      rows,
      clientBase,
      inactivos: buildInactiveClients(rows, clientBase),
      objetivos: { '15::2026-12': 1000 },
      aumentos: new Map(),
      hoy: '2026-12-07',
      zonas: ['15'],
    });
    expect(z15).toMatchObject({
      zona: '15',
      ventaMes: 500,
      cumplimiento: 50,
      variacionPesos: 100,
      variacionUnidades: 0,
      cobertura: 50,
      saldoCartera: 1,
      top10: 100,
      inactivos: 1,
      criticos: 0,
      deuda: 0,
    });
  });

  it('el crecimiento compara solo meses cerrados: el mes en curso, a medias, no se mide contra el mes completo del año anterior', () => {
    const rows = [
      venta({ nroCliente: 'A', periodo: '2026-12', operationDate: '2026-12-03', importeNetoSinIva: 500, fac: 1 }),
      venta({ nroCliente: 'A', periodo: '2025-12', importeNetoSinIva: 1000, fac: 5 }),
      venta({ nroCliente: 'A', periodo: '2026-11', importeNetoSinIva: 120, fac: 3 }),
      venta({ nroCliente: 'A', periodo: '2025-11', importeNetoSinIva: 100, fac: 2 }),
    ];
    const [z15] = tableroZonas({ rows, clientBase: [cliente({ nroCliente: 'A' })], inactivos: [], objetivos: {}, aumentos: new Map(), hoy: '2026-12-07', zonas: ['15'] });
    expect(z15.variacionPesos).toBeCloseTo(20);
    expect(z15.variacionUnidades).toBeCloseTo(50);
  });
});
