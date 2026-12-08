'use client';

/**
 * Proveedor de datos de la app. Reúne lo que antes vivía dentro de
 * DashboardClient: sesión, lectura de Supabase, caché en localStorage, modo
 * demo y las acciones de carga. Las pantallas solo leen y llaman acciones.
 *
 * Reglas que se conservan de la app anterior:
 * - Sin credenciales de Supabase se trabaja en modo demo (localStorage).
 * - La caché local carga primero y Supabase la reemplaza al iniciar sesión.
 * - Solo se vuelve a traer todo en SIGNED_IN / INITIAL_SESSION: Supabase
 *   dispara el mismo evento cada vez que renueva el token y eso pisaba
 *   cambios recientes con lo que hubiera en la base en ese instante.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { parseClientBaseWorkbook, parseCommercialWorkbook, readWorkbook } from '@/lib/excel-parser';
import { guessZonaFromFileName, parseHistoricalConsumptionWorkbook } from '@/lib/historical-import-parser';
import { persistHistoricalImport } from '@/lib/persist-historical-import';
import { fetchGruposTerapeuticos, fetchHistorialListas, fetchPreciosVigentes, parseListaPrecios, persistListaPrecios, type PrecioProducto } from '@/lib/precios';
import { aumentosDeLista } from '@/lib/balance';
import { buildInactiveClients } from '@/lib/analytics';
import {
  borrarImportacion,
  fetchAllFromSupabase,
  insertarCliente,
  persistClientBase,
  persistObjetivoZona,
  persistParteDiario,
} from '@/lib/persistencia';
import {
  getStoredClientBase,
  getStoredImports,
  getStoredObjetivos,
  getStoredRows,
  storeClientBase,
  storeImports,
  storeObjetivos,
  storeRows,
  type ObjetivosZona,
} from '@/lib/storage';
import { claveBase, validarNuevoCliente, type BorradorCliente } from '@/lib/clientes';
import { alertasPriorizadas, caidasSemestrales, type Alerta } from '@/lib/inicio';
import { hoyAR } from '@/lib/fechas';
import { ordenarZonas } from '@/lib/ejercicio';
import type { ClientBaseRow, ClientInactivityRow, CommercialRow, HistoricalImportSummary, ImportSummary } from '@/lib/types';

const DEMO_SESION_KEY = 'fecofar_demo_sesion';
// "Recordarme" apagado: la sesión se corta al cerrar la pestaña.
const NO_RECORDAR_KEY = 'fecofar_no_recordar';
const PESTANA_KEY = 'fecofar_pestana_abierta';

export type EstadoSesion = 'cargando' | 'sin_sesion' | 'con_sesion';
export type Sesion = { email: string; demo: boolean };

export type TipoCarga = 'parte' | 'historico' | 'precios' | 'base';

export type AnalisisParte = {
  tipo: 'parte';
  archivo: string;
  rows: CommercialRow[];
  summary: ImportSummary;
  hojas: number;
  neto: number;
  zonas: string[];
  repetido: boolean;
};
export type AnalisisHistorico = {
  tipo: 'historico';
  archivo: string;
  rows: CommercialRow[];
  summary: HistoricalImportSummary;
  neto: number;
  zonas: string[];
  repetido: boolean;
};
export type AnalisisPrecios = {
  tipo: 'precios';
  archivo: string;
  precios: PrecioProducto[];
  categoria: 'estuchados' | 'hospitalarios';
  periodo: string;
  conLinea: number;
};
export type AnalisisBase = { tipo: 'base'; archivo: string; filas: ClientBaseRow[]; nuevos: number; actualizados: number };
export type Analisis = AnalisisParte | AnalisisHistorico | AnalisisPrecios | AnalisisBase;

export type OpcionesCarga = {
  fechaCarga?: string;
  notas?: string;
  ejercicio?: string;
  zona?: string;
  vendedor?: string;
  categoria?: 'estuchados' | 'hospitalarios';
  periodo?: string;
};

type Datos = {
  estado: EstadoSesion;
  sesion: Sesion | null;
  /** "YYYY-MM-DD" de hoy en Argentina; '' hasta que la página monta. */
  hoy: string;
  rows: CommercialRow[];
  imports: ImportSummary[];
  clientBase: ClientBaseRow[];
  objetivos: ObjetivosZona;
  precios: Map<string, number>;
  grupos: Map<string, string>;
  /** Aumento de cada lista de precios contra la anterior (Balance Comercial). */
  aumentos: Map<string, number>;
  inactivos: ClientInactivityRow[];
  alertas: Alerta[];
  zonasConDatos: string[];
  sincronizando: boolean;
  errorSincronizacion: string;
  ingresar: (email: string, password: string, recordar?: boolean) => Promise<void>;
  salir: () => Promise<void>;
  analizar: (tipo: TipoCarga, file: File, opciones?: OpcionesCarga) => Promise<Analisis>;
  confirmar: (analisis: Analisis) => Promise<string>;
  crearCliente: (borrador: BorradorCliente) => Promise<ClientBaseRow>;
  cambiarEstadoCliente: (id: string, estado: 'activo' | 'inactivo') => Promise<void>;
  guardarObjetivo: (zona: string, periodo: string, valor: number) => Promise<void>;
  borrarCarga: (item: ImportSummary) => Promise<string>;
  cargarDatosEjemplo: (alAvanzar?: (texto: string) => void) => Promise<string>;
};

const Contexto = createContext<Datos | null>(null);

export function useDatos(): Datos {
  const datos = useContext(Contexto);
  if (!datos) throw new Error('useDatos se usa dentro de <DatosComercialesProvider>.');
  return datos;
}

const sumarNeto = (rows: CommercialRow[]) => rows.reduce((acc, row) => acc + row.importeNetoSinIva, 0);
const zonasDe = (rows: CommercialRow[]) => Array.from(new Set(rows.map((r) => r.zona).filter(Boolean))).sort(ordenarZonas);
const unirFilas = (actuales: CommercialRow[], nuevas: CommercialRow[]) =>
  Array.from(new Map([...actuales, ...nuevas].map((row) => [row.importKey, row])).values());

export function DatosComercialesProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoSesion>('cargando');
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [hoy, setHoy] = useState('');
  const [rows, setRows] = useState<CommercialRow[]>([]);
  const [imports, setImports] = useState<ImportSummary[]>([]);
  const [clientBase, setClientBase] = useState<ClientBaseRow[]>([]);
  const [objetivos, setObjetivos] = useState<ObjetivosZona>({});
  const [precios, setPrecios] = useState<Map<string, number>>(new Map());
  const [grupos, setGrupos] = useState<Map<string, string>>(new Map());
  const [aumentos, setAumentos] = useState<Map<string, number>>(new Map());
  const [sincronizando, setSincronizando] = useState(false);
  const [errorSincronizacion, setErrorSincronizacion] = useState('');

  const demo = sesion?.demo ?? getSupabaseBrowserClient() === null;

  const refrescarPrecios = useCallback(() => {
    fetchPreciosVigentes().then(setPrecios).catch(() => {});
    fetchGruposTerapeuticos().then(setGrupos).catch(() => {});
    fetchHistorialListas()
      .then((listas) => setAumentos(aumentosDeLista(listas)))
      .catch(() => {});
  }, []);

  const traerDeSupabase = useCallback(
    (userId: string) => {
      setSincronizando(true);
      setErrorSincronizacion('');
      fetchAllFromSupabase(userId)
        .then((datos) => {
          setRows(datos.rows);
          setImports(datos.imports);
          setClientBase(datos.clientBase);
          setObjetivos(datos.objetivosZona);
          storeRows(datos.rows);
          storeImports(datos.imports);
          storeClientBase(datos.clientBase);
          storeObjetivos(datos.objetivosZona);
        })
        .catch((e) => setErrorSincronizacion(e instanceof Error ? e.message : 'No se pudieron traer los datos guardados en Supabase.'))
        .finally(() => setSincronizando(false));
      refrescarPrecios();
    },
    [refrescarPrecios],
  );

  useEffect(() => {
    setHoy(hoyAR());
    setRows(getStoredRows());
    setImports(getStoredImports());
    setClientBase(getStoredClientBase());
    setObjetivos(getStoredObjetivos());

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      // Modo demo: cualquier email entra, y la "sesión" dura lo que la pestaña.
      const email = window.sessionStorage.getItem(DEMO_SESION_KEY) ?? window.localStorage.getItem(DEMO_SESION_KEY);
      if (email) {
        setSesion({ email, demo: true });
        setEstado('con_sesion');
      } else {
        setEstado('sin_sesion');
      }
      refrescarPrecios();
      return;
    }

    // "Recordarme" apagado y pestaña nueva: la sesión guardada se corta antes
    // de mostrar o traer nada. Mientras tanto el listener no abre la sesión.
    let cortando = window.localStorage.getItem(NO_RECORDAR_KEY) === '1' && !window.sessionStorage.getItem(PESTANA_KEY);

    const { data: listener } = supabase.auth.onAuthStateChange((event, sessionData) => {
      if (cortando) return;
      if (sessionData?.user) {
        setSesion({ email: sessionData.user.email ?? '', demo: false });
        setEstado('con_sesion');
        if (event !== 'SIGNED_IN' && event !== 'INITIAL_SESSION') return;
        traerDeSupabase(sessionData.user.id);
      } else {
        setSesion(null);
        setEstado('sin_sesion');
      }
    });

    supabase.auth.getSession().then(async ({ data }) => {
      if (cortando) {
        if (data.session?.user) {
          // scope local: borra los tokens de este navegador aunque falle la red.
          const { error } = await supabase.auth.signOut({ scope: 'local' });
          if (!error) window.localStorage.removeItem(NO_RECORDAR_KEY);
        } else {
          window.localStorage.removeItem(NO_RECORDAR_KEY);
        }
        cortando = false;
        setSesion(null);
        setEstado('sin_sesion');
        return;
      }
      if (data.session?.user) {
        setSesion({ email: data.session.user.email ?? '', demo: false });
        setEstado('con_sesion');
      } else {
        setEstado('sin_sesion');
      }
    });

    return () => listener.subscription.unsubscribe();
  }, [refrescarPrecios, traerDeSupabase]);

  const inactivos = useMemo(() => buildInactiveClients(rows, clientBase), [rows, clientBase]);
  const alertas = useMemo(() => alertasPriorizadas(inactivos, caidasSemestrales(rows, inactivos)), [rows, inactivos]);
  const zonasConDatos = useMemo(() => zonasDe(rows), [rows]);

  const ingresar = useCallback(async (email: string, password: string, recordar = true) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      const nombre = email.trim() || 'demo@local';
      window.sessionStorage.setItem(DEMO_SESION_KEY, nombre);
      if (recordar) window.localStorage.setItem(DEMO_SESION_KEY, nombre);
      else window.localStorage.removeItem(DEMO_SESION_KEY);
      setSesion({ email: nombre, demo: true });
      setEstado('con_sesion');
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw new Error(error.message === 'Invalid login credentials' ? 'El email o la contraseña no coinciden.' : error.message);
    }
    window.sessionStorage.setItem(PESTANA_KEY, '1');
    if (recordar) window.localStorage.removeItem(NO_RECORDAR_KEY);
    else window.localStorage.setItem(NO_RECORDAR_KEY, '1');
  }, []);

  const salir = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase && !demo) await supabase.auth.signOut();
    window.sessionStorage.removeItem(DEMO_SESION_KEY);
    window.localStorage.removeItem(DEMO_SESION_KEY);
    window.sessionStorage.removeItem(PESTANA_KEY);
    setSesion(null);
    setEstado('sin_sesion');
  }, [demo]);

  const analizar = useCallback(
    async (tipo: TipoCarga, file: File, opciones: OpcionesCarga = {}): Promise<Analisis> => {
      const workbook = await readWorkbook(file);
      if (tipo === 'parte') {
        const { rows: parsed, summary } = parseCommercialWorkbook(file, workbook, {
          operationDate: opciones.fechaCarga,
          notes: opciones.notas || undefined,
          loadMode: 'daily',
        });
        if (!parsed.length) throw new Error('No encontré renglones en el archivo. Revisá que tenga hojas "PEDIDO 1", "PEDIDO 2"…');
        return {
          tipo,
          archivo: file.name,
          rows: parsed,
          summary,
          hojas: summary.sheetsProcessed,
          neto: sumarNeto(parsed),
          zonas: zonasDe(parsed),
          repetido: imports.some((item) => item.fileHash === summary.fileHash),
        };
      }
      if (tipo === 'historico') {
        const { rows: parsed, summary } = parseHistoricalConsumptionWorkbook(file, workbook, {
          zonaFallback: opciones.zona || guessZonaFromFileName(file.name),
          vendedorFallback: opciones.vendedor ?? '',
          ejercicioFiscal: opciones.ejercicio,
        });
        if (!parsed.length) {
          throw new Error(
            summary.sheetsSkipped.length
              ? `No se pudo importar ninguna fila. Hojas descartadas: ${summary.sheetsSkipped.join(', ')}. Verificá que el archivo tenga columnas de cliente, producto e importe.`
              : 'El archivo no tiene filas para importar.',
          );
        }
        return {
          tipo,
          archivo: file.name,
          rows: parsed,
          summary,
          neto: sumarNeto(parsed),
          zonas: zonasDe(parsed),
          repetido: imports.some((item) => item.fileName === file.name || item.fileHash === summary.fileHash),
        };
      }
      if (tipo === 'precios') {
        const categoria = opciones.categoria ?? 'estuchados';
        const lista = parseListaPrecios(workbook, categoria);
        if (!lista.length) {
          throw new Error(
            `No se encontraron precios en el archivo de ${categoria}. Revisá que sea el formato habitual (COD en col. B, DROG. S/IVA en col. ${categoria === 'estuchados' ? 'I' : 'G'}).`,
          );
        }
        return { tipo, archivo: file.name, precios: lista, categoria, periodo: opciones.periodo ?? hoyAR().slice(0, 7), conLinea: lista.filter((p) => p.grupoTerapeutico).length };
      }
      const filas = parseClientBaseWorkbook(file, workbook);
      if (!filas.length) throw new Error('No pude detectar clientes en la base. Revisá que exista una columna de cliente o razón social.');
      const existentes = new Set(clientBase.map(claveBase));
      const nuevos = filas.filter((f) => !existentes.has(claveBase(f))).length;
      return { tipo, archivo: file.name, filas, nuevos, actualizados: filas.length - nuevos };
    },
    [imports, clientBase],
  );

  const confirmar = useCallback(
    async (analisis: Analisis): Promise<string> => {
      if (analisis.tipo === 'parte') {
        if (imports.some((item) => item.fileHash === analisis.summary.fileHash)) throw new Error('Ese archivo ya fue cargado previamente (mismo contenido).');
        // Primero la base, después la pantalla (arreglo 8).
        if (!demo) await persistParteDiario(analisis.summary, analisis.rows);
        const nuevasFilas = unirFilas(rows, analisis.rows);
        const nuevasCargas = [analisis.summary, ...imports];
        setRows(nuevasFilas);
        setImports(nuevasCargas);
        storeRows(nuevasFilas);
        storeImports(nuevasCargas);
        return `Parte diario importado: ${analisis.summary.rowsImported} renglones.`;
      }
      if (analisis.tipo === 'historico') {
        if (imports.some((item) => item.fileName === analisis.archivo)) {
          throw new Error('Ya existe una importación con el mismo nombre de archivo. Si es intencional, renombralo antes de subirlo de nuevo.');
        }
        if (!demo) await persistHistoricalImport(analisis.summary, analisis.rows);
        const nuevasFilas = unirFilas(rows, analisis.rows);
        const nuevasCargas = [analisis.summary, ...imports];
        setRows(nuevasFilas);
        setImports(nuevasCargas);
        storeRows(nuevasFilas);
        storeImports(nuevasCargas);
        return `Consumo histórico importado: ${analisis.summary.rowsImported} filas.`;
      }
      if (analisis.tipo === 'precios') {
        await persistListaPrecios(analisis.periodo, analisis.precios);
        refrescarPrecios();
        return `Lista de ${analisis.categoria === 'estuchados' ? 'Estuchados' : 'Hospitalarios'} (${analisis.periodo}) cargada: ${analisis.precios.length} productos.`;
      }
      // Base de clientes: se conservan los cambios manuales de lo que ya estaba.
      const porClave = new Map(clientBase.map((row) => [claveBase(row), row]));
      analisis.filas.forEach((row) => {
        const existente = porClave.get(claveBase(row));
        porClave.set(
          claveBase(row),
          existente
            ? { ...row, id: existente.id, manualState: existente.manualState, manualReason: existente.manualReason, manualUpdatedAt: existente.manualUpdatedAt }
            : row,
        );
      });
      const unida = Array.from(porClave.values());
      if (!demo) await persistClientBase(unida);
      setClientBase(unida);
      storeClientBase(unida);
      return `Base de clientes actualizada: ${analisis.filas.length} clientes de este archivo, ${unida.length} en total.`;
    },
    [demo, imports, rows, clientBase, refrescarPrecios],
  );

  const crearCliente = useCallback(
    async (borrador: BorradorCliente): Promise<ClientBaseRow> => {
      const { errores } = validarNuevoCliente(borrador, clientBase);
      const primero = Object.values(errores)[0];
      if (primero) throw new Error(primero);
      const ahora = new Date().toISOString();
      const fila: ClientBaseRow = {
        ...borrador,
        id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `alta-${Date.now()}`,
        nroCliente: borrador.nroCliente.trim(),
        razonSocial: borrador.razonSocial.trim(),
        zona: borrador.zona.trim(),
        vendedor: borrador.vendedor?.trim() || undefined,
        importedAt: ahora,
        sourceFile: 'Alta manual',
        manualState: borrador.activo ? undefined : 'inactivo',
        manualReason: '',
        manualUpdatedAt: borrador.activo ? undefined : ahora,
      };
      const guardada = demo ? fila : await insertarCliente(fila);
      const nueva = [guardada, ...clientBase];
      setClientBase(nueva);
      storeClientBase(nueva);
      return guardada;
    },
    [clientBase, demo],
  );

  const cambiarEstadoCliente = useCallback(
    async (id: string, nuevoEstado: 'activo' | 'inactivo') => {
      const actual = clientBase.find((row) => row.id === id);
      if (!actual) throw new Error('No encontré ese cliente en la base.');
      const actualizado: ClientBaseRow = { ...actual, manualState: nuevoEstado, manualUpdatedAt: new Date().toISOString() };
      if (!demo) await persistClientBase([actualizado]);
      const nueva = clientBase.map((row) => (row.id === id ? actualizado : row));
      setClientBase(nueva);
      storeClientBase(nueva);
    },
    [clientBase, demo],
  );

  const guardarObjetivo = useCallback(
    async (zona: string, periodo: string, valor: number) => {
      const clave = `${zona}::${periodo}`;
      setObjetivos((prev) => {
        const nuevos = { ...prev, [clave]: valor };
        storeObjetivos(nuevos);
        return nuevos;
      });
      if (!demo) await persistObjetivoZona(zona, periodo, valor);
    },
    [demo],
  );

  const borrarCarga = useCallback(
    async (target: ImportSummary): Promise<string> => {
      // Se borra la tarjeta exacta: si quedaron copias del mismo archivo en el
      // historial, las ventas se tocan solo al borrar la última.
      const restantes = imports.filter((item) => item !== target);
      const eraUltimaCopia = !restantes.some((item) => item.fileHash === target.fileHash);
      if (!eraUltimaCopia) {
        setImports(restantes);
        storeImports(restantes);
        return 'Entrada duplicada del historial eliminada. Las ventas se mantienen, porque sigue habiendo otra copia registrada de este mismo archivo.';
      }
      // Primero la base (verificando que realmente borró), después la pantalla.
      if (!demo) await borrarImportacion(target.fileHash);
      const filasRestantes = rows.filter((row) => row.fileHash !== target.fileHash);
      setImports(restantes);
      storeImports(restantes);
      setRows(filasRestantes);
      storeRows(filasRestantes);
      return 'Archivo y sus ventas asociadas eliminados.';
    },
    [demo, imports, rows],
  );

  const cargarDatosEjemplo = useCallback(
    async (alAvanzar?: (texto: string) => void): Promise<string> => {
      if (!demo) throw new Error('Los datos de ejemplo solo existen en el modo demo.');
      type Manifiesto = {
        partesDiarios: { archivo: string; fechaCarga: string }[];
        historicos: { archivo: string; zona: string; ejercicio: string }[];
        base: string;
        precios: { archivo: string; categoria: 'estuchados' | 'hospitalarios'; periodo: string }[];
        objetivos: string;
        bajasManuales: { nroCliente: string; zona: string; motivo: string }[];
      };
      const traerJson = async <T,>(nombre: string): Promise<T> => (await fetch(`/datos-ejemplo/${nombre}`)).json();
      const traerArchivo = async (nombre: string) => {
        const blob = await (await fetch(`/datos-ejemplo/${nombre}`)).blob();
        return new File([blob], nombre);
      };
      const manifiesto = await traerJson<Manifiesto>('manifiesto.json');
      let filas: CommercialRow[] = [...rows];
      const cargas: ImportSummary[] = [...imports];
      const yaCargado = (hash: string, nombre: string) => cargas.some((c) => c.fileHash === hash || c.fileName === nombre);

      for (const [i, h] of manifiesto.historicos.entries()) {
        alAvanzar?.(`Consumo histórico ${i + 1} de ${manifiesto.historicos.length}`);
        const file = await traerArchivo(h.archivo);
        const { rows: parsed, summary } = parseHistoricalConsumptionWorkbook(file, await readWorkbook(file), { zonaFallback: h.zona, ejercicioFiscal: h.ejercicio });
        if (yaCargado(summary.fileHash, file.name)) continue;
        filas = unirFilas(filas, parsed);
        cargas.unshift(summary);
      }
      for (const [i, p] of manifiesto.partesDiarios.entries()) {
        alAvanzar?.(`Parte diario ${i + 1} de ${manifiesto.partesDiarios.length}`);
        const file = await traerArchivo(p.archivo);
        const { rows: parsed, summary } = parseCommercialWorkbook(file, await readWorkbook(file), { operationDate: p.fechaCarga, loadMode: 'daily' });
        if (yaCargado(summary.fileHash, file.name)) continue;
        filas = unirFilas(filas, parsed);
        cargas.unshift(summary);
      }
      alAvanzar?.('Base de clientes');
      const fileBase = await traerArchivo(manifiesto.base);
      const porClave = new Map(clientBase.map((row) => [claveBase(row), row]));
      parseClientBaseWorkbook(fileBase, await readWorkbook(fileBase)).forEach((row) => {
        if (!porClave.has(claveBase(row))) porClave.set(claveBase(row), row);
      });
      const ahora = new Date().toISOString();
      manifiesto.bajasManuales.forEach((b) => {
        const clave = claveBase(b);
        const fila = porClave.get(clave);
        if (fila) porClave.set(clave, { ...fila, manualState: 'inactivo', manualReason: b.motivo, manualUpdatedAt: ahora });
      });
      alAvanzar?.('Listas de precios');
      for (const lp of manifiesto.precios) {
        const file = await traerArchivo(lp.archivo);
        await persistListaPrecios(lp.periodo, parseListaPrecios(await readWorkbook(file), lp.categoria));
      }
      const objetivosEjemplo = await traerJson<ObjetivosZona>(manifiesto.objetivos);
      const base = Array.from(porClave.values());
      const nuevosObjetivos = { ...objetivosEjemplo, ...objetivos };

      setRows(filas);
      setImports(cargas);
      setClientBase(base);
      setObjetivos(nuevosObjetivos);
      storeRows(filas);
      storeImports(cargas);
      storeClientBase(base);
      storeObjetivos(nuevosObjetivos);
      refrescarPrecios();
      return `Datos de ejemplo cargados: ${filas.length} renglones, ${base.length} clientes y ${Object.keys(nuevosObjetivos).length} objetivos.`;
    },
    [demo, rows, imports, clientBase, objetivos, refrescarPrecios],
  );

  const valor: Datos = {
    estado,
    sesion,
    hoy,
    rows,
    imports,
    clientBase,
    objetivos,
    precios,
    grupos,
    aumentos,
    inactivos,
    alertas,
    zonasConDatos,
    sincronizando,
    errorSincronizacion,
    ingresar,
    salir,
    analizar,
    confirmar,
    crearCliente,
    cambiarEstadoCliente,
    guardarObjetivo,
    borrarCarga,
    cargarDatosEjemplo,
  };

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
