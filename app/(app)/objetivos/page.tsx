import { Suspense } from 'react';
import { Objetivos } from '@/components/objetivos/Objetivos';

export const metadata = { title: 'Objetivos por zona · FECOFAR Intelligence' };

export default function ObjetivosPage() {
  return (
    <Suspense fallback={null}>
      <Objetivos />
    </Suspense>
  );
}
