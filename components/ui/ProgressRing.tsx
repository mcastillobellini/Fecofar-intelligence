import type { CSSProperties, ReactNode } from 'react';

type Props = {
  /** Porcentaje 0–100 (se recorta a 100 para el trazo). */
  valor: number;
  tamano?: number;
  grosor?: number;
  color?: string;
  fondo?: string;
  retraso?: number;
  etiqueta: string;
  children?: ReactNode;
};

/** Anillo de progreso que se dibuja al entrar (ProgressRing de Cody). */
export function ProgressRing({ valor, tamano = 132, grosor = 12, color = '#67afe4', fondo = 'rgba(255,255,255,.14)', retraso = 0.3, etiqueta, children }: Props) {
  const radio = (tamano - grosor) / 2 - 2;
  const circunferencia = 2 * Math.PI * radio;
  const pct = Number.isFinite(valor) ? Math.max(0, Math.min(100, valor)) : 0;
  const offset = circunferencia * (1 - pct / 100);
  const centro = tamano / 2;
  const estilo = {
    strokeDashoffset: offset,
    transform: 'rotate(-90deg)',
    transformOrigin: `${centro}px ${centro}px`,
    animation: `anillo 1.6s var(--e-entrada) ${retraso}s both`,
    '--anillo-desde': String(circunferencia),
  } as CSSProperties;

  return (
    <div role="img" aria-label={etiqueta} className="relative flex-none" style={{ width: tamano, height: tamano }}>
      <svg width={tamano} height={tamano} viewBox={`0 0 ${tamano} ${tamano}`} aria-hidden="true" className="block">
        <circle cx={centro} cy={centro} r={radio} fill="none" stroke={fondo} strokeWidth={grosor} />
        {pct > 0 && (
          <circle
            cx={centro}
            cy={centro}
            r={radio}
            fill="none"
            stroke={color}
            strokeWidth={grosor}
            strokeLinecap="round"
            strokeDasharray={circunferencia}
            style={estilo}
          />
        )}
      </svg>
      {children && (
        <div aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          {children}
        </div>
      )}
    </div>
  );
}
