import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientBaseRow, CommercialRow, ImportSummary } from '@/lib/types';

// Cliente de Supabase simulado: cada consulta toma la próxima respuesta
// programada para "tabla:operación" y registra lo que se pidió.
type Respuesta = { data: unknown; error: unknown };
let respuestas: Record<string, Respuesta[]> = {};
let llamadas: string[] = [];

function constructor(tabla: string) {
  let op: string | undefined;
  const resolver = () => {
    const clave = `${tabla}:${op ?? 'select'}`;
    llamadas.push(clave);
    return Promise.resolve(respuestas[clave]?.shift() ?? { data: null, error: null });
  };
  const builder: Record<string, unknown> = {};
  const encadenar = (nombre: string, fijaOp?: string) => {
    builder[nombre] = () => {
      if (fijaOp && (!op || nombre !== 'select')) op = op ?? fijaOp;
      return builder;
    };
  };
  ['insert', 'upsert', 'delete'].forEach((n) => encadenar(n, n));
  encadenar('select', 'select');
  encadenar('eq');
  builder.maybeSingle = resolver;
  builder.single = resolver;
  builder.then = (ok: (r: Respuesta) => unknown, mal?: (e: unknown) => unknown) => resolver().then(ok, mal);
  return builder;
}

const supabaseFalso = {
  from: (tabla: string) => constructor(tabla),
  auth: { getUser: () => Promise.resolve({ data: { user: { id: 'usuario-1' } } }) },
};

vi.mock('@/lib/supabase/client', () => ({ getSupabaseBrowserClient: () => supabaseFalso }));

const { insertarCliente, persistParteDiario } = await import('@/lib/persistencia');

const resumen: ImportSummary = {
  fileName: 'PARTE_Z15.xlsx',
  fileHash: 'abc12345',
  periodLabel: '2026-12',
  importedAt: '2026-12-07T15:00:00.000Z',
  operationDate: '2026-12-07T15:00:00.000Z',
  loadMode: 'daily',
  sheetsProcessed: 1,
  rowsImported: 1,
  rowsSkipped: 0,
  duplicateRows: 0,
};
const renglon = { importKey: 'k1', periodo: '2026-12', fecha: '2026-12-07T03:00:48.000Z', operationDate: resumen.operationDate } as CommercialRow;

beforeEach(() => {
  respuestas = {};
  llamadas = [];
});

describe('insertarCliente', () => {
  const cliente = { id: 'tmp', nroCliente: '1234', zona: '15', razonSocial: 'FARMACIA', activo: true, sourceFile: 'Alta manual' } as ClientBaseRow;

  it('traduce el 23505 de la base a un mensaje claro', async () => {
    respuestas['base_clientes:insert'] = [{ data: null, error: { code: '23505', message: 'duplicate key' } }];
    await expect(insertarCliente(cliente)).rejects.toThrow('Ya existe el cliente 1234 en la zona 15.');
  });

  it('devuelve la fila con el id de la base', async () => {
    respuestas['base_clientes:insert'] = [{ data: { id: 'uuid-de-la-base' }, error: null }];
    await expect(insertarCliente(cliente)).resolves.toMatchObject({ id: 'uuid-de-la-base', nroCliente: '1234' });
  });
});

describe('persistParteDiario (arreglo 8)', () => {
  beforeEach(() => {
    respuestas['importaciones:select'] = [{ data: null, error: null }];
    respuestas['importaciones:insert'] = [{ data: { id: 'imp-1' }, error: null }];
    respuestas['registros_comerciales:upsert'] = [{ data: null, error: { message: 'violates row-level security' } }];
  });

  it('si fallan los renglones deshace la importación y lo informa', async () => {
    respuestas['importaciones:delete'] = [{ data: [{ id: 'imp-1' }], error: null }];
    await expect(persistParteDiario(resumen, [renglon])).rejects.toThrow('No se guardó nada');
    expect(llamadas).toContain('importaciones:delete');
  });

  it('si la base no deja borrar (0 filas) avisa que quedó una carga incompleta', async () => {
    respuestas['importaciones:delete'] = [{ data: [], error: null }];
    await expect(persistParteDiario(resumen, [renglon])).rejects.toThrow(/carga incompleta.*política DELETE/);
  });

  it('un archivo que ya está en la base no se vuelve a guardar', async () => {
    respuestas['importaciones:select'] = [{ data: { id: 'ya-estaba' }, error: null }];
    await expect(persistParteDiario(resumen, [renglon])).rejects.toThrow('ya fue cargado');
    expect(llamadas).not.toContain('importaciones:insert');
  });
});
