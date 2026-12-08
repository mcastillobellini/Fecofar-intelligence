'use client';

import { useMemo } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { ChipVariacion } from '@/components/reportes/piezas';
import { tableroZonas, type FilaTablero } from '@/lib/tablero';
import { etiquetaPeriodo, nombreMes } from '@/lib/ejercicio';
import { formatoEntero, formatoMillones, formatoPorcentaje, formatoVariacion } from '@/lib/formato';
import { tonos } from '@/lib/paleta';
import { BarraPorcentaje, BotonCsv, Saldo, Tarjeta } from './piezas';
import type { ContextoControl } from './modelo';

const opcional = (v: number | null, f: (n: number) => string) => (v === null ? '-' : f(v));

/** "15", "15 y 16", "15, 16 y 17". */
const enumerar = (items: string[]) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`);

/** Lectura rápida: la mejor y la peor zona en cada control, cuando hay diferencia. */
function lecturas(filas: FilaTablero[]): string[] {
  const textos: string[] = [];
  const extremos = (campo: 'variacionUnidades' | 'cobertura') => {
    const conDato = filas.filter((f) => f[campo] !== null);
    if (conDato.length < 2) return null;
    const orden = [...conDato].sort((x, y) => (y[campo] as number) - (x[campo] as number));
    const mejor = orden[0];
    const peor = orden[orden.length - 1];
    return Math.round(mejor[campo] as number) === Math.round(peor[campo] as number) ? null : { mejor, peor };
  };
  const unidades = extremos('variacionUnidades');
  if (unidades) textos.push(`En unidades, la mejor zona es la ${unidades.mejor.zona} (${formatoVariacion(unidades.mejor.variacionUnidades!)}) y la más floja, la ${unidades.peor.zona} (${formatoVariacion(unidades.peor.variacionUnidades!)}).`);
  const cobertura = extremos('cobertura');
  if (cobertura) textos.push(`Mejor cobertura: zona ${cobertura.mejor.zona} (${formatoPorcentaje(cobertura.mejor.cobertura!, 0)}); la más baja, zona ${cobertura.peor.zona} (${formatoPorcentaje(cobertura.peor.cobertura!, 0)}).`);
  const conTop = filas.filter((f) => f.top10 !== null);
  const concentradas = conTop.filter((f) => f.top10! >= 60);
  if (concentradas.length && concentradas.length === conTop.length) textos.push('En todas las zonas, los 10 primeros clientes hacen más del 60 % de la venta.');
  else if (concentradas.length) textos.push(`Venta concentrada: en ${concentradas.length === 1 ? 'la zona' : 'las zonas'} ${enumerar(concentradas.map((f) => f.zona))}, los 10 primeros clientes hacen más del 60 % de la venta.`);
  const conDeuda = filas.filter((f) => f.deuda > 0).sort((x, y) => y.deuda - x.deuda);
  if (conDeuda.length) textos.push(`Mayor deuda del Balance: zona ${conDeuda[0].zona} (${formatoMillones(conDeuda[0].deuda)}).`);
  return textos;
}

export function PestanaTablero({ ctx, alElegirZona }: { ctx: ContextoControl; alElegirZona: (zona: string) => void }) {
  const { rows, clientBase, inactivos, objetivos, aumentos } = useDatos();
  const filas = useMemo(
    () => tableroZonas({ rows, clientBase, inactivos, objetivos, aumentos, hoy: ctx.hoy, zonas: ctx.zonas }),
    [rows, clientBase, inactivos, objetivos, aumentos, ctx.hoy, ctx.zonas],
  );
  const cerrado = nombreMes(ctx.cerrado);

  const columnas: Columna<FilaTablero>[] = [
    { id: 'zona', titulo: 'Zona', ancho: '80px', celda: (f) => <b>Zona {f.zona}</b> },
    { id: 'venta', titulo: 'Venta del mes', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => formatoMillones(f.ventaMes) },
    {
      id: 'cump',
      titulo: 'Cumplimiento',
      ancho: 'minmax(120px,1.1fr)',
      alinear: 'der',
      celda: (f) =>
        f.cumplimiento === null ? (
          <span className="text-tenue">Sin objetivo</span>
        ) : (
          <span className="flex flex-col items-end leading-tight">
            <b className="tabular-nums">{formatoPorcentaje(f.cumplimiento, 0)}</b>
            {f.proyeccion !== null && (
              <span className="text-xs" style={{ color: tonos[f.proyeccion >= 100 ? 'exito' : f.proyeccion >= 95 ? 'info' : 'critico'].texto }}>
                cierra en {formatoPorcentaje(f.proyeccion, 0)}
              </span>
            )}
          </span>
        ),
    },
    { id: 'pesos', titulo: 'Crec. en $', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => <ChipVariacion valor={f.variacionPesos} sinDato="—" /> },
    { id: 'unid', titulo: 'Crec. en unidades', ancho: 'minmax(0,1.1fr)', alinear: 'der', celda: (f) => <ChipVariacion valor={f.variacionUnidades} sinDato="—" /> },
    { id: 'cob', titulo: `Cobertura ${cerrado}`, ancho: 'minmax(140px,1.3fr)', alinear: 'der', celda: (f) => <BarraPorcentaje valor={f.cobertura} ancho={56} /> },
    { id: 'cart', titulo: `Cartera ${cerrado}`, ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => <Saldo valor={f.saldoCartera} formato={formatoEntero} /> },
    { id: 'top', titulo: 'Top 10', ancho: 'minmax(0,.8fr)', alinear: 'der', celda: (f) => (f.top10 === null ? '—' : formatoPorcentaje(f.top10, 0)) },
    {
      id: 'inac',
      titulo: 'Inactivos',
      ancho: 'minmax(0,.9fr)',
      alinear: 'der',
      celda: (f) => (
        <span className="tabular-nums">
          {formatoEntero(f.inactivos)}
          {f.criticos > 0 && <span className="ml-1 text-xs font-bold text-critico-texto">({formatoEntero(f.criticos)} crít.)</span>}
        </span>
      ),
    },
    { id: 'deuda', titulo: 'Deuda Balance', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => (f.deuda > 0 ? <b className="text-critico-texto">{formatoMillones(f.deuda)}</b> : <span className="text-tenue">—</span>) },
  ];

  const textos = lecturas(filas);

  return (
    <>
      {textos.length > 0 && (
        <section className="a-subir rounded-3xl bg-marino p-[22px] text-white" style={{ animationDelay: '.08s' }}>
          <h2 className="m-0 text-xs font-bold uppercase tracking-[.12em] text-celeste-texto">Lectura rápida</h2>
          <ul className="m-0 mt-2.5 flex list-none flex-col gap-1.5 p-0 text-[15px] leading-snug text-sobremarino">
            {textos.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      )}
      <Tarjeta
        titulo="Todas las zonas en una tabla"
        bajada={`Venta y cumplimiento del mes en curso (por fecha de carga, como Objetivos). Crecimiento y top 10: ${ctx.rango} (meses cerrados) contra los mismos meses del año anterior. Cobertura y cartera de ${etiquetaPeriodo(ctx.cerrado).toLowerCase()}, el último mes cerrado. Tocá una zona para ver su crecimiento.`}
        acciones={
          <BotonCsv
            nombre="tablero-de-zonas.csv"
            filas={() =>
              filas.map((f) => ({
                Zona: f.zona,
                'Venta del mes': Math.round(f.ventaMes),
                'Cumplimiento %': opcional(f.cumplimiento, (v) => v.toFixed(1)),
                'Proyección %': opcional(f.proyeccion, (v) => v.toFixed(1)),
                'Crecimiento en $ %': opcional(f.variacionPesos, (v) => v.toFixed(1)),
                'Crecimiento en unidades %': opcional(f.variacionUnidades, (v) => v.toFixed(1)),
                [`Cobertura ${ctx.cerrado} %`]: opcional(f.cobertura, (v) => v.toFixed(1)),
                [`Saldo de cartera ${ctx.cerrado}`]: f.saldoCartera ?? '-',
                'Top 10 clientes %': opcional(f.top10, (v) => v.toFixed(1)),
                'Inactivos 2+ meses': f.inactivos,
                Críticos: f.criticos,
                'Deuda Balance': Math.round(f.deuda),
              }))
            }
          />
        }
        sinRelleno
      >
        <TablaGrilla columnas={columnas} filas={filas} clave={(f) => f.zona} etiqueta="Tablero de zonas" alClicFila={(f) => alElegirZona(f.zona)} minimo={1240} />
      </Tarjeta>
    </>
  );
}
