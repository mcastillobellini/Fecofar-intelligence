'use client';
import { useState } from 'react';
import { FileUp, History, TriangleAlert } from 'lucide-react';
import { readWorkbook } from '@/lib/excel-parser';
import { parseHistoricalConsumptionWorkbook, guessZonaFromFileName } from '@/lib/historical-import-parser';
import { persistHistoricalImport } from '@/lib/persist-historical-import';
import { getStoredImports, getStoredRows, storeImports, storeRows } from '@/lib/storage';
import { CommercialRow, HistoricalImportSummary, ImportSummary } from '@/lib/types';

type Props = {
  rows: CommercialRow[];
  setRows: (rows: CommercialRow[]) => void;
  imports: ImportSummary[];
  setImports: (imports: ImportSummary[]) => void;
  demoMode: boolean;
};

export default function HistoricalImportModule({ rows, setRows, imports, setImports, demoMode }: Props) {
  const [ejercicioFiscal, setEjercicioFiscal] = useState('2025-2026');
  const [zonaFallback, setZonaFallback] = useState('');
  const [vendedorFallback, setVendedorFallback] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [lastSummary, setLastSummary] = useState<HistoricalImportSummary | null>(null);

  const handleFile = async (file: File) => {
    setLoading(true);
    setError('');
    setMessage('');
    setLastSummary(null);
    try {
      if (imports.some((item) => item.fileName === file.name)) {
        throw new Error('Ya existe una importación con el mismo nombre de archivo. Si es intencional, renombralo antes de subirlo de nuevo.');
      }

      const workbook = await readWorkbook(file);
      const suggestedZona = zonaFallback || guessZonaFromFileName(file.name);
      const { rows: parsedRows, summary } = parseHistoricalConsumptionWorkbook(file, workbook, {
        zonaFallback: suggestedZona,
        vendedorFallback,
        ejercicioFiscal,
      });

      if (!parsedRows.length) {
        throw new Error(
          summary.sheetsSkipped.length
            ? `No se pudo importar ninguna fila. Hojas descartadas: ${summary.sheetsSkipped.join(', ')}. Verificá que el archivo tenga columnas de cliente, producto e importe.`
            : 'El archivo no tiene filas para importar.',
        );
      }

      // Primero se guarda en Supabase; recién si salió bien se actualiza la
      // pantalla. Antes era al revés: si Supabase fallaba, la importación
      // quedaba "cargada" en pantalla/caché pero vacía en la base.
      if (!demoMode) {
        await persistHistoricalImport(summary, parsedRows);
      }

      const mergedRows = Array.from(new Map([...rows, ...parsedRows].map((row) => [row.importKey, row])).values());
      const mergedImports = [summary, ...imports];

      setRows(mergedRows);
      setImports(mergedImports);
      storeRows(mergedRows);
      storeImports(mergedImports);

      setLastSummary(summary);
      setMessage(`Importación completa: ${summary.rowsImported} filas cargadas.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo importar el archivo histórico.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2">
        <History className="h-5 w-5 text-slate-600" />
        <h2 className="text-xl font-semibold">Carga de consumo histórico por zona</h2>
      </div>
      <p className="mt-2 text-sm text-slate-500">
        Importá archivos de consumo histórico (formato: Zona, Vendedor, Mes, Cliente, Producto, Unidades, Importe) para
        tener comparativa contra el ejercicio en curso. No hace falta que el archivo tenga columnas de Zona y Vendedor si
        completás los valores por defecto abajo.
      </p>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <label className="rounded-xl border border-slate-300 px-3 py-2">
          <span className="mb-1 block text-xs text-slate-500">Ejercicio fiscal</span>
          <input
            className="w-full bg-transparent"
            value={ejercicioFiscal}
            onChange={(e) => setEjercicioFiscal(e.target.value)}
            placeholder="2025-2026"
          />
        </label>
        <label className="rounded-xl border border-slate-300 px-3 py-2">
          <span className="mb-1 block text-xs text-slate-500">Zona por defecto (si el archivo no la trae)</span>
          <input
            className="w-full bg-transparent"
            value={zonaFallback}
            onChange={(e) => setZonaFallback(e.target.value)}
            placeholder="Ej: 15"
          />
        </label>
        <label className="rounded-xl border border-slate-300 px-3 py-2">
          <span className="mb-1 block text-xs text-slate-500">Vendedor por defecto (si el archivo no lo trae)</span>
          <input
            className="w-full bg-transparent"
            value={vendedorFallback}
            onChange={(e) => setVendedorFallback(e.target.value)}
            placeholder="Ej: Díaz Simone, Daniel"
          />
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-white">
          <FileUp className="h-4 w-4" />
          {loading ? 'Importando...' : 'Cargar archivo de consumo histórico'}
          <input
            type="file"
            className="hidden"
            accept=".xlsx,.xls"
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          />
        </label>
        <div className="rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-600">
          Detecta las columnas por nombre — funciona aunque el orden o los encabezados varíen entre archivos de distintas
          zonas.
        </div>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && !error && (
        <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700">{message}</div>
      )}

      {lastSummary && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          <div className="grid gap-2 md:grid-cols-4">
            <div>
              <span className="block text-xs text-slate-500">Filas importadas</span>
              <strong>{lastSummary.rowsImported}</strong>
            </div>
            <div>
              <span className="block text-xs text-slate-500">Filas salteadas (sin fecha)</span>
              <strong>{lastSummary.rowsSkipped}</strong>
            </div>
            <div>
              <span className="block text-xs text-slate-500">Duplicados descartados</span>
              <strong>{lastSummary.duplicateRows}</strong>
            </div>
            <div>
              <span className="block text-xs text-slate-500">Hojas procesadas</span>
              <strong>{lastSummary.sheetsProcessed}</strong>
            </div>
          </div>
          {lastSummary.sheetsSkipped.length > 0 && (
            <div className="mt-3 flex items-start gap-2 text-amber-700">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Hojas descartadas por no tener columnas reconocibles (cliente, producto e importe): {lastSummary.sheetsSkipped.join(', ')}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
