// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CeldaObjetivo } from '@/components/objetivos/CeldaObjetivo';
import { formatoMonto, parsearMonto } from '@/components/objetivos/modelo';

describe('montos de objetivo', () => {
  it('lee solo los dígitos de lo que se tipea', () => {
    expect(parsearMonto('$ 1.500.000')).toBe(1_500_000);
    expect(parsearMonto('2000000')).toBe(2_000_000);
    expect(parsearMonto('')).toBe(0);
    expect(parsearMonto('abc')).toBe(0);
  });

  it('muestra el monto con signo y separador de miles, y vacío si es cero', () => {
    expect(formatoMonto(1_500_000)).toBe('$ 1.500.000');
    expect(formatoMonto(0)).toBe('');
  });
});

describe('celda de objetivo', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const montar = (valor = 0) => {
    const guardar = vi.fn(async () => {});
    render(<CeldaObjetivo valor={valor} alGuardar={guardar} etiqueta="Objetivo zona 15, diciembre 2026" />);
    return { guardar, campo: screen.getByLabelText('Objetivo zona 15, diciembre 2026') };
  };

  it('guarda una sola vez, 600 ms después de la última tecla', async () => {
    const { guardar, campo } = montar();
    fireEvent.focus(campo);
    fireEvent.change(campo, { target: { value: '15' } });
    fireEvent.change(campo, { target: { value: '1500000' } });
    await act(async () => vi.advanceTimersByTime(599));
    expect(guardar).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(1));
    expect(guardar).toHaveBeenCalledTimes(1);
    expect(guardar).toHaveBeenCalledWith(1_500_000);
  });

  it('al salir de la celda guarda en el momento y no repite cuando vence la espera', async () => {
    const { guardar, campo } = montar();
    fireEvent.focus(campo);
    fireEvent.change(campo, { target: { value: '900000' } });
    await act(async () => {
      fireEvent.blur(campo);
    });
    expect(guardar).toHaveBeenCalledWith(900_000);
    await act(async () => vi.advanceTimersByTime(1000));
    expect(guardar).toHaveBeenCalledTimes(1);
  });

  it('si el valor no cambió no escribe nada', async () => {
    const { guardar, campo } = montar(500_000);
    fireEvent.focus(campo);
    fireEvent.change(campo, { target: { value: '500.000' } });
    await act(async () => {
      fireEvent.blur(campo);
    });
    await act(async () => vi.advanceTimersByTime(1000));
    expect(guardar).not.toHaveBeenCalled();
  });

  it('avisa "Guardado" cuando termina de guardar', async () => {
    const { campo } = montar();
    fireEvent.focus(campo);
    fireEvent.change(campo, { target: { value: '100' } });
    await act(async () => {
      fireEvent.blur(campo);
    });
    expect(screen.getByText(/Guardado/)).toBeTruthy();
  });

  it('si falla, lo dice y deja el valor para reintentar', async () => {
    const guardar = vi.fn(async () => {
      throw new Error('sin conexión');
    });
    render(<CeldaObjetivo valor={0} alGuardar={guardar} etiqueta="Objetivo" />);
    const campo = screen.getByLabelText('Objetivo');
    fireEvent.focus(campo);
    fireEvent.change(campo, { target: { value: '100' } });
    await act(async () => {
      fireEvent.blur(campo);
    });
    expect(screen.getByText(/No se guardó/)).toBeTruthy();
    fireEvent.focus(campo);
    await act(async () => {
      fireEvent.blur(campo);
    });
    expect(guardar).toHaveBeenCalledTimes(2);
  });

  it('reintenta aunque el padre haya actualizado el valor antes de que fallara la base', async () => {
    const base = vi
      .fn<(n: number) => Promise<void>>()
      .mockRejectedValueOnce(new Error('sin conexión'))
      .mockResolvedValue(undefined);
    function ConPadre() {
      const [valor, setValor] = useState(0);
      return (
        <CeldaObjetivo
          valor={valor}
          etiqueta="Objetivo"
          alGuardar={async (n) => {
            setValor(n); // como guardarObjetivo: primero el estado, después la base
            await base(n);
          }}
        />
      );
    }
    render(<ConPadre />);
    const campo = screen.getByLabelText('Objetivo');
    fireEvent.focus(campo);
    fireEvent.change(campo, { target: { value: '100' } });
    await act(async () => {
      fireEvent.blur(campo);
    });
    expect(screen.getByText(/No se guardó/)).toBeTruthy();
    fireEvent.focus(campo);
    await act(async () => {
      fireEvent.blur(campo);
    });
    expect(base).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Guardado/)).toBeTruthy();
  });
});
