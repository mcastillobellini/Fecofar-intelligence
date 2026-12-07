'use client';

import { useMemo, useState } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { useAbrirCarga } from '@/components/cargas/ControladorCargas';
import { Encabezado } from '@/components/shell/Encabezado';
import { Boton } from '@/components/ui/Boton';
import { Chip, ChipZona } from '@/components/ui/Chip';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { Pestanas } from '@/components/ui/Pestanas';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { useToast } from '@/components/ui/Toast';
import { ZONAS, mesCorto, ordenarZonas } from '@/lib/ejercicio';
import { formatoEntero } from '@/lib/formato';
import { normalizarZona } from '@/lib/clientes';
import { ActividadMeses } from './ActividadMeses';
import { ModalNuevoCliente } from './ModalNuevoCliente';
import { PanelCliente } from './PanelCliente';
import { enSegmento, filasClientes, normalizarTexto, type FilaCliente, type Segmento } from './modelo';

const POR_PAGINA = 50;

function IconoMas() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0082c2" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function IconoSubir() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M12 15V4M7 9l5-5 5 5M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4" />
    </svg>
  );
}

export function Clientes() {
  const { hoy, rows, clientBase, inactivos, crearCliente, cambiarEstadoCliente } = useDatos();
  const abrirCarga = useAbrirCarga();
  const { mostrar } = useToast();

  const [segmento, setSegmento] = useState<Segmento>('todos');
  const [zona, setZona] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const [altaAbierta, setAltaAbierta] = useState(false);
  const [elegido, setElegido] = useState<string | null>(null);
  const [nuevoId, setNuevoId] = useState<string | null>(null);

  const filas = useMemo(() => (hoy ? filasClientes(clientBase, inactivos, rows, hoy) : []), [clientBase, inactivos, rows, hoy]);
  const zonas = useMemo(
    () => Array.from(new Set([...ZONAS, ...clientBase.map((c) => normalizarZona(c.zona)).filter(Boolean)])).sort(ordenarZonas),
    [clientBase],
  );

  const porZonaYBusqueda = useMemo(() => {
    const q = normalizarTexto(busqueda);
    return filas.filter((f) => (!zona || normalizarZona(f.base.zona) === zona) && (!q || f.busqueda.includes(q)));
  }, [filas, zona, busqueda]);

  const contar = (s: Segmento) => porZonaYBusqueda.filter((f) => enSegmento(f, s)).length;
  const visibles = porZonaYBusqueda.filter((f) => enSegmento(f, segmento));
  const pagina1 = visibles.slice(0, pagina * POR_PAGINA);
  const baseActiva = clientBase.filter((c) => c.activo && c.manualState !== 'inactivo').length;
  const filaElegida = elegido ? filas.find((f) => f.base.id === elegido) ?? null : null;

  const reiniciar = <T,>(fijar: (v: T) => void) => (v: T) => {
    fijar(v);
    setPagina(1);
  };

  const columnas: Columna<FilaCliente>[] = [
    { id: 'nro', titulo: 'N°', ancho: '88px', celda: (f) => <span className="whitespace-nowrap font-bold">{f.base.nroCliente}</span> },
    {
      id: 'cliente',
      titulo: 'Cliente',
      ancho: 'minmax(0, 1.6fr)',
      celda: (f) => (
        <div className="min-w-0">
          <div className="truncate font-bold">{f.base.razonSocial}</div>
          <div className="truncate text-[13px] text-tenue">{[f.base.localidad, f.base.provincia].filter(Boolean).join(', ') || '—'}</div>
        </div>
      ),
    },
    { id: 'zona', titulo: 'Zona', ancho: '72px', celda: (f) => <Chip tono="marino">{f.base.zona || '—'}</Chip> },
    { id: 'vendedor', titulo: 'Vendedor', ancho: 'minmax(0, 1fr)', celda: (f) => <span className="truncate text-marino-medio">{f.base.vendedor || '—'}</span> },
    { id: 'actividad', titulo: 'Últimos 12 meses', ancho: '168px', celda: (f) => <ActividadMeses meses={f.meses} /> },
    { id: 'ultima', titulo: 'Última compra', ancho: '128px', celda: (f) => <span className="whitespace-nowrap text-marino-medio">{f.ultimaCompra ?? '—'}</span> },
    { id: 'estado', titulo: 'Estado', ancho: '180px', celda: (f) => <Chip tono={f.estado.tono}>{f.estado.texto}</Chip> },
    {
      id: 'accion',
      titulo: <span className="solo-lector">Acciones</span>,
      ancho: '56px',
      alinear: 'der',
      celda: (f) => (
        <button
          type="button"
          aria-label={`Ver ficha de ${f.base.razonSocial}`}
          onClick={(e) => {
            e.stopPropagation();
            setElegido(f.base.id);
          }}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-linea bg-white text-lg text-tenue transition-colors hover:border-azul-texto hover:text-marino"
        >
          ›
        </button>
      ),
    },
  ];

  const segmentos = [
    { id: 'todos', etiqueta: 'Todos', contador: formatoEntero(contar('todos')) },
    { id: 'compra', etiqueta: hoy ? `Con compra en ${mesCorto(hoy.slice(0, 7))}.` : 'Con compra en el mes', contador: formatoEntero(contar('compra')) },
    { id: 'inactivos', etiqueta: 'Inactivos 2+ meses', contador: formatoEntero(contar('inactivos')) },
    { id: 'baja', etiqueta: 'Baja manual', contador: formatoEntero(contar('baja')) },
    { id: 'prospectos', etiqueta: 'Prospectos', contador: formatoEntero(contar('prospectos')) },
  ];

  return (
    <>
      <Encabezado
        titulo="Clientes"
        antetitulo={<span>Base maestra por zona</span>}
        acciones={
          <>
            <Boton variante="secundario" icono={<IconoSubir />} onClick={() => abrirCarga('base')}>
              Importar base
            </Boton>
            <Boton icono={<IconoMas />} onClick={() => setAltaAbierta(true)}>
              Nuevo cliente
            </Boton>
          </>
        }
      />

      {clientBase.length === 0 ? (
        <div className="a-subir rounded-3xl border border-linea bg-white shadow-calida" style={{ animationDelay: '.08s' }}>
          <EstadoVacio
            titulo="Importá la base para ver inactividad"
            texto="Con la base de clientes cargada vas a ver quién compró este mes, quién lleva meses sin comprar y los prospectos."
            accion={
              <div className="flex flex-wrap justify-center gap-2.5">
                <Boton variante="secundario" onClick={() => setAltaAbierta(true)}>
                  Crear un cliente
                </Boton>
                <Boton onClick={() => abrirCarga('base')}>Importar base</Boton>
              </div>
            }
          />
        </div>
      ) : (
        <>
          <div className="a-subir" style={{ animationDelay: '.08s' }}>
            <Pestanas pestanas={segmentos} activa={segmento} alCambiar={(id) => reiniciar(setSegmento)(id as Segmento)} etiqueta="Estado del cliente" idPanel="clientes" chica />
          </div>
          <div className="a-subir flex flex-wrap items-center gap-3" style={{ animationDelay: '.14s' }}>
            <label className="campo-caja flex h-11 flex-[1_1_280px] items-center gap-2 rounded-xl border border-linea bg-white px-3.5 transition-shadow">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#56627e" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="M20 20l-4-4" />
              </svg>
              <input
                aria-label="Buscar clientes"
                value={busqueda}
                onChange={(e) => reiniciar(setBusqueda)(e.target.value)}
                placeholder="Buscar por número, razón social, CUIT o localidad"
                className="flex-auto border-0 bg-transparent text-sm text-marino outline-none"
              />
            </label>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por zona">
              <ChipZona zona="" activa={zona === ''} alElegir={() => reiniciar(setZona)('')}>
                Todas
              </ChipZona>
              {zonas.map((z) => (
                <ChipZona key={z} zona={z} activa={zona === z} alElegir={() => reiniciar(setZona)(z)} />
              ))}
            </div>
          </div>

          <div
            id="clientes-panel"
            role="tabpanel"
            aria-labelledby={`clientes-tab-${segmento}`}
            className="a-subir overflow-hidden rounded-3xl border border-linea bg-white shadow-calida"
            style={{ animationDelay: '.2s' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linea bg-fondo px-[18px] py-3 text-[13px]">
              <span className="font-bold">
                Base activa: <span className="text-azul-texto">{formatoEntero(baseActiva)}</span>
              </span>
              <span className="text-tenue">Activos sin baja manual</span>
            </div>
            <TablaGrilla
              etiqueta="Clientes"
              columnas={columnas}
              filas={pagina1}
              clave={(f) => f.base.id}
              minimo={980}
              alClicFila={(f) => setElegido(f.base.id)}
              claseFila={(f, i) => (f.base.id === nuevoId ? 'a-destello' : i < 20 ? 'a-subir' : '')}
              estiloFila={(f, i) => (f.base.id === nuevoId ? { animationDuration: '2.2s' } : i < 20 ? { animationDelay: `${0.25 + i * 0.03}s`, animationDuration: '.55s' } : undefined)}
              vacio={<EstadoVacio compacto titulo="No hay clientes con ese filtro" texto="Probá con otra zona, otro segmento o borrá la búsqueda." />}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutro px-[18px] py-3.5 text-[13px] text-tenue">
              <span>
                Mostrando {formatoEntero(pagina1.length)} de {formatoEntero(visibles.length)} clientes
              </span>
              {pagina1.length < visibles.length && (
                <Boton variante="secundario" className="h-10 text-[13px]" onClick={() => setPagina((p) => p + 1)}>
                  Ver más
                </Boton>
              )}
            </div>
          </div>
        </>
      )}

      <ModalNuevoCliente
        abierto={altaAbierta}
        alCerrar={() => setAltaAbierta(false)}
        base={clientBase}
        zonas={zonas}
        crear={crearCliente}
        alCrear={(fila) => {
          setNuevoId(fila.id);
          setSegmento('todos');
          setZona('');
          setBusqueda('');
          setPagina(1);
          mostrar(`Cliente ${fila.nroCliente} creado en la zona ${fila.zona}.`);
        }}
      />
      <PanelCliente fila={filaElegida} alCerrar={() => setElegido(null)} cambiarEstado={cambiarEstadoCliente} alCambiar={(m) => mostrar(m)} />
    </>
  );
}
