/** Lectura de la configuración del modo con IA, aparte de servicio.ts porque también la usa GET /v1/sitio. */
import { CONFIG_IA_INICIAL, configIaSchema, type ConfigIa } from '@motos360/shared';
import { AsistenteIaModel, type IAsistenteIa } from './ia.model';

export const leerDoc = async (): Promise<Partial<IAsistenteIa>> => (await AsistenteIaModel.findById('principal').lean()) ?? {};

export function configDe(doc: Partial<IAsistenteIa>): ConfigIa {
  const r = configIaSchema.safeParse({ ...CONFIG_IA_INICIAL, ...doc.config });
  // Una configuración que ya no vale (un modelo retirado) no deja la IA a medias: vuelve al modo guiado
  return r.success ? r.data : CONFIG_IA_INICIAL;
}

/** Para GET /v1/sitio: la tienda avisa que un proveedor externo procesa los mensajes. */
export const respondeConIa = async () => configDe(await leerDoc()).modo === 'ia';
