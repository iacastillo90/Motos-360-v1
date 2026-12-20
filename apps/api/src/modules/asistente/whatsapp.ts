/**
 * Mensaje y enlace de WhatsApp para seguir con un vendedor (docs/CHATBOT.md, sección 5.3).
 * El mensaje sale de la plantilla de la configuración; el teléfono del cliente nunca va en el texto
 * (WhatsApp ya lo muestra) y nunca van RUT, correo ni dirección.
 */
import { formatearPesos, textoMoto } from '@motos360/shared';
import type { DatosAsistente } from './datos';
import type { EstadoChat } from './motor';
import { rellenar } from './texto';

export const enlaceWhatsapp = (numero: string, texto: string) => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;

const DATOS_CONVERSACION = ['numero', 'busca', 'moto', 'vistos', 'cliente'];

export function mensajeWhatsapp(d: DatosAsistente, e: EstadoChat, numero: string): string {
  const c = d.config;
  const productos = e.vistos
    .slice(-c.whatsappMaxProductos)
    .map((id) => d.p.productos.find((p) => p.id === id))
    .filter((p) => !!p);
  const linea = (n: number) =>
    productos
      .slice(0, n)
      .map((p) => {
        const precio = p.precioOferta ?? p.precio;
        return `${p.nombre}${precio > 0 ? ` (${formatearPesos(precio)})` : ''} ${d.enlaces.url(`/producto/${p.id}`)}`;
      })
      .join('; ');
  const armar = (n: number) => {
    const v: Record<string, string> = { ...d.variables, numero, busca: e.busca ?? '', moto: e.moto ? textoMoto(e.moto) : '', vistos: linea(n), cliente: e.cliente ?? '' };
    return c.plantillaWhatsapp
      .filter((l) => DATOS_CONVERSACION.every((k) => !new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`).test(l) || v[k]))
      .map((l) => rellenar(l, v))
      .join('\n');
  };
  // Para que el enlace no se corte: primero se sacan productos y, si aún no cabe, se corta el texto
  let texto = armar(productos.length);
  for (let n = productos.length - 1; texto.length > c.whatsappMaxCaracteres && n >= 0; n--) texto = armar(n);
  return texto.length > c.whatsappMaxCaracteres ? `${texto.slice(0, c.whatsappMaxCaracteres - 1)}…` : texto;
}
