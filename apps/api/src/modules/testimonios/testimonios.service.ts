import {
  MAX_TESTIMONIOS_PORTADA,
  revisarTestimonio,
  type CambioTestimonio,
  type EstadoTestimonio,
  type NuevoTestimonio,
  type TestimonioPanel,
  type TestimonioPublico,
} from '@motos360/shared';
import { ErrorHttp, noEncontrado } from '../../lib/errores';
import { invalidarCatalogo } from '../catalogo/cache-publica';
import { hashIp } from '../solicitudes/solicitudes.service';
import { TestimonioModel, type TestimonioDoc } from './testimonio.model';

/** Texto del permiso que acepta el cliente en /testimonio (se guarda junto al testimonio). */
export const TEXTO_CONSENTIMIENTO = 'Acepto que Motos 360 publique mi nombre, el detalle y mi comentario en su sitio web.';

/** Tope de pendientes en la bandeja: más que esto es abuso y se rechaza al recibir. */
export const MAX_PENDIENTES = 200;

export function aPanel(d: TestimonioDoc): TestimonioPanel {
  return {
    id: String(d._id),
    nombre: d.nombre,
    detalle: d.detalle ?? '',
    producto: d.producto ?? '',
    estrellas: d.estrellas,
    texto: d.texto,
    estado: d.estado,
    alertas: [...(d.alertas ?? [])],
    creadoEn: d.creadoEn.toISOString(),
    ...(d.revisadoPor ? { revisadoPor: d.revisadoPor } : {}),
    ...(d.revisadoEn ? { revisadoEn: d.revisadoEn.toISOString() } : {}),
  };
}

/** Guarda lo que mandó el cliente, siempre como pendiente y con lo que marcó el filtro. */
export async function recibir(t: NuevoTestimonio, ip?: string) {
  if ((await TestimonioModel.countDocuments({ estado: 'pendiente' })) >= MAX_PENDIENTES) {
    throw new ErrorHttp(503, 'Ahora no podemos recibir más testimonios. Inténtalo más tarde.');
  }
  const doc = await TestimonioModel.create({
    nombre: t.nombre,
    detalle: t.detalle,
    producto: t.producto,
    estrellas: t.estrellas,
    texto: t.texto,
    estado: 'pendiente',
    alertas: revisarTestimonio(t),
    consentimiento: { en: new Date(), texto: TEXTO_CONSENTIMIENTO },
    ipHash: hashIp(ip),
  });
  return doc;
}

export async function listar(estado?: EstadoTestimonio) {
  const filtro = estado ? { estado } : {};
  const [docs, conteo] = await Promise.all([
    TestimonioModel.find(filtro).sort({ creadoEn: -1 }).limit(500),
    TestimonioModel.aggregate<{ _id: EstadoTestimonio; n: number }>([{ $group: { _id: '$estado', n: { $sum: 1 } } }]),
  ]);
  const porEstado = { pendiente: 0, aprobado: 0, rechazado: 0 } as Record<EstadoTestimonio, number>;
  for (const c of conteo) porEstado[c._id] = c.n;
  return { testimonios: docs.map(aPanel), porEstado };
}

/** Aprueba, rechaza o devuelve a revisión. Aprobar uno con alertas exige `confirmar`. */
export async function cambiarEstado(id: string, cambio: CambioTestimonio, quien?: string) {
  const d = await TestimonioModel.findById(id);
  if (!d) throw noEncontrado('Testimonio');
  if (cambio.estado === 'aprobado' && d.alertas.length > 0 && !cambio.confirmar) {
    throw new ErrorHttp(409, 'Este testimonio tiene alertas del filtro. Revísalo y confirma si igual quieres publicarlo.');
  }
  const antes = d.estado;
  d.estado = cambio.estado;
  d.revisadoPor = quien;
  d.revisadoEn = new Date();
  await d.save();
  // La portada (GET /v1/sitio) muestra los aprobados: se vacía la caché si entra o sale uno
  if (antes === 'aprobado' || d.estado === 'aprobado') invalidarCatalogo();
  return aPanel(d);
}

export async function borrar(id: string) {
  const d = await TestimonioModel.findByIdAndDelete(id);
  if (!d) throw noEncontrado('Testimonio');
  if (d.estado === 'aprobado') invalidarCatalogo();
  return aPanel(d);
}

/** Aprobados para la portada, los más nuevos primero. */
export async function aprobados(): Promise<TestimonioPublico[]> {
  const docs = await TestimonioModel.find({ estado: 'aprobado' }).sort({ revisadoEn: -1, creadoEn: -1 }).limit(MAX_TESTIMONIOS_PORTADA).select('nombre detalle producto estrellas texto').lean();
  return docs.map((d) => ({ nombre: d.nombre, detalle: d.detalle ?? '', texto: d.texto, producto: d.producto ?? '', estrellas: d.estrellas }));
}
