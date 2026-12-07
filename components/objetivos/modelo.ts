import type { Tono } from '@/lib/paleta';

/** "$ 1.500.000" o "1500000" → 1500000; sin dígitos → 0. */
export function parsearMonto(texto: string): number {
  const digitos = texto.replace(/\D/g, '');
  return digitos ? Number(digitos) : 0;
}

/** 1500000 → "$ 1.500.000" (espacio de no separación); 0 → "". */
export function formatoMonto(valor: number): string {
  return valor > 0 ? `$ ${Math.round(valor).toLocaleString('es-AR')}` : '';
}

/** Mes cerrado: verde si llegó al objetivo, ámbar desde 70 %, rojo por debajo (mismos cortes que la página anterior). */
export function tonoCierre(porcentaje: number): Tono {
  if (porcentaje >= 100) return 'exito';
  if (porcentaje >= 70) return 'alto';
  return 'critico';
}
