import { Suspense } from 'react';
import { Clientes } from '@/components/clientes/Clientes';

export const metadata = { title: 'Clientes · FECOFAR Intelligence' };

export default function ClientesPage() {
  return (
    <Suspense fallback={null}>
      <Clientes />
    </Suspense>
  );
}
