import { Router } from 'express';
import { z } from 'zod';
import { filtroClientesSchema } from '@motos360/shared';
import { ZONA_CHILE } from '../../lib/zona-horaria';
import { registrarCambio } from '../auditoria/auditoria.service';
import { exigirPermiso } from '../auth/auth.middleware';
import { exportarClientes, listarClientes } from './clientes.service';

const filtroPagina = filtroClientesSchema.extend({ pagina: z.coerce.number().int().min(1).max(10_000).default(1) });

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
    const dia = new Date().toLocaleDateString('sv-SE', { timeZone: ZONA_CHILE });
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.attachment(`motos360-clientes-${dia}.xlsx`);
    res.send(Buffer.from(datos));
  });

  return r;
}
