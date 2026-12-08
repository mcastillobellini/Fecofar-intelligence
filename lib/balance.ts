import { diasHabiles, diasHabilesTranscurridos } from '@/lib/fechas';
import { MES_CORTO, periodoAnioAnterior } from '@/lib/ejercicio';

/**
 * Balance Comercial, bimestres y "cuánto falta" (plan de Mauricio en la
 * migración 002). La regla escrita por él:
 *   - si no se cumple el objetivo del mes, la diferencia queda como deuda, que
 *     se acumula y se actualiza cada vez que sube la lista de precios;
 *   - si se supera, queda un saldo a favor que NO se actualiza y solo cuenta
 *     para el resultado del bimestre.
 * Lo que la nota no dice y acá es PROVISORIO, hasta que él lo confirme:
 *   - los bimestres empiezan en julio (su nota dice "B1 (Ago-Sep)");
 *   - la deuda se actualiza con el aumento promedio de la lista (promedio
 *     simple de los productos que están en las dos listas), solo si sube;
 *   - la deuda arranca en cero en cada ejercicio y el saldo a favor no la
 *     descuenta;
 *   - lo vendido es por fecha de carga, igual que en Objetivos.
 * Los objetivos los carga Dirección a mano: el sistema nunca los calcula.
 */

export const BALANCE_PROVISORIO = {
  bimestres: 'Bimestres de julio–agosto a mayo–junio. Su nota dice "B1 (Ago-Sep)": hay que confirmar el calendario.',
  actualizacion: 'La deuda se actualiza con el aumento promedio de la lista de precios contra la anterior, solo cuando sube.',
  arrastre: 'La deuda arranca en cero en cada ejercicio y el saldo a favor no la descuenta.',
};

export type Bimestre = { numero: number; nombre: string; periodos: [string, string] };

/** Los 6 bimestres de los 12 períodos del ejercicio (julio primero). */
export function bimestresEjercicio(periodos: string[]): Bimestre[] {
  return Array.from({ length: 6 }, (_, i) => ({
    numero: i + 1,
    nombre: `B${i + 1} · ${MES_CORTO[i * 2]}–${MES_CORTO[i * 2 + 1]}`,
    periodos: [periodos[i * 2], periodos[i * 2 + 1]] as [string, string],
  }));
}

/** Aumento (fracción, 0,1 = 10 %) de cada lista contra la lista anterior: promedio de los códigos que están en las dos. */
export function aumentosDeLista(listas: Record<string, { codigo: string; precioDrogSinIva: number }[]>): Map<string, number> {
  const aumentos = new Map<string, number>();
  const periodos = Object.keys(listas).filter((p) => listas[p]?.length).sort();
  for (let i = 1; i < periodos.length; i += 1) {
    const previa = new Map(listas[periodos[i - 1]].map((p) => [p.codigo, p.precioDrogSinIva]));
    const cambios = listas[periodos[i]]
      .filter((p) => (previa.get(p.codigo) ?? 0) > 0 && p.precioDrogSinIva > 0)
      .map((p) => p.precioDrogSinIva / previa.get(p.codigo)! - 1);
    if (cambios.length) aumentos.set(periodos[i], cambios.reduce((a, b) => a + b, 0) / cambios.length);
  }
  return aumentos;
}

export type MesBalance = {
  periodo: string;
  objetivo: number | null;
  vendido: number;
  /** Vendido menos objetivo; null sin objetivo. */
  diferencia: number | null;
  /** Aumento de lista aplicado este mes (fracción; 0 si no subió). */
  aumentoLista: number;
  /** Pesos que sumó a la deuda la actualización de este mes. */
  actualizacion: number;
  deudaNueva: number;
  saldoFavor: number;
  deudaAcumulada: number;
  /** El mes en curso no genera deuda ni saldo hasta cerrar. */
  cerrado: boolean;
};

export type BimestreBalance = Bimestre & {
  objetivo: number;
  vendido: number;
  /** Vendido menos objetivo del bimestre (los meses se compensan entre sí). */
  resultado: number;
  completo: boolean;
  cumplido: boolean | null;
};

export type BalanceZona = {
  zona: string;
  meses: MesBalance[];
  bimestres: BimestreBalance[];
  deudaAcumulada: number;
  /** Suma de las deudas de cada mes, sin la actualización. */
  deudaSinActualizar: number;
  actualizacionTotal: number;
  saldoFavorTotal: number;
};

/** Balance de una zona hasta `periodoHoy`. `vendido`: período → venta de la zona; `objetivos`: claves "zona::periodo". */
export function balanceComercial(
  zona: string,
  periodos: string[],
  periodoHoy: string,
  vendido: Map<string, number>,
  objetivos: Record<string, number>,
  aumentos: Map<string, number>,
): BalanceZona {
  const objetivoDe = (p: string) => {
    const valor = objetivos[`${zona}::${p}`];
    return valor && valor > 0 ? valor : null;
  };
  let deuda = 0;
  const meses = periodos
    .filter((p) => p <= periodoHoy)
    .map((periodo): MesBalance => {
      const aumentoLista = Math.max(0, aumentos.get(periodo) ?? 0);
      const actualizacion = deuda * aumentoLista;
      deuda += actualizacion;
      const objetivo = objetivoDe(periodo);
      const venta = vendido.get(periodo) ?? 0;
      const diferencia = objetivo === null ? null : venta - objetivo;
      const cerrado = periodo < periodoHoy;
      const deudaNueva = cerrado && diferencia !== null && diferencia < 0 ? -diferencia : 0;
      const saldoFavor = cerrado && diferencia !== null && diferencia > 0 ? diferencia : 0;
      deuda += deudaNueva;
      return { periodo, objetivo, vendido: venta, diferencia, aumentoLista, actualizacion, deudaNueva, saldoFavor, deudaAcumulada: deuda, cerrado };
    });

  const bimestres = bimestresEjercicio(periodos).map((b): BimestreBalance => {
    const objetivo = b.periodos.reduce((acc, p) => acc + (objetivoDe(p) ?? 0), 0);
    const venta = b.periodos.reduce((acc, p) => acc + (p <= periodoHoy ? vendido.get(p) ?? 0 : 0), 0);
    const completo = b.periodos.every((p) => p < periodoHoy);
    return { ...b, objetivo, vendido: venta, resultado: venta - objetivo, completo, cumplido: completo && objetivo > 0 ? venta >= objetivo : null };
  });

  return {
    zona,
    meses,
    bimestres,
    deudaAcumulada: deuda,
    deudaSinActualizar: meses.reduce((acc, m) => acc + m.deudaNueva, 0),
    actualizacionTotal: meses.reduce((acc, m) => acc + m.actualizacion, 0),
    saldoFavorTotal: meses.reduce((acc, m) => acc + m.saldoFavor, 0),
  };
}

export type EstadoFalta = 'cumplido' | 'alcanzable' | 'exigente' | 'sin_objetivo';

export type CuantoFalta = {
  zona: string;
  objetivo: number | null;
  vendido: number;
  falta: number;
  /** Días hábiles que quedan después de hoy. */
  diasRestantes: number;
  /** Lo que hay que vender por día hábil restante; null sin objetivo o sin días. */
  necesarioPorDia: number | null;
  /** Lo vendido por día hábil transcurrido (hoy incluido). */
  ritmoPorDia: number | null;
  estado: EstadoFalta;
};

/** Cuánto le falta a una zona para cerrar el objetivo del mes y si su ritmo alcanza. */
export function cuantoFalta(zona: string, vendido: number, objetivo: number | null, periodo: string, hoy: string): CuantoFalta {
  const transcurridos = diasHabilesTranscurridos(periodo, hoy);
  const diasRestantes = Math.max(0, diasHabiles(periodo) - transcurridos);
  const ritmoPorDia = transcurridos > 0 ? vendido / transcurridos : null;
  if (objetivo === null || objetivo <= 0) {
    return { zona, objetivo: null, vendido, falta: 0, diasRestantes, necesarioPorDia: null, ritmoPorDia, estado: 'sin_objetivo' };
  }
  const falta = Math.max(0, objetivo - vendido);
  const necesarioPorDia = falta > 0 && diasRestantes > 0 ? falta / diasRestantes : falta > 0 ? null : 0;
  const estado: EstadoFalta =
    falta === 0 ? 'cumplido' : necesarioPorDia !== null && ritmoPorDia !== null && ritmoPorDia >= necesarioPorDia ? 'alcanzable' : 'exigente';
  return { zona, objetivo, vendido, falta, diasRestantes, necesarioPorDia, ritmoPorDia, estado };
}

export type CierreEjercicio = {
  zona: string;
  vendidoCerrado: number;
  /** El mes en curso llevado al cierre por días hábiles. */
  proyeccionMes: number;
  /** Lo cerrado este ejercicio sobre los mismos meses del anterior; null sin ejercicio anterior. */
  factorCrecimiento: number | null;
  /** Meses que faltan: el mismo mes del año anterior × factor, o el promedio de lo cerrado si no hay año anterior. */
  estimadoResto: number;
  cierreEstimado: number;
  objetivoEjercicio: number | null;
  cumplimientoEstimado: number | null;
};

/** A qué cierre de junio va una zona. `ventas`: período → venta de la zona, de este ejercicio y del anterior. */
export function cierreProyectado(zona: string, periodos: string[], hoy: string, ventas: Map<string, number>, objetivos: Record<string, number>): CierreEjercicio {
  const periodoHoy = hoy.slice(0, 7);
  const venta = (p: string) => ventas.get(p) ?? 0;
  const cerrados = periodos.filter((p) => p < periodoHoy);
  const futuros = periodos.filter((p) => p > periodoHoy);
  const vendidoCerrado = cerrados.reduce((acc, p) => acc + venta(p), 0);
  const anteriorCerrado = cerrados.reduce((acc, p) => acc + venta(periodoAnioAnterior(p)), 0);
  const total = diasHabiles(periodoHoy);
  const proporcion = total > 0 ? diasHabilesTranscurridos(periodoHoy, hoy) / total : 0;
  const proyeccionMes = proporcion > 0 ? venta(periodoHoy) / proporcion : 0;
  const factorCrecimiento = anteriorCerrado > 0 ? vendidoCerrado / anteriorCerrado : null;
  const promedioCerrado = cerrados.length ? vendidoCerrado / cerrados.length : proyeccionMes;
  const estimadoResto = futuros.reduce((acc, p) => {
    const anterior = venta(periodoAnioAnterior(p));
    return acc + (factorCrecimiento !== null && anterior > 0 ? anterior * factorCrecimiento : promedioCerrado);
  }, 0);
  const cierreEstimado = vendidoCerrado + proyeccionMes + estimadoResto;
  const objetivoEjercicio = periodos.reduce((acc, p) => acc + (objetivos[`${zona}::${p}`] > 0 ? objetivos[`${zona}::${p}`] : 0), 0) || null;
  return {
    zona,
    vendidoCerrado,
    proyeccionMes,
    factorCrecimiento,
    estimadoResto,
    cierreEstimado,
    objetivoEjercicio,
    cumplimientoEstimado: objetivoEjercicio ? (cierreEstimado / objetivoEjercicio) * 100 : null,
  };
}
