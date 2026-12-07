'use client';

import { useEffect, useRef, useState } from 'react';
import { prefiereMenosMovimiento } from './foco';

type Props = {
  valor: number;
  formato?: (n: number) => string;
  duracion?: number;
  retraso?: number;
  className?: string;
};

const outQuart = (p: number) => 1 - Math.pow(1 - p, 4);

/** Contador que sube hasta el valor en ~1,5 s con out-quart (Numero de Cody). */
export function Numero({ valor, formato = (n) => Math.round(n).toLocaleString('es-AR'), duracion = 1500, retraso = 0, className }: Props) {
  const [actual, setActual] = useState(0);
  const desde = useRef(0);

  useEffect(() => {
    if (!Number.isFinite(valor)) return;
    if (prefiereMenosMovimiento()) {
      setActual(valor);
      desde.current = valor;
      return;
    }
    const inicioValor = desde.current;
    let raf = 0;
    let inicio = 0;
    const timer = window.setTimeout(() => {
      const paso = (ahora: number) => {
        if (!inicio) inicio = ahora;
        const p = Math.min(1, (ahora - inicio) / duracion);
        const v = inicioValor + (valor - inicioValor) * outQuart(p);
        setActual(v);
        desde.current = v;
        if (p < 1) raf = requestAnimationFrame(paso);
      };
      raf = requestAnimationFrame(paso);
    }, retraso);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [valor, duracion, retraso]);

  const final = Number.isFinite(valor) ? formato(valor) : '—';
  return (
    <span className={className}>
      <span aria-hidden="true">{Number.isFinite(valor) ? formato(actual) : '—'}</span>
      <span className="solo-lector">{final}</span>
    </span>
  );
}
