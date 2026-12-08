'use client';

import { useMemo, useState } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { ChipZona } from '@/components/ui/Chip';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { etiquetaPeriodo, fechaCorta } from '@/lib/ejercicio';
import { formatoEntero, formatoMillones, formatoPesos, formatoPorcentaje } from '@/lib/formato';
import { resumenPedidos, type ResumenPedidos } from '@/lib/pedidos';
import { Aviso, BotonCsv, FilaKpis, Kpi, Tarjeta } from './piezas';
import type { ContextoControl } from './modelo';

type Alcance = 'mes' | 'cerrado' | 'todo';

const decimal = (v: number) => v.toLocaleString('es-AR', { maximumFractionDigits: 1 });

export function PestanaPedidos({ ctx }: { ctx: ContextoControl }) {
  const { rows } = useDatos();
  const [alcance, setAlcance] = useState<Alcance>('mes');
  const periodo = alcance === 'mes' ? ctx.periodoHoy : alcance === 'cerrado' ? ctx.cerrado : null;
  const datos = useMemo(() => resumenPedidos(rows, periodo ? [periodo] : null, ctx.zonas), [rows, periodo, ctx.zonas]);
  const total = datos.filas[datos.filas.length - 1];
  const zonas = datos.filas.filter((f) => f.zona !== '' && f.pedidos > 0);

  const alcances: { id: Alcance; etiqueta: string }[] = [
    { id: 'mes', etiqueta: etiquetaPeriodo(ctx.periodoHoy) },
    { id: 'cerrado', etiqueta: etiquetaPeriodo(ctx.cerrado) },
    { id: 'todo', etiqueta: 'Todo lo cargado' },
  ];

  const columnas: Columna<ResumenPedidos>[] = [
    { id: 'zona', titulo: 'Zona', ancho: '90px', celda: (f) => <b>{f.zona ? `Zona ${f.zona}` : 'Total'}</b> },
    { id: 'ped', titulo: 'Pedidos', ancho: 'minmax(0,.8fr)', alinear: 'der', celda: (f) => formatoEntero(f.pedidos) },
    { id: 'cli', titulo: 'Clientes', ancho: 'minmax(0,.8fr)', alinear: 'der', celda: (f) => formatoEntero(f.clientes) },
    { id: 'venta', titulo: 'Venta', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => formatoMillones(f.venta) },
    { id: 'ticket', titulo: 'Ticket promedio', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => formatoPesos(f.ticket) },
    { id: 'reng', titulo: 'Renglones por pedido', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => decimal(f.renglonesPorPedido) },
    { id: 'uni', titulo: 'Unidades por pedido', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => decimal(f.unidadesPorPedido) },
    { id: 'cta', titulo: 'Con cuenta de droguería', ancho: 'minmax(0,1.1fr)', alinear: 'der', celda: (f) => formatoPorcentaje(f.conCuenta, 0) },
    { id: 'desc', titulo: 'Descuento 7 %', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => formatoMillones(f.descuento) },
  ];

  return (
    <>
      <div className="a-subir flex flex-wrap gap-2" role="group" aria-label="Período de los pedidos" style={{ animationDelay: '.08s' }}>
        {alcances.map((a) => (
          <ChipZona key={a.id} zona={a.id} activa={alcance === a.id} alElegir={() => setAlcance(a.id)}>
            {a.etiqueta}
          </ChipZona>
        ))}
      </div>
      <Aviso>
        Solo cuentan los partes diarios: el consumo histórico no trae los pedidos uno por uno. Un pedido es una hoja de un parte. El descuento del 7 % lo calcula la app cuando el pedido trae número de cuenta de droguería.
        {datos.desde && datos.hasta && ` Hay partes del ${fechaCorta(datos.desde)} al ${fechaCorta(datos.hasta)}.`}
      </Aviso>

      {total.pedidos === 0 ? (
        <div className="a-subir rounded-3xl border border-linea bg-white">
          <EstadoVacio titulo="No hay partes diarios en este período" texto="Elegí otro período o cargá el parte diario." />
        </div>
      ) : (
        <>
          <FilaKpis columnas={4}>
            <Kpi titulo="Pedidos" valor={total.pedidos} formato={formatoEntero} nota={`de ${formatoEntero(total.clientes)} clientes`} />
            <Kpi titulo="Ticket promedio" valor={total.ticket} formato={formatoPesos} nota="venta neta por pedido" retraso={0.06} />
            <Kpi titulo="Renglones por pedido" valor={total.renglonesPorPedido} formato={decimal} nota={`${decimal(total.unidadesPorPedido)} unidades por pedido`} retraso={0.12} />
            <Kpi titulo="Descuento 7 %" valor={total.descuento} formato={formatoMillones} nota={`${formatoPorcentaje(total.conCuenta, 0)} de los pedidos con cuenta`} retraso={0.18} />
          </FilaKpis>
          <Tarjeta
            titulo="Pedidos por zona"
            bajada="Un ticket que baja con la misma cantidad de pedidos indica pedidos más chicos; muchos renglones con pocas unidades, pedidos de reposición."
            retraso={0.14}
            acciones={
              <BotonCsv
                nombre={`pedidos-${periodo ?? 'todo'}.csv`}
                filas={() =>
                  datos.filas.map((f) => ({
                    Zona: f.zona || 'Total',
                    Pedidos: f.pedidos,
                    Clientes: f.clientes,
                    Venta: Math.round(f.venta),
                    'Ticket promedio': Math.round(f.ticket),
                    'Renglones por pedido': Number(f.renglonesPorPedido.toFixed(2)),
                    'Unidades por pedido': Number(f.unidadesPorPedido.toFixed(2)),
                    'Con cuenta de droguería %': Number(f.conCuenta.toFixed(1)),
                    'Descuento 7 %': Math.round(f.descuento),
                  }))
                }
              />
            }
            sinRelleno
          >
            <TablaGrilla columnas={columnas} filas={[...zonas, total]} clave={(f) => f.zona || 'total'} etiqueta="Pedidos por zona" claseFila={(f) => (f.zona === '' ? 'bg-fondo' : '')} minimo={1040} />
          </Tarjeta>
        </>
      )}
    </>
  );
}
