import { Router } from 'express';
import { z } from 'zod';
import { archivarSolicitudSchema, borrarFotosSchema, edicionItemSchema, estadoSolicitudSchema, familiaIdSchema, familiaSchema, fichaMotoSchema, fichaProductoSchema, nuevaMotoSchema, nuevoProductoSchema, TIPOS_SOLICITUD, ESTADOS_SOLICITUD, ETIQUETAS_CHAT, type ResultadoLimpiezaFotos } from '@motos360/shared';
import { validarBody } from '../../middlewares/validar';
import { registrarCambio } from '../auditoria/auditoria.service';
import { exigirPermiso } from '../auth/auth.middleware';
import { subirFoto } from '../fotos/fotos.routes';
import { borrarFotosSinUso, listarFotosSinUso } from '../fotos/limpieza.service';
import * as solicitudes from '../solicitudes/solicitudes.service';
import * as familias from './familias.service';
import * as items from './items.service';

const tipo = z.enum(['producto', 'moto']);
const idSolicitud = z.string().regex(/^[a-f0-9]{24}$/, 'Solicitud no válida');
const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/, 'Producto no válido');

/**
 * Rutas del panel. Todas exigen sesión (se monta detrás de exigirSesion) y cada una pide su permiso
 * (lista por rol en packages/shared/src/permisos.ts).
 */
export function rutasAdmin() {
  const r = Router();
  // Cache-Control: no-store lo pone app.ts para todo /v1/admin (hallazgo B5)

  r.get('/items', exigirPermiso('catalogo.ver'), async (_req, res) => {
    res.json(await items.listarItems());
  });

  r.get('/items/:tipo/:slug', exigirPermiso('catalogo.ver'), async (req, res) => {
    res.json(await items.obtenerItem(tipo.parse(req.params.tipo), slug.parse(req.params.slug)));
  });

  /** Reemplaza la edición del producto o moto (lo que no viene vuelve al original). */
  r.put('/items/:tipo/:slug', exigirPermiso('catalogo.editar'), validarBody(edicionItemSchema), async (req, res) => {
    const item = await items.editarItem(tipo.parse(req.params.tipo), slug.parse(req.params.slug), req.body);
    await registrarCambio(req, { accion: 'item.editado', entidad: item.tipo, entidadId: item.id, detalle: { precio: item.precio, oculto: item.oculto } });
    req.log.info({ tipo: item.tipo, id: item.id, usuario: req.sesion?.email }, 'Producto editado');
    res.json(item);
  });

  r.post('/items/:tipo/:slug/restaurar', exigirPermiso('catalogo.editar'), async (req, res) => {
    const item = await items.restaurarItem(tipo.parse(req.params.tipo), slug.parse(req.params.slug));
    await registrarCambio(req, { accion: 'item.restaurado', entidad: item.tipo, entidadId: item.id });
    req.log.info({ tipo: item.tipo, id: item.id, usuario: req.sesion?.email }, 'Producto restaurado');
    res.json(item);
  });

  /** Ficha del producto o moto (stock, marca, familia, compatibilidad, ficha técnica, galería). */
  r.patch('/items/producto/:slug/ficha', exigirPermiso('catalogo.editar'), validarBody(fichaProductoSchema), async (req, res) => {
    const item = await items.editarFichaProducto(slug.parse(req.params.slug), req.body, req.sesion!.email);
    const ficha = 'stock' in item.ficha ? item.ficha : undefined;
    await registrarCambio(req, { accion: 'item.ficha', entidad: 'producto', entidadId: item.id, detalle: { stock: ficha?.stock, stockMinimo: ficha?.stockMinimo, manual: ficha?.manual } });
    res.json(item);
  });
  r.patch('/items/moto/:slug/ficha', exigirPermiso('catalogo.editar'), validarBody(fichaMotoSchema), async (req, res) => {
    const item = await items.editarFichaMoto(slug.parse(req.params.slug), req.body);
    await registrarCambio(req, { accion: 'item.ficha', entidad: 'moto', entidadId: item.id });
    res.json(item);
  });

  r.post('/productos', exigirPermiso('catalogo.editar'), validarBody(nuevoProductoSchema), async (req, res) => {
    const item = await items.crearProducto(req.body, req.sesion!.email);
    await registrarCambio(req, { accion: 'item.creado', entidad: 'producto', entidadId: item.id, detalle: { precio: item.precio } });
    req.log.info({ id: item.id, usuario: req.sesion?.email }, 'Producto creado');
    res.status(201).json(item);
  });
  r.post('/motos', exigirPermiso('catalogo.editar'), validarBody(nuevaMotoSchema), async (req, res) => {
    const item = await items.crearMoto(req.body);
    await registrarCambio(req, { accion: 'item.creado', entidad: 'moto', entidadId: item.id, detalle: { precio: item.precio } });
    req.log.info({ id: item.id, usuario: req.sesion?.email }, 'Moto creada');
    res.status(201).json(item);
  });

  r.delete('/items/:tipo/:slug', exigirPermiso('catalogo.editar'), async (req, res) => {
    const t = tipo.parse(req.params.tipo);
    const s = slug.parse(req.params.slug);
    await items.eliminarItem(t, s);
    await registrarCambio(req, { accion: 'item.borrado', entidad: t, entidadId: s });
    req.log.info({ tipo: t, id: s, usuario: req.sesion?.email }, 'Producto borrado');
    res.json({ ok: true });
  });

  r.get('/familias', exigirPermiso('catalogo.ver'), async (_req, res) => {
    res.json(await familias.listarFamiliasAdmin());
  });
  r.put('/familias/:id', exigirPermiso('catalogo.editar'), validarBody(familiaSchema), async (req, res) => {
    const f = await familias.actualizarFamilia(familiaIdSchema.parse(req.params.id), req.body);
    await registrarCambio(req, { accion: 'familia.editada', entidad: 'familia', entidadId: f.id });
    res.json(f);
  });

  r.post('/familias', exigirPermiso('catalogo.editar'), validarBody(familiaSchema), async (req, res) => {
    const f = await familias.crearFamilia(req.body);
    await registrarCambio(req, { accion: 'familia.creada', entidad: 'familia', entidadId: f.id });
    res.status(201).json(f);
  });
  r.delete('/familias/:id', exigirPermiso('catalogo.editar'), async (req, res) => {
    const id = familiaIdSchema.parse(req.params.id);
    await familias.borrarFamilia(id);
    await registrarCambio(req, { accion: 'familia.borrada', entidad: 'familia', entidadId: id });
    res.json({ ok: true });
  });

  r.post('/fotos', exigirPermiso('catalogo.editar'), ...subirFoto);

  /** Limpieza de fotos sin uso (4.7): primero se ve la lista, después se borran solo las confirmadas. */
  r.get('/fotos/sin-uso', exigirPermiso('fotos.limpiar'), async (_req, res) => {
    res.json(await listarFotosSinUso());
  });
  r.post('/fotos/sin-uso/borrar', exigirPermiso('fotos.limpiar'), validarBody(borrarFotosSchema), async (req, res) => {
    const { borradas, conservadas, fallas } = await borrarFotosSinUso((req.body as { ids: string[] }).ids);
    for (const f of borradas) await registrarCambio(req, { accion: 'foto.borrada', entidad: 'foto', entidadId: f.grande });
    req.log.info({ usuario: req.sesion?.email, borradas: borradas.length, conservadas: conservadas.length }, 'Fotos sin uso borradas');
    if (fallas.length) req.log.error({ err: fallas[0], fallas: fallas.length }, 'No se pudieron borrar algunas fotos sin uso');
    const resultado: ResultadoLimpiezaFotos = { borradas: borradas.length, bytes: borradas.reduce((n, f) => n + f.bytes, 0), conservadas: conservadas.length };
    res.json(resultado);
  });

  const filtro = z.object({
    tipo: z.enum(TIPOS_SOLICITUD).optional(),
    estado: z.enum(ESTADOS_SOLICITUD).optional(),
    /** Solo chats del asistente: "consulta" o "lista-para-comprar". */
    etiqueta: z.enum(ETIQUETAS_CHAT).optional(),
    /** "1" = solo las archivadas. Sin esto, no aparecen. */
    archivadas: z.enum(['1']).transform(() => true).optional(),
    pagina: z.coerce.number().int().min(1).max(1000).default(1),
  });
  r.get('/solicitudes', exigirPermiso('solicitudes.gestionar'), async (req, res) => {
    res.json(await solicitudes.listar(filtro.parse(req.query)));
  });

  r.patch('/solicitudes/:id', exigirPermiso('solicitudes.gestionar'), validarBody(estadoSolicitudSchema), async (req, res) => {
    const s = await solicitudes.cambiarEstado(idSolicitud.parse(req.params.id), req.body);
    await registrarCambio(req, { accion: 'solicitud.estado', entidad: 'solicitud', entidadId: s.numero, detalle: { estado: s.estado } });
    res.json(s);
  });

  r.put('/solicitudes/:id/archivo', exigirPermiso('solicitudes.gestionar'), validarBody(archivarSolicitudSchema), async (req, res) => {
    const { archivada } = req.body as { archivada: boolean };
    const s = await solicitudes.archivar(idSolicitud.parse(req.params.id), archivada);
    await registrarCambio(req, { accion: archivada ? 'solicitud.archivada' : 'solicitud.desarchivada', entidad: 'solicitud', entidadId: s.numero });
    res.json(s);
  });

  /** Borrado real. En el registro quedan solo el número y el tipo, nunca los datos de la persona. */
  r.delete('/solicitudes/:id', exigirPermiso('solicitudes.borrar'), async (req, res) => {
    const s = await solicitudes.borrar(idSolicitud.parse(req.params.id));
    await registrarCambio(req, { accion: 'solicitud.borrada', entidad: 'solicitud', entidadId: s.numero, detalle: { tipo: s.tipo } });
    req.log.info({ usuario: req.sesion?.email, numero: s.numero }, 'Solicitud borrada');
    res.json({ ok: true });
  });

  return r;
}
