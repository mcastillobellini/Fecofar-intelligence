'use client';
import { Pencil, Trash2, Plus, Save, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ClientBaseRow } from '@/lib/types';
import ClientTable from './ClientTable';
type Props = {
  clientBase: ClientBaseRow[];
  setClientBase: React.Dispatch<React.SetStateAction<ClientBaseRow[]>>;
  saveClientBaseChanges: () => Promise<void>;
};

export default function ClientModule({
  clientBase,
  setClientBase,
  saveClientBaseChanges,
}: Props) {

  const [search, setSearch] = useState('');
  const [zonaFilter, setZonaFilter] = useState('');
  const [showForm, setShowForm] = useState(false);

  const filteredClients = useMemo(() => {

    return clientBase.filter((c) => {

      const texto =
        (
          c.nroCliente +
          ' ' +
          c.razonSocial +
          ' ' +
          c.localidad +
          ' ' +
          c.provincia +
          ' ' +
          c.cuit
        ).toLowerCase();

      const coincideBusqueda =
        texto.includes(search.toLowerCase());

      const coincideZona =
        zonaFilter === '' || c.zona === zonaFilter;

      return coincideBusqueda && coincideZona;

    });

  }, [clientBase, search, zonaFilter]);
  const zonas = useMemo(() => {
  return [...new Set(clientBase.map(c => c.zona))]
    .filter(Boolean)
    .sort((a, b) => Number(a) - Number(b));
}, [clientBase]);

  return (

    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">

      <div className="flex items-center justify-between">

        <h2 className="text-2xl font-semibold">
          Administración de Clientes
        </h2>

        <button
  onClick={() => setShowForm(!showForm)}
  className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2 text-white hover:bg-green-700"
>
  <Plus className="h-4 w-4" />
  {showForm ? 'Cancelar' : 'Nuevo Cliente'}
</button>

      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">

        <input
          className="rounded-xl border p-3"
          placeholder="Buscar cliente..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

     <select
  className="rounded-xl border p-3"
  value={zonaFilter}
  onChange={(e) => setZonaFilter(e.target.value)}
>
  <option value="">Todas las zonas</option>

  {zonas.map((zona) => (
    <option key={zona} value={zona}>
      Zona {zona}
    </option>
  ))}
</select>
</div>
   <div className="mt-4 text-sm text-slate-500">

  Clientes encontrados:

  <strong className="ml-2">
    {filteredClients.length}
  </strong>

</div>

<ClientTable clients={filteredClients} />

{showForm && (

  <div className="mt-6 rounded-xl border p-6 bg-slate-50">

    <h3 className="text-lg font-semibold">
      Nuevo Cliente
    </h3>

    <p className="text-sm text-slate-500 mt-2">
      En el próximo paso construiremos el formulario completo.
    </p>

  </div>

)}

    </section>
  );
}