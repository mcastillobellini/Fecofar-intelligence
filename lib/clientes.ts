import type { ClientBaseRow } from '@/lib/types';

/**
 * Cómo se reconoce a un cliente (hallazgo 7 de la auditoría).
 *
 * La zona llega escrita distinto según la fuente: el parte diario la lee de
 * la celda O7, la base de una columna o del nombre del archivo, y el
 * histórico del nombre del archivo ("05") o de lo que tipea el usuario. Por
 * eso los números de cliente reales se cruzan solo por número (como ya hace
 * el parser del histórico), y solo los prospectos "ALTA n" — que repiten el
 * mismo "número" en cada zona — llevan la zona, normalizada, en la clave.
 *
 * La normalización vive solo en estas claves de cruce: nunca se reescribe la
 * zona guardada de un cliente o de una venta.
 */

/** "05", "5", "Z5", "zona 5" → "5". Una zona no numérica queda en mayúsculas y sin espacios de más. */
export function normalizarZona(zona: string): string {
  const limpia = String(zona ?? '')
    .trim()
    .toUpperCase()
    .replace(/^ZONA\s*/, '')
    .replace(/^Z\s*/, '')
    .trim();
  if (/^\d+$/.test(limpia)) return String(Number(limpia));
  return limpia;
}

/** Prospecto todavía sin número: "ALTA 1", "alta 12"… */
export function esProspecto(nroCliente: string): boolean {
  return /^ALTA\b/i.test(String(nroCliente ?? '').trim());
}

function nroNormalizado(nroCliente: string): string {
  return String(nroCliente ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
}

/** Clave para cruzar ventas con la base: número solo, o zona + número para los prospectos. */
export function claveCliente(cliente: { nroCliente: string; zona: string }): string {
  if (esProspecto(cliente.nroCliente)) return `${normalizarZona(cliente.zona)}::${nroNormalizado(cliente.nroCliente)}`;
  return String(cliente.nroCliente ?? '').trim();
}

/** Clave de una fila de la base (zona + número), igual a la restricción única de base_clientes. */
export function claveBase(cliente: { nroCliente: string; zona: string }): string {
  return `${normalizarZona(cliente.zona)}::${nroNormalizado(cliente.nroCliente)}`;
}

export type BorradorCliente = Omit<ClientBaseRow, 'id' | 'importedAt' | 'sourceFile' | 'manualUpdatedAt' | 'manualState' | 'manualReason'>;

export type ValidacionCliente = {
  errores: Partial<Record<'nroCliente' | 'zona' | 'razonSocial', string>>;
  aviso: string | null;
};

/** Validación previa del alta de clientes (la base además tiene unique (user_id, zona, nro_cliente)). */
export function validarNuevoCliente(borrador: BorradorCliente, base: ClientBaseRow[]): ValidacionCliente {
  const errores: ValidacionCliente['errores'] = {};
  const nro = borrador.nroCliente.trim();
  const zona = borrador.zona.trim();
  if (!nro) errores.nroCliente = 'Ingresá el número de cliente.';
  if (!zona) errores.zona = 'Elegí la zona.';
  if (!borrador.razonSocial.trim()) errores.razonSocial = 'Ingresá la razón social.';

  let aviso: string | null = null;
  if (nro && zona) {
    const clave = claveBase({ nroCliente: nro, zona });
    const repetido = base.find((c) => claveBase(c) === clave);
    if (repetido) {
      errores.nroCliente = `Ya existe el cliente ${nro} en la zona ${normalizarZona(zona)}.`;
    } else if (!esProspecto(nro)) {
      const otraZona = base.find((c) => nroNormalizado(c.nroCliente) === nroNormalizado(nro));
      if (otraZona) aviso = `Ese número ya existe en la zona ${otraZona.zona}.`;
    }
  }
  return { errores, aviso };
}
