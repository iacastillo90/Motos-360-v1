import { Router } from 'express';
import { z } from 'zod';
import { cambioUsuarioSchema, nuevoUsuarioSchema, type CambioUsuario, type NuevoUsuario } from '@motos360/shared';
import { validarBody } from '../../middlewares/validar';
import { registrarCambio } from '../auditoria/auditoria.service';
import { exigirPermiso } from '../auth/auth.middleware';
import { cambiarUsuario, crearUsuario, listarUsuarios } from './usuarios.service';

const ID = z.string().regex(/^[a-f0-9]{24}$/, 'Usuario no válido');

/** /v1/admin/usuarios — gestión de usuarios del panel (solo quien tiene usuarios.gestionar). */
export function rutasUsuarios() {
  const r = Router();

  r.get('/', exigirPermiso('usuarios.gestionar'), async (_req, res) => {
    res.json(await listarUsuarios());
  });

  r.post('/', exigirPermiso('usuarios.gestionar'), validarBody(nuevoUsuarioSchema), async (req, res) => {
    const u = await crearUsuario(req.body as NuevoUsuario);
    await registrarCambio(req, { accion: 'usuario.creado', entidad: 'usuario', entidadId: u.email, detalle: { rol: u.rol } });
    req.log.info({ email: u.email, rol: u.rol, usuario: req.sesion?.email }, 'Usuario del panel creado');
    res.status(201).json(u);
  });

  r.patch('/:id', exigirPermiso('usuarios.gestionar'), validarBody(cambioUsuarioSchema), async (req, res) => {
    const { antes, despues } = await cambiarUsuario(ID.parse(req.params.id), req.body as CambioUsuario, req.sesion!.sub);
    const detalle: Record<string, string | boolean> = {};
    if (antes.rol !== despues.rol) Object.assign(detalle, { rolAntes: antes.rol, rol: despues.rol });
    if (antes.activo !== despues.activo) detalle.activo = despues.activo;
    if (antes.nombre !== despues.nombre) detalle.nombre = despues.nombre;
    if (Object.keys(detalle).length) {
      const accion = antes.activo !== despues.activo ? (despues.activo ? 'usuario.activado' : 'usuario.desactivado') : antes.rol !== despues.rol ? 'usuario.rol' : 'usuario.editado';
      await registrarCambio(req, { accion, entidad: 'usuario', entidadId: despues.email, detalle });
      req.log.info({ email: despues.email, ...detalle, usuario: req.sesion?.email }, 'Usuario del panel actualizado');
    }
    res.json(despues);
  });

  return r;
}
