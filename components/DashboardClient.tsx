'use client';
import { CommercialRow, ImportSummary, ClientBaseRow } from '@/lib/types';
import ClientModule from './ClientModule';
import HistoricalImportModule from './HistoricalImportModule';
import VentasPorZonaComparativo from './VentasPorZonaComparativo';
import VentasPorGrupoTerapeutico from './VentasPorGrupoTerapeutico';
import CargaListaPrecios from './CargaListaPrecios';
import { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import { BarChart3, CalendarDays, FileUp, LogIn, LogOut, Save, Search, ShieldCheck, TriangleAlert, Users } from 'lucide-react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { parseClientBaseWorkbook, parseCommercialWorkbook, readWorkbook } from '@/lib/excel-parser';
import { aggregateSeries, buildInactiveClients, buildSemesterAlerts, summarizeDailyImports, summarizeInactiveByMonth, summarizeRows } from '@/lib/analytics';
import { getStoredClientBase, getStoredImports, getStoredObjetivos, getStoredRows, ObjetivosZona, storeClientBase, storeImports, storeObjetivos, storeRows } from '@/lib/storage';
import { fetchPreciosVigentes, fetchGruposTerapeuticos } from '@/lib/precios';
import { dayKey, formatCurrency, formatPercent, safeString } from '@/lib/utils';
import { ResponsiveContainer, LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, Legend, BarChart, Bar } from 'recharts';

type Props = { initialMode?: 'login' | 'dashboard' };
type SessionState = { authenticated: boolean; email: string; demoMode: boolean };

const columns: Array<{ key: keyof CommercialRow; label: string }> = [
  { key: 'fecha', label: 'Fecha pedido' },
  { key: 'operationDate', label: 'Fecha carga' },
  { key: 'nroCliente', label: 'Nro. Cliente' },
  { key: 'razonSocial', label: 'Razón social' },
  { key: 'zona', label: 'Zona' },
  { key: 'fac', label: 'FAC' },
  { key: 'referencia', label: 'Referencia' },
  { key: 'precioTotalRenglon', label: 'Precio total por renglón' },
  { key: 'nroCtaDrog', label: 'N° CTA.DROG' },
  { key: 'descuentoDrogueria7', label: 'Dcto. 7%' },
  { key: 'importeNetoSinIva', label: 'Importe neto sin IVA' },
];

async function persistImport(summary: ImportSummary, rows: CommercialRow[]) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const { data: existing } = await supabase.from('importaciones').select('id').eq('file_hash', summary.fileHash).maybeSingle();
  if (existing?.id) return;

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
  if (rowsError) throw rowsError;
}
/**
 * Trae el estado completo del usuario desde Supabase (base de clientes,
 * importaciones y ventas) y lo reconstruye en la forma que usa la app en
 * memoria. Se llama al iniciar sesión, para que cerrar y reabrir el
 * navegador (o cambiar de navegador/perfil) no "pierda" datos que en
 * realidad ya están guardados en la nube — solo faltaba traerlos de vuelta.
 */
/**
 * Supabase devuelve como máximo 1000 filas por consulta por defecto.
 * Esta función pagina automáticamente hasta traer todo, evitando que
 * bases grandes (como la de 1.287 clientes, o miles de ventas) se
 * corten silenciosamente en el número redondo 1000.
 */
async function fetchAllPages<T>(
  query: (from: number, to: number) => Promise<{ data: T[] | null; error: any }>,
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

async function fetchAllFromSupabase(userId: string): Promise<{
  rows: CommercialRow[];
  imports: ImportSummary[];
  clientBase: ClientBaseRow[];
  objetivosZona: ObjetivosZona;
}> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { rows: [], imports: [], clientBase: [], objetivosZona: {} };

  const baseData = await fetchAllPages(async (from, to) =>
    await supabase.from('base_clientes').select('*').eq('user_id', userId).range(from, to),
  );

  const clientBase: ClientBaseRow[] = (baseData ?? []).map((row) => ({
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

  const importsData = await fetchAllPages(async (from, to) =>
    await supabase.from('importaciones').select('*').eq('user_id', userId).range(from, to),
  );

  const imports: ImportSummary[] = (importsData ?? []).map((item) => ({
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

  const importsById = new Map((importsData ?? []).map((item) => [item.id, item]));

  const rowsData = await fetchAllPages(async (from, to) =>
    await supabase
      .from('registros_comerciales')
      .select('*, importaciones!inner(user_id, file_hash, nombre_archivo, fecha_importacion)')
      .eq('importaciones.user_id', userId)
      .range(from, to),
  );

  const rows: CommercialRow[] = (rowsData ?? []).map((row: Record<string, any>) => {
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

  const objetivosData = await fetchAllPages(async (from, to) =>
    await supabase.from('objetivos_zona').select('*').eq('user_id', userId).range(from, to),
  );

  const objetivosZona: ObjetivosZona = {};
  (objetivosData ?? []).forEach((item: Record<string, any>) => {
    objetivosZona[`${item.zona}::${item.periodo}`] = Number(item.objetivo);
  });

  return { rows, imports, clientBase, objetivosZona };
}

/** Guarda (o actualiza) el objetivo mensual de una zona en Supabase. */
async function persistObjetivoZona(zona: string, periodo: string, objetivo: number) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const { error } = await supabase
    .from('objetivos_zona')
    .upsert(
      { user_id: user.id, zona, periodo, objetivo, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,zona,periodo' },
    );
  if (error) throw error;
}

async function persistClientBase(baseRows: ClientBaseRow[]) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !baseRows.length) return;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const payload = baseRows.map((row) => ({
    user_id: user.id,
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
  }));

  const { error } = await supabase.from('base_clientes').upsert(payload, { onConflict: 'user_id,zona,nro_cliente' });
  if (error) throw error;
}

function exportCsv(rows: CommercialRow[]) {
  const csv = Papa.unparse(rows.map((row) => ({
    'Fecha pedido': row.fecha.slice(0, 10),
    'Fecha carga': row.operationDate.slice(0, 10),
    Archivo: row.sourceFile,
    'Nro. Cliente': row.nroCliente,
    'Razón Social': row.razonSocial,
    Zona: row.zona,
    FAC: row.fac,
    Referencia: row.referencia,
    'Precio total por renglón': row.precioTotalRenglon,
    'N° CTA.DROG': row.nroCtaDrog,
    'Dcto. Droguería 7%': row.descuentoDrogueria7,
    'Importe neto sin IVA': row.importeNetoSinIva,
  })));
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'registros-filtrados.csv';
  link.click();
  URL.revokeObjectURL(url);
}

function exportInactiveCsv(rows: ReturnType<typeof buildInactiveClients>, periods: string[]) {
  const csv = Papa.unparse(rows.map((row) => {
    const base: Record<string, string | number> = {
      'Nro. Cliente': row.nroCliente,
      'Razón Social': row.razonSocial,
      Zona: row.zona,
      'Meses inactivos': row.inactiveMonths,
      'Meses consecutivos inactivos': row.consecutiveInactiveMonths,
      'Último mes activo': row.lastActivePeriod ?? '-',
      'Estado manual': row.manualState,
      'Motivo manual': row.manualReason || '-',
      'Aviso automático': row.autoNotice || '-',
    };
    periods.forEach((period) => {
      base[period] = row.monthlyStatus[period] ?? 'sin datos';
    });
    return base;
  }));
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'clientes-inactivos.csv';
  link.click();
  URL.revokeObjectURL(url);
}

function KPI({ title, value, warning = false }: { title: string; value: string; warning?: boolean }) {
  return <div className={`rounded-2xl border p-4 shadow-sm ${warning ? 'border-orange-300 bg-orange-50' : 'border-slate-200 bg-white'}`}><p className="text-sm text-slate-500">{title}</p><p className="mt-2 break-words text-lg font-semibold leading-tight text-slate-900 sm:text-xl">{value}</p></div>;
}

function getSemaforoClasses(level: 'ok' | 'warning' | 'danger' | 'critical') {
  if (level === 'critical') return 'bg-red-100 text-red-700 border-red-200';
  if (level === 'danger') return 'bg-orange-100 text-orange-700 border-orange-200';
  if (level === 'warning') return 'bg-amber-100 text-amber-700 border-amber-200';
  return 'bg-emerald-100 text-emerald-700 border-emerald-200';
}

function getSemaforoLabel(level: 'ok' | 'warning' | 'danger' | 'critical') {
  if (level === 'critical') return 'Crítico';
  if (level === 'danger') return 'Alto';
  if (level === 'warning') return 'Atención';
  return 'OK';
}

const today = new Date().toISOString().slice(0, 10);

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

function labelForPeriod(period: string): string {
  const [y, m] = period.split('-');
  const mes = MESES[Number(m) - 1] ?? m;
  return `${mes} ${y}`;
}

/** Ejercicio fiscal FECOFAR: 12 períodos desde el 1 de julio hasta el 30 de junio siguiente. */
function buildFiscalYearPeriods(referenceDate: Date): string[] {
  const startYear = referenceDate.getMonth() >= 6 ? referenceDate.getFullYear() : referenceDate.getFullYear() - 1;
  const periods: string[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(startYear, 6 + i, 1);
    periods.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return periods;
}

export default function DashboardClient({ initialMode = 'dashboard' }: Props) {
  const [session, setSession] = useState<SessionState>({ authenticated: false, email: '', demoMode: false });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rows, setRows] = useState<CommercialRow[]>([]);
  const [imports, setImports] = useState<ImportSummary[]>([]);
  const [clientBase, setClientBase] = useState<ClientBaseRow[]>([]);
  const [objetivosZona, setObjetivosZona] = useState<ObjetivosZona>({});
  const [preciosVigentes, setPreciosVigentes] = useState<Map<string, number>>(new Map());
  const [gruposTerapeuticos, setGruposTerapeuticos] = useState<Map<string, string>>(new Map());
  const [selectedPeriodo, setSelectedPeriodo] = useState(today.slice(0, 7));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [periodFilter, setPeriodFilter] = useState('');
  const [zonaFilter, setZonaFilter] = useState('');
  const [operationDateFilter, setOperationDateFilter] = useState('');
  const [selectedOperationDate, setSelectedOperationDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [chartDimension, setChartDimension] = useState<'cliente' | 'referencia' | 'fac'>('cliente');
  const [chartGranularity, setChartGranularity] = useState<'monthly' | 'daily'>('monthly');
  const [inactiveOnly, setInactiveOnly] = useState(false);
  const [inactivePeriodFilter, setInactivePeriodFilter] = useState('');
  const [inactiveSearch, setInactiveSearch] = useState('');
  const [manualFilter, setManualFilter] = useState('');
  const [mode, setMode] = useState<'login' | 'dashboard'>(initialMode);
const [showNewClientForm, setShowNewClientForm] = useState(false);

const [newClient, setNewClient] = useState({
  nroCliente: '',
  razonSocial: '',
  zona: '',
  activo: true,
});
  useEffect(() => {
    setRows(getStoredRows());
    setImports(getStoredImports());
    setClientBase(getStoredClientBase());
    setObjetivosZona(getStoredObjetivos());
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setSession({ authenticated: true, email: 'demo@local', demoMode: true });
      setMode('dashboard');
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        setSession({ authenticated: true, email: data.session.user.email ?? '', demoMode: false });
        setMode('dashboard');
        fetchAllFromSupabase(data.session.user.id)
          .then(({ rows: fetchedRows, imports: fetchedImports, clientBase: fetchedClientBase, objetivosZona: fetchedObjetivos }) => {
            setRows(fetchedRows);
            setImports(fetchedImports);
            setClientBase(fetchedClientBase);
            setObjetivosZona(fetchedObjetivos);
            storeRows(fetchedRows);
            storeImports(fetchedImports);
            storeClientBase(fetchedClientBase);
            storeObjetivos(fetchedObjetivos);
          })
          .catch((e) => setError(e instanceof Error ? e.message : 'No se pudieron traer los datos guardados en Supabase.'));
        fetchPreciosVigentes().then(setPreciosVigentes).catch(() => {});
        fetchGruposTerapeuticos().then(setGruposTerapeuticos).catch(() => {});
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, sessionData) => {
      if (sessionData?.user) {
        setSession({ authenticated: true, email: sessionData.user.email ?? '', demoMode: false });
        setMode('dashboard');

        // Solo volvemos a traer todo de Supabase en un login real (o la
        // carga inicial de sesión). Supabase dispara este mismo evento
        // también cuando renueva el token en segundo plano
        // (TOKEN_REFRESHED), algo que hace automáticamente cada varios
        // minutos. Si no lo filtramos, cada renovación de token pisaba
        // silenciosamente cualquier cambio reciente (como el objetivo
        // mensual recién editado) con lo que hubiera guardado en la base
        // en ese instante.
        if (event !== 'SIGNED_IN' && event !== 'INITIAL_SESSION') return;

        fetchAllFromSupabase(sessionData.user.id)
          .then(({ rows: fetchedRows, imports: fetchedImports, clientBase: fetchedClientBase, objetivosZona: fetchedObjetivos }) => {
            setRows(fetchedRows);
            setImports(fetchedImports);
            setClientBase(fetchedClientBase);
            setObjetivosZona(fetchedObjetivos);
            storeRows(fetchedRows);
            storeImports(fetchedImports);
            storeClientBase(fetchedClientBase);
            storeObjetivos(fetchedObjetivos);
          })
          .catch((e) => setError(e instanceof Error ? e.message : 'No se pudieron traer los datos guardados en Supabase.'));
        fetchPreciosVigentes().then(setPreciosVigentes).catch(() => {});
        fetchGruposTerapeuticos().then(setGruposTerapeuticos).catch(() => {});
      } else {
        setSession((prev) => ({ ...prev, authenticated: prev.demoMode }));
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

const filteredRows = useMemo(() => rows.filter((row) => {

  const normalize = (text: any) =>
    safeString(text)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();

  const qn = normalize(search);

  const matchesText =
    !qn ||
    normalize(row.nroCliente).includes(qn) ||
    normalize(row.razonSocial).includes(qn) ||
    normalize(row.referencia).includes(qn) ||
    normalize(row.zona).includes(qn) ||
    normalize(row.nroCtaDrog).includes(qn) ||
    normalize(row.fac).includes(qn);

  const matchesPeriod = !periodFilter || row.periodo === periodFilter;
  const matchesZona = !zonaFilter || normalize(row.zona) === normalize(zonaFilter);
  const matchesOperationDate = !operationDateFilter || dayKey(row.operationDate) === operationDateFilter;

  return matchesText && matchesPeriod && matchesZona && matchesOperationDate;

}), [rows, search, periodFilter, zonaFilter, operationDateFilter]);

  const summary = useMemo(() => summarizeRows(filteredRows), [filteredRows]);
  const alerts = useMemo(() => buildSemesterAlerts(filteredRows, chartDimension), [filteredRows, chartDimension]);
  const activeAlerts = alerts.filter((row) => row.alert);
  const dailyImports = useMemo(() => summarizeDailyImports(filteredRows), [filteredRows]);
  const chartSeries = useMemo(() => {
    const base = aggregateSeries(filteredRows, chartDimension, chartGranularity);
    const topLabels = Array.from(base.reduce((map, row) => map.set(row.label, (map.get(row.label) ?? 0) + row.value), new Map<string, number>()).entries())
      .sort((a, b) => b[1] - a[1]).slice(0, 5).map(([label]) => label);
    const byPeriod = new Map<string, Record<string, string | number>>();
    base.filter((row) => topLabels.includes(row.label)).forEach((row) => {
      if (!byPeriod.has(row.period)) byPeriod.set(row.period, { period: row.period });
      byPeriod.get(row.period)![row.label] = row.value;
    });
    return Array.from(byPeriod.values()).sort((a, b) => String(a.period).localeCompare(String(b.period)));
  }, [filteredRows, chartDimension, chartGranularity]);

  const inactivityRows = useMemo(() => buildInactiveClients(rows, clientBase), [rows, clientBase]);
  const inactivityByMonth = useMemo(() => summarizeInactiveByMonth(rows, clientBase), [rows, clientBase]);
  const inactivityPeriods = useMemo(() => inactivityByMonth.map((item) => item.period), [inactivityByMonth]);
  const currentInactive = useMemo(() => inactivityRows.filter((item) => item.currentMonthInactive).length, [inactivityRows]);
  const manualInactiveCount = useMemo(() => clientBase.filter((item) => item.manualState === 'inactivo').length, [clientBase]);
  const autoNotices = useMemo(() => inactivityRows.filter((row) => row.autoNotice), [inactivityRows]);
  const filteredInactivityRows = useMemo(() => inactivityRows.filter((row) => {
    const q = inactiveSearch.toLowerCase();
    const matchesText = !q || [row.nroCliente, row.razonSocial, row.zona, row.manualReason, row.autoNotice].join(' ').toLowerCase().includes(q);
    const matchesOnly = !inactiveOnly || row.currentMonthInactive;
    const matchesPeriod = !inactivePeriodFilter || row.monthlyStatus[inactivePeriodFilter] === 'inactivo';
    return matchesText && matchesOnly && matchesPeriod;
  }), [inactivityRows, inactiveSearch, inactiveOnly, inactivePeriodFilter]);

  const manualRows = useMemo(() => clientBase.filter((row) => {
    const q = manualFilter.toLowerCase();
    return !q || [row.nroCliente, row.razonSocial, row.zona, row.manualState, row.manualReason].join(' ').toLowerCase().includes(q);
  }), [clientBase, manualFilter]);

  const periods = Array.from(new Set(rows.map((row) => row.periodo))).sort();
  const zonas = Array.from(new Set(rows.map((row) => row.zona))).filter(Boolean).sort();
  const operationDates = Array.from(new Set(rows.map((row) => dayKey(row.operationDate)))).sort();
  const todaysImports = imports.filter((item) => dayKey(item.operationDate) === selectedOperationDate);

  const importsByZona = useMemo(() => {
    const zonaOf = (item: ImportSummary) => {
      const row = rows.find((r) => r.fileHash === item.fileHash);
      return row?.zona || 'Sin zona';
    };

    const groups = new Map<string, ImportSummary[]>();
    imports.forEach((item) => {
      const zona = zonaOf(item);
      if (!groups.has(zona)) groups.set(zona, []);
      groups.get(zona)!.push(item);
    });

    groups.forEach((list) => list.sort((a, b) => (a.operationDate < b.operationDate ? 1 : -1)));

    return Array.from(groups.entries()).sort((a, b) => {
      const numA = Number(a[0]);
      const numB = Number(b[0]);
      if (!Number.isNaN(numA) && !Number.isNaN(numB)) return numA - numB;
      return a[0].localeCompare(b[0]);
    });
  }, [imports, rows]);
  const todaysRows = rows.filter((item) => dayKey(item.operationDate) === selectedOperationDate);
  const currentPeriod = today.slice(0, 7);
  const fiscalYearPeriods = useMemo(() => buildFiscalYearPeriods(new Date()), []);

  const ventaMensualPorZona = useMemo(() => {
    const totals = new Map<string, number>();
    rows
      .filter((row) => dayKey(row.operationDate).slice(0, 7) === selectedPeriodo)
      .forEach((row) => {
        const zona = row.zona || 'Sin zona';
        totals.set(zona, (totals.get(zona) ?? 0) + row.importeNetoSinIva);
      });
    return totals;
  }, [rows, selectedPeriodo]);
  const todayNet = todaysRows.reduce((acc, row) => acc + row.importeNetoSinIva, 0);

  const handleLogin = async () => {
    setError('');
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setSession({ authenticated: true, email: 'demo@local', demoMode: true });
      setMode('dashboard');
      return;
    }
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
    if (authError) setError(authError.message);
  };

  const handleLogout = async () => {
    const supabase = getSupabaseBrowserClient();
    if (!session.demoMode && supabase) await supabase.auth.signOut();
    setSession({ authenticated: false, email: '', demoMode: false });
    setMode('login');
  };

  const handleCommercialFile = async (file: File) => {
    if (loading) return; // evita doble-click / doble disparo mientras ya hay una carga en curso
    setLoading(true); setError(''); setMessage('');
    try {
      const workbook = await readWorkbook(file);
      const { rows: parsedRows, summary } = parseCommercialWorkbook(file, workbook, { operationDate: selectedOperationDate, notes, loadMode: 'daily' });

      // El chequeo de "archivo repetido" se hace DESPUÉS de parsear,
      // usando el hash de CONTENIDO DE NEGOCIO (summary.fileHash) en vez
      // de los bytes crudos del archivo — así, si el mismo pedido se
      // reexporta desde el sistema de origen con bytes distintos pero el
      // mismo contenido, se sigue detectando correctamente como duplicado.
      if (imports.some((item) => item.fileHash === summary.fileHash)) {
        throw new Error('Ese archivo ya fue cargado previamente (mismo contenido).');
      }

      const supabase = getSupabaseBrowserClient();
      if (supabase && !session.demoMode) {
        const { data: existing } = await supabase
          .from('importaciones')
          .select('id')
          .eq('file_hash', summary.fileHash)
          .maybeSingle();
        if (existing?.id) throw new Error('Ese archivo ya fue cargado previamente (mismo contenido).');
      }

      const mergedRows = Array.from(new Map([...rows, ...parsedRows].map((row) => [row.importKey, row])).values());
      const mergedImports = [summary, ...imports];
      setRows(mergedRows); setImports(mergedImports); storeRows(mergedRows); storeImports(mergedImports);
      await persistImport(summary, parsedRows);
      setNotes(''); setMessage('Archivo diario importado correctamente.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo importar el archivo.');
    } finally { setLoading(false); }
  };

const handleClientBaseFile = async (file: File) => {
  setLoading(true); setError(''); setMessage('');
  try {
    const workbook = await readWorkbook(file);
    const parsedBase = parseClientBaseWorkbook(file, workbook);
    if (!parsedBase.length) throw new Error('No pude detectar clientes en la base. Revisá que exista una columna de cliente o razón social.');

    // Clave compuesta zona+nroCliente: algunos clientes son prospectos
    // sin número asignado ("ALTA 1", "ALTA 2"...) y ese código se repite
    // en distintas zonas — si se dedupea solo por nroCliente, un
    // prospecto de una zona pisa al de otra.
    const keyOf = (row: ClientBaseRow) => `${row.zona || 'sin-zona'}::${row.nroCliente}`;

    const existingByKey = new Map(clientBase.map((row) => [keyOf(row), row]));
    parsedBase.forEach((row) => {
      const existing = existingByKey.get(keyOf(row));
      existingByKey.set(keyOf(row), existing
        ? { ...row, manualState: existing.manualState, manualReason: existing.manualReason, manualUpdatedAt: existing.manualUpdatedAt }
        : row);
    });
    const merged = Array.from(existingByKey.values());

    setClientBase(merged);
    storeClientBase(merged);
    await persistClientBase(merged);
    setMessage(`Base de clientes actualizada: ${parsedBase.length} clientes de este archivo, ${merged.length} en total.`);
  } catch (e) {
    setError(e instanceof Error ? e.message : 'No se pudo cargar la base de clientes.');
  } finally {
    setLoading(false);
  }
};

const updateClientManualState = (nroCliente: string, patch: Partial<ClientBaseRow>) => {
  const updated = clientBase.map((row) =>
    row.nroCliente === nroCliente
      ? { ...row, ...patch, manualUpdatedAt: new Date().toISOString() }
      : row
  );
  setClientBase(updated);
  storeClientBase(updated);
};

const handleObjetivoChange = (zona: string, periodo: string, value: number) => {
  const key = `${zona}::${periodo}`;
  const updated = { ...objetivosZona, [key]: value };
  setObjetivosZona(updated);
  storeObjetivos(updated);
  if (!session.demoMode) {
    persistObjetivoZona(zona, periodo, value).catch((e) =>
      setError(e instanceof Error ? e.message : 'No se pudo guardar el objetivo mensual.'),
    );
  }
};

const saveClientBaseChanges = async () => {
  setLoading(true); setError(''); setMessage('');
  try {
    await persistClientBase(clientBase);
    setMessage('Cambios manuales guardados correctamente.');
  } catch (e) {
    setError(e instanceof Error ? e.message : 'No se pudieron guardar los cambios manuales.');
  } finally {
    setLoading(false);
  }
};

const handleDeleteImport = async (target: ImportSummary) => {
  const ok = window.confirm(
    '¿Querés eliminar este archivo y todos sus registros asociados?'
  );

  if (!ok) return;

  setLoading(true);
  setError('');
  setMessage('');

  try {
    // Se borra por REFERENCIA al objeto exacto que se clickeó, no por hash
    // compartido — así, si quedaron copias duplicadas del mismo archivo en
    // el historial (por ejemplo por un doble click accidental), borrar una
    // tarjeta no borra las otras copias ni, sobre todo, las ventas reales.
    const updatedImports = imports.filter((item) => item !== target);

    // Solo si esta era la ÚLTIMA copia con ese hash tocamos las ventas
    // reales asociadas — si todavía queda otra tarjeta con el mismo
    // archivo, las ventas se mantienen intactas.
    const eraUltimaCopia = !updatedImports.some((item) => item.fileHash === target.fileHash);

    if (eraUltimaCopia) {
      // 1) PRIMERO se borra en Supabase y se verifica que realmente se haya
      //    borrado. Supabase NO tira excepción cuando falla un delete (por
      //    ejemplo por una política RLS faltante): devuelve { error } o
      //    simplemente 0 filas afectadas. Antes no se revisaba, la tarjeta
      //    desaparecía de pantalla y al recargar volvía a aparecer.
      const supabase = getSupabaseBrowserClient();

      if (supabase && !session.demoMode) {
        const { data: existingImport, error: findError } = await supabase
          .from('importaciones')
          .select('id')
          .eq('file_hash', target.fileHash)
          .maybeSingle();
        if (findError) throw findError;

        if (existingImport?.id) {
          // registros_comerciales tiene ON DELETE CASCADE contra
          // importaciones, así que al borrar la importación se borran
          // también todas sus ventas.
          const { data: deleted, error: deleteError } = await supabase
            .from('importaciones')
            .delete()
            .eq('id', existingImport.id)
            .select('id');
          if (deleteError) throw deleteError;
          if (!deleted || deleted.length === 0) {
            throw new Error(
              'Supabase no permitió borrar este archivo (0 filas afectadas). Falta la política DELETE sobre la tabla "importaciones". No se eliminó nada.'
            );
          }
        }
      }

      // 2) Recién con Supabase confirmado se actualiza la pantalla y el caché local.
      const updatedRows = rows.filter((row) => row.fileHash !== target.fileHash);
      setImports(updatedImports);
      storeImports(updatedImports);
      setRows(updatedRows);
      storeRows(updatedRows);

      setMessage('Archivo y sus ventas asociadas eliminados correctamente.');
    } else {
      setImports(updatedImports);
      storeImports(updatedImports);
      setMessage('Entrada duplicada del historial eliminada. Las ventas se mantienen, porque sigue habiendo otra copia registrada de este mismo archivo.');
    }
  } catch (e) {
    setError(
      e instanceof Error
        ? e.message
        : 'No se pudo eliminar el archivo.'
    );
  } finally {
    setLoading(false);
  }
};
const agregarCliente = () => {
  setError('');

  if (!newClient.nroCliente.trim()) {
    setError('Debe ingresar el número de cliente.');
    return;
  }

  if (!newClient.razonSocial.trim()) {
    setError('Debe ingresar la razón social.');
    return;
  }

  if (!newClient.zona.trim()) {
    setError('Debe ingresar la zona.');
    return;
  }

  const existe = clientBase.some(
    (c) => c.nroCliente === newClient.nroCliente && c.zona === newClient.zona
  );

  if (existe) {
    setError('Ya existe un cliente con ese número en esa zona.');
    return;
  }

  const nuevo: ClientBaseRow = {
  id: crypto.randomUUID(),

  nroCliente: newClient.nroCliente,
  razonSocial: newClient.razonSocial,

  domicilio: '',
  codigoPostal: '',

  localidad: '',
  provincia: '',

  telefono: '',
  cuit: '',

  zona: newClient.zona,

  activo: true,

  importedAt: new Date().toISOString(),
  sourceFile: 'Manual',

  manualState: 'activo',
  manualReason: '',
  manualUpdatedAt: new Date().toISOString(),
};

  const actualizada = [...clientBase, nuevo];

  setClientBase(actualizada);
  storeClientBase(actualizada);

  setNewClient({
    nroCliente: '',
    razonSocial: '',
    zona: '',
    activo: true,
  });

  setShowNewClientForm(false);
  setMessage('Cliente agregado correctamente.');
};
  if (mode === 'login' || !session.authenticated) {
    return <main className="mx-auto flex min-h-screen max-w-5xl items-center justify-center p-6"><div className="grid w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl md:grid-cols-[1.1fr_0.9fr]"><section className="bg-slate-900 p-8 text-white"><div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm"><ShieldCheck className="h-4 w-4" /> App comercial con carga diaria</div><h1 className="mt-6 text-4xl font-semibold leading-tight">Droguería Analytics V3.1</h1><p className="mt-4 max-w-md text-slate-300">Login, carga diaria, base de clientes, clientes inactivos mes a mes y control manual de bajas.</p></section><section className="p-8"><h2 className="text-2xl font-semibold">Ingresar</h2><p className="mt-2 text-sm text-slate-500">Si todavía no configuraste Supabase, la app entra automáticamente en modo demo.</p><div className="mt-6 space-y-4"><input className="w-full rounded-xl border border-slate-300 px-4 py-3" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} /><input type="password" className="w-full rounded-xl border border-slate-300 px-4 py-3" placeholder="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)} /><button onClick={handleLogin} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-white"><LogIn className="h-4 w-4" /> Entrar</button>{error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}</div></section></div></main>;
  }
return (
   <main className="min-h-screen bg-slate-50 p-6"><div className="mx-auto max-w-7xl space-y-6">
  <header className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:flex-row md:items-center md:justify-between"><div><p className="text-sm text-slate-500">Usuario: {session.email} {session.demoMode ? '(demo)' : ''}</p><h1 className="text-3xl font-semibold">Dashboard comercial V3.1</h1></div><button onClick={handleLogout} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-3"><LogOut className="h-4 w-4" /> Salir</button></header>

  {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-red-700">{error}</div>}
  {message && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-700">{message}</div>}
<section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
  <div className="flex flex-wrap items-center justify-between gap-3">
    <h2 className="text-xl font-semibold">Historial de cargas</h2>
    <label className="flex items-center gap-2 text-sm text-slate-600">
      Ejercicio {fiscalYearPeriods[0]?.slice(0, 4)}-{fiscalYearPeriods[11]?.slice(0, 4)} · Mes:
      <select
        className="rounded-xl border border-slate-300 px-3 py-2"
        value={selectedPeriodo}
        onChange={(e) => setSelectedPeriodo(e.target.value)}
      >
        {fiscalYearPeriods.map((period) => (
          <option key={period} value={period}>
            {labelForPeriod(period)}
          </option>
        ))}
      </select>
    </label>
  </div>

  <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
    {importsByZona.length === 0 && (
      <p className="text-sm text-slate-500">Todavía no se cargó ningún archivo.</p>
    )}
    {importsByZona.map(([zona, zonaImports]) => {
      const [latest, ...older] = zonaImports;
      return (
        <div key={zona} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">Zona {zona}</span>
            <span className="text-xs text-slate-500">{zonaImports.length} carga{zonaImports.length === 1 ? '' : 's'}</span>
          </div>

          <div className="mt-3 rounded-xl border border-slate-300 bg-white p-3">
            <p className="font-medium text-slate-900">{latest.fileName}</p>
            <p className="text-sm text-slate-500">
              Fecha carga: {dayKey(latest.operationDate)} · {latest.rowsImported} registros
            </p>
            {latest.notes && <p className="mt-1 text-sm text-slate-600">Obs: {latest.notes}</p>}
            <button
              onClick={() => handleDeleteImport(latest)}
              className="mt-2 rounded-lg border border-red-300 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
            >
              Eliminar
            </button>
          </div>

          {older.length > 0 && (
            <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
              {older.map((item, idx) => (
                <div key={`${item.fileHash}-${idx}`} className="rounded-lg border border-slate-200 bg-white p-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="truncate">
                      <p className="truncate font-medium text-slate-800">{item.fileName}</p>
                      <p className="text-xs text-slate-500">
                        {dayKey(item.operationDate)} · {item.rowsImported} registros
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeleteImport(item)}
                      className="shrink-0 rounded-lg border border-red-300 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {(() => {
            const vendido = ventaMensualPorZona.get(zona) ?? 0;
            const objetivoKey = `${zona}::${selectedPeriodo}`;
            const objetivo = objetivosZona[objetivoKey] ?? 0;
            const porcentaje = objetivo > 0 ? (vendido / objetivo) * 100 : null;
            const porcentajeColor =
              porcentaje === null
                ? 'text-slate-400'
                : porcentaje >= 100
                ? 'text-emerald-600'
                : porcentaje >= 70
                ? 'text-amber-600'
                : 'text-red-600';
            return (
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-slate-300 bg-white p-3">
                <div>
                  <span className="block text-xs text-slate-500">Objetivo · {labelForPeriod(selectedPeriodo)}</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                    placeholder="$ 0"
                    value={objetivo ? `$ ${objetivo.toLocaleString('es-AR')}` : ''}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/[^\d]/g, '');
                      handleObjetivoChange(zona, selectedPeriodo, digitsOnly ? Number(digitsOnly) : 0);
                    }}
                  />
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Vendido · {labelForPeriod(selectedPeriodo)}</span>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{formatCurrency(vendido)}</p>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">% cumplimiento</span>
                  <p className={`mt-1 text-sm font-semibold ${porcentajeColor}`}>
                    {porcentaje === null ? 'Sin objetivo' : `${porcentaje.toFixed(1)}%`}
                  </p>
                </div>
              </div>
            );
          })()}
        </div>
      );
    })}
  </div>
</section>
  <section className="grid gap-6 xl:grid-cols-3">
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"><div className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-slate-600" /><h2 className="text-xl font-semibold">Carga diaria de archivos</h2></div><div className="mt-4 grid gap-4 md:grid-cols-3"><label className="rounded-xl border border-slate-300 px-3 py-2"><span className="mb-1 block text-xs text-slate-500">Fecha de carga</span><input type="date" className="w-full bg-transparent" value={selectedOperationDate} onChange={(e) => setSelectedOperationDate(e.target.value)} /></label><label className="rounded-xl border border-slate-300 px-3 py-2 md:col-span-2"><span className="mb-1 block text-xs text-slate-500">Observaciones del lote</span><input className="w-full bg-transparent" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej: reparto mañana, reposición urgente" /></label></div><div className="mt-4 flex flex-wrap gap-3"><label className={`inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-white ${loading ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}><FileUp className="h-4 w-4" />{loading ? 'Importando...' : 'Agregar archivo del día'}<input type="file" className="hidden" accept=".xlsx,.xls" disabled={loading} onChange={(e) => e.target.files?.[0] && handleCommercialFile(e.target.files[0])} /></label><div className="rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-600">La app bloquea archivos repetidos comparando el contenido de negocio de los pedidos.</div></div></div>
    <HistoricalImportModule rows={rows} setRows={setRows} imports={imports} setImports={setImports} demoMode={session.demoMode} />
    <CargaListaPrecios demoMode={session.demoMode} onListaActualizada={() => {
      fetchPreciosVigentes().then(setPreciosVigentes).catch(() => {});
      fetchGruposTerapeuticos().then(setGruposTerapeuticos).catch(() => {});
    }} />
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"><div className="flex items-center gap-2"><Users className="h-5 w-5 text-slate-600" /><h2 className="text-xl font-semibold">Base de clientes</h2></div><p className="mt-2 text-sm text-slate-500">Cargá una base maestra para controlar inactividad y dar bajas manuales.</p><div className="mt-4 flex flex-wrap gap-3"><label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-white"><FileUp className="h-4 w-4" />{loading ? 'Procesando...' : 'Cargar base de clientes'}<input type="file" className="hidden" accept=".xlsx,.xls" onChange={(e) => e.target.files?.[0] && handleClientBaseFile(e.target.files[0])} /></label><button onClick={saveClientBaseChanges} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-3">
      <Save className="h-4 w-4" /> Guardar cambios manuales</button><div className="rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-600">Clientes en base: <span className="font-semibold text-slate-900">{clientBase.length}</span></div></div><p className="mt-3 text-xs text-slate-500">La app busca columnas tipo Nro. Cliente, Razón Social, Zona y Activo en la primera hoja del archivo.</p></div>
  </section>

  <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><KPI title="Archivos del día" value={String(todaysImports.length)} /><KPI title="Neto del día" value={formatCurrency(todayNet)} /><KPI title="Total neto sin IVA" value={formatCurrency(summary.totalNeto)} /><KPI title="Clientes con ventas" value={String(summary.clientes)} /><KPI title="Clientes base" value={String(clientBase.length)} /><KPI title="Bajas manuales" value={String(manualInactiveCount)} warning={manualInactiveCount > 0} /><KPI title="Inactivos mes actual" value={String(currentInactive)} warning={currentInactive > 0} /><KPI title="Promedio mensual" value={formatCurrency(summary.promedioMensualGeneral)} warning={activeAlerts.length > 0} /></section>

  <VentasPorZonaComparativo rows={rows} fiscalYearPeriods={fiscalYearPeriods} preciosVigentes={preciosVigentes} />

  <VentasPorGrupoTerapeutico rows={rows} fiscalYearPeriods={fiscalYearPeriods} grupoTerapeuticoPorCodigo={gruposTerapeuticos} preciosVigentes={preciosVigentes} />

  <section className="grid gap-6 xl:grid-cols-1">
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"><div className="flex items-center gap-2"><TriangleAlert className="h-5 w-5 text-orange-500" /><h2 className="text-xl font-semibold">Alertas y avisos</h2></div><p className="mt-1 text-sm text-slate-500">Caídas semestrales + clientes con 2, 3 o 6 meses sin compra.</p><div className="mt-4 space-y-3">{autoNotices.slice(0, 6).map((row) => <div key={row.nroCliente} className={`rounded-2xl border p-4 ${getSemaforoClasses(row.statusLevel)}`}><p className="font-medium">{row.razonSocial}</p><p className="text-sm">{row.autoNotice}</p><p className="text-sm">{row.consecutiveInactiveMonths} mes(es) consecutivos · último activo: {row.lastActivePeriod ?? '-'}</p></div>)}{alerts.slice(0, 4).map((alert) => <div key={alert.clave} className={`rounded-2xl border p-4 ${alert.alert ? 'border-orange-300 bg-orange-50' : 'border-slate-200 bg-slate-50'}`}><p className="font-medium text-slate-900">{alert.clave}</p><p className="text-sm text-slate-600">Anterior: {formatCurrency(alert.promedioSemestreAnterior)} · Actual: {formatCurrency(alert.promedioSemestreActual)}</p><p className={`mt-1 text-sm font-medium ${alert.alert ? 'text-orange-700' : 'text-slate-600'}`}>{formatPercent(alert.variacion)}</p></div>)}</div></div>
  </section>

  <section className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]"><div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"><div className="flex items-center gap-2"><BarChart3 className="h-5 w-5 text-slate-600" /><h2 className="text-xl font-semibold">Resumen diario de importaciones</h2></div><div className="mt-6 h-[300px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={dailyImports}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" /><YAxis /><Tooltip /><Bar dataKey="neto" fill="#0f172a" /></BarChart></ResponsiveContainer></div></div><div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"><div className="flex items-center gap-2"><Users className="h-5 w-5 text-slate-600" /><h2 className="text-xl font-semibold">Clientes inactivos por mes</h2></div>{clientBase.length === 0 ? <p className="mt-4 text-sm text-slate-500">Cargá una base de clientes para habilitar este control.</p> : <><div className="mt-6 h-[300px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={inactivityByMonth}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="period" /><YAxis /><Tooltip /><Legend /><Bar dataKey="activos" fill="#10b981" name="Activos" /><Bar dataKey="inactivos" fill="#ef4444" name="Inactivos" /></BarChart></ResponsiveContainer></div><p className="mt-3 text-sm text-slate-600">Base activa controlada: <span className="font-semibold">{clientBase.filter((c) => c.activo && c.manualState !== 'inactivo').length}</span> clientes.</p></>}</div></section>

  <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"><div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between"><div><p className="text-sm text-slate-500">{filteredRows.length} renglones · {imports.length} archivo(s)</p></div><button onClick={() => exportCsv(filteredRows)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium">Exportar CSV</button></div><div className="mt-4 grid gap-3 md:grid-cols-4"><label className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 md:col-span-2"><Search className="h-4 w-4 text-slate-400" /><input className="w-full bg-transparent outline-none" placeholder="Buscar cliente, referencia, zona..." value={search} onChange={(e) => setSearch(e.target.value)} /></label><select className="rounded-xl border border-slate-300 px-3 py-2" value={periodFilter} onChange={(e) => setPeriodFilter(e.target.value)}><option value="">Todos los períodos</option>{periods.map((period) => <option key={period} value={period}>{period}</option>)}</select><select className="rounded-xl border border-slate-300 px-3 py-2" value={zonaFilter} onChange={(e) => setZonaFilter(e.target.value)}><option value="">Todas las zonas</option>{zonas.map((zona) => <option key={zona} value={zona}>{zona}</option>)}</select><select className="rounded-xl border border-slate-300 px-3 py-2" value={operationDateFilter} onChange={(e) => setOperationDateFilter(e.target.value)}><option value="">Todas las fechas de carga</option>{operationDates.map((date) => <option key={date} value={date}>{date}</option>)}</select></div><div className="mt-4 overflow-x-auto"><table className="min-w-full text-sm"><thead><tr>{columns.map((column) => <th key={column.key} className="whitespace-nowrap border-b px-3 py-2 text-left text-slate-500">{column.label}</th>)}</tr></thead><tbody>
  {filteredRows.slice(0, 300).map((row) => (
    <tr key={row.importKey} className="odd:bg-slate-50">

      <td className="whitespace-nowrap px-3 py-2">
        {row.fecha.slice(0, 10)}
      </td>

      <td className="whitespace-nowrap px-3 py-2">
        {row.operationDate.slice(0, 10)}
      </td>

      <td className="whitespace-nowrap px-3 py-2">
        {row.nroCliente}
      </td>

      <td className="px-3 py-2">
        {row.razonSocial}
      </td>

      <td className="whitespace-nowrap px-3 py-2">
        {row.zona}
      </td>

      <td className="whitespace-nowrap px-3 py-2">
        {row.fac}
      </td>

      <td className="px-3 py-2">
        {row.referencia}
      </td>

      <td className="whitespace-nowrap px-3 py-2">
        {formatCurrency(row.precioTotalRenglon)}
      </td>

      <td className="whitespace-nowrap px-3 py-2">
        {safeString(row.nroCtaDrog) || '-'}
      </td>

      <td className="whitespace-nowrap px-3 py-2">
        {formatCurrency(row.descuentoDrogueria7)}
      </td>

      <td className="whitespace-nowrap px-3 py-2 font-medium">
        {formatCurrency(row.importeNetoSinIva)}
      </td>

    </tr>
  ))}
</tbody>
</table>
</div>
</section>
<ClientModule
  clientBase={clientBase}
  setClientBase={setClientBase}
  saveClientBaseChanges={saveClientBaseChanges}
/>
</div>
</main>
);
}