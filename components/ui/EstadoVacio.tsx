import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';

type Props = { titulo: string; texto?: ReactNode; accion?: ReactNode; icono?: ReactNode; compacto?: boolean };

export function EstadoVacio({ titulo, texto, accion, icono, compacto = false }: Props) {
  return (
    <div className={`flex flex-col items-center gap-2 text-center ${compacto ? 'px-4 py-6' : 'px-6 py-10'}`}>
      <span className="a-flotar flex h-12 w-12 items-center justify-center rounded-2xl bg-lavanda text-azul-texto" aria-hidden="true">
        {icono ?? <Inbox size={22} />}
      </span>
      <p className="m-0 text-[15px] font-bold text-marino">{titulo}</p>
      {texto && <p className="m-0 max-w-[380px] text-[13px] text-tenue">{texto}</p>}
      {accion && <div className="mt-2">{accion}</div>}
    </div>
  );
}
