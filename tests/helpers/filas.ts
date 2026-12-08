import type { ClientBaseRow, CommercialRow } from '@/lib/types';

let contador = 0;

/** Un renglón de venta mínimo: por defecto un parte diario de noviembre 2026, zona 15, $100 y 1 unidad. */
export function venta(over: Partial<CommercialRow> = {}): CommercialRow {
  contador += 1;
  const periodo = over.periodo ?? '2026-11';
  return {
    importKey: `k${contador}`,
    fileHash: 'h',
    sourceFile: 'parte.xlsx',
    importedAt: '2026-12-07T10:00:00.000Z',
    operationDate: `${periodo}-10`,
    periodo,
    pedidoSheet: 'PEDIDO 1',
    fecha: `${periodo}-10`,
    nroCliente: '15001',
    razonSocial: 'FARMACIA BELGRANO',
    zona: '15',
    fac: 1,
    referencia: 'ENALAPRIL 10 MG X 60 COMP',
    precioUnitario: 100,
    precioTotalRenglon: 100,
    nroCtaDrog: '',
    descuentoDrogueria7: 0,
    importeNetoSinIva: 100,
    codigo: '1201',
    ...over,
  };
}

/** Un cliente activo de la base, zona 15, en Rosario. */
export function cliente(over: Partial<ClientBaseRow> = {}): ClientBaseRow {
  contador += 1;
  return {
    id: `c${contador}`,
    nroCliente: '15001',
    razonSocial: 'FARMACIA BELGRANO',
    domicilio: '',
    codigoPostal: '',
    localidad: 'Rosario',
    provincia: 'Santa Fe',
    telefono: '',
    cuit: '',
    zona: '15',
    vendedor: 'Paz, Lucía',
    activo: true,
    importedAt: '2026-12-01T10:00:00.000Z',
    sourceFile: 'BASE_CLIENTES.xlsx',
    ...over,
  };
}
