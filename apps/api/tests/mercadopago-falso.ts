/** Mercado Pago falso para las pruebas de la matriz (docs/MERCADOPAGO.md): preferencias, pagos y avisos firmados. */
import { createHmac } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import express from 'express';
import supertest from 'supertest';
import type { NuevoPedido } from '@motos360/shared';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import type { Correo } from '../src/lib/correo';
import { crearLogger } from '../src/lib/logger';
import { EnvioCorreoModel } from '../src/modules/correos/tope-destinatario';
import { crearPagos } from '../src/modules/pedidos/pedidos.routes';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { ORIGEN } from './ayuda';

const SECRETO = 'secreto-de-webhook';

export interface PagoFalso {
  status: string;
  status_detail?: string;
  transaction_amount: number;
  transaction_amount_refunded?: number;
  currency_id: string;
}

export type Escenario = Awaited<ReturnType<typeof crearEscenario>>;

/** Catálogo cargado, venta en línea encendida y la API conectada a un Mercado Pago falso. */
export async function crearEscenario() {
  const pagos = new Map<string, PagoFalso & Record<string, unknown>>();
  let falla = false;
  let consultas = 0;
  /** Pedidos buscados por external_reference. */
  const busquedas: string[] = [];
  let preferencias = 0;
  const servidor = express()
    .use(express.json())
    .use((_req, res, next) => {
      if (falla) res.status(500).json({ message: 'internal error' });
      else next();
    })
    .post('/checkout/preferences', (_req, res) => {
      const id = `pref-${++preferencias}`;
      res.status(201).json({ id, init_point: `https://www.mercadopago.cl/checkout?pref_id=${id}` });
    })
    .get('/v1/payments/search', (req, res) => {
      busquedas.push(String(req.query.external_reference));
      const results = [...pagos.values()].filter((p) => p.external_reference === req.query.external_reference).reverse();
      res.json({ paging: { total: results.length, limit: 30, offset: 0 }, results });
    })
    .get('/v1/payments/:id', (req, res) => {
      consultas++;
      const p = pagos.get(req.params.id);
      if (p) res.json(p);
      else res.status(404).json({ message: 'not found' });
    })
    .listen(0, '127.0.0.1');
  await new Promise((r) => servidor.once('listening', r));

  await cargarCatalogoInicial();
  await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });

  const correos: Correo[] = [];
  const env = leerEnv({
    NODE_ENV: 'test',
    MONGODB_URI: 'mongodb://x',
    JWT_SECRET: 'p'.repeat(40),
    CORS_ORIGINS: ORIGEN,
    TIENDA_URL: 'https://motos360.cl',
    MP_ACCESS_TOKEN: 'TEST-123',
    MP_WEBHOOK_SECRET: SECRETO,
    MP_API_URL: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`,
    AVISO_SOLICITUDES_A: 'dueno@motos360.cl',
    PEDIDOS_PENDIENTES_MAX: '1000',
  });
  const log = crearLogger('silent', false);
  const cartero = { activo: true, enviar: async (c: Correo) => void correos.push(c) };
  const pagosApi = crearPagos(env, cartero, log);
  const app = crearApp({ env, log, factorLimites: 100, cartero, pagos: pagosApi });

  const tienda = (r: supertest.Test) => r.set('Origin', ORIGEN).set('X-Motos360', '1');
  const pedir = (extra: Partial<NuevoPedido> = {}) =>
    tienda(supertest(app).post('/v1/pedidos')).send({
      items: [{ productoId: 'motor-baterias-02', cantidad: 1 }],
      cliente: { nombre: 'Ana Rojas', email: 'ana@correo.cl', telefono: '+56 9 1234 5678' },
      despacho: { tipo: 'retiro' },
      aceptaTerminos: true,
      ...extra,
    });

  /** Los correos salen en segundo plano: se les da un momento. */
  const correosListos = () => new Promise((r) => setTimeout(r, 200));

  return {
    app,
    log,
    /** Lo que usa la tarea programada. */
    pagosApi,
    busquedas,
    correos,
    correosListos,
    pedir,
    crear: async (extra?: Partial<NuevoPedido>) => (await pedir(extra).expect(201)).body as { numero: string; total: number; token: string; urlPago: string | null },
    /** Registra un pago en Mercado Pago (aprobado si no se dice otra cosa) y devuelve su número. */
    pago(numero: string, monto: number, extra: Partial<PagoFalso> = {}) {
      const id = String(5_000_000 + pagos.size);
      pagos.set(id, { id: Number(id), status: 'approved', external_reference: numero, transaction_amount: monto, currency_id: 'CLP', date_approved: new Date().toISOString(), ...extra });
      return id;
    },
    cambiarPago(id: string, cambio: Partial<PagoFalso>) {
      Object.assign(pagos.get(id)!, cambio);
    },
    /** Aviso firmado como lo hace Mercado Pago. */
    avisar(id: string, clave = SECRETO) {
      const ts = String(Math.floor(Date.now() / 1000));
      const v1 = createHmac('sha256', clave).update(`id:${id};request-id:req-${id};ts:${ts};`).digest('hex');
      return supertest(app)
        .post(`/v1/pagos/mercadopago/aviso?type=payment&data.id=${id}`)
        .set('x-signature', `ts=${ts},v1=${v1}`)
        .set('x-request-id', `req-${id}`)
        .send({ type: 'payment', data: { id } });
    },
    /** Aviso del tema Contracargos: lo firma con el id del contracargo y trae el pago en el cuerpo. */
    avisarContracargo(idPago: string, id = 'CB-0001ab') {
      const ts = String(Math.floor(Date.now() / 1000));
      const v1 = createHmac('sha256', SECRETO).update(`id:${id.toLowerCase()};request-id:req-cb;ts:${ts};`).digest('hex');
      return supertest(app)
        .post(`/v1/pagos/mercadopago/aviso?type=topic_chargebacks_wh&data.id=${id}`)
        .set('x-signature', `ts=${ts},v1=${v1}`)
        .set('x-request-id', 'req-cb')
        .send({ type: 'topic_chargebacks_wh', actions: ['changed_case_status'], data: { id, payment_id: Number(idPago) } });
    },
    verificar: (numero: string, token: string, idPago: string) => tienda(supertest(app).post(`/v1/pedidos/${numero}/verificar?t=${token}`)).send({ idPago }),
    /** Correos de "pago recibido" (cliente) y "pedido pagado" (tienda) de un pedido. */
    async correosDePago(numero: string) {
      await correosListos();
      return correos.filter((c) => c.asunto.includes(numero) && /^(Pago recibido|Pedido pagado)/.test(c.asunto)).length;
    },
    /** Correos "Revisar el pago" que recibió la tienda por un pedido. */
    async correosDeRevision(numero: string) {
      await correosListos();
      return correos.filter((c) => c.asunto === `Revisar el pago del pedido ${numero}`);
    },
    consultas: () => consultas,
    fallar: (si: boolean) => void (falla = si),
    async reiniciar() {
      falla = false;
      await correosListos();
      correos.length = 0;
      await EnvioCorreoModel.deleteMany({});
    },
    cerrar: () => servidor.close(),
  };
}
