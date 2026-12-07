'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { fechaLarga } from '@/lib/ejercicio';

type Props = {
  titulo: string;
  /** Texto antes de la fecha; por defecto, la fecha de hoy. */
  antetitulo?: ReactNode;
  acciones?: ReactNode;
  buscador?: boolean;
};

export function Encabezado({ titulo, antetitulo, acciones, buscador = false }: Props) {
  const { hoy, sesion, alertas } = useDatos();
  const router = useRouter();
  const [busqueda, setBusqueda] = useState('');

  const fecha = hoy ? fechaLarga(hoy) : '';
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="a-subir">
        <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-tenue">
          {antetitulo ?? <span>{fecha ? fecha.charAt(0).toUpperCase() + fecha.slice(1) : ' '}</span>}
          {sesion?.demo && <span className="rounded-full bg-azul-suave px-2 py-0.5 text-xs font-bold text-azul-texto">Datos de ejemplo</span>}
        </p>
        <h1 className="m-0 mt-1 font-serif text-[32px] font-semibold leading-tight">{titulo}</h1>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {buscador && (
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              const q = busqueda.trim();
              router.push(q ? `/reportes?tab=detalle&q=${encodeURIComponent(q)}` : '/reportes?tab=detalle');
            }}
            className="campo-caja flex h-11 min-w-[260px] items-center gap-2 rounded-xl border border-linea bg-white px-3.5 transition-shadow"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#56627e" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="M20 20l-4-4" />
            </svg>
            <label className="solo-lector" htmlFor="buscar-global">
              Buscar
            </label>
            <input
              id="buscar-global"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar cliente, zona o producto"
              className="flex-auto border-0 bg-transparent text-sm text-marino outline-none"
            />
          </form>
        )}
        <Link
          href="/reportes?tab=alertas"
          aria-label={alertas.length ? `Alertas: ${alertas.length}` : 'Alertas'}
          className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-linea bg-white text-tenue transition-colors hover:text-marino"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" />
          </svg>
          {alertas.length > 0 && (
            <>
              <span className="absolute right-[11px] top-2.5 h-2 w-2 rounded-full bg-critico-punto" aria-hidden="true" />
              <span className="a-ping absolute right-[11px] top-2.5 h-2 w-2 rounded-full bg-critico-punto" aria-hidden="true" />
            </>
          )}
        </Link>
        {acciones}
      </div>
    </header>
  );
}
