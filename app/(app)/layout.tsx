import { Suspense, type ReactNode } from 'react';
import { GuardiaSesion } from '@/components/shell/GuardiaSesion';
import { Sidebar } from '@/components/shell/Sidebar';
import { ControladorCargas } from '@/components/cargas/ControladorCargas';

function SidebarEsqueleto() {
  return <div className="sticky top-0 h-screen w-[264px] flex-none border-r border-linea bg-white" aria-hidden="true" />;
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <GuardiaSesion>
      <div className="flex min-h-screen bg-fondo text-marino">
        <Suspense fallback={<SidebarEsqueleto />}>
          <Sidebar />
        </Suspense>
        <main className="flex min-w-0 flex-1 flex-col gap-6 px-6 pb-12 pt-7 lg:px-9">{children}</main>
      </div>
      <Suspense fallback={null}>
        <ControladorCargas />
      </Suspense>
    </GuardiaSesion>
  );
}
