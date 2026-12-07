import { PanelMarca } from '@/components/login/PanelMarca';
import { FormularioIngreso } from '@/components/login/FormularioIngreso';

export const metadata = { title: 'Ingresar · FECOFAR Intelligence' };

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-wrap bg-fondo text-marino">
      <PanelMarca />
      <FormularioIngreso />
    </div>
  );
}
