/**
 * Rutas de pedidos.
 *
 * Públicas (la tienda):
 *   POST /v1/pedidos                         crea el pedido y entrega el enlace de pago
 *   GET  /v1/pedidos/:numero?t=…             estado del pedido (con el enlace privado)
 *   POST /v1/pedidos/:numero/verificar?t=…   al volver de Mercado Pago, confirma el pago con su id
 * Mercado Pago:
 *   POST /v1/pagos/mercadopago/aviso         notificación de pago (se vuelve a consultar el pago)
 * Prueba local (sin Mercado Pago, nunca en producción):
 *   GET|POST /v1/pagos/simulado/:numero
 * Panel (detrás de exigirAdmin):
 *   GET /v1/admin/pedidos · GET /v1/admin/pedidos/:numero · PATCH /v1/admin/pedidos/:numero
 *   POST /v1/admin/pedidos/:numero/cotizacion   cotiza el despacho (pedidos.cotizar, 3.4)
 *   GET  /v1/admin/pedidos/:numero/mensaje      texto del correo vigente y enlace privado, para copiarlos (WhatsApp)
 *   GET  /v1/admin/pedidos/documentos-pendientes  pagados sin boleta ni factura (3.5A, dashboard 4.1)
 *   POST /v1/admin/pedidos/:numero/documentos      registra boleta, factura o nota de crédito (pedidos.gestionar)
 *   POST /v1/admin/pedidos/:numero/documentos/pdf  sube el PDF del documento (multipart "pdf", máx. 5 MB)
 *   POST /v1/admin/pedidos/:numero/devolucion      registra la devolución del dinero de un pagado y anulado (pedidos.anular)
 * Con sesión del panel:
 *   GET /v1/documentos/:nombre                    el PDF (pedidos.ver; ver documentos-pdf.ts)
 */
import express, { Router, type Request } from 'express';
import { z } from 'zod';
import {
  cambioPedidoSchema,
  cotizacionSchema,
  ESTADOS_PEDIDO,
  MAX_PEDIDOS_PENDIENTES,
  nuevoPedidoSchema,
  registroDevolucionSchema,
  registroDocumentoSchema,
  type Cotizacion,
  type NuevoPedido,
  type RegistroDevolucion,
  type RegistroDocumento,
} from '@motos360/shared';
import type { Env } from '../../config/env';
import type { Cartero } from '../../lib/correo';
import { ErrorHttp } from '../../lib/errores';
import type { Logger } from '../../lib/logger';
import type { Limites } from '../../middlewares/limites';
import { validarBody } from '../../middlewares/validar';
import { registrarCambio } from '../auditoria/auditoria.service';
import { exigirPermiso, exigirPermisoSi } from '../auth/auth.middleware';
import { CORREO_POR_ESTADO, crearAvisosPedido, type AvisosPedido } from '../correos/avisos-pedidos';
import { armar, type IdPlantilla } from '../correos/registro';
import { leerDatosTienda } from '../correos/tienda';
import { guardarPdf, recibirPdf } from './documentos-pdf';
import type { PedidoDoc } from './pedido.model';
import { crearMercadoPago, crearSimulada, crearSinPasarela, elegirPasarela, type Pasarela } from './pasarela';
import * as pedidos from './pedidos.service';

const NUMERO = z.string().regex(/^P-\d{4}-\d{4,6}$/, 'Pedido no válido');
const TOKEN = z.string().regex(/^[A-Za-z0-9_-]{20,64}$/);

export interface Pagos {
  pasarela: Pasarela;
  simulada?: ReturnType<typeof crearSimulada>;
  /** Dirección de la tienda para los enlaces de los correos. */
  tienda: () => string;
  /** Avisos: correos al cliente y al dueño (plantillas en src/modules/correos). */
  avisar: AvisosPedido;
}

/** Arma la pasarela (Mercado Pago o la simulada de desarrollo) y los avisos por correo. */
export function crearPagos(env: Env, cartero: Cartero, log: Logger, pasarela?: Pasarela): Pagos {
  const tienda = () => env.TIENDA_URL ?? env.CORS_ORIGINS[0] ?? 'https://motos360.cl';
  let simulada: ReturnType<typeof crearSimulada> | undefined;
  if (!pasarela) {
    const activa = elegirPasarela(env);
    if (activa === 'mercadopago') {
      pasarela = crearMercadoPago(env);
      log.info({ pasarela: activa }, 'Pagos: Mercado Pago');
    } else if (activa === 'simulada') {
      simulada = crearSimulada(() => (env.API_PUBLIC_URL ?? `http://localhost:${env.PORT}`).replace(/\/$/, ''));
      pasarela = simulada;
      log.warn({ pasarela: activa }, 'Pagos: pago simulado de prueba (PAGO_SIMULADO=true, no cobra nada)');
    } else {
      pasarela = crearSinPasarela();
      if (env.PAGO_SIMULADO) {
        log.error({ pasarela: activa }, 'PAGO_SIMULADO=true se ignora con NODE_ENV=production (o sin NODE_ENV). Quítalo del hosting.');
      }
      log.warn({ pasarela: activa }, 'Pagos: sin MP_ACCESS_TOKEN, la tienda no puede cobrar pedidos en línea');
    }
  }

  return {
    pasarela,
    simulada,
    tienda,
    avisar: crearAvisosPedido({ cartero, tienda, avisarA: env.AVISO_SOLICITUDES_A, log }),
  };
}

/** Si un bot llenó el campo trampa, se responde como si todo saliera bien, sin crear nada. */
const esBot = (req: Request) => typeof req.body?.sitioWeb === 'string' && req.body.sitioWeb.length > 0;

/** `maxPendientes`: pedidos sin pagar que puede tener a la vez una IP o un correo (PEDIDOS_PENDIENTES_MAX). */
export function rutasPedidos(pagos: Pagos, limites: Limites, maxPendientes = MAX_PEDIDOS_PENDIENTES) {
  const r = Router();

  r.post('/', limites.pedidos, validarBody(nuevoPedidoSchema), async (req, res) => {
    if (esBot(req)) {
      res.status(201).json({ numero: 'P-0000-0000', token: 'x'.repeat(32), urlPago: null, total: 0, estado: 'pendiente-pago' });
      return;
    }
    const { pedido, token } = await pedidos.crearPedido(req.body as NuevoPedido, { pasarela: pagos.pasarela, tiendaUrl: pagos.tienda(), ip: req.ip, maxPendientes });
    req.log.info({ numero: pedido.numero, total: pedido.total }, 'Pedido creado');
    pagos.avisar.creado(pedido);
    // Un despacho por cotizar no tiene enlace de pago todavía: la tienda muestra la página del pedido
    res.status(201).json({ numero: pedido.numero, token, urlPago: pedido.pago.urlPago ?? null, total: pedido.total, estado: pedido.estado });
  });

  r.get('/:numero', async (req, res) => {
    const d = await pedidos.obtenerConToken(NUMERO.parse(req.params.numero), TOKEN.catch('').parse(req.query.t));
    res.set('Cache-Control', 'no-store');
    res.json(pedidos.publico(d));
  });

  /** Al volver de Mercado Pago la tienda manda el id del pago; la API lo consulta a Mercado Pago. */
  r.post('/:numero/verificar', limites.formularios, async (req, res) => {
    const d = await pedidos.obtenerConToken(NUMERO.parse(req.params.numero), TOKEN.catch('').parse(req.query.t));
    const idPago = z.string().regex(/^[\w-]{1,40}$/).safeParse(req.body?.idPago);
    // También un pedido anulado sin pagar: la reserva pudo vencer mientras el cliente pagaba (pago tardío)
    const puedePagarse = d.estado === 'pendiente-pago' || (d.estado === 'cancelado' && d.pago.estado !== 'approved');
    if (idPago.success && puedePagarse) {
      const p = await pagos.pasarela.consultarPago(idPago.data);
      // El pago tiene que ser de este mismo pedido
      if (p.numero === d.numero) {
        const resultado = await pedidos.aplicarPago(p);
        if (resultado?.recienPagado) pagos.avisar.pagado(resultado.pedido);
        if (resultado?.revisar) pagos.avisar.revisar(resultado.pedido, resultado.revisar);
      }
    }
    res.set('Cache-Control', 'no-store');
    res.json(pedidos.publico(await pedidos.obtenerConToken(d.numero, String(req.query.t))));
  });

  return r;
}

/** Avisos de Mercado Pago (no pasan por la protección CSRF de la tienda: no los manda un navegador). */
export function rutasAvisosPago(pagos: Pagos, log: Logger, limites: Limites) {
  const r = Router();
  r.post('/mercadopago/aviso', limites.avisoPago, express.json({ limit: '16kb' }), async (req, res) => {
    // Formatos: ?type=payment&data.id=123 (Webhooks) o ?topic=payment&id=123 (IPN), o en el cuerpo
    const q = req.query as Record<string, string | undefined>;
    const cuerpo = (req.body ?? {}) as { type?: string; action?: string; data?: { id?: string | number; payment_id?: string | number } };
    const tipo = q.type ?? q.topic ?? cuerpo.type ?? '';
    const id = String(q['data.id'] ?? q.id ?? cuerpo.data?.id ?? '');
    // Contracargos (topic_chargebacks_wh): el id es el del contracargo (con él se firma) y el pago viene en
    // el cuerpo. Que el cuerpo no vaya firmado no importa: el pago se consulta igual a Mercado Pago.
    const contracargo = /chargeback/.test(tipo);
    const idPago = contracargo ? String(cuerpo.data?.payment_id ?? '') : id;
    if (!(contracargo || /payment/.test(tipo)) || !/^\d{1,30}$/.test(idPago) || !/^[\w-]{1,64}$/.test(id)) {
      res.status(200).json({ ok: true, ignorado: true });
      return;
    }
    if (!pagos.pasarela.avisoValido({ firma: req.get('x-signature'), idSolicitud: req.get('x-request-id') }, id)) {
      log.warn({ id }, 'Aviso de Mercado Pago con firma no válida');
      res.status(401).json({ error: 'Firma no válida' });
      return;
    }
    try {
      const p = await pagos.pasarela.consultarPago(idPago);
      const resultado = await pedidos.aplicarPago(p);
      if (resultado?.recienPagado) {
        log.info({ numero: p.numero, idPago: p.idPago }, 'Pedido pagado');
        pagos.avisar.pagado(resultado.pedido);
      }
      if (resultado?.revisar) {
        log.warn({ numero: p.numero, idPago: p.idPago, estado: p.estado, detalle: p.detalle }, 'Pago para revisar');
        pagos.avisar.revisar(resultado.pedido, resultado.revisar);
      }
      res.status(200).json({ ok: true });
    } catch (err) {
      // Un 500 hace que Mercado Pago reintente más tarde
      log.error({ err, id }, 'No se pudo procesar el aviso de Mercado Pago');
      res.status(500).json({ error: 'Reintentar' });
    }
  });

  // Pago simulado, solo en desarrollo sin Mercado Pago
  const sim = pagos.simulada;
  if (sim) {
    r.use('/simulado', (_req, res, next) => {
      res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action *");
      next();
    });
    const vueltaValida = (v: unknown) => (typeof v === 'string' && v.startsWith(pagos.tienda().replace(/\/$/, '') + '/pedido/') ? v : null);
    /** El enlace privado del pedido (?t=) viaja dentro de la vuelta: sin él no se puede pagar ni ver la página. */
    const pedidoDeLaVuelta = (numero: string, vuelta: string) => pedidos.obtenerConToken(numero, TOKEN.catch('').parse(new URL(vuelta).searchParams.get('t')));
    r.get('/simulado/:numero', async (req, res) => {
      const numero = NUMERO.parse(req.params.numero);
      const vuelta = vueltaValida(req.query.vuelta);
      if (!vuelta) throw new ErrorHttp(400, 'Vuelta no válida');
      await pedidoDeLaVuelta(numero, vuelta);
      const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
      res.type('html').send(`<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Pago de prueba ${numero}</title>
<body style="font-family:system-ui;max-width:28rem;margin:4rem auto;padding:0 1rem">
<h1>Pago de prueba</h1><p>Pedido <b>${numero}</b>. Esta página reemplaza a Mercado Pago en desarrollo: no se cobra nada.</p>
<form method="post"><input type="hidden" name="vuelta" value="${esc(vuelta)}">
<button name="resultado" value="approved" style="padding:.8rem 1.2rem">Aprobar pago</button>
<button name="resultado" value="rejected" style="padding:.8rem 1.2rem">Rechazar pago</button></form></body>`);
    });
    r.post('/simulado/:numero', express.urlencoded({ extended: false, limit: '4kb' }), async (req, res) => {
      const numero = NUMERO.parse(req.params.numero);
      const vuelta = vueltaValida(req.body?.vuelta);
      if (!vuelta) throw new ErrorHttp(400, 'Vuelta no válida');
      const d = await pedidoDeLaVuelta(numero, vuelta);
      const idPago = `${Date.now()}`;
      const estado = req.body?.resultado === 'approved' ? 'approved' : 'rejected';
      sim.pagos.set(idPago, { idPago, estado, numero, monto: d.total, moneda: 'CLP', pagadoEn: estado === 'approved' ? new Date() : undefined });
      const u = new URL(vuelta);
      u.searchParams.set('payment_id', idPago);
      u.searchParams.set('status', estado);
      res.redirect(303, u.toString());
    });
  }
  return r;
}

export function rutasPedidosAdmin(pagos: Pagos) {
  const r = Router();
  const filtros = z.object({
    estado: z.enum(ESTADOS_PEDIDO).optional().catch(undefined),
    q: z.string().max(80).optional().catch(undefined),
    pagina: z.coerce.number().int().min(1).max(1000).optional().catch(undefined),
    /** devolucion=pendiente: pagados y anulados sin la devolución registrada. */
    devolucion: z.literal('pendiente').optional().catch(undefined),
    /** documento=pendiente: pagados sin boleta ni factura (3.5A). */
    documento: z.literal('pendiente').optional().catch(undefined),
  });

  r.get('/', exigirPermiso('pedidos.ver'), async (req, res) => {
    res.json(await pedidos.listarAdmin(filtros.parse(req.query)));
  });

  // Antes de /:numero: documentos tributarios pendientes (3.5A)
  r.get('/documentos-pendientes', exigirPermiso('pedidos.ver'), async (_req, res) => {
    res.json(await pedidos.documentosPendientes());
  });

  r.get('/:numero', exigirPermiso('pedidos.ver'), async (req, res) => {
    res.json(pedidos.aAdmin(await pedidos.obtenerAdmin(NUMERO.parse(req.params.numero)), pagos.tienda()));
  });

  /** Texto del correo que corresponde al estado del pedido y su enlace privado, para mandarlos por WhatsApp. */
  r.get('/:numero/mensaje', exigirPermiso('pedidos.ver'), async (req, res) => {
    const d = await pedidos.obtenerAdmin(NUMERO.parse(req.params.numero));
    const enlace = pedidos.urlPedido(pagos.tienda(), d.numero, d.token);
    const id = correoVigente(d);
    const c = id ? armar(id, { pedido: d, enlace }, await leerDatosTienda()) : null;
    res.set('Cache-Control', 'no-store');
    res.json({ enlace, ...(c && id ? { correo: id, asunto: c.asunto, texto: c.texto } : {}) });
  });

  // Cotizar el despacho (3.4): pasa a "esperando el pago" y el cliente recibe el total y el enlace para pagar
  r.post('/:numero/cotizacion', exigirPermiso('pedidos.cotizar'), validarBody(cotizacionSchema), async (req, res) => {
    const c = req.body as Cotizacion;
    const pedido = await pedidos.cotizarPedido(NUMERO.parse(req.params.numero), c, req.sesion?.email ?? 'panel', { pasarela: pagos.pasarela, tiendaUrl: pagos.tienda() });
    await registrarCambio(req, { accion: 'pedido.cotizado', entidad: 'pedido', entidadId: pedido.numero, detalle: { costo: c.costo, forma: c.forma } });
    req.log.info({ numero: pedido.numero, costo: c.costo, usuario: req.sesion?.email }, 'Despacho cotizado');
    pagos.avisar.cambio(pedido);
    res.json(pedidos.aAdmin(pedido, pagos.tienda()));
  });

  // Documento tributario manual (3.5A): boleta, factura o nota de crédito emitida en el sistema del local
  r.post('/:numero/documentos', exigirPermiso('pedidos.gestionar'), validarBody(registroDocumentoSchema), async (req, res) => {
    const doc = req.body as RegistroDocumento;
    const pedido = await pedidos.registrarDocumento(NUMERO.parse(req.params.numero), doc, req.sesion?.email ?? 'panel');
    await registrarCambio(req, { accion: 'pedido.documento', entidad: 'pedido', entidadId: pedido.numero, detalle: { tipo: doc.tipo, folio: doc.folio, pdf: !!doc.pdf } });
    res.status(201).json(pedidos.aAdmin(pedido, pagos.tienda()));
  });

  r.post('/:numero/documentos/pdf', exigirPermiso('pedidos.gestionar'), recibirPdf, async (req, res) => {
    const numero = NUMERO.parse(req.params.numero);
    await pedidos.obtenerAdmin(numero);
    const pdf = await guardarPdf(req.file!.buffer, { pedido: numero, subidoPor: req.sesion?.email });
    res.status(201).json({ pdf });
  });

  // Devolución del dinero en Mercado Pago de un pedido pagado y anulado (decisión del dueño, 20-dic-2026)
  r.post('/:numero/devolucion', exigirPermiso('pedidos.anular'), validarBody(registroDevolucionSchema), async (req, res) => {
    const dev = req.body as RegistroDevolucion;
    const pedido = await pedidos.registrarDevolucion(NUMERO.parse(req.params.numero), dev, req.sesion?.email ?? 'panel');
    await registrarCambio(req, { accion: 'pedido.devolucion', entidad: 'pedido', entidadId: pedido.numero, detalle: { monto: dev.monto, fecha: dev.fecha } });
    req.log.info({ numero: pedido.numero, monto: dev.monto, usuario: req.sesion?.email }, 'Devolución registrada');
    res.status(201).json(pedidos.aAdmin(pedido, pagos.tienda()));
  });

  // Preparar, despachar y entregar: pedidos.gestionar. Anular (pasar a "cancelado") además pide pedidos.anular.
  const anula = (req: Request) => (req.body as { estado?: unknown } | undefined)?.estado === 'cancelado';
  r.patch('/:numero', exigirPermiso('pedidos.gestionar'), exigirPermisoSi('pedidos.anular', anula), validarBody(cambioPedidoSchema), async (req, res) => {
    const { pedido, anterior } = await pedidos.cambiarPedido(NUMERO.parse(req.params.numero), req.body, req.sesion?.email ?? 'panel');
    const c = req.body as { seguimiento?: unknown; nota?: unknown; notaCredito?: { folio: number } };
    await registrarCambio(req, {
      accion: pedido.estado !== anterior ? (pedido.estado === 'cancelado' ? 'pedido.anulado' : 'pedido.estado') : 'pedido.editado',
      entidad: 'pedido',
      entidadId: pedido.numero,
      detalle: { de: anterior, a: pedido.estado, seguimiento: c.seguimiento ? true : undefined, nota: c.nota !== undefined ? true : undefined, notaCredito: c.notaCredito?.folio },
    });
    req.log.info({ numero: pedido.numero, de: anterior, a: pedido.estado, usuario: req.sesion?.email }, 'Pedido actualizado');
    if (pedido.estado !== anterior) pagos.avisar.cambio(pedido);
    res.json(pedidos.aAdmin(pedido, pagos.tienda()));
  });

  return r;
}

/** El correo que hoy explica el pedido al cliente (el último que recibió o el que recibirá). */
function correoVigente(d: PedidoDoc): IdPlantilla | null {
  if (d.estado === 'por-cotizar') return 'pedido-por-cotizar';
  if (d.estado === 'pendiente-pago') return d.cotizacion ? 'pedido-cotizado' : 'pedido-recibido';
  if (d.estado === 'pagado') return 'pedido-pagado';
  return CORREO_POR_ESTADO[d.estado] ?? null;
}
