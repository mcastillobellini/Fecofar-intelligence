/** Pestañas de Control comercial y lo que comparten. */

export type PestanaControl = 'zonas' | 'cartera' | 'crecimiento' | 'concentracion' | 'lineas' | 'productos' | 'localidades' | 'pedidos' | 'datos';

export const PESTANAS_CONTROL: { id: PestanaControl; etiqueta: string; conZona: boolean }[] = [
  { id: 'zonas', etiqueta: 'Tablero de zonas', conZona: false },
  { id: 'cartera', etiqueta: 'Cartera', conZona: true },
  { id: 'crecimiento', etiqueta: 'Crecimiento real', conZona: true },
  { id: 'concentracion', etiqueta: 'Concentración', conZona: true },
  { id: 'lineas', etiqueta: 'Líneas y huecos', conZona: true },
  { id: 'productos', etiqueta: 'Productos', conZona: true },
  { id: 'localidades', etiqueta: 'Localidades', conZona: true },
  { id: 'pedidos', etiqueta: 'Pedidos', conZona: false },
  { id: 'datos', etiqueta: 'Control de datos', conZona: false },
];

export function pestanaControl(tab: string | null): PestanaControl {
  return PESTANAS_CONTROL.some((p) => p.id === tab) ? (tab as PestanaControl) : 'zonas';
}

export type ContextoControl = {
  hoy: string;
  periodoHoy: string;
  /** Los 12 períodos del ejercicio. */
  periodos: string[];
  /** Los del ejercicio hasta el mes en curso inclusive. */
  transcurridos: string[];
  /** Último mes cerrado. */
  cerrado: string;
  /**
   * Meses que se comparan contra el año anterior: los cerrados del ejercicio
   * (el mes en curso va a medias). En julio, que no tiene ninguno, junio.
   */
  comparables: string[];
  /** Los comparables dichos en palabras: "julio a noviembre". */
  rango: string;
  zona: string;
  zonas: string[];
  ejercicio: string;
  ejercicioAnterior: string;
};

/** "Zona 15" o "todas las zonas". */
export const nombreZona = (zona: string) => (zona ? `zona ${zona}` : 'todas las zonas');
