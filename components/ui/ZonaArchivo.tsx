'use client';

import { useRef, useState } from 'react';

type Props = {
  alElegir: (archivo: File) => void;
  aceptar?: string;
  texto?: string;
  ayuda?: string;
  deshabilitado?: boolean;
};

/** Zona para arrastrar y soltar un archivo, con botón "Elegir archivo". */
export function ZonaArchivo({ alElegir, aceptar = '.xlsx,.xls', texto = 'Arrastrá el archivo acá', ayuda, deshabilitado = false }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!deshabilitado) setEncima(true);
      }}
      onDragLeave={() => setEncima(false)}
      onDrop={(e) => {
        e.preventDefault();
        setEncima(false);
        const archivo = e.dataTransfer.files?.[0];
        if (archivo && !deshabilitado) alElegir(archivo);
      }}
      className={`flex flex-col items-center gap-2.5 rounded-[20px] border-2 border-dashed p-7 text-center transition-colors duration-300 ${
        encima ? 'border-azul-texto bg-azul-suave' : 'border-punteado bg-fondo'
      }`}
    >
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#006da3" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" className="a-flotar">
        <path d="M12 15V4M7 9l5-5 5 5M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4" />
      </svg>
      <span className="text-[15px] font-bold">{texto}</span>
      {ayuda && <span className="text-[13px] text-tenue">{ayuda}</span>}
      <button
        type="button"
        disabled={deshabilitado}
        onClick={() => input.current?.click()}
        className="mt-1.5 h-11 rounded-xl border border-punteado bg-white px-[18px] text-sm font-bold text-marino transition-colors hover:border-azul-texto disabled:opacity-50"
      >
        Elegir archivo
      </button>
      <input
        ref={input}
        type="file"
        accept={aceptar}
        className="hidden"
        aria-label="Elegir archivo"
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          if (archivo) alElegir(archivo);
          e.target.value = '';
        }}
      />
    </div>
  );
}
