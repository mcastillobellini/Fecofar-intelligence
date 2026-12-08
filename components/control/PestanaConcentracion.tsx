'use client';

import { useMemo, useState } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { Boton } from '@/components/ui/Boton';
import { Chip } from '@/components/ui/Chip';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { ChipVariacion } from '@/components/reportes/piezas';
import { concentracionClientes, type FilaConcentracion } from '@/lib/concentracion';
import { formatoEntero, formatoMillones, formatoPorcentaje } from '@/lib/formato';
import { paleta, tonos } from '@/lib/paleta';
import { BotonCsv, FilaKpis, Kpi, Tarjeta } from './piezas';
import { nombreZona, type ContextoControl } from './modelo';

const TONO_CLASE = { A: 'exito', B: 'info', C: 'atencion' } as const;

/** Curva de Pareto: % acumulado de la venta a medida que se suman clientes, de mayor a menor. */
function Pareto({ filas }: { filas: FilaConcentracion[] }) {
  const ancho = 640;
  const alto = 220;
  const n = filas.length;
  const x = (i: number) => (n <= 1 ? ancho : (i / (n - 1)) * ancho);
  const y = (v: number) => alto - (v / 100) * alto;
  const puntos = [`0,${alto}`, ...filas.map((f, i) => `${x(i).toFixed(1)},${y(f.acumulada).toFixed(1)}`)].join(' ');
  const finA = filas.filter((f) => f.clase === 'A').length;
  const finB = finA + filas.filter((f) => f.clase === 'B').length;
  return (
    <div className="flex gap-3">
      <div className="relative w-10 flex-none text-right text-xs text-tenue" style={{ height: alto }} aria-hidden="true">
        {[0, 50, 80, 100].map((m) => (
          <span key={m} className="absolute right-0 translate-y-1/2" style={{ bottom: `${m}%` }}>
            {m} %
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <svg viewBox={`0 0 ${ancho} ${alto}`} preserveAspectRatio="none" className="block w-full" style={{ height: alto }} role="img" aria-label={`Curva de Pareto: ${formatoEntero(finA)} clientes hacen el 80 % de la venta, de ${formatoEntero(n)} con compra.`}>
          <rect x={0} y={0} width={x(Math.max(0, finA - 1))} height={alto} fill={tonos.exito.fondo} />
          <rect x={x(Math.max(0, finA - 1))} y={0} width={Math.max(0, x(Math.max(0, finB - 1)) - x(Math.max(0, finA - 1)))} height={alto} fill={tonos.info.fondo} />
          {[80, 95].map((m) => (
            <line key={m} x1={0} x2={ancho} y1={y(m)} y2={y(m)} stroke={paleta.punteado} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          ))}
          <polyline points={puntos} fill="none" stroke={paleta.azul} strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        <div className="mt-2 flex flex-wrap gap-3.5 text-[13px] text-marino-medio">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px]" style={{ background: tonos.exito.fondo, border: `1px solid ${tonos.exito.solido}` }} />A: el 80 % de la venta ({formatoEntero(finA)})</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px]" style={{ background: tonos.info.fondo, border: `1px solid ${tonos.info.solido}` }} />B: hasta el 95 % ({formatoEntero(finB - finA)})</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] border border-control bg-white" />C: el resto ({formatoEntero(n - finB)})</span>
        </div>
      </div>
    </div>
  );
}

export function PestanaConcentracion({ ctx }: { ctx: ContextoControl }) {
  const { rows } = useDatos();
  const [todos, setTodos] = useState(false);
  const datos = useMemo(() => concentracionClientes(rows, ctx.zona, ctx.comparables), [rows, ctx.zona, ctx.comparables]);
  const rango = ctx.rango.charAt(0).toUpperCase() + ctx.rango.slice(1);

  if (!datos.filas.length) {
    return (
      <div className="a-subir rounded-3xl border border-linea bg-white">
        <EstadoVacio titulo={`Sin ventas en ${nombreZona(ctx.zona)} (${ctx.rango})`} />
      </div>
    );
  }

  const columnas: Columna<FilaConcentracion>[] = [
    { id: 'pos', titulo: '#', ancho: '44px', alinear: 'der', celda: (_, i) => <span className="text-tenue">{i + 1}</span> },
    {
      id: 'cli',
      titulo: 'Cliente',
      ancho: 'minmax(220px,2.4fr)',
      celda: (f) => (
        <span className="flex min-w-0 flex-col leading-tight">
          <b className="truncate">{f.razonSocial || 'Sin nombre'}</b>
          <span className="text-xs text-tenue">N.º {f.nroCliente} · zona {f.zona}</span>
        </span>
      ),
    },
    { id: 'clase', titulo: 'Clase', ancho: '70px', alinear: 'centro', celda: (f) => <Chip tono={TONO_CLASE[f.clase]}>{f.clase}</Chip> },
    { id: 'venta', titulo: 'Venta', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => formatoMillones(f.venta) },
    { id: 'part', titulo: '% de la venta', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => formatoPorcentaje(f.participacion, 1) },
    { id: 'acum', titulo: 'Acumulado', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => formatoPorcentaje(f.acumulada, 1) },
    { id: 'var', titulo: 'Contra año anterior', ancho: 'minmax(0,1.2fr)', alinear: 'der', celda: (f) => <ChipVariacion valor={f.variacion} sinDato={f.ventaAnterior > 0 ? '—' : 'Nuevo'} /> },
  ];
  const visibles = todos ? datos.filas : datos.filas.slice(0, 30);

  return (
    <>
      <FilaKpis columnas={4}>
        <Kpi titulo="Los 10 primeros" valor={datos.top10} formato={(v) => formatoPorcentaje(v, 0)} nota={`de la venta, ${ctx.rango}`} />
        <Kpi titulo="Los 20 primeros" valor={datos.top20} formato={(v) => formatoPorcentaje(v, 0)} nota={`de la venta, ${ctx.rango}`} retraso={0.06} />
        <Kpi titulo="Clientes para el 80 %" valor={datos.clientesParaOchenta} formato={formatoEntero} nota={`de ${formatoEntero(datos.filas.length)} que compraron`} retraso={0.12} />
        <Kpi titulo="Venta" valor={datos.total} formato={formatoMillones} nota={`${ctx.rango} · ${nombreZona(ctx.zona)}`} retraso={0.18} />
      </FilaKpis>

      <Tarjeta
        titulo="Cuánto depende la venta de pocos clientes"
        bajada="Cada punto suma un cliente, del que más compra al que menos. Cuanto más rápido sube la curva, más concentrada está la venta y más se siente si uno de los primeros deja de comprar."
        retraso={0.12}
      >
        <Pareto filas={datos.filas} />
      </Tarjeta>

      <Tarjeta
        titulo={todos ? `Los ${formatoEntero(datos.filas.length)} clientes` : 'Los 30 que más compran'}
        bajada={`${rango} contra los mismos meses del año anterior. Clase A: suman el 80 % de la venta; B: hasta el 95 %; C: el resto.`}
        retraso={0.16}
        acciones={
          <>
            {datos.filas.length > 30 && (
              <Boton variante="fantasma" onClick={() => setTodos((v) => !v)}>
                {todos ? 'Ver los 30 primeros' : `Ver los ${formatoEntero(datos.filas.length)}`}
              </Boton>
            )}
            <BotonCsv
              nombre={`concentracion-${ctx.zona || 'todas'}.csv`}
              filas={() =>
                datos.filas.map((f, i) => ({
                  Posición: i + 1,
                  'N.º cliente': f.nroCliente,
                  Cliente: f.razonSocial,
                  Zona: f.zona,
                  Clase: f.clase,
                  Venta: Math.round(f.venta),
                  '% de la venta': Number(f.participacion.toFixed(2)),
                  'Acumulado %': Number(f.acumulada.toFixed(2)),
                  'Venta año anterior': Math.round(f.ventaAnterior),
                  'Variación %': f.variacion === null ? '-' : Number(f.variacion.toFixed(1)),
                }))
              }
            />
          </>
        }
        sinRelleno
      >
        <TablaGrilla columnas={columnas} filas={visibles} clave={(f) => f.clave} etiqueta="Clientes por venta" minimo={900} />
      </Tarjeta>
    </>
  );
}
