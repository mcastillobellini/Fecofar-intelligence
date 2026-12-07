import { describe, expect, it } from 'vitest';
import {
  clientesDistintos,
  contarNiveles,
  filasCsvDetalle,
  filasCsvInactivos,
  filtrarDetalle,
  inactivosDeNivel,
  nivelDe,
  pestanaValida,
  rangoMeses,
  totalNeto,
} from '@/components/reportes/modelo';
import type { ClientInactivityRow, CommercialRow } from '@/lib/types';

const fila = (over: Partial<CommercialRow>): CommercialRow => ({
  importKey: Math.random().toString(36),
  fileHash: 'h',
  sourceFile: 'parte.xlsx',
  importedAt: '2026-12-07T10:00:00.000Z',
  operationDate: '2026-12-07',
  periodo: '2026-12',
  pedidoSheet: 'PEDIDO 1',
  fecha: '2026-12-05',
  nroCliente: '15001',
  razonSocial: 'FARMACIA BELGRANO',
  zona: '15',
  fac: 2,
  referencia: 'ENALAPRIL 10 MG',
  precioUnitario: 100,
  precioTotalRenglon: 200,
  nroCtaDrog: 'D1',
  descuentoDrogueria7: 14,
  importeNetoSinIva: 186,
  ...over,
});

const inactivo = (over: Partial<ClientInactivityRow>): ClientInactivityRow => ({
  id: Math.random().toString(36),
  nroCliente: '1',
  razonSocial: 'FARMACIA',
  zona: '15',
  inactiveMonths: 0,
  consecutiveInactiveMonths: 0,
  currentMonthInactive: false,
  lastActivePeriod: '2026-11',
  monthlyStatus: {},
  statusLevel: 'ok',
  autoNotice: null,
  effectiveActive: true,
  manualState: 'sin_cambio',
  manualReason: '',
  exclusion: null,
  ...over,
});

describe('pestaña de reportes', () => {
  it('acepta las cinco pestañas y cae en zona ante cualquier otra cosa', () => {
    expect(pestanaValida('lineas')).toBe('lineas');
    expect(pestanaValida('alertas')).toBe('alertas');
    expect(pestanaValida(null)).toBe('zona');
    expect(pestanaValida('cualquiera')).toBe('zona');
  });
});

describe('detalle de ventas', () => {
  const filas = [
    fila({ razonSocial: 'FARMACIA SAN MARTÍN', fecha: '2026-12-01', importeNetoSinIva: 100 }),
    fila({ razonSocial: 'FARMACIA BELGRANO', zona: '16', fecha: '2026-12-06', importeNetoSinIva: 50 }),
    fila({ razonSocial: 'FARMACIA DEL SOL', periodo: '2026-11', fecha: '2026-11-20', operationDate: '2026-11-20', importeNetoSinIva: 25 }),
  ];
  const sinFiltro = { q: '', periodo: '', zona: '', fechaCarga: '' };

  it('busca sin tildes ni mayúsculas', () => {
    expect(filtrarDetalle(filas, { ...sinFiltro, q: 'san martin' }).map((r) => r.razonSocial)).toEqual(['FARMACIA SAN MARTÍN']);
  });

  it('filtra por período, zona y fecha de carga', () => {
    expect(filtrarDetalle(filas, { ...sinFiltro, periodo: '2026-11' })).toHaveLength(1);
    expect(filtrarDetalle(filas, { ...sinFiltro, zona: '16' })).toHaveLength(1);
    expect(filtrarDetalle(filas, { ...sinFiltro, fechaCarga: '2026-12-07' })).toHaveLength(2);
  });

  it('ordena del pedido más nuevo al más viejo y suma el neto de lo filtrado', () => {
    const r = filtrarDetalle(filas, sinFiltro);
    expect(r.map((x) => x.fecha)).toEqual(['2026-12-06', '2026-12-01', '2026-11-20']);
    expect(totalNeto(r)).toBe(175);
  });

  it('exporta las mismas columnas que la versión anterior', () => {
    expect(Object.keys(filasCsvDetalle([filas[0]])[0])).toEqual([
      'Fecha pedido',
      'Fecha carga',
      'Archivo',
      'Nro. Cliente',
      'Razón Social',
      'Zona',
      'FAC',
      'Referencia',
      'Precio total por renglón',
      'N° CTA.DROG',
      'Dcto. Droguería 7%',
      'Importe neto sin IVA',
    ]);
  });
});

describe('niveles de inactividad', () => {
  const lista = [
    inactivo({ currentMonthInactive: true, statusLevel: 'critical', consecutiveInactiveMonths: 7 }),
    inactivo({ currentMonthInactive: true, statusLevel: 'danger', consecutiveInactiveMonths: 4 }),
    inactivo({ currentMonthInactive: true, statusLevel: 'warning', consecutiveInactiveMonths: 2 }),
    inactivo({ currentMonthInactive: true, statusLevel: 'warning', consecutiveInactiveMonths: 2 }),
    inactivo({ statusLevel: 'ok' }),
    // Baja manual: nunca cuenta como inactivo.
    inactivo({ exclusion: 'baja_manual', effectiveActive: false, consecutiveInactiveMonths: 0 }),
  ];

  it('traduce el nivel de la analítica a crítico, alto y atención', () => {
    expect(lista.map(nivelDe)).toEqual(['critico', 'alto', 'atencion', 'atencion', null, null]);
  });

  it('cuenta por nivel y filtra la lista', () => {
    expect(contarNiveles(lista)).toEqual({ critico: 1, alto: 1, atencion: 2 });
    expect(inactivosDeNivel(lista, '')).toHaveLength(4);
    expect(inactivosDeNivel(lista, 'atencion')).toHaveLength(2);
  });

  it('exporta inactivos con las columnas de antes y un estado por mes', () => {
    const r = filasCsvInactivos([inactivo({ monthlyStatus: { '2026-11': 'activo' } })], ['2026-11', '2026-12']);
    expect(r[0]['Meses consecutivos inactivos']).toBe(0);
    expect(r[0]['2026-11']).toBe('activo');
    expect(r[0]['2026-12']).toBe('sin datos');
  });
});

describe('rango de meses', () => {
  it('arma "jul–dic" a partir de los meses transcurridos', () => {
    expect(rangoMeses(['Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'])).toBe('jul–dic');
    expect(rangoMeses(['Jul'])).toBe('jul');
    expect(rangoMeses([])).toBe('');
  });
});

describe('clientesDistintos', () => {
  it('cuenta los prospectos "ALTA n" por zona y los clientes reales solo por número', () => {
    const filas = [
      fila({ nroCliente: 'ALTA 1', zona: '15' }),
      fila({ nroCliente: 'ALTA 1', zona: '16' }),
      fila({ nroCliente: 'ALTA 1', zona: '05' }),
      fila({ nroCliente: 'ALTA 1', zona: 'Z5' }),
      fila({ nroCliente: '15001', zona: '15' }),
      fila({ nroCliente: '15001', zona: '015' }),
    ];
    expect(clientesDistintos(filas)).toBe(4);
  });
});
