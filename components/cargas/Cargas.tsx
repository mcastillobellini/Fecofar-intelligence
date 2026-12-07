'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { CalendarDays, FileSpreadsheet, History, Tags } from 'lucide-react';
import { useDatos, type TipoCarga } from '@/components/datos/DatosComerciales';
import { Encabezado } from '@/components/shell/Encabezado';
import { ArranqueSinDatos } from '@/components/inicio/Inicio';
import { zonasPorArchivo } from '@/components/inicio/PanelesInicio';
import { Boton } from '@/components/ui/Boton';
import { Numero } from '@/components/ui/Numero';
import { useToast } from '@/components/ui/Toast';
import { ZONAS, fechaCorta, fechaLarga } from '@/lib/ejercicio';
import { ZONA_HORARIA } from '@/lib/fechas';
import { formatoEntero, formatoMillones, formatoPesos } from '@/lib/formato';
import { dayKey } from '@/lib/utils';
import { useAbrirCarga } from './ControladorCargas';
import { GraficoDiario } from './GraficoDiario';
import { HistorialCargas } from './HistorialCargas';
import { diasDelMes, resumenDia } from './modelo';

function IconoSubir() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0082c2" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 15V4M7 9l5-5 5 5M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4" />
    </svg>
  );
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: ZONA_HORARIA, hour12: false });

function TarjetaTipo({ icono, titulo, texto, pie, alAbrir, retraso }: { icono: ReactNode; titulo: string; texto: string; pie: string; alAbrir: () => void; retraso: number }) {
  return (
    <button
      type="button"
      onClick={alAbrir}
      className="a-subir group flex flex-col items-start gap-3 rounded-3xl border border-linea bg-white p-[22px] text-left transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-1 hover:border-azul-suave hover:shadow-calida"
      style={{ animationDelay: `${retraso}s` }}
    >
      <span className="flex w-full items-center justify-between">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-azul-suave text-azul-texto transition-transform duration-300 group-hover:scale-110" aria-hidden="true">
          {icono}
        </span>
        <span className="rounded-full bg-lavanda px-3 py-1.5 text-xs font-bold text-marino transition-colors group-hover:bg-marino group-hover:text-white">Subir archivo</span>
      </span>
      <span>
        <span className="block font-serif text-lg font-semibold">{titulo}</span>
        <span className="mt-1 block text-[13px] leading-snug text-tenue">{texto}</span>
      </span>
      <span className="mt-auto border-t border-neutro pt-2.5 text-[13px] font-bold text-marino-medio">{pie}</span>
    </button>
  );
}

export function Cargas() {
  const { hoy, rows, imports, precios, borrarCarga } = useDatos();
  const abrirCarga = useAbrirCarga();
  const { mostrar } = useToast();
  const [elegida, setElegida] = useState('');
  const fecha = elegida || hoy;

  const resumen = useMemo(() => (fecha ? resumenDia(imports, rows, fecha) : null), [imports, rows, fecha]);
  const periodo = fecha.slice(0, 7);
  const dias = useMemo(() => (periodo ? diasDelMes(rows, periodo) : []), [rows, periodo]);

  if (!hoy || !resumen) return null;

  const partes = imports.filter((i) => i.loadMode === 'daily');
  const historicos = imports.filter((i) => i.loadMode !== 'daily');
  const ultimoParte = [...partes].sort((a, b) => b.importedAt.localeCompare(a.importedAt))[0];
  const zonasUltimo = ultimoParte ? zonasPorArchivo(rows).get(ultimoParte.fileHash) ?? [] : [];
  const pieParte = ultimoParte
    ? `Último: ${dayKey(ultimoParte.importedAt) === hoy ? `hoy ${hora(ultimoParte.importedAt)}` : fechaCorta(dayKey(ultimoParte.importedAt))}${zonasUltimo.length ? ` · zona ${zonasUltimo.join(', ')}` : ''}`
    : 'Todavía no hay partes cargados';

  const tipos: { tipo: TipoCarga; icono: ReactNode; titulo: string; texto: string; pie: string }[] = [
    { tipo: 'parte', icono: <FileSpreadsheet size={22} />, titulo: 'Parte diario', texto: 'El Excel de pedidos del día, una zona por archivo. Se bloquean los archivos repetidos.', pie: pieParte },
    {
      tipo: 'historico',
      icono: <History size={22} />,
      titulo: 'Consumo histórico',
      texto: 'El consumo del ejercicio anterior por zona, para comparar mes contra mes.',
      pie: historicos.length ? `${formatoEntero(historicos.length)} ${historicos.length === 1 ? 'archivo cargado' : 'archivos cargados'}` : 'Sin consumo histórico',
    },
    {
      tipo: 'precios',
      icono: <Tags size={22} />,
      titulo: 'Listas de precios',
      texto: 'Estuchados u hospitalarios. Definen las líneas terapéuticas y los montos revaluados.',
      pie: precios.size ? `${formatoEntero(precios.size)} productos con precio vigente` : 'Sin lista cargada',
    },
  ];

  const moverMes = (delta: number) => {
    const [y, m] = periodo.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    const nuevo = d.toISOString().slice(0, 7);
    setElegida(nuevo >= hoy.slice(0, 7) ? hoy : `${nuevo}-01`);
  };

  const esHoy = fecha === hoy;
  const faltan = ZONAS.filter((z) => !resumen.zonas.includes(z));

  return (
    <>
      <Encabezado
        titulo="Cargas"
        antetitulo={<span>Operación diaria</span>}
        acciones={
          <Boton onClick={() => abrirCarga('parte')} icono={<IconoSubir />}>
            Cargar parte diario
          </Boton>
        }
      />
      {rows.length === 0 && imports.length === 0 && <ArranqueSinDatos />}

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {tipos.map((t, i) => (
          <TarjetaTipo key={t.tipo} icono={t.icono} titulo={t.titulo} texto={t.texto} pie={t.pie} alAbrir={() => abrirCarga(t.tipo)} retraso={0.08 + i * 0.06} />
        ))}
      </section>

      <section className="a-subir overflow-hidden rounded-3xl border border-linea bg-white shadow-calida" style={{ animationDelay: '.16s' }} aria-label="Cargas del día">
        <div className="grid grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))]">
          <label className="col-span-2 flex flex-col gap-1.5 border-b border-linea p-5 lg:col-span-1 lg:border-b-0 lg:border-r">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[.08em] text-azul-oscuro">
              <CalendarDays size={14} aria-hidden="true" /> Fecha de carga
            </span>
            <input type="date" className="campo" value={fecha} max={hoy} onChange={(e) => setElegida(e.target.value || hoy)} />
            <span className="text-[13px] text-tenue">{esHoy ? 'Hoy' : fechaLarga(fecha).replace(/^./, (c) => c.toUpperCase())}</span>
          </label>
          {[
            { titulo: 'Archivos del día', valor: resumen.archivos, formato: formatoEntero },
            { titulo: 'Renglones', valor: resumen.renglones, formato: formatoEntero },
            { titulo: 'Neto del día', valor: resumen.neto, formato: formatoMillones, detalle: formatoPesos(resumen.neto) },
          ].map((k, i) => (
            <div key={k.titulo} className={`flex flex-col justify-center gap-1 p-5 ${i > 0 ? 'border-l border-linea' : ''}`}>
              <span className="text-xs font-bold uppercase tracking-[.08em] text-tenue">{k.titulo}</span>
              <Numero valor={k.valor} formato={k.formato} className="font-serif text-[28px] font-semibold leading-tight" retraso={200 + i * 80} />
              {k.detalle && resumen.neto > 0 && <span className="text-xs text-tenue">{k.detalle}</span>}
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-linea bg-fondo px-5 py-3 text-[13px]">
          <span className="font-bold text-marino-medio">Zonas con parte {esHoy ? 'hoy' : 'ese día'}:</span>
          {ZONAS.map((z) => {
            const tiene = resumen.zonas.includes(z);
            return (
              <span
                key={z}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${tiene ? 'bg-exito-suave text-exito-texto' : 'border border-dashed border-punteado text-tenue'}`}
                title={tiene ? `Zona ${z}: cargada` : `Zona ${z}: sin parte`}
              >
                {tiene && <span aria-hidden="true">✓</span>}
                {z}
                <span className="solo-lector">{tiene ? ' cargada' : ' sin parte'}</span>
              </span>
            );
          })}
          {resumen.zonas.length > 0 && faltan.length > 0 && esHoy && (
            <button type="button" onClick={() => abrirCarga('parte')} className="ml-auto font-bold text-azul-oscuro underline-offset-2 hover:underline">
              Cargar las que faltan
            </button>
          )}
        </div>
      </section>

      <GraficoDiario dias={dias} periodo={periodo} elegida={fecha} hoy={hoy} alElegir={setElegida} alMoverMes={moverMes} />

      <HistorialCargas imports={imports} rows={rows} borrar={borrarCarga} alBorrar={(m) => mostrar(m)} />
    </>
  );
}
