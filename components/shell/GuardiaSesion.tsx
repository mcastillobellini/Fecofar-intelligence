'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useDatos } from '@/components/datos/DatosComerciales';

/** Guardia del lado del cliente (spec 5.7): sin sesión, a /login. */
export function GuardiaSesion({ children }: { children: ReactNode }) {
  const { estado } = useDatos();
  const router = useRouter();

  useEffect(() => {
    if (estado === 'sin_sesion') router.replace('/login');
  }, [estado, router]);

  if (estado !== 'con_sesion') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-fondo" role="status" aria-live="polite">
        <div className="flex items-center gap-3 text-sm font-semibold text-tenue">
          <span className="a-girar h-5 w-5 rounded-full border-2 border-linea border-t-azul" aria-hidden="true" />
          {estado === 'cargando' ? 'Cargando…' : 'Llevándote al ingreso…'}
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
