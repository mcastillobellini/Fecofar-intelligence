import { Suspense } from 'react';
import { Cargas } from '@/components/cargas/Cargas';

export const metadata = { title: 'Cargas · FECOFAR Intelligence' };

export default function CargasPage() {
  return (
    <Suspense fallback={null}>
      <Cargas />
    </Suspense>
  );
}
