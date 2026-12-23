/**
 * Formularios del sitio → API (POST /v1/solicitudes/...). Cada envío queda guardado
 * y el dueño lo ve en /admin/solicitudes.
 */
import { createElement, useCallback, useEffect, useRef, useState } from 'react';
import { ErrorApi, pedir } from './api';

export interface Recibo {
  numero: string;
  tipo: string;
  creadaEn: string;
}

export interface DatosContacto { nombre: string; email: string; telefono?: string; motivo?: string; mensaje: string }
export interface DatosMayorista {
  razonSocial: string; rut: string; tipoNegocio: string; contacto: string; ciudad: string;
  email: string; telefono: string; intereses: string[]; volumen?: string; comentarios?: string;
}
export interface DatosReserva { motoId: string; nombre: string; email: string; telefono: string; fechaVisita?: string; comentario?: string }

type ConTrampa<T> = T & { sitioWeb?: string };

export const enviarContacto = (d: ConTrampa<DatosContacto>) => pedir<Recibo>('/v1/solicitudes/contacto', { method: 'POST', json: d });
export const enviarMayorista = (d: ConTrampa<DatosMayorista>) => pedir<Recibo>('/v1/solicitudes/mayorista', { method: 'POST', json: d });
export const enviarReserva = (d: ConTrampa<DatosReserva>) => pedir<Recibo>('/v1/solicitudes/reserva-moto', { method: 'POST', json: d });
/** Testimonio de un cliente (4.10): queda por revisar en el panel; nunca se publica solo. */
export interface DatosTestimonio { nombre: string; detalle?: string; producto?: string; estrellas?: number; texto: string; consentimiento: boolean }
export const enviarTestimonio = (d: ConTrampa<DatosTestimonio>) => pedir<{ ok: true }>('/v1/testimonios', { method: 'POST', json: d });
export const suscribirNewsletter = (email: string, sitioWeb?: string) =>
  pedir<{ ok: true }>('/v1/solicitudes/newsletter', { method: 'POST', json: { email, sitioWeb } });

/** id del mensaje de error de un campo, para enlazarlo con aria-describedby. */
export const idError = (prefijo: string, campo: string) => `${prefijo}-error-${campo.replace(/[^\w-]/g, '-')}`;

/**
 * Estado de un envío: muestra "Enviando…", el error general y el de cada campo.
 *
 * Errores accesibles (WCAG 3.3.1 y 4.1.3): con `raiz` en el <form> y `campo(nombre)` en cada control,
 * al fallar el envío el foco va al primer campo con error (aria-invalid) o, si el error no es de un
 * campo, al mensaje general marcado con `data-error-general` (que lleva tabIndex -1). El mensaje de cada
 * campo va con id={idError(nombre)}. `prefijo` evita ids repetidos si hay dos formularios en la página.
 * El botón de enviar no debe usar `disabled` (suelta el foco): aria-disabled={enviando} y no enviar dos veces.
 */
export function useEnvio(prefijo = 'envio') {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [fallos, setFallos] = useState(0);
  const raiz = useRef<HTMLFormElement>(null);

  const enviar = useCallback(async <T,>(tarea: () => Promise<T>): Promise<T | null> => {
    setEnviando(true);
    setError('');
    setCampos({});
    try {
      return await tarea();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar. Intenta de nuevo.');
      if (e instanceof ErrorApi) setCampos(e.campos);
      setFallos((n) => n + 1);
      return null;
    } finally {
      setEnviando(false);
    }
  }, []);

  // Tras un error, el foco va al primer campo marcado o al mensaje general
  useEffect(() => {
    const r = raiz.current;
    if (!fallos || !r) return;
    (r.querySelector<HTMLElement>('[aria-invalid="true"]') ?? r.querySelector<HTMLElement>('[data-error-general]'))?.focus();
  }, [fallos]);

  /** Atributos de un control: aria-invalid y aria-describedby apuntando a su mensaje de error. */
  const campo = useCallback(
    (nombre: string) => (campos[nombre] ? { 'aria-invalid': true as const, 'aria-describedby': idError(prefijo, nombre) } : {}),
    [campos, prefijo],
  );

  return { enviando, error, campos, enviar, raiz, campo, idError: (nombre: string) => idError(prefijo, nombre) };
}

/** Lee el campo trampa de un formulario (los bots lo llenan; las personas no lo ven). */
export const leerTrampa = (form: HTMLFormElement) => String(new FormData(form).get('sitioWeb') ?? '') || undefined;

/** Campo invisible para frenar bots. Va dentro de cada <form>. */
export const CampoTrampa = () =>
  createElement(
    'div',
    { 'aria-hidden': true, style: { position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' } },
    createElement('label', null, 'Sitio web', createElement('input', { type: 'text', name: 'sitioWeb', tabIndex: -1, autoComplete: 'off', defaultValue: '' })),
  );
