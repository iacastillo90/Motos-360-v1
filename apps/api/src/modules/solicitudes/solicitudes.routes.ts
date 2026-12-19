import { Router, type Request } from 'express';
import { type Solicitud, contactoSchema, formatearPesos, mayoristaSchema, newsletterSchema, reservaMotoSchema } from '@motos360/shared';
import type { z } from 'zod';
import type { Cartero } from '../../lib/correo';
import type { Limites } from '../../middlewares/limites';
import { validarBody } from '../../middlewares/validar';
import * as solicitudes from './solicitudes.service';

/** Si un bot llenó el campo trampa, se responde como si todo saliera bien, sin guardar nada. */
const esBot = (req: Request) => typeof req.body?.sitioWeb === 'string' && req.body.sitioWeb.length > 0;
const respuestaFalsa = (tipo: string) => ({ numero: `${tipo}-0000-0000`, tipo, creadaEn: new Date().toISOString() });

/** POST /v1/solicitudes/* — formularios públicos del sitio. */
export function rutasSolicitudes(limites: Limites, cartero: Cartero, avisarA: string[]) {
  const r = Router();
  r.use(limites.formularios);

  /** Aviso al dueño, sin hacer esperar al cliente. */
  const avisar = (s: Solicitud) => {
    if (!cartero.activo || !avisarA.length) return;
    void cartero.enviar({
      para: avisarA,
      asunto: `Nueva solicitud ${s.numero}: ${s.titulo}`,
      texto: solicitudes.textoAviso(s),
      responderA: s.email || undefined,
    });
  };

  r.post('/contacto', validarBody(contactoSchema), async (req, res) => {
    if (esBot(req)) return void res.status(201).json(respuestaFalsa('K'));
    const b = req.body as z.infer<typeof contactoSchema>;
    const s = await solicitudes.crear({
      tipo: 'contacto',
      titulo: b.motivo ? `Contacto · ${b.motivo}` : 'Contacto',
      nombre: b.nombre,
      email: b.email,
      telefono: b.telefono,
      datos: { Nombre: b.nombre, Correo: b.email, 'Teléfono': b.telefono ?? '', Motivo: b.motivo, Mensaje: b.mensaje },
      ip: req.ip,
    });
    avisar(s);
    res.status(201).json(solicitudes.resumen(s));
  });

  r.post('/mayorista', validarBody(mayoristaSchema), async (req, res) => {
    if (esBot(req)) return void res.status(201).json(respuestaFalsa('C'));
    const b = req.body as z.infer<typeof mayoristaSchema>;
    const s = await solicitudes.crear({
      tipo: 'mayorista',
      titulo: `Lista mayorista · ${b.razonSocial}`,
      nombre: b.contacto,
      email: b.email,
      telefono: b.telefono,
      datos: {
        'Razón social': b.razonSocial, RUT: b.rut, 'Tipo de negocio': b.tipoNegocio, Contacto: b.contacto,
        Ciudad: b.ciudad, Correo: b.email, 'Teléfono': b.telefono, Intereses: b.intereses.join(', '), Volumen: b.volumen, Comentarios: b.comentarios,
      },
      ip: req.ip,
    });
    avisar(s);
    res.status(201).json(solicitudes.resumen(s));
  });

  r.post('/reserva-moto', validarBody(reservaMotoSchema), async (req, res) => {
    if (esBot(req)) return void res.status(201).json(respuestaFalsa('R'));
    const b = req.body as z.infer<typeof reservaMotoSchema>;
    const m = await solicitudes.datosMoto(b.motoId);
    const s = await solicitudes.crear({
      tipo: 'reserva-moto',
      titulo: `${m.nombre} (${m.anio})`,
      nombre: b.nombre,
      email: b.email ?? '',
      telefono: b.telefono,
      motoSlug: b.motoId,
      datos: {
        Moto: `${m.nombre} (${m.anio})`, Nombre: b.nombre, Correo: b.email ?? '', 'Teléfono': b.telefono,
        'Fecha preferida': b.fechaVisita ? b.fechaVisita.split('-').reverse().join('-') : '',
        Comentario: b.comentario, 'Precio de lista': m.precio > 0 ? formatearPesos(m.precio) : 'A consultar',
      },
      ip: req.ip,
    });
    avisar(s);
    res.status(201).json(solicitudes.resumen(s));
  });

  r.post('/newsletter', validarBody(newsletterSchema), async (req, res) => {
    if (esBot(req)) return void res.status(201).json({ ok: true });
    await solicitudes.suscribir((req.body as { email: string }).email, req.ip);
    res.status(201).json({ ok: true });
  });

  return r;
}
