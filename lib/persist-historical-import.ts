import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { CommercialRow, HistoricalImportSummary } from '@/lib/types';

/**
 * Guarda una importación de consumo histórico en Supabase, siguiendo el
 * mismo patrón que persistImport() (Parte Diario) en DashboardClient:
 * primero registra la importación en `importaciones`, después hace
 * upsert de las filas en `registros_comerciales` usando hash_unico para
 * evitar duplicados si el mismo archivo se sube dos veces.
 *
 * Si no hay sesión de Supabase (modo demo), no hace nada — el llamador
 * ya debe haber guardado en localStorage vía storeRows().
 */
export async function persistHistoricalImport(summary: HistoricalImportSummary, rows: CommercialRow[]) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: existing } = await supabase
    .from('importaciones')
    .select('id, nombre_archivo')
    .eq('file_hash', summary.fileHash)
    .maybeSingle();
  if (existing?.id) {
    // Antes esto volvía en silencio y la app mostraba "Importación completa"
    // aunque no se hubiera guardado nada nuevo.
    throw new Error(
      `Este contenido ya está cargado en la base como "${existing.nombre_archivo}". Si querés recargarlo, eliminá primero esa importación con el botón Eliminar.`,
    );
  }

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
      estado: summary.sheetsSkipped.length ? 'ok_con_advertencias' : 'ok',
      cantidad_registros: summary.rowsImported,
      cantidad_errores: summary.rowsSkipped,
      detalle_error: summary.sheetsSkipped.length
        ? `Hojas descartadas (sin estructura reconocible): ${summary.sheetsSkipped.join(', ')}`
        : null,
    })
    .select('id')
    .single();

  if (importError || !importacion) throw importError ?? new Error('No se pudo guardar la importación histórica.');

  const payload = rows.map((row) => ({
    importacion_id: importacion.id,
    periodo: row.periodo,
    fecha: row.fecha,
    fecha_carga: row.operationDate,
    nro_cliente: row.nroCliente,
    razon_social: row.razonSocial,
    zona: row.zona || null,
    vendedor: row.vendedor || null,
    fac: row.fac,
    referencia: row.referencia,
    precio_total_renglon: row.precioTotalRenglon,
    nro_cta_drog: row.nroCtaDrog || null,
    descuento_drogueria_7: row.descuentoDrogueria7,
    importe_neto_sin_iva: row.importeNetoSinIva,
    codigo: row.codigo || null,
    origen: 'consumo_historico' as const,
    hash_unico: row.importKey,
  }));

  // Insertar en tandas de 500 filas: los archivos históricos pueden
  // traer miles de líneas y Supabase limita el tamaño de cada request.
  //
  // Se usa insert (no upsert): upsert exige permiso UPDATE sobre la tabla y,
  // ante un choque de hash_unico, fallaba con un error de seguridad
  // confuso. Con insert, un choque devuelve el error claro 23505 con la
  // clave repetida. Si algo falla a mitad de camino, se borra la
  // importación recién creada (las filas caen por ON DELETE CASCADE) para
  // no dejar un "fantasma" con 0 registros que después bloquee el reintento.
  // Chequeo previo: dos filas del MISMO archivo con la misma clave harían
  // fallar la inserción. Se avisa cuál es, antes de tocar la base.
  const vistas = new Set<string>();
  for (const item of payload) {
    if (vistas.has(item.hash_unico)) {
      await supabase.from('importaciones').delete().eq('id', importacion.id);
      throw new Error(`El archivo tiene dos filas con la misma clave interna: ${item.hash_unico}`);
    }
    vistas.add(item.hash_unico);
  }

  const BATCH_SIZE = 500;
  for (let i = 0; i < payload.length; i += BATCH_SIZE) {
    const batch = payload.slice(i, i + BATCH_SIZE);
    const { error: rowsError } = await supabase.from('registros_comerciales').insert(batch);
    if (rowsError) {
      await supabase.from('importaciones').delete().eq('id', importacion.id);
      const detalle = [rowsError.message, rowsError.details, rowsError.hint].filter(Boolean).join(' | ');
      if (rowsError.code === '23505') {
        // Buscar QUÉ filas ya existentes chocan, para mostrarlas.
        const choques: string[] = [];
        for (let j = 0; j < batch.length && choques.length < 5; j += 25) {
          const claves = batch.slice(j, j + 25).map((b) => b.hash_unico);
          const { data: existentes } = await supabase
            .from('registros_comerciales')
            .select('hash_unico, zona, razon_social, periodo, importe_neto_sin_iva')
            .in('hash_unico', claves);
          (existentes ?? []).forEach((e) =>
            choques.push(`[zona ${e.zona} | ${e.razon_social} | ${e.periodo} | $${e.importe_neto_sin_iva}] clave: ${e.hash_unico}`),
          );
        }
        throw new Error(
          choques.length
            ? `Estas filas ya existen en la base: ${choques.slice(0, 5).join(' ;; ')}. No se guardó nada.`
            : `Clave duplicada pero no se encontró contra qué (tanda ${i / BATCH_SIZE + 1}). Detalle: ${detalle}`,
        );
      }
      throw new Error(`No se pudieron guardar las filas (se deshizo la importación). Detalle: ${detalle}`);
    }
  }
}
