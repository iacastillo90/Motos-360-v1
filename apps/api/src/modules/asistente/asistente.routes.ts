import { Router, type Request } from 'express';
import { contactoAsistenteSchema, eventoAsistenteSchema, mensajeAsistenteSchema, type MensajeAsistente } from '@motos360/shared';
import type { z } from 'zod';
import type { Cartero } from '../../lib/correo';
import type { Limites } from '../../middlewares/limites';
import { validarBody } from '../../middlewares/validar';
import { contexto } from '../agentes/mcp.routes';
import { textoAviso } from '../solicitudes/solicitudes.service';
import type { ServicioIa } from './ia/servicio';
import { atenderMensaje, guardarContacto, registrarEvento } from './conversaciones';

/** Si un bot llenó el campo trampa, se responde como si todo saliera bien, sin guardar nada. */
const esBot = (req: Request) => typeof req.body?.sitioWeb === 'string' && req.body.sitioWeb.length > 0;

/**
 * POST /v1/asistente/* — asistente de la tienda (público, detrás de exigirMismoOrigen como los formularios).
 * Límites por IP de docs/CHATBOT.md, sección 9.
 */
export function rutasAsistente(limites: Limites, cartero: Cartero, avisarA: string[], ia?: ServicioIa) {
  const r = Router();

  r.post('/mensajes', limites.asistente, limites.asistenteDia, limites.asistenteNuevas, validarBody(mensajeAsistenteSchema), async (req, res) => {
    res.json(await atenderMensaje(req.body as MensajeAsistente, contexto(req), req.ip, ia));
  });

  r.post('/eventos', limites.asistenteDia, validarBody(eventoAsistenteSchema), async (req, res) => {
    res.json(await registrarEvento(req.body as z.infer<typeof eventoAsistenteSchema>, contexto(req)));
  });

  r.post('/contacto', limites.formularios, async (req, res) => {
    if (esBot(req)) return void res.status(201).json({ enlaceWhatsapp: '', texto: '' });
    const b = contactoAsistenteSchema.parse(req.body ?? {});
    const { enlaceWhatsapp, texto, solicitud, avisar } = await guardarContacto(b, contexto(req));
    // Aviso al dueño solo si el chat quedó "lista para comprar" con nombre y teléfono, sin hacer esperar al cliente
    if (avisar && cartero.activo && avisarA.length) {
      void cartero.enviar({ para: avisarA, asunto: `Chat listo para comprar ${solicitud.numero}: ${solicitud.titulo}`, texto: textoAviso(solicitud) });
    }
    res.status(201).json({ enlaceWhatsapp, texto });
  });

  return r;
}
