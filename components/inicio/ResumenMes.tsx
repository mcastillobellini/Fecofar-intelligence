'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ResumenInicio } from '@/lib/inicio';
import { Numero } from '@/components/ui/Numero';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { diasHabiles, diasHabilesTranscurridos } from '@/lib/fechas';
import { etiquetaEjercicio, mesCorto, nombreMes, periodoAnioAnterior } from '@/lib/ejercicio';
import { formatoEntero, formatoMillones, formatoPorcentaje, formatoVariacion } from '@/lib/formato';
import { paleta } from '@/lib/paleta';

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function Variacion({ actual, anterior, sufijo }: { actual: number; anterior: number; sufijo: string }) {
  const v = ((actual - anterior) / anterior) * 100;
  const sube = v >= 0;
  return (
    <span className={`text-[13px] font-semibold ${sube ? 'text-exito-texto' : 'text-critico-texto'}`}>
      {sube ? '↗' : '↘'} {formatoVariacion(v)} {sufijo}
    </span>
  );
}

function Kpi({ etiqueta, children, pie, rojo = false }: { etiqueta: string; children: ReactNode; pie: ReactNode; rojo?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5 bg-white p-5">
      <span className="text-xs font-bold uppercase tracking-[.12em] text-azul-texto">{etiqueta}</span>
      <span className={`font-serif text-[30px] font-semibold leading-tight ${rojo ? 'text-critico-texto' : ''}`}>{children}</span>
      <span className="text-[13px] text-tenue">{pie}</span>
    </div>
  );
}

type Props = { resumen: ResumenInicio; hoy: string; tamanoBase: number };

/** Tarjeta principal marino con el anillo de cumplimiento y la franja de 4 KPIs (spec 5.2). */
export function ResumenMes({ resumen: r, hoy, tamanoBase }: Props) {
  const habiles = diasHabiles(r.periodo);
  const transcurridos = diasHabilesTranscurridos(r.periodo, hoy);
  const pct = r.porcentajeTotal;
  const diferencia = pct !== null ? pct - r.ritmo : 0;
  const puntos = Math.round(Math.abs(diferencia));
  const ejercicioAnterior = etiquetaEjercicio(`${periodoAnioAnterior(r.periodo)}-01`);
  const cerrados = r.mesesCerrados;
  const rangoCerrado = cerrados.length ? `${mesCorto(cerrados[0])}–${mesCorto(cerrados[cerrados.length - 1])}` : '';

  return (
    <section className="a-subir grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1.7fr)]" style={{ animationDelay: '.08s' }}>
      <div className="relative flex flex-wrap items-center gap-[22px] overflow-hidden rounded-3xl bg-marino p-6 text-white">
        <div aria-hidden="true" className="a-latido absolute -right-10 -top-[50px] h-[200px] w-[200px] rounded-full bg-azul" style={{ filter: 'blur(50px)' }} />
        <ProgressRing
          valor={pct ?? 0}
          etiqueta={pct === null ? 'Cumplimiento del mes: sin objetivos cargados' : `Cumplimiento del mes: ${Math.round(pct)} por ciento`}
          color={paleta.celeste}
        >
          <span className="font-serif text-[30px] font-semibold">{pct === null ? '—' : <Numero valor={pct} formato={(n) => `${Math.round(n)}%`} />}</span>
          <span className="mt-1.5 text-[11px] font-bold tracking-[.08em] text-celeste-texto">DEL MES</span>
        </ProgressRing>
        <div className="relative flex min-w-[200px] flex-1 flex-col gap-2">
          <span className="text-xs font-bold uppercase tracking-[.14em] text-celeste-texto">{capital(nombreMes(r.periodo))} · objetivo total</span>
          {r.totalObjetivo > 0 ? (
            <>
              <span className="font-serif text-[22px] font-semibold">
                {formatoMillones(r.totalVendido)} de {formatoMillones(r.totalObjetivo)}
              </span>
              <span className="text-sm leading-[1.45] text-sobremarino">
                Ritmo esperado al día {transcurridos} de {habiles} hábiles: <strong>{formatoPorcentaje(r.ritmo, 0)}</strong>.{' '}
                {puntos === 0 ? (
                  <>Vas <strong>en ritmo</strong>.</>
                ) : (
                  <>
                    Vas <strong>{puntos} {puntos === 1 ? 'punto' : 'puntos'} {diferencia > 0 ? 'adelante' : 'atrás'}</strong>.
                  </>
                )}
              </span>
            </>
          ) : (
            <>
              <span className="font-serif text-[22px] font-semibold">Sin objetivos de {nombreMes(r.periodo)}</span>
              <span className="text-sm leading-[1.45] text-sobremarino">
                Cargá el objetivo de cada zona para ver el cumplimiento y el ritmo.{' '}
                <Link href="/objetivos" className="font-bold text-white underline underline-offset-2">
                  Ir a Objetivos
                </Link>
              </span>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-3xl bg-linea shadow-calida sm:grid-cols-2">
        <Kpi
          etiqueta="Venta neta del mes"
          pie={
            r.ventaMes === 0 ? (
              `Todavía no hay partes diarios de ${nombreMes(r.periodo)}`
            ) : r.ventaMesAnteriorProrrateada ? (
              <Variacion actual={r.ventaMes} anterior={r.ventaMesAnteriorProrrateada} sufijo={`vs. mismo mes ${ejercicioAnterior}, prorrateado`} />
            ) : (
              `Sin datos de ${nombreMes(r.periodo)} del ${ejercicioAnterior}`
            )
          }
        >
          <Numero valor={r.ventaMes} formato={formatoMillones} />
        </Kpi>
        <Kpi
          etiqueta="Clientes con compra"
          pie={
            tamanoBase > 0 ? (
              `de ${formatoEntero(tamanoBase)} en la base`
            ) : (
              <Link href="/clientes" className="font-semibold text-azul-oscuro underline underline-offset-2">
                Importá la base de clientes
              </Link>
            )
          }
        >
          <Numero valor={r.clientesConCompra} formato={formatoEntero} />
        </Kpi>
        <Kpi
          etiqueta="Inactivos 2+ meses"
          rojo={r.inactivos2 > 0}
          pie={
            tamanoBase > 0 ? (
              <span className={r.criticos > 0 ? 'font-semibold text-critico-texto' : ''}>
                {formatoEntero(r.criticos)} {r.criticos === 1 ? 'crítico' : 'críticos'} (6+ meses)
              </span>
            ) : (
              'Importá la base para ver inactividad'
            )
          }
        >
          <Numero valor={r.inactivos2} formato={formatoEntero} />
        </Kpi>
        <Kpi
          etiqueta="Acumulado ejercicio"
          pie={
            r.acumuladoCerradoAnterior > 0 ? (
              <Variacion actual={r.acumuladoCerrado} anterior={r.acumuladoCerradoAnterior} sufijo={`${rangoCerrado} vs. ${ejercicioAnterior}`} />
            ) : (
              'Julio a hoy'
            )
          }
        >
          <Numero valor={r.acumuladoEjercicio} formato={formatoMillones} />
        </Kpi>
      </div>
    </section>
  );
}
