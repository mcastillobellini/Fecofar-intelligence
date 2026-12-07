import type { CSSProperties, ReactNode } from 'react';

export type Columna<T> = {
  id: string;
  titulo: ReactNode;
  /** Pista de la grilla en px o minmax(0, Nfr). */
  ancho: string;
  alinear?: 'izq' | 'der' | 'centro';
  celda: (fila: T, indice: number) => ReactNode;
};

type Props<T> = {
  columnas: Columna<T>[];
  filas: T[];
  clave: (fila: T) => string;
  etiqueta: string;
  claseFila?: (fila: T, indice: number) => string;
  estiloFila?: (fila: T, indice: number) => CSSProperties | undefined;
  alClicFila?: (fila: T) => void;
  vacio?: ReactNode;
  minimo?: number;
};

const alineacion = { izq: 'justify-start text-left', der: 'justify-end text-right', centro: 'justify-center text-center' };

/** Tabla con grilla CSS y roles ARIA: encabezado y filas comparten las mismas columnas. */
export function TablaGrilla<T>({ columnas, filas, clave, etiqueta, claseFila, estiloFila, alClicFila, vacio, minimo = 720 }: Props<T>) {
  const plantilla = columnas.map((c) => c.ancho).join(' ');
  return (
    <div className="scroll-fino overflow-x-auto">
      <div role="table" aria-label={etiqueta} aria-rowcount={filas.length + 1} style={{ minWidth: minimo }}>
        <div role="rowgroup">
          <div
            role="row"
            className="grid items-center gap-3 border-b border-linea px-4 py-3 text-xs font-bold uppercase tracking-[.08em] text-azul-oscuro"
            style={{ gridTemplateColumns: plantilla }}
          >
            {columnas.map((c) => (
              <div key={c.id} role="columnheader" className={`flex min-w-0 ${alineacion[c.alinear ?? 'izq']}`}>
                {c.titulo}
              </div>
            ))}
          </div>
        </div>
        <div role="rowgroup">
          {filas.length === 0 && vacio ? (
            <div role="row">
              <div role="cell">{vacio}</div>
            </div>
          ) : (
            filas.map((fila, i) => (
              <div
                key={clave(fila)}
                role="row"
                tabIndex={alClicFila ? 0 : undefined}
                onClick={alClicFila ? () => alClicFila(fila) : undefined}
                onKeyDown={
                  alClicFila
                    ? (e) => {
                        if (e.key === 'Enter') alClicFila(fila);
                      }
                    : undefined
                }
                className={`fila grid items-center gap-3 border-b border-neutro px-4 py-3 text-sm transition-colors ${alClicFila ? 'cursor-pointer' : ''} ${claseFila?.(fila, i) ?? ''}`}
                style={{ gridTemplateColumns: plantilla, ...estiloFila?.(fila, i) }}
              >
                {columnas.map((c) => (
                  <div key={c.id} role="cell" className={`flex min-w-0 items-center ${alineacion[c.alinear ?? 'izq']}`}>
                    {c.celda(fila, i)}
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
