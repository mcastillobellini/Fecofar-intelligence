'use client';

import { useMemo, useState } from 'react';
import { ResponsiveContainer, LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { CommercialRow } from '@/lib/types';
import { formatCurrency } from '@/lib/utils';

type Props = {
  /** Filas SIN filtrar por zona — el selector interno decide qué zona mostrar. */
  rows: CommercialRow[];
  /** Los 12 períodos "YYYY-MM" del ejercicio fiscal actual (julio a junio), ya calculados en DashboardClient. */
  fiscalYearPeriods: string[];
  /** codigo -> precio DROG s/IVA de la lista de precios más reciente subida. Opcional: si no hay ninguna lista cargada, este cuadro simplemente no se muestra. */
  preciosVigentes?: Map<string, number>;
};

const MES_CORTO = ['Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun'];

/** "2026-08" -> "2025-08": mismo mes, un año calendario antes. */
function periodoDelAnioAnterior(periodo: string): string {
  const [anio, mes] = periodo.split('-');
  return `${Number(anio) - 1}-${mes}`;
}

function ordenarZonas(a: string, b: string): number {
  const na = Number(a);
  const nb = Number(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  return a.localeCompare(b);
}

export default function VentasPorZonaComparativo({ rows, fiscalYearPeriods, preciosVigentes }: Props) {
  const zonas = useMemo(
    () => Array.from(new Set(rows.map((r) => r.zona).filter(Boolean))).sort(ordenarZonas),
    [rows],
  );

  const [zonaSeleccionada, setZonaSeleccionada] = useState('');
  const zonaActiva = zonas.includes(zonaSeleccionada) ? zonaSeleccionada : zonas[0] ?? '';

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
  } = useMemo(() => {
    const periodoHoy = new Date().toISOString().slice(0, 7); // "YYYY-MM" de hoy

    const serie = fiscalYearPeriods.map((periodo, idx) => {
      const periodoAnterior = periodoDelAnioAnterior(periodo);
      const actual = rows
        .filter((row) => row.zona === zonaActiva && row.periodo === periodo)
        .reduce((acc, row) => acc + row.importeNetoSinIva, 0);
      const anterior = rows
        .filter((row) => row.zona === zonaActiva && row.periodo === periodoAnterior)
        .reduce((acc, row) => acc + row.importeNetoSinIva, 0);
      return { mes: MES_CORTO[idx], periodo, 'Ejercicio actual': actual, 'Ejercicio anterior': anterior };
    });

    const totalActual = serie.reduce((acc, m) => acc + m['Ejercicio actual'], 0);
    const totalAnterior = serie.reduce((acc, m) => acc + m['Ejercicio anterior'], 0);
    const variacion = totalAnterior > 0 ? ((totalActual - totalAnterior) / totalAnterior) * 100 : null;

    // Comparación "manzanas con manzanas": solo los meses que YA
    // transcurrieron en el ejercicio actual (hasta el mes de hoy
    // inclusive), comparados contra esos mismos meses del ejercicio
    // anterior — evita comparar 2 meses reales contra un año completo.
    const mesesTranscurridos = serie.filter((m) => m.periodo <= periodoHoy);
    const totalActualComparable = mesesTranscurridos.reduce((acc, m) => acc + m['Ejercicio actual'], 0);
    const totalAnteriorComparable = mesesTranscurridos.reduce((acc, m) => acc + m['Ejercicio anterior'], 0);
    const variacionComparable =
      totalAnteriorComparable > 0 ? ((totalActualComparable - totalAnteriorComparable) / totalAnteriorComparable) * 100 : null;

    // Revaluación a precios vigentes: en vez de usar el importe tal
    // como se facturó cada mes (que puede venir de precios distintos
    // según el momento), se recalcula cada fila como unidades × precio
    // de la lista más reciente subida. Si un código no está en la
    // lista de precios, se usa el importe real de esa fila como
    // respaldo, para no descartar ventas de productos sin precio
    // cargado.
    const periodosComparables = new Set(mesesTranscurridos.map((m) => m.periodo));
    const periodosComparablesAnterior = new Set(mesesTranscurridos.map((m) => periodoDelAnioAnterior(m.periodo)));

    let totalActualRevaluado: number | null = null;
    let totalAnteriorRevaluado: number | null = null;
    let variacionRevaluada: number | null = null;

    if (preciosVigentes && preciosVigentes.size > 0) {
      const revaluarFila = (row: CommercialRow) => {
        const precio = row.codigo ? preciosVigentes.get(row.codigo) : undefined;
        return precio !== undefined ? precio * row.fac : row.importeNetoSinIva;
      };

      totalActualRevaluado = rows
        .filter((row) => row.zona === zonaActiva && periodosComparables.has(row.periodo))
        .reduce((acc, row) => acc + revaluarFila(row), 0);

      totalAnteriorRevaluado = rows
        .filter((row) => row.zona === zonaActiva && periodosComparablesAnterior.has(row.periodo))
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
    };
  }, [rows, zonaActiva, fiscalYearPeriods, preciosVigentes]);

  if (zonas.length === 0) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold">Ventas por zona vs. ejercicio anterior</h2>
        <p className="mt-4 text-sm text-slate-500">Todavía no hay ventas cargadas para comparar por zona.</p>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-semibold">Ventas por zona vs. mismo mes del ejercicio anterior</h2>
          <p className="text-sm text-slate-500">Línea oscura: ejercicio en curso. Línea gris punteada: mismo mes, un año antes.</p>
        </div>
        <select
          className="rounded-xl border border-slate-300 px-4 py-2"
          value={zonaActiva}
          onChange={(e) => setZonaSeleccionada(e.target.value)}
        >
          {zonas.map((zona) => (
            <option key={zona} value={zona}>
              Zona {zona}
            </option>
          ))}
        </select>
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
