/**
 * Formularios del sitio → API (POST /v1/solicitudes/...). Cada envío queda guardado
 * y el dueño lo ve en /admin/solicitudes.
 */
import { createElement, useCallback, useState } from 'react';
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
export const suscribirNewsletter = (email: string, sitioWeb?: string) =>
  pedir<{ ok: true }>('/v1/solicitudes/newsletter', { method: 'POST', json: { email, sitioWeb } });

/** Estado de un envío: muestra "Enviando…", el error general y el de cada campo. */
export function useEnvio() {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});

  const enviar = useCallback(async <T,>(tarea: () => Promise<T>): Promise<T | null> => {
    setEnviando(true);
    setError('');
    setCampos({});
    try {
      return await tarea();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar. Intenta de nuevo.');
      if (e instanceof ErrorApi) setCampos(e.campos);
      return null;
    } finally {
      setEnviando(false);
    }
  }, []);

  return { enviando, error, campos, enviar };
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
