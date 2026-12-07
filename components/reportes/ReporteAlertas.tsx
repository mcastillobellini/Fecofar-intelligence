'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { Alerta, NivelAlerta } from '@/lib/inicio';
import { Boton } from '@/components/ui/Boton';
import { EstadoVacio } from '@/components/ui/EstadoVacio';
import { Pestanas } from '@/components/ui/Pestanas';
import { FilaAlerta } from '@/components/inicio/PanelesInicio';
import { formatoEntero } from '@/lib/formato';

const POR_TANDA = 50;

type Props = {
  alertas: Alerta[];
  nivel: NivelAlerta | '';
  alElegirNivel: (n: NivelAlerta | '') => void;
  hayBase: boolean;
};

const FILTROS: { id: NivelAlerta | ''; etiqueta: string }[] = [
  { id: '', etiqueta: 'Todas' },
  { id: 'critico', etiqueta: 'Crítico' },
  { id: 'caida', etiqueta: 'Caída' },
  { id: 'alto', etiqueta: 'Alto' },
  { id: 'atencion', etiqueta: 'Atención' },
];

export function ReporteAlertas({ alertas, nivel, alElegirNivel, hayBase }: Props) {
  const [cantidad, setCantidad] = useState(POR_TANDA);
  const filtradas = nivel ? alertas.filter((a) => a.nivel === nivel) : alertas;
  const visibles = filtradas.slice(0, cantidad);

  if (alertas.length === 0) {
    return (
      <div className="a-subir rounded-3xl border border-linea bg-white">
        <EstadoVacio
          titulo={hayBase ? 'Sin alertas por ahora' : 'Importá la base para ver inactividad'}
          texto={hayBase ? 'Ningún cliente lleva 2 meses sin comprar ni cayó 30 % en el semestre.' : 'Las alertas salen de cruzar la base de clientes con las ventas.'}
          accion={
            !hayBase && (
              <Link href="/clientes" className="text-sm font-bold text-azul-oscuro underline">
                Ir a Clientes
              </Link>
            )
          }
        />
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="a-subir">
        <Pestanas
          chica
          etiqueta="Nivel de alerta"
          idPanel="alertas"
          activa={nivel || 'todas'}
          alCambiar={(id) => {
            alElegirNivel(id === 'todas' ? '' : (id as NivelAlerta));
            setCantidad(POR_TANDA);
          }}
          pestanas={FILTROS.map((f) => ({
            id: f.id || 'todas',
            etiqueta: f.etiqueta,
            contador: formatoEntero(f.id ? alertas.filter((a) => a.nivel === f.id).length : alertas.length),
          }))}
        />
      </div>
      <div
        id="alertas-panel"
        role="tabpanel"
        aria-labelledby={`alertas-tab-${nivel || 'todas'}`}
        className="a-subir flex flex-col gap-2.5 rounded-3xl border border-linea bg-white p-[22px]"
        style={{ animationDelay: '.08s' }}
      >
        <p className="m-0 text-[13px] text-tenue">
          Primero los críticos (6+ meses sin compra), después las caídas de 30 % o más en el semestre, los altos (3 a 5 meses) y los de atención (2 meses).
        </p>
        {visibles.length === 0 ? (
          <EstadoVacio compacto titulo="Nada en este nivel" />
        ) : (
          visibles.map((a, i) => <FilaAlerta key={a.id} alerta={a} retraso={i < 20 ? 0.1 + i * 0.03 : 0} />)
        )}
        {visibles.length < filtradas.length && (
          <Boton variante="secundario" className="mt-1 h-10 w-fit self-center text-[13px]" onClick={() => setCantidad((c) => c + POR_TANDA)}>
            Ver más ({formatoEntero(filtradas.length - visibles.length)})
          </Boton>
        )}
      </div>
    </section>
  );
}
