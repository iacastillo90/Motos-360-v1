/**
 * Diseño base de marca, común a todos los correos.
 *
 * Las plantillas no escriben HTML: describen el correo con bloques (párrafos, tabla, botón, aviso) y
 * armarCorreo() arma a la vez la versión HTML y la de texto plano. Todo texto que entra a un bloque se
 * escapa aquí, así un nombre o una dirección escrita por el cliente nunca se lee como HTML.
 */
import type { DatosTienda } from './tienda';

/** Rojo de la marca. */
export const COLOR_MARCA = '#d41a23';

export interface CorreoArmado {
  asunto: string;
  html: string;
  texto: string;
}

export interface Fila {
  etiqueta: string;
  valor: string;
  /** En negrita (por ejemplo, el total). */
  fuerte?: boolean;
}

export type Bloque =
  | { tipo: 'parrafo'; texto: string }
  /** Recuadro destacado (lo más importante del correo). */
  | { tipo: 'aviso'; texto: string }
  | { tipo: 'tabla'; titulo?: string; filas: Fila[] }
  /** Botón con enlace. Si la dirección no es http(s), no se muestra. */
  | { tipo: 'boton'; texto: string; url: string };

export interface Contenido {
  /** Título grande del correo. */
  titulo: string;
  /** Texto corto que los programas de correo muestran junto al asunto. */
  preencabezado?: string;
  /** Por ejemplo "Hola María,". */
  saludo?: string;
  bloques: Bloque[];
  /** Línea final antes de la firma. */
  cierre?: string;
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapa un texto para ponerlo dentro de HTML (contenido o atributo). */
export const esc = (t: unknown) => String(t ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

/** Solo deja pasar direcciones http(s) (nada de javascript: ni data:). */
export const urlSegura = (u: string | undefined | null) => (u && /^https?:\/\/[^\s<>"']+$/i.test(u.trim()) ? u.trim() : null);

/**
 * Primer nombre del cliente, para el saludo. Solo si parece un nombre (letras, apóstrofo o guion,
 * hasta 30 caracteres): si no, vacío. Así nadie usa el nombre del pedido para meter en un correo de
 * la tienda un enlace, un dominio o un texto engañoso ("Hola www.ejemplo.cl/pago,"): hallazgo M5.
 */
export const primerNombre = (nombre: string) => {
  const n = nombre.trim().split(/\s+/)[0] ?? '';
  return /^\p{L}[\p{L}\p{M}'’-]{0,29}$/u.test(n) ? n : '';
};

/** "Hola María," o, si el nombre no sirve para el saludo, "Hola,". */
export const saludoCliente = (nombre: string) => {
  const n = primerNombre(nombre);
  return n ? `Hola ${n},` : 'Hola,';
};

/* ---------- HTML ---------- */

const FUENTE = "font-family:Arial,Helvetica,sans-serif";
const parrafoHtml = (t: string) => esc(t).replace(/\n/g, '<br>');

function bloqueHtml(b: Bloque): string {
  switch (b.tipo) {
    case 'parrafo':
      return `<p style="margin:0 0 16px;${FUENTE};font-size:15px;line-height:1.5;color:#1a1a1a">${parrafoHtml(b.texto)}</p>`;
    case 'aviso':
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px"><tr><td style="background:#fdf0f0;border-left:4px solid ${COLOR_MARCA};padding:12px 16px;${FUENTE};font-size:15px;line-height:1.5;color:#1a1a1a">${parrafoHtml(b.texto)}</td></tr></table>`;
    case 'tabla':
      return `${b.titulo ? `<p style="margin:8px 0 8px;${FUENTE};font-size:13px;font-weight:bold;text-transform:uppercase;color:#6b6b6b">${esc(b.titulo)}</p>` : ''}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-collapse:collapse">${b.filas
        .map(
          (f) =>
            `<tr><td style="padding:6px 0;border-bottom:1px solid #eeeeee;${FUENTE};font-size:14px;color:#1a1a1a${f.fuerte ? ';font-weight:bold' : ''}">${parrafoHtml(f.etiqueta)}</td><td align="right" style="padding:6px 0 6px 12px;border-bottom:1px solid #eeeeee;${FUENTE};font-size:14px;color:#1a1a1a;white-space:nowrap${f.fuerte ? ';font-weight:bold' : ''}">${parrafoHtml(f.valor)}</td></tr>`,
        )
        .join('')}</table>`;
    case 'boton': {
      const url = urlSegura(b.url);
      if (!url) return '';
      return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="background:${COLOR_MARCA};border-radius:6px"><a href="${esc(url)}" style="display:inline-block;padding:12px 24px;${FUENTE};font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none">${esc(b.texto)}</a></td></tr></table><p style="margin:0 0 16px;${FUENTE};font-size:12px;line-height:1.4;color:#6b6b6b">Si el botón no funciona, copia este enlace en tu navegador:<br><a href="${esc(url)}" style="color:${COLOR_MARCA};word-break:break-all">${esc(url)}</a></p>`;
    }
  }
}

function pieHtml(t: DatosTienda) {
  const lineas: string[] = [];
  if (t.direccion) lineas.push(esc(t.direccion));
  if (t.horario) lineas.push(esc(t.horario));
  const contacto: string[] = [];
  if (t.telefono) contacto.push(`Teléfono ${esc(t.telefono)}`);
  for (const w of t.whatsapps) contacto.push(`<a href="https://wa.me/${esc(w.numero)}" style="color:${COLOR_MARCA}">WhatsApp ${esc(w.texto)}</a>`);
  if (t.email) contacto.push(`<a href="mailto:${esc(t.email)}" style="color:${COLOR_MARCA}">${esc(t.email)}</a>`);
  if (contacto.length) lineas.push(contacto.join(' · '));
  const url = urlSegura(t.url);
  if (url) lineas.push(`<a href="${esc(url)}" style="color:${COLOR_MARCA}">${esc(url.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>`);
  return `<p style="margin:0 0 6px;${FUENTE};font-size:13px;font-weight:bold;color:#1a1a1a">${esc(t.nombreCompleto)}</p>${lineas.map((l) => `<p style="margin:0 0 4px;${FUENTE};font-size:12px;line-height:1.5;color:#6b6b6b">${l}</p>`).join('')}`;
}

function html(t: DatosTienda, asunto: string, c: Contenido) {
  const cuerpo = [
    `<h1 style="margin:0 0 16px;${FUENTE};font-size:22px;line-height:1.3;color:#1a1a1a">${esc(c.titulo)}</h1>`,
    c.saludo ? `<p style="margin:0 0 16px;${FUENTE};font-size:15px;color:#1a1a1a">${esc(c.saludo)}</p>` : '',
    ...c.bloques.map(bloqueHtml),
    c.cierre ? `<p style="margin:0 0 16px;${FUENTE};font-size:15px;line-height:1.5;color:#1a1a1a">${parrafoHtml(c.cierre)}</p>` : '',
  ].join('\n');
  const inicio = urlSegura(t.url);
  const logo = `<span style="${FUENTE};font-size:22px;font-weight:bold;letter-spacing:.5px;color:#ffffff">${esc(t.nombre)}</span>${t.lema ? `<br><span style="${FUENTE};font-size:12px;color:#ffe3e3">${esc(t.lema)}</span>` : ''}`;
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(asunto)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f4">
${c.preencabezado ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(c.preencabezado)}</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden">
<tr><td style="background:${COLOR_MARCA};padding:20px 24px">${inicio ? `<a href="${esc(inicio)}" style="text-decoration:none">${logo}</a>` : logo}</td></tr>
<tr><td style="padding:28px 24px 12px">
${cuerpo}
</td></tr>
<tr><td style="padding:16px 24px 24px;border-top:1px solid #eeeeee">${pieHtml(t)}</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

/* ---------- Texto plano ---------- */

function bloqueTexto(b: Bloque): string {
  switch (b.tipo) {
    case 'parrafo':
    case 'aviso':
      return b.texto;
    case 'tabla':
      return [...(b.titulo ? [`${b.titulo}:`] : []), ...b.filas.map((f) => `- ${f.etiqueta}: ${f.valor}`)].join('\n');
    case 'boton': {
      const url = urlSegura(b.url);
      return url ? `${b.texto}: ${url}` : '';
    }
  }
}

function texto(t: DatosTienda, c: Contenido) {
  const pie = [
    t.nombreCompleto,
    t.direccion,
    t.horario,
    t.telefono ? `Teléfono ${t.telefono}` : '',
    ...t.whatsapps.map((w) => `WhatsApp ${w.texto}: https://wa.me/${w.numero}`),
    t.email ?? '',
    urlSegura(t.url) ?? '',
  ].filter(Boolean);
  return [
    ...(c.saludo ? [c.saludo, ''] : []),
    c.titulo,
    '',
    ...c.bloques.map(bloqueTexto).filter(Boolean).flatMap((b) => [b, '']),
    ...(c.cierre ? [c.cierre, ''] : []),
    '--',
    ...pie,
  ].join('\n');
}

/** Arma el correo completo (asunto, HTML y texto) con el diseño de la marca. */
export function armarCorreo(tienda: DatosTienda, asunto: string, c: Contenido): CorreoArmado {
  return { asunto, html: html(tienda, asunto, c), texto: texto(tienda, c) };
}
