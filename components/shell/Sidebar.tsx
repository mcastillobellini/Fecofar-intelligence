'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { animate, spring } from 'animejs';
import { useDatos } from '@/components/datos/DatosComerciales';
import { useAbrirCarga } from '@/components/cargas/ControladorCargas';
import { prefiereMenosMovimiento } from '@/components/ui/foco';
import { etiquetaEjercicio, mesDelEjercicio, nombreMes } from '@/lib/ejercicio';
import { formatoEntero } from '@/lib/formato';
import { dayKey } from '@/lib/utils';
import { paleta } from '@/lib/paleta';

export const CLAVE_CONTRAIDA = 'fecofar_sidebar_contraida';
const ANCHO_EXPANDIDA = 264;
const ANCHO_CONTRAIDA = 84;

type Destino = 'inicio' | 'cargas' | 'objetivos' | 'balance' | 'clientes' | 'reportes' | 'control' | 'informe' | 'inactividad' | 'alertas';

const iconos: Record<Destino, ReactNode> = {
  inicio: <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />,
  cargas: <path d="M12 15V4M7 9l5-5 5 5M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4" />,
  objetivos: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="0.8" fill="currentColor" />
    </>
  ),
  balance: <path d="M12 4v16M8 20h8M5 7h14M5 7l-2.5 6a2.5 2.5 0 0 0 5 0zM19 7l-2.5 6a2.5 2.5 0 0 0 5 0z" />,
  control: (
    <>
      <path d="M4.5 17a8 8 0 1 1 15 0" />
      <path d="M12 13l4-4" />
      <circle cx="12" cy="13" r="1.2" fill="currentColor" />
    </>
  ),
  informe: (
    <>
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M10 13h6M10 17h6" />
    </>
  ),
  clientes: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c1.9.7 3 2.9 3 6" />
    </>
  ),
  reportes: <path d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />,
  inactividad: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l3 2" />
    </>
  ),
  alertas: (
    <>
      <path d="M12 4l9 16H3z" />
      <path d="M12 10v4M12 17v.5" />
    </>
  ),
};

function Icono({ de, activo }: { de: Destino; activo: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke={activo ? paleta.azul : 'currentColor'}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      {iconos[de]}
    </svg>
  );
}

function TituloGrupo({ children }: { children: ReactNode }) {
  return <span className="mx-3 mb-1 mt-3.5 text-[11px] font-bold uppercase tracking-[.14em] text-grupo">{children}</span>;
}

function Contador({ children, tono }: { children: ReactNode; tono: 'exito' | 'critico' | 'alto' | 'suave' }) {
  if (tono === 'suave') return <span className="text-xs opacity-75">{children}</span>;
  const colores = { exito: 'bg-exito-suave text-exito-texto', critico: 'bg-critico-suave text-critico-texto', alto: 'bg-alto-suave text-alto-texto' };
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${colores[tono]}`}>{children}</span>;
}

export function Sidebar() {
  const pathname = usePathname();
  const parametros = useSearchParams();
  const router = useRouter();
  const { hoy, imports, clientBase, inactivos, alertas, sesion, salir } = useDatos();

  const aside = useRef<HTMLElement>(null);
  const [contraida, setContraida] = useState(false);
  const [cargasAbierto, setCargasAbierto] = useState(false);
  const sinAnimar = useRef(true);

  // La preferencia se lee después del montaje (nada de localStorage en el primer render).
  useEffect(() => {
    if (window.localStorage.getItem(CLAVE_CONTRAIDA) === '1') {
      sinAnimar.current = true;
      setContraida(true);
    }
  }, []);

  useLayoutEffect(() => {
    const nodo = aside.current;
    if (!nodo) return;
    const destino = contraida ? ANCHO_CONTRAIDA : ANCHO_EXPANDIDA;
    if (sinAnimar.current || prefiereMenosMovimiento()) {
      sinAnimar.current = false;
      nodo.style.width = `${destino}px`;
      nodo.style.minWidth = `${destino}px`;
      return;
    }
    const animacion = animate(nodo, { width: destino, minWidth: destino, ease: spring({ bounce: 0.32, duration: 450 }) });
    return () => {
      animacion.pause();
      nodo.style.width = `${destino}px`;
      nodo.style.minWidth = `${destino}px`;
    };
  }, [contraida]);

  const alternar = () => {
    const siguiente = !contraida;
    setContraida(siguiente);
    if (siguiente) setCargasAbierto(false);
    window.localStorage.setItem(CLAVE_CONTRAIDA, siguiente ? '1' : '0');
  };

  const tab = parametros.get('tab');
  const activo: Destino | null = useMemo(() => {
    if (pathname.startsWith('/dashboard')) return 'inicio';
    if (pathname.startsWith('/cargas')) return 'cargas';
    if (pathname.startsWith('/objetivos')) return tab === 'balance' ? 'balance' : 'objetivos';
    if (pathname.startsWith('/control')) return 'control';
    if (pathname.startsWith('/informe')) return 'informe';
    if (pathname.startsWith('/clientes')) return 'clientes';
    if (pathname.startsWith('/reportes')) return tab === 'inactividad' ? 'inactividad' : tab === 'alertas' ? 'alertas' : 'reportes';
    return null;
  }, [pathname, tab]);

  const cargasHoy = hoy ? imports.filter((i) => dayKey(i.operationDate) === hoy).length : 0;
  const inactivos2 = inactivos.filter((r) => r.currentMonthInactive && r.consecutiveInactiveMonths >= 2).length;
  const mes = hoy ? mesDelEjercicio(hoy) : 0;
  const expandida = !contraida;

  const abrirCarga = useAbrirCarga();

  const claseItem = (destino: Destino) =>
    `nav-item flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-semibold no-underline transition-colors ${
      activo === destino ? 'bg-marino text-white hover:!bg-marino' : 'text-tenue'
    } ${contraida ? 'justify-center' : ''}`;

  const item = (destino: Destino, href: string, etiqueta: string, retraso: number, extra?: ReactNode) => (
    <Link
      href={href}
      aria-current={activo === destino ? 'page' : undefined}
      aria-label={contraida ? etiqueta : undefined}
      title={contraida ? etiqueta : undefined}
      className={`a-entrarIzq ${claseItem(destino)}`}
      style={{ animationDelay: `${retraso}s` }}
    >
      <Icono de={destino} activo={activo === destino} />
      {expandida && (
        <>
          <span className="flex-auto">{etiqueta}</span>
          {extra}
        </>
      )}
    </Link>
  );

  const iniciales = 'GC';

  return (
    <aside
      ref={aside}
      aria-label="Menú principal"
      className="sticky top-0 flex h-screen flex-none flex-col gap-[18px] overflow-y-auto overflow-x-hidden border-r border-linea bg-white px-3.5 py-5"
      style={{ width: ANCHO_EXPANDIDA, minWidth: ANCHO_EXPANDIDA }}
    >
      <div className={`flex items-center justify-between gap-3 ${contraida ? 'flex-col' : 'flex-row'}`}>
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5 text-marino no-underline" aria-label="FECOFAR Intelligence, ir a Inicio">
          <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true" className="flex-none">
            <rect width="38" height="38" rx="11" fill={paleta.marino} />
            <path d="M19 10v18M10 19h18" stroke={paleta.azul} strokeWidth="4.5" strokeLinecap="round" />
          </svg>
          {expandida && (
            <span className="flex flex-col leading-[1.1]">
              <span className="font-serif text-[19px] font-semibold tracking-[.02em]">FECOFAR</span>
              <span className="text-[11px] font-bold uppercase tracking-[.18em] text-azul-texto">Intelligence</span>
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={alternar}
          aria-expanded={expandida}
          aria-label={contraida ? 'Expandir menú' : 'Contraer menú'}
          className="flex h-9 w-9 flex-none items-center justify-center rounded-[10px] border border-linea bg-white text-tenue transition-colors hover:text-marino"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
            style={{ transform: `rotate(${contraida ? 180 : 0}deg)`, transition: 'transform .45s cubic-bezier(.34,1.4,.64,1)' }}
          >
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
      </div>

      {expandida && hoy && (
        <div className="flex flex-col gap-2 rounded-2xl bg-lavanda px-3.5 py-3">
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] font-bold">Ejercicio {etiquetaEjercicio(hoy)}</span>
            <span className="text-xs text-tenue">mes {mes} de 12</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[#dfe6f3]">
            <div className="a-crecerX h-full rounded-full bg-azul" style={{ width: `${(mes / 12) * 100}%`, animationDelay: '.4s', animationDuration: '1.1s' }} />
          </div>
          <span className="text-xs text-tenue">Julio a junio · hoy, {nombreMes(hoy)}</span>
        </div>
      )}

      <nav aria-label="Principal" className="flex flex-auto flex-col gap-1">
        {item('inicio', '/dashboard', 'Inicio', 0.3)}

        {expandida && <TituloGrupo>Operación diaria</TituloGrupo>}
        <div className="a-entrarIzq flex items-center gap-1" style={{ animationDelay: '.35s' }}>
          <Link
            href="/cargas"
            aria-current={activo === 'cargas' ? 'page' : undefined}
            aria-label={contraida ? 'Cargas' : undefined}
            title={contraida ? 'Cargas' : undefined}
            className={`${claseItem('cargas')} flex-auto`}
          >
            <Icono de="cargas" activo={activo === 'cargas'} />
            {expandida && (
              <>
                <span className="flex-auto">Cargas</span>
                {cargasHoy > 0 && <Contador tono="exito">{cargasHoy} hoy</Contador>}
              </>
            )}
          </Link>
          {expandida && (
            <button
              type="button"
              onClick={() => setCargasAbierto((v) => !v)}
              aria-expanded={cargasAbierto}
              aria-controls="submenu-cargas"
              aria-label="Opciones de carga"
              className="nav-item flex h-9 w-9 flex-none items-center justify-center rounded-[10px] text-tenue"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
                style={{ transform: `rotate(${cargasAbierto ? 180 : 0}deg)`, transition: 'transform .35s var(--e-rebote)' }}
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
          )}
        </div>
        {expandida && (
          <div
            id="submenu-cargas"
            className="grid"
            style={{ gridTemplateRows: cargasAbierto ? '1fr' : '0fr', transition: 'grid-template-rows .4s var(--e-entrada)' }}
          >
            <div className="flex flex-col gap-0.5 overflow-hidden pl-11" inert={!cargasAbierto}>
              {(
                [
                  ['parte', 'Parte diario'],
                  ['historico', 'Consumo histórico'],
                  ['precios', 'Listas de precios'],
                ] as const
              ).map(([tipo, texto]) => (
                <button
                  key={tipo}
                  type="button"
                  onClick={() => abrirCarga(tipo)}
                  className="nav-item min-h-9 rounded-[10px] px-2.5 text-left text-[13px] text-tenue"
                >
                  {texto}
                </button>
              ))}
            </div>
          </div>
        )}
        {item('objetivos', '/objetivos', 'Objetivos por zona', 0.4)}
        {item('balance', '/objetivos?tab=balance', 'Balance comercial', 0.42)}

        {expandida && <TituloGrupo>Comercial</TituloGrupo>}
        {item('clientes', '/clientes', 'Clientes', 0.45, clientBase.length > 0 && <Contador tono="suave">{formatoEntero(clientBase.length)}</Contador>)}

        {expandida && <TituloGrupo>Análisis</TituloGrupo>}
        {item('control', '/control?tab=zonas', 'Control comercial', 0.48)}
        {item('reportes', '/reportes?tab=zona', 'Reportes', 0.5)}
        {item('inactividad', '/reportes?tab=inactividad', 'Inactividad', 0.55, inactivos2 > 0 && <Contador tono="critico">{formatoEntero(inactivos2)}</Contador>)}
        {item('alertas', '/reportes?tab=alertas', 'Alertas', 0.6, alertas.length > 0 && <Contador tono="alto">{formatoEntero(alertas.length)}</Contador>)}
        {item('informe', '/informe', 'Informe del mes', 0.65)}
      </nav>

      <div className="flex items-center justify-center gap-2.5 rounded-2xl bg-lavanda p-2">
        <div className="relative flex h-[38px] w-[38px] flex-none items-center justify-center rounded-xl bg-marino text-[13px] font-bold text-white">
          {iniciales}
          <span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-lavanda bg-exito-solido" />
        </div>
        {expandida && (
          <>
            <div className="min-w-0 flex-auto leading-tight">
              <div className="text-[13px] font-bold">Gerencia Comercial</div>
              <div className="truncate text-xs text-tenue" title={sesion?.email}>
                {sesion?.demo ? 'Datos de ejemplo' : sesion?.email || 'Administrador'}
              </div>
            </div>
            <button
              type="button"
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              onClick={async () => {
                await salir();
                router.replace('/login');
              }}
              className="flex h-9 w-9 flex-none items-center justify-center rounded-[10px] text-tenue transition-colors hover:bg-white hover:text-marino"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 4h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-3M10 16l-4-4 4-4M6 12h10" />
              </svg>
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
