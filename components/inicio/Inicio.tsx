'use client';

import { useEffect, useMemo, useState } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { useAbrirCarga } from '@/components/cargas/ControladorCargas';
import { Encabezado } from '@/components/shell/Encabezado';
import { Boton } from '@/components/ui/Boton';
import { useToast } from '@/components/ui/Toast';
import { resumenInicio, serieEjercicio } from '@/lib/inicio';
import { GRUPOS_SEGUIMIENTO, codigosDeGrupo, comparativoLinea } from '@/lib/comparativos';
import { periodosEjercicio } from '@/lib/ejercicio';
import { ZONA_HORARIA } from '@/lib/fechas';
import { ResumenMes } from './ResumenMes';
import { CumplimientoZonas } from './CumplimientoZonas';
import { GraficoEjercicio } from './GraficoEjercicio';
import { AlertasHoy, LineasSeguimiento, UltimasCargas, type LineaResumen } from './PanelesInicio';

function IconoSubir() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0082c2" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 15V4M7 9l5-5 5 5M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4" />
    </svg>
  );
}

/** Banner para arrancar cuando todavía no hay ventas cargadas. */
export function ArranqueSinDatos() {
  const { sesion, cargarDatosEjemplo } = useDatos();
  const abrirCarga = useAbrirCarga();
  const { mostrar } = useToast();
  const [avance, setAvance] = useState('');

  const cargarEjemplo = async () => {
    try {
      const mensaje = await cargarDatosEjemplo(setAvance);
      mostrar(mensaje);
    } catch (e) {
      mostrar(e instanceof Error ? e.message : 'No se pudieron cargar los datos de ejemplo.', 'error');
    } finally {
      setAvance('');
    }
  };

  return (
    <section className="a-subir relative flex flex-wrap items-center gap-6 overflow-hidden rounded-3xl border border-linea bg-white p-7 shadow-calida" style={{ animationDelay: '.08s' }}>
      <div aria-hidden="true" className="a-latido absolute -right-16 -top-16 h-56 w-56 rounded-full bg-lavanda" />
      <div className="relative min-w-[260px] flex-1">
        <h2 className="m-0 font-serif text-2xl font-semibold">Todavía no hay ventas cargadas</h2>
        <p className="mb-0 mt-2 max-w-[560px] text-sm leading-relaxed text-tenue">
          Subí el parte diario de hoy y el consumo histórico del ejercicio anterior para ver el cumplimiento por zona, la comparación y la inactividad.
          {sesion?.demo && ' Si querés recorrer la app antes, cargá el set de datos de ejemplo.'}
        </p>
      </div>
      <div className="relative flex flex-wrap gap-2.5">
        {sesion?.demo && (
          <Boton variante="secundario" onClick={cargarEjemplo} disabled={!!avance} aria-busy={!!avance}>
            {avance ? (
              <>
                <span className="a-girar h-4 w-4 rounded-full border-2 border-linea border-t-azul" aria-hidden="true" />
                {avance}
              </>
            ) : (
              'Cargar datos de ejemplo'
            )}
          </Boton>
        )}
        <Boton onClick={() => abrirCarga('parte')} icono={<IconoSubir />}>
          Cargar parte diario
        </Boton>
      </div>
    </section>
  );
}

function saludoSegunHora(): string {
  const h = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: ZONA_HORARIA })) % 24;
  return h < 12 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
}

export function Inicio() {
  const { hoy, rows, imports, clientBase, inactivos, objetivos, alertas, precios, grupos } = useDatos();
  const abrirCarga = useAbrirCarga();
  const [saludo, setSaludo] = useState('Hola');
  useEffect(() => setSaludo(saludoSegunHora()), []);

  const resumen = useMemo(() => (hoy ? resumenInicio(rows, clientBase, inactivos, objetivos, hoy) : null), [rows, clientBase, inactivos, objetivos, hoy]);
  const serie = useMemo(() => (hoy ? serieEjercicio(rows, hoy) : []), [rows, hoy]);
  const lineas = useMemo((): LineaResumen[] => {
    if (!hoy) return [];
    const periodos = periodosEjercicio(hoy);
    return GRUPOS_SEGUIMIENTO.map((nombre) => {
      const c = comparativoLinea(rows, codigosDeGrupo(grupos, nombre), '', periodos, precios, hoy.slice(0, 7));
      return {
        nombre,
        participacion: c.participacionActual,
        delta: c.participacionActual !== null && c.participacionAnterior !== null ? c.participacionActual - c.participacionAnterior : null,
      };
    });
  }, [rows, grupos, precios, hoy]);

  return (
    <>
      <Encabezado
        titulo={`${saludo}, gerencia`}
        buscador
        acciones={
          <Boton onClick={() => abrirCarga('parte')} icono={<IconoSubir />}>
            Cargar parte diario
          </Boton>
        }
      />
      {!resumen ? null : (
        <>
          {rows.length === 0 && <ArranqueSinDatos />}
          <ResumenMes resumen={resumen} hoy={hoy} tamanoBase={clientBase.length} />
          <CumplimientoZonas zonas={resumen.cumplimiento} ritmo={resumen.ritmo} />
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <GraficoEjercicio serie={serie} hoy={hoy} />
            <UltimasCargas imports={imports} rows={rows} hoy={hoy} alNuevaCarga={() => abrirCarga('parte')} />
          </section>
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <AlertasHoy alertas={alertas} hayBase={clientBase.length > 0} />
            <LineasSeguimiento lineas={lineas} alCargarLista={() => abrirCarga('precios')} />
          </section>
        </>
      )}
    </>
  );
}
