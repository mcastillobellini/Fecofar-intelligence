'use client';

import { useMemo, useState } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';
import { Chip, ChipZona } from '@/components/ui/Chip';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { TablaGrilla, type Columna } from '@/components/ui/TablaGrilla';
import { Aviso, BotonCsv, FilaKpis, Kpi, Saldo, Tarjeta } from '@/components/control/piezas';
import { BALANCE_PROVISORIO, balanceComercial, type BalanceZona, type BimestreBalance, type MesBalance } from '@/lib/balance';
import { etiquetaPeriodo, mesCorto, periodosEjercicio } from '@/lib/ejercicio';
import { formatoEntero, formatoMillones, formatoPesos, formatoVariacion } from '@/lib/formato';
import { ventaPorZonaEnMes, zonasVisibles } from '@/lib/inicio';

function ChipBimestre({ b }: { b: BimestreBalance }) {
  const corto = `B${b.numero}`;
  if (b.cumplido === true) return <Chip tono="exito" title={`${b.nombre}: cumplido por ${formatoPesos(b.resultado)}`}>{corto} ✓</Chip>;
  if (b.cumplido === false) return <Chip tono="critico" title={`${b.nombre}: faltaron ${formatoPesos(-b.resultado)}`}>{corto} ✗</Chip>;
  return <Chip tono="atencion" title={`${b.nombre}: ${b.vendido > 0 ? 'en curso' : 'todavía no empezó'}`}>{corto} ·</Chip>;
}

/** Balance Comercial por zona (regla de Mauricio, con lo provisorio a la vista). */
export function BalanceComercial() {
  const { hoy, rows, objetivos, aumentos } = useDatos();
  const periodoHoy = hoy.slice(0, 7);
  const periodos = useMemo(() => periodosEjercicio(hoy), [hoy]);
  const zonas = useMemo(() => zonasVisibles(objetivos, hoy), [objetivos, hoy]);
  const [zonaDetalle, setZonaDetalle] = useState('');

  const balances = useMemo(() => {
    const ventas = new Map(periodos.filter((p) => p <= periodoHoy).map((p) => [p, ventaPorZonaEnMes(rows, p)]));
    return zonas.map((zona) =>
      balanceComercial(zona, periodos, periodoHoy, new Map(Array.from(ventas, ([p, m]) => [p, m.get(zona) ?? 0])), objetivos, aumentos),
    );
  }, [rows, zonas, periodos, periodoHoy, objetivos, aumentos]);

  const hayObjetivos = balances.some((b) => b.meses.some((m) => m.objetivo !== null));
  const detalle = balances.find((b) => b.zona === zonaDetalle) ?? balances[0];
  const total = (campo: 'deudaAcumulada' | 'deudaSinActualizar' | 'actualizacionTotal' | 'saldoFavorTotal') => balances.reduce((acc, b) => acc + b[campo], 0);
  const completos = balances.flatMap((b) => b.bimestres.filter((x) => x.cumplido !== null));
  const listas = Array.from(aumentos.entries()).sort(([a], [b]) => a.localeCompare(b));

  const columnasZonas: Columna<BalanceZona>[] = [
    { id: 'zona', titulo: 'Zona', ancho: '90px', celda: (b) => <b>Zona {b.zona}</b> },
    { id: 'meses', titulo: 'Meses sin cumplir', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (b) => formatoEntero(b.meses.filter((m) => m.deudaNueva > 0).length) },
    { id: 'sin', titulo: 'Deuda de los meses', ancho: 'minmax(0,1.2fr)', alinear: 'der', celda: (b) => formatoMillones(b.deudaSinActualizar) },
    { id: 'act', titulo: 'Actualización por lista', ancho: 'minmax(0,1.2fr)', alinear: 'der', celda: (b) => formatoMillones(b.actualizacionTotal) },
    { id: 'deuda', titulo: 'Deuda acumulada', ancho: 'minmax(0,1.2fr)', alinear: 'der', celda: (b) => <b className="text-critico-texto">{formatoMillones(b.deudaAcumulada)}</b> },
    { id: 'favor', titulo: 'Saldo a favor', ancho: 'minmax(0,1.1fr)', alinear: 'der', celda: (b) => formatoMillones(b.saldoFavorTotal) },
    { id: 'bim', titulo: 'Bimestres', ancho: 'minmax(340px,2.6fr)', alinear: 'der', celda: (b) => <span className="flex flex-wrap justify-end gap-1">{b.bimestres.map((x) => <ChipBimestre key={x.numero} b={x} />)}</span> },
  ];

  const columnasMeses: Columna<MesBalance>[] = [
    { id: 'mes', titulo: 'Mes', ancho: '130px', celda: (m) => <span>{etiquetaPeriodo(m.periodo)}{!m.cerrado && <span className="ml-1.5 text-xs text-tenue">en curso</span>}</span> },
    { id: 'obj', titulo: 'Objetivo', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (m) => (m.objetivo === null ? <span className="text-tenue">Sin objetivo</span> : formatoPesos(m.objetivo)) },
    { id: 'vend', titulo: 'Vendido', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (m) => formatoPesos(m.vendido) },
    { id: 'dif', titulo: 'Diferencia', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (m) => <Saldo valor={m.diferencia} formato={formatoPesos} /> },
    { id: 'aum', titulo: 'Subió la lista', ancho: '110px', alinear: 'der', celda: (m) => (m.aumentoLista > 0 ? formatoVariacion(m.aumentoLista * 100) : <span className="text-tenue">—</span>) },
    { id: 'act', titulo: 'Actualización', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (m) => (m.actualizacion > 0 ? formatoPesos(m.actualizacion) : <span className="text-tenue">—</span>) },
    { id: 'deuda', titulo: 'Deuda acumulada', ancho: 'minmax(0,1.1fr)', alinear: 'der', celda: (m) => <b>{formatoPesos(m.deudaAcumulada)}</b> },
  ];

  const porVenir = (b: BimestreBalance) => b.periodos[0] > periodoHoy;
  const columnasBimestres: Columna<BimestreBalance>[] = [
    { id: 'b', titulo: 'Bimestre', ancho: '130px', celda: (b) => b.nombre },
    { id: 'obj', titulo: 'Objetivo', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (b) => (b.objetivo > 0 ? formatoPesos(b.objetivo) : '—') },
    { id: 'vend', titulo: 'Vendido', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (b) => (porVenir(b) ? '—' : formatoPesos(b.vendido)) },
    { id: 'res', titulo: 'Resultado', ancho: 'minmax(0,1fr)', alinear: 'der', celda: (b) => (b.objetivo > 0 && !porVenir(b) ? <Saldo valor={b.resultado} formato={formatoPesos} /> : '—') },
    {
      id: 'est',
      titulo: 'Estado',
      ancho: '150px',
      alinear: 'der',
      celda: (b) =>
        b.cumplido === true ? <Chip tono="exito">Cumplido</Chip> : b.cumplido === false ? <Chip tono="critico">No cumplido</Chip> : <Chip tono="atencion">{b.completo ? 'Sin objetivo' : porVenir(b) ? 'Por venir' : 'En curso'}</Chip>,
    },
  ];

  if (!hayObjetivos) {
    return (
      <div className="a-subir rounded-3xl border border-linea bg-white">
        <EstadoVacio titulo="Sin objetivos cargados" texto="El Balance compara lo vendido con el objetivo de cada mes: cargá los objetivos en la primera pestaña." />
      </div>
    );
  }

  return (
    <>
      <Aviso tono="alto">
        <b>Reglas a confirmar con Mauricio.</b> La regla base es la suya: lo que no se cumple en el mes queda como deuda, se acumula y se actualiza cuando sube la lista; lo que se supera es saldo a favor, no se actualiza y solo cuenta para el bimestre. Lo
        provisorio: {BALANCE_PROVISORIO.bimestres} {BALANCE_PROVISORIO.actualizacion} {BALANCE_PROVISORIO.arrastre}
      </Aviso>

      <FilaKpis columnas={4}>
        <Kpi titulo="Deuda acumulada" valor={total('deudaAcumulada')} formato={formatoMillones} nota="Todas las zonas, con la actualización por lista" />
        <Kpi titulo="Deuda de los meses" valor={total('deudaSinActualizar')} formato={formatoMillones} nota="Lo que faltó en cada mes, sin actualizar" retraso={0.08} />
        <Kpi
          titulo="Actualización por lista"
          valor={total('actualizacionTotal')}
          formato={formatoMillones}
          nota={listas.length ? listas.map(([p, a]) => `${mesCorto(p)} ${formatoVariacion(a * 100)}`).join(' · ') : 'Con una sola lista cargada la deuda todavía no se actualiza'}
          retraso={0.16}
        />
        <Kpi titulo="Bimestres cumplidos" valor={completos.filter((b) => b.cumplido).length} formato={formatoEntero} nota={`de ${formatoEntero(completos.length)} bimestres cerrados con objetivo`} retraso={0.24} />
      </FilaKpis>

      <Tarjeta
        titulo="Balance por zona"
        bajada="La deuda se genera solo con meses cerrados y objetivo cargado; el mes en curso entra cuando cierra. Lo vendido es por fecha de carga, igual que en Objetivos."
        acciones={
          <BotonCsv
            nombre="balance-comercial.csv"
            filas={() =>
              balances.map((b) => ({
                Zona: b.zona,
                'Deuda de los meses': Math.round(b.deudaSinActualizar),
                'Actualización por lista': Math.round(b.actualizacionTotal),
                'Deuda acumulada': Math.round(b.deudaAcumulada),
                'Saldo a favor': Math.round(b.saldoFavorTotal),
                ...Object.fromEntries(b.bimestres.map((x) => [x.nombre, x.cumplido === null ? (x.periodos[0] > periodoHoy ? 'por venir' : 'en curso') : x.cumplido ? 'cumplido' : 'no cumplido'])),
              }))
            }
          />
        }
        sinRelleno
      >
        <TablaGrilla columnas={columnasZonas} filas={balances} clave={(b) => b.zona} etiqueta="Balance comercial por zona" alClicFila={(b) => setZonaDetalle(b.zona)} minimo={980} />
      </Tarjeta>

      {detalle && (
        <Tarjeta
          titulo={`Zona ${detalle.zona} · mes a mes`}
          bajada="Tocá una zona de la tabla de arriba o elegila acá."
          acciones={
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Zona del detalle">
              {balances.map((b) => (
                <ChipZona key={b.zona} zona={b.zona} activa={b.zona === detalle.zona} alElegir={() => setZonaDetalle(b.zona)} />
              ))}
            </div>
          }
          retraso={0.16}
          sinRelleno
        >
          <TablaGrilla columnas={columnasMeses} filas={detalle.meses} clave={(m) => m.periodo} etiqueta={`Balance mes a mes de la zona ${detalle.zona}`} minimo={900} />
          <div className="border-t border-linea">
            <TablaGrilla columnas={columnasBimestres} filas={detalle.bimestres} clave={(b) => String(b.numero)} etiqueta={`Resultado por bimestre de la zona ${detalle.zona}`} minimo={720} />
          </div>
        </Tarjeta>
      )}
    </>
  );
}
