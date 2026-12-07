// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ClientBaseRow } from '@/lib/types';
import type { BorradorCliente } from '@/lib/clientes';
import { ModalNuevoCliente } from '@/components/clientes/ModalNuevoCliente';

const cliente = (nroCliente: string, zona: string, vendedor = ''): ClientBaseRow => ({
  id: `${zona}-${nroCliente}`,
  nroCliente,
  razonSocial: `Farmacia ${nroCliente}`,
  domicilio: '',
  codigoPostal: '',
  localidad: '',
  provincia: '',
  telefono: '',
  cuit: '',
  zona,
  vendedor,
  activo: true,
  importedAt: '2026-12-01T12:00:00.000Z',
  sourceFile: 'BASE.xlsx',
});

function abrir(base: ClientBaseRow[], crear = vi.fn(async (b: BorradorCliente) => ({ ...cliente(b.nroCliente, b.zona), razonSocial: b.razonSocial }))) {
  render(<ModalNuevoCliente abierto alCerrar={() => {}} base={base} zonas={['15', '16', '17']} crear={crear} />);
  return crear;
}

const escribir = (etiqueta: RegExp, valor: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });
const crearCliente = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Crear cliente' }));
  });
};

describe('Modal "Nuevo cliente"', () => {
  afterEach(cleanup);

  it('sin razón social muestra el error y no guarda', async () => {
    const crear = abrir([]);
    escribir(/N° de cliente/, '4630');
    escribir(/Zona \*/, '15');
    await crearCliente();

    expect(screen.getByRole('alert').textContent).toBe('Ingresá la razón social.');
    expect(screen.getByLabelText(/Razón social/).getAttribute('aria-invalid')).toBe('true');
    expect(crear).not.toHaveBeenCalled();
  });

  it('zona y número repetidos: error y no guarda', async () => {
    const crear = abrir([cliente('4630', '15')]);
    escribir(/N° de cliente/, '4630');
    escribir(/Zona \*/, '15');
    escribir(/Razón social/, 'Farmacia Belgrano');
    await crearCliente();

    expect(screen.getByRole('alert').textContent).toBe('Ya existe el cliente 4630 en la zona 15.');
    expect(crear).not.toHaveBeenCalled();
  });

  it('el mismo número en otra zona avisa pero deja crear', async () => {
    const crear = abrir([cliente('4630', '16')]);
    escribir(/N° de cliente/, '4630');
    escribir(/Zona \*/, '15');
    escribir(/Razón social/, 'Farmacia Belgrano');

    expect(screen.getByRole('status').textContent).toContain('Ese número ya existe en la zona 16.');
    await crearCliente();
    expect(crear).toHaveBeenCalledTimes(1);
  });

  it('con todo bien llama a crear con el borrador y propone el vendedor de la zona', async () => {
    const crear = abrir([cliente('100', '17', 'J. Ríos')]);
    escribir(/N° de cliente/, '4631');
    escribir(/Zona \*/, '17');
    escribir(/Razón social/, 'Farmacia del Parque');
    escribir(/Localidad/, 'Rosario');
    await crearCliente();

    expect(crear).toHaveBeenCalledWith(
      expect.objectContaining({ nroCliente: '4631', zona: '17', razonSocial: 'Farmacia del Parque', localidad: 'Rosario', vendedor: 'J. Ríos', activo: true }),
    );
    expect(screen.getByRole('heading', { name: 'Cliente creado' })).toBeTruthy();
  });

  it('un error de la base (23505) se muestra en el modal', async () => {
    const crear = vi.fn(async () => {
      throw new Error('Ya existe el cliente 4630 en la zona 15.');
    });
    abrir([], crear);
    escribir(/N° de cliente/, '4630');
    escribir(/Zona \*/, '15');
    escribir(/Razón social/, 'Farmacia Belgrano');
    await crearCliente();

    expect(screen.getByRole('alert').textContent).toBe('Ya existe el cliente 4630 en la zona 15.');
    expect(screen.queryByRole('heading', { name: 'Cliente creado' })).toBeNull();
  });
});
