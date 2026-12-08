import type { ClientBaseRow, CommercialRow } from '@/lib/types';
import { claveCliente, esProspecto, normalizarZona } from '@/lib/clientes';
import { periodoAnioAnterior, sumarMeses } from '@/lib/ejercicio';

/**
 * ¿La cartera crece o se achica? Movimiento de clientes mes a mes, cobertura
 * de la base y venta por localidad. El mes lo decide `periodo` (fecha del
 * pedido), como en los comparativos, y los clientes se cruzan con la clave de
 * siempre (lib/clientes.ts).
 */

const deZona = (zona: string) => {
  const z = normalizarZona(zona);
  return (row: { zona: string }) => zona === '' || normalizarZona(row.zona) === z;
};

/** Clientes de la base que cuentan para la cobertura: activos, sin baja manual y que no sean prospectos. */
export function baseActivaSinProspectos(clientBase: ClientBaseRow[]): ClientBaseRow[] {
  return clientBase.filter((c) => c.activo && c.manualState !== 'inactivo' && !esProspecto(c.nroCliente));
}

function compradoresPorPeriodo(rows: CommercialRow[]): Map<string, Set<string>> {
  const mapa = new Map<string, Set<string>>();
  rows.forEach((row) => {
    if (!mapa.has(row.periodo)) mapa.set(row.periodo, new Set());
    mapa.get(row.periodo)!.add(claveCliente(row));
  });
  return mapa;
}

export type MovimientoMes = {
  periodo: string;
  compradores: number;
  /** Primera compra registrada en este mes. */
  nuevos: number;
  /** No compraron el mes anterior pero sí antes. */
  recuperados: number;
  /** Compraron el mes anterior y este no. */
  perdidos: number;
  /** Compraron este mes y el anterior. */
  continuan: number;
  /** Compradores de este mes menos los del anterior (= nuevos + recuperados − perdidos); null sin mes anterior cargado. */
  saldo: number | null;
  /** Primer mes con datos: todavía no se puede separar nuevos de recuperados. */
  sinMesAnterior: boolean;
};

/** Movimiento de cartera de cada período, para una zona ('' = todas). */
export function movimientoCartera(rows: CommercialRow[], periodos: string[], zona = ''): MovimientoMes[] {
  const primerPeriodo = rows.reduce((min, row) => (row.periodo && (min === '' || row.periodo < min) ? row.periodo : min), '');
  const filas = rows.filter(deZona(zona));
  const porPeriodo = compradoresPorPeriodo(filas);
  const primeraCompra = new Map<string, string>();
  filas.forEach((row) => {
    const clave = claveCliente(row);
    const actual = primeraCompra.get(clave);
    if (!actual || row.periodo < actual) primeraCompra.set(clave, row.periodo);
  });

  return periodos.map((periodo) => {
    const actuales = porPeriodo.get(periodo) ?? new Set<string>();
    const anterior = sumarMeses(periodo, -1);
    const sinMesAnterior = primerPeriodo === '' || anterior < primerPeriodo;
    if (sinMesAnterior) {
      return { periodo, compradores: actuales.size, nuevos: 0, recuperados: 0, perdidos: 0, continuan: 0, saldo: null, sinMesAnterior };
    }
    const previos = porPeriodo.get(anterior) ?? new Set<string>();
    let nuevos = 0;
    let recuperados = 0;
    let continuan = 0;
    actuales.forEach((clave) => {
      if (previos.has(clave)) continuan += 1;
      else if (primeraCompra.get(clave) === periodo) nuevos += 1;
      else recuperados += 1;
    });
    const perdidos = Array.from(previos).filter((clave) => !actuales.has(clave)).length;
    return { periodo, compradores: actuales.size, nuevos, recuperados, perdidos, continuan, saldo: actuales.size - previos.size, sinMesAnterior };
  });
}

export type CoberturaZona = {
  /** '' = total de todas las zonas pedidas. */
  zona: string;
  base: number;
  compradores: number;
  /** % de la base que compró en el mes; null sin base. */
  cobertura: number | null;
  /** La misma base en el mismo mes del año anterior; null sin ventas cargadas de ese mes. */
  coberturaAnterior: number | null;
};

/** Cobertura de cada zona en un período, más el total al final. */
export function coberturaPorZona(rows: CommercialRow[], clientBase: ClientBaseRow[], periodo: string, zonas: string[]): CoberturaZona[] {
  const porPeriodo = compradoresPorPeriodo(rows);
  const actuales = porPeriodo.get(periodo) ?? new Set<string>();
  const periodoAnterior = periodoAnioAnterior(periodo);
  const anteriores = porPeriodo.get(periodoAnterior);
  const activa = baseActivaSinProspectos(clientBase);

  const medir = (zona: string, clientes: ClientBaseRow[]): CoberturaZona => {
    const claves = clientes.map(claveCliente);
    const compradores = claves.filter((c) => actuales.has(c)).length;
    const compradoresAnterior = anteriores ? claves.filter((c) => anteriores.has(c)).length : 0;
    return {
      zona,
      base: claves.length,
      compradores,
      cobertura: claves.length ? (compradores / claves.length) * 100 : null,
      coberturaAnterior: anteriores && claves.length ? (compradoresAnterior / claves.length) * 100 : null,
    };
  };

  const normalizadas = zonas.map(normalizarZona);
  const filas = zonas.map((zona) => medir(zona, activa.filter(deZona(zona))));
  const total = medir('', activa.filter((c) => normalizadas.includes(normalizarZona(c.zona))));
  return [...filas, total];
}

/** Cobertura mes a mes de una zona ('' = todas), con el mismo mes del año anterior. */
export function coberturaMensual(rows: CommercialRow[], clientBase: ClientBaseRow[], periodos: string[], zona: string) {
  const activa = baseActivaSinProspectos(clientBase).filter(deZona(zona));
  const zonas = zona === '' ? Array.from(new Set(activa.map((c) => normalizarZona(c.zona)))) : [zona];
  return periodos.map((periodo) => {
    const filas = coberturaPorZona(rows, activa, periodo, zonas);
    const total = filas[filas.length - 1];
    return { periodo, cobertura: total.cobertura, coberturaAnterior: total.coberturaAnterior };
  });
}

export type FilaLocalidad = {
  localidad: string;
  provincia: string;
  /** Clientes de la base activa (sin prospectos) en la localidad. */
  clientes: number;
  /** De esos, cuántos compraron en los meses mirados. */
  compradores: number;
  cobertura: number | null;
  venta: number;
  ventaAnterior: number;
  variacion: number | null;
};

/**
 * Venta y cobertura por localidad de la base, en `periodos` contra los mismos
 * meses del año anterior. La venta de clientes que no están en la base (o no
 * tienen localidad) va aparte, en `ventaSinLocalidad`.
 */
export function ventasPorLocalidad(rows: CommercialRow[], clientBase: ClientBaseRow[], periodos: string[], zona = '') {
  const actuales = new Set(periodos);
  const anteriores = new Set(periodos.map(periodoAnioAnterior));
  const filtroZona = deZona(zona);
  const porClave = new Map(clientBase.map((c) => [claveCliente(c), c]));
  const activa = baseActivaSinProspectos(clientBase).filter(filtroZona);
  const grupos = new Map<string, FilaLocalidad & { claves: Set<string>; compradoresSet: Set<string> }>();
  const grupo = (c: ClientBaseRow) => {
    const localidad = c.localidad.trim();
    const clave = `${localidad.toUpperCase()}|${c.provincia.trim().toUpperCase()}`;
    if (!grupos.has(clave)) {
      grupos.set(clave, {
        localidad,
        provincia: c.provincia.trim(),
        clientes: 0,
        compradores: 0,
        cobertura: null,
        venta: 0,
        ventaAnterior: 0,
        variacion: null,
        claves: new Set(),
        compradoresSet: new Set(),
      });
    }
    return grupos.get(clave)!;
  };
  activa.forEach((c) => {
    if (c.localidad.trim()) grupo(c).claves.add(claveCliente(c));
  });

  let ventaSinLocalidad = 0;
  rows.filter(filtroZona).forEach((row) => {
    const enActual = actuales.has(row.periodo);
    if (!enActual && !anteriores.has(row.periodo)) return;
    const clave = claveCliente(row);
    const c = porClave.get(clave);
    if (!c || !c.localidad.trim()) {
      if (enActual) ventaSinLocalidad += row.importeNetoSinIva;
      return;
    }
    const g = grupo(c);
    if (enActual) {
      g.venta += row.importeNetoSinIva;
      g.compradoresSet.add(clave);
    } else g.ventaAnterior += row.importeNetoSinIva;
  });

  const filas: FilaLocalidad[] = Array.from(grupos.values())
    .map(({ claves, compradoresSet, ...g }) => {
      const compradores = Array.from(claves).filter((k) => compradoresSet.has(k)).length;
      return {
        ...g,
        clientes: claves.size,
        compradores,
        cobertura: claves.size ? (compradores / claves.size) * 100 : null,
        variacion: g.ventaAnterior > 0 ? ((g.venta - g.ventaAnterior) / g.ventaAnterior) * 100 : null,
      };
    })
    .sort((a, b) => b.venta - a.venta || a.localidad.localeCompare(b.localidad));
  return { filas, ventaSinLocalidad };
}
