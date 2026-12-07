'use client';

/**
 * Lectura y escritura en Supabase. Las consultas son las que hacía
 * DashboardClient (movidas sin cambios: mismas tablas, columnas, filtros por
 * user_id y claves de conflicto). Lo nuevo:
 * - persistParteDiario: si fallan los renglones, deshace la importación y lo
 *   verifica (arreglo 8 de la auditoría);
 * - insertarCliente: alta de un cliente (hallazgo 6).
 * Sin cliente de Supabase (modo demo) ninguna función toca nada.
 */
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import type { ClientBaseRow, CommercialRow, ImportSummary } from '@/lib/types';
import type { ObjetivosZona } from '@/lib/storage';

/**
 * Supabase devuelve como máximo 1000 filas por consulta. Esto pagina hasta
 * traer todo, para que bases grandes no se corten en 1000 sin avisar.
 */
async function fetchAllPages<T>(
  query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const PAGE_SIZE = 1000;
  let from = 0;
  let all: T[] = [];
  while (true) {
    const { data, error } = await query(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all = all.concat(data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return all;
}

export type DatosGuardados = {
  rows: CommercialRow[];
  imports: ImportSummary[];
  clientBase: ClientBaseRow[];
  objetivosZona: ObjetivosZona;
};

/** Trae base de clientes, importaciones, ventas y objetivos del usuario. */
export async function fetchAllFromSupabase(userId: string): Promise<DatosGuardados> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { rows: [], imports: [], clientBase: [], objetivosZona: {} };

  const baseData = await fetchAllPages<Record<string, any>>((from, to) =>
    supabase.from('base_clientes').select('*').eq('user_id', userId).range(from, to),
  );
  const clientBase: ClientBaseRow[] = baseData.map((row) => ({
    id: row.id,
    nroCliente: row.nro_cliente,
    razonSocial: row.razon_social,
    domicilio: row.domicilio ?? '',
    codigoPostal: row.codigo_postal ?? '',
    localidad: row.localidad ?? '',
    provincia: row.provincia ?? '',
    telefono: row.telefono ?? '',
    cuit: row.cuit ?? '',
    zona: row.zona ?? '',
    vendedor: row.vendedor ?? undefined,
    activo: row.activo,
    importedAt: row.updated_at ?? row.created_at,
    sourceFile: row.source_file ?? '',
    manualState: row.manual_estado ?? undefined,
    manualReason: row.motivo_inactividad ?? '',
    manualUpdatedAt: row.manual_estado ? row.updated_at : undefined,
  }));

  const importsData = await fetchAllPages<Record<string, any>>((from, to) =>
    supabase.from('importaciones').select('*').eq('user_id', userId).range(from, to),
  );
  const imports: ImportSummary[] = importsData.map((item) => ({
    fileName: item.nombre_archivo,
    fileHash: item.file_hash,
    periodLabel: item.periodo,
    importedAt: item.fecha_importacion,
    operationDate: item.fecha_operacion,
    loadMode: item.frecuencia_carga,
    sheetsProcessed: 0,
    rowsImported: item.cantidad_registros,
    rowsSkipped: item.cantidad_errores,
    duplicateRows: 0,
    notes: item.observaciones ?? undefined,
  }));
  const importsById = new Map(importsData.map((item) => [item.id, item]));

  const rowsData = await fetchAllPages<Record<string, any>>((from, to) =>
    supabase
      .from('registros_comerciales')
      .select('*, importaciones!inner(user_id, file_hash, nombre_archivo, fecha_importacion)')
      .eq('importaciones.user_id', userId)
      .range(from, to),
  );
  const rows: CommercialRow[] = rowsData.map((row) => {
    const parentImport = row.importaciones ?? importsById.get(row.importacion_id) ?? {};
    return {
      importKey: row.hash_unico,
      fileHash: parentImport.file_hash ?? '',
      sourceFile: parentImport.nombre_archivo ?? '',
      importedAt: parentImport.fecha_importacion ?? row.created_at,
      operationDate: row.fecha_carga,
      periodo: row.periodo,
      pedidoSheet: '',
      fecha: row.fecha,
      nroCliente: row.nro_cliente,
      razonSocial: row.razon_social,
      zona: row.zona ?? '',
      fac: Number(row.fac),
      referencia: row.referencia,
      precioUnitario: Number(row.fac) > 0 ? Number(row.precio_total_renglon) / Number(row.fac) : 0,
      precioTotalRenglon: Number(row.precio_total_renglon),
      nroCtaDrog: row.nro_cta_drog ?? '',
      descuentoDrogueria7: Number(row.descuento_drogueria_7),
      importeNetoSinIva: Number(row.importe_neto_sin_iva),
      codigo: row.codigo ?? undefined,
      vendedor: row.vendedor ?? undefined,
      origen: row.origen ?? 'parte_diario',
    };
  });

  const objetivosData = await fetchAllPages<Record<string, any>>((from, to) =>
    supabase.from('objetivos_zona').select('*').eq('user_id', userId).range(from, to),
  );
  const objetivosZona: ObjetivosZona = {};
  objetivosData.forEach((item) => {
    objetivosZona[`${item.zona}::${item.periodo}`] = Number(item.objetivo);
  });

  return { rows, imports, clientBase, objetivosZona };
}

async function usuarioActual() {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { supabase, user } : null;
}

const detalleDe = (error: { message?: string; details?: string; hint?: string }) =>
  [error.message, error.details, error.hint].filter(Boolean).join(' | ');

/**
 * Guarda un parte diario: primero la importación y después sus renglones.
 * Si los renglones fallan, borra la importación recién creada y verifica que
 * se haya borrado: Supabase no tira excepción cuando una política impide el
 * borrado, solo devuelve 0 filas.
 */
export async function persistParteDiario(summary: ImportSummary, rows: CommercialRow[]) {
  const sesion = await usuarioActual();
  if (!sesion) return;
  const { supabase, user } = sesion;

  const { data: existing } = await supabase.from('importaciones').select('id').eq('file_hash', summary.fileHash).maybeSingle();
  if (existing?.id) throw new Error('Ese archivo ya fue cargado previamente (mismo contenido).');

  const { data: importacion, error: importError } = await supabase
    .from('importaciones')
    .insert({
      user_id: user.id,
      nombre_archivo: summary.fileName,
      file_hash: summary.fileHash,
      periodo: summary.periodLabel,
      fecha_importacion: summary.importedAt,
      fecha_operacion: summary.operationDate,
      frecuencia_carga: summary.loadMode,
      observaciones: summary.notes ?? null,
      estado: 'ok',
      cantidad_registros: summary.rowsImported,
      cantidad_errores: summary.rowsSkipped,
    })
    .select('id')
    .single();
  if (importError || !importacion) throw importError ?? new Error('No se pudo guardar la importación.');

  const payload = rows.map((row) => ({
    importacion_id: importacion.id,
    periodo: row.periodo,
    fecha: row.fecha,
    fecha_carga: row.operationDate,
    nro_cliente: row.nroCliente,
    razon_social: row.razonSocial,
    zona: row.zona,
    fac: row.fac,
    referencia: row.referencia,
    precio_total_renglon: row.precioTotalRenglon,
    nro_cta_drog: row.nroCtaDrog || null,
    descuento_drogueria_7: row.descuentoDrogueria7,
    importe_neto_sin_iva: row.importeNetoSinIva,
    codigo: row.codigo || null,
    hash_unico: row.importKey,
  }));

  const { error: rowsError } = await supabase.from('registros_comerciales').upsert(payload, { onConflict: 'hash_unico' });
  if (!rowsError) return;

  const detalle = detalleDe(rowsError);
  const { data: borradas, error: deleteError } = await supabase.from('importaciones').delete().eq('id', importacion.id).select('id');
  if (deleteError || !borradas || borradas.length === 0) {
    throw new Error(
      `No se pudieron guardar los renglones de "${summary.fileName}" y la base no dejó deshacer la carga: quedó una carga incompleta, sin renglones, que hay que borrar desde Cargas. ` +
        (deleteError ? `Detalle del borrado: ${detalleDe(deleteError)}. ` : 'Falta la política DELETE sobre la tabla "importaciones". ') +
        `Detalle del error: ${detalle}`,
    );
  }
  throw new Error(`No se pudieron guardar los renglones de "${summary.fileName}". No se guardó nada. Detalle: ${detalle}`);
}

/** Guarda (o actualiza) el objetivo mensual de una zona. */
export async function persistObjetivoZona(zona: string, periodo: string, objetivo: number) {
  const sesion = await usuarioActual();
  if (!sesion) return;
  const { supabase, user } = sesion;
  const { error } = await supabase
    .from('objetivos_zona')
    .upsert({ user_id: user.id, zona, periodo, objetivo, updated_at: new Date().toISOString() }, { onConflict: 'user_id,zona,periodo' });
  if (error) throw error;
}

function filaBase(userId: string, row: ClientBaseRow) {
  return {
    user_id: userId,
    nro_cliente: row.nroCliente,
    razon_social: row.razonSocial,
    zona: row.zona || null,
    vendedor: row.vendedor || null,
    domicilio: row.domicilio || null,
    codigo_postal: row.codigoPostal || null,
    localidad: row.localidad || null,
    provincia: row.provincia || null,
    telefono: row.telefono || null,
    cuit: row.cuit || null,
    activo: row.activo,
    manual_estado: row.manualState ?? null,
    source_file: row.sourceFile,
    updated_at: new Date().toISOString(),
  };
}

/** Guarda (upsert por user_id, zona, nro_cliente) filas de la base de clientes. */
export async function persistClientBase(baseRows: ClientBaseRow[]) {
  if (!baseRows.length) return;
  const sesion = await usuarioActual();
  if (!sesion) return;
  const { supabase, user } = sesion;
  const { error } = await supabase.from('base_clientes').upsert(baseRows.map((row) => filaBase(user.id, row)), { onConflict: 'user_id,zona,nro_cliente' });
  if (error) throw error;
}

/** Alta de un cliente. Devuelve la fila con el id que le dio la base. */
export async function insertarCliente(row: ClientBaseRow): Promise<ClientBaseRow> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return row;
  const sesion = await usuarioActual();
  if (!sesion) throw new Error('La sesión venció. Volvé a ingresar para guardar el cliente.');
  const { data, error } = await sesion.supabase.from('base_clientes').insert(filaBase(sesion.user.id, row)).select('id').single();
  if (error) {
    if ((error as { code?: string }).code === '23505') throw new Error(`Ya existe el cliente ${row.nroCliente} en la zona ${row.zona}.`);
    throw new Error(`No se pudo guardar el cliente. Detalle: ${detalleDe(error)}`);
  }
  return { ...row, id: data?.id ?? row.id };
}

/**
 * Borra una importación (y sus ventas, por ON DELETE CASCADE). Verifica que
 * de verdad se haya borrado: con una política RLS faltante Supabase devuelve
 * 0 filas sin error.
 */
export async function borrarImportacion(fileHash: string) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  const { data: existingImport, error: findError } = await supabase.from('importaciones').select('id').eq('file_hash', fileHash).maybeSingle();
  if (findError) throw findError;
  if (!existingImport?.id) return;
  const { data: deleted, error: deleteError } = await supabase.from('importaciones').delete().eq('id', existingImport.id).select('id');
  if (deleteError) throw deleteError;
  if (!deleted || deleted.length === 0) {
    throw new Error(
      'Supabase no permitió borrar este archivo (0 filas afectadas). Falta la política DELETE sobre la tabla "importaciones". No se eliminó nada.',
    );
  }
}
