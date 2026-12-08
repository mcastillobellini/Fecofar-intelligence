'use client';

import { useMemo, useState } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { Boton } from '@/components/ui/Boton';
import { ChipZona } from '@/components/ui/Chip';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { ChipVariacion } from '@/components/reportes/piezas';
import { etiquetaPeriodo, sumarMeses } from '@/lib/ejercicio';
import { formatoEntero, formatoMillones, formatoPesos } from '@/lib/formato';
import { MESES_HABITO, productosAbandonados, rankingProductos, type FilaProducto, type ProductoAbandonado } from '@/lib/oportunidades';
import { BotonCsv, Tarjeta } from './piezas';
import { nombreZona, type ContextoControl } from './modelo';

type Orden = 'venta' | 'suben' | 'bajan';
const ORDENES: { id: Orden; etiqueta: string }[] = [
  { id: 'venta', etiqueta: 'Más vendidos' },
  { id: 'suben', etiqueta: 'Los que más crecen' },
  { id: 'bajan', etiqueta: 'Los que más caen' },
];

export function PestanaProductos({ ctx }: { ctx: ContextoControl }) {
  const { rows, grupos } = useDatos();
  const [orden, setOrden] = useState<Orden>('venta');
  const [todos, setTodos] = useState(false);
  const ranking = useMemo(() => rankingProductos(rows, grupos, ctx.zonas, ctx.comparables, ctx.zona), [rows, grupos, ctx.zonas, ctx.comparables, ctx.zona]);
  const abandonados = useMemo(() => productosAbandonados(rows, ctx.periodoHoy, ctx.zona), [rows, ctx.periodoHoy, ctx.zona]);

  const ordenados = useMemo(() => {
    if (orden === 'venta') return ranking;
    // Para subas y caídas, solo productos con venta comparable en los dos ejercicios (sin ruido de los chicos).
    const umbral = (ranking[Math.min(ranking.length - 1, 99)]?.ventaAnterior ?? 0) * 0.2;
    const comparables = ranking.filter((p) => p.variacionUnidades !== null && p.ventaAnterior >= umbral);
    const valor = (p: FilaProducto) => p.unidades - p.unidadesAnterior;
    return [...comparables].sort((a, b) => (orden === 'suben' ? valor(b) - valor(a) : valor(a) - valor(b)));
  }, [ranking, orden]);
  const visibles = todos ? ordenados : ordenados.slice(0, 25);
  const conTodas = ctx.zona === '';

  const columnas: Columna<FilaProducto>[] = [
    { id: 'pos', titulo: '#', ancho: '44px', alinear: 'der', celda: (_, i) => <span className="text-tenue">{i + 1}</span> },
    {
      id: 'prod',
      titulo: 'Producto',
      ancho: 'minmax(240px,2.4fr)',
      celda: (p) => (
        <span className="flex min-w-0 flex-col leading-tight">
          <b className="truncate">{p.referencia}</b>
          <span className="truncate text-xs text-tenue">
            {p.codigo || 'sin código'}
            {p.linea ? ` · ${p.linea.toLowerCase()}` : ''}
          </span>
        </span>
      ),
    },
    { id: 'u', titulo: 'Unidades', ancho: 'minmax(0,.9fr)', alinear: 'der', celda: (p) => formatoEntero(p.unidades) },
    { id: 'vu', titulo: 'En unidades', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (p) => <ChipVariacion valor={p.variacionUnidades} sinDato={p.unidadesAnterior > 0 ? '—' : 'Nuevo'} /> },
    { id: 'v', titulo: 'Venta', ancho: 'minmax(0,.9fr)', alinear: 'der', celda: (p) => formatoMillones(p.venta) },
    { id: 'vv', titulo: 'En pesos', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (p) => <ChipVariacion valor={p.variacionVenta} sinDato={p.ventaAnterior > 0 ? '—' : 'Nuevo'} /> },
    { id: 'c', titulo: 'Clientes', ancho: 'minmax(0,.7fr)', alinear: 'der', celda: (p) => formatoEntero(p.clientes) },
    ...(conTodas
      ? [
          {
            id: 'z',
            titulo: 'Zonas sin venta',
            ancho: 'minmax(0,1fr)',
            celda: (p: FilaProducto) => (p.zonasSinVenta.length ? <span className="text-[13px] font-bold text-alto-texto">{p.zonasSinVenta.join(', ')}</span> : <span className="text-tenue">—</span>),
          },
        ]
      : []),
  ];

  const columnasAbandonados: Columna<ProductoAbandonado>[] = [
    {
      id: 'cli',
      titulo: 'Cliente',
      ancho: 'minmax(200px,1.6fr)',
      celda: (a) => (
        <span className="flex min-w-0 flex-col leading-tight">
          <b className="truncate">{a.razonSocial || 'Sin nombre'}</b>
          <span className="text-xs text-tenue">N.º {a.nroCliente} · zona {a.zona}</span>
        </span>
      ),
    },
    { id: 'prod', titulo: 'Producto que dejó', ancho: 'minmax(200px,1.8fr)', celda: (a) => <span className="truncate">{a.referencia}</span> },
    { id: 'meses', titulo: 'Lo compraba', ancho: 'minmax(0,.9fr)', alinear: 'der', celda: (a) => `${a.mesesConCompra} de 6 meses` },
    { id: 'ult', titulo: 'Última compra', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (a) => etiquetaPeriodo(a.ultimaCompra) },
    { id: 'venta', titulo: 'Venta por mes', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (a) => formatoPesos(a.ventaMensual) },
  ];
  const desde = etiquetaPeriodo(sumarMeses(ctx.periodoHoy, -8)).toLowerCase();
  const hasta = etiquetaPeriodo(sumarMeses(ctx.periodoHoy, -3)).toLowerCase();

  return (
    <>
      <Tarjeta
        titulo={`Productos · ${nombreZona(ctx.zona)}`}
        bajada={`Meses cerrados (${ctx.rango}) contra los mismos del año anterior. Las unidades no tienen inflación: muestran si de verdad se vende más.${conTodas ? ' «Zonas sin venta»: dónde ese producto no se vendió en esos meses.' : ''}`}
        acciones={
          <BotonCsv
            nombre={`productos-${ctx.zona || 'todas'}.csv`}
            filas={() =>
              ordenados.map((p) => ({
                Código: p.codigo,
                Producto: p.referencia,
                Línea: p.linea ?? '',
                Unidades: p.unidades,
                'Unidades año anterior': p.unidadesAnterior,
                'Variación unidades %': p.variacionUnidades === null ? '-' : Number(p.variacionUnidades.toFixed(1)),
                Venta: Math.round(p.venta),
                'Venta año anterior': Math.round(p.ventaAnterior),
                'Variación venta %': p.variacionVenta === null ? '-' : Number(p.variacionVenta.toFixed(1)),
                Clientes: p.clientes,
                'Zonas sin venta': p.zonasSinVenta.join(' '),
              }))
            }
          />
        }
        sinRelleno
      >
        <div className="flex flex-wrap gap-2 px-[22px] pb-3" role="group" aria-label="Orden de los productos">
          {ORDENES.map((o) => (
            <ChipZona key={o.id} zona={o.id} activa={orden === o.id} alElegir={() => setOrden(o.id)}>
              {o.etiqueta}
            </ChipZona>
          ))}
        </div>
        <TablaGrilla columnas={columnas} filas={visibles} clave={(p) => p.codigo || p.referencia} etiqueta="Ranking de productos" vacio={<EstadoVacio titulo="Sin productos para comparar" compacto />} minimo={conTodas ? 1100 : 960} />
        {ordenados.length > 25 && (
          <div className="flex justify-center p-3">
            <Boton variante="fantasma" onClick={() => setTodos((v) => !v)}>
              {todos ? 'Ver los 25 primeros' : `Ver los ${formatoEntero(ordenados.length)}`}
            </Boton>
          </div>
        )}
      </Tarjeta>

      <Tarjeta
        titulo="Productos que un cliente dejó de llevar"
        bajada={`Lo compraba al menos ${MESES_HABITO} de 6 meses (${desde} a ${hasta}) y no lo pidió en los dos últimos meses cerrados ni en este, aunque siguió comprando otras cosas. Puede ser que se lo esté comprando a otra droguería.`}
        retraso={0.14}
        acciones={
          <BotonCsv
            nombre={`productos-abandonados-${ctx.zona || 'todas'}.csv`}
            filas={() =>
              abandonados.map((a) => ({
                'N.º cliente': a.nroCliente,
                Cliente: a.razonSocial,
                Zona: a.zona,
                Código: a.codigo,
                Producto: a.referencia,
                'Meses con compra (de 6)': a.mesesConCompra,
                'Última compra': a.ultimaCompra,
                'Venta por mes': Math.round(a.ventaMensual),
              }))
            }
          />
        }
        sinRelleno
      >
        <TablaGrilla
          columnas={columnasAbandonados}
          filas={abandonados.slice(0, 200)}
          clave={(a) => `${a.clave}|${a.codigo}`}
          etiqueta="Productos abandonados"
          vacio={<EstadoVacio titulo="Ningún cliente dejó un producto habitual" compacto />}
          minimo={900}
        />
        {abandonados.length > 200 && <p className="m-0 px-[22px] py-3 text-[13px] text-tenue">Se muestran los 200 de más venta; el CSV trae los {formatoEntero(abandonados.length)}.</p>}
      </Tarjeta>
    </>
  );
}
