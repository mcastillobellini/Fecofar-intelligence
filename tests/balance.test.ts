import { describe, expect, it } from 'vitest';
import { aumentosDeLista, balanceComercial, bimestresEjercicio, cierreProyectado, cuantoFalta } from '@/lib/balance';
import { periodosEjercicio } from '@/lib/ejercicio';

const periodos = periodosEjercicio('2026-12-07');

describe('bimestresEjercicio', () => {
  it('parte el ejercicio en 6 bimestres desde julio (provisorio)', () => {
    const b = bimestresEjercicio(periodos);
    expect(b).toHaveLength(6);
    expect(b[0]).toEqual({ numero: 1, nombre: 'B1 · Jul–Ago', periodos: ['2026-07', '2026-08'] });
    expect(b[5]).toEqual({ numero: 6, nombre: 'B6 · May–Jun', periodos: ['2027-05', '2027-06'] });
  });
});

describe('aumentosDeLista', () => {
  it('da el aumento promedio de cada lista contra la anterior, con los códigos que están en las dos', () => {
    const a = aumentosDeLista({
      '2026-09': [
        { codigo: '1', precioDrogSinIva: 100 },
        { codigo: '2', precioDrogSinIva: 200 },
      ],
      '2026-11': [
        { codigo: '1', precioDrogSinIva: 110 },
        { codigo: '2', precioDrogSinIva: 220 },
        { codigo: '3', precioDrogSinIva: 50 },
      ],
    });
    expect(a.has('2026-09')).toBe(false);
    expect(a.get('2026-11')).toBeCloseTo(0.1, 10);
  });
});

describe('balanceComercial', () => {
  const objetivos = { '15::2026-07': 100, '15::2026-08': 100, '15::2026-09': 100, '15::2026-10': 100, '15::2026-11': 100 };
  const vendido = new Map([
    ['2026-07', 80],
    ['2026-08', 130],
    ['2026-09', 100],
    ['2026-10', 90],
    ['2026-11', 10],
  ]);
  const aumentos = new Map([['2026-09', 0.1]]);
  const b = balanceComercial('15', periodos, '2026-11', vendido, objetivos, aumentos);

  it('acumula la deuda de los meses no cumplidos y la actualiza cuando sube la lista', () => {
    const [jul, ago, sep, oct, nov] = b.meses;
    expect(jul).toMatchObject({ deudaNueva: 20, saldoFavor: 0, deudaAcumulada: 20, cerrado: true });
    expect(ago).toMatchObject({ deudaNueva: 0, saldoFavor: 30, deudaAcumulada: 20 });
    expect(sep).toMatchObject({ aumentoLista: 0.1, deudaNueva: 0, deudaAcumulada: 22 });
    expect(sep.actualizacion).toBeCloseTo(2, 10);
    expect(oct.deudaAcumulada).toBeCloseTo(32, 10);
    expect(nov).toMatchObject({ cerrado: false, deudaNueva: 0, saldoFavor: 0 });
    expect(b.deudaAcumulada).toBeCloseTo(32, 10);
    expect(b.saldoFavorTotal).toBe(30);
    expect(b.meses).toHaveLength(5);
  });

  it('el saldo a favor no descuenta deuda: solo cuenta en el resultado del bimestre', () => {
    const [b1, b2, b3] = b.bimestres;
    expect(b1).toMatchObject({ objetivo: 200, vendido: 210, resultado: 10, completo: true, cumplido: true });
    expect(b2).toMatchObject({ objetivo: 200, vendido: 190, resultado: -10, completo: true, cumplido: false });
    expect(b3).toMatchObject({ objetivo: 100, vendido: 10, completo: false, cumplido: null });
  });

  it('un mes sin objetivo no genera deuda', () => {
    const sinObjetivo = balanceComercial('16', periodos, '2026-11', vendido, objetivos, aumentos);
    expect(sinObjetivo.deudaAcumulada).toBe(0);
    expect(sinObjetivo.meses[0].objetivo).toBeNull();
  });
});

describe('cuantoFalta', () => {
  it('dice cuánto hay que vender por día hábil restante y si el ritmo actual alcanza', () => {
    // Diciembre 2026: 23 días hábiles; al lunes 7 van 5 (hoy incluido) y quedan 18.
    const f = cuantoFalta('15', 50, 230, '2026-12', '2026-12-07');
    expect(f).toMatchObject({ falta: 180, diasRestantes: 18, necesarioPorDia: 10, ritmoPorDia: 10, estado: 'alcanzable' });
    expect(cuantoFalta('15', 40, 230, '2026-12', '2026-12-07').estado).toBe('exigente');
    expect(cuantoFalta('15', 300, 230, '2026-12', '2026-12-07')).toMatchObject({ falta: 0, estado: 'cumplido' });
    expect(cuantoFalta('15', 300, null, '2026-12', '2026-12-07').estado).toBe('sin_objetivo');
  });
});

describe('cierreProyectado', () => {
  it('suma lo cerrado, proyecta el mes en curso y estima el resto con el crecimiento de lo cerrado', () => {
    const p = periodosEjercicio('2026-08-14');
    const ventas = new Map<string, number>();
    periodosEjercicio('2025-08-01').forEach((periodo) => ventas.set(periodo, 100));
    ventas.set('2026-07', 120);
    ventas.set('2026-08', 50);
    const objetivos = Object.fromEntries(p.map((periodo) => [`15::${periodo}`, 100]));
    const c = cierreProyectado('15', p, '2026-08-14', ventas, objetivos);
    // Agosto 2026: 21 días hábiles; al viernes 14 van 10.
    expect(c.vendidoCerrado).toBe(120);
    expect(c.proyeccionMes).toBeCloseTo(105, 10);
    expect(c.factorCrecimiento).toBeCloseTo(1.2, 10);
    expect(c.estimadoResto).toBeCloseTo(1200, 10);
    expect(c.cierreEstimado).toBeCloseTo(1425, 10);
    expect(c.objetivoEjercicio).toBe(1200);
    expect(c.cumplimientoEstimado).toBeCloseTo(118.75, 10);
  });
});
