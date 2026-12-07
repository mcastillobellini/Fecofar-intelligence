import type { Config } from 'tailwindcss';

// Tokens del spec 4.2 con nombres en castellano. Mismos valores en lib/paleta.ts.
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        marino: { DEFAULT: '#0f214e', medio: '#2b3b64' },
        azul: { DEFAULT: '#0082c2', texto: '#006da3', oscuro: '#005b8a', suave: '#e3f1fa' },
        celeste: { DEFAULT: '#67afe4', texto: '#9fc9ee' },
        sobremarino: '#c9d4ea',
        lavanda: '#eaeefb',
        periwinkle: '#778fdf',
        fondo: '#f5f7fb',
        linea: '#e3e8f2',
        control: '#d2d9e7',
        punteado: '#b9c4da',
        tenue: '#56627e',
        grupo: '#67738f',
        neutro: '#edf1f8',
        filahover: '#f2f7fd',
        exito: { suave: '#e4f4ec', texto: '#0f6a48', solido: '#15805a' },
        critico: { suave: '#fdeceb', texto: '#a8322a', punto: '#d2453a' },
        alto: { suave: '#fdf3dc', texto: '#8a5a00' },
        atencion: { suave: '#edf1f8', texto: '#2b3b64' },
        prospecto: { suave: '#eceffc', texto: '#4257b2' },
        baja: { suave: '#eef0f3', texto: '#4a5468' },
      },
      fontFamily: {
        sans: ['var(--fuente-texto)', 'system-ui', 'sans-serif'],
        serif: ['var(--fuente-titulos)', 'Georgia', 'serif'],
      },
      boxShadow: {
        calida: '0 10px 30px -4px rgba(15,33,78,.08), 0 4px 12px -2px rgba(15,33,78,.04)',
        boton: '0 10px 24px -10px rgba(15,33,78,.55)',
        modal: '0 30px 60px -20px rgba(15,33,78,.45)',
        toast: '0 20px 40px -16px rgba(15,33,78,.6)',
        panel: '-24px 0 60px -20px rgba(15,33,78,.35)',
      },
      transitionTimingFunction: {
        entrada: 'cubic-bezier(.22,1,.36,1)',
        rebote: 'cubic-bezier(.34,1.45,.64,1)',
        modal: 'cubic-bezier(.16,1,.3,1)',
      },
    },
  },
  plugins: [],
};

export default config;
