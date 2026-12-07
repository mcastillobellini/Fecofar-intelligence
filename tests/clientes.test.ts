import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { claveCliente, esProspecto, normalizarZona, validarNuevoCliente, type BorradorCliente } from '@/lib/clientes';
import { parseClientBaseWorkbook } from '@/lib/excel-parser';
import { buildInactiveClients, summarizeInactiveByMonth } from '@/lib/analytics';
import type { ClientBaseRow, CommercialRow } from '@/lib/types';

const cliente = (parcial: Partial<ClientBaseRow>): ClientBaseRow => ({
  id: `${parcial.zona}-${parcial.nroCliente}`,
  nroCliente: '',
  razonSocial: 'FARMACIA',
  domicilio: '',
  codigoPostal: '',
  localidad: '',
  provincia: '',
  telefono: '',
  cuit: '',
  zona: '15',
  activo: true,
  importedAt: '2026-12-01T00:00:00.000Z',
  sourceFile: 'base.xlsx',
  ...parcial,
});

const venta = (nroCliente: string, zona: string, fecha: string): CommercialRow => ({
  importKey: `${nroCliente}-${zona}-${fecha}`,
  fileHash: 'x',
  sourceFile: 'x.xlsx',
  importedAt: fecha,
  operationDate: fecha,
  periodo: fecha.slice(0, 7),
  pedidoSheet: 'PEDIDO 1',
  fecha,
  nroCliente,
  razonSocial: 'FARMACIA',
  zona,
  fac: 1,
  referencia: 'X',
  precioUnitario: 100,
  precioTotalRenglon: 100,
  nroCtaDrog: '',
  descuentoDrogueria7: 0,
  importeNetoSinIva: 100,
});

describe('zona y clave de cliente', () => {
  it('normaliza la zona', () => {
    expect(['05', '5', 'Z5', 'z 5', 'ZONA 5', ' 5 '].map(normalizarZona)).toEqual(['5', '5', '5', '5', '5', '5']);
    expect(normalizarZona('15')).toBe('15');
    expect(normalizarZona('')).toBe('');
  });

  it('solo los prospectos ALTA llevan la zona en la clave', () => {
    expect(esProspecto('ALTA 1')).toBe(true);
    expect(esProspecto('alta 12')).toBe(true);
    expect(esProspecto('15001')).toBe(false);
    expect(claveCliente({ nroCliente: 'ALTA 1', zona: '05' })).toBe(claveCliente({ nroCliente: 'alta 1', zona: 'Z5' }));
    expect(claveCliente({ nroCliente: 'ALTA 1', zona: '15' })).not.toBe(claveCliente({ nroCliente: 'ALTA 1', zona: '16' }));
    expect(claveCliente({ nroCliente: '1234', zona: '15' })).toBe(claveCliente({ nroCliente: '1234', zona: '16' }));
  });
});

describe('parseClientBaseWorkbook', () => {
  it('no pierde un prospecto ALTA repetido en dos zonas del mismo archivo', () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['N° Cliente', 'Razón Social', 'Zona'],
      ['ALTA 1', 'FARMACIA NUEVA ROSARIO', '15'],
      ['ALTA 1', 'FARMACIA NUEVA SANTA FE', '16'],
      ['1234', 'FARMACIA CENTRO', '15'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Clientes');
    const base = parseClientBaseWorkbook(new File([], 'base.xlsx'), wb);
    expect(base.map((c) => `${c.zona}|${c.nroCliente}`).sort()).toEqual(['15|1234', '15|ALTA 1', '16|ALTA 1']);
    expect(new Set(base.map((c) => c.id)).size).toBe(3);
  });
});

describe('buildInactiveClients', () => {
  const filas = [
    venta('1234', '16', '2026-11-05T03:00:00.000Z'), // cargado con otra zona
    venta('1234', '16', '2026-12-02T03:00:00.000Z'),
    venta('ALTA 1', '16', '2026-11-05T03:00:00.000Z'),
    venta('ALTA 1', '16', '2026-12-02T03:00:00.000Z'),
    venta('9999', '15', '2026-10-05T03:00:00.000Z'),
  ];

  it('una compra cargada con otra zona cuenta para un cliente real', () => {
    const [fila] = buildInactiveClients(filas, [cliente({ nroCliente: '1234', zona: '15' })]);
    expect(fila.currentMonthInactive).toBe(false);
    expect(fila.lastActivePeriod).toBe('2026-12');
  });

  it('la compra de ALTA 1 en la zona 16 no cuenta para ALTA 1 de la zona 15', () => {
    const resultado = buildInactiveClients(filas, [cliente({ nroCliente: 'ALTA 1', zona: '15' }), cliente({ nroCliente: 'ALTA 1', zona: '16' })]);
    const z15 = resultado.find((r) => r.zona === '15')!;
    const z16 = resultado.find((r) => r.zona === '16')!;
    expect(z15.currentMonthInactive).toBe(true);
    expect(z15.consecutiveInactiveMonths).toBe(3);
    expect(z16.currentMonthInactive).toBe(false);
  });

  it('las bajas manuales y los inactivos de la base quedan fuera de la inactividad', () => {
    const resultado = buildInactiveClients(filas, [
      cliente({ nroCliente: '5555', zona: '15', manualState: 'inactivo', manualReason: 'Cerró' }),
      cliente({ nroCliente: '6666', zona: '15', activo: false }),
      cliente({ nroCliente: '9999', zona: '15' }),
    ]);
    const baja = resultado.find((r) => r.nroCliente === '5555')!;
    const deBase = resultado.find((r) => r.nroCliente === '6666')!;
    const normal = resultado.find((r) => r.nroCliente === '9999')!;
    for (const r of [baja, deBase]) {
      expect(r.currentMonthInactive).toBe(false);
      expect(r.statusLevel).toBe('ok');
      expect(r.autoNotice).toBeNull();
      expect(r.consecutiveInactiveMonths).toBe(0);
    }
    expect(baja.exclusion).toBe('baja_manual');
    expect(deBase.exclusion).toBe('inactivo_base');
    expect(normal.exclusion).toBeNull();
    expect(normal.consecutiveInactiveMonths).toBe(2);
    expect(normal.statusLevel).toBe('warning');
    expect(normal.id).toBe('15-9999');
  });

  it('activos por mes cruzan prospectos con su zona', () => {
    const meses = summarizeInactiveByMonth(filas, [cliente({ nroCliente: 'ALTA 1', zona: '15' }), cliente({ nroCliente: '1234', zona: '15' })]);
    expect(meses.find((m) => m.period === '2026-12')).toEqual({ period: '2026-12', activos: 1, inactivos: 1, totalBase: 2 });
  });
});

describe('validarNuevoCliente', () => {
  const base = [cliente({ nroCliente: '1234', zona: '15' }), cliente({ nroCliente: 'ALTA 1', zona: '15' })];
  const borrador = (parcial: Partial<BorradorCliente>): BorradorCliente => ({
    nroCliente: '',
    razonSocial: '',
    domicilio: '',
    codigoPostal: '',
    localidad: '',
    provincia: '',
    telefono: '',
    cuit: '',
    zona: '',
    vendedor: '',
    activo: true,
    ...parcial,
  });

  it('pide los obligatorios', () => {
    const { errores } = validarNuevoCliente(borrador({}), base);
    expect(Object.keys(errores).sort()).toEqual(['nroCliente', 'razonSocial', 'zona']);
  });

  it('rechaza zona + número repetidos, aunque la zona esté escrita distinto', () => {
    const { errores } = validarNuevoCliente(borrador({ nroCliente: '1234', zona: '015', razonSocial: 'X' }), base);
    expect(errores.nroCliente).toBe('Ya existe el cliente 1234 en la zona 15.');
  });

  it('avisa sin bloquear si el número existe en otra zona', () => {
    const { errores, aviso } = validarNuevoCliente(borrador({ nroCliente: '1234', zona: '16', razonSocial: 'X' }), base);
    expect(errores).toEqual({});
    expect(aviso).toBe('Ese número ya existe en la zona 15.');
  });

  it('un ALTA repetido en otra zona no genera aviso', () => {
    const { errores, aviso } = validarNuevoCliente(borrador({ nroCliente: 'ALTA 1', zona: '16', razonSocial: 'X' }), base);
    expect(errores).toEqual({});
    expect(aviso).toBeNull();
  });
});
