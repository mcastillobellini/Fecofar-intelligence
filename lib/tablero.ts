import type { ClientBaseRow, ClientInactivityRow, CommercialRow } from '@/lib/types';
import { normalizarZona } from '@/lib/clientes';
import { comparativoZona } from '@/lib/comparativos';
import { periodosEjercicio, sumarMeses } from '@/lib/ejercicio';
import { cumplimientoZona, ventaPorZonaEnMes } from '@/lib/inicio';
import { comparativoUnidades } from '@/lib/crecimiento';
import { coberturaPorZona, movimientoCartera } from '@/lib/cartera';
import { concentracionClientes } from '@/lib/concentracion';
import { balanceComercial } from '@/lib/balance';

/**
 * Tablero de zonas: una fila por zona con los controles de las otras
 * pestañas. Cumplimiento y venta del mes en curso (por fecha de carga, como
 * Objetivos); crecimiento en los meses transcurridos del ejercicio; cobertura
 * y saldo de cartera del último mes cerrado, para no castigar el mes que
 * todavía no terminó.
 */

export type FilaTablero = {
  zona: string;
  ventaMes: number;
  cumplimiento: number | null;
  proyeccion: number | null;
  variacionPesos: number | null;
  variacionUnidades: number | null;
  cobertura: number | null;
  saldoCartera: number | null;
  top10: number | null;
  inactivos: number;
  criticos: number;
  deuda: number;
};

type Entrada = {
  rows: CommercialRow[];
  clientBase: ClientBaseRow[];
  inactivos: ClientInactivityRow[];
  objetivos: Record<string, number>;
  aumentos: Map<string, number>;
  hoy: string;
  zonas: string[];
};

export function tableroZonas({ rows, clientBase, inactivos, objetivos, aumentos, hoy, zonas }: Entrada): FilaTablero[] {
  const periodoHoy = hoy.slice(0, 7);
  const cerrado = sumarMeses(periodoHoy, -1);
  const periodos = periodosEjercicio(hoy);
  const transcurridos = periodos.filter((p) => p <= periodoHoy);
  const cerrados = transcurridos.filter((p) => p < periodoHoy);
  const ventasMes = ventaPorZonaEnMes(rows, periodoHoy);
  const ventasPorPeriodo = new Map(transcurridos.map((p) => [p, ventaPorZonaEnMes(rows, p)]));
  const cobertura = coberturaPorZona(rows, clientBase, cerrado, zonas);

  return zonas.map((zona, i): FilaTablero => {
    const z = normalizarZona(zona);
    const cumplimiento = cumplimientoZona(ventasMes, objetivos, zona, periodoHoy, hoy);
    const vendido = new Map(transcurridos.map((p) => [p, ventasPorPeriodo.get(p)?.get(zona) ?? 0]));
    const deZona = inactivos.filter((r) => r.currentMonthInactive && normalizarZona(r.zona) === z);
    return {
      zona,
      ventaMes: cumplimiento.vendido,
      cumplimiento: cumplimiento.porcentaje,
      proyeccion: cumplimiento.proyeccion,
      // Crecimiento solo con meses cerrados: el mes en curso va a medias.
      variacionPesos: comparativoZona(rows, zona, periodos, undefined, cerrado).variacionComparable,
      variacionUnidades: comparativoUnidades(rows, zona, periodos, cerrado).unidades.variacion,
      cobertura: cobertura[i].cobertura,
      saldoCartera: movimientoCartera(rows, [cerrado], zona)[0].saldo,
      top10: concentracionClientes(rows, zona, cerrados).top10,
      inactivos: deZona.filter((r) => r.consecutiveInactiveMonths >= 2).length,
      criticos: deZona.filter((r) => r.consecutiveInactiveMonths >= 6).length,
      deuda: balanceComercial(zona, periodos, periodoHoy, vendido, objetivos, aumentos).deudaAcumulada,
    };
  });
}
