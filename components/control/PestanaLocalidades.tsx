'use client';

import { useMemo } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { useAbrirCarga } from '@/components/cargas/ControladorCargas';
import { Boton } from '@/components/ui/Boton';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { ChipVariacion } from '@/components/reportes/piezas';
import { ventasPorLocalidad, type FilaLocalidad } from '@/lib/cartera';
import { formatoEntero, formatoMillones } from '@/lib/formato';
import { Aviso, BarraPorcentaje, BotonCsv, Tarjeta } from './piezas';
import { nombreZona, type ContextoControl } from './modelo';

export function PestanaLocalidades({ ctx }: { ctx: ContextoControl }) {
  const { rows, clientBase } = useDatos();
  const abrirCarga = useAbrirCarga();
  const datos = useMemo(() => ventasPorLocalidad(rows, clientBase, ctx.comparables, ctx.zona), [rows, clientBase, ctx.comparables, ctx.zona]);

  if (clientBase.length === 0) {
    return (
      <div className="a-subir rounded-3xl border border-linea bg-white">
        <EstadoVacio
          titulo="Falta la base de clientes"
          texto="La localidad de cada cliente sale de la base. Cargala para ver la venta y la cobertura por localidad."
          accion={<Boton onClick={() => abrirCarga('base')}>Cargar base de clientes</Boton>}
        />
      </div>
    );
  }

  const columnas: Columna<FilaLocalidad>[] = [
    {
      id: 'loc',
      titulo: 'Localidad',
      ancho: 'minmax(200px,1.8fr)',
      celda: (f) => (
        <span className="flex min-w-0 flex-col leading-tight">
          <b className="truncate">{f.localidad}</b>
          <span className="text-xs text-tenue">{f.provincia || 'Sin provincia'}</span>
        </span>
      ),
    },
    { id: 'cli', titulo: 'Clientes', ancho: 'minmax(0,.8fr)', alinear: 'der', celda: (f) => formatoEntero(f.clientes) },
    { id: 'comp', titulo: 'Compraron', ancho: 'minmax(0,.8fr)', alinear: 'der', celda: (f) => formatoEntero(f.compradores) },
    { id: 'cob', titulo: 'Cobertura', ancho: 'minmax(150px,1.3fr)', alinear: 'der', celda: (f) => <BarraPorcentaje valor={f.cobertura} ancho={60} /> },
    { id: 'venta', titulo: 'Venta', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => formatoMillones(f.venta) },
    { id: 'ant', titulo: 'Año anterior', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => formatoMillones(f.ventaAnterior) },
    { id: 'var', titulo: 'Variación', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => <ChipVariacion valor={f.variacion} sinDato="—" /> },
  ];

  return (
    <>
      {datos.ventaSinLocalidad > 0 && (
        <Aviso>
          {formatoMillones(datos.ventaSinLocalidad)} de venta de esos meses es de clientes que no están en la base o no tienen localidad cargada; no entra en esta tabla. La lista está en Control de datos.
        </Aviso>
      )}
      <Tarjeta
        titulo={`Venta por localidad · ${nombreZona(ctx.zona)}`}
        bajada={`Meses cerrados (${ctx.rango}) contra los mismos del año anterior. Cobertura: de los clientes activos de la base en esa localidad, cuántos compraron en esos meses. Sirve para ver dónde hay farmacias sin atender.`}
        acciones={
          <BotonCsv
            nombre={`localidades-${ctx.zona || 'todas'}.csv`}
            filas={() =>
              datos.filas.map((f) => ({
                Localidad: f.localidad,
                Provincia: f.provincia,
                Clientes: f.clientes,
                Compraron: f.compradores,
                'Cobertura %': f.cobertura === null ? '-' : Number(f.cobertura.toFixed(1)),
                Venta: Math.round(f.venta),
                'Venta año anterior': Math.round(f.ventaAnterior),
                'Variación %': f.variacion === null ? '-' : Number(f.variacion.toFixed(1)),
              }))
            }
          />
        }
        sinRelleno
      >
        <TablaGrilla
          columnas={columnas}
          filas={datos.filas}
          clave={(f) => `${f.localidad}|${f.provincia}`}
          etiqueta="Venta por localidad"
          vacio={<EstadoVacio titulo="Sin localidades" texto="Los clientes de la base no tienen localidad cargada." compacto />}
          minimo={920}
        />
      </Tarjeta>
    </>
  );
}
