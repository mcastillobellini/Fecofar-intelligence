'use client';

import { useMemo, useState } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { useAbrirCarga } from '@/components/cargas/ControladorCargas';
import { Boton } from '@/components/ui/Boton';
import { Chip, ChipZona } from '@/components/ui/Chip';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { clientesFueraDeBase, controlPartes, productosSinPrecio, renglonesSinUnidades, ventasSinZona, type EstadoDia } from '@/lib/calidad';
import { etiquetaPeriodo, fechaCorta, nombreMes, periodoAnioAnterior } from '@/lib/ejercicio';
import { formatoEntero, formatoMillones, formatoPorcentaje } from '@/lib/formato';
import { tonos, type Tono } from '@/lib/paleta';
import { BotonCsv, Tarjeta } from './piezas';
import type { ContextoControl } from './modelo';

const COLOR_DIA: Record<EstadoDia, { fondo: string; texto: string; nombre: string }> = {
  ok: { fondo: tonos.exito.solido, texto: 'Llegó', nombre: 'llegó' },
  falta: { fondo: tonos.critico.solido, texto: 'Falta', nombre: 'falta' },
  pendiente: { fondo: '#d2d9e7', texto: 'Hoy', nombre: 'pendiente (hoy)' },
  historico: { fondo: tonos.info.fondo, texto: 'En el histórico', nombre: 'el mes está en el consumo histórico' },
};

type FilaResumen = { id: string; control: string; estado: string; tono: Tono; detalle: string };

export function PestanaDatos({ ctx }: { ctx: ContextoControl }) {
  const { rows, clientBase, precios } = useDatos();
  const abrirCarga = useAbrirCarga();
  const [mesPartes, setMesPartes] = useState(ctx.periodoHoy);
  const comparados = useMemo(() => [...ctx.transcurridos, ...ctx.transcurridos.map(periodoAnioAnterior)], [ctx.transcurridos]);

  const partes = useMemo(() => controlPartes(rows, ctx.zonas, mesPartes, ctx.hoy), [rows, ctx.zonas, mesPartes, ctx.hoy]);
  const sinPrecio = useMemo(() => productosSinPrecio(rows, precios, ctx.transcurridos), [rows, precios, ctx.transcurridos]);
  const fueraDeBase = useMemo(() => clientesFueraDeBase(rows, clientBase, ctx.transcurridos), [rows, clientBase, ctx.transcurridos]);
  const sinUnidades = useMemo(() => renglonesSinUnidades(rows, comparados), [rows, comparados]);
  const sinZona = useMemo(() => ventasSinZona(rows, comparados), [rows, comparados]);

  const resumen: FilaResumen[] = [
    {
      id: 'partes',
      control: `Partes diarios de ${nombreMes(mesPartes)}`,
      estado: partes.faltantes ? `${formatoEntero(partes.faltantes)} faltan` : 'Completos',
      tono: partes.faltantes ? 'critico' : 'exito',
      detalle: 'Un parte por zona y día hábil, de lunes a viernes. Si un día no llegó, la venta de ese día no está. La app todavía no conoce los feriados: un feriado aparece como parte faltante.',
    },
    {
      id: 'precios',
      control: 'Productos sin precio en la lista',
      estado: sinPrecio.sinLista ? 'Sin lista' : sinPrecio.productos.length ? `${formatoEntero(sinPrecio.productos.length)} productos` : 'Todos con precio',
      tono: sinPrecio.sinLista ? 'critico' : sinPrecio.porcentaje > 2 ? 'critico' : sinPrecio.productos.length ? 'alto' : 'exito',
      detalle: sinPrecio.sinLista
        ? 'Sin lista de precios no se puede comparar a precios de hoy ni ver las líneas.'
        : sinPrecio.productos.length
          ? `${formatoPorcentaje(sinPrecio.porcentaje, 1)} de la venta del ejercicio. Se comparan con su importe original y no aparecen en las líneas.`
          : 'Todo lo vendido en el ejercicio está en la lista vigente.',
    },
    {
      id: 'base',
      control: 'Clientes que compran y no están en la base',
      estado: fueraDeBase.sinBase ? 'Sin base' : fueraDeBase.clientes.length ? `${formatoEntero(fueraDeBase.clientes.length)} clientes` : 'Todos en la base',
      tono: fueraDeBase.sinBase ? 'critico' : fueraDeBase.clientes.length ? 'alto' : 'exito',
      detalle: 'No cuentan en la cobertura, la localidad ni la inactividad. Suelen ser altas nuevas que faltan en la base.',
    },
    {
      id: 'unidades',
      control: 'Venta sin unidades',
      estado: sinUnidades.renglones ? `${formatoPorcentaje(sinUnidades.porcentaje, 1)} de la venta` : 'Todo con unidades',
      tono: sinUnidades.porcentaje > 0.5 ? 'alto' : 'exito',
      detalle: 'Renglones de este ejercicio y del anterior sin la columna «UDS. FACT.»: quedan fuera del crecimiento en unidades.',
    },
    {
      id: 'zona',
      control: 'Venta sin zona',
      estado: sinZona.renglones ? `${formatoEntero(sinZona.renglones)} renglones` : 'Todo con zona',
      tono: sinZona.renglones ? 'alto' : 'exito',
      detalle: sinZona.renglones ? `${formatoMillones(sinZona.venta)} que no aparecen en ningún reporte por zona.` : 'Todos los renglones tienen zona.',
    },
  ];

  const columnasResumen: Columna<FilaResumen>[] = [
    { id: 'control', titulo: 'Control', ancho: 'minmax(220px,1.4fr)', celda: (f) => <b>{f.control}</b> },
    { id: 'estado', titulo: 'Estado', ancho: '170px', celda: (f) => <Chip tono={f.tono} punto>{f.estado}</Chip> },
    { id: 'detalle', titulo: 'Qué significa', ancho: 'minmax(0,2.6fr)', celda: (f) => <span className="text-[13px] leading-snug text-tenue">{f.detalle}</span> },
  ];

  const columnasPrecio: Columna<(typeof sinPrecio.productos)[number]>[] = [
    { id: 'cod', titulo: 'Código', ancho: '110px', celda: (p) => p.codigo || <span className="text-tenue">sin código</span> },
    { id: 'ref', titulo: 'Producto', ancho: 'minmax(0,2fr)', celda: (p) => <span className="truncate">{p.referencia}</span> },
    { id: 'reng', titulo: 'Renglones', ancho: 'minmax(0,.7fr)', alinear: 'der', celda: (p) => formatoEntero(p.renglones) },
    { id: 'venta', titulo: 'Venta', ancho: 'minmax(0,.9fr)', alinear: 'der', celda: (p) => formatoMillones(p.venta) },
  ];
  const columnasBase: Columna<(typeof fueraDeBase.clientes)[number]>[] = [
    { id: 'nro', titulo: 'N.º', ancho: '90px', celda: (c) => c.nroCliente },
    { id: 'rs', titulo: 'Cliente', ancho: 'minmax(0,2fr)', celda: (c) => <span className="truncate">{c.razonSocial || 'Sin nombre'}</span> },
    { id: 'zona', titulo: 'Zona', ancho: '70px', celda: (c) => c.zona || '—' },
    { id: 'ult', titulo: 'Última compra', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (c) => etiquetaPeriodo(c.ultimaCompra) },
    { id: 'venta', titulo: 'Venta', ancho: 'minmax(0,.9fr)', alinear: 'der', celda: (c) => formatoMillones(c.venta) },
  ];

  return (
    <>
      <Tarjeta titulo="Antes de mirar los números" bajada="Si un control está en rojo, los reportes pueden estar mostrando menos de lo que se vendió." sinRelleno>
        <TablaGrilla columnas={columnasResumen} filas={resumen} clave={(f) => f.id} etiqueta="Estado de los datos" minimo={820} />
      </Tarjeta>

      <Tarjeta
        titulo="Partes diarios por zona"
        bajada="Verde: llegó el parte de ese día. Rojo: no llegó. Gris: hoy, todavía puede llegar. Celeste: ese mes de la zona ya está en el consumo histórico, no hacen falta partes."
        retraso={0.12}
        acciones={
          <>
            {[ctx.periodoHoy, ctx.cerrado].map((p) => (
              <ChipZona key={p} zona={p} activa={mesPartes === p} alElegir={() => setMesPartes(p)}>
                {etiquetaPeriodo(p)}
              </ChipZona>
            ))}
            <Boton variante="secundario" onClick={() => abrirCarga('parte')}>
              Cargar parte
            </Boton>
          </>
        }
      >
        {partes.dias.length === 0 ? (
          <p className="m-0 text-[13px] text-tenue">Todavía no hubo días hábiles este mes.</p>
        ) : (
          <div className="scroll-fino overflow-x-auto">
            <table className="border-separate border-spacing-1 text-xs">
              <thead>
                <tr>
                  <th scope="col" className="pr-2 text-left font-bold uppercase tracking-[.08em] text-azul-oscuro">Zona</th>
                  {partes.dias.map((d) => (
                    <th key={d} scope="col" className="w-7 text-center font-normal text-tenue" title={fechaCorta(d)}>
                      {Number(d.slice(8, 10))}
                    </th>
                  ))}
                  <th scope="col" className="pl-2 text-right font-bold uppercase tracking-[.08em] text-azul-oscuro">Faltan</th>
                </tr>
              </thead>
              <tbody>
                {partes.filas.map((f) => (
                  <tr key={f.zona}>
                    <th scope="row" className="whitespace-nowrap pr-2 text-left text-sm font-bold text-marino">Zona {f.zona}</th>
                    {partes.dias.map((d) => {
                      const estado = f.estados[d];
                      return (
                        <td key={d} className="p-0">
                          <span
                            className="block h-7 w-7 rounded-md"
                            style={{ background: COLOR_DIA[estado].fondo }}
                            title={`Zona ${f.zona}, ${fechaCorta(d)}: ${COLOR_DIA[estado].nombre}`}
                          >
                            <span className="solo-lector">{COLOR_DIA[estado].texto}</span>
                          </span>
                        </td>
                      );
                    })}
                    <td className={`pl-2 text-right text-sm font-bold tabular-nums ${f.faltan ? 'text-critico-texto' : 'text-exito-texto'}`}>{f.faltan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>

      {!sinPrecio.sinLista && sinPrecio.productos.length > 0 && (
        <Tarjeta
          titulo="Productos vendidos que no están en la lista de precios"
          bajada={`Julio a ${nombreMes(ctx.periodoHoy)}. Suelen ser altas nuevas o códigos que cambiaron: conviene cargar la lista más reciente.`}
          retraso={0.16}
          acciones={
            <BotonCsv
              nombre="productos-sin-precio.csv"
              filas={() => sinPrecio.productos.map((p) => ({ Código: p.codigo, Producto: p.referencia, Renglones: p.renglones, Venta: Math.round(p.venta) }))}
            />
          }
          sinRelleno
        >
          <TablaGrilla columnas={columnasPrecio} filas={sinPrecio.productos.slice(0, 50)} clave={(p) => p.codigo || p.referencia} etiqueta="Productos sin precio" minimo={640} />
          {sinPrecio.productos.length > 50 && <p className="m-0 px-[22px] py-3 text-[13px] text-tenue">Se muestran los 50 de más venta; el CSV trae los {formatoEntero(sinPrecio.productos.length)}.</p>}
        </Tarjeta>
      )}

      {!fueraDeBase.sinBase && fueraDeBase.clientes.length > 0 && (
        <Tarjeta
          titulo="Clientes que compran y no están en la base"
          bajada="Darlos de alta en la base (o corregir el número) para que entren en la cobertura y en las alertas de inactividad."
          retraso={0.2}
          acciones={
            <BotonCsv
              nombre="clientes-fuera-de-base.csv"
              filas={() => fueraDeBase.clientes.map((c) => ({ 'N.º cliente': c.nroCliente, Cliente: c.razonSocial, Zona: c.zona, 'Última compra': c.ultimaCompra, Venta: Math.round(c.venta) }))}
            />
          }
          sinRelleno
        >
          <TablaGrilla columnas={columnasBase} filas={fueraDeBase.clientes.slice(0, 50)} clave={(c) => c.clave} etiqueta="Clientes fuera de la base" minimo={680} />
          {fueraDeBase.clientes.length > 50 && <p className="m-0 px-[22px] py-3 text-[13px] text-tenue">Se muestran los 50 de más venta; el CSV trae los {formatoEntero(fueraDeBase.clientes.length)}.</p>}
        </Tarjeta>
      )}
    </>
  );
}
