'use client';

import { useMemo } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { Chip } from '@/components/ui/Chip';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { BotonCsv, FilaKpis, Kpi, Tarjeta } from '@/components/control/piezas';
import { cierreProyectado, cuantoFalta, type CierreEjercicio, type CuantoFalta as Falta, type EstadoFalta } from '@/lib/balance';
import { etiquetaPeriodo, nombreMes, periodoAnioAnterior, periodosEjercicio } from '@/lib/ejercicio';
import { diasHabiles, diasHabilesTranscurridos } from '@/lib/fechas';
import { formatoEntero, formatoMillones, formatoPorcentaje } from '@/lib/formato';
import { ventaPorZonaEnMes, zonasVisibles } from '@/lib/inicio';
import type { Tono } from '@/lib/paleta';

const ESTADO: Record<EstadoFalta, { texto: string; tono: Tono }> = {
  cumplido: { texto: 'Cumplido', tono: 'exito' },
  alcanzable: { texto: 'A este ritmo llega', tono: 'info' },
  exigente: { texto: 'Tiene que acelerar', tono: 'critico' },
  sin_objetivo: { texto: 'Sin objetivo', tono: 'atencion' },
};

const TOTAL = 'Total';

/** Cuánto le falta a cada zona para el objetivo del mes y a qué cierre de junio va. */
export function CuantoFalta() {
  const { hoy, rows, objetivos } = useDatos();
  const periodoHoy = hoy.slice(0, 7);
  const periodos = useMemo(() => periodosEjercicio(hoy), [hoy]);
  const zonas = useMemo(() => zonasVisibles(objetivos, hoy), [objetivos, hoy]);

  const faltas = useMemo(() => {
    const ventas = ventaPorZonaEnMes(rows, periodoHoy);
    const filas = zonas.map((z) => cuantoFalta(z, ventas.get(z) ?? 0, objetivos[`${z}::${periodoHoy}`] ?? null, periodoHoy, hoy));
    const conObjetivo = filas.filter((f) => f.objetivo !== null);
    const total = cuantoFalta(
      TOTAL,
      conObjetivo.reduce((a, f) => a + f.vendido, 0),
      conObjetivo.reduce((a, f) => a + (f.objetivo ?? 0), 0) || null,
      periodoHoy,
      hoy,
    );
    return { filas, total };
  }, [rows, zonas, objetivos, periodoHoy, hoy]);

  const cierres = useMemo(() => {
    const todos = [...periodos, ...periodos.map(periodoAnioAnterior)];
    const ventas = new Map(todos.map((p) => [p, ventaPorZonaEnMes(rows, p)]));
    const porZona = (zona: string) => new Map(todos.map((p) => [p, ventas.get(p)?.get(zona) ?? 0]));
    const filas = zonas.map((z) => cierreProyectado(z, periodos, hoy, porZona(z), objetivos));
    const sumar = (campo: 'vendidoCerrado' | 'proyeccionMes' | 'estimadoResto' | 'cierreEstimado') => filas.reduce((a, f) => a + f[campo], 0);
    const objetivo = filas.reduce((a, f) => a + (f.objetivoEjercicio ?? 0), 0) || null;
    const total: CierreEjercicio = {
      zona: TOTAL,
      vendidoCerrado: sumar('vendidoCerrado'),
      proyeccionMes: sumar('proyeccionMes'),
      estimadoResto: sumar('estimadoResto'),
      cierreEstimado: sumar('cierreEstimado'),
      factorCrecimiento: null,
      objetivoEjercicio: objetivo,
      cumplimientoEstimado: objetivo ? (sumar('cierreEstimado') / objetivo) * 100 : null,
    };
    return { filas, total };
  }, [rows, zonas, periodos, hoy, objetivos]);

  if (!hoy) return null;
  const restantes = Math.max(0, diasHabiles(periodoHoy) - diasHabilesTranscurridos(periodoHoy, hoy));
  const nombre = (z: string) => (z === TOTAL ? <b>Total</b> : <b>Zona {z}</b>);

  const columnasFalta: Columna<Falta>[] = [
    { id: 'zona', titulo: 'Zona', ancho: '90px', celda: (f) => nombre(f.zona) },
    { id: 'obj', titulo: 'Objetivo del mes', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => (f.objetivo === null ? <span className="text-tenue">—</span> : formatoMillones(f.objetivo)) },
    { id: 'vend', titulo: 'Vendido', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => formatoMillones(f.vendido) },
    { id: 'falta', titulo: 'Falta', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => (f.objetivo === null ? '—' : <b>{formatoMillones(f.falta)}</b>) },
    { id: 'nec', titulo: 'Hace falta por día hábil', ancho: 'minmax(0,1.2fr)', alinear: 'der', celda: (f) => (f.necesarioPorDia === null ? '—' : formatoMillones(f.necesarioPorDia)) },
    { id: 'ritmo', titulo: 'Viene vendiendo por día', ancho: 'minmax(0,1.2fr)', alinear: 'der', celda: (f) => (f.ritmoPorDia === null ? '—' : formatoMillones(f.ritmoPorDia)) },
    {
      id: 'estado',
      titulo: 'Estado',
      ancho: '200px',
      alinear: 'der',
      celda: (f) => (
        <Chip tono={ESTADO[f.estado].tono} punto>
          {ESTADO[f.estado].texto}
          {f.estado === 'exigente' && f.necesarioPorDia && f.ritmoPorDia ? ` ×${(f.necesarioPorDia / f.ritmoPorDia).toLocaleString('es-AR', { maximumFractionDigits: 1 })}` : ''}
        </Chip>
      ),
    },
  ];

  const columnasCierre: Columna<CierreEjercicio>[] = [
    { id: 'zona', titulo: 'Zona', ancho: '90px', celda: (c) => nombre(c.zona) },
    { id: 'cerr', titulo: 'Meses cerrados', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (c) => formatoMillones(c.vendidoCerrado) },
    { id: 'mes', titulo: `${nombreMes(periodoHoy)} proyectado`, ancho: 'minmax(0,1fr)', alinear: 'der', celda: (c) => formatoMillones(c.proyeccionMes) },
    { id: 'resto', titulo: 'Resto estimado', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (c) => formatoMillones(c.estimadoResto) },
    { id: 'cierre', titulo: 'Cierre estimado', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (c) => <b>{formatoMillones(c.cierreEstimado)}</b> },
    { id: 'obj', titulo: 'Objetivo del ejercicio', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (c) => (c.objetivoEjercicio ? formatoMillones(c.objetivoEjercicio) : '—') },
    {
      id: 'cump',
      titulo: 'Cumplimiento estimado',
      ancho: '170px',
      alinear: 'der',
      celda: (c) =>
        c.cumplimientoEstimado === null ? (
          <span className="text-tenue">—</span>
        ) : (
          <Chip tono={c.cumplimientoEstimado >= 100 ? 'exito' : c.cumplimientoEstimado >= 95 ? 'info' : 'critico'}>{formatoPorcentaje(c.cumplimientoEstimado, 0)}</Chip>
        ),
    },
  ];

  if (faltas.total.objetivo === null && cierres.total.objetivoEjercicio === null) {
    return (
      <div className="a-subir rounded-3xl border border-linea bg-white">
        <EstadoVacio titulo="Sin objetivos cargados" texto="Cargá los objetivos del mes en la primera pestaña para ver cuánto falta." />
      </div>
    );
  }

  return (
    <>
      <FilaKpis columnas={3}>
        <Kpi titulo="Falta para el objetivo" valor={faltas.total.objetivo === null ? null : faltas.total.falta} formato={formatoMillones} nota={`Zonas con objetivo en ${nombreMes(periodoHoy)}`} />
        <Kpi titulo="Días hábiles que quedan" valor={restantes} formato={formatoEntero} nota="Sin contar hoy · de lunes a viernes; los feriados todavía cuentan como hábiles" retraso={0.08} />
        <Kpi
          titulo="Hace falta por día hábil"
          valor={faltas.total.necesarioPorDia}
          formato={formatoMillones}
          nota={faltas.total.ritmoPorDia !== null ? `Hoy se viene vendiendo ${formatoMillones(faltas.total.ritmoPorDia)} por día` : undefined}
          retraso={0.16}
        />
      </FilaKpis>

      <Tarjeta
        titulo={`Cuánto falta en ${etiquetaPeriodo(periodoHoy).toLowerCase()}`}
        bajada="Lo vendido es por fecha de carga, como en Objetivos. «Tiene que acelerar ×1,4» quiere decir que tiene que vender 1,4 veces lo que viene vendiendo por día."
        acciones={
          <BotonCsv
            nombre={`cuanto-falta-${periodoHoy}.csv`}
            filas={() =>
              [...faltas.filas, faltas.total].map((f) => ({
                Zona: f.zona,
                Objetivo: f.objetivo ?? '-',
                Vendido: Math.round(f.vendido),
                Falta: Math.round(f.falta),
                'Por día hábil necesario': f.necesarioPorDia === null ? '-' : Math.round(f.necesarioPorDia),
                'Ritmo por día': f.ritmoPorDia === null ? '-' : Math.round(f.ritmoPorDia),
                Estado: ESTADO[f.estado].texto,
              }))
            }
          />
        }
        sinRelleno
      >
        <TablaGrilla columnas={columnasFalta} filas={[...faltas.filas, faltas.total]} clave={(f) => f.zona} etiqueta="Cuánto falta por zona" claseFila={(f) => (f.zona === TOTAL ? 'bg-fondo' : '')} minimo={960} />
      </Tarjeta>

      <Tarjeta
        titulo="A qué cierre de junio vamos"
        bajada={`Estimación: los meses cerrados, ${nombreMes(periodoHoy)} llevado al cierre por días hábiles y los meses que faltan como el mismo mes del año anterior, multiplicado por el crecimiento de los meses cerrados. Sin año anterior se usa el promedio de lo cerrado. Es una orientación, no un objetivo.`}
        retraso={0.16}
        acciones={
          <BotonCsv
            nombre="cierre-estimado.csv"
            filas={() =>
              [...cierres.filas, cierres.total].map((c) => ({
                Zona: c.zona,
                'Meses cerrados': Math.round(c.vendidoCerrado),
                'Mes en curso proyectado': Math.round(c.proyeccionMes),
                'Resto estimado': Math.round(c.estimadoResto),
                'Cierre estimado': Math.round(c.cierreEstimado),
                'Objetivo del ejercicio': c.objetivoEjercicio ?? '-',
                'Cumplimiento estimado %': c.cumplimientoEstimado === null ? '-' : Number(c.cumplimientoEstimado.toFixed(1)),
              }))
            }
          />
        }
        sinRelleno
      >
        <TablaGrilla columnas={columnasCierre} filas={[...cierres.filas, cierres.total]} clave={(c) => c.zona} etiqueta="Cierre estimado del ejercicio por zona" claseFila={(c) => (c.zona === TOTAL ? 'bg-fondo' : '')} minimo={960} />
      </Tarjeta>
    </>
  );
}
