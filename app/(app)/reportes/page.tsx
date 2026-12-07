import { Suspense } from 'react';
import { Reportes } from '@/components/reportes/Reportes';

export const metadata = { title: 'Reportes · FECOFAR Intelligence' };

export default function ReportesPage() {
  return (
    <Suspense fallback={null}>
      <Reportes />
    </Suspense>
  );
}
