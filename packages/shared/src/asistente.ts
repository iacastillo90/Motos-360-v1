/**
 * Asistente de atención de la tienda (Fase 5, docs/CHATBOT.md): guiado con botones y SIN IA.
 *
 * - asistenteSitioSchema (asistente-sitio.ts): sección opcional "asistente" del contenido del sitio.
 * - asistenteConfigSchema: configuración del motor (pesos, umbral, sinónimos, palabras clave, preguntas
 *   frecuentes, frases). Vive aparte del sitio (colección asistente_config) y todo tiene valores por
 *   defecto, así que un documento vacío ya es una configuración válida.
 * - Esquemas de lo que manda el widget (mensajes, eventos, contacto) y tipos de lo que responde la API.
 *
 * Los textos de las respuestas son plantillas con datos del sitio entre llaves dobles ({{horario}}) y
 * secciones condicionales: {{#ventaEnLinea}}…{{/ventaEnLinea}} se muestra si el dato está activo o no
 * está vacío, y {{^ventaEnLinea}}…{{/ventaEnLinea}} si no. Ver VARIABLES_ASISTENTE.
 */
import { z } from 'zod';
import { SLUG, limpiarParrafos, limpiarTexto } from './validacion';
import { asistenteSitioSchema, type AsistenteSitio } from './asistente-sitio';
import { FUERA_INICIALES, PREGUNTAS_INICIALES, SINONIMOS_INICIALES } from './asistente-preguntas';

export { FUERA_INICIALES, PREGUNTAS_INICIALES, SINONIMOS_INICIALES };

const txt = (max: number) => z.string().transform(limpiarTexto).pipe(z.string().min(1, 'Este campo es obligatorio').max(max));
const parrafo = (max: number) => z.string().transform(limpiarParrafos).pipe(z.string().min(1, 'Este texto no puede quedar vacío').max(max));
const palabras = (max = 60) => z.array(txt(60)).max(max);
const entero = (min: number, max: number) => z.number().int().min(min).max(max);

/* ---------- Puntaje de intención de compra (tarea 5.3) ---------- */

/** Acciones del cliente que suman al puntaje de intención de compra. */
export const ACCIONES_INTENCION = ['stock', 'despacho', 'moto', 'ver_ficha', 'agregar_carro', 'cotizacion', 'contacto'] as const;
export type AccionIntencion = (typeof ACCIONES_INTENCION)[number];

export const ETIQUETAS_CHAT = ['consulta', 'lista-para-comprar'] as const;
export type EtiquetaChat = (typeof ETIQUETAS_CHAT)[number];
export const NOMBRE_ETIQUETA: Record<EtiquetaChat, string> = { consulta: 'Consulta', 'lista-para-comprar': 'Lista para comprar' };

const pesosPorAccion = (def: Record<AccionIntencion, number>, max: number) =>
  z.object(Object.fromEntries(ACCIONES_INTENCION.map((a) => [a, entero(0, max).default(def[a])])) as Record<AccionIntencion, z.ZodDefault<z.ZodNumber>>).prefault({});

/** Puntos por acción (docs/CHATBOT.md, sección 5.1). */
export const PESOS_INICIALES: Record<AccionIntencion, number> = { stock: 10, despacho: 10, moto: 5, ver_ficha: 10, agregar_carro: 25, cotizacion: 25, contacto: 40 };
/** Cuántas veces suma cada acción en una conversación (repetir una pregunta no infla el puntaje). */
export const TOPES_INICIALES: Record<AccionIntencion, number> = { stock: 1, despacho: 1, moto: 1, ver_ficha: 2, agregar_carro: 1, cotizacion: 1, contacto: 1 };

/** Puntaje de una conversación según sus acciones registradas. Se calcula siempre en el servidor. */
export function calcularPuntaje(acciones: readonly { tipo: AccionIntencion }[], c: Pick<ConfigAsistente, 'pesos' | 'topes' | 'puntajeMaximo' | 'umbral'>) {
  const veces = new Map<AccionIntencion, number>();
  for (const a of acciones) veces.set(a.tipo, (veces.get(a.tipo) ?? 0) + 1);
  let puntaje = 0;
  for (const [tipo, n] of veces) puntaje += c.pesos[tipo] * Math.min(n, c.topes[tipo]);
  puntaje = Math.min(puntaje, c.puntajeMaximo);
  const etiqueta: EtiquetaChat = puntaje >= c.umbral ? 'lista-para-comprar' : 'consulta';
  return { puntaje, etiqueta };
}

/* ---------- Configuración del motor ---------- */

/** Datos extra (además de VARIABLES_TEXTO del sitio) que se pueden usar en las respuestas. */
export const VARIABLES_ASISTENTE = [
  'costoRM', 'costoRegiones', 'mediosPago', 'despachoTexto', 'cambios', 'mayoristas', 'mision', 'marcas', 'instagram',
  'horasParaPagar', 'feriados', 'horarioHumano',
] as const;
/** Datos de sí o no para las secciones {{#dato}}…{{/dato}}. */
export const BANDERAS_ASISTENTE = ['ventaEnLinea', 'retiroEnLocal', 'regionesPorPagar', 'hayEnvioGratis'] as const;

/** Rutas a las que puede apuntar un enlace: una página de la tienda o "mapa" (contacto.mapsLink). */
const rutaEnlace = z.string().regex(/^(\/[a-z0-9/_?=&.-]{0,120}|mapa)$/, 'Usa una ruta de la tienda (/cambios-y-devoluciones) o "mapa"');
const ACCIONES_PREGUNTA = ['despacho', 'cotizacion'] as const;

const preguntaFrecuente = z
  .object({
    id: z.string().regex(SLUG),
    /** Texto del botón ("¿Cuánto cuesta el envío?"). */
    titulo: txt(60),
    /** Palabras o frases que la activan (sin importar tildes ni mayúsculas; se toleran errores de tipeo). */
    palabras: palabras(40).min(1),
    respuesta: parrafo(800),
    /** Acción de intención de compra que suma (preguntar despacho, pedir cotización). */
    accion: z.enum(ACCIONES_PREGUNTA).optional(),
    /** true = el sitio no tiene el dato: la respuesta deriva al vendedor. */
    derivar: z.boolean().default(false),
    /** true = momentos delicados (un accidente, un robo): gana a cualquier otra lectura del mensaje. */
    prioridad: z.boolean().optional(),
    /** Productos que se muestran junto a la respuesta ("aceite 4t"), si el cliente no nombró otro. Sin resultados, no muestra nada. */
    buscar: txt(60).optional(),
    enlaces: z.array(z.object({ texto: txt(40), ruta: rutaEnlace }).strict()).max(3).default([]),
    /** Preguntas frecuentes que se ofrecen como botón después. */
    siguientes: z.array(z.string().regex(SLUG)).max(4).default([]),
  })
  .strict();
export type PreguntaFrecuente = z.infer<typeof preguntaFrecuente>;

const fueraDeAlcance = z.object({ id: z.string().regex(SLUG), palabras: palabras(40).min(1), respuesta: parrafo(500) }).strict();
const sinonimo = z.object({ termino: txt(60), variantes: palabras(20).min(1) }).strict();
/** Palabras que no ayudan a buscar ("tienen", "busco", "pa", "la"...). También evitan correcciones raras ("caso" → "casco"). */
export const RELLENO_INICIAL = [
  'tienen', 'tiene', 'tendran', 'tendras', 'hay', 'busco', 'buscando', 'buscar', 'necesito', 'quiero', 'quisiera', 'para', 'pa', 'por', 'la', 'el', 'los', 'las',
  'un', 'una', 'unos', 'unas', 'de', 'del', 'al', 'a', 'mi', 'mis', 'me', 'y', 'o', 'que', 'q', 'k', 'con', 'en', 'es', 'son', 'se', 'su', 'sus', 'lo', 'le',
  'les', 'favor', 'porfa', 'porfavor', 'precio', 'precios', 'cuanto', 'cuantos', 'vale', 'valen', 'sale', 'salen', 'cuesta', 'cuestan', 'stock', 'disponible',
  'disponibles', 'disponibilidad', 'queda', 'quedan', 'algun', 'alguna', 'alguno', 'tipo', 'moto', 'motos', 'si', 'no', 'ver', 'consulta', 'consultar',
  'saber', 'cual', 'cuales', 'como', 'este', 'esta', 'eso', 'esa', 'ese', 'ustedes', 'uds', 'usted', 'tambien', 'ahi', 'aca', 'bueno', 'ok', 'oye', 'caso',
  'cosa', 'cosas', 'venden', 'vende', 'ofrecen', 'trabajan', 'manejan', 'necesitaria', 'andan', 'ando', 'favorcito', 'hola', 'buenas', 'gracias', 'tengo',
  'repuesto', 'repuestos', 'producto', 'productos', 'nuevo', 'nueva', 'nuevos', 'nuevas', 'otro', 'otra', 'cotizar', 'cotizacion', 'llevo', 'unidades',
  'pero', 'trae', 'traen', 'nomas', 'po', 'igual', 'algo', 'tan', 'muy', 'ya', 'barato', 'baratos', 'barata', 'baratas', 'economico', 'economica', 'mas', 'menos', 'ano', 'anos', 'andar', 'puedo', 'puede', 'pueden', 'usar', 'uso',
];

export const asistenteConfigSchema = z
  .object({
    pesos: pesosPorAccion(PESOS_INICIALES, 100),
    topes: pesosPorAccion(TOPES_INICIALES, 10),
    /** Desde este puntaje la conversación queda "lista para comprar" y se ofrece seguir por WhatsApp. */
    umbral: entero(1, 200).default(40),
    puntajeMaximo: entero(1, 200).default(100),
    palabras: z
      .object({
        menu: palabras().default(['menu', 'volver', 'inicio', 'opciones', 'ayuda']),
        saludo: palabras().default(['hola', 'ola', 'buenas', 'buenos dias', 'buenas tardes', 'buenas noches', 'alo', 'hey', 'que onda', 'wena', 'wenas']),
        despedida: palabras().default(['gracias', 'muchas gracias', 'chao', 'adios', 'hasta luego', 'cuidate', 'nos vemos', 'que estes bien']),
        persona: palabras().default(['vendedor', 'vendedora', 'persona', 'humano', 'ejecutivo', 'asesor', 'hablar con alguien', 'atencion personalizada', 'whatsapp', 'wsp', 'wasap', 'llamar', 'llamenme']),
        stock: palabras().default(['tienen', 'tiene', 'hay', 'stock', 'disponible', 'disponibles', 'disponibilidad', 'queda', 'quedan', 'tendran']),
        cotizacion: palabras().default(['cotizar', 'cotizacion', 'cotizo', 'por mayor', 'precio por cantidad', 'unidades', 'descuento', 'me hace precio', 'precio especial', 'si llevo', 'por volumen']),
        motos: palabras().default(['moto nueva', 'motos nuevas', '0 km', '0km', 'cero kilometro', 'cero km', 'showroom', 'venden motos', 'que motos', 'motos tienen', 'ver motos', 'comprar una moto', 'comprar moto', 'scooter']),
      })
      .strict()
      .prefault({}),
    sinonimos: z.array(sinonimo).max(300).prefault(SINONIMOS_INICIALES),
    relleno: palabras(400).prefault(RELLENO_INICIAL),
    preguntas: z.array(preguntaFrecuente).max(200).prefault(PREGUNTAS_INICIALES),
    fueraDeAlcance: z.array(fueraDeAlcance).max(20).prefault(FUERA_INICIALES),
    frases: z
      .object({
        menu: parrafo(300).default('Cuéntame, ¿en qué te ayudo? Elige una opción o escríbeme con tus palabras.'),
        noEntendi: parrafo(300).default('Perdona, esa no la entendí bien. ¿Me lo dices con otras palabras? También puedes elegir una opción.'),
        noEntendiDeNuevo: parrafo(300).default('Disculpa, no estoy logrando ayudarte como mereces. Mejor te dejo con un vendedor por WhatsApp, que te va a entender mejor que yo.'),
        sinResultados: parrafo(300).default('Busqué con ganas, pero no encontré "{{busca}}" en el catálogo. Date una vuelta por las familias o pregúntale a un vendedor, que quizás sabe algo que yo no.'),
        busque: parrafo(200).default('Busqué "{{busca}}".'),
        resultados: parrafo(200).default('¡Buenas noticias! Esto es lo que encontré para ti ({{total}}):'),
        resultadosMoto: parrafo(200).default('Para tu {{moto}} encontré esto ({{total}}):'),
        sinCompatibilidad: parrafo(300).default('Todavía no tenemos cargada la compatibilidad para {{moto}}, así que te muestro todos y un vendedor te confirma cuál calza antes de que gastes.'),
        noCompatibles: parrafo(300).default('No encontré productos con compatibilidad confirmada para {{moto}}, y prefiero decírtelo a que compres algo que no le sirva. Un vendedor lo revisa contigo.'),
        elegirMarca: parrafo(200).default('¡Vamos a encontrarlo! ¿De qué marca es tu moto?'),
        elegirModelo: parrafo(200).default('Buena elección. ¿Qué modelo de {{marca}} tienes?'),
        elegirAnio: parrafo(200).default('¿De qué año es tu {{marca}} {{modelo}}?'),
        elegirPieza: parrafo(200).default('¡Linda moto! ¿Qué pieza buscas para tu {{moto}}? Elige una o escríbela.'),
        elegirTipoMoto: parrafo(200).default('¡Qué emoción! ¿Qué tipo de moto te gustaría?'),
        motos: parrafo(200).default('Te presento nuestras motos 0 km, ojalá te enamores de alguna:'),
        sinMotos: parrafo(200).default('No encontré motos así por ahora. Mira las que tenemos o cuéntale a un vendedor cómo es la que sueñas.'),
        aclararProducto: parrafo(200).default('Te ayudo a buscarlo. ¿Qué producto es? Escríbeme el nombre o la pieza.'),
        cotizar: parrafo(300).default('Con gusto. Para cotizar por cantidad o un precio especial te atiende un vendedor por WhatsApp.'),
        vendedor: parrafo(300).default('Por supuesto. Un vendedor te atiende por WhatsApp, y te dejo el mensaje listo para que no tengas que explicar todo de nuevo.'),
        horarioHumano: parrafo(200).default('Te respondemos {{horarioHumano}}.'),
        pedirContacto: parrafo(300).default('Si quieres, déjanos tu nombre y teléfono para que el vendedor te ubique. Es opcional.'),
        consentimiento: parrafo(300).default('Acepto que {{nombre}} use mi nombre y teléfono para responder esta consulta.'),
        contactoGuardado: parrafo(200).default('Listo, {{cliente}}. Abre WhatsApp para enviar el mensaje.'),
        oferta: parrafo(300).default('Veo que vas en serio. ¿Quieres que un vendedor te atienda por WhatsApp? Te dejo listo el mensaje con lo que buscas.'),
        ofertaNo: parrafo(200).default('Perfecto, mira con calma. Si después quieres hablar con un vendedor, el botón queda a mano.'),
        despedida: parrafo(200).default('¡Gracias a ti por escribir! Maneja con cuidado, y si necesitas algo más, aquí estoy.'),
        limiteConversacion: parrafo(300).default('Esta conversación ya es muy larga. Sigue por WhatsApp con un vendedor o empieza una nueva.'),
        apagado: parrafo(200).default('El asistente no está disponible en este momento. Escríbenos por WhatsApp.'),
        regionesPorPagar: txt(60).default('por pagar al recibir'),
        cotizarProducto: parrafo(200).default('Hola {{nombre}}, quiero cotizar "{{producto}}".'),
        iaSinDatos: parrafo(300).default('No tengo ese dato. Un vendedor te lo puede confirmar por WhatsApp.'),
        iaFueraDeTema: parrafo(300).default('Solo te puedo ayudar con {{nombre}}: repuestos, accesorios, motos, despacho y horarios.'),
        iaCompatibilidad: parrafo(300).default('Falta confirmar que sirvan para {{moto}}. Un vendedor te lo confirma antes de comprar.'),
        abrirWhatsapp: txt(40).default('Abrir WhatsApp'),
        verTodos: txt(40).default('Ver todos en el catálogo'),
        verMotos: txt(40).default('Ver todas las motos'),
      })
      .strict()
      .prefault({}),
    /** Textos de los botones fijos. */
    botones: z
      .object({
        menu: txt(40).default('Menú'),
        vendedor: txt(40).default('Hablar con un vendedor'),
        repuesto_moto: txt(40).default('Buscar repuesto por moto'),
        motos: txt(40).default('Ver motos'),
        despacho: txt(40).default('Despacho y retiro'),
        horarios: txt(40).default('Horarios y ubicación'),
        whatsapp_si: txt(40).default('Sí, por WhatsApp'),
        whatsapp_no: txt(40).default('No, sigo mirando'),
        literal: txt(40).default('Buscar lo que escribí'),
        todas: txt(40).default('Ver todas'),
        otra_pieza: txt(40).default('Buscar otra pieza'),
      })
      .strict()
      .prefault({}),
    /**
     * Mensaje que se abre en WhatsApp, línea por línea. Una línea con un dato vacío no se incluye.
     * Datos: los del sitio más {{numero}}, {{busca}}, {{moto}}, {{vistos}} y {{cliente}}.
     */
    plantillaWhatsapp: z
      .array(txt(200))
      .min(1)
      .max(10)
      .default(['Hola {{nombre}}, vengo del asistente de la web (consulta {{numero}}).', 'Busco: {{busca}}.', 'Mi moto: {{moto}}.', 'Vi: {{vistos}}', 'Me llamo {{cliente}}.']),
    whatsappMaxProductos: entero(0, 5).default(3),
    whatsappMaxCaracteres: entero(200, 1500).default(500),
    maxTarjetas: entero(1, 8).default(4),
    /** Mensajes del cliente por conversación. */
    maxMensajes: entero(10, 200).default(60),
    /** Eventos (ver ficha, agregar al carro) por conversación; los demás se ignoran. */
    maxEventos: entero(5, 100).default(30),
    retencion: z.object({ diasSinContacto: entero(1, 730).default(90), diasConContacto: entero(1, 730).default(365) }).strict().prefault({}),
    /** Aviso por correo al dueño cuando un chat queda "lista para comprar" con nombre y teléfono. */
    avisarPorCorreo: z.boolean().default(true),
  })
  .strict();
export type ConfigAsistente = z.infer<typeof asistenteConfigSchema>;

/* ---------- Lo que manda el widget ---------- */

export const conversacionAsistenteSchema = z
  .object({
    id: z.string().regex(/^A-\d{4}-\d{4,6}$/, 'Conversación no válida'),
    token: z.string().regex(/^[a-f0-9]{48}$/, 'Conversación no válida'),
  })
  .strict();

/** Botones: "menu", "faq:horario", "marca:Honda", "anio:Honda|CB190R|2022"... */
export const ID_BOTON = /^[a-z_]{2,20}(:[^\n\r<>]{0,120})?$/;
export const MAX_TEXTO_ASISTENTE = 300;

export const mensajeAsistenteSchema = z
  .object({
    conversacion: conversacionAsistenteSchema.optional(),
    accion: z.discriminatedUnion('tipo', [
      z.object({ tipo: z.literal('boton'), id: z.string().regex(ID_BOTON, 'Botón no válido') }).strict(),
      z
        .object({
          tipo: z.literal('texto'),
          texto: z.string().trim().min(1, 'Escribe tu consulta').max(MAX_TEXTO_ASISTENTE, `Máximo ${MAX_TEXTO_ASISTENTE} caracteres`),
        })
        .strict(),
    ]),
    /** Página de la tienda donde se abrió el chat. */
    pagina: z.string().regex(/^\/[^\s<>]{0,199}$/).optional(),
  })
  .strict();
export type MensajeAsistente = z.infer<typeof mensajeAsistenteSchema>;

export const EVENTOS_ASISTENTE = ['ver_ficha', 'agregar_carro'] as const;
export const eventoAsistenteSchema = z
  .object({ conversacion: conversacionAsistenteSchema, evento: z.enum(EVENTOS_ASISTENTE), productoId: z.string().regex(SLUG, 'Producto no válido') })
  .strict();

/** Nombre y teléfono: solo con la casilla de consentimiento marcada (Ley 21.719). */
export const contactoAsistenteSchema = z
  .object({
    conversacion: conversacionAsistenteSchema,
    nombre: z.string().transform(limpiarTexto).pipe(z.string().min(2, 'Escribe tu nombre').max(60)),
    telefono: z.string().transform(limpiarTexto).pipe(z.string().regex(/^[+0-9 ()-]{8,20}$/, 'Escribe un teléfono válido')),
    consentimiento: z.literal(true, { error: 'Para guardar tu nombre y teléfono tienes que aceptar el aviso de privacidad' }),
    sitioWeb: z.string().max(200).optional(),
  })
  .strict();

/* ---------- Lo que responde la API ---------- */

export interface TarjetaProductoAsistente {
  id: string;
  nombre: string;
  marca: string;
  /** Precio a pagar (oferta o normal). null = precio a consultar. */
  precio: number | null;
  /** Precio normal, solo si hay oferta (para mostrarlo tachado). */
  precioNormal: number | null;
  /** Stock publicado (ya descuenta el margen de seguridad de la tarea 2.5). */
  stock: number;
  /** "consultar": nadie ha confirmado el stock (Producto.stockPorConfirmar). */
  estadoStock: 'disponible' | 'ultimas' | 'agotado' | 'consultar';
  imagen: string;
  /** Ficha del producto en la tienda. */
  url: string;
  /** "comprar" con venta en línea; "cotizar" por WhatsApp si está apagada. */
  accion: 'comprar' | 'cotizar';
  cotizarUrl?: string;
  /** Solo si se buscó por moto y el producto tiene compatibilidad cargada: true = confirmado para esa moto, sin datos por preguntar. */
  compatible?: boolean;
}

export interface TarjetaMotoAsistente {
  id: string;
  nombre: string;
  marca: string;
  modelo: string;
  anio: number;
  cilindrada: number;
  /** null = precio a consultar. */
  precio: number | null;
  imagen: string;
  url: string;
}

export type BloqueAsistente =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'productos'; productos: TarjetaProductoAsistente[]; total: number; verTodos?: { texto: string; url: string } }
  | { tipo: 'motos'; motos: TarjetaMotoAsistente[]; total: number; verTodos?: { texto: string; url: string } }
  | { tipo: 'enlace'; texto: string; url: string }
  | { tipo: 'whatsapp'; texto: string; url: string }
  | { tipo: 'contacto'; texto: string; consentimiento: string; privacidad: string };

export interface BotonAsistente {
  id: string;
  texto: string;
}

export interface RespuestaAsistente {
  /** El token solo viene al crear la conversación: el widget lo guarda en sessionStorage. */
  conversacion: { id: string; token?: string };
  /** Qué entendió el motor (faq:horario, productos, motos, vendedor, no-entendido...). */
  intencion: string;
  bloques: BloqueAsistente[];
  botones: BotonAsistente[];
  /** true = la respuesta la redactó la IA (9.3). */
  ia?: boolean;
  /** Oferta de seguir por WhatsApp al pasar el umbral (una sola vez por conversación). */
  oferta?: { texto: string; botones: BotonAsistente[] };
}

/** Lo que el panel ve de un chat (solicitud de tipo "chat"). */
export interface ResumenChat {
  puntaje: number;
  etiqueta: EtiquetaChat;
  mensajes: { de: 'cliente' | 'asistente'; texto: string; en: string }[];
}

/* ---------- Panel del asistente (tarea 5.5) ---------- */

/**
 * Lo que el dueño edita en Panel → Asistente (PUT /v1/admin/asistente): la sección "asistente" del
 * sitio (interruptor, WhatsApp de derivación, horario humano, saludo y aviso de privacidad) y la
 * configuración del motor completa (lo que la pantalla no muestra vuelve tal como llegó del GET).
 */
export const panelAsistenteSchema = z.object({ sitio: asistenteSitioSchema, config: asistenteConfigSchema }).strict();
export type EdicionPanelAsistente = z.input<typeof panelAsistenteSchema>;

/** GET /v1/admin/asistente. */
export interface PanelAsistente {
  sitio: AsistenteSitio;
  config: ConfigAsistente;
  /** Última vez que se guardó la configuración del motor (null = rigen los valores por defecto). */
  actualizado: string | null;
  resumen: { conversaciones: number; listasParaComprar: number; sinRespuesta: number };
}

export const ESTADOS_SIN_RESPUESTA = ['pendiente', 'resuelta', 'ignorada'] as const;
export type EstadoSinRespuesta = (typeof ESTADOS_SIN_RESPUESTA)[number];
export const NOMBRE_ESTADO_SIN_RESPUESTA: Record<EstadoSinRespuesta, string> = { pendiente: 'Pendiente', resuelta: 'Resuelta', ignorada: 'Ignorada' };

/** Pregunta que el asistente no supo responder (ya sin datos personales y normalizada). */
export interface PreguntaSinRespuesta {
  id: string;
  texto: string;
  veces: number;
  primeraVez: string;
  ultimaVez: string;
  ultimaConversacion: string;
  estado: EstadoSinRespuesta;
}

export const estadoSinRespuestaSchema = z.object({ estado: z.enum(ESTADOS_SIN_RESPUESTA, 'Elige un estado') }).strict();

/**
 * Convertir una pregunta sin respuesta: se suma como palabra clave a una pregunta frecuente que ya
 * existe, crea una pregunta frecuente nueva o se suma como variante a un sinónimo (si el término no
 * existe, se crea el grupo). La palabra es el texto de la pregunta, que el dueño puede acortar.
 */
export const convertirSinRespuestaSchema = z.discriminatedUnion(
  'destino',
  [
    z.object({ destino: z.literal('pregunta'), preguntaId: z.string().regex(SLUG, 'Elige una pregunta frecuente'), palabra: txt(60) }).strict(),
    z
      .object({
        destino: z.literal('pregunta-nueva'),
        palabra: txt(60),
        pregunta: z.object({ id: z.string().regex(SLUG, 'Usa solo minúsculas, números y guiones'), titulo: txt(60), respuesta: parrafo(800) }).strict(),
      })
      .strict(),
    z.object({ destino: z.literal('sinonimo'), termino: txt(60), palabra: txt(60) }).strict(),
  ],
  'Elige qué hacer con la pregunta',
);
export type ConversionSinRespuesta = z.infer<typeof convertirSinRespuestaSchema>;

/** Botón "Probar" del panel: qué respondería el asistente, sin guardar nada. */
export const probarAsistenteSchema = z
  .object({ texto: z.string().trim().min(1, 'Escribe una pregunta').max(MAX_TEXTO_ASISTENTE, `Máximo ${MAX_TEXTO_ASISTENTE} caracteres`) })
  .strict();

export interface PruebaAsistente {
  intencion: string;
  bloques: BloqueAsistente[];
  botones: BotonAsistente[];
  /** true = este texto se guardaría en "preguntas sin respuesta". */
  sinRespuesta: boolean;
  /** true = la respuesta la redactó la IA; false = la del modo guiado. */
  ia?: boolean;
}
