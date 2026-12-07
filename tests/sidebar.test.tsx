// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';

let ruta = '/clientes';
let busqueda = '';

vi.mock('next/navigation', () => ({
  usePathname: () => ruta,
  useSearchParams: () => new URLSearchParams(busqueda),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...resto }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));

vi.mock('animejs', () => ({ animate: () => ({ pause: () => {} }), spring: () => ({}) }));

vi.mock('@/components/datos/DatosComerciales', () => ({
  useDatos: () => ({
    hoy: '2026-12-07',
    imports: [],
    clientBase: [{ id: '1' }, { id: '2' }],
    inactivos: [],
    alertas: [],
    sesion: { email: 'demo@local', demo: true },
    salir: async () => {},
  }),
}));

const { Sidebar, CLAVE_CONTRAIDA } = await import('@/components/shell/Sidebar');

describe('Sidebar', () => {
  beforeEach(() => {
    window.localStorage.clear();
    ruta = '/clientes';
    busqueda = '';
  });
  afterEach(cleanup);

  it('contraer cambia aria-expanded y queda guardado', () => {
    render(<Sidebar />);
    const boton = screen.getByRole('button', { name: 'Contraer menú' });
    expect(boton.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(boton);

    const expandir = screen.getByRole('button', { name: 'Expandir menú' });
    expect(expandir.getAttribute('aria-expanded')).toBe('false');
    expect(window.localStorage.getItem(CLAVE_CONTRAIDA)).toBe('1');
    expect(screen.queryByText('Objetivos por zona')).toBeNull();
  });

  it('arranca contraída si así quedó la última vez', () => {
    window.localStorage.setItem(CLAVE_CONTRAIDA, '1');
    render(<Sidebar />);
    expect(screen.getByRole('button', { name: 'Expandir menú' }).getAttribute('aria-expanded')).toBe('false');
  });

  it('marca la ruta actual con aria-current="page"', () => {
    render(<Sidebar />);
    expect(screen.getByRole('link', { name: /Clientes/ }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: /^Inicio/ }).getAttribute('aria-current')).toBeNull();
  });

  it('Inactividad se marca con la pestaña de reportes', () => {
    ruta = '/reportes';
    busqueda = 'tab=inactividad';
    render(<Sidebar />);
    expect(screen.getByRole('link', { name: /Inactividad/ }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: /^Reportes/ }).getAttribute('aria-current')).toBeNull();
  });
});
