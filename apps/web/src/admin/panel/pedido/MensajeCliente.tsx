import { useEffect, useState } from 'react';
import { Copy, MessageCircle } from 'lucide-react';
import type { PedidoAdmin } from '@motos360/shared';
import { whatsappLink } from '@/config/site';
import { mensajePedido, type MensajePedido } from '../api';
import { Bloque } from '../campos';
import { numeroWhatsApp } from './formato';

/** Copia un texto al portapapeles (con respaldo para navegadores sin permiso). */
async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const t = document.createElement('textarea');
    t.value = texto;
    t.setAttribute('readonly', '');
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.appendChild(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}

/** Enlace privado y texto del correo vigente, para copiarlos o mandarlos por WhatsApp. */
export function MensajeCliente({ p }: { p: PedidoAdmin }) {
  const [m, setM] = useState<MensajePedido | null>(null);
  const [aviso, setAviso] = useState('');
  useEffect(() => {
    let vivo = true;
    mensajePedido(p.numero).then((x) => vivo && setM(x)).catch(() => vivo && setM(null));
    return () => {
      vivo = false;
    };
  }, [p.numero, p.estado]);
  if (!m) return null;
  const tel = numeroWhatsApp(p.cliente.telefono);
  const textoWhatsApp = m.texto ?? `Hola ${p.cliente.nombre.split(' ')[0]}, este es el enlace de tu pedido ${p.numero}: ${m.enlace}`;
  const copiarYAvisar = async (texto: string, que: string) => setAviso((await copiar(texto)) ? `${que} copiado.` : 'No se pudo copiar: selecciónalo y cópialo a mano.');
  return (
    <Bloque titulo={p.estado === 'pendiente-pago' ? 'Enlace de pago para el cliente' : 'Enlace y mensaje para el cliente'} descripcion="El mismo enlace privado y el mismo texto del correo, para mandarlos por WhatsApp.">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input readOnly value={m.enlace} aria-label="Enlace privado del pedido" onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-xl border borde-campo bg-fondo p-3 font-mono text-xs text-texto" />
        <button type="button" onClick={() => copiarYAvisar(m.enlace, 'Enlace')} className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca"><Copy className="h-4 w-4" aria-hidden /> Copiar enlace</button>
      </div>
      {m.texto && (
        <>
          <label htmlFor="texto-correo" className="block text-sm text-suave">Texto del correo{m.asunto ? `: ${m.asunto}` : ''}</label>
          <textarea id="texto-correo" readOnly value={m.texto} rows={8} className="w-full rounded-xl border borde-campo bg-fondo p-3 font-mono text-xs leading-relaxed text-texto" />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {m.texto && <button type="button" onClick={() => copiarYAvisar(m.texto!, 'Texto')} className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca"><Copy className="h-4 w-4" aria-hidden /> Copiar texto</button>}
        <a href={whatsappLink(textoWhatsApp, tel)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca"><MessageCircle className="h-4 w-4" aria-hidden /> Mandar por WhatsApp<span className="sr-only"> (abre en otra pestaña)</span></a>
      </div>
      <p className="text-xs text-suave" role="status">{aviso}</p>
    </Bloque>
  );
}
