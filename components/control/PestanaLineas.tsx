'use client';

import { useMemo, useState } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { useAbrirCarga } from '@/components/cargas/ControladorCargas';
import { Boton } from '@/components/ui/Boton';
import { ChipZona } from '@/components/ui/Chip';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { GRUPOS_SEGUIMIENTO } from '@/lib/comparativos';
import { etiquetaPeriodo, sumarMeses } from '@/lib/ejercicio';
import { formatoMillones, formatoPorcentaje } from '@/lib/formato';
import { tonos } from '@/lib/paleta';
import { huecosDeSurtido, zonaPorLinea, type CeldaLinea, type FilaZonaLinea, type Hueco } from '@/lib/oportunidades';
import { BotonCsv, Tarjeta } from './piezas';
import { nombreZona, type ContextoControl } from './modelo';

/** Color de la celda según el índice contra el promedio de las zonas. */
function colorIndice(indice: number | null) {
  if (indice === null) return { fondo: 'transparent', texto: tonos.atencion.texto };
  if (indice < 70) return { fondo: tonos.critico.fondo, texto: tonos.critico.texto };
  if (indice < 90) return { fondo: tonos.alto.fondo, texto: tonos.alto.texto };
  if (indice <= 110) return { fondo: 'transparent', texto: tonos.atencion.texto };
  return { fondo: tonos.exito.fondo, texto: tonos.exito.texto };
}

const corto = (linea: string) => (linea.length > 22 ? `${linea.slice(0, 20)}…` : linea);

export function PestanaLineas({ ctx }: { ctx: ContextoControl }) {
  const { rows, grupos } = useDatos();
  const abrirCarga = useAbrirCarga();
  const [falta, setFalta] = useState('');

  const mapa = useMemo(() => zonaPorLinea(rows, grupos, ctx.zonas, ctx.comparables), [rows, grupos, ctx.zonas, ctx.comparables]);
  const ventanaHuecos = useMemo(() => Array.from({ length: 6 }, (_, i) => sumarMeses(ctx.periodoHoy, -5 + i)), [ctx.periodoHoy]);
  const huecos = useMemo(() => huecosDeSurtido(rows, grupos, GRUPOS_SEGUIMIENTO, ventanaHuecos, ctx.zona), [rows, grupos, ventanaHuecos, ctx.zona]);

  if (grupos.size === 0) {
    return (
      <div className="a-subir rounded-3xl border border-linea bg-white">
        <EstadoVacio
          titulo="Falta la lista de precios"
          texto="Las líneas (grupos terapéuticos) salen de la lista de precios. Cargala para ver la mezcla de líneas por zona y los huecos de surtido."
          accion={<Boton onClick={() => abrirCarga('precios')}>Cargar lista de precios</Boton>}
        />
      </div>
    );
  }

  const top = [...mapa.total.celdas].sort((a, b) => b.venta - a.venta).slice(0, 10).map((c) => c.linea);
  const celda = (fila: FilaZonaLinea, linea: string): CeldaLinea | undefined => fila.celdas.find((c) => c.linea === linea);
  const filasMapa = [...mapa.filas.filter((f) => f.total > 0), mapa.total];

  // Una línea por renglón y una zona por columna: los nombres de las líneas son largos
  // y así entran completos, aun en una notebook de 1280 px.
  const columnaZona = (f: FilaZonaLinea): Columna<string> => ({
    id: f.zona || 'todas',
    titulo: f.zona ? `Zona ${f.zona}` : 'Todas',
    ancho: 'minmax(78px,1fr)',
    alinear: 'centro',
    celda: (linea) => {
      const c = celda(f, linea);
      const color = colorIndice(f.zona ? c?.indice ?? null : 100);
      return (
        <span
          className={`w-full rounded-lg px-1.5 py-1 text-center tabular-nums ${f.zona ? '' : 'font-bold'}`}
          style={{ background: color.fondo, color: color.texto }}
          title={`${linea} · ${f.zona ? `zona ${f.zona}` : 'todas'}: ${c ? formatoMillones(c.venta) : '-'}${c?.indice != null && f.zona ? ` · índice ${Math.round(c.indice)}` : ''}`}
        >
          {c?.participacion == null ? '—' : formatoPorcentaje(c.participacion, 1)}
        </span>
      );
    },
  });
  const columnasMapa: Columna<string>[] = [
    { id: 'linea', titulo: 'Línea', ancho: 'minmax(190px,2.2fr)', celda: (linea) => <b className="text-[13px] leading-snug">{linea}</b> },
    ...filasMapa.map(columnaZona),
  ];

  const lineasConHueco = GRUPOS_SEGUIMIENTO.filter((l) => huecos.some((h) => h.faltan.includes(l)));
  const visibles = falta ? huecos.filter((h) => h.faltan.includes(falta)) : huecos;
  const columnasHuecos: Columna<Hueco>[] = [
    {
      id: 'cli',
      titulo: 'Cliente',
      ancho: 'minmax(220px,2fr)',
      celda: (h) => (
        <span className="flex min-w-0 flex-col leading-tight">
          <b className="truncate">{h.razonSocial || 'Sin nombre'}</b>
          <span className="text-xs text-tenue">N.º {h.nroCliente} · zona {h.zona}</span>
        </span>
      ),
    },
    { id: 'venta', titulo: 'Compró en 6 meses', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (h) => formatoMillones(h.venta) },
    { id: 'compra', titulo: 'Compra', ancho: 'minmax(0,1.6fr)', celda: (h) => <span className="text-[13px] leading-snug text-tenue">{h.compra.map(corto).join(' · ')}</span> },
    { id: 'faltan', titulo: 'No compra', ancho: 'minmax(0,1.8fr)', celda: (h) => <span className="text-[13px] font-bold leading-snug text-critico-texto">{h.faltan.map(corto).join(' · ')}</span> },
  ];

  return (
    <>
      <Tarjeta
        titulo="Mezcla de líneas por zona"
        bajada={`Qué parte de la venta de cada zona es de cada línea, ${ctx.rango}: cada columna es una zona. Rojo: la zona vende esa línea muy por debajo del promedio (menos del 70 %); ámbar: algo por debajo; verde: por encima. Las 10 líneas que más venden.`}
        acciones={
          <BotonCsv
            nombre="lineas-por-zona.csv"
            filas={() =>
              filasMapa.flatMap((f) =>
                f.celdas.map((c) => ({
                  Zona: f.zona || 'Todas',
                  Línea: c.linea,
                  Venta: Math.round(c.venta),
                  '% de la zona': c.participacion === null ? '-' : Number(c.participacion.toFixed(2)),
                  'Índice (100 = promedio)': c.indice === null || !f.zona ? '-' : Math.round(c.indice),
                })),
              )
            }
          />
        }
        sinRelleno
      >
        <TablaGrilla columnas={columnasMapa} filas={top} clave={(linea) => linea} etiqueta="Participación de cada línea por zona" minimo={860} />
      </Tarjeta>

      <Tarjeta
        titulo={`Huecos de surtido · ${nombreZona(ctx.zona)}`}
        bajada={`Clientes que compran alguna de las líneas de seguimiento pero no todas, de ${etiquetaPeriodo(ventanaHuecos[0]).toLowerCase()} a ${etiquetaPeriodo(ctx.periodoHoy).toLowerCase()}. Ya confían en la droguería: es venta para ofrecer en la próxima visita.`}
        retraso={0.14}
        acciones={
          <BotonCsv
            nombre={`huecos-${ctx.zona || 'todas'}.csv`}
            filas={() =>
              visibles.map((h) => ({
                'N.º cliente': h.nroCliente,
                Cliente: h.razonSocial,
                Zona: h.zona,
                'Compró en 6 meses': Math.round(h.venta),
                Compra: h.compra.join(' | '),
                'No compra': h.faltan.join(' | '),
              }))
            }
          />
        }
        sinRelleno
      >
        {lineasConHueco.length > 0 && (
          <div className="flex flex-wrap gap-2 px-[22px] pb-3" role="group" aria-label="Filtrar por línea que no compra">
            <ChipZona zona="todas" activa={falta === ''} alElegir={() => setFalta('')}>
              Todas ({huecos.length})
            </ChipZona>
            {lineasConHueco.map((l) => (
              <ChipZona key={l} zona={l} activa={falta === l} alElegir={() => setFalta(l)}>
                Sin {corto(l).toLowerCase()} ({huecos.filter((h) => h.faltan.includes(l)).length})
              </ChipZona>
            ))}
          </div>
        )}
        <TablaGrilla
          columnas={columnasHuecos}
          filas={visibles}
          clave={(h) => h.clave}
          etiqueta="Huecos de surtido"
          vacio={<EstadoVacio titulo="Sin huecos" texto="Todos los clientes que compran líneas de seguimiento compran las cuatro." compacto />}
          minimo={960}
        />
      </Tarjeta>
    </>
  );
}
