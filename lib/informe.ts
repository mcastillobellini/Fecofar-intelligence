import type { ClientBaseRow, CommercialRow } from '@/lib/types';
import { normalizarZona } from '@/lib/clientes';
import { periodoAnioAnterior, periodosEjercicio, sumarMeses } from '@/lib/ejercicio';
import { ventaPorZonaEnMes } from '@/lib/inicio';
import { coberturaPorZona, movimientoCartera, type MovimientoMes } from '@/lib/cartera';
import { concentracionClientes, type FilaConcentracion } from '@/lib/concentracion';
import { balanceComercial } from '@/lib/balance';
import type { Par } from '@/lib/crecimiento';

/**
 * Informe de cierre de un mes, para mandar a Dirección. Junta los controles
 * de las otras pantallas mirando un solo mes cerrado: venta contra el mismo
 * mes del año anterior (por fecha del pedido), cumplimiento y deuda del
 * Balance (por fecha de carga, como Objetivos), cartera, líneas y clientes.
 */

export type ZonaInforme = {
  zona: string;
  vendido: number;
  objetivo: number | null;
  cumplimiento: number | null;
  variacion: number | null;
  variacionUnidades: number | null;
  cobertura: number | null;
  saldoCartera: number | null;
  deuda: number;
};

export type InformeMes = {
  periodo: string;
  venta: Par;
  unidades: Par;
  objetivoTotal: number;
  vendidoConObjetivo: number;
  cumplimientoTotal: number | null;
  zonas: ZonaInforme[];
  cartera: MovimientoMes;
  lineas: { linea: string; venta: number; participacion: number }[];
  topClientes: FilaConcentracion[];
  top10: number | null;
  clientesParaOchenta: number;
  clientesConCompra: number;
};

const par = (actual: number, anterior: number): Par => ({ actual, anterior, variacion: anterior > 0 ? (actual / anterior - 1) * 100 : null });

type Entrada = {
  rows: CommercialRow[];
  clientBase: ClientBaseRow[];
  objetivos: Record<string, number>;
  aumentos: Map<string, number>;
  grupos: Map<string, string>;
  zonas: string[];
  periodo: string;
};

export function informeMes({ rows, clientBase, objetivos, aumentos, grupos, zonas, periodo }: Entrada): InformeMes {
  const anterior = periodoAnioAnterior(periodo);
  const sumar = (filtro: (row: CommercialRow) => boolean, valor: (row: CommercialRow) => number) =>
    rows.reduce((acc, row) => (filtro(row) ? acc + valor(row) : acc), 0);
  const deZona = (zona: string) => (row: CommercialRow) => zona === '' || normalizarZona(row.zona) === normalizarZona(zona);
  const pesos = (row: CommercialRow) => row.importeNetoSinIva;
  const unidades = (row: CommercialRow) => Math.max(0, row.fac);
  const delMes = (p: string, zona = '') => {
    const z = deZona(zona);
    return (row: CommercialRow) => row.periodo === p && z(row);
  };

  // Balance al cierre del mes: el mes siguiente pasa a ser "el de hoy", así este queda cerrado.
  const periodosDelEjercicio = periodosEjercicio(`${periodo}-01`);
  const siguiente = sumarMeses(periodo, 1);
  const vendidoPorPeriodo = new Map(periodosDelEjercicio.filter((p) => p <= periodo).map((p) => [p, ventaPorZonaEnMes(rows, p)]));
  const ventasMes = vendidoPorPeriodo.get(periodo) ?? new Map<string, number>();
  const cobertura = coberturaPorZona(rows, clientBase, periodo, zonas);

  const filasZonas = zonas.map((zona, i): ZonaInforme => {
    const valorObjetivo = objetivos[`${zona}::${periodo}`];
    const objetivo = valorObjetivo && valorObjetivo > 0 ? valorObjetivo : null;
    const vendido = ventasMes.get(zona) ?? 0;
    const vendidoZona = new Map(Array.from(vendidoPorPeriodo.entries()).map(([p, m]) => [p, m.get(zona) ?? 0]));
    return {
      zona,
      vendido,
      objetivo,
      cumplimiento: objetivo ? (vendido / objetivo) * 100 : null,
      variacion: par(sumar(delMes(periodo, zona), pesos), sumar(delMes(anterior, zona), pesos)).variacion,
      variacionUnidades: par(sumar(delMes(periodo, zona), unidades), sumar(delMes(anterior, zona), unidades)).variacion,
      cobertura: cobertura[i].cobertura,
      saldoCartera: movimientoCartera(rows, [periodo], zona)[0].saldo,
      // La del renglón del mes: la actualización por la lista del mes siguiente ya es de ese mes.
      deuda: balanceComercial(zona, periodosDelEjercicio, siguiente, vendidoZona, objetivos, aumentos).meses.find((m) => m.periodo === periodo)?.deudaAcumulada ?? 0,
    };
  });
  const conObjetivo = filasZonas.filter((z) => z.objetivo !== null);
  const objetivoTotal = conObjetivo.reduce((acc, z) => acc + (z.objetivo ?? 0), 0);
  const vendidoConObjetivo = conObjetivo.reduce((acc, z) => acc + z.vendido, 0);

  const ventaTotal = sumar(delMes(periodo), pesos);
  const porLinea = new Map<string, number>();
  rows.forEach((row) => {
    const linea = row.periodo === periodo && row.codigo ? grupos.get(row.codigo) : undefined;
    if (linea) porLinea.set(linea, (porLinea.get(linea) ?? 0) + row.importeNetoSinIva);
  });
  const concentracion = concentracionClientes(rows, '', [periodo]);

  return {
    periodo,
    venta: par(ventaTotal, sumar(delMes(anterior), pesos)),
    unidades: par(sumar(delMes(periodo), unidades), sumar(delMes(anterior), unidades)),
    objetivoTotal,
    vendidoConObjetivo,
    cumplimientoTotal: objetivoTotal > 0 ? (vendidoConObjetivo / objetivoTotal) * 100 : null,
    zonas: filasZonas,
    cartera: movimientoCartera(rows, [periodo])[0],
    lineas: Array.from(porLinea.entries())
      .sort(([, a], [, b]) => b - a)
      .map(([linea, venta]) => ({ linea, venta, participacion: ventaTotal > 0 ? (venta / ventaTotal) * 100 : 0 })),
    topClientes: concentracion.filas.slice(0, 10),
    top10: concentracion.top10,
    clientesParaOchenta: concentracion.clientesParaOchenta,
    clientesConCompra: concentracion.filas.length,
  };
}
