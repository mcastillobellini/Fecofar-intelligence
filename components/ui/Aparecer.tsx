import type { CSSProperties, ElementType, ReactNode } from 'react';

type Props = {
  children: ReactNode;
  retraso?: number;
  variante?: 'subir' | 'entrarIzq';
  como?: ElementType;
  className?: string;
  style?: CSSProperties;
};

/** Entrada escalonada de un bloque (movimiento.jsx de Cody). `retraso` en segundos. */
export function Aparecer({ children, retraso = 0, variante = 'subir', como: Como = 'div', className = '', style }: Props) {
  return (
    <Como className={`${variante === 'subir' ? 'a-subir' : 'a-entrarIzq'} ${className}`} style={{ animationDelay: `${retraso}s`, ...style }}>
      {children}
    </Como>
  );
}
