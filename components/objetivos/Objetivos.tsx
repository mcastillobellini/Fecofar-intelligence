'use client';

import { useMemo } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useDatos } from '@/components/datos/DatosComerciales';
import { Encabezado } from '@/components/shell/Encabezado';
import { Chip } from '@/components/ui/Chip';
import { Numero } from '@/components/ui/Numero';
import { useToast } from '@/components/ui/Toast';
import { etiquetaEjercicio, etiquetaPeriodo, periodosEjercicio } from '@/lib/ejercicio';
import { formatoEntero, formatoMillones, formatoPorcentaje } from '@/lib/formato';
import { cumplimientoZona, ventaPorZonaEnMes, zonasVisibles, type EstadoZona } from '@/lib/inicio';
import type { Tono } from '@/lib/paleta';
import { tonos } from '@/lib/paleta';
import { Pestanas } from '@/components/ui/Pestanas';
import { CeldaObjetivo } from './CeldaObjetivo';
import { BalanceComercial } from './BalanceComercial';
import { CuantoFalta } from './CuantoFalta';
import { tonoCierre } from './modelo';

const ESTADOS: Record<Exclude<EstadoZona, 'sin_objetivo'>, { texto: string; tono: Tono }> = {
  adelantada: { texto: '↗ Adelantada', tono: 'exito' },
  en_ritmo: { texto: '→ En ritmo', tono: 'info' },
  atrasada: { texto: '↘ Atrasada', tono: 'critico' },
};

function Cumplimiento({ vendido, objetivo, tono }: { vendido: number; objetivo: number; tono: Tono }) {
  const porcentaje = objetivo > 0 ? (vendido / objetivo) * 100 : null;
  return (
    <div className="flex items-center justify-between gap-1.5 text-[11px] leading-4">
      <span className="truncate text-tenue">{formatoMillones(vendido)}</span>
      {porcentaje !== null && (
        <span className="font-bold" style={{ color: tonos[tono].texto }}>
          {formatoPorcentaje(porcentaje, 0)}
        </span>
      )}
    </div>
  );
}

const PESTANAS = [
  { id: 'objetivos', etiqueta: 'Objetivos' },
  { id: 'balance', etiqueta: 'Balance comercial' },
  { id: 'falta', etiqueta: 'Cuánto falta' },
] as const;
type PestanaObjetivos = (typeof PESTANAS)[number]['id'];

export function Objetivos() {
  const { hoy, rows, objetivos, guardarObjetivo } = useDatos();
  const { mostrar } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const pedida = params.get('tab');
  const tab: PestanaObjetivos = PESTANAS.some((p) => p.id === pedida) ? (pedida as PestanaObjetivos) : 'objetivos';

  const periodos = useMemo(() => (hoy ? periodosEjercicio(hoy) : []), [hoy]);
  const zonas = useMemo(() => (hoy ? zonasVisibles(objetivos, hoy) : []), [objetivos, hoy]);
  const periodoHoy = hoy.slice(0, 7);
  const ventas = useMemo(() => new Map(periodos.filter((p) => p <= periodoHoy).map((p) => [p, ventaPorZonaEnMes(rows, p)])), [rows, periodos, periodoHoy]);

  if (!hoy) return null;

  const objetivo = (zona: string, periodo: string) => objetivos[`${zona}::${periodo}`] ?? 0;
  const vendido = (zona: string, periodo: string) => ventas.get(periodo)?.get(zona) ?? 0;
  const transcurridos = periodos.filter((p) => p <= periodoHoy);

  const cargadas = zonas.reduce((acc, z) => acc + periodos.filter((p) => objetivo(z, p) > 0).length, 0);
  const objetivoEjercicio = zonas.reduce((acc, z) => acc + periodos.reduce((s, p) => s + objetivo(z, p), 0), 0);
  const objetivoTranscurrido = zonas.reduce((acc, z) => acc + transcurridos.reduce((s, p) => s + objetivo(z, p), 0), 0);
  const vendidoTranscurrido = zonas.reduce((acc, z) => acc + transcurridos.reduce((s, p) => s + vendido(z, p), 0), 0);

  const columnas = `128px repeat(${zonas.length}, minmax(116px, 1fr)) 124px`;
  const minimo = 128 + zonas.length * 116 + 124 + (zonas.length + 1) * 8 + 36;

  const guardar = (zona: string, periodo: string) => async (valor: number) => {
    try {
      await guardarObjetivo(zona, periodo, valor);
    } catch (e) {
      mostrar(`No se guardó el objetivo de la zona ${zona} (${etiquetaPeriodo(periodo).toLowerCase()}).`, 'error');
      throw e;
    }
  };

  return (
    <>
      <Encabezado titulo="Objetivos por zona" antetitulo={<span>{`Ejercicio ${etiquetaEjercicio(hoy)} · julio a junio`}</span>} />
      <div className="a-subir" style={{ animationDelay: '.05s' }}>
        <Pestanas
          pestanas={PESTANAS.map((p) => ({ id: p.id, etiqueta: p.etiqueta }))}
          activa={tab}
          alCambiar={(id) => router.push(`${pathname}?tab=${id}`, { scroll: false })}
          etiqueta="Vista de objetivos"
          idPanel="objetivos"
        />
      </div>
      {tab === 'balance' && <BalanceComercial />}
      {tab === 'falta' && <CuantoFalta />}
      {tab === 'objetivos' && (
        <>

      <section className="a-subir grid grid-cols-1 overflow-hidden rounded-3xl border border-linea bg-white shadow-calida sm:grid-cols-3" style={{ animationDelay: '.08s' }}>
        {[
          { titulo: 'Objetivo del ejercicio', valor: objetivoEjercicio, formato: formatoMillones, nota: `${formatoEntero(cargadas)} de ${formatoEntero(zonas.length * 12)} meses cargados` },
          { titulo: 'Objetivo a la fecha', valor: objetivoTranscurrido, formato: formatoMillones, nota: `Julio a ${etiquetaPeriodo(periodoHoy).split(' ')[0].toLowerCase()}, mes en curso completo` },
          {
            titulo: 'Vendido a la fecha',
            valor: vendidoTranscurrido,
            formato: formatoMillones,
            nota: objetivoTranscurrido > 0 ? `${formatoPorcentaje((vendidoTranscurrido / objetivoTranscurrido) * 100)} del objetivo a la fecha` : 'Sin objetivo para comparar',
          },
        ].map((k, i) => (
          <div key={k.titulo} className={`flex flex-col gap-1 p-5 ${i > 0 ? 'border-t border-linea sm:border-l sm:border-t-0' : ''}`}>
            <span className="text-xs font-bold uppercase tracking-[.08em] text-tenue">{k.titulo}</span>
            <Numero valor={k.valor} formato={k.formato} className="font-serif text-[28px] font-semibold leading-tight" retraso={150 + i * 80} />
            <span className="text-[13px] text-tenue">{k.nota}</span>
          </div>
        ))}
      </section>

      {cargadas === 0 && (
        <p className="a-subir m-0 rounded-2xl bg-azul-suave px-4 py-3 text-sm text-azul-texto" style={{ animationDelay: '.12s' }}>
          <b>Cargá el objetivo de cada zona.</b> Escribí el monto en la celda del mes: se guarda solo al salir de la celda o al dejar de escribir.
        </p>
      )}

      <section className="a-subir overflow-hidden rounded-3xl border border-linea bg-white shadow-calida" style={{ animationDelay: '.16s' }}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linea bg-fondo px-[18px] py-3 text-[13px]">
          <span className="font-bold">Objetivo neto sin IVA por zona y mes</span>
          <span className="text-tenue">Debajo de cada monto: lo vendido por fecha de carga y el % cumplido</span>
        </div>
        <div className="scroll-fino overflow-x-auto">
          <div role="table" aria-label="Objetivos por zona y mes" className="text-sm" style={{ minWidth: minimo }}>
            <div role="rowgroup">
              <div role="row" className="grid items-center gap-2 border-b border-linea px-[18px] py-3 text-xs font-bold uppercase tracking-[.08em] text-azul-oscuro" style={{ gridTemplateColumns: columnas }}>
                <span role="columnheader">Mes</span>
                {zonas.map((z) => (
                  <span key={z} role="columnheader" className="text-right">
                    Zona {z}
                  </span>
                ))}
                <span role="columnheader" className="text-right">
                  Total
                </span>
              </div>
            </div>
            <div role="rowgroup">
              {periodos.map((p, i) => {
                const enCurso = p === periodoHoy;
                const cerrado = p < periodoHoy;
                const totalObjetivo = zonas.reduce((s, z) => s + objetivo(z, p), 0);
                const totalVendido = zonas.reduce((s, z) => s + vendido(z, p), 0);
                return (
                  <div
                    key={p}
                    role="row"
                    className={`a-subir grid items-start gap-2 border-b border-neutro px-[18px] py-2.5 ${enCurso ? 'bg-azul-suave/50' : ''}`}
                    style={{ gridTemplateColumns: columnas, animationDelay: `${0.2 + i * 0.035}s`, animationDuration: '.55s' }}
                  >
                    <div role="rowheader" className="flex flex-col gap-1 pt-2">
                      <span className="font-bold capitalize">{etiquetaPeriodo(p)}</span>
                      <span>
                        {enCurso ? <Chip tono="info">En curso</Chip> : cerrado ? <span className="text-xs text-tenue">Cerrado</span> : <span className="text-xs text-tenue">Por venir</span>}
                      </span>
                    </div>
                    {zonas.map((z) => {
                      const obj = objetivo(z, p);
                      const vend = vendido(z, p);
                      const estado = enCurso && obj > 0 ? cumplimientoZona(ventas.get(p) ?? new Map(), objetivos, z, p, hoy).estado : null;
                      const tono: Tono = estado && estado !== 'sin_objetivo' ? ESTADOS[estado].tono : tonoCierre(obj > 0 ? (vend / obj) * 100 : 0);
                      return (
                        <div key={z} role="cell" className="flex min-w-0 flex-col gap-0.5">
                          <CeldaObjetivo valor={obj} etiqueta={`Objetivo zona ${z}, ${etiquetaPeriodo(p).toLowerCase()}`} alGuardar={guardar(z, p)} />
                          {(cerrado || enCurso) && (vend > 0 || obj > 0) && <Cumplimiento vendido={vend} objetivo={obj} tono={tono} />}
                          {enCurso && obj === 0 && <span className="text-right text-[11px] font-bold text-tenue">Cargá el objetivo</span>}
                          {estado && estado !== 'sin_objetivo' && (
                            <span className="text-right text-[11px] font-bold" style={{ color: tonos[ESTADOS[estado].tono].texto }}>
                              {ESTADOS[estado].texto}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    <div role="cell" className="flex flex-col gap-0.5 pt-2 text-right">
                      <span className="font-bold tabular-nums">{totalObjetivo > 0 ? formatoMillones(totalObjetivo) : '—'}</span>
                      {(cerrado || enCurso) && totalVendido > 0 && (
                        <span className="text-[11px] text-tenue">
                          {formatoMillones(totalVendido)}
                          {totalObjetivo > 0 && (
                            <b className="ml-1" style={{ color: tonos[tonoCierre((totalVendido / totalObjetivo) * 100)].texto }}>
                              {formatoPorcentaje((totalVendido / totalObjetivo) * 100, 0)}
                            </b>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div role="rowgroup">
              <div role="row" className="grid items-start gap-2 bg-fondo px-[18px] py-3.5" style={{ gridTemplateColumns: columnas }}>
                <span role="rowheader" className="font-bold">
                  Ejercicio
                </span>
                {zonas.map((z) => {
                  const obj = periodos.reduce((s, p) => s + objetivo(z, p), 0);
                  const vend = transcurridos.reduce((s, p) => s + vendido(z, p), 0);
                  return (
                    <div key={z} role="cell" className="flex flex-col gap-0.5 text-right">
                      <span className="font-bold tabular-nums">{obj > 0 ? formatoMillones(obj) : '—'}</span>
                      {vend > 0 && <span className="text-[11px] text-tenue">vendido {formatoMillones(vend)}</span>}
                    </div>
                  );
                })}
                <div role="cell" className="flex flex-col gap-0.5 text-right">
                  <span className="font-bold tabular-nums">{objetivoEjercicio > 0 ? formatoMillones(objetivoEjercicio) : '—'}</span>
                  {vendidoTranscurrido > 0 && <span className="text-[11px] text-tenue">vendido {formatoMillones(vendidoTranscurrido)}</span>}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
        </>
      )}
    </>
  );
}
