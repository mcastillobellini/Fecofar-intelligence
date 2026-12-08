import { Suspense } from 'react';
import { Control } from '@/components/control/Control';

export const metadata = { title: 'Control comercial · FECOFAR Intelligence' };

export default function ControlPage() {
  return (
    <Suspense fallback={null}>
      <Control />
    </Suspense>
  );
}
