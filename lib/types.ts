export type CommercialRow = { 
  importKey: string;
  fileHash: string;
  sourceFile: string;
  importedAt: string;
  operationDate: string;
  periodo: string;
  pedidoSheet: string;
  fecha: string;
  nroCliente: string;
  razonSocial: string;
  zona: string;
  fac: number;
  referencia: string;
  precioUnitario: number;
  precioTotalRenglon: number;
  nroCtaDrog: string;
  descuentoDrogueria7: number;
  importeNetoSinIva: number;
  codigo?: string;
  vendedor?: string;
  origen?: 'parte_diario' | 'consumo_historico';
};
export type ImportSummary = {
  fileName: string;
  fileHash: string;
  periodLabel: string;
  importedAt: string;
  operationDate: string;
  loadMode: 'daily' | 'monthly';
  sheetsProcessed: number;
  rowsImported: number;
  rowsSkipped: number;
  duplicateRows: number;
  notes?: string;
};
export type HistoricalImportWarning = {
  sheetName: string;
  nroCliente: string;
  razonSocial: string;
  detail: string;
};

export type HistoricalImportSummary = ImportSummary & {
  sheetsSkipped: string[];
  warnings: HistoricalImportWarning[];
};

export type ClientBaseRow = {
  id: string;

  nroCliente: string;
  razonSocial: string;

  domicilio: string;
  codigoPostal: string;

  localidad: string;
  provincia: string;

  telefono: string;
  cuit: string;

  zona: string;
  vendedor?: string;

  activo: boolean;

  importedAt: string;
  sourceFile: string;

  manualState?: 'activo' | 'inactivo';
  manualReason?: string;
  manualUpdatedAt?: string;
};

export type PriceListRow = {
  codigo: string;
  referencia?: string;
  precio: number;
};

export type AlertRow = {
  dimension: 'cliente' | 'referencia' | 'fac';
  clave: string;
  promedioSemestreActual: number;
  promedioSemestreAnterior: number;
  variacion: number;
  alert: boolean;
};



export type ClientInactivityRow = {
  nroCliente: string;
  razonSocial: string;
  zona: string;
  inactiveMonths: number;
  consecutiveInactiveMonths: number;
  currentMonthInactive: boolean;
  lastActivePeriod: string | null;
  monthlyStatus: Record<string, 'activo' | 'inactivo'>;
  statusLevel: 'ok' | 'warning' | 'danger' | 'critical';
  autoNotice: string | null;
  effectiveActive: boolean;
  manualState: 'activo' | 'inactivo' | 'sin_cambio';
  manualReason: string;
};
