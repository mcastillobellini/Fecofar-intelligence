import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Droguería Analytics',
  description: 'Carga de Excel, histórico mensual y análisis comercial.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
