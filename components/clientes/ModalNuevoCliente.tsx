'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { UserPlus } from 'lucide-react';
import type { ClientBaseRow } from '@/lib/types';
import { validarNuevoCliente, type BorradorCliente } from '@/lib/clientes';
import { Modal } from '@/components/ui/Modal';
import { Boton } from '@/components/ui/Boton';
import { vendedorSugerido } from './modelo';

const PROVINCIAS = [
  'Santa Fe', 'Buenos Aires', 'Córdoba', 'Entre Ríos', 'Santiago del Estero', 'Chaco', 'Corrientes', 'Mendoza', 'San Juan', 'San Luis',
  'La Pampa', 'Tucumán', 'Salta', 'Jujuy', 'Catamarca', 'La Rioja', 'Formosa', 'Misiones', 'Neuquén', 'Río Negro', 'Chubut',
  'Santa Cruz', 'Tierra del Fuego', 'Ciudad de Buenos Aires',
];

const vacio = (): BorradorCliente => ({
  nroCliente: '',
  razonSocial: '',
  domicilio: '',
  codigoPostal: '',
  localidad: '',
  provincia: 'Santa Fe',
  telefono: '',
  cuit: '',
  zona: '',
  vendedor: '',
  activo: true,
});

type Props = {
  abierto: boolean;
  alCerrar: () => void;
  base: ClientBaseRow[];
  zonas: string[];
  crear: (borrador: BorradorCliente) => Promise<ClientBaseRow>;
  alCrear?: (fila: ClientBaseRow) => void;
};

type Campo = keyof BorradorCliente;

export function ModalNuevoCliente({ abierto, alCerrar, base, zonas, crear, alCrear }: Props) {
  const [borrador, setBorrador] = useState<BorradorCliente>(vacio);
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({});
  const [general, setGeneral] = useState('');
  const [sacudir, setSacudir] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [creado, setCreado] = useState<ClientBaseRow | null>(null);
  const vendedorTocado = useRef(false);
  const cierre = useRef(0);

  useEffect(() => {
    if (!abierto) return;
    setBorrador(vacio());
    setErrores({});
    setGeneral('');
    setCreado(null);
    setGuardando(false);
    vendedorTocado.current = false;
  }, [abierto]);
  useEffect(() => () => window.clearTimeout(cierre.current), []);

  const vendedores = useMemo(() => Array.from(new Set(base.map((c) => c.vendedor).filter(Boolean) as string[])).sort(), [base]);
  const aviso = useMemo(() => validarNuevoCliente(borrador, base).aviso, [borrador, base]);

  const cambiar = <K extends Campo>(campo: K, valor: BorradorCliente[K]) => {
    setBorrador((b) => {
      const nuevo = { ...b, [campo]: valor };
      if (campo === 'zona' && !vendedorTocado.current) nuevo.vendedor = vendedorSugerido(String(valor), base);
      return nuevo;
    });
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  const fallar = (mensaje: string) => {
    setGeneral(mensaje);
    setSacudir((n) => n + 1);
  };

  const enviar = async () => {
    const validacion = validarNuevoCliente(borrador, base);
    const lista = Object.entries(validacion.errores).filter(([, v]) => v) as [Campo, string][];
    if (lista.length) {
      setErrores(Object.fromEntries(lista));
      fallar(lista[0][1]);
      return;
    }
    setErrores({});
    setGeneral('');
    setGuardando(true);
    try {
      const fila = await crear(borrador);
      setCreado(fila);
      alCrear?.(fila);
      cierre.current = window.setTimeout(alCerrar, 1600);
    } catch (e) {
      fallar(e instanceof Error ? e.message : 'No se pudo crear el cliente.');
    } finally {
      setGuardando(false);
    }
  };

  const campo = (nombre: Campo, etiqueta: string, opciones: { placeholder?: string; ancho?: boolean; inputMode?: 'numeric' | 'tel' } = {}) => (
    <label className={`etq ${opciones.ancho ? 'sm:col-span-2' : ''}`}>
      {etiqueta}
      <input
        className="campo normal-case tracking-normal"
        value={String(borrador[nombre] ?? '')}
        onChange={(e) => cambiar(nombre, e.target.value as never)}
        placeholder={opciones.placeholder}
        inputMode={opciones.inputMode}
        aria-invalid={errores[nombre] ? true : undefined}
        aria-describedby={errores[nombre] ? `error-${nombre}` : undefined}
      />
      {errores[nombre] && (
        <span id={`error-${nombre}`} className="text-xs font-semibold normal-case tracking-normal text-critico-texto">
          {errores[nombre]}
        </span>
      )}
    </label>
  );

  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={creado ? 'Cliente creado' : 'Nuevo cliente'}
      descripcion={creado ? undefined : 'Los obligatorios llevan *. El número se valida junto con la zona.'}
      icono={<UserPlus size={22} aria-hidden="true" />}
      ancho={640}
      sacudir={sacudir}
    >
      {creado ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center" role="status">
          <span
            className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-exito-solido text-[34px] text-white"
            style={{ boxShadow: '0 0 0 10px #e4f4ec', animation: 'pop .55s var(--e-rebote) both' }}
            aria-hidden="true"
          >
            ✓
          </span>
          <p className="a-subir m-0 mt-1.5 font-serif text-2xl font-semibold" style={{ animationDelay: '.15s' }}>
            Listo
          </p>
          <p className="a-subir m-0 text-sm text-tenue" style={{ animationDelay: '.25s' }}>
            {creado.razonSocial} · zona {creado.zona}
          </p>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void enviar();
          }}
          className="flex flex-col gap-[18px]"
        >
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {campo('nroCliente', 'N° de cliente *', { placeholder: 'Ej: 4630 · o ALTA si es prospecto' })}
            <label className="etq">
              Zona *
              <select
                className="campo normal-case tracking-normal"
                value={borrador.zona}
                onChange={(e) => cambiar('zona', e.target.value)}
                aria-invalid={errores.zona ? true : undefined}
                aria-describedby={errores.zona ? 'error-zona' : undefined}
              >
                <option value="">Elegí la zona</option>
                {zonas.map((z) => (
                  <option key={z} value={z}>
                    Zona {z}
                  </option>
                ))}
              </select>
              {errores.zona && (
                <span id="error-zona" className="text-xs font-semibold normal-case tracking-normal text-critico-texto">
                  {errores.zona}
                </span>
              )}
            </label>
            {campo('razonSocial', 'Razón social *', { placeholder: 'Ej: Farmacia Belgrano', ancho: true })}
            {campo('cuit', 'CUIT', { placeholder: '30-12345678-9', inputMode: 'numeric' })}
            {campo('telefono', 'Teléfono', { placeholder: '0341 444-5566', inputMode: 'tel' })}
            {campo('domicilio', 'Domicilio', { placeholder: 'Calle y número', ancho: true })}
            {campo('localidad', 'Localidad', { placeholder: 'Rosario' })}
            <div className="grid grid-cols-2 gap-2.5">
              {campo('codigoPostal', 'C. postal', { placeholder: '2000', inputMode: 'numeric' })}
              <label className="etq">
                Provincia
                <select className="campo normal-case tracking-normal" value={borrador.provincia} onChange={(e) => cambiar('provincia', e.target.value)}>
                  {PROVINCIAS.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="etq">
              Vendedor
              <input
                className="campo normal-case tracking-normal"
                list="vendedores-conocidos"
                value={borrador.vendedor ?? ''}
                onChange={(e) => {
                  vendedorTocado.current = true;
                  cambiar('vendedor', e.target.value);
                }}
                placeholder={borrador.zona ? 'Sin vendedor en la base' : 'Se propone según la zona'}
              />
              <datalist id="vendedores-conocidos">
                {vendedores.map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </label>
            <div className="etq">
              Estado
              <button
                type="button"
                role="switch"
                aria-checked={borrador.activo}
                onClick={() => cambiar('activo', !borrador.activo)}
                className="flex h-11 items-center gap-2.5 border-0 bg-transparent p-0 text-sm font-semibold normal-case tracking-normal text-marino"
              >
                <span className="relative h-7 w-12 rounded-full transition-colors duration-300" style={{ background: borrador.activo ? '#15805a' : '#c3cbdb' }}>
                  <span
                    className="absolute left-[3px] top-[3px] h-[22px] w-[22px] rounded-full bg-white"
                    style={{
                      boxShadow: '0 2px 6px rgba(15,33,78,.25)',
                      transform: `translateX(${borrador.activo ? 20 : 0}px)`,
                      transition: 'transform .45s var(--e-rebote)',
                    }}
                  />
                </span>
                {borrador.activo ? 'Activo' : 'Inactivo'}
              </button>
            </div>
          </div>

          {aviso && !general && (
            <p role="status" className="m-0 rounded-[14px] bg-alto-suave px-3.5 py-3 text-sm font-semibold text-alto-texto">
              {aviso} Podés crearlo igual.
            </p>
          )}
          {general && (
            <p role="alert" className="m-0 rounded-[14px] bg-critico-suave px-3.5 py-3 text-sm font-semibold text-critico-texto">
              {general}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-[13px] text-tenue">Aparece en la base al instante.</span>
            <div className="flex gap-2.5">
              <Boton variante="fantasma" onClick={alCerrar}>
                Cancelar
              </Boton>
              <Boton type="submit" disabled={guardando} aria-busy={guardando}>
                {guardando ? 'Guardando…' : 'Crear cliente'}
              </Boton>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
}
