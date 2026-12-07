'use client';

import { CommercialRow, ImportSummary, ClientBaseRow } from '@/lib/types';

const ROWS_KEY = 'drogueria_rows';
const IMPORTS_KEY = 'drogueria_imports';
const CLIENTS_KEY = 'drogueria_client_base';
const OBJETIVOS_KEY = 'drogueria_objetivos_zona';

export type ObjetivosZona = Record<string, number>;

/**
 * Envoltorio para localStorage.setItem que NUNCA tira un error hacia
 * afuera. localStorage es solo una caché local para que la app cargue
 * rápido al abrir el navegador — Supabase es la fuente de verdad real.
 * Si la caché local se queda sin espacio (pasa con historiales grandes,
 * el límite típico es 5-10 MB), antes esto cortaba toda la función que
 * lo llamaba — incluyendo, en la carga de consumo histórico, el
 * guardado real en Supabase que venía DESPUÉS en el código. Ahora solo
 * se avisa por consola y se sigue.
 */
function safeSetItem(key: string, value: string) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch (e) {
    console.warn(
      `No se pudo guardar "${key}" en la caché local del navegador (probablemente se llenó el espacio disponible). ` +
      'Esto no afecta lo que ya está guardado en Supabase, pero esta sesión del navegador puede tardar más en cargar la próxima vez.',
      e,
    );
  }
}

export function getStoredObjetivos(): ObjetivosZona {
  if (typeof window === 'undefined') return {};
  const raw = window.localStorage.getItem(OBJETIVOS_KEY);
  return raw ? JSON.parse(raw) : {};
}

export function storeObjetivos(objetivos: ObjetivosZona) {
  safeSetItem(OBJETIVOS_KEY, JSON.stringify(objetivos));
}

export function getStoredRows(): CommercialRow[] {
  if (typeof window === 'undefined') return [];
  const raw = window.localStorage.getItem(ROWS_KEY);
  return raw ? JSON.parse(raw) : [];
}

export function getStoredImports(): ImportSummary[] {
  if (typeof window === 'undefined') return [];
  const raw = window.localStorage.getItem(IMPORTS_KEY);
  return raw ? JSON.parse(raw) : [];
}

export function getStoredClientBase(): ClientBaseRow[] {
  if (typeof window === 'undefined') return [];
  const raw = window.localStorage.getItem(CLIENTS_KEY);
  return raw ? JSON.parse(raw) : [];
}

export function storeRows(rows: CommercialRow[]) {
  safeSetItem(ROWS_KEY, JSON.stringify(rows));
}

export function storeImports(imports: ImportSummary[]) {
  safeSetItem(IMPORTS_KEY, JSON.stringify(imports));
}

export function storeClientBase(rows: ClientBaseRow[]) {
  safeSetItem(CLIENTS_KEY, JSON.stringify(rows));
}

// --- Listas de precios del modo demo ----------------------------------------
// Con Supabase las listas se guardan en lista_precios_productos. Sin
// credenciales (modo demo) se guardan acá, para que Líneas y los revaluados
// funcionen también en el entorno de desarrollo.
const LISTAS_PRECIOS_KEY = 'drogueria_listas_precios';

export type ListaPrecioLocal = { codigo: string; precioDrogSinIva: number; categoria: 'estuchados' | 'hospitalarios'; grupoTerapeutico?: string };
export type ListasPreciosLocales = Record<string, ListaPrecioLocal[]>;

export function getStoredListasPrecios(): ListasPreciosLocales {
  if (typeof window === 'undefined') return {};
  const raw = window.localStorage.getItem(LISTAS_PRECIOS_KEY);
  return raw ? JSON.parse(raw) : {};
}

export function storeListasPrecios(listas: ListasPreciosLocales) {
  safeSetItem(LISTAS_PRECIOS_KEY, JSON.stringify(listas));
}

/** Borra la caché local de datos (filas, cargas, base, objetivos y listas). */
export function clearStoredData() {
  if (typeof window === 'undefined') return;
  [ROWS_KEY, IMPORTS_KEY, CLIENTS_KEY, OBJETIVOS_KEY, LISTAS_PRECIOS_KEY].forEach((key) => window.localStorage.removeItem(key));
}
