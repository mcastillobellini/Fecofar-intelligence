import { CommercialRow, AlertRow, ClientBaseRow, ClientInactivityRow } from '@/lib/types';
import { dayKey, monthKey } from '@/lib/utils';
import { claveCliente } from '@/lib/clientes';

export function aggregateSeries(rows: CommercialRow[], dimension: 'cliente' | 'referencia' | 'fac', granularity: 'monthly' | 'daily' = 'monthly') {
  const map = new Map<string, { period: string; value: number }>();

  rows.forEach((row) => {
    const keyBase = dimension === 'cliente' ? row.razonSocial : dimension === 'referencia' ? row.referencia : String(row.fac);
    const period = granularity === 'daily' ? dayKey(row.operationDate) : monthKey(row.fecha);
    const key = `${keyBase}||${period}`;
    const prev = map.get(key)?.value ?? 0;
    map.set(key, { period, value: prev + row.importeNetoSinIva });
  });

  return Array.from(map.entries()).map(([composite, data]) => {
    const [label] = composite.split('||');
    return { label, period: data.period, value: Number(data.value.toFixed(2)) };
  });
}

export function buildSemesterAlerts(rows: CommercialRow[], dimension: 'cliente' | 'referencia' | 'fac'): AlertRow[] {
  const grouped = new Map<string, Map<string, number>>();

  rows.forEach((row) => {
    const label = dimension === 'cliente' ? row.razonSocial : dimension === 'referencia' ? row.referencia : String(row.fac);
    const month = monthKey(row.fecha);
    if (!grouped.has(label)) grouped.set(label, new Map());
    grouped.get(label)!.set(month, (grouped.get(label)!.get(month) ?? 0) + row.importeNetoSinIva);
  });

  return Array.from(grouped.entries()).map(([label, monthsMap]) => {
    const ordered = Array.from(monthsMap.entries()).sort(([a], [b]) => a.localeCompare(b));
    const values = ordered.map(([, value]) => value);
    const current = values.slice(-6);
    const previous = values.slice(-12, -6);
    const avgCurrent = current.length ? current.reduce((a, b) => a + b, 0) / current.length : 0;
    const avgPrevious = previous.length ? previous.reduce((a, b) => a + b, 0) / previous.length : 0;
    const variacion = avgPrevious > 0 ? ((avgCurrent - avgPrevious) / avgPrevious) * 100 : 0;
    return {
      dimension,
      clave: label,
      promedioSemestreActual: Number(avgCurrent.toFixed(2)),
      promedioSemestreAnterior: Number(avgPrevious.toFixed(2)),
      variacion: Number(variacion.toFixed(2)),
      alert: avgPrevious > 0 && variacion <= -30,
    };
  }).sort((a, b) => a.variacion - b.variacion);
}

export function summarizeRows(rows: CommercialRow[]) {
  const totalNeto = rows.reduce((acc, row) => acc + row.importeNetoSinIva, 0);
  const totalDescuento = rows.reduce((acc, row) => acc + row.descuentoDrogueria7, 0);
  const clientes = new Set(rows.map((row) => row.nroCliente)).size;
  const referencias = new Set(rows.map((row) => row.referencia)).size;
  const facs = rows.reduce((acc, row) => acc + row.fac, 0);
  const months = new Set(rows.map((row) => monthKey(row.fecha))).size || 1;
  const days = new Set(rows.map((row) => dayKey(row.operationDate))).size || 1;

  return {
    totalNeto: Number(totalNeto.toFixed(2)),
    totalDescuento: Number(totalDescuento.toFixed(2)),
    clientes,
    referencias,
    facs,
    promedioMensualGeneral: Number((totalNeto / months).toFixed(2)),
    promedioDiarioCarga: Number((totalNeto / days).toFixed(2)),
  };
}

export function summarizeDailyImports(rows: CommercialRow[]) {
  const map = new Map<string, { neto: number; archivos: Set<string>; registros: number }>();
  rows.forEach((row) => {
    const key = dayKey(row.operationDate);
    if (!map.has(key)) map.set(key, { neto: 0, archivos: new Set(), registros: 0 });
    const current = map.get(key)!;
    current.neto += row.importeNetoSinIva;
    current.archivos.add(row.sourceFile);
    current.registros += 1;
  });
  return Array.from(map.entries())
    .map(([date, value]) => ({ date, neto: Number(value.neto.toFixed(2)), archivos: value.archivos.size, registros: value.registros }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function getAutoNotice(consecutiveInactiveMonths: number) {
  if (consecutiveInactiveMonths >= 6) return 'Aviso: cliente con 6 o más meses sin compra';
  if (consecutiveInactiveMonths >= 3) return 'Aviso: cliente con 3 meses sin compra';
  if (consecutiveInactiveMonths >= 2) return 'Aviso: cliente con 2 meses sin compra';
  return null;
}

function getStatusLevel(consecutiveInactiveMonths: number): ClientInactivityRow['statusLevel'] {
  if (consecutiveInactiveMonths >= 6) return 'critical';
  if (consecutiveInactiveMonths >= 3) return 'danger';
  if (consecutiveInactiveMonths >= 2) return 'warning';
  return 'ok';
}

export function buildInactiveClients(rows: CommercialRow[], clientBase: ClientBaseRow[]): ClientInactivityRow[] {
  if (!clientBase.length) return [];
  const periods = Array.from(new Set(rows.map((row) => monthKey(row.fecha)))).sort();
  const activityMap = new Map<string, Set<string>>();

  // Clave de cruce (lib/clientes.ts): los clientes reales por número, los
  // prospectos "ALTA n" por zona + número.
  rows.forEach((row) => {
    const period = monthKey(row.fecha);
    if (!activityMap.has(period)) activityMap.set(period, new Set());
    activityMap.get(period)!.add(claveCliente(row));
  });

  return clientBase.map((client): ClientInactivityRow => {
    // Bajas manuales e inactivos de la base quedan fuera del control: el mapa
    // mensual muestra lo que compraron, pero no cuentan como inactivos.
    const exclusion: ClientInactivityRow['exclusion'] =
      client.manualState === 'inactivo' ? 'baja_manual' : !client.activo ? 'inactivo_base' : null;
    const effectiveActive = exclusion === null;
    const clave = claveCliente(client);
    const monthlyStatus: Record<string, 'activo' | 'inactivo'> = {};
    let inactiveMonths = 0;
    let lastActivePeriod: string | null = null;

    periods.forEach((period) => {
      const active = activityMap.get(period)?.has(clave) ?? false;
      monthlyStatus[period] = active ? 'activo' : 'inactivo';
      if (active) lastActivePeriod = period;
      else inactiveMonths += 1;
    });

    const currentPeriod = periods[periods.length - 1];
    const currentMonthInactive = effectiveActive && currentPeriod ? monthlyStatus[currentPeriod] === 'inactivo' : false;
    let consecutiveInactiveMonths = 0;
    if (effectiveActive) {
      for (let i = periods.length - 1; i >= 0; i -= 1) {
        if (monthlyStatus[periods[i]] === 'inactivo') consecutiveInactiveMonths += 1;
        else break;
      }
    }

    const autoNotice = currentMonthInactive ? getAutoNotice(consecutiveInactiveMonths) : null;
    const statusLevel = currentMonthInactive ? getStatusLevel(consecutiveInactiveMonths) : 'ok';

    return {
      id: client.id,
      nroCliente: client.nroCliente,
      razonSocial: client.razonSocial,
      zona: client.zona,
      inactiveMonths,
      consecutiveInactiveMonths,
      currentMonthInactive,
      lastActivePeriod,
      monthlyStatus,
      statusLevel,
      autoNotice,
      effectiveActive,
      manualState: client.manualState ?? 'sin_cambio',
      manualReason: client.manualReason ?? '',
      exclusion,
    };
  }).sort((a, b) => b.consecutiveInactiveMonths - a.consecutiveInactiveMonths || b.inactiveMonths - a.inactiveMonths || a.razonSocial.localeCompare(b.razonSocial));
}

export function summarizeInactiveByMonth(rows: CommercialRow[], clientBase: ClientBaseRow[]) {
  if (!clientBase.length) return [];
  const periods = Array.from(new Set(rows.map((row) => monthKey(row.fecha)))).sort();
  const activeClients = clientBase.filter((client) => client.activo && client.manualState !== 'inactivo');
  const totalBase = activeClients.length;

  return periods.map((period) => {
    const activeSet = new Set(rows.filter((row) => monthKey(row.fecha) === period).map((row) => claveCliente(row)));
    const activos = activeClients.filter((client) => activeSet.has(claveCliente(client))).length;
    const inactivos = totalBase - activos;
    return { period, activos, inactivos, totalBase };
  });
}
