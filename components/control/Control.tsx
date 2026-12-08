'use client';

import { useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useDatos } from '@/components/datos/DatosComerciales';
import { useAbrirCarga } from '@/components/cargas/ControladorCargas';
import { Encabezado } from '@/components/shell/Encabezado';
import { Boton } from '@/components/ui/Boton';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { Pestanas } from '@/components/ui/Pestanas';
import { FiltroZonas } from '@/components/reportes/piezas';
import { ZONAS, etiquetaEjercicio, etiquetaPeriodo, nombreMes, ordenarZonas, periodoAnioAnterior, periodosEjercicio, sumarMeses } from '@/lib/ejercicio';
import { clientesFueraDeBase, controlPartes, productosSinPrecio, renglonesSinUnidades } from '@/lib/calidad';
import { formatoEntero } from '@/lib/formato';
import { PESTANAS_CONTROL, pestanaControl, type ContextoControl } from './modelo';
import { PestanaTablero } from './PestanaTablero';
import { PestanaCartera } from './PestanaCartera';
import { PestanaCrecimiento } from './PestanaCrecimiento';
import { PestanaConcentracion } from './PestanaConcentracion';
import { PestanaLineas } from './PestanaLineas';
import { PestanaProductos } from './PestanaProductos';
import { PestanaLocalidades } from './PestanaLocalidades';
import { PestanaPedidos } from './PestanaPedidos';
import { PestanaDatos } from './PestanaDatos';

function IconoInforme() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M10 13h6M10 17h6" />
    </svg>
  );
}

const unicos = (valores: string[]) => Array.from(new Set(valores.filter(Boolean)));

/** Control comercial: los macrocontroles que la app no daba, en una pestaña cada uno. */
export function Control() {
  const { hoy, rows, clientBase, precios } = useDatos();
  const abrirCarga = useAbrirCarga();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = pestanaControl(params.get('tab'));
  const [zona, setZona] = useState('');

  const zonas = useMemo(() => unicos([...ZONAS, ...rows.map((r) => r.zona)]).sort(ordenarZonas), [rows]);
  const ctx = useMemo((): ContextoControl | null => {
    if (!hoy) return null;
    const periodos = periodosEjercicio(hoy);
    const periodoHoy = hoy.slice(0, 7);
    const cerrado = sumarMeses(periodoHoy, -1);
    const cerrados = periodos.filter((p) => p < periodoHoy);
    return {
      hoy,
      periodoHoy,
      periodos,
      transcurridos: periodos.filter((p) => p <= periodoHoy),
      cerrado,
      comparables: cerrados.length ? cerrados : [cerrado],
      rango: cerrados.length > 1 ? `julio a ${nombreMes(cerrado)}` : cerrados.length ? 'julio' : etiquetaPeriodo(cerrado).toLowerCase(),
      zona,
      zonas,
      ejercicio: etiquetaEjercicio(hoy),
      ejercicioAnterior: etiquetaEjercicio(periodoAnioAnterior(periodoHoy)),
    };
  }, [hoy, zona, zonas]);

  // Cuántos controles de datos tienen algo para revisar (contador de la pestaña).
  const problemas = useMemo(() => {
    if (!ctx) return 0;
    const comparados = [...ctx.transcurridos, ...ctx.transcurridos.map(periodoAnioAnterior)];
    return [
      controlPartes(rows, ctx.zonas, ctx.periodoHoy, ctx.hoy).faltantes > 0,
      !precios.size || productosSinPrecio(rows, precios, ctx.transcurridos).productos.length > 0,
      clientBase.length > 0 && clientesFueraDeBase(rows, clientBase, ctx.transcurridos).clientes.length > 0,
      renglonesSinUnidades(rows, comparados).renglones > 0,
    ].filter(Boolean).length;
  }, [ctx, rows, clientBase, precios]);

  if (!ctx) return null;
  const definicion = PESTANAS_CONTROL.find((p) => p.id === tab)!;
  const pestanas = PESTANAS_CONTROL.map((p) => ({ id: p.id, etiqueta: p.etiqueta, contador: p.id === 'datos' && problemas ? formatoEntero(problemas) : undefined }));

  return (
    <>
      <Encabezado
        titulo="Control comercial"
        antetitulo={<span>{`Ejercicio ${ctx.ejercicio} · los meses cerrados (${ctx.rango}) contra los mismos del año anterior`}</span>}
        acciones={
          <Boton variante="secundario" icono={<IconoInforme />} onClick={() => router.push('/informe')}>
            Informe del mes
          </Boton>
        }
      />
      <div className="a-subir" style={{ animationDelay: '.06s' }}>
        <Pestanas pestanas={pestanas} activa={tab} alCambiar={(id) => router.push(`${pathname}?tab=${id}`, { scroll: false })} etiqueta="Control" idPanel="control" chica />
      </div>
      {rows.length === 0 ? (
        <div className="a-subir rounded-3xl border border-linea bg-white" style={{ animationDelay: '.1s' }}>
          <EstadoVacio
            titulo="Todavía no hay ventas cargadas"
            texto="Cargá el parte diario y el consumo histórico para ver los controles."
            accion={<Boton onClick={() => abrirCarga('parte')}>Cargar parte diario</Boton>}
          />
        </div>
      ) : (
        <div key={tab} id="control-panel" role="tabpanel" aria-labelledby={`control-tab-${tab}`} className="flex flex-col gap-5">
          {definicion.conZona && <FiltroZonas zonas={zonas} zona={zona} alElegir={setZona} retraso={0.08} />}
          {tab === 'zonas' && <PestanaTablero ctx={ctx} alElegirZona={(z) => { setZona(z); router.push(`${pathname}?tab=crecimiento`, { scroll: false }); }} />}
          {tab === 'cartera' && <PestanaCartera ctx={ctx} />}
          {tab === 'crecimiento' && <PestanaCrecimiento ctx={ctx} />}
          {tab === 'concentracion' && <PestanaConcentracion ctx={ctx} />}
          {tab === 'lineas' && <PestanaLineas ctx={ctx} />}
          {tab === 'productos' && <PestanaProductos ctx={ctx} />}
          {tab === 'localidades' && <PestanaLocalidades ctx={ctx} />}
          {tab === 'pedidos' && <PestanaPedidos ctx={ctx} />}
          {tab === 'datos' && <PestanaDatos ctx={ctx} />}
        </div>
      )}
    </>
  );
}
