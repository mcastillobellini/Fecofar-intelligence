'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { CommercialRow, ImportSummary } from '@/lib/types';
import { Boton } from '@/components/ui/Boton';
import { Chip } from '@/components/ui/Chip';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { Modal } from '@/components/ui/Modal';
import { fechaCorta } from '@/lib/ejercicio';
import { formatoEntero } from '@/lib/formato';
import { dayKey } from '@/lib/utils';
import { SIN_ZONA, cargasPorZona } from './modelo';

type Props = {
  imports: ImportSummary[];
  rows: CommercialRow[];
  borrar: (item: ImportSummary) => Promise<string>;
  alBorrar: (mensaje: string) => void;
};

const VISIBLES_ANTERIORES = 3;

function BotonBorrar({ item, alPedir }: { item: ImportSummary; alPedir: (i: ImportSummary) => void }) {
  return (
    <button
      type="button"
      onClick={() => alPedir(item)}
      aria-label={`Eliminar ${item.fileName}`}
      title="Eliminar carga"
      className="flex h-10 w-10 flex-none items-center justify-center rounded-xl text-tenue transition-colors hover:bg-critico-suave hover:text-critico-texto"
    >
      <Trash2 size={18} aria-hidden="true" />
    </button>
  );
}

function TarjetaZona({ zona, cargas, alPedir, retraso }: { zona: string; cargas: ImportSummary[]; alPedir: (i: ImportSummary) => void; retraso: number }) {
  const [abierta, setAbierta] = useState(false);
  const [ultima, ...anteriores] = cargas;
  const visibles = abierta ? anteriores : anteriores.slice(0, VISIBLES_ANTERIORES);
  const diario = ultima.loadMode === 'daily';

  return (
    <article className="a-subir flex flex-col gap-3 rounded-3xl border border-linea bg-white p-5" style={{ animationDelay: `${retraso}s` }}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 font-serif text-lg font-semibold">{zona === SIN_ZONA ? 'Sin zona' : `Zona ${zona}`}</h3>
        <span className="text-[13px] text-tenue">
          {formatoEntero(cargas.length)} {cargas.length === 1 ? 'carga' : 'cargas'}
        </span>
      </div>
      <div className="flex items-start gap-3 rounded-2xl bg-fondo p-3.5">
        <div className="min-w-0 flex-auto">
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            <Chip tono={diario ? 'info' : 'atencion'}>{diario ? 'Parte diario' : 'Consumo histórico'}</Chip>
            <span className="text-xs font-bold uppercase tracking-[.08em] text-azul-oscuro">Última</span>
          </div>
          <div className="truncate text-sm font-bold" title={ultima.fileName}>
            {ultima.fileName}
          </div>
          <div className="text-[13px] text-tenue">
            Carga {fechaCorta(dayKey(ultima.operationDate))} · {formatoEntero(ultima.rowsImported)} renglones
          </div>
          {ultima.notes && <div className="mt-1 text-[13px] text-marino-medio">Obs.: {ultima.notes}</div>}
        </div>
        <BotonBorrar item={ultima} alPedir={alPedir} />
      </div>
      {visibles.length > 0 && (
        <ul className="m-0 flex list-none flex-col p-0">
          {visibles.map((item, i) => (
            <li key={`${item.fileHash}-${i}`} className="fila flex items-center gap-2 rounded-xl border-t border-neutro px-1 py-1.5 first:border-t-0">
              <div className="min-w-0 flex-auto leading-snug">
                <div className="truncate text-[13px] font-bold" title={item.fileName}>
                  {item.fileName}
                </div>
                <div className="text-xs text-tenue">
                  {fechaCorta(dayKey(item.operationDate))} · {formatoEntero(item.rowsImported)} renglones{item.loadMode === 'daily' ? '' : ' · histórico'}
                </div>
              </div>
              <BotonBorrar item={item} alPedir={alPedir} />
            </li>
          ))}
        </ul>
      )}
      {anteriores.length > VISIBLES_ANTERIORES && (
        <button type="button" onClick={() => setAbierta((a) => !a)} className="w-fit text-[13px] font-bold text-azul-oscuro underline-offset-2 hover:underline" aria-expanded={abierta}>
          {abierta ? 'Ver menos' : `Ver ${formatoEntero(anteriores.length - VISIBLES_ANTERIORES)} anteriores más`}
        </button>
      )}
    </article>
  );
}

export function HistorialCargas({ imports, rows, borrar, alBorrar }: Props) {
  const [aBorrar, setABorrar] = useState<ImportSummary | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState('');
  const [sacudir, setSacudir] = useState(0);
  const grupos = cargasPorZona(imports, rows);

  const otraCopia = aBorrar ? imports.some((i) => i !== aBorrar && i.fileHash === aBorrar.fileHash) : false;
  const renglones = aBorrar ? rows.filter((r) => r.fileHash === aBorrar.fileHash).length : 0;

  const cerrar = () => {
    if (borrando) return;
    setABorrar(null);
    setError('');
  };

  const confirmar = async () => {
    if (!aBorrar) return;
    setBorrando(true);
    setError('');
    try {
      const mensaje = await borrar(aBorrar);
      setABorrar(null);
      alBorrar(mensaje);
    } catch (e) {
      // Si Supabase no borró nada (falta la política DELETE), la pantalla no se toca.
      setError(e instanceof Error ? e.message : 'No se pudo eliminar la carga.');
      setSacudir((s) => s + 1);
    } finally {
      setBorrando(false);
    }
  };

  return (
    <section className="flex flex-col gap-3.5">
      <div className="a-subir flex flex-wrap items-baseline justify-between gap-2" style={{ animationDelay: '.3s' }}>
        <h2 className="m-0 font-serif text-xl font-semibold">Historial de cargas</h2>
        <span className="text-[13px] text-tenue">Por zona: la última carga y las anteriores</span>
      </div>
      {grupos.length === 0 ? (
        <div className="a-subir rounded-3xl border border-linea bg-white" style={{ animationDelay: '.34s' }}>
          <EstadoVacio compacto titulo="Todavía no se cargó ningún archivo" texto="Cada parte diario y cada consumo histórico que subas va a aparecer acá, agrupado por zona." />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {grupos.map(([zona, cargas], i) => (
            <TarjetaZona key={zona} zona={zona} cargas={cargas} alPedir={setABorrar} retraso={0.34 + i * 0.05} />
          ))}
        </div>
      )}

      <Modal
        abierto={aBorrar !== null}
        alCerrar={cerrar}
        titulo="¿Eliminar esta carga?"
        descripcion={aBorrar?.fileName}
        icono={<Trash2 size={22} aria-hidden="true" />}
        ancho={480}
        sacudir={sacudir}
        pie={
          <>
            <Boton variante="secundario" onClick={cerrar} disabled={borrando} data-autofoco>
              Cancelar
            </Boton>
            <Boton variante="peligro" onClick={confirmar} disabled={borrando} aria-busy={borrando}>
              {borrando ? 'Eliminando…' : 'Eliminar'}
            </Boton>
          </>
        }
      >
        <p className="m-0 text-sm leading-relaxed text-marino-medio">
          {otraCopia
            ? 'Hay otra copia de este mismo archivo en el historial: se borra solo esta entrada y las ventas quedan como están.'
            : `Se borran el archivo y sus ${formatoEntero(renglones)} renglones de ventas. No se puede deshacer.`}
        </p>
        {error && (
          <p role="alert" className="m-0 rounded-xl bg-critico-suave px-3.5 py-2.5 text-[13px] font-bold text-critico-texto">
            {error}
          </p>
        )}
      </Modal>
    </section>
  );
}
