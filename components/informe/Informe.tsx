'use client';

import { useMemo, useState } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { useAbrirCarga } from '@/components/cargas/ControladorCargas';
import { Boton } from '@/components/ui/Boton';
import { Chip } from '@/components/ui/Chip';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { ChipVariacion } from '@/components/reportes/piezas';
import { Aviso, BarraPorcentaje, FilaKpis, Kpi, Saldo, Tarjeta } from '@/components/control/piezas';
import { BALANCE_PROVISORIO } from '@/lib/balance';
import { ZONAS, etiquetaPeriodo, fechaLarga, ordenarZonas, periodoAnioAnterior, sumarMeses } from '@/lib/ejercicio';
import { descargarExcel } from '@/lib/exportar';
import { formatoEntero, formatoMillones, formatoPorcentaje } from '@/lib/formato';
import { informeMes, type ZonaInforme } from '@/lib/informe';
import type { Alerta, NivelAlerta } from '@/lib/inicio';
import { paleta, type Tono } from '@/lib/paleta';

const NIVELES: Record<NivelAlerta, { etiqueta: string; tono: Tono; orden: number }> = {
  critico: { etiqueta: 'Crítica', tono: 'critico', orden: 0 },
  caida: { etiqueta: 'Caída', tono: 'critico', orden: 1 },
  alto: { etiqueta: 'Alta', tono: 'alto', orden: 2 },
  atencion: { etiqueta: 'Atención', tono: 'atencion', orden: 3 },
};

const opcional = (v: number | null, decimales = 1) => (v === null ? '-' : Number(v.toFixed(decimales)));
const variacionTexto = (v: number) => `${v >= 0 ? 'subió' : 'bajó'} un ${formatoPorcentaje(Math.abs(v), 1)}`;

function IconoImprimir() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v6H7z" />
    </svg>
  );
}

function IconoExcel() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v11M7 10l5 5 5-5M5 19h14" />
    </svg>
  );
}

/** Informe de cierre de un mes, para imprimir o mandar por correo a Dirección. */
export function Informe() {
  const { hoy, rows, clientBase, objetivos, aumentos, grupos, alertas } = useDatos();
  const abrirCarga = useAbrirCarga();
  const periodoHoy = hoy ? hoy.slice(0, 7) : '';
  const cerrados = useMemo(() => (periodoHoy ? Array.from({ length: 12 }, (_, i) => sumarMeses(periodoHoy, -1 - i)) : []), [periodoHoy]);
  const [elegido, setElegido] = useState('');
  const periodo = elegido || cerrados[0] || '';
  const zonas = useMemo(() => Array.from(new Set([...ZONAS, ...rows.map((r) => r.zona).filter(Boolean)])).sort(ordenarZonas), [rows]);

  const informe = useMemo(
    () => (periodo ? informeMes({ rows, clientBase, objetivos, aumentos, grupos, zonas, periodo }) : null),
    [rows, clientBase, objetivos, aumentos, grupos, zonas, periodo],
  );
  const principales = useMemo(() => [...alertas].sort((a, b) => NIVELES[a.nivel].orden - NIVELES[b.nivel].orden).slice(0, 12), [alertas]);

  if (!hoy || !informe) return null;
  const mes = etiquetaPeriodo(periodo);
  const mesAnterior = etiquetaPeriodo(periodoAnioAnterior(periodo));
  const zonasConVenta = informe.zonas.filter((z) => z.vendido > 0 || (z.objetivo ?? 0) > 0);
  const conDeuda = informe.zonas.filter((z) => z.deuda > 0).sort((a, b) => b.deuda - a.deuda);
  const c = informe.cartera;

  const lecturas = [
    informe.venta.variacion === null
      ? `La venta de ${mes.toLowerCase()} fue de ${formatoMillones(informe.venta.actual)}. No hay datos de ${mesAnterior.toLowerCase()} para comparar.`
      : `La venta de ${mes.toLowerCase()} fue de ${formatoMillones(informe.venta.actual)}: ${variacionTexto(informe.venta.variacion)} contra ${mesAnterior.toLowerCase()}.${informe.unidades.variacion === null ? '' : ` En unidades, que no tienen inflación, ${variacionTexto(informe.unidades.variacion)}.`}`,
    informe.cumplimientoTotal !== null
      ? `Las zonas con objetivo cumplieron el ${formatoPorcentaje(informe.cumplimientoTotal, 0)}: ${formatoMillones(informe.vendidoConObjetivo)} de ${formatoMillones(informe.objetivoTotal)}.`
      : 'No hay objetivos cargados para este mes.',
    c.sinMesAnterior
      ? `Compraron ${formatoEntero(c.compradores)} clientes.`
      : `Compraron ${formatoEntero(c.compradores)} clientes: ${formatoEntero(c.nuevos)} nuevos, ${formatoEntero(c.recuperados)} que volvieron y ${formatoEntero(c.perdidos)} que dejaron de comprar respecto del mes anterior.`,
    informe.top10 !== null ? `Los 10 primeros clientes hicieron el ${formatoPorcentaje(informe.top10, 0)} de la venta; ${formatoEntero(informe.clientesParaOchenta)} clientes hacen el 80 %.` : '',
    conDeuda.length ? `Deuda del Balance comercial al cierre: ${conDeuda.map((z) => `zona ${z.zona} ${formatoMillones(z.deuda)}`).join(', ')}.` : '',
  ].filter(Boolean);

  const columnasZonas: Columna<ZonaInforme>[] = [
    { id: 'zona', titulo: 'Zona', ancho: '80px', celda: (z) => <b>Zona {z.zona}</b> },
    { id: 'vend', titulo: 'Vendido', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (z) => formatoMillones(z.vendido) },
    { id: 'obj', titulo: 'Objetivo', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (z) => (z.objetivo ? formatoMillones(z.objetivo) : '—') },
    { id: 'cump', titulo: 'Cumplimiento', ancho: 'minmax(140px,1.3fr)', alinear: 'der', celda: (z) => <BarraPorcentaje valor={z.cumplimiento} tono={z.cumplimiento !== null && z.cumplimiento >= 100 ? 'exito' : 'info'} ancho={56} /> },
    { id: 'var', titulo: 'Contra año ant.', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (z) => <ChipVariacion valor={z.variacion} sinDato="—" /> },
    { id: 'uni', titulo: 'En unidades', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (z) => <ChipVariacion valor={z.variacionUnidades} sinDato="—" /> },
    { id: 'cob', titulo: 'Cobertura', ancho: 'minmax(0,.9fr)', alinear: 'der', celda: (z) => (z.cobertura === null ? '—' : formatoPorcentaje(z.cobertura, 0)) },
    { id: 'cart', titulo: 'Cartera', ancho: 'minmax(0,.8fr)', alinear: 'der', celda: (z) => <Saldo valor={z.saldoCartera} formato={formatoEntero} /> },
    { id: 'deuda', titulo: 'Deuda Balance', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (z) => (z.deuda > 0 ? <b className="text-critico-texto">{formatoMillones(z.deuda)}</b> : '—') },
  ];

  const columnasClientes: Columna<(typeof informe.topClientes)[number]>[] = [
    { id: 'pos', titulo: '#', ancho: '40px', alinear: 'der', celda: (_, i) => <span className="text-tenue">{i + 1}</span> },
    { id: 'cli', titulo: 'Cliente', ancho: 'minmax(0,2.4fr)', celda: (f) => <span className="truncate"><b>{f.razonSocial || 'Sin nombre'}</b> <span className="text-xs text-tenue">· N.º {f.nroCliente} · zona {f.zona}</span></span> },
    { id: 'venta', titulo: 'Venta', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => formatoMillones(f.venta) },
    { id: 'part', titulo: '% de la venta', ancho: 'minmax(0,.9fr)', alinear: 'der', celda: (f) => formatoPorcentaje(f.participacion, 1) },
    { id: 'var', titulo: 'Contra año ant.', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (f) => <ChipVariacion valor={f.variacion} sinDato={f.ventaAnterior > 0 ? '—' : 'Nuevo'} /> },
  ];

  const columnasAlertas: Columna<Alerta>[] = [
    { id: 'nivel', titulo: 'Nivel', ancho: '110px', celda: (a) => <Chip tono={NIVELES[a.nivel].tono} punto>{NIVELES[a.nivel].etiqueta}</Chip> },
    { id: 'tit', titulo: 'Cliente', ancho: 'minmax(0,1.4fr)', celda: (a) => <b className="truncate">{a.titulo}</b> },
    { id: 'det', titulo: 'Detalle', ancho: 'minmax(0,2fr)', celda: (a) => <span className="text-[13px] leading-snug text-tenue">{a.detalle}</span> },
    { id: 'zona', titulo: 'Zona', ancho: '70px', celda: (a) => a.zona ?? '—' },
  ];

  const descargar = () =>
    descargarExcel(`informe-${periodo}.xlsx`, [
      {
        nombre: 'Resumen',
        filas: [
          { Concepto: 'Mes', Valor: mes },
          { Concepto: 'Venta neta', Valor: Math.round(informe.venta.actual) },
          { Concepto: `Venta ${mesAnterior}`, Valor: Math.round(informe.venta.anterior) },
          { Concepto: 'Variación venta %', Valor: opcional(informe.venta.variacion) },
          { Concepto: 'Unidades', Valor: informe.unidades.actual },
          { Concepto: `Unidades ${mesAnterior}`, Valor: informe.unidades.anterior },
          { Concepto: 'Variación unidades %', Valor: opcional(informe.unidades.variacion) },
          { Concepto: 'Objetivo de las zonas con objetivo', Valor: Math.round(informe.objetivoTotal) },
          { Concepto: 'Vendido en esas zonas (fecha de carga)', Valor: Math.round(informe.vendidoConObjetivo) },
          { Concepto: 'Cumplimiento %', Valor: opcional(informe.cumplimientoTotal) },
          { Concepto: 'Clientes con compra', Valor: informe.clientesConCompra },
          { Concepto: 'Top 10 clientes % de la venta', Valor: opcional(informe.top10) },
          { Concepto: 'Clientes para el 80 % de la venta', Valor: informe.clientesParaOchenta },
          ...lecturas.map((texto, i) => ({ Concepto: `Lectura ${i + 1}`, Valor: texto })),
        ],
      },
      {
        nombre: 'Zonas',
        filas: informe.zonas.map((z) => ({
          Zona: z.zona,
          Vendido: Math.round(z.vendido),
          Objetivo: z.objetivo === null ? '-' : Math.round(z.objetivo),
          'Cumplimiento %': opcional(z.cumplimiento),
          'Variación %': opcional(z.variacion),
          'Variación unidades %': opcional(z.variacionUnidades),
          'Cobertura %': opcional(z.cobertura),
          'Saldo de cartera': z.saldoCartera ?? '-',
          'Deuda Balance': Math.round(z.deuda),
        })),
      },
      {
        nombre: 'Cartera',
        filas: [
          {
            Compraron: c.compradores,
            Nuevos: c.sinMesAnterior ? '-' : c.nuevos,
            Volvieron: c.sinMesAnterior ? '-' : c.recuperados,
            'Dejaron de comprar': c.sinMesAnterior ? '-' : c.perdidos,
            Saldo: c.saldo ?? '-',
          },
        ],
      },
      { nombre: 'Líneas', filas: informe.lineas.map((l) => ({ Línea: l.linea, Venta: Math.round(l.venta), '% de la venta': Number(l.participacion.toFixed(2)) })) },
      {
        nombre: 'Clientes',
        filas: informe.topClientes.map((f, i) => ({
          Posición: i + 1,
          'N.º cliente': f.nroCliente,
          Cliente: f.razonSocial,
          Zona: f.zona,
          Venta: Math.round(f.venta),
          '% de la venta': Number(f.participacion.toFixed(2)),
          'Variación %': opcional(f.variacion),
        })),
      },
      {
        nombre: 'Balance',
        filas: [
          ...informe.zonas.map((z) => ({ Zona: z.zona, 'Deuda acumulada al cierre': Math.round(z.deuda), Nota: '' })),
          { Zona: '', 'Deuda acumulada al cierre': null, Nota: `Reglas provisorias: ${BALANCE_PROVISORIO.bimestres} ${BALANCE_PROVISORIO.actualizacion} ${BALANCE_PROVISORIO.arrastre}` },
        ],
      },
      { nombre: 'Alertas', filas: principales.map((a) => ({ Nivel: NIVELES[a.nivel].etiqueta, Cliente: a.titulo, Detalle: a.detalle, Zona: a.zona ?? '-' })) },
    ]);

  return (
    <>
      <div className="no-imprimir a-subir flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="m-0 text-[13px] text-tenue">Para mandar a Dirección o imprimir</p>
          <h1 className="m-0 mt-1 font-serif text-[32px] font-semibold leading-tight">Informe del mes</h1>
        </div>
        <div className="flex flex-wrap items-end gap-2.5">
          <label className="etq">
            Mes
            <select className="campo normal-case tracking-normal" value={periodo} onChange={(e) => setElegido(e.target.value)}>
              {cerrados.map((p) => (
                <option key={p} value={p}>
                  {etiquetaPeriodo(p)}
                </option>
              ))}
            </select>
          </label>
          <Boton variante="secundario" icono={<IconoExcel />} onClick={descargar} disabled={!rows.length}>
            Descargar Excel
          </Boton>
          <Boton icono={<IconoImprimir />} onClick={() => window.print()} disabled={!rows.length}>
            Imprimir o guardar PDF
          </Boton>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="a-subir rounded-3xl border border-linea bg-white">
          <EstadoVacio titulo="Todavía no hay ventas cargadas" texto="Cargá el parte diario y el consumo histórico para armar el informe." accion={<Boton onClick={() => abrirCarga('parte')}>Cargar parte diario</Boton>} />
        </div>
      ) : (
        <article className="informe flex flex-col gap-5">
          <header className="a-subir flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-marino p-[26px] text-white" style={{ animationDelay: '.06s' }}>
            <div className="flex items-center gap-3">
              <svg width="42" height="42" viewBox="0 0 38 38" aria-hidden="true" className="flex-none">
                <rect width="38" height="38" rx="11" fill="#ffffff" />
                <path d="M19 10v18M10 19h18" stroke={paleta.azul} strokeWidth="4.5" strokeLinecap="round" />
              </svg>
              <div className="leading-tight">
                <p className="m-0 text-xs font-bold uppercase tracking-[.16em] text-celeste-texto">FECOFAR · Informe comercial</p>
                <h2 className="m-0 mt-1 font-serif text-[28px] font-semibold">{mes}</h2>
              </div>
            </div>
            <p className="m-0 text-[13px] text-sobremarino">Emitido el {fechaLarga(hoy)}</p>
          </header>

          <Tarjeta titulo="En pocas palabras" retraso={0.1}>
            <ul className="m-0 flex list-disc flex-col gap-2 pl-5 text-[15px] leading-relaxed">
              {lecturas.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </Tarjeta>

          <FilaKpis columnas={4}>
            <Kpi titulo="Venta neta" valor={informe.venta.actual} formato={formatoMillones} nota={informe.venta.anterior > 0 ? `contra ${formatoMillones(informe.venta.anterior)} en ${mesAnterior.toLowerCase()}` : `sin datos de ${mesAnterior.toLowerCase()}`} extra={<ChipVariacion valor={informe.venta.variacion} className="self-start" />} />
            <Kpi titulo="Unidades" valor={informe.unidades.actual} formato={formatoEntero} nota={informe.unidades.anterior > 0 ? `contra ${formatoEntero(informe.unidades.anterior)} en ${mesAnterior.toLowerCase()}` : `sin datos de ${mesAnterior.toLowerCase()}`} extra={<ChipVariacion valor={informe.unidades.variacion} className="self-start" />} retraso={0.06} />
            <Kpi titulo="Cumplimiento" valor={informe.cumplimientoTotal} formato={(v) => formatoPorcentaje(v, 0)} nota="zonas con objetivo, por fecha de carga" retraso={0.12} />
            <Kpi titulo="Clientes con compra" valor={informe.clientesConCompra} formato={formatoEntero} nota={c.saldo === null ? undefined : `saldo de cartera ${c.saldo > 0 ? '+' : ''}${formatoEntero(c.saldo)}`} retraso={0.18} />
          </FilaKpis>

          <Tarjeta titulo="Zonas" bajada={`Vendido y objetivo por fecha de carga (como en Objetivos); variación y cobertura por fecha del pedido, contra ${mesAnterior.toLowerCase()}.`} retraso={0.14} sinRelleno>
            <TablaGrilla columnas={columnasZonas} filas={zonasConVenta} clave={(z) => z.zona} etiqueta="Resultado por zona" minimo={1000} />
          </Tarjeta>

          {conDeuda.length > 0 && (
            <Aviso tono="alto">
              La deuda del Balance comercial se calcula con reglas provisorias, a confirmar: {BALANCE_PROVISORIO.bimestres} {BALANCE_PROVISORIO.actualizacion}
            </Aviso>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <Tarjeta titulo="Líneas que más venden" retraso={0.18}>
              {informe.lineas.length === 0 ? (
                <p className="m-0 text-[13px] text-tenue">Cargá la lista de precios para ver las líneas.</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                  {informe.lineas.slice(0, 8).map((l) => (
                    <li key={l.linea} className="flex flex-col gap-1">
                      <span className="flex justify-between gap-3 text-[13px]">
                        <span className="truncate font-semibold">{l.linea}</span>
                        <span className="tabular-nums text-tenue">
                          {formatoMillones(l.venta)} · {formatoPorcentaje(l.participacion, 1)}
                        </span>
                      </span>
                      <span className="h-2 overflow-hidden rounded-full bg-neutro">
                        <span className="block h-full rounded-full bg-azul" style={{ width: `${Math.min(100, (l.participacion / Math.max(1, informe.lineas[0].participacion)) * 100)}%` }} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Tarjeta>
            <Tarjeta titulo="Movimiento de cartera" bajada="Respecto del mes anterior." retraso={0.2}>
              <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                {[
                  ['Compraron', c.compradores],
                  ['Nuevos', c.sinMesAnterior ? null : c.nuevos],
                  ['Volvieron', c.sinMesAnterior ? null : c.recuperados],
                  ['Dejaron de comprar', c.sinMesAnterior ? null : c.perdidos],
                ].map(([t, v]) => (
                  <div key={t as string} className="flex items-baseline justify-between border-b border-neutro pb-2">
                    <dt className="text-tenue">{t}</dt>
                    <dd className="m-0 font-serif text-xl font-semibold tabular-nums">{v === null ? '—' : formatoEntero(v as number)}</dd>
                  </div>
                ))}
                <div className="col-span-2 flex items-baseline justify-between">
                  <dt className="font-bold">Saldo</dt>
                  <dd className="m-0 text-lg">
                    <Saldo valor={c.saldo} formato={formatoEntero} />
                  </dd>
                </div>
              </dl>
            </Tarjeta>
          </div>

          <Tarjeta titulo="Los 10 clientes que más compraron" retraso={0.22} sinRelleno>
            <TablaGrilla columnas={columnasClientes} filas={informe.topClientes} clave={(f) => f.clave} etiqueta="Clientes que más compraron" minimo={760} />
          </Tarjeta>

          <Tarjeta titulo="Alertas para atender" bajada="Las vigentes hoy, de mayor a menor gravedad (no dependen del mes elegido)." retraso={0.24} sinRelleno>
            <TablaGrilla
              columnas={columnasAlertas}
              filas={principales}
              clave={(a) => a.id}
              etiqueta="Alertas principales"
              vacio={<EstadoVacio titulo="Sin alertas" compacto />}
              minimo={820}
            />
          </Tarjeta>
        </article>
      )}
    </>
  );
}
