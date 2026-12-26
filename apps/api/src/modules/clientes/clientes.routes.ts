import { Router } from 'express';
import { z } from 'zod';
import { buscarPersonaSchema, datosPersonaSchema, filtroClientesSchema, type ResultadoBorradoDatos, type SeleccionDatosPersona } from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { ZONA_CHILE } from '../../lib/zona-horaria';
import { validarBody } from '../../middlewares/validar';
import { registrarCambio } from '../auditoria/auditoria.service';
import { exigirPermiso } from '../auth/auth.middleware';
import { exportarClientes, listarClientes } from './clientes.service';
import { borrarDatos, buscarDatos, exportarDatos } from './datos-persona.service';

const filtroPagina = filtroClientesSchema.extend({ pagina: z.coerce.number().int().min(1).max(10_000).default(1) });

const diaChile = () => new Date().toLocaleDateString('sv-SE', { timeZone: ZONA_CHILE });

/** /v1/admin/clientes — lista de clientes y su descarga a Excel (tarea 4.4). */
export function rutasClientes() {
  const r = Router();

  r.get('/', exigirPermiso('clientes.ver'), async (req, res) => {
    const { pagina, ...filtro } = filtroPagina.parse(req.query);
    res.json(await listarClientes(filtro, pagina));
  });

  /** Son datos personales: queda en el registro quién los descargó y cuántos, no cuáles. */
  r.get('/exportar', exigirPermiso('clientes.ver'), async (req, res) => {
    const { datos, total } = await exportarClientes(filtroClientesSchema.parse(req.query));
    await registrarCambio(req, { accion: 'clientes.exportados', entidad: 'cliente', entidadId: 'Excel', detalle: { clientes: total } });
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.attachment(`motos360-clientes-${diaChile()}.xlsx`);
    res.send(Buffer.from(datos));
  });

  // Datos de una persona. Siempre por POST: su correo o teléfono no pueden quedar en la URL ni en los logs de acceso
  r.post('/datos', exigirPermiso('clientes.datos'), validarBody(buscarPersonaSchema), async (req, res) => {
    res.json(await buscarDatos((req.body as { id: string }).id));
  });

  r.post('/datos/exportar', exigirPermiso('clientes.datos'), validarBody(datosPersonaSchema), async (req, res) => {
    const { datos, total } = await exportarDatos(req.body as SeleccionDatosPersona);
    await registrarCambio(req, { accion: 'cliente.datos-entregados', entidad: 'cliente', entidadId: 'una persona', detalle: { registros: total } });
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.attachment(`motos360-datos-personales-${diaChile()}.xlsx`);
    res.send(Buffer.from(datos));
  });

  /** No se puede deshacer. En el registro quedan los números de lo borrado, nunca de quién era. */
  r.post('/datos/borrar', exigirPermiso('clientes.datos'), validarBody(datosPersonaSchema), async (req, res) => {
    const b = await borrarDatos(req.body as SeleccionDatosPersona);
    const lista = (x: string[]) => (x.length ? x.join(', ') : undefined);
    await registrarCambio(req, {
      accion: 'cliente.datos-borrados',
      entidad: 'cliente',
      entidadId: 'una persona',
      detalle: { borrados: lista(b.borrados), anonimizados: lista(b.anonimizados), conservados: lista(b.conservados) },
    });
    for (const err of b.fallas) req.log.error({ err }, 'No se pudo borrar un registro de una persona');
    if (b.fallas.length) throw new ErrorHttp(500, 'Algunos datos no se pudieron borrar. Vuelve a buscar a la persona e inténtalo de nuevo.');
    const r: ResultadoBorradoDatos = { borrados: b.borrados.length, anonimizados: b.anonimizados.length, conservados: b.conservados.length };
    res.json(r);
  });

  return r;
}
