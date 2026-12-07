'use client';

import { useMemo, useState } from 'react';
import { ResponsiveContainer, LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { CommercialRow } from '@/lib/types';
import { formatCurrency } from '@/lib/utils';

type Props = {
  /** Filas SIN filtrar por producto — el selector interno decide qué línea terapéutica mostrar. */
  rows: CommercialRow[];
  /** Los 12 períodos "YYYY-MM" del ejercicio fiscal actual (julio a junio). */
  fiscalYearPeriods: string[];
  /** codigo -> línea terapéutica, de la lista de Estuchados más reciente subida. */
  grupoTerapeuticoPorCodigo: Map<string, string>;
  /** codigo -> precio DROG s/IVA de la lista de precios más reciente subida (opcional). */
  preciosVigentes?: Map<string, number>;
};

const MES_CORTO = ['Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun'];

// Las 4 líneas de seguimiento especial, más la opción de verlas todas
// juntas. El orden acá define el orden en el selector.
const GRUPOS_SEGUIMIENTO = [
  'ANTIHIPERGLUCEMIANTES',
  'ANTIHIPERTENSIVOS Y ANTIANGINOSOS',
  'ANTIAGREGANTE PLAQUETARIO',
  'HIPOLIPEMIANTES',
];
const TODOS = 'TODOS';

/** "2026-08" -> "2025-08": mismo mes, un año calendario antes. */
function periodoDelAnioAnterior(periodo: string): string {
  const [anio, mes] = periodo.split('-');
  return `${Number(anio) - 1}-${mes}`;
}

export default function VentasPorGrupoTerapeutico({ rows, fiscalYearPeriods, grupoTerapeuticoPorCodigo, preciosVigentes }: Props) {
  const [grupoSeleccionado, setGrupoSeleccionado] = useState(TODOS);
  const [zonaSeleccionada, setZonaSeleccionada] = useState(''); // '' = todas las zonas

  const zonas = useMemo(
    () =>
      Array.from(new Set(rows.map((r) => r.zona).filter(Boolean))).sort((a, b) => {
        const na = Number(a);
        const nb = Number(b);
        if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
        return a.localeCompare(b);
      }),
    [rows],
  );

  const codigosDelGrupo = useMemo(() => {
    const set = new Set<string>();
    if (grupoSeleccionado === TODOS) {
      // "Todos" = las 4 líneas de seguimiento combinadas, NO todo el
      // catálogo de Estuchados — grupoTerapeuticoPorCodigo trae la
      // clasificación completa de la lista (~20 líneas: Analgésicos,
      // Antibióticos, etc.), así que hay que filtrar explícitamente a
      // las 4 que nos interesan.
      grupoTerapeuticoPorCodigo.forEach((grupo, codigo) => {
        if (GRUPOS_SEGUIMIENTO.includes(grupo)) set.add(codigo);
      });
      return set;
    }
    grupoTerapeuticoPorCodigo.forEach((grupo, codigo) => {
      if (grupo === grupoSeleccionado) set.add(codigo);
    });
    return set;
  }, [grupoTerapeuticoPorCodigo, grupoSeleccionado]);

  const {
    serie,
    totalActual,
    totalAnterior,
    variacion,
    totalActualComparable,
    totalAnteriorComparable,
    variacionComparable,
    mesesTranscurridos,
    totalActualRevaluado,
    totalAnteriorRevaluado,
    variacionRevaluada,
    participacionActual,
    participacionAnterior,
  } = useMemo(() => {
    const periodoHoy = new Date().toISOString().slice(0, 7);

    const filasZona = zonaSeleccionada === '' ? rows : rows.filter((row) => row.zona === zonaSeleccionada);
    const filasDelGrupo = filasZona.filter((row) => row.codigo && codigosDelGrupo.has(row.codigo));

    const serie = fiscalYearPeriods.map((periodo, idx) => {
      const periodoAnterior = periodoDelAnioAnterior(periodo);
      const actual = filasDelGrupo
        .filter((row) => row.periodo === periodo)
        .reduce((acc, row) => acc + row.importeNetoSinIva, 0);
      const anterior = filasDelGrupo
        .filter((row) => row.periodo === periodoAnterior)
        .reduce((acc, row) => acc + row.importeNetoSinIva, 0);
      return { mes: MES_CORTO[idx], periodo, 'Ejercicio actual': actual, 'Ejercicio anterior': anterior };
    });

    const totalActual = serie.reduce((acc, m) => acc + m['Ejercicio actual'], 0);
    const totalAnterior = serie.reduce((acc, m) => acc + m['Ejercicio anterior'], 0);
    const variacion = totalAnterior > 0 ? ((totalActual - totalAnterior) / totalAnterior) * 100 : null;

    const mesesTranscurridos = serie.filter((m) => m.periodo <= periodoHoy);
    const totalActualComparable = mesesTranscurridos.reduce((acc, m) => acc + m['Ejercicio actual'], 0);
    const totalAnteriorComparable = mesesTranscurridos.reduce((acc, m) => acc + m['Ejercicio anterior'], 0);
    const variacionComparable =
      totalAnteriorComparable > 0 ? ((totalActualComparable - totalAnteriorComparable) / totalAnteriorComparable) * 100 : null;

    const periodosComparables = new Set(mesesTranscurridos.map((m) => m.periodo));
    const periodosComparablesAnterior = new Set(mesesTranscurridos.map((m) => periodoDelAnioAnterior(m.periodo)));

    // Participación del grupo seleccionado sobre el TOTAL de todos los
    // productos del laboratorio (misma zona y mismos meses ya
    // transcurridos, para que la comparación sea real).
    const totalGeneralActual = filasZona
      .filter((row) => periodosComparables.has(row.periodo))
      .reduce((acc, row) => acc + row.importeNetoSinIva, 0);
    const totalGeneralAnterior = filasZona
      .filter((row) => periodosComparablesAnterior.has(row.periodo))
      .reduce((acc, row) => acc + row.importeNetoSinIva, 0);

    const participacionActual = totalGeneralActual > 0 ? (totalActualComparable / totalGeneralActual) * 100 : null;
    const participacionAnterior = totalGeneralAnterior > 0 ? (totalAnteriorComparable / totalGeneralAnterior) * 100 : null;

    let totalActualRevaluado: number | null = null;
    let totalAnteriorRevaluado: number | null = null;
    let variacionRevaluada: number | null = null;

    if (preciosVigentes && preciosVigentes.size > 0) {
      const revaluarFila = (row: CommercialRow) => {
        const precio = row.codigo ? preciosVigentes.get(row.codigo) : undefined;
        return precio !== undefined ? precio * row.fac : row.importeNetoSinIva;
      };

      totalActualRevaluado = filasDelGrupo
        .filter((row) => periodosComparables.has(row.periodo))
        .reduce((acc, row) => acc + revaluarFila(row), 0);

      totalAnteriorRevaluado = filasDelGrupo
        .filter((row) => periodosComparablesAnterior.has(row.periodo))
        .reduce((acc, row) => acc + revaluarFila(row), 0);

      variacionRevaluada =
        totalAnteriorRevaluado > 0 ? ((totalActualRevaluado - totalAnteriorRevaluado) / totalAnteriorRevaluado) * 100 : null;
    }

    return {
      serie,
      totalActual,
      totalAnterior,
      variacion,
      totalActualComparable,
      totalAnteriorComparable,
      variacionComparable,
      mesesTranscurridos: mesesTranscurridos.map((m) => m.mes),
      totalActualRevaluado,
      totalAnteriorRevaluado,
      variacionRevaluada,
      participacionActual,
      participacionAnterior,
    };
  }, [rows, codigosDelGrupo, zonaSeleccionada, fiscalYearPeriods, preciosVigentes]);

  if (grupoTerapeuticoPorCodigo.size === 0) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold">Ventas por línea de producto</h2>
        <p className="mt-4 text-sm text-slate-500">
          Subí la lista de precios de Estuchados (tarjeta "Lista de precios mensual") para habilitar este seguimiento —
          de ahí se toma a qué línea terapéutica pertenece cada producto.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-semibold">Ventas por línea de producto vs. mismo mes del ejercicio anterior</h2>
          <p className="text-sm text-slate-500">Seguimiento especial de crecimiento y desarrollo por línea terapéutica.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            className="rounded-xl border border-slate-300 px-4 py-2"
            value={grupoSeleccionado}
            onChange={(e) => setGrupoSeleccionado(e.target.value)}
          >
            <option value={TODOS}>Todos (las 4 líneas)</option>
            {GRUPOS_SEGUIMIENTO.map((grupo) => (
              <option key={grupo} value={grupo}>
                {grupo}
              </option>
            ))}
          </select>
          <select
            className="rounded-xl border border-slate-300 px-4 py-2"
            value={zonaSeleccionada}
            onChange={(e) => setZonaSeleccionada(e.target.value)}
          >
            <option value="">Todas las zonas</option>
            {zonas.map((zona) => (
              <option key={zona} value={zona}>
                Zona {zona}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-slate-600">
        <span>
          Acumulado actual: <strong className="text-slate-900">{formatCurrency(totalActual)}</strong>
        </span>
        <span>
          Acumulado anterior: <strong className="text-slate-900">{formatCurrency(totalAnterior)}</strong>
        </span>
        {variacion !== null ? (
          <span className={`font-semibold ${variacion >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {variacion >= 0 ? '+' : ''}
            {variacion.toFixed(1)}% vs. ejercicio anterior
          </span>
        ) : (
          <span className="text-slate-400">Sin datos del ejercicio anterior para comparar</span>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-3 text-sm text-slate-600">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          Comparación real ({mesesTranscurridos.join(', ') || 'sin meses aún'})
        </span>
        <span>
          Actual: <strong className="text-slate-900">{formatCurrency(totalActualComparable)}</strong>
        </span>
        <span>
          Anterior: <strong className="text-slate-900">{formatCurrency(totalAnteriorComparable)}</strong>
        </span>
        {variacionComparable !== null ? (
          <span className={`font-semibold ${variacionComparable >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {variacionComparable >= 0 ? '+' : ''}
            {variacionComparable.toFixed(1)}% vs. mismos meses del ejercicio anterior
          </span>
        ) : (
          <span className="text-slate-400">Sin datos del ejercicio anterior para estos meses</span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-purple-300 bg-purple-50 p-3 text-sm text-slate-600">
        <span className="text-xs font-semibold uppercase tracking-wide text-purple-500">
          Participación sobre el total de todos los productos ({mesesTranscurridos.join(', ') || 'sin meses aún'})
        </span>
        <span>
          Ejercicio actual:{' '}
          <strong className="text-slate-900">{participacionActual !== null ? `${participacionActual.toFixed(2)}%` : 'sin datos'}</strong>
        </span>
        <span>
          Ejercicio anterior:{' '}
          <strong className="text-slate-900">{participacionAnterior !== null ? `${participacionAnterior.toFixed(2)}%` : 'sin datos'}</strong>
        </span>
      </div>

      {totalActualRevaluado !== null && totalAnteriorRevaluado !== null && (
        <div className="mt-3 flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-blue-300 bg-blue-50 p-3 text-sm text-slate-600">
          <span className="text-xs font-semibold uppercase tracking-wide text-blue-500">
            Revaluado a precios vigentes ({mesesTranscurridos.join(', ') || 'sin meses aún'})
          </span>
          <span>
            Actual: <strong className="text-slate-900">{formatCurrency(totalActualRevaluado)}</strong>
          </span>
          <span>
            Anterior: <strong className="text-slate-900">{formatCurrency(totalAnteriorRevaluado)}</strong>
          </span>
          {variacionRevaluada !== null ? (
            <span className={`font-semibold ${variacionRevaluada >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
              {variacionRevaluada >= 0 ? '+' : ''}
              {variacionRevaluada.toFixed(1)}% (ambos ejercicios a la misma lista de precios)
            </span>
          ) : (
            <span className="text-slate-400">Sin datos del ejercicio anterior para estos meses</span>
          )}
        </div>
      )}

      <div className="mt-6 h-[320px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={serie}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="mes" />
            <YAxis tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
            <Tooltip formatter={(value: any) => formatCurrency(Number(value))} />
            <Legend />
            <Line type="monotone" dataKey="Ejercicio actual" stroke="#0f172a" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="Ejercicio anterior" stroke="#94a3b8" strokeWidth={2} strokeDasharray="4 3" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}