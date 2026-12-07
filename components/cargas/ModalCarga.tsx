'use client';

import { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { useDatos, type Analisis, type OpcionesCarga, type TipoCarga } from '@/components/datos/DatosComerciales';
import { Modal } from '@/components/ui/Modal';
import { ZonaArchivo } from '@/components/ui/ZonaArchivo';
import { Boton } from '@/components/ui/Boton';
import { useToast } from '@/components/ui/Toast';
import { ZONAS, etiquetaEjercicio, periodosEjercicio } from '@/lib/ejercicio';
import { formatoEntero, formatoMillones } from '@/lib/formato';

const textos: Record<TipoCarga, { titulo: string; descripcion: string; ayuda: string }> = {
  parte: {
    titulo: 'Cargar parte diario',
    descripcion: 'Excel con hojas PEDIDO. La zona se lee del archivo.',
    ayuda: '.xlsx o .xls · si ya se cargó el mismo contenido, te avisamos',
  },
  historico: {
    titulo: 'Cargar consumo histórico',
    descripcion: 'Excel mensual de un ejercicio. Sirve para comparar contra el ejercicio en curso.',
    ayuda: '.xlsx o .xls · la zona y el ejercicio se toman del nombre si no los elegís',
  },
  precios: {
    titulo: 'Cargar lista de precios',
    descripcion: 'Lista Estuchados u Hospitalarios. Se usa para revaluar a precio vigente.',
    ayuda: '.xlsx o .xls · formato habitual de la droguería',
  },
  base: {
    titulo: 'Importar base de clientes',
    descripcion: 'Excel con la base. Las bajas manuales que ya cargaste se respetan.',
    ayuda: '.xlsx o .xls · una fila por cliente',
  },
};

type Paso = { texto: string; ok: boolean; error?: boolean };

function pasosDe(a: Analisis): Paso[] {
  if (a.tipo === 'parte') {
    return [
      { texto: `${a.hojas} ${a.hojas === 1 ? 'hoja PEDIDO leída' : 'hojas PEDIDO leídas'}`, ok: true },
      a.repetido ? { texto: 'Ese contenido ya se cargó antes', ok: false, error: true } : { texto: 'Contenido nuevo: no hay duplicados', ok: true },
      { texto: `${formatoEntero(a.rows.length)} renglones · ${formatoMillones(a.neto)} · zona ${a.zonas.join(', ') || 'sin zona'}`, ok: true },
    ];
  }
  if (a.tipo === 'historico') {
    return [
      { texto: `${a.summary.sheetsProcessed} ${a.summary.sheetsProcessed === 1 ? 'hoja leída' : 'hojas leídas'}${a.summary.sheetsSkipped.length ? ` · ${a.summary.sheetsSkipped.length} descartadas` : ''}`, ok: true },
      a.repetido ? { texto: 'Ya hay una carga con ese archivo', ok: false, error: true } : { texto: 'Archivo nuevo: no hay duplicados', ok: true },
      { texto: `${formatoEntero(a.rows.length)} filas · ${formatoMillones(a.neto)} · zona ${a.zonas.join(', ') || 'sin zona'}`, ok: true },
    ];
  }
  if (a.tipo === 'precios') {
    return [
      { texto: `${formatoEntero(a.precios.length)} productos con precio`, ok: true },
      { texto: `${formatoEntero(a.conLinea)} con línea terapéutica`, ok: true },
      { texto: `Lista ${a.categoria === 'estuchados' ? 'Estuchados' : 'Hospitalarios'} · período ${a.periodo}`, ok: true },
    ];
  }
  return [
    { texto: `${formatoEntero(a.filas.length)} clientes leídos`, ok: true },
    { texto: `${formatoEntero(a.nuevos)} nuevos · ${formatoEntero(a.actualizados)} ya estaban`, ok: true },
  ];
}

function textoBoton(a: Analisis | null, tipo: TipoCarga): string {
  if (!a) return tipo === 'base' ? 'Importar clientes' : tipo === 'precios' ? 'Cargar lista' : 'Importar';
  if (a.tipo === 'parte') return `Importar ${formatoEntero(a.rows.length)} renglones`;
  if (a.tipo === 'historico') return `Importar ${formatoEntero(a.rows.length)} filas`;
  if (a.tipo === 'precios') return `Cargar ${formatoEntero(a.precios.length)} precios`;
  return `Importar ${formatoEntero(a.filas.length)} clientes`;
}

const ejercicioDelNombre = (nombre: string) => nombre.match(/(20\d{2})\s*[-_]\s*(20\d{2})/)?.slice(1, 3).join('-') ?? '';

type Props = { tipo: TipoCarga | null; alCerrar: () => void };

export function ModalCarga({ tipo, alCerrar }: Props) {
  const { hoy, analizar, confirmar } = useDatos();
  const { mostrar } = useToast();
  const abierto = tipo !== null;
  const t = tipo ?? 'parte';

  const [archivo, setArchivo] = useState<File | null>(null);
  const [analisis, setAnalisis] = useState<Analisis | null>(null);
  const [progreso, setProgreso] = useState(0);
  const [error, setError] = useState('');
  const [sacudir, setSacudir] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [opciones, setOpciones] = useState<OpcionesCarga>({});
  const vuelta = useRef(0);

  const ejercicios = hoy
    ? Array.from({ length: 4 }, (_, i) => {
        const desde = Number(periodosEjercicio(hoy)[0].slice(0, 4)) - i;
        return `${desde}-${desde + 1}`;
      })
    : [];

  // Al abrir: opciones por defecto y todo en cero.
  useEffect(() => {
    if (!abierto) return;
    setArchivo(null);
    setAnalisis(null);
    setProgreso(0);
    setError('');
    setGuardando(false);
    const anterior = hoy ? `${Number(periodosEjercicio(hoy)[0].slice(0, 4)) - 1}-${periodosEjercicio(hoy)[0].slice(0, 4)}` : '';
    setOpciones({ fechaCarga: hoy, notas: '', ejercicio: anterior, zona: '', vendedor: '', categoria: 'estuchados', periodo: hoy.slice(0, 7) });
  }, [abierto, tipo, hoy]);

  const fallar = (mensaje: string) => {
    setError(mensaje);
    setSacudir((n) => n + 1);
  };

  const procesar = async (file: File, opcionesUsadas: OpcionesCarga) => {
    const id = ++vuelta.current;
    setArchivo(file);
    setAnalisis(null);
    setError('');
    setProgreso(8);
    const inicio = performance.now();
    try {
      const resultado = await analizar(t, file, opcionesUsadas);
      if (id !== vuelta.current) return;
      // Pasos visibles aunque el análisis sea instantáneo.
      const espera = Math.max(0, 700 - (performance.now() - inicio));
      setProgreso(45);
      window.setTimeout(() => {
        if (id !== vuelta.current) return;
        setProgreso(100);
        setAnalisis(resultado);
        if ((resultado.tipo === 'parte' || resultado.tipo === 'historico') && resultado.repetido) {
          fallar(resultado.tipo === 'parte' ? 'Ese archivo ya fue cargado previamente (mismo contenido).' : 'Ya existe una importación con el mismo nombre de archivo. Si es intencional, renombralo antes de subirlo de nuevo.');
        }
      }, espera);
    } catch (e) {
      if (id !== vuelta.current) return;
      setProgreso(0);
      fallar(e instanceof Error ? e.message : 'No pude leer el archivo.');
    }
  };

  const elegir = (file: File) => {
    let usadas = opciones;
    if (t === 'historico') {
      const delNombre = ejercicioDelNombre(file.name);
      if (delNombre) {
        usadas = { ...opciones, ejercicio: delNombre };
        setOpciones(usadas);
      }
    }
    void procesar(file, usadas);
  };

  const cambiarOpcion = (cambio: Partial<OpcionesCarga>) => {
    const nuevas = { ...opciones, ...cambio };
    setOpciones(nuevas);
    // Las opciones entran en el análisis: con archivo elegido, se vuelve a leer.
    if (archivo && !('notas' in cambio)) void procesar(archivo, nuevas);
  };

  const importar = async () => {
    if (!analisis) return;
    setGuardando(true);
    setError('');
    try {
      const final = analisis.tipo === 'parte' && opciones.notas !== analisis.summary.notes ? { ...analisis, summary: { ...analisis.summary, notes: opciones.notas || undefined } } : analisis;
      const mensaje = await confirmar(final);
      mostrar(mensaje);
      alCerrar();
    } catch (e) {
      fallar(e instanceof Error ? e.message : 'No se pudo guardar la carga.');
    } finally {
      setGuardando(false);
    }
  };

  const bloqueado =
    !analisis || guardando || ((analisis.tipo === 'parte' || analisis.tipo === 'historico') && analisis.repetido);
  const texto = textos[t];
  const pasos = analisis ? pasosDe(analisis) : [];

  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={texto.titulo}
      descripcion={texto.descripcion}
      sacudir={sacudir}
      icono={<FileSpreadsheet size={22} aria-hidden="true" />}
      pie={
        <>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton onClick={importar} disabled={bloqueado} aria-busy={guardando}>
            {guardando ? 'Guardando…' : textoBoton(analisis, t)}
          </Boton>
        </>
      }
    >
      {!archivo ? (
        <ZonaArchivo alElegir={elegir} ayuda={texto.ayuda} />
      ) : (
        <div className="a-modal flex flex-col gap-3 rounded-[18px] border border-linea bg-white p-4">
          <div className="flex items-center justify-between gap-3 text-sm">
            <strong className="min-w-0 truncate">{archivo.name}</strong>
            <span className="flex flex-none items-center gap-3 text-tenue">
              {progreso} %
              <button type="button" onClick={() => { vuelta.current++; setArchivo(null); setAnalisis(null); setError(''); setProgreso(0); }} className="text-[13px] font-bold text-azul-oscuro hover:underline">
                Cambiar
              </button>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-neutro" role="progressbar" aria-valuenow={progreso} aria-valuemin={0} aria-valuemax={100} aria-label="Avance de la lectura">
            <div className="h-full rounded-full bg-azul" style={{ width: `${progreso}%`, transition: 'width .6s var(--e-entrada)' }} />
          </div>
          {(pasos.length ? pasos : [{ texto: 'Leyendo el archivo…', ok: false }]).map((p, i) => (
            <div key={i} className="a-subir flex items-center gap-2.5 text-[13px]" style={{ animationDelay: `${i * 0.18}s`, color: p.ok ? '#0f214e' : p.error ? '#a8322a' : '#67738f' }}>
              <span
                className={`flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full text-xs font-bold text-white ${p.ok ? 'a-pop' : ''}`}
                style={{ background: p.ok ? '#15805a' : p.error ? '#d2453a' : '#d2d9e7', animationDelay: `${i * 0.18 + 0.1}s` }}
                aria-hidden="true"
              >
                {p.ok ? '✓' : p.error ? '!' : '·'}
              </span>
              {p.texto}
            </div>
          ))}
        </div>
      )}

      {t === 'parte' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="etq">
            Fecha de carga
            <input type="date" className="campo normal-case tracking-normal" value={opciones.fechaCarga ?? ''} onChange={(e) => cambiarOpcion({ fechaCarga: e.target.value })} />
          </label>
          <label className="etq">
            Observaciones
            <input className="campo normal-case tracking-normal" placeholder="Ej: reposición urgente" value={opciones.notas ?? ''} onChange={(e) => setOpciones({ ...opciones, notas: e.target.value })} />
          </label>
        </div>
      )}
      {t === 'historico' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="etq">
            Ejercicio
            <select className="campo normal-case tracking-normal" value={opciones.ejercicio ?? ''} onChange={(e) => cambiarOpcion({ ejercicio: e.target.value })}>
              {[...new Set([opciones.ejercicio ?? '', ...ejercicios])].filter(Boolean).map((e) => (
                <option key={e} value={e}>
                  {etiquetaEjercicio(`${e.slice(0, 4)}-07`)}
                </option>
              ))}
            </select>
          </label>
          <label className="etq">
            Zona
            <select className="campo normal-case tracking-normal" value={opciones.zona ?? ''} onChange={(e) => cambiarOpcion({ zona: e.target.value })}>
              <option value="">Del archivo</option>
              {ZONAS.map((z) => (
                <option key={z} value={z}>
                  Zona {z}
                </option>
              ))}
            </select>
          </label>
          <label className="etq">
            Vendedor
            <input className="campo normal-case tracking-normal" placeholder="Si el archivo no lo trae" value={opciones.vendedor ?? ''} onChange={(e) => setOpciones({ ...opciones, vendedor: e.target.value })} onBlur={() => archivo && void procesar(archivo, opciones)} />
          </label>
        </div>
      )}
      {t === 'precios' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="etq">
            Lista
            <select className="campo normal-case tracking-normal" value={opciones.categoria ?? 'estuchados'} onChange={(e) => cambiarOpcion({ categoria: e.target.value as 'estuchados' | 'hospitalarios' })}>
              <option value="estuchados">Estuchados</option>
              <option value="hospitalarios">Hospitalarios</option>
            </select>
          </label>
          <label className="etq">
            Período de vigencia
            <input type="month" className="campo normal-case tracking-normal" value={opciones.periodo ?? ''} onChange={(e) => cambiarOpcion({ periodo: e.target.value })} />
          </label>
        </div>
      )}

      {error && (
        <p role="alert" className="m-0 rounded-xl bg-critico-suave px-3.5 py-2.5 text-[13px] font-semibold text-critico-texto">
          {error}
        </p>
      )}
    </Modal>
  );
}
