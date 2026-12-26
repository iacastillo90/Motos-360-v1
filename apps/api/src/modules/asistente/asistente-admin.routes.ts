import { Router } from 'express';
import { z } from 'zod';
import {
  configIaSchema, convertirSinRespuestaSchema, estadoSinRespuestaSchema, panelAsistenteSchema, probarAsistenteSchema, tokenIaSchema, ESTADOS_SIN_RESPUESTA, PROVEEDORES_IA,
  type AsistenteSitio, type ConfigAsistente, type ConfigIa, type ConversionSinRespuesta, type EstadoSinRespuesta, type ProveedorIaId,
} from '@motos360/shared';
import { validarBody } from '../../middlewares/validar';
import { contexto } from '../agentes/mcp.routes';
import { registrarCambio } from '../auditoria/auditoria.service';
import { exigirPermiso } from '../auth/auth.middleware';
import { cargarDatos } from './datos';
import type { ServicioIa } from './ia/servicio';
import { borrarConversacion, cambiarEstadoSinRespuesta, convertirSinRespuesta, guardarPanel, leerPanel, listarSinRespuesta, probarTexto } from './panel';

const numeroChat = z.string().regex(/^A-\d{4}-\d{4,6}$/, 'Conversación no válida');
const idSinRespuesta = z.string().regex(/^[a-f0-9]{24}$/, 'Pregunta no válida');
const filtroSinRespuesta = z.object({
  estado: z.enum(ESTADOS_SIN_RESPUESTA).default('pendiente'),
  pagina: z.coerce.number().int().min(1).max(1000).default(1),
});

/**
 * /v1/admin/asistente — Panel → Asistente (tarea 5.5).
 * - Configurar, convertir preguntas sin respuesta, probar y borrar una conversación: asistente.configurar
 *   (solo el dueño).
 * - Ver las preguntas sin respuesta y marcarlas resueltas o ignoradas: solicitudes.gestionar (dueño y
 *   vendedor, como en docs/CHATBOT.md 7.4: el vendedor es quien mejor sabe qué preguntan los clientes).
 * Las conversaciones se atienden en /v1/admin/solicitudes?tipo=chat (solicitudes.gestionar).
 */
export function rutasAsistenteAdmin(ia: ServicioIa) {
  const r = Router();

  r.get('/', exigirPermiso('asistente.configurar'), async (_req, res) => {
    res.json(await leerPanel());
  });

  /** Reemplaza la configuración completa (encendido, sinónimos, preguntas frecuentes, pesos y umbral...). */
  r.put('/', exigirPermiso('asistente.configurar'), validarBody(panelAsistenteSchema), async (req, res) => {
    const { panel, cambioActivo } = await guardarPanel(req.body as { sitio: AsistenteSitio; config: ConfigAsistente }, req.sesion?.email);
    const accion = cambioActivo ? (panel.sitio.activo ? 'asistente.encendido' : 'asistente.apagado') : 'asistente.editado';
    await registrarCambio(req, { accion, entidad: 'asistente', entidadId: 'asistente', detalle: { activo: panel.sitio.activo, umbral: panel.config.umbral } });
    req.log.info({ usuario: req.sesion?.email, activo: panel.sitio.activo }, 'Asistente configurado');
    res.json(panel);
  });

  r.get('/sin-respuesta', exigirPermiso('solicitudes.gestionar'), async (req, res) => {
    res.json(await listarSinRespuesta(filtroSinRespuesta.parse(req.query)));
  });

  r.patch('/sin-respuesta/:id', exigirPermiso('solicitudes.gestionar'), validarBody(estadoSinRespuestaSchema), async (req, res) => {
    res.json(await cambiarEstadoSinRespuesta(idSinRespuesta.parse(req.params.id), (req.body as { estado: EstadoSinRespuesta }).estado));
  });

  /** Convierte la pregunta en palabra clave de una pregunta frecuente, en una pregunta nueva o en sinónimo. */
  r.post('/sin-respuesta/:id/convertir', exigirPermiso('asistente.configurar'), validarBody(convertirSinRespuestaSchema), async (req, res) => {
    const c = req.body as ConversionSinRespuesta;
    const x = await convertirSinRespuesta(idSinRespuesta.parse(req.params.id), c, req.sesion?.email);
    await registrarCambio(req, { accion: `asistente.${c.destino}`, entidad: 'asistente', entidadId: 'asistente', detalle: { destino: x.detalle, palabra: c.palabra } });
    res.json(x);
  });

  /** Qué respondería el asistente a un texto, con la configuración guardada y sin guardar nada (funciona apagado). */
  r.post('/probar', exigirPermiso('asistente.configurar'), validarBody(probarAsistenteSchema), async (req, res) => {
    res.json(await probarTexto((req.body as { texto: string }).texto, contexto(req), ia));
  });

  /* Modo con IA (9.3): modo, proveedor, topes y token. La API nunca devuelve un token. */

  r.get('/ia', exigirPermiso('asistente.configurar'), async (req, res) => {
    res.json(await ia.panel(await cargarDatos(contexto(req))));
  });

  r.put('/ia', exigirPermiso('asistente.configurar'), validarBody(configIaSchema), async (req, res) => {
    const c = req.body as ConfigIa;
    const panel = await ia.guardar(c, await cargarDatos(contexto(req)), req.sesion?.email);
    await registrarCambio(req, { accion: 'asistente.ia-editada', entidad: 'asistente', entidadId: 'ia', detalle: { ...c } });
    res.json(panel);
  });

  r.put('/ia/token', exigirPermiso('asistente.configurar'), validarBody(tokenIaSchema), async (req, res) => {
    const { proveedor, token } = req.body as { proveedor: ProveedorIaId; token: string };
    await ia.guardarToken(proveedor, token, req.sesion?.email);
    await registrarCambio(req, { accion: 'asistente.ia-token-guardado', entidad: 'asistente', entidadId: 'ia', detalle: { proveedor } });
    res.json(await ia.panel(await cargarDatos(contexto(req))));
  });

  r.delete('/ia/token/:proveedor', exigirPermiso('asistente.configurar'), async (req, res) => {
    const proveedor = z.enum(PROVEEDORES_IA, 'Proveedor no válido').parse(req.params.proveedor);
    const { apagado } = await ia.borrarToken(proveedor, req.sesion?.email);
    await registrarCambio(req, { accion: 'asistente.ia-token-borrado', entidad: 'asistente', entidadId: 'ia', detalle: { proveedor, apagado } });
    res.json(await ia.panel(await cargarDatos(contexto(req))));
  });

  r.post('/ia/probar', exigirPermiso('asistente.configurar'), async (_req, res) => {
    res.json(await ia.probarConexion());
  });

  /** Borrado real de una conversación, para una solicitud de supresión de datos (Ley 21.719). */
  r.delete('/conversaciones/:numero', exigirPermiso('asistente.configurar'), async (req, res) => {
    const numero = numeroChat.parse(req.params.numero);
    await borrarConversacion(numero);
    await registrarCambio(req, { accion: 'asistente.conversacion-borrada', entidad: 'asistente', entidadId: numero });
    req.log.info({ usuario: req.sesion?.email, numero }, 'Conversación del asistente borrada');
    res.json({ ok: true });
  });

  return r;
}
