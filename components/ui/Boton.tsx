import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variante = 'principal' | 'secundario' | 'fantasma' | 'peligro' | 'punteado';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; icono?: ReactNode };

const clases: Record<Variante, string> = {
  principal: 'brillo bg-marino text-white shadow-boton hover:bg-[#13285e]',
  secundario: 'border border-control bg-white text-marino hover:border-azul-texto',
  fantasma: 'bg-transparent text-tenue hover:bg-neutro hover:text-marino',
  peligro: 'brillo bg-critico-texto text-white hover:bg-[#93281f]',
  punteado: 'border border-dashed border-punteado bg-fondo text-azul-oscuro hover:border-azul-texto',
};

export function Boton({ variante = 'principal', icono, children, className = '', type = 'button', ...resto }: Props) {
  return (
    <button
      type={type}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-[18px] text-sm font-bold transition-[background,border-color,opacity,color] duration-300 disabled:cursor-not-allowed disabled:opacity-45 ${clases[variante]} ${className}`}
      {...resto}
    >
      {icono}
      {children}
    </button>
  );
}
