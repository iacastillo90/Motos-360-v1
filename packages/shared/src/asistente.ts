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
    enlaces: z.array(z.object({ texto: txt(40), ruta: rutaEnlace }).strict()).max(3).default([]),
    /** Preguntas frecuentes que se ofrecen como botón después. */
    siguientes: z.array(z.string().regex(SLUG)).max(4).default([]),
  })
  .strict();
export type PreguntaFrecuente = z.infer<typeof preguntaFrecuente>;

const P = (p: z.input<typeof preguntaFrecuente>) => p;
export const PREGUNTAS_INICIALES = [
  P({
    id: 'horario', titulo: '¿Cuál es el horario?',
    palabras: ['horario', 'horarios', 'hora', 'abren', 'abierto', 'cierran', 'atienden', 'sabado', 'domingo', 'feriado', 'feriados', 'que dias'],
    respuesta: 'Atendemos {{horario}}.{{#feriados}} {{feriados}}{{/feriados}} Estamos en {{direccion}}, {{region}}.',
    enlaces: [{ texto: 'Abrir en Maps', ruta: 'mapa' }], siguientes: ['ubicacion', 'retiro'],
  }),
  P({
    id: 'ubicacion', titulo: '¿Dónde están?',
    palabras: ['direccion', 'donde estan', 'donde esta', 'donde queda', 'donde quedan', 'donde se ubican', 'ubicacion', 'ubicados', 'tienda fisica', 'mapa', 'como llego', 'sucursal'],
    respuesta: 'Estamos en {{direccion}}, {{region}}. Atendemos {{horario}}.',
    enlaces: [{ texto: 'Abrir en Maps', ruta: 'mapa' }], siguientes: ['horario', 'retiro'],
  }),
  P({
    id: 'contacto', titulo: '¿Cómo los contacto?',
    palabras: ['telefono', 'correo', 'mail', 'email', 'instagram', 'contacto', 'contactarlos', 'numero de contacto', 'redes sociales'],
    respuesta: 'Escríbenos al WhatsApp {{whatsapp}} o al correo {{email}}. En Instagram estamos como {{instagram}}.',
    enlaces: [{ texto: 'Página de contacto', ruta: '/contacto' }],
  }),
  P({
    id: 'despacho-costo', titulo: '¿Cuánto cuesta el envío?', accion: 'despacho',
    palabras: ['envio', 'envios', 'despacho', 'despachos', 'despachan', 'flete', 'mandan', 'envian', 'delivery', 'costo de envio', 'cuanto cobran por', 'domicilio', 'pasan a dejar'],
    // Desde la 3.4 el despacho no tiene tarifa fija: se cotiza según la dirección antes de pagar
    respuesta:
      'Despachamos a todo Chile y el costo depende de tu dirección y de tu pedido. {{#ventaEnLinea}}Al comprar eliges despacho, te cotizamos el envío y pagas recién cuando lo apruebas, sin compromiso.{{/ventaEnLinea}}{{^ventaEnLinea}}Te lo cotizamos por WhatsApp ({{whatsapp}}) antes de pagar.{{/ventaEnLinea}}{{#retiroEnLocal}} Si prefieres, retiras gratis en el local: {{direccion}}.{{/retiroEnLocal}}',
    siguientes: ['despacho-plazo', 'retiro', 'pagos'],
  }),
  P({
    id: 'despacho-plazo', titulo: '¿En cuánto llega?', accion: 'despacho',
    palabras: ['cuanto demora', 'demora', 'demoran', 'plazo', 'cuando llega', 'en cuanto llega', 'tarda', 'tardan', 'dias habiles', 'regiones', 'llega a', 'llegan a'],
    respuesta: '{{despachoTexto}}. Despachamos a {{regionesDespacho}} regiones.',
    siguientes: ['despacho-costo', 'retiro'],
  }),
  P({
    id: 'retiro', titulo: '¿Puedo retirar en el local?', accion: 'despacho',
    palabras: ['retiro', 'retirar', 'retirarlo', 'pasar a buscar', 'ir a buscar', 'retiro en tienda'],
    respuesta: '{{#retiroEnLocal}}Sí, puedes retirar en {{direccion}}, {{horario}}.{{/retiroEnLocal}}{{^retiroEnLocal}}Por ahora no tenemos retiro en el local: despachamos a todo Chile.{{/retiroEnLocal}}',
    enlaces: [{ texto: 'Abrir en Maps', ruta: 'mapa' }], siguientes: ['horario', 'despacho-costo'],
  }),
  P({
    id: 'pagos', titulo: '¿Cómo puedo pagar?',
    palabras: ['pago', 'pagos', 'pagar', 'medios de pago', 'formas de pago', 'tarjeta', 'transferencia', 'cuotas', 'debito', 'credito', 'webpay', 'mercado pago', 'efectivo'],
    respuesta: 'Aceptamos {{mediosPago}}. {{cuotas}}.',
    siguientes: ['comprar-web', 'despacho-costo'],
  }),
  P({
    id: 'comprar-web', titulo: '¿Se puede comprar en la web?',
    palabras: ['comprar en la web', 'comprar online', 'compra online', 'compra en linea', 'comprar en linea', 'comprar por internet', 'comprar por la pagina', 'comprar en la pagina', 'carro de compras', 'pagar en la web', 'venden online', 'como compro', 'como comprar'],
    respuesta:
      '{{#ventaEnLinea}}Sí: agregas los productos al carro y pagas en línea. Te guardamos el stock {{horasParaPagar}} horas mientras pagas.{{/ventaEnLinea}}{{^ventaEnLinea}}Por ahora no vendemos en línea: te cotizamos por WhatsApp ({{whatsapp}}) y coordinamos el pago y la entrega.{{/ventaEnLinea}}',
    siguientes: ['pagos', 'despacho-costo'],
  }),
  P({
    id: 'garantia', titulo: '¿Tienen garantía?',
    palabras: ['garantia', 'falla de fabrica', 'viene malo', 'vino malo', 'defectuoso', 'garantizado'],
    respuesta: '{{garantia}}. Si un producto viene con falla de fábrica, lo revisamos según nuestra política de cambios.',
    enlaces: [{ texto: 'Cambios y devoluciones', ruta: '/cambios-y-devoluciones' }], siguientes: ['cambios'],
  }),
  P({
    id: 'cambios', titulo: '¿Hacen cambios o devoluciones?',
    palabras: ['cambio', 'cambios', 'devolucion', 'devoluciones', 'devolver', 'retracto', 'reembolso', 'arrepentirme'],
    respuesta: '{{cambios}}',
    enlaces: [{ texto: 'Cambios y devoluciones', ruta: '/cambios-y-devoluciones' }], siguientes: ['garantia'],
  }),
  P({
    id: 'mayoristas', titulo: '¿Venden por mayor?', accion: 'cotizacion',
    palabras: ['mayorista', 'mayoristas', 'por mayor', 'al por mayor', 'distribuidor', 'talleres', 'precio por volumen', 'revender', 'lista de precios'],
    // En pausa (22-dic-2026): el dueño por ahora no vende por mayor
    respuesta: 'Por ahora no tenemos venta por mayor, solo al detalle. Si necesitas varios productos, escríbenos por WhatsApp ({{whatsapp}}).',
    enlaces: [{ texto: 'Página de contacto', ruta: '/contacto' }],
  }),
  P({
    id: 'quienes', titulo: '¿Quiénes son?',
    palabras: ['quienes son', 'quienes somos', 'empresa', 'confiable', 'confiables', 'trayectoria', 'son seguros', 'cuantos anos'],
    respuesta: '{{nombreCompleto}}: {{aniosEnRubro}} años en el rubro. {{mision}}',
    enlaces: [{ texto: 'Quiénes somos', ruta: '/nosotros' }],
  }),
  P({
    id: 'marcas', titulo: '¿Qué marcas trabajan?',
    palabras: ['que marcas', 'marcas trabajan', 'marcas tienen', 'marcas venden', 'son originales'],
    respuesta: 'Trabajamos con {{marcas}}, entre otras.',
  }),
  P({
    id: 'privacidad', titulo: '¿Qué hacen con mis datos?',
    palabras: ['privacidad', 'mis datos', 'datos personales', 'proteccion de datos'],
    respuesta: 'Usamos tus datos solo para atender tu consulta o tu compra. El detalle está en nuestra política de privacidad.',
    enlaces: [{ texto: 'Política de privacidad', ruta: '/privacidad' }],
  }),
  P({
    id: 'factura', titulo: '¿Dan factura?', derivar: true,
    palabras: ['factura', 'facturan', 'boleta', 'rut empresa', 'giro'],
    respuesta: 'Eso te lo confirma un vendedor.',
  }),
  P({
    id: 'instalacion', titulo: '¿Instalan los repuestos?', derivar: true,
    palabras: ['instalan', 'instalacion', 'instalar', 'colocan', 'tienen taller', 'mecanico', 'mano de obra'],
    respuesta: 'Eso te lo confirma un vendedor.',
  }),
  P({
    id: 'financiamiento', titulo: '¿Financian motos?', derivar: true,
    palabras: ['financiamiento', 'financian', 'credito automotriz', 'pie', 'inscripcion', 'papeles', 'permiso de circulacion', 'patente'],
    respuesta: 'Eso te lo confirma un vendedor.',
  }),
];

const fueraDeAlcance = z.object({ id: z.string().regex(SLUG), palabras: palabras(40).min(1), respuesta: parrafo(500) }).strict();
const FUERA_INICIALES: z.input<typeof fueraDeAlcance>[] = [
  {
    id: 'diagnostico',
    palabras: ['ruido', 'no parte', 'no enciende', 'no arranca', 'se apaga', 'falla', 'tiembla', 'humo', 'pierde aceite', 'que tiene'],
    respuesta: 'No puedo diagnosticar fallas por acá. Si ya sabes qué pieza necesitas, te ayudo a buscarla; si no, un vendedor te orienta.',
  },
  {
    id: 'pedido',
    palabras: ['mi pedido', 'mi compra', 'numero de pedido', 'seguimiento', 'no me ha llegado', 'no llega mi', 'estado del pedido'],
    respuesta: 'Puedes ver el estado de tu pedido en el enlace privado que te llegó al correo al comprar. Si no lo encuentras, un vendedor te ayuda.',
  },
  { id: 'reclamo', palabras: ['reclamo', 'queja', 'mala atencion', 'sernac'], respuesta: 'Lamentamos lo ocurrido. Un vendedor revisa tu caso por WhatsApp.' },
];

const sinonimo = z.object({ termino: txt(60), variantes: palabras(20).min(1) }).strict();
/** Grupos "término del catálogo ← cómo lo escriben los clientes" (a confirmar con el vendedor). */
export const SINONIMOS_INICIALES: z.input<typeof sinonimo>[] = [
  { termino: 'neumatico', variantes: ['llanta', 'llantas', 'goma', 'gomas', 'cubierta', 'cubiertas', 'rueda', 'ruedas'] },
  { termino: 'pastillas de freno', variantes: ['balatas', 'balata', 'pastillas freno', 'pastilla freno'] },
  { termino: 'bateria', variantes: ['acumulador'] },
  { termino: 'aceite', variantes: ['aceite de motor', 'lubricante de motor', 'aceite motor'] },
  { termino: 'foco delantero', variantes: ['faro', 'farol', 'luz delantera', 'optico'] },
  { termino: 'foco trasero', variantes: ['stop', 'luz trasera', 'piloto trasero'] },
  { termino: 'tablero', variantes: ['velocimetro', 'cuentakilometros', 'odometro', 'tacometro', 'reloj'] },
  { termino: 'bujia', variantes: ['chispa'] },
  { termino: 'empaquetaduras', variantes: ['juntas', 'empaques', 'kit de juntas'] },
  { termino: 'cercha de partida', variantes: ['bendix', 'embrague de arranque'] },
  { termino: 'cubre manos', variantes: ['cubremanos', 'paramanos', 'protector de manos', 'handguard'] },
  { termino: 'punos', variantes: ['grips', 'mangos'] },
  { termino: 'casco abatible', variantes: ['casco modular'] },
  { termino: 'refrigerante', variantes: ['anticongelante', 'liquido refrigerante', 'agua del radiador'] },
  { termino: 'lubricante de cadena', variantes: ['grasa de cadena', 'spray de cadena', 'lubricante cadena'] },
  { termino: 'liquido de frenos', variantes: ['liquido de freno', 'liquido freno', 'dot4'] },
  { termino: 'aceite de horquilla', variantes: ['aceite de barras', 'aceite de suspension'] },
  { termino: 'maletas', variantes: ['alforjas', 'maletero'] },
  { termino: 'kit de arrastre', variantes: ['kit de transmision', 'cadena pinon corona', 'kit de cadena'] },
  { termino: 'espejo', variantes: ['retrovisor', 'retrovisores'] },
  { termino: 'manilla', variantes: ['maneta', 'palanca de freno', 'palanca de embrague'] },
  { termino: 'chaqueta', variantes: ['casaca', 'parka', 'campera'] },
  { termino: 'filtro de aire', variantes: ['filtro aire'] },
];

/** Palabras que no ayudan a buscar ("tienen", "busco", "pa", "la"...). También evitan correcciones raras ("caso" → "casco"). */
export const RELLENO_INICIAL = [
  'tienen', 'tiene', 'tendran', 'tendras', 'hay', 'busco', 'buscando', 'buscar', 'necesito', 'quiero', 'quisiera', 'para', 'pa', 'por', 'la', 'el', 'los', 'las',
  'un', 'una', 'unos', 'unas', 'de', 'del', 'al', 'a', 'mi', 'mis', 'me', 'y', 'o', 'que', 'q', 'k', 'con', 'en', 'es', 'son', 'se', 'su', 'sus', 'lo', 'le',
  'les', 'favor', 'porfa', 'porfavor', 'precio', 'precios', 'cuanto', 'cuantos', 'vale', 'valen', 'sale', 'salen', 'cuesta', 'cuestan', 'stock', 'disponible',
  'disponibles', 'disponibilidad', 'queda', 'quedan', 'algun', 'alguna', 'alguno', 'tipo', 'moto', 'motos', 'si', 'no', 'ver', 'consulta', 'consultar',
  'saber', 'cual', 'cuales', 'como', 'este', 'esta', 'eso', 'esa', 'ese', 'ustedes', 'uds', 'usted', 'tambien', 'ahi', 'aca', 'bueno', 'ok', 'oye', 'caso',
  'cosa', 'cosas', 'venden', 'vende', 'ofrecen', 'trabajan', 'manejan', 'necesitaria', 'andan', 'ando', 'favorcito', 'hola', 'buenas', 'gracias', 'tengo',
  'repuesto', 'repuestos', 'producto', 'productos', 'nuevo', 'nueva', 'nuevos', 'nuevas', 'otro', 'otra', 'cotizar', 'cotizacion', 'llevo', 'unidades',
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
        saludo: palabras().default(['hola', 'ola', 'buenas', 'buenos dias', 'buenas tardes', 'buenas noches', 'alo', 'hey']),
        despedida: palabras().default(['gracias', 'muchas gracias', 'chao', 'adios', 'hasta luego']),
        persona: palabras().default(['vendedor', 'vendedora', 'persona', 'humano', 'ejecutivo', 'asesor', 'hablar con alguien', 'atencion personalizada', 'whatsapp', 'wsp', 'wasap', 'llamar', 'llamenme']),
        stock: palabras().default(['tienen', 'tiene', 'hay', 'stock', 'disponible', 'disponibles', 'disponibilidad', 'queda', 'quedan', 'tendran']),
        cotizacion: palabras().default(['cotizar', 'cotizacion', 'cotizo', 'por mayor', 'precio por cantidad', 'unidades', 'descuento', 'me hace precio', 'precio especial', 'si llevo', 'por volumen']),
        motos: palabras().default(['moto nueva', 'motos nuevas', '0 km', '0km', 'cero kilometro', 'cero km', 'showroom', 'venden motos', 'que motos', 'motos tienen', 'ver motos', 'comprar una moto', 'comprar moto', 'scooter']),
      })
      .strict()
      .prefault({}),
    sinonimos: z.array(sinonimo).max(300).prefault(SINONIMOS_INICIALES),
    relleno: palabras(400).prefault(RELLENO_INICIAL),
    preguntas: z.array(preguntaFrecuente).max(60).prefault(PREGUNTAS_INICIALES),
    fueraDeAlcance: z.array(fueraDeAlcance).max(20).prefault(FUERA_INICIALES),
    frases: z
      .object({
        menu: parrafo(300).default('¿En qué te ayudo? Elige una opción o escribe lo que buscas.'),
        noEntendi: parrafo(300).default('No te entendí bien. Prueba con otras palabras o elige una opción.'),
        noEntendiDeNuevo: parrafo(300).default('Parece que no logro ayudarte con eso. Un vendedor te puede responder por WhatsApp.'),
        sinResultados: parrafo(300).default('No encontré "{{busca}}" en el catálogo. Revisa las familias o pregúntale a un vendedor.'),
        busque: parrafo(200).default('Busqué "{{busca}}".'),
        resultados: parrafo(200).default('Encontré {{total}}:'),
        resultadosMoto: parrafo(200).default('Para tu {{moto}} encontré {{total}}:'),
        sinCompatibilidad: parrafo(300).default('Todavía no tenemos cargada la compatibilidad para {{moto}}, así que te muestro todos y un vendedor te confirma cuál calza.'),
        noCompatibles: parrafo(300).default('No encontré productos con compatibilidad confirmada para {{moto}}. Un vendedor te lo puede confirmar.'),
        elegirMarca: parrafo(200).default('¿De qué marca es tu moto?'),
        elegirModelo: parrafo(200).default('¿Qué modelo de {{marca}}?'),
        elegirAnio: parrafo(200).default('¿De qué año es tu {{marca}} {{modelo}}?'),
        elegirPieza: parrafo(200).default('¿Qué pieza buscas para tu {{moto}}? Elige una o escríbela.'),
        elegirTipoMoto: parrafo(200).default('¿Qué tipo de moto buscas?'),
        motos: parrafo(200).default('Estas son nuestras motos 0 km:'),
        sinMotos: parrafo(200).default('No encontré motos con esas características. Un vendedor te puede ayudar.'),
        aclararProducto: parrafo(200).default('¿Qué producto buscas? Escríbeme el nombre o la pieza.'),
        cotizar: parrafo(300).default('Para cotizar por cantidad o un precio especial te atiende un vendedor por WhatsApp.'),
        vendedor: parrafo(300).default('Un vendedor te atiende por WhatsApp. Te dejo el mensaje listo con lo que estás buscando.'),
        horarioHumano: parrafo(200).default('Te respondemos {{horarioHumano}}.'),
        pedirContacto: parrafo(300).default('Si quieres, déjanos tu nombre y teléfono para que el vendedor te ubique. Es opcional.'),
        consentimiento: parrafo(300).default('Acepto que {{nombre}} use mi nombre y teléfono para responder esta consulta.'),
        contactoGuardado: parrafo(200).default('Listo, {{cliente}}. Abre WhatsApp para enviar el mensaje.'),
        oferta: parrafo(300).default('¿Quieres que un vendedor te atienda por WhatsApp? Le paso lo que estás buscando.'),
        ofertaNo: parrafo(200).default('Perfecto, sigue mirando. El botón para hablar con un vendedor queda a mano.'),
        despedida: parrafo(200).default('¡Gracias por escribir! Si necesitas algo más, aquí estoy.'),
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
