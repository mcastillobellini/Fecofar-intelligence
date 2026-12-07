import { Suspense } from 'react';
import { Inicio } from '@/components/inicio/Inicio';

export const metadata = { title: 'Inicio · FECOFAR Intelligence' };

export default function DashboardPage() {
  return (
    <Suspense fallback={null}>
      <Inicio />
    </Suspense>
  );
}
