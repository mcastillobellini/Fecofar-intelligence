'use client';

import { useMemo } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { ChipVariacion } from '@/components/reportes/piezas';
import { comparativoUnidades, descomposicionVariacion, type Descomposicion, type Par } from '@/lib/crecimiento';
import { nombreMes } from '@/lib/ejercicio';
import { formatoEntero, formatoMillones, formatoPesos, formatoPorcentaje } from '@/lib/formato';
import { Aviso, BarrasComparadas, BotonCsv, FilaKpis, Kpi, Tarjeta } from './piezas';
import { nombreZona, type ContextoControl } from './modelo';

const cuanto = (v: number | null) => `un ${formatoPorcentaje(Math.abs(v ?? 0), 1)}`;
const masMenos = (v: number | null) => ((v ?? 0) >= 0 ? 'más' : 'menos');

/** La variación contada en una oración, para quien no mira tablas. */
function oracion(d: Descomposicion): string {
  if (d.venta.variacion === null) return 'No hay ventas del ejercicio anterior en los mismos meses para comparar.';
  const clientes = `compraron ${cuanto(d.clientes.variacion)} ${masMenos(d.clientes.variacion)} clientes por mes`;
  const porCliente = d.unidadesPorCliente
    ? `cada uno llevó ${cuanto(d.unidadesPorCliente.variacion)} ${masMenos(d.unidadesPorCliente.variacion)} de unidades`
    : `cada uno gastó ${cuanto(d.ventaPorCliente.variacion)} ${masMenos(d.ventaPorCliente.variacion)}`;
  const precio = d.precioPorUnidad ? ` y el precio por unidad ${(d.precioPorUnidad.variacion ?? 0) >= 0 ? 'subió' : 'bajó'} ${cuanto(d.precioPorUnidad.variacion)}` : '';
  return `La venta en pesos ${d.venta.variacion >= 0 ? 'subió' : 'bajó'} ${cuanto(d.venta.variacion)}: ${clientes}, ${porCliente}${precio}.`;
}

function Factor({ titulo, par, formato, signo }: { titulo: string; par: Par | null; formato: (v: number) => string; signo?: string }) {
  return (
    <div className="flex items-center gap-3">
      {signo && <span className="font-serif text-3xl text-punteado" aria-hidden="true">{signo}</span>}
      <div className="flex min-w-[150px] flex-col gap-1 rounded-2xl border border-linea bg-fondo p-4">
        <span className="text-xs font-bold uppercase tracking-[.08em] text-tenue">{titulo}</span>
        {par ? (
          <>
            <span className="font-serif text-2xl font-semibold leading-tight">{formato(par.actual)}</span>
            <span className="text-xs text-tenue">antes {formato(par.anterior)}</span>
            <ChipVariacion valor={par.variacion} className="self-start" sinDato="—" />
          </>
        ) : (
          <span className="text-[13px] leading-snug text-tenue">Sin unidades en los dos ejercicios</span>
        )}
      </div>
    </div>
  );
}

const decimal = (v: number) => v.toLocaleString('es-AR', { maximumFractionDigits: 1 });

export function PestanaCrecimiento({ ctx }: { ctx: ContextoControl }) {
  const { rows } = useDatos();
  // La comparación usa solo meses cerrados; el gráfico muestra el ejercicio entero.
  const unidades = useMemo(() => comparativoUnidades(rows, ctx.zona, ctx.comparables, ctx.cerrado), [rows, ctx.zona, ctx.comparables, ctx.cerrado]);
  const serie = useMemo(() => comparativoUnidades(rows, ctx.zona, ctx.periodos, ctx.periodoHoy).serie, [rows, ctx.zona, ctx.periodos, ctx.periodoHoy]);
  const desc = useMemo(() => descomposicionVariacion(rows, ctx.zona, ctx.comparables, ctx.cerrado), [rows, ctx.zona, ctx.comparables, ctx.cerrado]);
  const porZona = useMemo(
    () => (ctx.zona === '' ? ctx.zonas.map((zona) => ({ zona, d: descomposicionVariacion(rows, zona, ctx.comparables, ctx.cerrado) })) : []),
    [rows, ctx.zona, ctx.zonas, ctx.comparables, ctx.cerrado],
  );
  const rango = ctx.rango;

  const columnas: Columna<{ zona: string; d: Descomposicion }>[] = [
    { id: 'zona', titulo: 'Zona', ancho: '90px', celda: (f) => <b>Zona {f.zona}</b> },
    { id: 'venta', titulo: 'Venta en $', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => <ChipVariacion valor={f.d.venta.variacion} sinDato="—" /> },
    { id: 'cli', titulo: 'Clientes por mes', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => <ChipVariacion valor={f.d.clientes.variacion} sinDato="—" /> },
    { id: 'upc', titulo: 'Unidades por cliente', ancho: 'minmax(0,1.1fr)', alinear: 'der', celda: (f) => <ChipVariacion valor={f.d.unidadesPorCliente?.variacion ?? null} sinDato="—" /> },
    { id: 'ppu', titulo: 'Precio por unidad', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => <ChipVariacion valor={f.d.precioPorUnidad?.variacion ?? null} sinDato="—" /> },
  ];

  return (
    <>
      <FilaKpis columnas={3}>
        <Kpi titulo="Venta en pesos" valor={unidades.pesos.actual} formato={formatoMillones} nota={`${rango} (meses cerrados) · ${nombreZona(ctx.zona)}`} extra={<ChipVariacion valor={unidades.pesos.variacion} className="self-start" />} />
        <Kpi titulo="Unidades" valor={unidades.unidades.actual} formato={formatoEntero} nota={`contra ${formatoEntero(unidades.unidades.anterior)} un año antes`} extra={<ChipVariacion valor={unidades.unidades.variacion} className="self-start" />} retraso={0.08} />
        <Kpi titulo="Precio por unidad" valor={unidades.precioUnidad.actual} formato={formatoPesos} nota={`contra ${formatoPesos(unidades.precioUnidad.anterior)}: el efecto de los aumentos`} extra={<ChipVariacion valor={unidades.precioUnidad.variacion} className="self-start" />} retraso={0.16} />
      </FilaKpis>

      {unidades.porcentajeSinUnidades !== null && unidades.porcentajeSinUnidades > 0.5 && (
        <Aviso tono="alto">
          El {formatoPorcentaje(unidades.porcentajeSinUnidades, 1)} de la venta comparada llegó sin unidades (un consumo histórico sin la columna «UDS. FACT.»). Esa parte queda fuera de las unidades y del precio por unidad.
        </Aviso>
      )}

      <Tarjeta titulo="De dónde vino la variación" bajada={oracion(desc)} retraso={0.12}>
        <div className="flex flex-wrap items-center gap-3">
          <Factor titulo="Clientes por mes" par={desc.clientes} formato={decimal} />
          <Factor titulo="Unidades por cliente" par={desc.unidadesPorCliente} formato={decimal} signo="×" />
          <Factor titulo="Precio por unidad" par={desc.precioPorUnidad} formato={formatoPesos} signo="×" />
          <Factor titulo="Venta" par={desc.venta} formato={formatoMillones} signo="=" />
        </div>
      </Tarjeta>

      <Tarjeta titulo={`Unidades mes a mes · ${nombreZona(ctx.zona)}`} bajada={`Las unidades no tienen inflación: si bajan mientras los pesos suben, se está vendiendo menos. ${nombreMes(ctx.periodoHoy).charAt(0).toUpperCase()}${nombreMes(ctx.periodoHoy).slice(1)} todavía no terminó.`} retraso={0.16}>
        <BarrasComparadas serie={serie} formato={formatoEntero} etiquetaActual={ctx.ejercicio} etiquetaAnterior={ctx.ejercicioAnterior} />
      </Tarjeta>

      {porZona.length > 0 && (
        <Tarjeta
          titulo="Cada zona, descompuesta"
          bajada={`Meses cerrados (${rango}) contra los mismos del año anterior. Las tres últimas columnas, multiplicadas, dan la variación de la venta.`}
          retraso={0.2}
          acciones={
            <BotonCsv
              nombre="crecimiento-por-zona.csv"
              filas={() =>
                porZona.map(({ zona, d }) => ({
                  Zona: zona,
                  'Venta %': d.venta.variacion === null ? '-' : Number(d.venta.variacion.toFixed(1)),
                  'Clientes por mes %': d.clientes.variacion === null ? '-' : Number(d.clientes.variacion.toFixed(1)),
                  'Unidades por cliente %': d.unidadesPorCliente?.variacion == null ? '-' : Number(d.unidadesPorCliente.variacion.toFixed(1)),
                  'Precio por unidad %': d.precioPorUnidad?.variacion == null ? '-' : Number(d.precioPorUnidad.variacion.toFixed(1)),
                }))
              }
            />
          }
          sinRelleno
        >
          <TablaGrilla columnas={columnas} filas={porZona} clave={(f) => f.zona} etiqueta="Crecimiento descompuesto por zona" minimo={860} />
        </Tarjeta>
      )}
    </>
  );
}
