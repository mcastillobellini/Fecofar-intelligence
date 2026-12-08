'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useDatos } from '@/components/datos/DatosComerciales';
import { useAbrirCarga } from '@/components/cargas/ControladorCargas';
import { Encabezado } from '@/components/shell/Encabezado';
import { Boton } from '@/components/ui/Boton';
import { Pestanas } from '@/components/ui/Pestanas';
import { summarizeInactiveByMonth, summarizeRows } from '@/lib/analytics';
import { GRUPOS_SEGUIMIENTO, TODOS_LOS_GRUPOS, codigosDeGrupo, comparativoLinea, comparativoZona } from '@/lib/comparativos';
import { ZONAS, etiquetaEjercicio, etiquetaPeriodo, nombreMes, ordenarZonas, periodoAnioAnterior, periodosEjercicio } from '@/lib/ejercicio';
import { descargarCsv } from '@/lib/exportar';
import type { NivelAlerta } from '@/lib/inicio';
import { formatoEntero } from '@/lib/formato';
import { dayKey } from '@/lib/utils';
import {
  PESTANAS_REPORTE,
  contarNiveles,
  filasCsvDetalle,
  filasCsvInactivos,
  filtrarDetalle,
  inactivosDeNivel,
  pestanaValida,
  type FiltrosDetalle,
  type NivelInactividad,
  type PestanaReporte,
} from './modelo';
import { ReporteZona } from './ReporteZona';
import { ReporteLineas, type LineaReporte } from './ReporteLineas';
import { ReporteInactividad } from './ReporteInactividad';
import { ReporteDetalle } from './ReporteDetalle';
import { ReporteAlertas } from './ReporteAlertas';

function IconoBajar() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#67afe4" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 4v11M7 10l5 5 5-5M5 19h14" />
    </svg>
  );
}

/**
 * Los meses que suman los reportes: del inicio del ejercicio hasta el mes en curso,
 * que todavía no terminó ("julio a diciembre, diciembre en curso").
 */
function mesesDelEjercicio(hoy: string): string {
  const mes = hoy.slice(0, 7);
  const transcurridos = periodosEjercicio(hoy).filter((p) => p <= mes);
  const ultimo = nombreMes(transcurridos[transcurridos.length - 1] ?? mes);
  if (transcurridos.length <= 1) return `${ultimo}, en curso`;
  return `${nombreMes(transcurridos[0])} a ${ultimo}, ${ultimo} en curso`;
}

const unicos = (valores: string[]) => Array.from(new Set(valores.filter(Boolean)));

export function Reportes() {
  const { hoy, rows, clientBase, inactivos, alertas, precios, grupos } = useDatos();
  const abrirCarga = useAbrirCarga();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = pestanaValida(params.get('tab'));
  const q = params.get('q') ?? '';

  const [zona, setZona] = useState('');
  const [filtros, setFiltros] = useState<FiltrosDetalle>({ q, periodo: '', zona: '', fechaCarga: '' });
  const [pagina, setPagina] = useState(1);
  const [nivelInactividad, setNivelInactividad] = useState<NivelInactividad | ''>('');
  const [nivelAlerta, setNivelAlerta] = useState<NivelAlerta | ''>('');

  // Una búsqueda nueva desde el encabezado llega como ?q=… aunque ya estemos en Detalle.
  useEffect(() => {
    setFiltros((f) => (f.q === q ? f : { ...f, q }));
    setPagina(1);
  }, [q]);

  const cambiarPestana = (id: string) => router.push(`${pathname}?tab=${id}`, { scroll: false });

  const periodos = useMemo(() => (hoy ? periodosEjercicio(hoy) : []), [hoy]);
  const periodoHoy = hoy.slice(0, 7);
  const zonas = useMemo(() => unicos([...ZONAS, ...rows.map((r) => r.zona)]).sort(ordenarZonas), [rows]);

  const comparativo = useMemo(() => comparativoZona(rows, zona, periodos, precios, periodoHoy), [rows, zona, periodos, precios, periodoHoy]);
  const promedioMensual = useMemo(
    () => (tab === 'zona' ? summarizeRows(zona ? rows.filter((r) => r.zona === zona) : rows).promedioMensualGeneral : 0),
    [tab, rows, zona],
  );
  const hayGrupos = useMemo(() => codigosDeGrupo(grupos, TODOS_LOS_GRUPOS).size > 0, [grupos]);
  const lineas = useMemo(
    (): LineaReporte[] =>
      tab !== 'lineas' || !hayGrupos
        ? []
        : GRUPOS_SEGUIMIENTO.map((nombre) => ({ nombre, c: comparativoLinea(rows, codigosDeGrupo(grupos, nombre), zona, periodos, precios, periodoHoy) })),
    [tab, hayGrupos, rows, grupos, zona, periodos, precios, periodoHoy],
  );
  const porMes = useMemo(() => (tab === 'inactividad' ? summarizeInactiveByMonth(rows, clientBase) : []), [tab, rows, clientBase]);
  const detalle = useMemo(() => (tab === 'detalle' ? filtrarDetalle(rows, filtros) : []), [tab, rows, filtros]);
  const opcionesDetalle = useMemo(
    () => ({
      periodos: unicos(rows.map((r) => r.periodo)).sort().reverse(),
      zonas: unicos(rows.map((r) => r.zona)).sort(ordenarZonas),
      fechas: unicos(rows.map((r) => dayKey(r.operationDate))).sort().reverse(),
    }),
    [rows],
  );

  if (!hoy) return null;

  const ejercicio = etiquetaEjercicio(hoy);
  const ejercicioAnterior = etiquetaEjercicio(periodoAnioAnterior(periodoHoy));
  const cuentaNiveles = contarNiveles(inactivos);
  const totalInactivos = cuentaNiveles.critico + cuentaNiveles.alto + cuentaNiveles.atencion;
  const pestanas = PESTANAS_REPORTE.map((p) => ({
    id: p.id,
    etiqueta: p.etiqueta,
    contador: p.id === 'inactividad' && totalInactivos ? formatoEntero(totalInactivos) : p.id === 'alertas' && alertas.length ? formatoEntero(alertas.length) : undefined,
  }));

  const exportar: Record<PestanaReporte, (() => void) | null> = {
    zona: comparativo.serie.some((p) => p.actual || p.anterior)
      ? () =>
          descargarCsv(
            `ventas-${zona ? `zona-${zona}` : 'todas-las-zonas'}.csv`,
            comparativo.serie.map((p) => ({ Mes: etiquetaPeriodo(p.periodo), [`Ejercicio ${ejercicio}`]: p.actual, [`Ejercicio ${ejercicioAnterior}`]: p.anterior })),
          )
      : null,
    lineas: lineas.length
      ? () =>
          descargarCsv(
            `lineas-terapeuticas${zona ? `-zona-${zona}` : ''}.csv`,
            lineas.map(({ nombre, c }) => ({
              Línea: nombre,
              'Participación %': c.participacionActual ?? '-',
              'Participación año anterior %': c.participacionAnterior ?? '-',
              'Ventas (meses transcurridos)': c.totalActualComparable,
              'Ventas año anterior (mismos meses)': c.totalAnteriorComparable,
              'Variación %': c.variacionComparable ?? '-',
              'Revaluado a lista vigente': c.totalActualRevaluado ?? '-',
            })),
          )
      : null,
    inactividad: totalInactivos
      ? () =>
          descargarCsv(
            'clientes-inactivos.csv',
            filasCsvInactivos(
              inactivosDeNivel(inactivos, nivelInactividad),
              summarizeInactiveByMonth(rows, clientBase).map((m) => m.period),
            ),
          )
      : null,
    detalle: detalle.length ? () => descargarCsv('registros-filtrados.csv', filasCsvDetalle(detalle)) : null,
    alertas: alertas.length
      ? () =>
          descargarCsv(
            'alertas.csv',
            (nivelAlerta ? alertas.filter((a) => a.nivel === nivelAlerta) : alertas).map((a) => ({ Nivel: a.nivel, Cliente: a.titulo, Detalle: a.detalle, Zona: a.zona ?? '-' })),
          )
      : null,
  };
  const exportarActual = exportar[tab];

  return (
    <>
      <Encabezado
        titulo="Reportes"
        antetitulo={<span>{`Ejercicio ${ejercicio} · ${mesesDelEjercicio(hoy)}`}</span>}
        acciones={
          <Boton icono={<IconoBajar />} onClick={() => exportarActual?.()} disabled={!exportarActual}>
            Exportar CSV
          </Boton>
        }
      />
      <div className="a-subir" style={{ animationDelay: '.08s' }}>
        <Pestanas pestanas={pestanas} activa={tab} alCambiar={cambiarPestana} etiqueta="Tipo de reporte" idPanel="reportes" />
      </div>
      <div key={tab} id="reportes-panel" role="tabpanel" aria-labelledby={`reportes-tab-${tab}`} className="flex flex-col gap-5">
        {tab === 'zona' && (
          <ReporteZona
            comparativo={comparativo}
            zona={zona}
            zonas={zonas}
            alElegirZona={setZona}
            ejercicio={ejercicio}
            ejercicioAnterior={ejercicioAnterior}
            promedioMensual={promedioMensual}
            alCargarLista={() => abrirCarga('precios')}
          />
        )}
        {tab === 'lineas' && (
          <ReporteLineas lineas={lineas} hayGrupos={hayGrupos} zona={zona} zonas={zonas} alElegirZona={setZona} alCargarLista={() => abrirCarga('precios')} />
        )}
        {tab === 'inactividad' && (
          <ReporteInactividad
            inactivos={inactivos}
            porMes={porMes}
            nivel={nivelInactividad}
            alElegirNivel={setNivelInactividad}
            hayBase={clientBase.length > 0}
            alExportar={() => exportar.inactividad?.()}
          />
        )}
        {tab === 'detalle' && (
          <ReporteDetalle
            filas={detalle}
            hayVentas={rows.length > 0}
            filtros={filtros}
            alCambiar={(cambio) => {
              setFiltros((f) => ({ ...f, ...cambio }));
              setPagina(1);
            }}
            opciones={opcionesDetalle}
            pagina={pagina}
            alPagina={(p) => {
              setPagina(p);
              document.getElementById('reportes-panel')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
            }}
          />
        )}
        {tab === 'alertas' && <ReporteAlertas alertas={alertas} nivel={nivelAlerta} alElegirNivel={setNivelAlerta} hayBase={clientBase.length > 0} />}
      </div>
    </>
  );
}
