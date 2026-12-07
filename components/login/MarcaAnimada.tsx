'use client';

import { useEffect, useRef } from 'react';
import { animate, stagger } from 'animejs';
import { prefiereMenosMovimiento } from '@/components/ui/foco';

const CHISPAS = [
  { x: '8%', y: '10%', d: 1.6 },
  { x: '40%', y: '-6%', d: 2.1 },
  { x: '78%', y: '4%', d: 2.6 },
  { x: '96%', y: '60%', d: 3.1 },
  { x: '58%', y: '96%', d: 3.6 },
  { x: '18%', y: '92%', d: 4.1 },
];

/**
 * "FECOFAR" con entrada letra por letra (CSS, rebote) y una ola periódica
 * secuenciada con anime.js. Cada letra tiene dos capas para que las dos
 * animaciones no se pisen el transform.
 */
export function MarcaAnimada() {
  const letras = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const nodo = letras.current;
    if (!nodo || prefiereMenosMovimiento()) return;
    const capas = nodo.querySelectorAll<HTMLElement>('[data-ola]');
    let animacion: ReturnType<typeof animate> | null = null;
    const arranque = window.setTimeout(() => {
      animacion = animate(capas, {
        translateY: [0, -10, 0],
        duration: 620,
        delay: stagger(70),
        ease: 'inOutSine',
        loop: true,
        loopDelay: 3400,
      });
    }, 1800);
    return () => {
      window.clearTimeout(arranque);
      animacion?.pause();
    };
  }, []);

  return (
    <div className="relative w-fit">
      <h1 aria-label="FECOFAR" className="m-0 flex font-serif text-[64px] font-semibold leading-none tracking-[.02em] sm:text-[96px]">
        <span ref={letras} className="flex" aria-hidden="true">
          {'FECOFAR'.split('').map((letra, i) => (
            <span key={i} data-ola className="inline-block">
              <span className="inline-block" style={{ animation: `letra .9s var(--e-rebote) ${0.15 + i * 0.06}s both` }}>
                {letra}
              </span>
            </span>
          ))}
        </span>
      </h1>
      {CHISPAS.map((c, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="absolute h-3.5 w-3.5 bg-celeste"
          style={{
            left: c.x,
            top: c.y,
            clipPath: 'polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%)',
            animation: `titilar 3s ease-in-out ${c.d}s infinite both`,
          }}
        />
      ))}
    </div>
  );
}
