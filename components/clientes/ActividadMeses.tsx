import type { Mes } from './modelo';
import { etiquetaPeriodo } from '@/lib/ejercicio';

/** Una barrita por mes: azul si compró, gris si no, punteada si no hay datos de ese mes. */
export function ActividadMeses({ meses, grande = false }: { meses: Mes[]; grande?: boolean }) {
  const compras = meses.filter((m) => m.compro).length;
  const conDatos = meses.filter((m) => m.compro !== null).length;
  return (
    <div role="img" aria-label={conDatos ? `Compró en ${compras} de los últimos ${conDatos} meses con datos` : 'Sin datos de ventas'} className={`flex ${grande ? 'gap-1' : 'gap-[3px]'}`}>
      {meses.map((m, i) => (
        <span
          key={`${m.periodo}-${i}`}
          title={m.periodo ? `${etiquetaPeriodo(m.periodo)}: ${m.compro ? 'compró' : 'sin compra'}` : undefined}
          className={`a-crecerY rounded-[3px] ${grande ? 'h-9 w-4' : 'h-[22px] w-2.5'} ${m.compro === null ? 'border border-dashed border-linea bg-white' : m.compro ? 'bg-azul' : 'bg-linea'}`}
          style={{ animationDelay: `${0.2 + i * 0.03}s`, animationDuration: '.7s' }}
        />
      ))}
    </div>
  );
}
