import React, { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import type { Moto } from '../../../data/types';
import { saludo, whatsappLink } from '../../../config/site';
import { CampoTrampa, enviarReserva, leerTrampa, useEnvio } from '../../../lib/solicitudes';
import { WhatsAppIcon } from '../atoms/WhatsAppIcon';
import { useFocoPendiente } from '../../hooks/useFocoPendiente';

const input =
  'w-full rounded-md border borde-campo bg-tarjeta px-3 py-2.5 text-sm text-texto placeholder:text-suave focus:border-marca focus:outline-none';
const label = 'block font-mono text-[11px] uppercase tracking-wider text-suave mb-1.5';

/** Hoy en Chile (AAAA-MM-DD). En UTC, desde las 20:00 o 21:00 ya sería mañana y no dejaría elegir hoy. */
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });

/** Reserva de moto: formulario + confirmación + "Enviar también por WhatsApp". La moto no pasa por el carrito. */
export const ReservaMoto: React.FC<{ moto: Moto; onClose: () => void }> = ({ moto, onClose }) => {
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [fechaVisita, setFechaVisita] = useState('');
  const [comentario, setComentario] = useState('');
  const [hecha, setHecha] = useState<{ numero: string; fecha: string } | null>(null);
  const envio = useEnvio('reserva');
  const enfocar = useFocoPendiente();
  const ref = useRef<HTMLDivElement>(null);
  // Mensaje de error de un campo, enlazado al control con envio.campo(c) (aria-invalid + aria-describedby)
  const err = (c: string) => envio.campos[c] && <span id={envio.idError(c)} className="mt-1 block text-xs text-marca-claro">{envio.campos[c]}</span>;

  useEffect(() => { ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [hecha]);
  // Al abrir, el foco va al primer campo (no se queda en "Reservar", con el formulario más abajo)
  useEffect(() => { document.getElementById('rm-nombre')?.focus({ preventScroll: true }); }, []);

  // La reserva queda guardada en la API (el dueño la ve en /admin/solicitudes).
  const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (envio.enviando) return;
    const sitioWeb = leerTrampa(e.currentTarget);
    const r = await envio.enviar(() =>
      enviarReserva({ motoId: moto.id, nombre: nombre.trim(), telefono: telefono.trim(), email: email.trim(), fechaVisita, comentario: comentario.trim(), sitioWeb }),
    );
    if (!r) return;
    // El formulario se reemplaza por la confirmación: el foco pasa al título
    enfocar('#reserva-titulo');
    setHecha({ numero: r.numero, fecha: fechaVisita ? new Date(`${fechaVisita}T12:00`).toLocaleDateString('es-CL') : '' });
  };

  const mensaje = hecha
    ? `${saludo()}, quiero reservar la ${moto.nombre} (${moto.anio}). Reserva ${hecha.numero}. Soy ${nombre.trim()}, teléfono ${telefono.trim()}` +
      (hecha.fecha ? `. Puedo ir el ${hecha.fecha}` : '') +
      (comentario.trim() ? `. ${comentario.trim()}` : '') + '.'
    : '';

  return (
    <div ref={ref} id="reserva" className="mt-6 rounded-lg border border-marca/50 bg-superficie p-5" role="region" aria-label="Reservar moto">
      <div className="flex items-start justify-between gap-3">
        <h2 id="reserva-titulo" tabIndex={-1} className="focus:outline-none font-racing text-xl font-bold uppercase text-texto">{hecha ? 'Reserva enviada' : `Reservar ${moto.nombre}`}</h2>
        <button type="button" onClick={onClose} aria-label="Cerrar reserva" className="p-1 text-suave hover:text-texto"><X size={18} /></button>
      </div>

      {hecha ? (
        <div className="mt-3" role="status">
          <p className="flex items-center gap-2 text-sm text-emerald-400"><Check size={16} /> Recibimos tu solicitud de reserva.</p>
          <p className="mt-2 font-mono text-xs text-suave">N° de reserva <span className="font-bold text-texto">{hecha.numero}</span></p>
          <p className="mt-2 text-sm text-neutral-300">Te contactamos al {telefono.trim()} para confirmar disponibilidad y el abono.</p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <a href={whatsappLink(mensaje)} target="_blank" rel="noopener noreferrer" className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-[#25D366] px-5 py-3 font-racing text-sm font-bold uppercase tracking-wider text-black hover:brightness-110">
              <WhatsAppIcon size={16} /> Enviar también por WhatsApp
            </a>
          </div>
        </div>
      ) : (
        <form ref={envio.raiz} onSubmit={enviar} className="relative mt-4 grid gap-4 sm:grid-cols-2">
          <CampoTrampa />
          <div>
            <label htmlFor="rm-nombre" className={label}>Nombre</label>
            <input id="rm-nombre" required autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)} className={input} {...envio.campo('nombre')} />
            {err('nombre')}
          </div>
          <div>
            <label htmlFor="rm-tel" className={label}>Teléfono</label>
            <input id="rm-tel" type="tel" required autoComplete="tel" placeholder="+56 9 ..." value={telefono} onChange={(e) => setTelefono(e.target.value)} className={input} {...envio.campo('telefono')} />
            {err('telefono')}
          </div>
          <div>
            <label htmlFor="rm-email" className={label}>Correo (opcional)</label>
            <input id="rm-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} {...envio.campo('email')} />
            {err('email')}
          </div>
          <div>
            <label htmlFor="rm-fecha" className={label}>Fecha preferida de visita</label>
            <input id="rm-fecha" type="date" required min={hoy()} value={fechaVisita} onChange={(e) => setFechaVisita(e.target.value)} className={`${input} dark:[color-scheme:dark]`} {...envio.campo('fechaVisita')} />
            {err('fechaVisita')}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="rm-com" className={label}>Comentario</label>
            <textarea id="rm-com" rows={3} placeholder="Color, forma de pago, parte en pago..." value={comentario} onChange={(e) => setComentario(e.target.value)} className={input} {...envio.campo('comentario')} />
            {err('comentario')}
          </div>
          {envio.error && <p role="alert" tabIndex={-1} data-error-general className="sm:col-span-2 rounded-md border border-marca/50 bg-marca/10 px-3 py-2 text-sm text-marca-claro">{envio.error}</p>}
          {/* aria-disabled y no disabled: un botón deshabilitado suelta el foco y se pierde (WCAG 2.4.3) */}
          <button type="submit" aria-disabled={envio.enviando} className="sm:col-span-2 rounded-md bg-marca py-3 font-racing text-base font-bold uppercase tracking-wider text-texto hover:bg-marca-oscuro aria-disabled:opacity-50">
            {envio.enviando ? 'Enviando…' : 'Enviar solicitud de reserva'}
          </button>
        </form>
      )}
    </div>
  );
};
