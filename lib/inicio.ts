import type { AlertRow, ClientBaseRow, ClientInactivityRow, CommercialRow } from '@/lib/types';
import { dayKey } from '@/lib/utils';
import { diasHabiles, diasHabilesTranscurridos } from '@/lib/fechas';
import { claveCliente } from '@/lib/clientes';
import { buildSemesterAlerts } from '@/lib/analytics';
import { MES_CORTO, ZONAS, ordenarZonas, periodoAnioAnterior, periodosEjercicio } from '@/lib/ejercicio';

/**
 * Cálculos del Inicio. Reglas (spec 5.8):
 * - cumplimiento, tarjeta principal, venta del mes y clientes con compra: el
 *   mes lo decide la fecha de carga (`operationDate`), como el cumplimiento
 *   de la app anterior;
 * - la línea del ejercicio y el acumulado: `periodo` (fecha del pedido),
 *   como los comparativos.
 */

export type EstadoZona = 'adelantada' | 'en_ritmo' | 'atrasada' | 'sin_objetivo';

export type CumplimientoZona = {
  zona: string;
  vendido: number;
  objetivo: number | null;
  /** % del objetivo vendido; null sin objetivo. */
  porcentaje: number | null;
  /** % del mes hábil transcurrido (0–100). */
  ritmo: number;
  /** % del objetivo que se alcanzaría al cierre a este ritmo; null sin objetivo o sin días hábiles transcurridos. */
  proyeccion: number | null;
  estado: EstadoZona;
};

const mesDeCarga = (row: CommercialRow) => dayKey(row.operationDate).slice(0, 7);

/** Venta neta por zona en un mes, por fecha de carga (zona vacía → "Sin zona"). */
export function ventaPorZonaEnMes(rows: CommercialRow[], periodo: string): Map<string, number> {
  const totales = new Map<string, number>();
  rows.forEach((row) => {
    if (mesDeCarga(row) !== periodo) return;
    const zona = row.zona || 'Sin zona';
    totales.set(zona, (totales.get(zona) ?? 0) + row.importeNetoSinIva);
  });
  return totales;
}

/** % del mes hábil transcurrido al día `hoy`. */
export function ritmoEsperado(periodo: string, hoy: string): number {
  const total = diasHabiles(periodo);
  return total > 0 ? (diasHabilesTranscurridos(periodo, hoy) / total) * 100 : 0;
}

/** Adelantada con proyección ≥ 105 %, en ritmo entre 95 y 105 %, atrasada por debajo. */
export function estadoPorProyeccion(proyeccion: number): Exclude<EstadoZona, 'sin_objetivo'> {
  if (proyeccion >= 105) return 'adelantada';
  if (proyeccion >= 95) return 'en_ritmo';
  return 'atrasada';
}

export function cumplimientoZona(
  ventas: Map<string, number>,
  objetivos: Record<string, number>,
  zona: string,
  periodo: string,
  hoy: string,
): CumplimientoZona {
  const vendido = ventas.get(zona) ?? 0;
  const cargado = objetivos[`${zona}::${periodo}`];
  const objetivo = cargado && cargado > 0 ? cargado : null;
  const ritmo = ritmoEsperado(periodo, hoy);
  const porcentaje = objetivo ? (vendido / objetivo) * 100 : null;
  const proyeccion = porcentaje !== null && ritmo > 0 ? (porcentaje / ritmo) * 100 : null;
  const estado: EstadoZona = objetivo === null ? 'sin_objetivo' : proyeccion === null ? 'en_ritmo' : estadoPorProyeccion(proyeccion);
  return { zona, vendido, objetivo, porcentaje, ritmo, proyeccion, estado };
}

/** Zonas que se muestran: las 6 de siempre más cualquier otra con objetivo cargado en el ejercicio. */
export function zonasVisibles(objetivos: Record<string, number>, hoy: string): string[] {
  const periodos = new Set(periodosEjercicio(hoy));
  const zonas = new Set(ZONAS);
  Object.keys(objetivos).forEach((clave) => {
    const [zona, periodo] = clave.split('::');
    if (zona && periodos.has(periodo) && objetivos[clave] > 0) zonas.add(zona);
  });
  return Array.from(zonas).sort(ordenarZonas);
}

export type ResumenInicio = {
  periodo: string;
  cumplimiento: CumplimientoZona[];
  /** Suma de lo vendido en las zonas con objetivo y de sus objetivos. */
  totalVendido: number;
  totalObjetivo: number;
  porcentajeTotal: number | null;
  ritmo: number;
  /** Venta neta del mes en todas las zonas (fecha de carga). */
  ventaMes: number;
  /** Mismo mes del ejercicio anterior, prorrateado por días hábiles transcurridos; null sin datos. */
  ventaMesAnteriorProrrateada: number | null;
  clientesConCompra: number;
  baseActiva: number;
  inactivos2: number;
  criticos: number;
  acumuladoEjercicio: number;
  acumuladoAnterior: number;
  /** Meses cerrados del ejercicio (antes del actual) contra los mismos del anterior, para comparar parejo. */
  mesesCerrados: string[];
  acumuladoCerrado: number;
  acumuladoCerradoAnterior: number;
};

export function resumenInicio(
  rows: CommercialRow[],
  clientBase: ClientBaseRow[],
  inactivos: ClientInactivityRow[],
  objetivos: Record<string, number>,
  hoy: string,
): ResumenInicio {
  const periodo = hoy.slice(0, 7);
  const ventas = ventaPorZonaEnMes(rows, periodo);
  const cumplimiento = zonasVisibles(objetivos, hoy).map((zona) => cumplimientoZona(ventas, objetivos, zona, periodo, hoy));
  const conObjetivo = cumplimiento.filter((z) => z.objetivo !== null);
  const totalVendido = conObjetivo.reduce((acc, z) => acc + z.vendido, 0);
  const totalObjetivo = conObjetivo.reduce((acc, z) => acc + (z.objetivo ?? 0), 0);

  const filasMes = rows.filter((row) => mesDeCarga(row) === periodo);
  const ventaMes = filasMes.reduce((acc, row) => acc + row.importeNetoSinIva, 0);
  const periodoAnterior = periodoAnioAnterior(periodo);
  const ventaMesAnterior = rows.filter((row) => mesDeCarga(row) === periodoAnterior).reduce((acc, row) => acc + row.importeNetoSinIva, 0);
  const proporcion = diasHabiles(periodo) > 0 ? diasHabilesTranscurridos(periodo, hoy) / diasHabiles(periodo) : 0;

  const periodos = periodosEjercicio(hoy);
  const transcurridos = new Set(periodos.filter((p) => p <= periodo));
  const anteriores = new Set(Array.from(transcurridos).map(periodoAnioAnterior));
  const cerrados = periodos.filter((p) => p < periodo);
  const cerradosSet = new Set(cerrados);
  const cerradosAnteriores = new Set(cerrados.map(periodoAnioAnterior));

  const enControl = inactivos.filter((r) => r.currentMonthInactive);
  return {
    periodo,
    cumplimiento,
    totalVendido,
    totalObjetivo,
    porcentajeTotal: totalObjetivo > 0 ? (totalVendido / totalObjetivo) * 100 : null,
    ritmo: ritmoEsperado(periodo, hoy),
    ventaMes,
    ventaMesAnteriorProrrateada: ventaMesAnterior > 0 ? ventaMesAnterior * proporcion : null,
    clientesConCompra: new Set(filasMes.map(claveCliente)).size,
    baseActiva: clientBase.filter((c) => c.activo && c.manualState !== 'inactivo').length,
    inactivos2: enControl.filter((r) => r.consecutiveInactiveMonths >= 2).length,
    criticos: enControl.filter((r) => r.consecutiveInactiveMonths >= 6).length,
    acumuladoEjercicio: rows.filter((row) => transcurridos.has(row.periodo)).reduce((acc, row) => acc + row.importeNetoSinIva, 0),
    acumuladoAnterior: rows.filter((row) => anteriores.has(row.periodo)).reduce((acc, row) => acc + row.importeNetoSinIva, 0),
    mesesCerrados: cerrados,
    acumuladoCerrado: rows.filter((row) => cerradosSet.has(row.periodo)).reduce((acc, row) => acc + row.importeNetoSinIva, 0),
    acumuladoCerradoAnterior: rows.filter((row) => cerradosAnteriores.has(row.periodo)).reduce((acc, row) => acc + row.importeNetoSinIva, 0),
  };
}

export type PuntoEjercicio = { mes: string; periodo: string; actual: number | null; anterior: number; proyeccion: number | null };

/** Línea mensual julio–junio por `periodo`, con la proyección del mes en curso por días hábiles. */
export function serieEjercicio(rows: CommercialRow[], hoy: string): PuntoEjercicio[] {
  const periodoHoy = hoy.slice(0, 7);
  const porPeriodo = new Map<string, number>();
  rows.forEach((row) => porPeriodo.set(row.periodo, (porPeriodo.get(row.periodo) ?? 0) + row.importeNetoSinIva));
  const proporcion = diasHabiles(periodoHoy) > 0 ? diasHabilesTranscurridos(periodoHoy, hoy) / diasHabiles(periodoHoy) : 0;
  return periodosEjercicio(hoy).map((periodo, idx) => {
    const actual = periodo <= periodoHoy ? porPeriodo.get(periodo) ?? 0 : null;
    const proyeccion = periodo === periodoHoy && actual !== null && proporcion > 0 ? actual / proporcion : null;
    return { mes: MES_CORTO[idx], periodo, actual, anterior: porPeriodo.get(periodoAnioAnterior(periodo)) ?? 0, proyeccion };
  });
}

export type NivelAlerta = 'critico' | 'caida' | 'alto' | 'atencion';

export type Alerta = {
  id: string;
  nivel: NivelAlerta;
  titulo: string;
  detalle: string;
  zona?: string;
  /** id del cliente de la base, si la alerta es de un cliente. */
  clienteId?: string;
};

/**
 * Caídas semestrales por cliente (≥ 30 %), sin las bajas manuales ni los
 * inactivos de la base, que no generan alertas.
 */
export function caidasSemestrales(rows: CommercialRow[], inactivos: ClientInactivityRow[]): AlertRow[] {
  const excluidos = new Set(inactivos.filter((r) => r.exclusion !== null).map(claveCliente));
  const filas = excluidos.size ? rows.filter((row) => !excluidos.has(claveCliente(row))) : rows;
  return buildSemesterAlerts(filas, 'cliente').filter((a) => a.alert);
}

const pluralMeses = (n: number) => `${n} ${n === 1 ? 'mes' : 'meses'} sin compra`;
const porcentaje = (v: number) => `${Math.abs(v).toLocaleString('es-AR', { maximumFractionDigits: 0 })} %`;

/** Alertas en orden de prioridad: críticos (6+ meses), caídas semestrales, altos (3–5) y atención (2). */
export function alertasPriorizadas(inactivos: ClientInactivityRow[], caidas: AlertRow[]): Alerta[] {
  const deInactividad = (nivel: NivelAlerta, statusLevel: ClientInactivityRow['statusLevel']) =>
    inactivos
      .filter((r) => r.currentMonthInactive && r.statusLevel === statusLevel)
      .map((r): Alerta => ({
        id: `${nivel}-${r.id}`,
        nivel,
        titulo: r.razonSocial || r.nroCliente,
        // Sin ninguna compra registrada (p. ej. un prospecto) no se inventan "N meses sin compra".
        detalle: r.lastActivePeriod
          ? `${pluralMeses(r.consecutiveInactiveMonths)} · zona ${r.zona || '—'} · última compra ${r.lastActivePeriod}`
          : `Sin compras registradas · zona ${r.zona || '—'}`,
        zona: r.zona,
        clienteId: r.id,
      }));
  return [
    ...deInactividad('critico', 'critical'),
    ...caidas.map((a): Alerta => ({
      id: `caida-${a.clave}`,
      nivel: 'caida',
      titulo: a.clave,
      detalle: `Cayó ${porcentaje(a.variacion)} su promedio del último semestre`,
    })),
    ...deInactividad('alto', 'danger'),
    ...deInactividad('atencion', 'warning'),
  ];
}
