import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Las fechas se prueban siempre en la hora de Argentina. Se fija acá y no
// en el script de npm porque "TZ=... vitest" no funciona en Windows.
process.env.TZ = 'America/Argentina/Buenos_Aires';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(process.cwd()) } },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    env: { TZ: 'America/Argentina/Buenos_Aires' },
  },
});
