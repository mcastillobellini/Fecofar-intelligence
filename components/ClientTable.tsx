'use client';

import { ClientBaseRow } from '@/lib/types';

type Props = {
  clients: ClientBaseRow[];
};

export default function ClientTable({ clients }: Props) {
  return (
    <div className="mt-6 overflow-auto rounded-xl border">

      <table className="min-w-full text-sm">

        <thead className="bg-slate-100">

          <tr>

            <th className="px-3 py-3 text-left">N°</th>

            <th className="px-3 py-3 text-left">Cliente</th>

            <th className="px-3 py-3 text-left">Localidad</th>

            <th className="px-3 py-3 text-left">Provincia</th>

            <th className="px-3 py-3 text-left">Zona</th>

            <th className="px-3 py-3 text-left">Teléfono</th>

          </tr>

        </thead>

        <tbody>

          {clients.map((cliente) => (

            <tr
              key={cliente.id}
              className="border-t hover:bg-slate-50"
            >

              <td className="px-3 py-2">
                {cliente.nroCliente}
              </td>

              <td className="px-3 py-2">
                {cliente.razonSocial}
              </td>

              <td className="px-3 py-2">
                {cliente.localidad}
              </td>

              <td className="px-3 py-2">
                {cliente.provincia}
              </td>

              <td className="px-3 py-2">
                {cliente.zona}
              </td>

              <td className="px-3 py-2">
                {cliente.telefono}
              </td>

            </tr>

          ))}

        </tbody>

      </table>

    </div>
  );
}