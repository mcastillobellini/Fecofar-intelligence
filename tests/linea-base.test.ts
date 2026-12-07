// Línea de base de números: corre los parsers y la analítica sobre el set de
// ejemplo y lo compara con un snapshot. `importKey` y `fileHash` terminan en
// la base real como `hash_unico` y `file_hash`: tienen que salir idénticos
// después de actualizar SheetJS y de los arreglos de lib/. Las únicas
// diferencias admitidas en el snapshot son las documentadas en el plan.
import { describe, expect, it } from 'vitest';
import { parseClientBaseWorkbook, parseCommercialWorkbook } from '@/lib/excel-parser';
import { guessZonaFromFileName, parseHistoricalConsumptionWorkbook } from '@/lib/historical-import-parser';
import { parseListaPrecios } from '@/lib/precios';
import { buildInactiveClients, buildSemesterAlerts, summarizeInactiveByMonth, summarizeRows } from '@/lib/analytics';
import { shortHash } from '@/lib/utils';
import type { ClientBaseRow, CommercialRow } from '@/lib/types';
import { cargarLibro, leerManifiesto } from './helpers/archivos';

const manifiesto = leerManifiesto();
const redondo = (v: number) => Math.round(v * 100) / 100;

function cargarTodo() {
  const partes = manifiesto.partesDiarios.map(({ archivo, fechaCarga }) => {
    const { file, workbook } = cargarLibro(archivo);
    return { archivo, ...parseCommercialWorkbook(file, workbook, { operationDate: fechaCarga, loadMode: 'daily' }) };
  });
  const historicos = manifiesto.historicos.map(({ archivo, ejercicio }) => {
    const { file, workbook } = cargarLibro(archivo);
    return {
      archivo,
      ...parseHistoricalConsumptionWorkbook(file, workbook, {
        zonaFallback: guessZonaFromFileName(archivo),
        vendedorFallback: '',
        ejercicioFiscal: ejercicio,
      }),
    };
  });
  const filas: CommercialRow[] = Array.from(
    new Map([...historicos, ...partes].flatMap((r) => r.rows).map((row) => [row.importKey, row])).values(),
  );
  const { file, workbook } = cargarLibro(manifiesto.base);
  const base: ClientBaseRow[] = parseClientBaseWorkbook(file, workbook).map((c) => {
    const baja = manifiesto.bajasManuales.find((b) => b.nroCliente === c.nroCliente && b.zona === c.zona);
    return baja ? { ...c, manualState: 'inactivo' as const, manualReason: baja.motivo } : c;
  });
  return { partes, historicos, filas, base };
}

describe('línea de base sobre el set de ejemplo', () => {
  const { partes, historicos, filas, base } = cargarTodo();

  it('el set entra cómodo en localStorage', () => {
    expect(filas.length).toBeGreaterThan(1500);
    expect(JSON.stringify(filas).length).toBeLessThan(3_000_000);
  });

  it('los parsers y la analítica dan los mismos números', async () => {
    const resultado = {
      partesDiarios: partes.map((p) => ({
        archivo: p.archivo,
        filas: p.rows.length,
        fileHash: p.summary.fileHash,
        operationDate: p.summary.operationDate,
        hojas: Array.from(new Map(p.rows.map((r) => [r.pedidoSheet, `${r.pedidoSheet} | ${r.fecha} | ${r.periodo} | ${r.zona}`])).values()),
        neto: redondo(p.rows.reduce((acc, r) => acc + r.importeNetoSinIva, 0)),
      })),
      historicos: historicos.map((h) => ({
        archivo: h.archivo,
        filas: h.rows.length,
        salteadas: h.summary.rowsSkipped,
        fileHash: h.summary.fileHash,
        periodos: Array.from(new Set(h.rows.map((r) => r.periodo))).sort(),
        fechas: Array.from(new Set(h.rows.map((r) => r.fecha))).sort(),
        neto: redondo(h.rows.reduce((acc, r) => acc + r.importeNetoSinIva, 0)),
      })),
      filasTotales: filas.length,
      hashDeClaves: shortHash(filas.map((r) => r.importKey).sort().join('||')),
      base: {
        cantidad: base.length,
        hashDeIds: shortHash(base.map((c) => c.id).sort().join('||')),
        clientes: base.map((c) => `${c.zona} | ${c.nroCliente} | ${c.activo ? 'activo' : 'NO activo'} | ${c.manualState ?? '-'}`).sort(),
      },
      precios: manifiesto.precios.map(({ archivo, categoria }) => {
        const precios = parseListaPrecios(cargarLibro(archivo).workbook, categoria);
        return { archivo, cantidad: precios.length, productos: precios.map((p) => `${p.codigo} | ${p.precioDrogSinIva} | ${p.grupoTerapeutico ?? '-'}`) };
      }),
      kpis: summarizeRows(filas),
      inactividad: buildInactiveClients(filas, base).map(
        (r) => `${r.zona} | ${r.nroCliente} | consecutivos ${r.consecutiveInactiveMonths} | ${r.statusLevel} | mes actual ${r.currentMonthInactive ? 'inactivo' : 'activo'} | total ${r.inactiveMonths}`,
      ),
      inactivosPorMes: summarizeInactiveByMonth(filas, base),
      alertasSemestrales: buildSemesterAlerts(filas, 'cliente')
        .filter((a) => a.alert)
        .map((a) => `${a.clave} | ${a.promedioSemestreAnterior} -> ${a.promedioSemestreActual} | ${a.variacion}`),
    };
    await expect(`${JSON.stringify(resultado, null, 1)}\n`).toMatchFileSnapshot('./__snapshots__/linea-base.json');
  });
});
