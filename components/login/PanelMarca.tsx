import { MarcaAnimada } from './MarcaAnimada';
import { paleta } from '@/lib/paleta';

function Capsula({ ancho, alto, colores, giro, posicion, duracion, retraso }: {
  ancho: number;
  alto: number;
  colores: [string, string];
  giro: number;
  posicion: React.CSSProperties;
  duracion: number;
  retraso: number;
}) {
  return (
    <div className="absolute" style={{ ...posicion, transform: `rotate(${giro}deg)` }}>
      <div
        className="flex overflow-hidden rounded-full"
        style={{ width: ancho, height: alto, animation: `flotarAlto ${duracion}s ease-in-out ${retraso}s infinite`, boxShadow: '0 12px 24px -12px rgba(0,0,0,.35)' }}
      >
        <span className="flex-1" style={{ background: colores[0] }} />
        <span className="flex-1" style={{ background: colores[1] }} />
      </div>
    </div>
  );
}

function Cruz({ tamano, color, giro, posicion, duracion, retraso }: { tamano: number; color: string; giro: number; posicion: React.CSSProperties; duracion: number; retraso: number }) {
  return (
    <div className="absolute" style={{ ...posicion, transform: `rotate(${giro}deg)` }}>
      <svg width={tamano} height={tamano} viewBox="0 0 44 44" className="block" style={{ animation: `flotarAlto ${duracion}s ease-in-out ${retraso}s infinite` }}>
        <path d="M22 8v28M8 22h28" stroke={color} strokeWidth="8" strokeLinecap="round" />
      </svg>
    </div>
  );
}

/** Panel izquierdo del ingreso (spec 5.1). */
export function PanelMarca() {
  return (
    <section className="relative flex min-h-[560px] flex-[1_1_560px] flex-col justify-between gap-10 overflow-hidden bg-marino p-8 text-white sm:p-14 lg:min-h-screen">
      <div aria-hidden="true" className="absolute inset-0">
        <div className="absolute -right-[120px] -top-[140px] h-[420px] w-[420px] rounded-full bg-azul opacity-35" style={{ filter: 'blur(90px)' }} />
        <div className="absolute -bottom-40 -left-[100px] h-[360px] w-[360px] rounded-full bg-periwinkle opacity-[.22]" style={{ filter: 'blur(90px)' }} />
        <Capsula ancho={78} alto={30} colores={[paleta.azul, '#fff']} giro={-24} posicion={{ left: '12%', top: '16%' }} duracion={6} retraso={0} />
        <Capsula ancho={60} alto={24} colores={[paleta.celeste, '#fff']} giro={32} posicion={{ right: '14%', top: '22%' }} duracion={7.5} retraso={1} />
        <Capsula ancho={92} alto={34} colores={['#fff', paleta.azul]} giro={-12} posicion={{ right: '22%', bottom: '20%' }} duracion={8} retraso={0.5} />
        <Cruz tamano={44} color="rgba(255,255,255,.9)" giro={12} posicion={{ left: '20%', bottom: '26%' }} duracion={6.5} retraso={2} />
        <Cruz tamano={30} color={paleta.celeste} giro={-8} posicion={{ right: '9%', top: '52%' }} duracion={5.5} retraso={1.4} />
      </div>

      <div className="a-subir relative flex items-center gap-3">
        <svg width="44" height="44" viewBox="0 0 38 38" aria-hidden="true">
          <rect width="38" height="38" rx="11" fill="#ffffff" />
          <path d="M19 10v18M10 19h18" stroke={paleta.azul} strokeWidth="4.5" strokeLinecap="round" />
        </svg>
        <span className="text-xs font-bold uppercase tracking-[.2em] text-celeste-texto">Gerencia comercial</span>
      </div>

      <div className="relative flex flex-col gap-[18px]">
        <MarcaAnimada />
        <p className="a-subir m-0 font-serif text-[30px] font-medium text-[#cfe3f6]" style={{ animationDelay: '.9s', animationDuration: '.8s' }}>
          Intelligence
        </p>
        <p className="a-subir m-0 max-w-[440px] text-base leading-[1.55] text-sobremarino" style={{ animationDelay: '1.05s', animationDuration: '.8s' }}>
          Ventas, objetivos e inactividad de cada zona, del parte diario al cierre del ejercicio.
        </p>
      </div>

      <div className="a-subir relative flex flex-wrap gap-3.5" style={{ animationDelay: '1.2s', animationDuration: '.8s' }}>
        <div
          className="flex min-w-[220px] flex-col gap-1.5 rounded-[20px] border border-white/[.14] bg-white/[.08] px-[18px] py-4 backdrop-blur-[6px]"
          style={{ animation: 'flotar 6s ease-in-out 2s infinite' }}
        >
          <span className="text-xs font-bold uppercase tracking-[.12em] text-celeste-texto">Ejercicio vs. anterior</span>
          <svg viewBox="0 0 200 56" width="200" height="56" aria-hidden="true">
            <path
              d="M4 46 L36 40 L68 42 L100 28 L132 32 L164 16 L196 10"
              fill="none"
              stroke={paleta.celeste}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="420"
              style={{ animation: 'trazoLoop 5s ease-in-out infinite' }}
            />
          </svg>
        </div>
        <div
          className="flex flex-col gap-1 rounded-[20px] border border-white/[.14] bg-white/[.08] px-[18px] py-4 backdrop-blur-[6px]"
          style={{ animation: 'flotar 7s ease-in-out 2.6s infinite' }}
        >
          <span className="text-xs font-bold uppercase tracking-[.12em] text-celeste-texto">Zonas</span>
          <span className="font-serif text-[22px] font-semibold">15 · 16 · 17 · 36 · 39 · 43</span>
        </div>
      </div>
    </section>
  );
}
