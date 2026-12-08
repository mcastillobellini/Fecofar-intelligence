import type { CommercialRow } from '@/lib/types';
import { claveCliente, normalizarZona } from '@/lib/clientes';
import { dayKey } from '@/lib/utils';

/**
 * Pedidos y cuenta de droguería. Solo el parte diario trae el pedido
 * completo (una hoja "PEDIDO n" = un pedido); el consumo histórico viene
 * sumado por mes. Por eso esto existe desde el primer parte diario cargado y
 * no tiene contra qué compararse del ejercicio anterior.
 *
 * El 7 % de droguería no viene en el archivo: la app lo calcula cuando el
 * pedido trae número de cuenta de droguería.
 */

export type ResumenPedidos = {
  /** '' = total. */
  zona: string;
  pedidos: number;
  venta: number;
  ticket: number;
  renglonesPorPedido: number;
  unidadesPorPedido: number;
  /** % de pedidos con cuenta de droguería. */
  conCuenta: number;
  descuento: number;
  clientes: number;
};

type Acumulado = { pedidos: Map<string, boolean>; venta: number; renglones: number; unidades: number; descuento: number; clientes: Set<string> };

const nuevo = (): Acumulado => ({ pedidos: new Map(), venta: 0, renglones: 0, unidades: 0, descuento: 0, clientes: new Set() });

function resumir(zona: string, a: Acumulado): ResumenPedidos {
  const pedidos = a.pedidos.size;
  const conCuenta = Array.from(a.pedidos.values()).filter(Boolean).length;
  return {
    zona,
    pedidos,
    venta: a.venta,
    ticket: pedidos ? a.venta / pedidos : 0,
    renglonesPorPedido: pedidos ? a.renglones / pedidos : 0,
    unidadesPorPedido: pedidos ? a.unidades / pedidos : 0,
    conCuenta: pedidos ? (conCuenta / pedidos) * 100 : 0,
    descuento: a.descuento,
    clientes: a.clientes.size,
  };
}

/** Pedidos de cada zona de `zonas` (más el total al final) en `periodos`; null = todo lo cargado. */
export function resumenPedidos(rows: CommercialRow[], periodos: string[] | null, zonas: string[]) {
  const partes = rows.filter((row) => row.origen !== 'consumo_historico');
  const ventana = periodos ? new Set(periodos) : null;
  const porZona = new Map(zonas.map((z) => [normalizarZona(z), nuevo()]));
  const total = nuevo();
  let desde: string | null = null;
  let hasta: string | null = null;

  partes.forEach((row) => {
    const dia = dayKey(row.operationDate);
    if (dia && (!desde || dia < desde)) desde = dia;
    if (dia && (!hasta || dia > hasta)) hasta = dia;
    if (ventana && !ventana.has(row.periodo)) return;
    const pedido = `${row.fileHash}|${row.sourceFile}|${row.pedidoSheet}`;
    const zona = porZona.get(normalizarZona(row.zona));
    [zona, total].forEach((a) => {
      if (!a) return;
      a.pedidos.set(pedido, (a.pedidos.get(pedido) ?? false) || Boolean(row.nroCtaDrog?.trim()));
      a.venta += row.importeNetoSinIva;
      a.renglones += 1;
      a.unidades += Math.max(0, row.fac);
      a.descuento += row.descuentoDrogueria7;
      a.clientes.add(claveCliente(row));
    });
  });

  return {
    desde: desde as string | null,
    hasta: hasta as string | null,
    filas: [...zonas.map((z) => resumir(z, porZona.get(normalizarZona(z))!)), resumir('', total)],
  };
}
