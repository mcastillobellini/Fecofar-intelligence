'use client';

import { Chip, ChipZona } from '@/components/ui/Chip';
import { formatoEntero, formatoVariacion } from '@/lib/formato';

/** Variación contra el año anterior: verde si sube, roja si baja, neutra si no hay con qué comparar. */
export function ChipVariacion({ valor, sinDato = 'Sin año anterior', className = '' }: { valor: number | null; sinDato?: string; className?: string }) {
  if (valor === null)
    return (
      <Chip tono="atencion" className={className}>
        {sinDato}
      </Chip>
    );
  return (
    <Chip tono={valor >= 0 ? 'exito' : 'critico'} className={className}>
      {formatoVariacion(valor)}
    </Chip>
  );
}

/** Diferencia en puntos porcentuales: "+0,8 pts". */
export function ChipPuntos({ valor }: { valor: number | null }) {
  if (valor === null) return <Chip tono="atencion">Sin año anterior</Chip>;
  const signo = valor > 0 ? '+' : valor < 0 ? '−' : '';
  const texto = `${signo}${Math.abs(valor).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} pts`;
  return (
    <Chip tono={valor >= 0 ? 'exito' : 'critico'} title="Diferencia de participación contra el ejercicio anterior">
      {texto}
    </Chip>
  );
}

export function FiltroZonas({ zonas, zona, alElegir, retraso = 0 }: { zonas: string[]; zona: string; alElegir: (z: string) => void; retraso?: number }) {
  return (
    <div className="a-subir flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por zona" style={{ animationDelay: `${retraso}s` }}>
      <span className="mr-1.5 text-[13px] font-bold text-marino-medio">Zona</span>
      <ChipZona zona="" activa={zona === ''} alElegir={() => alElegir('')}>
        Todas
      </ChipZona>
      {zonas.map((z) => (
        <ChipZona key={z} zona={z} activa={zona === z} alElegir={() => alElegir(z)} />
      ))}
    </div>
  );
}

/** "1 mes" / "5 meses". */
export const meses = (n: number) => `${formatoEntero(n)} ${n === 1 ? 'mes' : 'meses'}`;

/** Paso "lindo" para el eje: 1, 2 o 5 por potencia de 10, con 4 marcas como mucho. */
export function marcasEje(maximo: number): number[] {
  if (maximo <= 0) return [0];
  const bruto = maximo / 4;
  const potencia = Math.pow(10, Math.floor(Math.log10(bruto)));
  const paso = [1, 2, 5, 10].map((m) => m * potencia).find((p) => p >= bruto) ?? bruto;
  const marcas: number[] = [];
  for (let v = 0; v <= maximo + paso * 0.001; v += paso) marcas.push(v);
  if (marcas[marcas.length - 1] < maximo) marcas.push(marcas[marcas.length - 1] + paso);
  return marcas;
}
