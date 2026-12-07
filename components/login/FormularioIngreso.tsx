'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useDatos } from '@/components/datos/DatosComerciales';

type Estado = 'idle' | 'cargando' | 'listo';

export function FormularioIngreso() {
  const { ingresar, estado: sesion } = useDatos();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recordar, setRecordar] = useState(true);
  const [estado, setEstado] = useState<Estado>('idle');
  const [error, setError] = useState('');
  const [olvido, setOlvido] = useState(false);
  const formulario = useRef<HTMLFormElement>(null);
  const salida = useRef(0);

  // Con sesión abierta, directo al Inicio (salvo durante el ✓ Listo).
  useEffect(() => {
    if (sesion === 'con_sesion' && estado === 'idle') router.replace('/dashboard');
  }, [sesion, estado, router]);

  useEffect(() => () => window.clearTimeout(salida.current), []);

  const sacudir = () => {
    const nodo = formulario.current;
    if (!nodo) return;
    nodo.classList.remove('a-temblor');
    void nodo.offsetWidth;
    nodo.classList.add('a-temblor');
  };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (estado !== 'idle') return;
    setError('');
    setEstado('cargando');
    try {
      await ingresar(email.trim(), password, recordar);
      setEstado('listo');
      salida.current = window.setTimeout(() => router.replace('/dashboard'), 900);
    } catch (err) {
      setEstado('idle');
      setError(err instanceof Error ? err.message : 'No se pudo ingresar.');
      sacudir();
    }
  };

  const claseCampo =
    'campo-caja flex h-[52px] items-center gap-2.5 rounded-[14px] border border-control bg-white px-3.5 transition-[border-color,box-shadow] duration-200';
  const claseInput = 'flex-auto border-0 bg-transparent text-[15px] font-medium text-marino outline-none';

  return (
    <section className="flex flex-[1_1_480px] items-center justify-center px-8 py-12 lg:min-h-screen">
      <form ref={formulario} onSubmit={enviar} noValidate className="flex w-full max-w-[400px] flex-col gap-[18px]">
        <div className="a-subir" style={{ animationDelay: '.3s' }}>
          <h2 className="m-0 font-serif text-[34px] font-semibold">Ingresar</h2>
          <p className="mt-1.5 text-[15px] text-tenue">Usá el correo con el que te dieron acceso.</p>
        </div>

        <label className="a-subir flex flex-col gap-2 text-[13px] font-bold text-marino-medio" style={{ animationDelay: '.4s' }}>
          Correo
          <span className={claseCampo}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006da3" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="3" />
              <path d="M4 7l8 6 8-6" />
            </svg>
            <input
              type="email"
              autoComplete="email"
              placeholder="nombre@fecofar.com.ar"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'error-ingreso' : undefined}
              className={claseInput}
            />
          </span>
        </label>

        <label className="a-subir flex flex-col gap-2 text-[13px] font-bold text-marino-medio" style={{ animationDelay: '.5s' }}>
          Contraseña
          <span className={claseCampo}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006da3" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <rect x="5" y="10" width="14" height="10" rx="2.5" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3" />
            </svg>
            <input
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'error-ingreso' : undefined}
              className={claseInput}
            />
          </span>
        </label>

        <div className="a-subir flex flex-wrap items-center justify-between gap-2 text-sm" style={{ animationDelay: '.6s' }}>
          <label className="flex min-h-[44px] items-center gap-2 text-marino-medio">
            <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} className="h-[18px] w-[18px] accent-marino" />
            Recordarme
          </label>
          <button type="button" onClick={() => setOlvido((v) => !v)} aria-expanded={olvido} className="font-bold text-azul-oscuro underline-offset-2 hover:underline">
            ¿Olvidaste la contraseña?
          </button>
        </div>

        {olvido && (
          <p role="status" className="a-modal m-0 rounded-xl bg-azul-suave px-3.5 py-2.5 text-[13px] font-semibold text-azul-texto">
            Pedí una clave nueva a la gerencia comercial.
          </p>
        )}

        <button
          type="submit"
          aria-busy={estado === 'cargando'}
          className="brillo a-subir flex h-[54px] items-center justify-center gap-2.5 rounded-[14px] border-0 text-base font-bold text-white transition-[background] duration-[400ms]"
          style={{ background: estado === 'listo' ? '#15805a' : '#0f214e', boxShadow: '0 14px 28px -14px rgba(15,33,78,.6)', animationDelay: '.7s' }}
        >
          {estado === 'idle' && 'Ingresar'}
          {estado === 'cargando' && (
            <>
              <span aria-hidden="true" className="a-girar h-5 w-5 rounded-full border-[2.5px] border-white/35 border-t-white" />
              Verificando…
            </>
          )}
          {estado === 'listo' && (
            <>
              <span className="a-pop" aria-hidden="true">
                ✓
              </span>
              Listo
            </>
          )}
        </button>

        {estado === 'listo' && (
          <Link
            href="/dashboard"
            className="a-modal flex h-12 items-center justify-center gap-2 rounded-[14px] border border-punteado bg-white text-[15px] font-bold text-marino no-underline"
          >
            Entrar al tablero →
          </Link>
        )}

        {error && (
          <p id="error-ingreso" role="alert" className="m-0 rounded-xl bg-critico-suave px-3.5 py-2.5 text-[13px] font-semibold text-critico-texto">
            {error}
          </p>
        )}

        <p className="a-subir m-0 mt-2 text-[13px] leading-normal text-tenue" style={{ animationDelay: '.8s' }}>
          ¿No tenés acceso? Pedíselo a la gerencia comercial.
        </p>
      </form>
    </section>
  );
}
