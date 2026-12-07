'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { TipoCarga } from '@/components/datos/DatosComerciales';
import { ModalCarga } from './ModalCarga';

const TIPOS: TipoCarga[] = ['parte', 'historico', 'precios', 'base'];

/** Abre el modal de carga cuando la URL trae `?subir=parte|historico|precios|base`, desde cualquier pantalla. */
export function ControladorCargas() {
  const parametros = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const pedido = parametros.get('subir') as TipoCarga | null;
  const tipo = pedido && TIPOS.includes(pedido) ? pedido : null;

  const cerrar = () => {
    const resto = new URLSearchParams(parametros.toString());
    resto.delete('subir');
    const query = resto.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return <ModalCarga tipo={tipo} alCerrar={cerrar} />;
}

/** Link interno que abre el modal de carga conservando la pantalla y sus parámetros. */
export function useAbrirCarga() {
  const parametros = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  return (tipo: TipoCarga) => {
    const nuevos = new URLSearchParams(parametros.toString());
    nuevos.set('subir', tipo);
    router.push(`${pathname}?${nuevos.toString()}`, { scroll: false });
  };
}
