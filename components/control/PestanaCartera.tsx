'use client';

import { useMemo } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { ChipPuntos } from '@/components/reportes/piezas';
import { coberturaMensual, coberturaPorZona, movimientoCartera, type CoberturaZona, type MovimientoMes } from '@/lib/cartera';
import { etiquetaPeriodo, mesCorto } from '@/lib/ejercicio';
import { formatoEntero, formatoPorcentaje } from '@/lib/formato';
import { paleta, tonos } from '@/lib/paleta';
import { Aviso, BarraPorcentaje, BotonCsv, FilaKpis, Kpi, Saldo, Tarjeta } from './piezas';
import { nombreZona, type ContextoControl } from './modelo';

type FilaMes = MovimientoMes & { cobertura: number | null; coberturaAnterior: number | null };

/** Barras hacia arriba (nuevos + volvieron) y hacia abajo (dejaron de comprar) por mes. */
function GraficoMovimiento({ meses, periodoHoy }: { meses: FilaMes[]; periodoHoy: string }) {
  const tope = Math.max(1, ...meses.map((m) => Math.max(m.nuevos + m.recuperados, m.perdidos)));
  const alto = 110;
  const h = (v: number) => `${(v / tope) * alto}px`;
  return (
    <div className="flex flex-col gap-2" aria-hidden="true">
      <div className="flex gap-3.5 text-[13px] text-marino-medio">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px]" style={{ background: paleta.azul }} />Nuevos</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px]" style={{ background: paleta.celeste }} />Volvieron</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px]" style={{ background: tonos.critico.solido }} />Dejaron de comprar</span>
      </div>
      <div className="flex gap-2.5">
        {meses.map((m, i) => (
          <div key={m.periodo} className="flex flex-1 flex-col items-center" title={`${etiquetaPeriodo(m.periodo)}: ${m.nuevos} nuevos, ${m.recuperados} volvieron, ${m.perdidos} dejaron de comprar`}>
            <div className="flex w-full flex-col items-center justify-end" style={{ height: alto }}>
              <span className="mb-1 text-xs font-bold tabular-nums" style={{ color: tonos[(m.saldo ?? 0) >= 0 ? 'exito' : 'critico'].texto }}>
                {m.saldo === null ? '' : `${m.saldo > 0 ? '+' : m.saldo < 0 ? '−' : ''}${Math.abs(m.saldo)}`}
              </span>
              <span className="a-crecerY w-[55%] rounded-t-md" style={{ height: h(m.recuperados), background: paleta.celeste, animationDelay: `${0.2 + i * 0.03}s` }} />
              <span className="a-crecerY w-[55%]" style={{ height: h(m.nuevos), background: paleta.azul, animationDelay: `${0.22 + i * 0.03}s` }} />
            </div>
            <div className="w-full border-t border-marino-medio" />
            <div className="flex w-full flex-col items-center" style={{ height: alto }}>
              <span className="w-[55%] rounded-b-md" style={{ height: h(m.perdidos), background: tonos.critico.solido, opacity: m.periodo === periodoHoy ? 0.45 : 1 }} />
            </div>
            <span className="mt-1 text-xs text-tenue">{mesCorto(m.periodo)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PestanaCartera({ ctx }: { ctx: ContextoControl }) {
  const { rows, clientBase } = useDatos();
  const meses = useMemo((): FilaMes[] => {
    const movimiento = movimientoCartera(rows, ctx.transcurridos, ctx.zona);
    const cobertura = coberturaMensual(rows, clientBase, ctx.transcurridos, ctx.zona);
    return movimiento.map((m, i) => ({ ...m, cobertura: cobertura[i].cobertura, coberturaAnterior: cobertura[i].coberturaAnterior }));
  }, [rows, clientBase, ctx.transcurridos, ctx.zona]);
  const porZona = useMemo(() => coberturaPorZona(rows, clientBase, ctx.cerrado, ctx.zonas), [rows, clientBase, ctx.cerrado, ctx.zonas]);

  const ultimo = meses.find((m) => m.periodo === ctx.cerrado);
  const nombreCerrado = etiquetaPeriodo(ctx.cerrado).toLowerCase();

  const columnasMeses: Columna<FilaMes>[] = [
    { id: 'mes', titulo: 'Mes', ancho: '150px', celda: (m) => <span>{etiquetaPeriodo(m.periodo)}{m.periodo === ctx.periodoHoy && <span className="ml-1.5 text-xs text-tenue">en curso</span>}</span> },
    { id: 'comp', titulo: 'Compraron', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (m) => formatoEntero(m.compradores) },
    { id: 'nue', titulo: 'Nuevos', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (m) => (m.sinMesAnterior ? '—' : formatoEntero(m.nuevos)) },
    { id: 'vol', titulo: 'Volvieron', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (m) => (m.sinMesAnterior ? '—' : formatoEntero(m.recuperados)) },
    { id: 'per', titulo: 'Dejaron de comprar', ancho: 'minmax(0,1.2fr)', alinear: 'der', celda: (m) => (m.sinMesAnterior ? '—' : formatoEntero(m.perdidos)) },
    { id: 'sal', titulo: 'Saldo', ancho: 'minmax(0,.8fr)', alinear: 'der', celda: (m) => <Saldo valor={m.saldo} formato={formatoEntero} /> },
    { id: 'cob', titulo: 'Cobertura', ancho: 'minmax(150px,1.3fr)', alinear: 'der', celda: (m) => <BarraPorcentaje valor={m.cobertura} ancho={60} /> },
    { id: 'ant', titulo: 'Año anterior', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (m) => (m.coberturaAnterior === null ? '—' : formatoPorcentaje(m.coberturaAnterior, 0)) },
  ];

  const columnasZonas: Columna<CoberturaZona>[] = [
    { id: 'zona', titulo: 'Zona', ancho: '110px', celda: (c) => <b>{c.zona ? `Zona ${c.zona}` : 'Total'}</b> },
    { id: 'base', titulo: 'Base activa', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (c) => formatoEntero(c.base) },
    { id: 'comp', titulo: 'Compraron', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (c) => formatoEntero(c.compradores) },
    { id: 'cob', titulo: 'Cobertura', ancho: 'minmax(170px,1.5fr)', alinear: 'der', celda: (c) => <BarraPorcentaje valor={c.cobertura} /> },
    { id: 'ant', titulo: 'Mismo mes año anterior', ancho: 'minmax(0,1.2fr)', alinear: 'der', celda: (c) => (c.coberturaAnterior === null ? '—' : formatoPorcentaje(c.coberturaAnterior, 0)) },
    { id: 'dif', titulo: 'Diferencia', ancho: '140px', alinear: 'der', celda: (c) => <ChipPuntos valor={c.cobertura !== null && c.coberturaAnterior !== null ? c.cobertura - c.coberturaAnterior : null} /> },
  ];

  if (!meses.some((m) => m.compradores > 0)) {
    return (
      <div className="a-subir rounded-3xl border border-linea bg-white">
        <EstadoVacio titulo={`Sin compras en ${nombreZona(ctx.zona)} este ejercicio`} />
      </div>
    );
  }

  return (
    <>
      {ultimo && (
        <FilaKpis columnas={5}>
          <Kpi titulo={`Compraron en ${mesCorto(ctx.cerrado)}`} valor={ultimo.compradores} formato={formatoEntero} nota={nombreZona(ctx.zona)} />
          <Kpi titulo="Nuevos" valor={ultimo.sinMesAnterior ? null : ultimo.nuevos} formato={formatoEntero} nota="Primera compra registrada" retraso={0.06} />
          <Kpi titulo="Volvieron" valor={ultimo.sinMesAnterior ? null : ultimo.recuperados} formato={formatoEntero} nota="No compraron el mes anterior" retraso={0.12} />
          <Kpi titulo="Dejaron de comprar" valor={ultimo.sinMesAnterior ? null : ultimo.perdidos} formato={formatoEntero} nota="Compraron el mes anterior y este no" retraso={0.18} />
          <Kpi titulo="Saldo" valor={ultimo.saldo} formato={(v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatoEntero(Math.abs(v))}`} nota="Nuevos + volvieron − dejaron" retraso={0.24} />
        </FilaKpis>
      )}

      <Tarjeta
        titulo={`Movimiento de cartera · ${nombreZona(ctx.zona)}`}
        bajada={`Cada mes: quién compró por primera vez, quién volvió y quién dejó de comprar respecto del mes anterior. ${etiquetaPeriodo(ctx.periodoHoy)} todavía no terminó: los que faltan pueden comprar en lo que queda del mes.`}
        acciones={
          <BotonCsv
            nombre={`cartera-${ctx.zona || 'todas'}.csv`}
            filas={() =>
              meses.map((m) => ({
                Mes: etiquetaPeriodo(m.periodo),
                Compraron: m.compradores,
                Nuevos: m.sinMesAnterior ? '-' : m.nuevos,
                Volvieron: m.sinMesAnterior ? '-' : m.recuperados,
                'Dejaron de comprar': m.sinMesAnterior ? '-' : m.perdidos,
                Saldo: m.saldo ?? '-',
                'Cobertura %': m.cobertura === null ? '-' : Number(m.cobertura.toFixed(1)),
              }))
            }
          />
        }
      >
        <GraficoMovimiento meses={meses} periodoHoy={ctx.periodoHoy} />
      </Tarjeta>

      <Tarjeta titulo="Mes a mes" retraso={0.14} sinRelleno>
        <TablaGrilla columnas={columnasMeses} filas={meses} clave={(m) => m.periodo} etiqueta="Movimiento de cartera mes a mes" minimo={980} />
      </Tarjeta>

      <Tarjeta
        titulo={`Cobertura por zona · ${nombreCerrado}`}
        bajada="Qué parte de la base activa compró en el último mes cerrado. La base activa no cuenta bajas manuales, clientes marcados inactivos ni prospectos «ALTA». El año anterior se mide con la base de hoy."
        retraso={0.18}
        acciones={
          <BotonCsv
            nombre={`cobertura-${ctx.cerrado}.csv`}
            filas={() =>
              porZona.map((c) => ({
                Zona: c.zona || 'Total',
                'Base activa': c.base,
                Compraron: c.compradores,
                'Cobertura %': c.cobertura === null ? '-' : Number(c.cobertura.toFixed(1)),
                'Año anterior %': c.coberturaAnterior === null ? '-' : Number(c.coberturaAnterior.toFixed(1)),
              }))
            }
          />
        }
        sinRelleno
      >
        {clientBase.length === 0 ? (
          <div className="px-[22px] pb-5">
            <Aviso>Cargá la base de clientes para medir la cobertura.</Aviso>
          </div>
        ) : (
          <TablaGrilla columnas={columnasZonas} filas={porZona} clave={(c) => c.zona || 'total'} etiqueta="Cobertura por zona" claseFila={(c) => (c.zona === '' ? 'bg-fondo' : '')} minimo={860} />
        )}
      </Tarjeta>
    </>
  );
}
