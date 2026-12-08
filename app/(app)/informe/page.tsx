import { Suspense } from 'react';
import { Informe } from '@/components/informe/Informe';

export const metadata = { title: 'Informe del mes · FECOFAR Intelligence' };

export default function InformePage() {
  return (
    <Suspense fallback={null}>
      <Informe />
    </Suspense>
  );
}
