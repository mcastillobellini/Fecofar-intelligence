'use client';

import { useEffect, useRef, useState } from 'react';
import { formatoMonto, parsearMonto } from './modelo';

/** Espera desde la última tecla antes de guardar (hallazgo 11: antes era una escritura por tecla). */
export const ESPERA_GUARDADO = 600;

type Estado = 'quieto' | 'guardando' | 'guardado' | 'error';

type Props = {
  valor: number;
  alGuardar: (valor: number) => Promise<void>;
  etiqueta: string;
};

/** Monto editable que guarda al salir de la celda o tras 600 ms sin teclear, y avisa "Guardado ✓". */
export function CeldaObjetivo({ valor, alGuardar, etiqueta }: Props) {
  const [texto, setTexto] = useState(formatoMonto(valor));
  const [estado, setEstado] = useState<Estado>('quieto');
  const [vez, setVez] = useState(0);
  const [error, setError] = useState('');
  const guardado = useRef(valor);
  const enCurso = useRef<number | null>(null);
  const enfocada = useRef(false);
  const fallo = useRef(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Un cambio que llega de afuera (otra pestaña, la base) se muestra si no se está editando,
  // ni guardando (el estado local se actualiza antes de escribir en la base), ni hay un
  // guardado fallido pendiente de reintentar.
  useEffect(() => {
    if (enfocada.current || fallo.current || enCurso.current !== null) return;
    guardado.current = valor;
    setTexto(formatoMonto(valor));
  }, [valor]);

  useEffect(() => () => clearTimeout(temporizador.current), []);

  const guardar = async (nuevo: number) => {
    clearTimeout(temporizador.current);
    if (nuevo === guardado.current || nuevo === enCurso.current) return;
    enCurso.current = nuevo;
    setEstado('guardando');
    try {
      await alGuardar(nuevo);
      guardado.current = nuevo;
      fallo.current = false;
      setEstado('guardado');
      setVez((n) => n + 1);
    } catch (e) {
      fallo.current = true;
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
      setEstado('error');
    } finally {
      enCurso.current = null;
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <input
        type="text"
        inputMode="numeric"
        aria-label={etiqueta}
        aria-invalid={estado === 'error' || undefined}
        placeholder="$ 0"
        value={texto}
        onFocus={() => {
          enfocada.current = true;
          const actual = parsearMonto(texto);
          setTexto(actual ? actual.toLocaleString('es-AR') : '');
        }}
        onChange={(e) => {
          const nuevo = e.target.value;
          setTexto(nuevo);
          clearTimeout(temporizador.current);
          temporizador.current = setTimeout(() => void guardar(parsearMonto(nuevo)), ESPERA_GUARDADO);
        }}
        onBlur={() => {
          enfocada.current = false;
          const nuevo = parsearMonto(texto);
          setTexto(formatoMonto(nuevo));
          void guardar(nuevo);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            clearTimeout(temporizador.current);
            setTexto(guardado.current ? guardado.current.toLocaleString('es-AR') : '');
            fallo.current = false;
            setEstado('quieto');
          }
        }}
        className="h-10 w-full min-w-0 rounded-[10px] border border-control bg-white px-2.5 text-right text-sm font-bold tabular-nums text-marino transition-shadow placeholder:font-normal placeholder:text-punteado focus:border-azul-texto focus:outline-none focus:ring-4 focus:ring-azul/20 aria-[invalid=true]:border-critico-texto"
      />
      <span aria-live="polite" className="h-4 text-right text-[11px] font-bold leading-4">
        {estado === 'guardando' && <span className="text-tenue">Guardando…</span>}
        {estado === 'guardado' && (
          <span key={vez} className="a-desvanecer text-exito-texto">
            Guardado ✓
          </span>
        )}
        {estado === 'error' && (
          <span className="text-critico-texto" title={error}>
            No se guardó · reintentá
          </span>
        )}
      </span>
    </div>
  );
}
