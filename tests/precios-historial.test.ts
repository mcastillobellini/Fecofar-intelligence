// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { fetchHistorialListas } from '@/lib/precios';
import { storeListasPrecios } from '@/lib/storage';

describe('fetchHistorialListas (modo demo)', () => {
  beforeEach(() => window.localStorage.clear());

  it('devuelve todas las listas guardadas, por período, con código y precio', async () => {
    storeListasPrecios({
      '2026-11': [{ codigo: '1', precioDrogSinIva: 100, categoria: 'estuchados', grupoTerapeutico: 'HIPOLIPEMIANTES' }],
      '2026-12': [{ codigo: '1', precioDrogSinIva: 110, categoria: 'estuchados' }],
    });
    expect(await fetchHistorialListas()).toEqual({
      '2026-11': [{ codigo: '1', precioDrogSinIva: 100 }],
      '2026-12': [{ codigo: '1', precioDrogSinIva: 110 }],
    });
  });

  it('sin listas devuelve un objeto vacío', async () => {
    expect(await fetchHistorialListas()).toEqual({});
  });
});
