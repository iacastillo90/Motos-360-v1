/**
 * /testimonio (tarea 4.10): el cliente cuenta cómo le fue. Queda guardado en la API por revisar; el
 * dueño lo aprueba en el panel (Testimonios) antes de que aparezca en la portada. No pide correo ni
 * teléfono: solo el nombre como quiere que se publique, una nota y el comentario, con su permiso.
 */
import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageLayout } from '../components/templates/PageLayout';
import { Button } from '../components/atoms/Button';
import { Icon } from '../components/atoms/Icon';
import { CampoTrampa, enviarTestimonio, leerTrampa, useEnvio } from '../../lib/solicitudes';
import { useFocoPendiente } from '../hooks/useFocoPendiente';

interface Formulario {
  nombre: string;
  detalle: string;
  producto: string;
  estrellas: number;
  texto: string;
  consentimiento: boolean;
}

const VACIO: Formulario = { nombre: '', detalle: '', producto: '', estrellas: 0, texto: '', consentimiento: false };
const claseCampo = 'w-full bg-fondo border borde-campo px-4 py-3 text-sm text-texto rounded-xs focus:outline-none focus:border-marca font-mono';
const claseEtiqueta = 'text-[11px] font-mono text-suave uppercase tracking-wider';

export const TestimonioPage: React.FC = () => {
  const [form, setForm] = useState<Formulario>(VACIO);
  const [enviado, setEnviado] = useState<string | null>(null);
  const envio = useEnvio('testimonio');
  const enfocar = useFocoPendiente();
  const err = (c: string) => envio.campos[c] && <span id={envio.idError(c)} className="mt-1 block text-xs text-marca-claro">{envio.campos[c]}</span>;
  const set = (k: 'nombre' | 'detalle' | 'producto' | 'texto') => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (envio.enviando) return;
    const sitioWeb = leerTrampa(e.currentTarget);
    const r = await envio.enviar(() =>
      enviarTestimonio({
        nombre: form.nombre,
        detalle: form.detalle,
        producto: form.producto,
        // Sin nota elegida no se manda: la API responde con el mensaje del campo
        estrellas: form.estrellas || undefined,
        texto: form.texto,
        consentimiento: form.consentimiento,
        sitioWeb,
      }),
    );
    if (!r) return;
    enfocar('#testimonio-enviado');
    setEnviado(form.nombre.split(' ')[0]);
    setForm(VACIO);
  };

  return (
    <PageLayout noindex title="Deja tu testimonio" description="¿Compraste en Motos 360? Cuéntanos cómo te fue. Publicamos los comentarios después de revisarlos.">
      <section className="py-12 sm:py-20 bg-fondo">
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-marca">Clientes</p>
          <h1 className="mt-2 font-racing text-4xl font-extrabold uppercase leading-none text-texto sm:text-5xl">Cuéntanos cómo te fue</h1>
          <p className="mt-4 text-sm leading-relaxed text-suave">
            Tu comentario ayuda a otros motoristas y talleres a elegir. Lo revisamos antes de publicarlo en la portada: no publicamos insultos,
            enlaces ni datos de contacto. No te pedimos correo ni teléfono.
          </p>

          <div className="mt-8 rounded-sm border border-marca/30 bg-superficie p-6 shadow-2xl sm:p-10">
            {enviado ? (
              <div className="flex flex-col items-center py-8 text-center" role="status" aria-live="polite">
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/60 bg-emerald-950/60 text-emerald-400">
                  <Icon name="check" size={26} />
                </span>
                <h2 id="testimonio-enviado" tabIndex={-1} className="mt-5 font-racing text-2xl font-extrabold uppercase text-texto focus:outline-none">¡Gracias, {enviado}!</h2>
                <p className="mt-2 max-w-sm text-sm text-suave">Recibimos tu testimonio. Lo revisamos y, si todo está bien, aparece en la portada en los próximos días.</p>
                <Link to="/" className="mt-6 font-mono text-xs uppercase tracking-widest text-marca hover:text-texto">Volver al inicio</Link>
              </div>
            ) : (
              <form ref={envio.raiz} className="relative space-y-5" onSubmit={enviar}>
                <CampoTrampa />
                <div className="space-y-1.5">
                  <label htmlFor="testimonio-nombre" className={claseEtiqueta}>Nombre como quieres que aparezca <span className="text-marca">*</span></label>
                  <input id="testimonio-nombre" type="text" required maxLength={60} autoComplete="name" value={form.nombre} onChange={set('nombre')} {...envio.campo('nombre')} placeholder="Ej.: Rodrigo M." className={claseCampo} />
                  {err('nombre')}
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="testimonio-detalle" className={claseEtiqueta}>Comuna o tipo de cliente</label>
                    <input id="testimonio-detalle" type="text" maxLength={80} value={form.detalle} onChange={set('detalle')} {...envio.campo('detalle')} placeholder="Ej.: Taller · Maipú" className={claseCampo} />
                    {err('detalle')}
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="testimonio-producto" className={claseEtiqueta}>¿Qué compraste?</label>
                    <input id="testimonio-producto" type="text" maxLength={60} value={form.producto} onChange={set('producto')} {...envio.campo('producto')} placeholder="Ej.: Kit de arrastre" className={claseCampo} />
                    {err('producto')}
                  </div>
                </div>

                <fieldset className="space-y-1.5" {...(envio.campos.estrellas ? { 'aria-describedby': envio.idError('estrellas') } : {})}>
                  <legend className={claseEtiqueta}>Tu nota <span className="text-marca">*</span></legend>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <label key={n} className="cursor-pointer rounded-sm p-1 focus-within:ring-2 focus-within:ring-marca">
                        <input
                          type="radio"
                          name="estrellas"
                          value={n}
                          checked={form.estrellas === n}
                          onChange={() => setForm((f) => ({ ...f, estrellas: n }))}
                          {...(envio.campos.estrellas && n === 1 ? { 'aria-invalid': true } : {})}
                          className="sr-only"
                        />
                        <Star size={28} className={n <= form.estrellas ? 'text-marca' : 'text-suave'} fill={n <= form.estrellas ? 'currentColor' : 'none'} aria-hidden />
                        <span className="sr-only">{n} {n === 1 ? 'estrella' : 'estrellas'}</span>
                      </label>
                    ))}
                  </div>
                  {err('estrellas')}
                </fieldset>

                <div className="space-y-1.5">
                  <label htmlFor="testimonio-texto" className={claseEtiqueta}>Tu comentario <span className="text-marca">*</span></label>
                  <textarea id="testimonio-texto" rows={5} required minLength={20} maxLength={400} value={form.texto} onChange={set('texto')} {...envio.campo('texto')} placeholder="¿Cómo te atendieron? ¿Encontraste lo que buscabas?" className={`${claseCampo} resize-none`} />
                  <span className="block text-right font-mono text-[10px] text-suave" aria-hidden>{form.texto.length}/400</span>
                  {err('texto')}
                </div>

                <div className="space-y-1.5">
                  <label className="flex items-start gap-3 text-sm text-suave">
                    <input
                      type="checkbox"
                      required
                      checked={form.consentimiento}
                      onChange={(e) => setForm((f) => ({ ...f, consentimiento: e.target.checked }))}
                      {...envio.campo('consentimiento')}
                      className="mt-1 h-4 w-4 accent-marca"
                    />
                    <span>Acepto que Motos 360 publique mi nombre, el detalle y mi comentario en su sitio web. <span className="text-marca">*</span></span>
                  </label>
                  {err('consentimiento')}
                </div>

                {envio.error && (
                  <p role="alert" tabIndex={-1} data-error-general className="rounded-xs border border-marca/50 bg-marca/10 px-3 py-2 text-sm text-marca-claro">{envio.error}</p>
                )}
                <Button type="submit" variant="primary" size="lg" fullWidth aria-disabled={envio.enviando} className="aria-disabled:opacity-40 aria-disabled:cursor-not-allowed">
                  {envio.enviando ? 'Enviando…' : 'Enviar testimonio'}
                </Button>
              </form>
            )}
          </div>
        </div>
      </section>
    </PageLayout>
  );
};
