import type { ClientBaseRow, ClientInactivityRow, CommercialRow } from '@/lib/types';
import { claveCliente, esProspecto, normalizarZona } from '@/lib/clientes';
import { dayKey } from '@/lib/utils';
import type { Tono } from '@/lib/paleta';

export type Segmento = 'todos' | 'compra' | 'inactivos' | 'baja' | 'prospectos';
export type Mes = { periodo: string; compro: boolean | null };

export type FilaCliente = {
  base: ClientBaseRow;
  inactividad?: ClientInactivityRow;
  estado: { texto: string; tono: Tono };
  meses: Mes[];
  ultimaCompra: string | null;
  conCompraMes: boolean;
  inactivo2: boolean;
  baja: boolean;
  prospecto: boolean;
  busqueda: string;
};

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const normalizarTexto = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

/** "2026-12-03" → "3 dic." si es del año de hoy; si no, "jun. 2025". */
export function fechaCompra(dia: string, hoy: string): string {
  const [y, m, d] = dia.split('-').map(Number);
  return String(y) === hoy.slice(0, 4) ? `${d} ${MESES[m - 1]}.` : `${MESES[m - 1]}. ${y}`;
}

export function estadoDe(c: ClientBaseRow, r: ClientInactivityRow | undefined): { texto: string; tono: Tono } {
  if (c.manualState === 'inactivo') return { texto: 'Baja manual', tono: 'baja' };
  if (!c.activo) return { texto: 'Inactivo (base)', tono: 'baja' };
  const meses = r?.currentMonthInactive ? r.consecutiveInactiveMonths : 0;
  if (esProspecto(c.nroCliente) && !r?.lastActivePeriod) return { texto: 'Prospecto', tono: 'prospecto' };
  if (meses >= 6) return { texto: `Crítico · ${meses} meses`, tono: 'critico' };
  if (meses >= 3) return { texto: `${meses} meses sin compra`, tono: 'alto' };
  if (meses === 2) return { texto: '2 meses sin compra', tono: 'atencion' };
  return { texto: 'Activo', tono: 'exito' };
}

/** Vendedor más frecuente de la zona en la base (para proponer en el alta). */
export function vendedorSugerido(zona: string, base: ClientBaseRow[]): string {
  if (!zona) return '';
  const z = normalizarZona(zona);
  const cuenta = new Map<string, number>();
  base.forEach((c) => {
    if (c.vendedor && normalizarZona(c.zona) === z) cuenta.set(c.vendedor, (cuenta.get(c.vendedor) ?? 0) + 1);
  });
  return Array.from(cuenta).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

/** Une la base con la inactividad y las ventas para la tabla de Clientes. */
export function filasClientes(base: ClientBaseRow[], inactivos: ClientInactivityRow[], rows: CommercialRow[], hoy: string): FilaCliente[] {
  const porId = new Map(inactivos.map((r) => [r.id, r]));
  const periodoHoy = hoy.slice(0, 7);

  const todosLosMeses = new Set<string>();
  inactivos.forEach((r) => Object.keys(r.monthlyStatus).forEach((p) => todosLosMeses.add(p)));
  const ventana = Array.from(todosLosMeses).sort().slice(-12);
  while (ventana.length < 12) ventana.unshift('');

  const ultima = new Map<string, string>();
  const conCompra = new Set<string>();
  rows.forEach((row) => {
    const clave = claveCliente(row);
    const dia = dayKey(row.fecha) || dayKey(row.operationDate);
    if (dia && (ultima.get(clave) ?? '') < dia) ultima.set(clave, dia);
    if (dayKey(row.operationDate).slice(0, 7) === periodoHoy) conCompra.add(clave);
  });

  return base.map((c) => {
    const r = porId.get(c.id);
    const clave = claveCliente(c);
    const dia = ultima.get(clave);
    return {
      base: c,
      inactividad: r,
      estado: estadoDe(c, r),
      meses: ventana.map((periodo) => ({ periodo, compro: periodo && r ? r.monthlyStatus[periodo] === 'activo' : null })),
      ultimaCompra: dia ? fechaCompra(dia, hoy) : null,
      conCompraMes: conCompra.has(clave),
      inactivo2: !!r && r.currentMonthInactive && r.consecutiveInactiveMonths >= 2,
      baja: c.manualState === 'inactivo',
      prospecto: esProspecto(c.nroCliente),
      busqueda: normalizarTexto([c.nroCliente, c.razonSocial, c.cuit, c.localidad].join(' ')),
    };
  });
}

export function enSegmento(f: FilaCliente, s: Segmento): boolean {
  if (s === 'compra') return f.conCompraMes;
  if (s === 'inactivos') return f.inactivo2;
  if (s === 'baja') return f.baja;
  if (s === 'prospectos') return f.prospecto;
  return true;
}
