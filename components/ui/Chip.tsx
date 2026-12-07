import type { ReactNode } from 'react';
import { tonos, type Tono } from '@/lib/paleta';

type Props = { tono?: Tono; children: ReactNode; className?: string; punto?: boolean; title?: string };

export function Chip({ tono = 'atencion', children, className = '', punto = false, title }: Props) {
  const t = tonos[tono];
  return (
    <span
      title={title}
      className={`inline-flex flex-none items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${className}`}
      style={{ background: t.fondo, color: t.texto }}
    >
      {punto && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ background: t.solido }} />}
      {children}
    </span>
  );
}

type ChipZonaProps = { zona: string; activa: boolean; alElegir: () => void; children?: ReactNode };

/** Chip de filtro de zona: marino cuando está elegido. */
export function ChipZona({ zona, activa, alElegir, children }: ChipZonaProps) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      onClick={alElegir}
      className={`h-9 rounded-full border px-3.5 text-[13px] font-bold transition-colors duration-300 ${
        activa ? 'border-marino bg-marino text-white' : 'border-control bg-white text-marino-medio hover:border-azul-texto'
      }`}
    >
      {children ?? zona}
    </button>
  );
}
