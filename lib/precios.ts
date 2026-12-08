import * as XLSX from 'xlsx';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { safeNumber } from '@/lib/utils';
import { getStoredListasPrecios, storeListasPrecios } from '@/lib/storage';

export type PrecioProducto = {
  codigo: string;
  precioDrogSinIva: number;
  categoria: 'estuchados' | 'hospitalarios';
  /** Línea terapéutica (ej. "HIPOLIPEMIANTES"), tomada de los encabezados de sección dentro del Excel de Estuchados. Solo aplica a esa lista. */
  grupoTerapeutico?: string;
};

// Mismas columnas que usamos al armar Z15/Z16 a mano: COD en la
// columna 1 (0-indexada) en ambas listas, y DROG. S/IVA en la columna 8
// para Estuchados o en la columna 6 para Hospitalarios.
const COLUMNAS: Record<'estuchados' | 'hospitalarios', { codigo: number; precio: number }> = {
  estuchados: { codigo: 1, precio: 8 },
  hospitalarios: { codigo: 1, precio: 6 },
};

// Filas que técnicamente parecen "encabezado de línea terapéutica"
// (texto en la primera columna, sin código de producto) pero en
// realidad son ruido del formato del Excel: el título de la planilla,
// el pie de página, o el encabezado de tabla que se repite en medio
// del archivo por un salto de página del PDF/Excel original.
const ENCABEZADOS_A_IGNORAR = new Set(['EAN', 'WWW.FECOFAR.COM.AR', '']);

/** Parsea una lista de precios (Estuchados u Hospitalarios) tal como vienen del sistema FECOFAR. */
export function parseListaPrecios(workbook: XLSX.WorkBook, categoria: 'estuchados' | 'hospitalarios'): PrecioProducto[] {
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Array<unknown>>(sheet, { header: 1, raw: true, defval: '' });
  const { codigo: codigoCol, precio: precioCol } = COLUMNAS[categoria];

  const precios: PrecioProducto[] = [];
  let grupoActual: string | undefined;

  rows.forEach((row) => {
    const primeraCelda = row[0];
    const codigoRaw = row[codigoCol];

    // Fila de encabezado de línea terapéutica: solo tiene texto en la
    // primera columna, sin código de producto — marca el inicio de un
    // grupo (ej. "HIPOLIPEMIANTES") que aplica a los productos
    // siguientes hasta el próximo encabezado.
    if (typeof primeraCelda === 'string') {
      const texto = primeraCelda.trim();
      if (texto && !ENCABEZADOS_A_IGNORAR.has(texto.toUpperCase()) && (codigoRaw === '' || codigoRaw === null || codigoRaw === undefined)) {
        grupoActual = texto;
        return;
      }
    }

    const precio = safeNumber(row[precioCol]);
    if (typeof codigoRaw === 'number' && precio > 0) {
      precios.push({
        codigo: String(codigoRaw),
        precioDrogSinIva: precio,
        categoria,
        grupoTerapeutico: categoria === 'estuchados' ? grupoActual : undefined,
      });
    }
  });
  return precios;
}

/** Guarda (o actualiza) la lista de precios de un mes en Supabase. */
export async function persistListaPrecios(periodo: string, precios: PrecioProducto[]) {
  const supabase = getSupabaseBrowserClient();
  if (!precios.length) return;
  if (!supabase) {
    guardarListaLocal(periodo, precios);
    return;
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const payload = precios.map((p) => ({
    user_id: user.id,
    periodo,
    codigo: p.codigo,
    categoria: p.categoria,
    precio_drog_sin_iva: p.precioDrogSinIva,
    grupo_terapeutico: p.grupoTerapeutico ?? null,
    updated_at: new Date().toISOString(),
  }));

  // Igual que con las ventas: se sube en tandas de 500 para no chocar
  // con límites de tamaño de request en listas grandes.
  const BATCH_SIZE = 500;
  for (let i = 0; i < payload.length; i += BATCH_SIZE) {
    const batch = payload.slice(i, i + BATCH_SIZE);
    const { error } = await supabase
      .from('lista_precios_productos')
      .upsert(batch, { onConflict: 'user_id,periodo,codigo' });
    if (error) throw error;
  }
}

/**
 * Trae, para cada código de producto, el precio de la lista MÁS
 * RECIENTE que se haya subido — sin importar de qué mes sea cada venta
 * que se esté mirando. Esto es lo que permite revaluar el acumulado de
 * ventas siempre a precios actuales, en vez de mezclar precios de
 * distintos momentos.
 */
export async function fetchPreciosVigentes(): Promise<Map<string, number>> {
  const supabase = getSupabaseBrowserClient();
  const mapa = new Map<string, number>();
  if (!supabase) {
    const ultima = ultimaListaLocal();
    ultima.forEach((p) => mapa.set(p.codigo, p.precioDrogSinIva));
    return mapa;
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return mapa;

  const { data: ultimo } = await supabase
    .from('lista_precios_productos')
    .select('periodo')
    .eq('user_id', user.id)
    .order('periodo', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!ultimo) return mapa;

  const { data, error } = await supabase
    .from('lista_precios_productos')
    .select('codigo, precio_drog_sin_iva')
    .eq('user_id', user.id)
    .eq('periodo', ultimo.periodo);

  if (error || !data) return mapa;

  data.forEach((row: { codigo: string; precio_drog_sin_iva: number }) => {
    mapa.set(row.codigo, Number(row.precio_drog_sin_iva));
  });

  return mapa;
}

/**
 * Trae, para cada código de producto de la lista de Estuchados más
 * reciente, a qué línea terapéutica pertenece (ej. "HIPOLIPEMIANTES").
 * Se usa para armar el seguimiento de venta por línea de producto.
 */
export async function fetchGruposTerapeuticos(): Promise<Map<string, string>> {
  const supabase = getSupabaseBrowserClient();
  const mapa = new Map<string, string>();
  if (!supabase) {
    ultimaListaLocal('estuchados').forEach((p) => {
      if (p.grupoTerapeutico) mapa.set(p.codigo, p.grupoTerapeutico);
    });
    return mapa;
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return mapa;

  const { data: ultimo } = await supabase
    .from('lista_precios_productos')
    .select('periodo')
    .eq('user_id', user.id)
    .eq('categoria', 'estuchados')
    .order('periodo', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!ultimo) return mapa;

  const { data, error } = await supabase
    .from('lista_precios_productos')
    .select('codigo, grupo_terapeutico')
    .eq('user_id', user.id)
    .eq('periodo', ultimo.periodo)
    .eq('categoria', 'estuchados')
    .not('grupo_terapeutico', 'is', null);

  if (error || !data) return mapa;

  data.forEach((row: { codigo: string; grupo_terapeutico: string | null }) => {
    if (row.grupo_terapeutico) mapa.set(row.codigo, row.grupo_terapeutico);
  });

  return mapa;
}
export type ListasPorPeriodo = Record<string, { codigo: string; precioDrogSinIva: number }[]>;

/**
 * Todas las listas subidas, por período (las dos categorías juntas). Se usa
 * para saber cuánto subió cada lista contra la anterior (Balance Comercial).
 */
export async function fetchHistorialListas(): Promise<ListasPorPeriodo> {
  const supabase = getSupabaseBrowserClient();
  const listas: ListasPorPeriodo = {};
  if (!supabase) {
    Object.entries(getStoredListasPrecios()).forEach(([periodo, lista]) => {
      listas[periodo] = lista.map(({ codigo, precioDrogSinIva }) => ({ codigo, precioDrogSinIva }));
    });
    return listas;
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return listas;

  // Igual que las ventas: Supabase devuelve de a 1000 filas como máximo.
  const PAGINA = 1000;
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await supabase
      .from('lista_precios_productos')
      .select('periodo, codigo, precio_drog_sin_iva')
      .eq('user_id', user.id)
      .order('periodo')
      .order('codigo')
      .range(desde, desde + PAGINA - 1);
    if (error || !data) break;
    data.forEach((row: { periodo: string; codigo: string; precio_drog_sin_iva: number }) => {
      (listas[row.periodo] ??= []).push({ codigo: row.codigo, precioDrogSinIva: Number(row.precio_drog_sin_iva) });
    });
    if (data.length < PAGINA) break;
  }
  return listas;
}

// --- Modo demo: listas en localStorage ----------------------------------------

/** Igual que el upsert por (user_id, periodo, codigo): un código repetido pisa al anterior del mismo mes. */
function guardarListaLocal(periodo: string, precios: PrecioProducto[]) {
  const listas = getStoredListasPrecios();
  const porCodigo = new Map((listas[periodo] ?? []).map((p) => [p.codigo, p]));
  precios.forEach((p) => porCodigo.set(p.codigo, p));
  listas[periodo] = Array.from(porCodigo.values());
  storeListasPrecios(listas);
}

/** Lista del mes más reciente subido (opcionalmente, solo de una categoría), como hacen las consultas a Supabase. */
function ultimaListaLocal(categoria?: 'estuchados' | 'hospitalarios'): PrecioProducto[] {
  const listas = getStoredListasPrecios();
  const periodos = Object.keys(listas)
    .filter((periodo) => !categoria || listas[periodo].some((p) => p.categoria === categoria))
    .sort();
  const ultimo = periodos[periodos.length - 1];
  if (!ultimo) return [];
  return listas[ultimo].filter((p) => !categoria || p.categoria === categoria);
}
