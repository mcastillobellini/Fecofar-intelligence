import './globals.css';
import type { Metadata } from 'next';
import { Manrope, Noto_Serif } from 'next/font/google';
import { DatosComercialesProvider } from '@/components/datos/DatosComerciales';
import { ToastProvider } from '@/components/ui/Toast';

const texto = Manrope({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--fuente-texto', display: 'swap' });
const titulos = Noto_Serif({ subsets: ['latin'], weight: ['500', '600'], variable: '--fuente-titulos', display: 'swap' });

export const metadata: Metadata = {
  title: 'FECOFAR Intelligence',
  description: 'Ventas, objetivos e inactividad de cada zona, del parte diario al cierre del ejercicio.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${texto.variable} ${titulos.variable}`}>
      <body>
        <DatosComercialesProvider>
          <ToastProvider>{children}</ToastProvider>
        </DatosComercialesProvider>
      </body>
    </html>
  );
}
