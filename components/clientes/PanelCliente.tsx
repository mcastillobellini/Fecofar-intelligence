'use client';

import { useState, type ReactNode } from 'react';
import { PanelLateral } from '@/components/ui/PanelLateral';
import { Chip } from '@/components/ui/Chip';
import { Boton } from '@/components/ui/Boton';
import { etiquetaPeriodo } from '@/lib/ejercicio';
import type { FilaCliente } from './modelo';
import { ActividadMeses } from './ActividadMeses';

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs font-bold uppercase tracking-[.08em] text-azul-oscuro">{etiqueta}</dt>
      <dd className="m-0 text-sm text-marino">{children || <span className="text-tenue">—</span>}</dd>
    </div>
  );
}

type Props = {
  fila: FilaCliente | null;
  alCerrar: () => void;
  cambiarEstado: (id: string, estado: 'activo' | 'inactivo') => Promise<void>;
  alCambiar: (mensaje: string) => void;
};

/** Datos del cliente y el botón Dar de baja / Reactivar (spec 5.4). */
export function PanelCliente({ fila, alCerrar, cambiarEstado, alCambiar }: Props) {
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const c = fila?.base;
  const dadoDeBaja = c?.manualState === 'inactivo';

  const cambiar = async () => {
    if (!c) return;
    setGuardando(true);
    setError('');
    try {
      await cambiarEstado(c.id, dadoDeBaja ? 'activo' : 'inactivo');
      alCambiar(dadoDeBaja ? `${c.razonSocial} reactivado.` : `${c.razonSocial} dado de baja. Sale del control de inactividad.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el cambio.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <PanelLateral
      abierto={!!fila}
      alCerrar={alCerrar}
      titulo={c?.razonSocial || c?.nroCliente || ''}
      subtitulo={
        c && (
          <span className="flex flex-wrap items-center gap-2">
            N° {c.nroCliente}
            <Chip tono="marino">Zona {c.zona || '—'}</Chip>
            {fila && <Chip tono={fila.estado.tono}>{fila.estado.texto}</Chip>}
          </span>
        )
      }
      pie={
        c && (
          <>
            {error && (
              <p role="alert" className="m-0 mr-auto self-center text-[13px] font-semibold text-critico-texto">
                {error}
              </p>
            )}
            <Boton variante={dadoDeBaja ? 'principal' : 'peligro'} onClick={cambiar} disabled={guardando} aria-busy={guardando}>
              {guardando ? 'Guardando…' : dadoDeBaja ? 'Reactivar' : 'Dar de baja'}
            </Boton>
          </>
        )
      }
    >
      {fila && c && (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3 rounded-2xl bg-fondo p-4">
            <div className="flex items-baseline justify-between">
              <h3 className="m-0 text-[13px] font-bold">Últimos 12 meses</h3>
              <span className="text-xs text-tenue">
                {fila.inactividad?.lastActivePeriod ? `Último mes con compra: ${etiquetaPeriodo(fila.inactividad.lastActivePeriod)}` : 'Sin compras registradas'}
              </span>
            </div>
            <ActividadMeses meses={fila.meses} grande />
            {fila.ultimaCompra && <span className="text-[13px] text-marino-medio">Última compra: {fila.ultimaCompra}</span>}
          </section>
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-4">
            <Dato etiqueta="Vendedor">{c.vendedor}</Dato>
            <Dato etiqueta="CUIT">{c.cuit}</Dato>
            <div className="col-span-2">
              <Dato etiqueta="Domicilio">{c.domicilio}</Dato>
            </div>
            <Dato etiqueta="Localidad">{[c.localidad, c.codigoPostal].filter(Boolean).join(' · ')}</Dato>
            <Dato etiqueta="Provincia">{c.provincia}</Dato>
            <Dato etiqueta="Teléfono">{c.telefono}</Dato>
            <Dato etiqueta="Origen">{c.sourceFile}</Dato>
          </dl>
          <p className="m-0 rounded-xl bg-lavanda px-3.5 py-3 text-[13px] leading-relaxed text-marino-medio">
            {dadoDeBaja
              ? 'Está dado de baja: no cuenta como inactivo ni genera alertas. Si vuelve a comprar, reactivalo.'
              : !c.activo
                ? 'La base lo marca inactivo, así que queda fuera del control de inactividad.'
                : 'Dar de baja lo saca del control de inactividad y de las alertas. Se puede deshacer.'}
          </p>
        </div>
      )}
    </PanelLateral>
  );
}
