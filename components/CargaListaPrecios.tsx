'use client';
import { useState } from 'react';
import { FileUp, DollarSign, TriangleAlert } from 'lucide-react';
import { readWorkbook } from '@/lib/excel-parser';
import { parseListaPrecios, persistListaPrecios } from '@/lib/precios';

type Props = {
  demoMode: boolean;
  /** Se llama después de cargar una lista con éxito, para que el Dashboard vuelva a traer los precios vigentes. */
  onListaActualizada?: () => void;
};

const hoy = new Date().toISOString().slice(0, 7);

export default function CargaListaPrecios({ demoMode, onListaActualizada }: Props) {
  const [periodo, setPeriodo] = useState(hoy);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const handleFile = async (file: File, categoria: 'estuchados' | 'hospitalarios') => {
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const workbook = await readWorkbook(file);
      const precios = parseListaPrecios(workbook, categoria);
      if (!precios.length) {
        throw new Error(`No se encontraron precios en el archivo de ${categoria}. Revisá que sea el formato habitual (COD en col. B, DROG. S/IVA en col. ${categoria === 'estuchados' ? 'I' : 'G'}).`);
      }
      if (!demoMode) {
        await persistListaPrecios(periodo, precios);
      }
      setMessage(`Lista de ${categoria === 'estuchados' ? 'Estuchados' : 'Hospitalarios'} (${periodo}) cargada: ${precios.length} productos con precio.`);
      onListaActualizada?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar la lista de precios.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2">
        <DollarSign className="h-5 w-5 text-slate-600" />
        <h2 className="text-xl font-semibold">Lista de precios mensual</h2>
      </div>
      <p className="mt-2 text-sm text-slate-500">
        Subí cada mes las listas de Estuchados y Hospitalarios. La app usa siempre la lista más reciente para
        revaluar el acumulado de ventas a precios actuales.
      </p>

      <label className="mt-4 block w-full max-w-xs rounded-xl border border-slate-300 px-3 py-2">
        <span className="mb-1 block text-xs text-slate-500">Mes de esta lista</span>
        <input
          type="month"
          className="w-full bg-transparent"
          value={periodo}
          onChange={(e) => setPeriodo(e.target.value)}
        />
      </label>

      <div className="mt-4 flex flex-wrap gap-3">
        <label
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-white ${loading ? 'cursor-not-allowed opacity-60' : ''}`}
        >
          <FileUp className="h-4 w-4" />
          {loading ? 'Cargando...' : 'Lista Estuchados'}
          <input
            type="file"
            className="hidden"
            accept=".xlsx,.xls"
            disabled={loading}
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0], 'estuchados')}
          />
        </label>
        <label
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-white ${loading ? 'cursor-not-allowed opacity-60' : ''}`}
        >
          <FileUp className="h-4 w-4" />
          {loading ? 'Cargando...' : 'Lista Hospitalarios'}
          <input
            type="file"
            className="hidden"
            accept=".xlsx,.xls"
            disabled={loading}
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0], 'hospitalarios')}
          />
        </label>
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
    </div>
  );
}