// Paleta FECOFAR (spec 4.2). Los mismos valores viven en tailwind.config.ts;
// este archivo los expone para SVG y estilos calculados.
// `azul` es solo gráfico: nunca va detrás de texto.

export const paleta = {
  marino: '#0f214e',
  marinoMedio: '#2b3b64',
  azul: '#0082c2',
  azulTexto: '#006da3',
  azulOscuro: '#005b8a',
  azulSuave: '#e3f1fa',
  celeste: '#67afe4',
  celesteTexto: '#9fc9ee',
  sobreMarino: '#c9d4ea',
  lavanda: '#eaeefb',
  periwinkle: '#778fdf',
  fondo: '#f5f7fb',
  linea: '#e3e8f2',
  control: '#d2d9e7',
  punteado: '#b9c4da',
  anterior: '#9aa6bf',
  tenue: '#56627e',
  grupo: '#67738f',
  neutro: '#edf1f8',
  filaHover: '#f2f7fd',
  blanco: '#ffffff',
} as const;

export type Tono = 'exito' | 'critico' | 'alto' | 'atencion' | 'prospecto' | 'baja' | 'info' | 'marino';

export const tonos: Record<Tono, { fondo: string; texto: string; solido: string }> = {
  exito: { fondo: '#e4f4ec', texto: '#0f6a48', solido: '#15805a' },
  critico: { fondo: '#fdeceb', texto: '#a8322a', solido: '#d2453a' },
  alto: { fondo: '#fdf3dc', texto: '#8a5a00', solido: '#c98a12' },
  atencion: { fondo: '#edf1f8', texto: '#2b3b64', solido: '#56627e' },
  prospecto: { fondo: '#eceffc', texto: '#4257b2', solido: '#778fdf' },
  baja: { fondo: '#eef0f3', texto: '#4a5468', solido: '#4a5468' },
  info: { fondo: '#e3f1fa', texto: '#006da3', solido: '#0082c2' },
  marino: { fondo: '#0f214e', texto: '#ffffff', solido: '#0f214e' },
};

export const curvas = {
  entrada: 'cubic-bezier(.22,1,.36,1)',
  rebote: 'cubic-bezier(.34,1.45,.64,1)',
  modal: 'cubic-bezier(.16,1,.3,1)',
} as const;
