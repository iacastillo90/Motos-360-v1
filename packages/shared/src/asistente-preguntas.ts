/**
 * Contenido inicial del asistente guiado: más de 100 preguntas frecuentes, lo que queda fuera de su alcance
 * y los sinónimos. El dueño los edita después en Panel → Asistente.
 *
 * Las preguntas son típicas del rubro, no salieron de clientes reales (tarea 5.6). Para escribir o cambiar una:
 * - Tono cercano y empático, en español de Chile, sin hacerse pasar por una persona.
 * - Los datos del negocio salen del sitio ({{horario}}, {{garantia}}…), nunca escritos a mano.
 * - No se promete envío gratis, cuotas ni plazos de despacho. Lo que el dueño no ha confirmado va con
 *   `derivar: true`: la respuesta lo dice y ofrece al vendedor.
 * - Los consejos técnicos son generales y siempre mandan al manual de la moto.
 */

/** Forma de una pregunta antes de validarla con asistenteConfigSchema (asistente.ts). */
export interface PreguntaInicial {
  id: string;
  titulo: string;
  palabras: string[];
  respuesta: string;
  accion?: 'despacho' | 'cotizacion';
  derivar?: boolean;
  prioridad?: boolean;
  buscar?: string;
  enlaces?: { texto: string; ruta: string }[];
  siguientes?: string[];
}

const CAMBIOS = [{ texto: 'Cambios y devoluciones', ruta: '/cambios-y-devoluciones' }];
const MAPA = [{ texto: 'Abrir en Maps', ruta: 'mapa' }];
const VER_MOTOS = [{ texto: 'Ver las motos', ruta: '/motos' }];

/* ---------- La tienda ---------- */

const TIENDA: PreguntaInicial[] = [
  {
    id: 'horario', titulo: '¿Cuál es el horario?',
    palabras: ['horario', 'horarios', 'hora', 'abren', 'abierto', 'cierran', 'atienden', 'sabado', 'domingo', 'feriado', 'feriados', 'que dias'],
    respuesta: 'Atendemos {{horario}}.{{#feriados}} {{feriados}}{{/feriados}} Estamos en {{direccion}}, {{region}}. ¡Te esperamos!',
    enlaces: MAPA, siguientes: ['ubicacion', 'retiro'],
  },
  {
    id: 'ubicacion', titulo: '¿Dónde están?',
    palabras: ['direccion', 'donde estan', 'donde esta', 'donde queda', 'donde quedan', 'donde se ubican', 'ubicacion', 'ubicados', 'tienda fisica', 'mapa', 'como llego', 'sucursal', 'sucursales', 'metro cerca', 'que metro'],
    respuesta: 'Nuestro local está en {{direccion}}, {{region}}. Atendemos {{horario}}. Te dejo el mapa para que llegues sin vueltas.',
    enlaces: MAPA, siguientes: ['horario', 'estacionamiento', 'retiro'],
  },
  {
    id: 'estacionamiento', titulo: '¿Tienen estacionamiento?', derivar: true,
    palabras: ['estacionamiento', 'estacionar', 'donde dejo la moto', 'donde dejo el auto'],
    respuesta: 'Buena pregunta, así llegas sin apuro. No tengo ese dato y prefiero no adivinar: un vendedor te cuenta cómo es para estacionar cerca de {{direccion}}.',
    enlaces: MAPA,
  },
  {
    id: 'contacto', titulo: '¿Cómo los contacto?',
    palabras: ['telefono', 'correo', 'mail', 'email', 'instagram', 'contacto', 'contactarlos', 'numero de contacto', 'redes sociales', 'contactar'],
    respuesta: 'Conversemos por donde te acomode: WhatsApp {{whatsapp}}, correo {{email}} o Instagram {{instagram}}.',
    enlaces: [{ texto: 'Página de contacto', ruta: '/contacto' }], siguientes: ['horario'],
  },
  {
    id: 'quienes', titulo: '¿Quiénes son?',
    palabras: ['quienes son', 'quienes somos', 'trayectoria', 'cuantos anos', 'que empresa son', 'la empresa'],
    respuesta: 'Somos {{nombreCompleto}}, con {{aniosEnRubro}} años en el mundo de las motos. {{mision}}',
    enlaces: [{ texto: 'Quiénes somos', ruta: '/nosotros' }], siguientes: ['confianza', 'ubicacion'],
  },
  {
    id: 'confianza', titulo: '¿Es seguro comprar aquí?',
    palabras: ['confiable', 'confiables', 'son seguros', 'es seguro', 'compra segura', 'estafa', 'estafan', 'estafar', 'me da miedo', 'me da desconfianza', 'son reales', 'desconfianza', 'segura la pagina'],
    respuesta: 'Te entiendo, comprar por internet da su nervio. Tenemos local en {{direccion}}, donde puedes venir a vernos, y {{aniosEnRubro}} años en el rubro. Tus compras tienen {{garantia}} y puedes escribirnos al {{whatsapp}} antes de decidir.',
    enlaces: [{ texto: 'Quiénes somos', ruta: '/nosotros' }], siguientes: ['ubicacion', 'pago-seguro', 'garantia'],
  },
  {
    id: 'marcas', titulo: '¿Qué marcas trabajan?',
    palabras: ['que marcas', 'marcas trabajan', 'marcas tienen', 'marcas venden'],
    respuesta: 'Trabajamos con {{marcas}}, entre otras. Si tienes una regalona, escríbeme el nombre y la busco.',
    siguientes: ['originales'],
  },
  {
    id: 'originales', titulo: '¿Son originales o alternativos?', derivar: true,
    palabras: ['son originales', 'original', 'originales', 'alternativo', 'alternativos', 'genuino', 'genuinos', 'es copia', 'son copia', 'imitacion', 'son chinos', 'calidad de los repuestos'],
    respuesta: 'Es bueno preguntarlo antes de comprar. En cada ficha sale la marca del producto. Un vendedor te aclara el origen del que te interesa.',
    siguientes: ['marcas'],
  },
  {
    id: 'mayoristas', titulo: '¿Venden por mayor?', accion: 'cotizacion',
    palabras: ['mayorista', 'mayoristas', 'por mayor', 'al por mayor', 'distribuidor', 'talleres', 'precio por volumen', 'revender', 'lista de precios'],
    // En pausa (22-dic-2026): el dueño por ahora no vende por mayor
    respuesta: 'Gracias por pensar en nosotros. Por ahora no tenemos venta por mayor, solo al detalle. Si necesitas varios productos, escríbenos por WhatsApp ({{whatsapp}}) y vemos cómo ayudarte.',
    enlaces: [{ texto: 'Página de contacto', ruta: '/contacto' }],
  },
  {
    id: 'trabajo', titulo: '¿Están contratando?',
    palabras: ['trabajar con ustedes', 'trabajar ahi', 'busco trabajo', 'busco pega', 'curriculum', 'contratando', 'vacantes', 'ofertas de trabajo', 'postular', 'dejar mi cv', 'mandar mi cv'],
    respuesta: '¡Qué lindo que quieras ser parte del equipo! No manejo las vacantes, pero puedes escribir a {{email}} contando tu experiencia. Mucha suerte.',
  },
  {
    id: 'privacidad', titulo: '¿Qué hacen con mis datos?',
    palabras: ['privacidad', 'mis datos', 'datos personales', 'proteccion de datos'],
    respuesta: 'Cuidamos tus datos: los usamos solo para atender tu consulta o tu compra. Te dejo el detalle en nuestra política de privacidad.',
    enlaces: [{ texto: 'Política de privacidad', ruta: '/privacidad' }],
  },
];

/* ---------- Comprar y pagar ---------- */

const COMPRA: PreguntaInicial[] = [
  {
    id: 'comprar-web', titulo: '¿Se puede comprar en la web?',
    palabras: ['comprar en la web', 'comprar online', 'compra online', 'compra en linea', 'comprar en linea', 'comprar por internet', 'comprar por la pagina', 'comprar en la pagina', 'carro de compras', 'pagar en la web', 'venden online', 'como compro', 'como comprar', 'como hago la compra', 'pasos para comprar'],
    respuesta:
      '{{#ventaEnLinea}}¡Sí, y es fácil! agregas los productos al carro, eliges retiro o despacho y pagas en línea. Te guardamos el stock {{horasParaPagar}} horas mientras pagas. Si te enredas en algún paso, escríbeme.{{/ventaEnLinea}}{{^ventaEnLinea}}Por ahora no vendemos en línea, pero te ayudamos igual: te cotizamos por WhatsApp ({{whatsapp}}) y coordinamos el pago y la entrega.{{/ventaEnLinea}}',
    siguientes: ['pagos', 'despacho-costo', 'retiro'],
  },
  {
    id: 'cuenta', titulo: '¿Tengo que crear una cuenta?',
    palabras: ['crear cuenta', 'crear una cuenta', 'registrarme', 'registrarse', 'hacerme una cuenta', 'iniciar sesion', 'mi clave', 'mi contrasena', 'crearme una cuenta', 'cuenta para comprar'],
    respuesta: 'No necesitas cuenta ni clave.{{#ventaEnLinea}} Compras con tu nombre, correo y teléfono, y te llega al correo un enlace privado para seguir tu pedido.{{/ventaEnLinea}}{{^ventaEnLinea}} Nos escribes por WhatsApp ({{whatsapp}}) y coordinamos todo ahí.{{/ventaEnLinea}}',
    siguientes: ['comprar-web'],
  },
  {
    id: 'pagos', titulo: '¿Cómo puedo pagar?',
    palabras: ['pago', 'pagos', 'pagar', 'medios de pago', 'formas de pago', 'tarjeta', 'debito', 'credito', 'webpay', 'redcompra', 'mercado pago', 'pagar en linea'],
    respuesta: '{{#ventaEnLinea}}En la web pagas con Mercado Pago. {{/ventaEnLinea}}Trabajamos con {{mediosPago}}. Si tienes dudas con el tuyo, un vendedor te confirma antes de que pagues.',
    siguientes: ['transferencia', 'cuotas', 'comprar-web'],
  },
  {
    id: 'transferencia', titulo: '¿Puedo pagar con transferencia?', derivar: true,
    palabras: ['transferencia', 'transferir', 'transfiero', 'deposito', 'depositar', 'cuenta corriente', 'datos bancarios', 'cuenta rut'],
    respuesta: 'La transferencia se coordina directo con un vendedor, que te entrega los datos. Por seguridad, transfiere solo a los datos que te demos por nuestro WhatsApp oficial.',
    siguientes: ['pagos'],
  },
  {
    id: 'efectivo', titulo: '¿Puedo pagar en efectivo?', derivar: true,
    palabras: ['efectivo', 'pagar al recibir', 'pago contra entrega', 'contra entrega', 'pagar alla', 'pagar en la tienda', 'pagar en el local'],
    respuesta: 'Déjame conectarte con un vendedor para eso: te confirma si puedes pagar así, para que no hagas el viaje en vano.',
    siguientes: ['pagos', 'ubicacion'],
  },
  {
    id: 'cuotas', titulo: '¿Puedo pagar en cuotas?', derivar: true,
    palabras: ['cuotas', 'pagar en cuotas', 'cuotas sin interes', 'sin interes', 'a plazo', 'en partes', 'pagar de a poco'],
    respuesta: 'Sé que a veces ayuda repartir el gasto. Las cuotas dependen de tu tarjeta y del medio de pago, y prefiero no prometerte algo que no te puedo asegurar. Un vendedor te cuenta qué opciones hay hoy.',
    siguientes: ['pagos'],
  },
  {
    id: 'pago-seguro', titulo: '¿Es seguro pagar en línea?',
    palabras: ['seguro pagar', 'pago seguro', 'seguro poner mi tarjeta', 'datos de mi tarjeta', 'clonar', 'guardan mi tarjeta', 'es seguro pagar', 'seguro pagar en linea', 'poner la tarjeta', 'miedo poner la tarjeta'],
    respuesta: '{{#ventaEnLinea}}Paga con calma: el pago se hace en Mercado Pago y nosotros no vemos ni guardamos los datos de tu tarjeta.{{/ventaEnLinea}}{{^ventaEnLinea}}Hoy no cobramos por la web: el pago se coordina por WhatsApp ({{whatsapp}}).{{/ventaEnLinea}} Y un consejo de cariño: nunca escribas tu tarjeta ni tus claves en este chat.',
    siguientes: ['pagos', 'confianza'],
  },
  {
    id: 'pago-rechazado', titulo: 'Mi pago fue rechazado', derivar: true,
    palabras: ['pago rechazado', 'rechazo el pago', 'rechazaron', 'rechazada', 'rechazado', 'no me deja pagar', 'no pude pagar', 'no puedo pagar', 'error al pagar', 'me cobraron dos veces', 'cobro doble', 'doble cobro', 'me cobraron', 'mi pago fue rechazado', 'me descontaron la plata'],
    respuesta: 'Qué lata, lo siento. Antes de intentar de nuevo, revisa en tu banco si el cobro se hizo, para no pagar dos veces. Un vendedor revisa tu caso contigo; ten a mano tu número de pedido.',
  },
  {
    id: 'precio-iva', titulo: '¿Los precios incluyen IVA?',
    palabras: ['iva', 'iva incluido', 'incluye iva', 'mas iva', 'precio final', 'precio neto'],
    respuesta: 'Sí, los precios de la web están en pesos chilenos y con IVA incluido. Lo único aparte es el despacho, que te cotizamos antes de pagar.',
    siguientes: ['despacho-costo', 'boleta'],
  },
  {
    id: 'ofertas', titulo: '¿Tienen ofertas?',
    palabras: ['oferta', 'ofertas', 'promocion', 'promociones', 'rebaja', 'rebajas', 'liquidacion', 'cyber', 'black friday', 'cupon', 'codigo de descuento'],
    respuesta: '¡A todos nos gusta un buen precio! Los productos en oferta muestran su precio normal tachado en el catálogo. Dime qué andas buscando y te muestro el precio que tiene ahora.',
    enlaces: [{ texto: 'Ver repuestos', ruta: '/repuestos' }, { texto: 'Ver accesorios', ruta: '/accesorios' }],
  },
  {
    id: 'descuento', titulo: '¿Me hacen un descuento?', derivar: true, accion: 'cotizacion',
    palabras: ['me hace precio', 'me hacen precio', 'me hacen descuento', 'hacen descuento', 'me hace descuento', 'precio especial', 'atencion en el precio', 'me lo deja', 'una rebajita', 'un descuentito', 'mejor precio', 'igualan precio', 'descuento', 'descuentos', 'descuentito', 'mas barato en otro lado', 'mas barato en otra', 'lo vi mas barato'],
    respuesta: 'Preguntar es gratis y se entiende. Yo no puedo cambiar precios, pero un vendedor ve tu caso. Cuéntale qué productos llevas.',
    siguientes: ['ofertas'],
  },
  {
    id: 'cotizacion', titulo: '¿Me hacen una cotización?', derivar: true, accion: 'cotizacion',
    palabras: ['cotizacion formal', 'me cotizan', 'me cotiza', 'cotizarme', 'hacer una cotizacion', 'una cotizacion', 'cotizar varios', 'presupuesto'],
    respuesta: 'Claro que sí. Manda por WhatsApp la lista de lo que necesitas, con la marca, el modelo y el año de tu moto, y un vendedor te la prepara.',
  },
  {
    id: 'stock-real', titulo: '¿El stock de la web es real?',
    palabras: ['stock real', 'stock actualizado', 'stock de la pagina', 'stock de la web', 'agotado', 'agotados', 'cuando llega stock', 'cuando reponen', 'van a traer', 'les va a llegar'],
    respuesta: 'Cada ficha muestra su stock. Si dice "Consultar disponibilidad" o "Agotado", un vendedor te confirma si queda o si viene en camino, así no te ilusionas en vano. Dime qué producto buscas y lo reviso.',
    siguientes: ['encargo'],
  },
  {
    id: 'reservar-producto', titulo: '¿Me pueden guardar un producto?', derivar: true,
    palabras: ['guardar un producto', 'me lo guardan', 'me lo pueden guardar', 'me guardan', 'reservar un producto', 'reservar producto', 'me lo reservan', 'apartar', 'separar'],
    respuesta: '{{#ventaEnLinea}}Al hacer tu pedido en la web te guardamos el stock {{horasParaPagar}} horas mientras pagas. {{/ventaEnLinea}}Si necesitas que te lo guarden por más tiempo, pregúntale a un vendedor antes de venir.',
    siguientes: ['retiro'],
  },
  {
    id: 'encargo', titulo: '¿Pueden traer algo a pedido?', derivar: true, accion: 'cotizacion',
    palabras: ['a pedido', 'por encargo', 'encargar', 'encargo', 'me lo pueden traer', 'pueden conseguir', 'me consiguen', 'importar un repuesto', 'no lo encuentro', 'no encuentro el repuesto', 'no encuentro', 'chapa de contacto'],
    respuesta: 'Sé lo frustrante que es no encontrar la pieza. Mándale a un vendedor la marca, el modelo y el año de tu moto, ojalá con una foto del repuesto, y te dice si la podemos conseguir.',
    siguientes: ['foto-pieza'],
  },
  {
    id: 'boleta', titulo: '¿Dan boleta?', derivar: true,
    palabras: ['boleta', 'boletas', 'comprobante'],
    respuesta: 'Pedir tu comprobante está perfecto, además te sirve para la garantía. Un vendedor te confirma cómo te lo hacen llegar.',
    siguientes: ['garantia'],
  },
  {
    id: 'factura', titulo: '¿Dan factura?', derivar: true,
    palabras: ['factura', 'facturan', 'facturas', 'rut empresa', 'giro', 'a nombre de mi empresa'],
    respuesta: 'Si compras para tu empresa, avísale a un vendedor antes de pagar: te confirma la factura y qué datos necesita. No los escribas en este chat.',
  },
  {
    id: 'anular-pedido', titulo: '¿Puedo anular o cambiar mi pedido?', derivar: true,
    palabras: ['anular', 'anular mi pedido', 'cancelar mi pedido', 'cancelar la compra', 'cancelar el pedido', 'modificar mi pedido', 'cambiar mi pedido', 'agregar algo a mi pedido', 'me equivoque al comprar', 'me equivoque de direccion', 'cambiar la direccion', 'direccion mal'],
    respuesta: 'Calma, a todos nos pasa. Escríbele cuanto antes a un vendedor con tu número de pedido, para alcanzar a verlo antes de que salga.',
    siguientes: ['cambios'],
  },
];

/* ---------- Despacho y retiro ---------- */

const DESPACHO: PreguntaInicial[] = [
  {
    id: 'despacho-costo', titulo: '¿Cuánto cuesta el envío?', accion: 'despacho',
    palabras: ['envio', 'envios', 'despacho', 'despachos', 'despachan', 'flete', 'mandan', 'envian', 'delivery', 'costo de envio', 'cuanto cobran por', 'domicilio', 'pasan a dejar', 'mandar', 'enviar', 'me lo mandan', 'cuanto sale el envio', 'cuanto cuesta el envio', 'cuanto sale el despacho', 'cuanto cuesta el despacho'],
    // Desde la 3.4 el despacho no tiene tarifa fija: se cotiza según la dirección antes de pagar
    respuesta:
      'Llegamos a todo Chile, y el costo depende de tu dirección y de tu pedido. {{#ventaEnLinea}}Al comprar eliges despacho, te cotizamos el envío y pagas recién cuando lo apruebas, sin compromiso.{{/ventaEnLinea}}{{^ventaEnLinea}}Te lo cotizamos por WhatsApp ({{whatsapp}}) antes de pagar, sin sorpresas.{{/ventaEnLinea}}{{#retiroEnLocal}} Si prefieres, retiras gratis en el local: {{direccion}}.{{/retiroEnLocal}}',
    siguientes: ['despacho-plazo', 'retiro', 'pagos'],
  },
  {
    id: 'despacho-plazo', titulo: '¿En cuánto llega?', accion: 'despacho',
    palabras: ['cuanto demora', 'demora', 'demoran', 'plazo', 'cuando llega', 'en cuanto llega', 'tarda', 'tardan', 'dias habiles', 'cuantos dias', 'cuando me llegaria'],
    respuesta: 'Sé que la espera se hace larga cuando la moto está parada. El plazo depende de tu comuna y te lo confirmamos junto con la cotización del envío, para no prometerte una fecha que no podamos cumplir. {{despachoTexto}}.',
    siguientes: ['despacho-costo', 'retiro'],
  },
  {
    id: 'despacho-gratis', titulo: '¿Tienen envío gratis?', accion: 'despacho',
    palabras: ['envio gratis', 'despacho gratis', 'envio gratuito', 'despacho gratuito', 'gratis el envio', 'gratis el despacho'],
    respuesta: '{{#hayEnvioGratis}}Las condiciones del envío gratis te las confirmamos al cotizar tu despacho.{{/hayEnvioGratis}}{{^hayEnvioGratis}}Por ahora no tenemos envío gratis: te cotizamos el despacho antes de pagar.{{/hayEnvioGratis}}{{#retiroEnLocal}} Lo que sí es gratis es retirar en {{direccion}}.{{/retiroEnLocal}}',
    siguientes: ['despacho-costo', 'retiro'],
  },
  {
    id: 'despacho-regiones', titulo: '¿Envían a regiones?', accion: 'despacho',
    palabras: ['regiones', 'llega a', 'llegan a', 'envian a', 'mandan a', 'despachan a', 'despacho a', 'envios a', 'todo chile', 'soy de', 'vivo en', 'soy del sur', 'soy del norte', 'zona extrema', 'chiloe', 'punta arenas', 'isla', 'mandan a region', 'a region'],
    respuesta: '¡Sí! No importa si estás en el norte, en el sur o en la cordillera: despachamos a las {{regionesDespacho}} regiones de Chile. El costo y el plazo dependen de tu comuna y te los cotizamos antes de pagar.',
    siguientes: ['despacho-costo', 'despacho-empresa'],
  },
  {
    id: 'despacho-empresa', titulo: '¿Con qué empresa envían?', accion: 'despacho', derivar: true,
    palabras: ['que empresa envian', 'empresa de envio', 'empresa de transporte', 'courier', 'starken', 'chilexpress', 'bluexpress', 'blue express', 'correos de chile', 'por pagar', 'que empresa mandan', 'que empresa despachan'],
    respuesta: 'La empresa de transporte se define al cotizar, según tu dirección y el tamaño del pedido. Si tienes una preferida o una sucursal que te quede cerca, díselo al vendedor.',
    siguientes: ['despacho-costo'],
  },
  {
    id: 'despacho-hoy', titulo: '¿Me puede llegar hoy?', accion: 'despacho', derivar: true,
    palabras: ['llega hoy', 'llegar hoy', 'entrega hoy', 'para hoy', 'hoy mismo', 'mismo dia', 'para manana', 'llega manana', 'envio express', 'uber flash', 'es urgente', 'urgente', 'urgencia', 'apurado', 'apuro', 'lo antes posible'],
    respuesta: 'Se nota que te urge, así que vamos directo.{{#retiroEnLocal}} Lo más rápido suele ser pasar al local, en {{direccion}} ({{horario}}).{{/retiroEnLocal}} Un vendedor te confirma si lo que buscas está disponible y si hay forma de que te llegue antes.',
    siguientes: ['retiro', 'horario'],
  },
  {
    id: 'retiro', titulo: '¿Puedo retirar en el local?', accion: 'despacho',
    palabras: ['retiro', 'retirar', 'retirarlo', 'pasar a buscar', 'ir a buscar', 'voy a buscar', 'paso a buscar', 'retiro en tienda', 'pasar a buscarlo', 'ir a buscarlo', 'buscarlo', 'pasar al local'],
    respuesta: '{{#retiroEnLocal}}¡Sí, encantados de recibirte! Retiras sin costo en {{direccion}}, {{horario}}. Espera nuestro aviso de que está listo antes de venir.{{/retiroEnLocal}}{{^retiroEnLocal}}Por ahora no tenemos retiro en el local: despachamos a todo Chile.{{/retiroEnLocal}}',
    enlaces: MAPA, siguientes: ['horario', 'retira-otro', 'despacho-costo'],
  },
  {
    id: 'retira-otro', titulo: '¿Puede retirar otra persona?', derivar: true,
    palabras: ['retirar otra persona', 'retire otra persona', 'otra persona', 'retira otra persona', 'retirar un familiar', 'mandar a alguien', 'retirar por mi', 'retire mi', 'hermano retirar', 'hermana retirar', 'senora retirar', 'esposo retirar', 'esposa retirar', 'pareja retirar', 'papa retirar', 'mama retirar', 'hijo retirar', 'amigo retirar'],
    respuesta: 'Se entiende, no siempre se puede ir. Avísale antes a un vendedor quién va a retirar y te dice qué tiene que llevar, así no pierde el viaje.',
    siguientes: ['retiro'],
  },
  {
    id: 'no-estoy-en-casa', titulo: '¿Y si no estoy cuando llega?', derivar: true,
    palabras: ['no estoy en casa', 'no estoy en la casa', 'no hay nadie', 'nadie en la casa', 'no me encuentran', 'dejar en conserjeria', 'conserjeria', 'enviar a mi trabajo', 'no estoy cuando llega'],
    respuesta: 'Que eso no te quite el sueño. Puedes darnos una dirección donde siempre haya alguien, como tu trabajo. Un vendedor te cuenta qué hace la empresa de transporte si no te encuentra.',
    siguientes: ['despacho-empresa'],
  },
  {
    id: 'paquete-danado', titulo: 'Mi paquete llegó dañado', derivar: true,
    palabras: ['llego danado', 'llego roto', 'llego quebrado', 'llego abierto', 'llego golpeado', 'llego malo', 'llego mala', 'venia roto', 'venia quebrado', 'caja abierta', 'paquete danado', 'caja abollada', 'abollado', 'abollada', 'viene rayado', 'venia rayado', 'llego rayado'],
    respuesta: 'Uf, qué pena recibirlo así después de esperarlo. Saca fotos del paquete y del producto, guarda la caja y no lo instales. Un vendedor lo revisa contigo y ven la solución.',
    enlaces: CAMBIOS,
  },
  {
    id: 'faltan-productos', titulo: 'Me faltó algo en el pedido', derivar: true,
    palabras: ['me falto', 'falta un producto', 'faltan productos', 'llego incompleto', 'vino incompleto', 'no venia', 'pedido incompleto'],
    respuesta: 'Lamento el mal rato. Revisa que no quede nada dentro del embalaje, sácale una foto a lo que llegó y mándasela a un vendedor con tu número de pedido para resolverlo.',
  },
  {
    id: 'despacho-extranjero', titulo: '¿Envían fuera de Chile?', derivar: true,
    palabras: ['fuera de chile', 'otro pais', 'envio internacional', 'envios internacionales', 'enviar al extranjero', 'desde argentina', 'a argentina', 'desde peru', 'a bolivia'],
    respuesta: '¡Qué bueno que nos lean desde lejos! Nuestro despacho publicado es dentro de Chile. Si necesitas algo distinto, un vendedor te dice si hay alternativa.',
  },
  {
    id: 'despacho-moto', titulo: '¿Envían motos a regiones?', derivar: true,
    palabras: ['envian motos', 'envian la moto', 'despachan motos', 'despachan la moto', 'mandan la moto', 'mandan motos', 'envio de la moto', 'envio de motos', 'llevar la moto a regiones', 'enviar la moto', 'trasladan la moto', 'motos a regiones', 'motos a region', 'moto a region', 'moto a regiones'],
    respuesta: 'Las motos 0 km se entregan en nuestro local de {{direccion}}. Si vives lejos, un vendedor te orienta sobre cómo coordinarlo.',
    enlaces: VER_MOTOS,
  },
];

/* ---------- Garantía y cambios ---------- */

const POSVENTA: PreguntaInicial[] = [
  {
    id: 'garantia', titulo: '¿Tienen garantía?',
    palabras: ['garantia', 'falla de fabrica', 'viene malo', 'vino malo', 'salio malo', 'salio mala', 'defectuoso', 'defectuosa', 'garantizado', 'me duro poco', 'murio la bateria', 'duro semanas', 'fallo', 'no funciona', 'no carga'],
    respuesta: 'Sí, compra con calma: {{garantia}}. Si un producto falla, puedes elegir entre cambio, reparación o devolución. Tráelo al local o escríbenos y lo vemos juntos.',
    enlaces: CAMBIOS, siguientes: ['cambios', 'sin-boleta'],
  },
  {
    id: 'cambios', titulo: '¿Hacen cambios o devoluciones?',
    palabras: ['cambio', 'cambios', 'cambiarlo', 'cambiarla', 'devolucion', 'devoluciones', 'devolver', 'devolverlo', 'retracto', 'arrepentirme', 'arrepiento', 'arrepenti', 'quien paga el envio', 'cuantos dias tengo', 'plazo para devolver', 'no me sirve'],
    respuesta: 'Sí, y no te preocupes, a cualquiera le pasa. {{cambios}}',
    enlaces: CAMBIOS, siguientes: ['producto-equivocado', 'reembolso', 'garantia'],
  },
  {
    id: 'producto-equivocado', titulo: 'No me sirvió el repuesto',
    palabras: ['no me sirvio', 'no le sirvio', 'no me quedo', 'no le quedo', 'no me calzo', 'no le calza', 'no calza', 'no era', 'compre mal', 'pedi mal', 'producto equivocado', 'repuesto equivocado', 'me mandaron otro', 'me mandaron otra', 'llego otra cosa', 'me equivoque de repuesto', 'no eran', 'no es lo que pedi', 'no es la que pedi'],
    respuesta: 'Pucha, qué rabia da eso. Si puedes, no lo instales ni botes el embalaje, porque sin uso es más fácil de cambiar. Escríbenos al {{whatsapp}} con tu número de pedido y la marca, el modelo y el año de tu moto, y buscamos el que corresponde.',
    enlaces: CAMBIOS, siguientes: ['cambios', 'compatibilidad'],
  },
  {
    id: 'cambio-talla', titulo: '¿Puedo cambiar la talla?',
    palabras: ['cambiar la talla', 'cambio de talla', 'cambiar talla', 'cambiar el casco', 'me quedo chico', 'me quedo grande', 'me queda chico', 'me queda grande', 'no me queda', 'me aprieta'],
    respuesta: 'Un casco o unos guantes que no quedan bien no se disfrutan ni protegen igual. Guárdalo sin uso, con su embalaje y etiquetas, y escríbenos al {{whatsapp}} para ver el cambio según el stock. Ojo: por higiene no se aceptan cascos usados, salvo falla de fábrica.',
    enlaces: CAMBIOS, siguientes: ['talla-casco'],
  },
  {
    id: 'reembolso', titulo: '¿Cómo me devuelven la plata?',
    palabras: ['reembolso', 'reembolsan', 'devuelven la plata', 'devolucion de dinero', 'devuelven el dinero', 'devolver la plata', 'me devuelven', 'recuperar mi plata'],
    respuesta: 'Tu plata te importa y a nosotros también. Si la devolución corresponde, se hace por el mismo medio con que pagaste. Lo que tarda en verse depende también de tu banco.',
    enlaces: CAMBIOS, siguientes: ['cambios'],
  },
  {
    id: 'sin-boleta', titulo: 'Perdí la boleta, ¿sirve la garantía?', derivar: true,
    palabras: ['perdi la boleta', 'sin boleta', 'no tengo la boleta', 'no tengo boleta', 'sin la caja', 'bote la caja', 'no tengo la caja', 'bote la boleta'],
    respuesta: 'No te angusties. Busca el correo de tu compra, tu número de pedido o el comprobante del pago, que ayudan a encontrarla. Un vendedor revisa tu caso.',
    siguientes: ['garantia'],
  },
  {
    id: 'garantia-instalacion', titulo: '¿Pierdo la garantía si lo instalo yo?', derivar: true,
    palabras: ['pierdo la garantia', 'garantia si lo instalo', 'pierde la garantia', 'garantia si lo pongo', 'garantia si lo instala', 'lo instale yo'],
    respuesta: 'Qué bueno que preguntes antes de meter mano. La garantía cubre fallas del producto; un daño por una mala instalación se revisa caso a caso. Un vendedor te aclara el tuyo.',
    enlaces: CAMBIOS, siguientes: ['instalacion'],
  },
];

/* ---------- Repuestos ---------- */

const REPUESTOS: PreguntaInicial[] = [
  {
    id: 'compatibilidad', titulo: '¿Cómo sé si le sirve a mi moto?',
    palabras: ['le sirve', 'le sirven', 'me sirve', 'sirve para', 'sirven para', 'le queda', 'le hace', 'es compatible', 'compatible', 'compatibles', 'compatibilidad', 'le calza', 'calza en', 'son las mismas', 'son iguales'],
    respuesta: 'Nadie quiere comprar dos veces. Dime la marca, el modelo y el año de tu moto y te muestro lo que hay. Si la compatibilidad no está confirmada, mándanos una foto de la pieza al {{whatsapp}} y la revisamos antes de que pagues.',
    siguientes: ['foto-pieza', 'producto-equivocado'],
  },
  {
    id: 'foto-pieza', titulo: 'No sé cómo se llama la pieza', derivar: true,
    palabras: ['no se como se llama', 'no se el nombre', 'no se que repuesto', 'no se que pieza', 'mandar una foto', 'mandar foto', 'enviar foto', 'enviar una foto', 'le mando una foto', 'tengo la foto', 'como se llama la pieza'],
    respuesta: 'No tienes por qué saberlo, para eso estamos. Sácale una foto a la pieza y mándala por WhatsApp con la marca, el modelo y el año de tu moto. Un vendedor la reconoce contigo.',
  },
  {
    id: 'otra-marca-moto', titulo: '¿Tienen repuestos para motos chinas?', derivar: true,
    palabras: ['motos chinas', 'moto china', 'moto generica', 'keeway', 'euromot', 'takasaki', 'loncin', 'lifan', 'zongshen', 'mi marca no aparece', 'no aparece mi moto', 'no sale mi moto'],
    respuesta: 'Aquí se quiere a todas las motos por igual. Hay piezas que comparten varias marcas, así que puede que tengamos la tuya. Mándale a un vendedor el modelo, el año, la cilindrada y una foto del repuesto.',
    siguientes: ['foto-pieza'],
  },
  {
    id: 'moto-antigua', titulo: '¿Hay repuestos para motos antiguas?', derivar: true,
    palabras: ['moto antigua', 'motos antiguas', 'moto clasica', 'motos clasicas', 'moto vieja', 'moto viejita', 'restaurar', 'restaurando', 'restauracion', 'era de mi papa', 'era de mi abuelo'],
    respuesta: 'Qué bonito mantener viva una moto con historia. Para las antiguas conviene comparar la pieza a mano: mándale a un vendedor una foto y sus medidas, y te dice si tenemos algo que le sirva.',
    siguientes: ['foto-pieza'],
  },
  {
    id: 'pastillas-cuando', titulo: '¿Cuándo cambio las pastillas de freno?', buscar: 'pastillas de freno',
    palabras: ['cuando cambiar pastillas', 'cuando cambio las pastillas', 'cuando se cambian las pastillas', 'cuanto duran las pastillas', 'duran las pastillas', 'cambiar las pastillas', 'pastillas gastadas', 'suenan los frenos', 'chillan los frenos', 'suena al frenar', 'chilla al frenar', 'frena poco', 'no frena', 'suena el freno', 'fierro con fierro', 'frenos largos', 'cada cuanto las pastillas', 'cada cuanto cambian pastillas'],
    respuesta: 'Con los frenos no te arriesgues, que en la casa te esperan. Cámbialas si queda menos de 2 mm de material, si suenan a metal o si la maneta se siente rara. Si la moto frena mal, no la uses hasta que la vea un mecánico. Estas son las pastillas publicadas:',
    siguientes: ['pastillas-tipo', 'compatibilidad'],
  },
  {
    id: 'pastillas-tipo', titulo: '¿Pastillas orgánicas o sinterizadas?', buscar: 'pastillas de freno',
    palabras: ['organicas o sinterizadas', 'sinterizadas u organicas', 'diferencia pastillas', 'que pastillas son mejores', 'que pastillas me recomiendan', 'pastillas recomiendan', 'mejores pastillas', 'sinterizadas'],
    respuesta: 'Depende de cómo andas. Las orgánicas son suaves y silenciosas, buenas para ciudad. Las sinterizadas aguantan más calor, lluvia y uso exigente. Lo primero es que tengan la forma de tu cáliper; compara con las que tienes puestas.',
    siguientes: ['pastillas-cuando', 'foto-pieza'],
  },
  {
    id: 'neumatico-medida', titulo: '¿Qué neumático lleva mi moto?', buscar: 'neumatico',
    palabras: ['que neumatico', 'que neumaticos', 'que llanta', 'que rueda lleva', 'que medida', 'medida de neumatico', 'medida del neumatico', 'medida de la llanta', 'como leo la medida', 'numeros del neumatico'],
    respuesta: 'La medida está escrita en el costado de tu neumático, algo como 90/90-18: ancho, perfil y aro. Respeta la que indica el manual, porque de eso depende tu estabilidad. Escríbeme la medida y la busco.',
    siguientes: ['neumatico-cuando', 'neumatico-camara'],
  },
  {
    id: 'neumatico-cuando', titulo: '¿Cuándo cambio los neumáticos?', buscar: 'neumatico',
    palabras: ['cuando cambiar neumatico', 'cuando cambiar los neumaticos', 'cuando cambio los neumaticos', 'cuando cambio las llantas', 'cuanto dura un neumatico', 'cuanto duran los neumaticos', 'cuanto duran las llantas', 'neumatico liso', 'neumaticos lisos', 'neumatico gastado', 'llantas lisas', 'llanta gastada', 'neumatico partido', 'presion de los neumaticos', 'cuanta presion', 'cuando cambiar neumaticos'],
    respuesta: 'Son lo único que te une al camino, así que cuídalos. Cámbialos si el dibujo llegó al testigo de desgaste, si tienen grietas o bultos, o si ya están muy viejos. Revisa la presión en frío, con el valor del manual de tu moto.',
    siguientes: ['neumatico-medida'],
  },
  {
    id: 'neumatico-camara', titulo: '¿Con cámara o tubular?', derivar: true, buscar: 'neumatico',
    palabras: ['con camara', 'sin camara', 'lleva camara', 'tubular', 'tubulares', 'tubeless', 'camara de aire'],
    respuesta: 'En el costado sale: "Tubeless" va sin cámara y "Tube Type" va con cámara. También manda la llanta: las de rayos suelen llevar cámara. Un vendedor te confirma cómo es el que te gusta.',
    siguientes: ['neumatico-medida'],
  },
  {
    id: 'bateria-cual', titulo: '¿Qué batería lleva mi moto?', buscar: 'bateria',
    palabras: ['que bateria', 'cual bateria', 'bateria recomiendan', 'bateria lleva', 'bateria usa', 'bateria le sirve', 'codigo de la bateria', 'bateria compatible'],
    respuesta: 'Mira el código impreso en tu batería actual, por ejemplo YTX7A-BS: ese es el dato que manda, junto con el lado del polo positivo. Escríbemelo y te la busco. Estas son las que tenemos publicadas:',
    siguientes: ['bateria-duracion', 'compatibilidad'],
  },
  {
    id: 'bateria-duracion', titulo: '¿Cuánto dura una batería?', buscar: 'bateria',
    palabras: ['cuanto dura la bateria', 'cuanto dura una bateria', 'dura la bateria', 'duran las baterias', 'se descarga', 'se me descargo', 'bateria descargada', 'cargar la bateria', 'bateria muerta', 'cuidar la bateria', 'cambiar la bateria', 'mantenedor de bateria'],
    respuesta: 'Suele durar entre 2 y 4 años, según el uso y el cuidado. Sufre cuando la moto pasa mucho tiempo parada, así que sácala a pasear o usa un cargador para motos. Si se descarga seguido, pide que revisen también la carga: puede no ser la batería.',
    siguientes: ['bateria-cual'],
  },
  {
    id: 'bujia-cual', titulo: '¿Qué bujía lleva mi moto?', buscar: 'bujia',
    palabras: ['que bujia', 'que bujias', 'cual bujia', 'bujia lleva', 'bujia usa', 'codigo de la bujia', 'equivalencia de bujia', 'bujia recomiendan'],
    respuesta: 'El código está en la bujía y en el manual, por ejemplo CR7HSA. Usa el mismo, porque cambian la rosca y el grado térmico y un error puede dañar el motor. Escríbemelo y te digo si está.',
    siguientes: ['bujia-cuando'],
  },
  {
    id: 'bujia-cuando', titulo: '¿Cuándo cambio la bujía?', buscar: 'bujia',
    palabras: ['cuando cambiar bujia', 'cuando cambio la bujia', 'cuando se cambia la bujia', 'cada cuanto la bujia', 'cada cuanto bujia', 'cuanto dura la bujia', 'cuanto dura una bujia', 'bujia negra', 'bujia mala', 'bujia gastada'],
    respuesta: 'Es una pieza chiquita que cambia mucho cómo anda tu moto. El plazo sale en el manual; en motos chicas suele revisarse cada 5.000 km y cambiarse cerca de los 10.000. Si cuesta partir o tironea, revísala antes.',
    siguientes: ['bujia-cual'],
  },
  {
    id: 'transmision-cuando', titulo: '¿Cuándo cambio la cadena?', buscar: 'kit transmision',
    palabras: ['cuando cambiar la cadena', 'cuando cambio la cadena', 'cuando cambiar el kit', 'cuando cambio el kit', 'cadena suelta', 'cadena estirada', 'cadena gastada', 'suena la cadena', 'dientes gastados', 'tensar la cadena', 'se sale la cadena', 'salta la cadena'],
    respuesta: 'La cadena avisa antes de fallar, escúchala. Cámbiala junto con el piñón y la corona si los dientes están en punta, si la cadena se estiró o si no logras tensarla pareja. Si se sale, no andes así: es peligroso.',
    siguientes: ['cadena-cada-cuanto', 'compatibilidad'],
  },
  {
    id: 'filtro-aire', titulo: '¿Cada cuánto cambio el filtro?', buscar: 'filtro aire',
    palabras: ['cada cuanto el filtro', 'cada cuanto se cambia el filtro', 'cuando cambio el filtro', 'cuando cambiar el filtro', 'limpiar el filtro', 'lavar el filtro', 'filtro sucio', 'filtro de aire sucio', 'cada cuanto cambio el filtro', 'filtro se lava', 'lava o cambia el filtro'],
    respuesta: 'Tu moto también necesita respirar bien. El de aceite conviene cambiarlo con el aceite, y el de aire según el manual, antes si andas en tierra. Los de espuma se lavan y se aceitan; los de papel se cambian.',
    siguientes: ['aceite-cada-cuanto'],
  },
  {
    id: 'foco-led', titulo: '¿Le puedo poner foco LED?', derivar: true, buscar: 'optica led',
    palabras: ['foco led', 'focos led', 'luces led', 'luz led', 'ampolleta led', 'poner led', 'alumbra poco', 'ilumina poco', 'neblineros', 'exploradoras'],
    respuesta: 'Ver y que te vean bien en la noche vale oro. Antes de cambiar el foco hay que revisar el conector, el soporte y si tu sistema eléctrico lo aguanta, y que quede en regla para la revisión técnica. Un vendedor te orienta con tu modelo.',
  },
  {
    id: 'cercha', titulo: '¿Qué es la cercha de partida?', buscar: 'cercha de partida',
    palabras: ['que es la cercha', 'para que sirve la cercha', 'cercha mala', 'patina la partida', 'patina el arranque', 'gira en banda', 'gira el motor de partida'],
    respuesta: 'Es el embrague que une el motor de partida con el motor de tu moto. Si aprietas el botón y se escucha girar en banda sin que parta, puede ser la cercha. Pide que la revise un mecánico antes de comprar, para que gastes solo en lo que necesitas.',
    siguientes: ['compatibilidad'],
  },
  {
    id: 'empaquetadura', titulo: '¿Qué kit de empaquetaduras necesito?', buscar: 'empaquetaduras',
    palabras: ['que empaquetadura', 'que empaquetaduras', 'que kit de empaquetaduras', 'que juntas', 'que trae el kit de empaquetaduras', 'empaquetadura de culata', 'ajuste de motor', 'reparar el motor', 'desarmar el motor'],
    respuesta: 'Un ajuste de motor es como una segunda vida para tu moto. El kit se elige por el modelo del motor, por ejemplo CG-150 o GY6-125, y no solo por la cilindrada. Confírmalo con tu mecánico y escríbeme el modelo para buscarlo.',
    siguientes: ['compatibilidad'],
  },
  {
    id: 'instalacion', titulo: '¿Instalan los repuestos?', derivar: true,
    palabras: ['instalan', 'instalacion', 'instalar', 'instalarlo', 'colocan', 'tienen taller', 'taller', 'mecanico', 'mecanicos', 'mano de obra', 'me lo ponen', 'lo ponen ustedes', 'hacen mantenciones', 'hacen mantencion'],
    respuesta: 'Dejar la moto en buenas manos da tranquilidad. No tengo confirmado si hacemos la instalación, así que un vendedor te dice qué opciones hay para lo que necesitas.',
  },
  {
    id: 'mantencion', titulo: '¿Qué le reviso a mi moto?', buscar: 'aceite 4t',
    palabras: ['que le reviso', 'que reviso', 'que debo revisar', 'mantencion basica', 'que mantencion', 'mantencion de la moto', 'cuidar mi moto', 'cuidados de la moto', 'puesta a punto', 'antes de un viaje', 'voy a viajar', 'viaje largo', 'salgo de viaje'],
    respuesta: '¡Qué rico salir a rodar! Para ir y volver bien, revisa frenos, presión y dibujo de los neumáticos, nivel de aceite, tensión de la cadena, luces y batería. Lleva tus documentos y cuéntale a alguien tu ruta. Si algo te hace dudar, pasa donde un mecánico antes.',
    siguientes: ['pastillas-cuando', 'neumatico-cuando', 'cadena-cada-cuanto'],
  },
];

/* ---------- Aceites y lubricantes ---------- */

const LUBRICANTES: PreguntaInicial[] = [
  {
    id: 'aceite-cual', titulo: '¿Qué aceite le pongo a mi moto?', buscar: 'aceite 4t',
    palabras: ['que aceite', 'cual aceite', 'aceite recomiendan', 'aceite me recomienda', 'aceite lleva', 'aceite usa', 'aceite le pongo', 'aceite le echo', 'aceite le hecho', 'mejor aceite', 'aceite es mejor', 'que viscosidad'],
    respuesta: 'Qué bueno que la cuides, el aceite es la sangre del motor. Usa la viscosidad que indica tu manual, por ejemplo 10W-40 o 20W-50, y que sea para motos 4T, porque también lubrica el embrague. Estos son los que tenemos publicados:',
    siguientes: ['aceite-cada-cuanto', 'aceite-sintetico', 'aceite-cantidad'],
  },
  {
    id: 'aceite-cada-cuanto', titulo: '¿Cada cuánto cambio el aceite?', buscar: 'aceite 4t',
    palabras: ['cada cuanto el aceite', 'cada cuanto cambio el aceite', 'cada cuanto se cambia el aceite', 'cada cuanto cambiar aceite', 'cada cuantos kilometros', 'cuando cambio el aceite', 'cuando cambiar el aceite', 'cuando le toca el aceite', 'cuanto dura el aceite', 'cambio de aceite'],
    respuesta: 'Manda el manual de tu moto. Como referencia, en motos de 100 a 250 cc suele ser cada 2.000 a 4.000 km, y antes si trabajas con ella o andas en mucho taco. Un aceite a tiempo sale mucho más barato que un motor.',
    siguientes: ['aceite-cual', 'filtro-aire'],
  },
  {
    id: 'aceite-cantidad', titulo: '¿Cuánto aceite lleva?',
    palabras: ['cuanto aceite', 'cuantos litros', 'cantidad de aceite', 'litros de aceite', 'alcanza un litro', 'alcanza con un litro', 'nivel de aceite', 'cuanto aceite lleva', 'cuanto aceite le echo'],
    respuesta: 'La cantidad exacta sale en el manual o grabada cerca del tapón. Muchas motos de 125 a 200 cc llevan cerca de un litro, pero no te guíes solo por eso: mide con la varilla o el visor, y no la llenes de más.',
    siguientes: ['aceite-cual', 'aceite-cada-cuanto'],
  },
  {
    id: 'aceite-sintetico', titulo: '¿Sintético, semisintético o mineral?', buscar: 'aceite 4t',
    palabras: ['sintetico o mineral', 'mineral o sintetico', 'semisintetico o sintetico', 'sintetico o semisintetico', 'diferencia sintetico', 'sintetico es mejor', 'aceite mineral', 'es sintetico', 'mejor sintetico', 'sintetico semisintetico mineral', 'sintetico o semi'],
    respuesta: 'El sintético protege mejor con calor y exigencia, el semisintético es un buen equilibrio para el día a día y el mineral es el más básico. Más que el más caro, elige el que pide el manual y cámbialo a tiempo.',
    siguientes: ['aceite-cual'],
  },
  {
    id: 'aceite-2t-4t', titulo: '¿Qué diferencia hay entre 2T y 4T?',
    palabras: ['2t o 4t', '4t o 2t', 'diferencia 2t', 'diferencia entre 2t', '2 tiempos o 4 tiempos', 'es 2t', 'es 4t', 'que significa 4t', 'que significa 2t', 'mezcla 2t', 'mezcla de aceite', 'proporcion de aceite'],
    respuesta: 'No te compliques, es simple: el 2T se mezcla o se quema con la bencina, y el 4T va en el cárter y se cambia cada cierto tiempo. No son intercambiables. Casi todas las motos de calle de hoy son 4T; confírmalo en tu manual, igual que la proporción de la mezcla.',
    siguientes: ['aceite-cual'],
  },
  {
    id: 'aceite-auto', titulo: '¿Sirve aceite de auto?', buscar: 'aceite 4t',
    palabras: ['aceite de auto', 'aceite para auto', 'aceite de autos', 'aceite de vehiculo', 'aceite del auto'],
    respuesta: 'Mejor que no, por cariño a tu embrague. En la mayoría de las motos el aceite también baña el embrague, y muchos aceites de auto traen aditivos que lo hacen patinar. Usa uno para motos 4T, idealmente con norma JASO MA.',
    siguientes: ['aceite-cual'],
  },
  {
    id: 'cadena-cada-cuanto', titulo: '¿Cada cuánto lubrico la cadena?', buscar: 'lubricante de cadena',
    palabras: ['cada cuanto la cadena', 'cada cuanto lubrico la cadena', 'cada cuanto se lubrica', 'como lubrico', 'como limpio la cadena', 'limpiar la cadena', 'lubricar la cadena', 'engrasar la cadena', 'echarle a la cadena', 'cadena seca', 'cadena oxidada'],
    respuesta: 'Un cariñito cada 500 km más o menos, y siempre después de lluvia o barro. Limpia, seca y aplica por el lado interior con el motor apagado. Nunca con el motor andando: los dedos no tienen repuesto.',
    siguientes: ['transmision-cuando'],
  },
  {
    id: 'liquido-frenos', titulo: '¿Qué líquido de frenos uso?', buscar: 'liquido de frenos',
    palabras: ['que liquido de freno', 'que liquido de frenos', 'cambiar liquido de freno', 'cambiar el liquido', 'cada cuanto liquido de freno', 'cada cuanto el liquido', 'dot 3 o dot 4', 'dot4 o dot5', 'mezclar dot'],
    respuesta: 'Usa el DOT que dice la tapa del depósito; en motos lo más común es DOT 4. Se recomienda cambiarlo cada 2 años, porque absorbe humedad y pierde fuerza. No mezcles con DOT 5, y si no lo has hecho antes, déjaselo a un mecánico: son tus frenos.',
    siguientes: ['pastillas-cuando'],
  },
  {
    id: 'refrigerante-uso', titulo: '¿Puedo usar agua en el radiador?', buscar: 'refrigerante',
    palabras: ['agua en el radiador', 'agua al radiador', 'echarle agua', 'que refrigerante', 'cambiar el refrigerante', 'se calienta', 'se recalienta', 'recalentada', 'sube la temperatura'],
    respuesta: 'El agua sola puede oxidar y hervir antes, así que lo sano es refrigerante. Si tu moto se recalienta, detente, déjala enfriar y nunca abras el radiador caliente, que te puedes quemar. Si se repite, llévala a revisar.',
  },
];

/* ---------- Cascos y accesorios ---------- */

const ACCESORIOS: PreguntaInicial[] = [
  {
    id: 'talla-casco', titulo: '¿Qué talla de casco soy?', buscar: 'casco',
    palabras: ['que talla de casco', 'talla de casco', 'talla del casco', 'talla casco', 'talla soy', 'como se mi talla', 'como mido', 'medir mi cabeza', 'medir la cabeza', 'tallas de casco', 'tallas tienen'],
    respuesta: 'Mide el contorno de tu cabeza con una huincha, un dedo sobre las cejas. Como guía: S 55-56 cm, M 57-58, L 59-60 y XL 61-62, aunque cambia según la marca. Debe quedar firme y parejo, sin doler. Antes de comprar, un vendedor te confirma las tallas disponibles.',
    siguientes: ['casco-tipo', 'cambio-talla', 'probar-casco'],
  },
  {
    id: 'probar-casco', titulo: '¿Me puedo probar los cascos?', derivar: true,
    palabras: ['probar casco', 'probar el casco', 'probar los cascos', 'probarme', 'probarmelo', 'probarme el casco', 'ver los productos', 'verlo en persona', 'verlos en la tienda'],
    respuesta: 'Probárselo es la mejor forma de elegir. Estamos en {{direccion}}, {{horario}}. Pregúntale antes a un vendedor si el modelo que te gusta está en el local, para que el viaje valga la pena.',
    enlaces: MAPA, siguientes: ['talla-casco'],
  },
  {
    id: 'casco-tipo', titulo: '¿Casco integral o abatible?', buscar: 'casco',
    palabras: ['integral o abatible', 'abatible o integral', 'que casco', 'cual casco', 'casco recomiendan', 'casco me recomiendan', 'mejor casco', 'diferencia casco', 'casco mas seguro', 'integral abatible'],
    respuesta: 'El integral es una sola pieza, más silencioso y firme. El abatible se abre adelante, cómodo si usas lentes o haces muchas paradas. El mejor es el que te queda bien y te pones siempre: queremos que llegues a tu casa.',
    siguientes: ['talla-casco', 'casco-certificado'],
  },
  {
    id: 'casco-certificado', titulo: '¿Los cascos son certificados?', derivar: true,
    palabras: ['casco certificado', 'cascos certificados', 'certificacion', 'certificado', 'certificados', 'homologado', 'homologados', 'norma dot', 'norma ece', 'ece'],
    respuesta: 'Me encanta que lo preguntes, es tu cabeza la que va adentro. La certificación depende de cada modelo y no la tengo a mano, así que un vendedor te la confirma en el casco que te guste.',
    siguientes: ['casco-tipo'],
  },
  {
    id: 'casco-duracion', titulo: '¿Cada cuánto se cambia el casco?', buscar: 'casco',
    palabras: ['cuanto dura un casco', 'cuanto dura el casco', 'cada cuanto casco', 'cada cuanto el casco', 'casco vence', 'vencen los cascos', 'cambiar el casco viejo', 'se me cayo el casco', 'casco golpeado', 'casco usado', 'cada cuanto se cambia el casco'],
    respuesta: 'Lo habitual es cambiarlo cerca de los 5 años, y siempre después de un golpe fuerte aunque no se note. Por dentro puede haber perdido su protección. Es una pieza que se da por ti, no la estires de más.',
    siguientes: ['casco-tipo', 'talla-casco'],
  },
  {
    id: 'casco-limpieza', titulo: '¿Cómo limpio mi casco?',
    palabras: ['limpiar el casco', 'limpiar casco', 'limpio el casco', 'limpio mi casco', 'lavar el casco', 'lavo el casco', 'visor rayado', 'visor empanado', 'se empana', 'limpiar el visor', 'mal olor'],
    respuesta: 'Con agua tibia, jabón neutro y un paño suave. Nada de bencina, alcohol ni solventes, que dañan el casco y el visor. Si el interior se saca, lávalo a mano y sécalo a la sombra. Quedará como nuevo para la próxima salida.',
    siguientes: ['casco-duracion'],
  },
  {
    id: 'casco-ninos', titulo: '¿Tienen cascos para niños?', derivar: true,
    palabras: ['casco para nino', 'casco para nina', 'casco de nino', 'casco nino', 'cascos para ninos', 'casco infantil', 'casco para mi hijo', 'casco para mi hija', 'llevar a mi hijo', 'llevar a mi hija'],
    respuesta: 'Cuidar a los más chicos es lo primero. Un casco de adulto no los protege bien, así que mejor que un vendedor te confirme si hay tallas infantiles. Ten a mano la medida del contorno de su cabeza.',
    siguientes: ['talla-casco'],
  },
  {
    id: 'guantes-talla', titulo: '¿Qué talla de guantes soy?', derivar: true, buscar: 'guantes',
    palabras: ['talla de guantes', 'talla guantes', 'tallas de guantes', 'talla de los guantes', 'guantes de mujer', 'guantes para mujer', 'guantes de invierno', 'guantes impermeables', 'guantes para el frio'],
    respuesta: 'Mide el contorno de tu palma sin contar el pulgar y pásale esa medida a un vendedor, que te confirma tallas y materiales. Deben quedar ajustados, pero dejarte mover bien los dedos.',
  },
  {
    id: 'top-case', titulo: '¿El top case le sirve a mi moto?', derivar: true, buscar: 'top case',
    palabras: ['top case le sirve', 'top case universal', 'baul universal', 'base del top case', 'trae la base', 'incluye la base', 'trae base', 'necesito parrilla', 'necesita parrilla', 'parrilla', 'instalar el top case', 'instalar un baul', 'anclaje'],
    respuesta: 'Un buen baúl te cambia la vida, se acabó la mochila en la espalda. Necesitas una parrilla firme en tu moto y que la base calce con ella. Mándale una foto de la parte trasera de tu moto a un vendedor y te confirma.',
    siguientes: ['top-case-casco'],
  },
  {
    id: 'top-case-casco', titulo: '¿Cabe un casco en el top case?', derivar: true, buscar: 'top case',
    palabras: ['cabe un casco', 'caben cascos', 'cabe el casco', 'caben dos cascos', 'cabe casco', 'cuantos litros tiene el baul', 'cuantos litros tiene el top case', 'capacidad del top case', 'capacidad del baul', 'que tan grande es el baul'],
    respuesta: 'Depende del baúl y de tu casco, los integrales ocupan más. Revisa la ficha del que te gusta, y si no sale la capacidad, un vendedor te la confirma. Estos son los que tenemos:',
    siguientes: ['top-case'],
  },
  {
    id: 'punos', titulo: '¿Los puños son universales?', derivar: true, buscar: 'punos',
    palabras: ['punos universales', 'punos son universales', 'punos le sirven', 'medida de los punos', 'que punos', 'cambiar los punos', 'poner punos'],
    respuesta: 'Es un cambio chico que se siente en cada kilómetro. Depende del diámetro de tu manubrio, que en casi todas las motos es de 22 mm. Un vendedor te confirma la medida del modelo que te guste.',
  },
  {
    id: 'cubre-manos', titulo: '¿Los cubre manos son universales?', derivar: true, buscar: 'cubre manos',
    palabras: ['cubre manos universales', 'cubre manos son universales', 'cubre manos le sirven', 'cubre manos le hacen', 'que cubre manos', 'instalar cubre manos', 'cualquier manubrio', 'frio en las manos'],
    respuesta: 'Tus manos te lo van a agradecer, por el viento y por las ramas. Que calcen depende del manubrio y del espacio que dejan las manetas y los espejos. Mándale a un vendedor una foto del tuyo y te confirma cuál va.',
    siguientes: ['punos'],
  },
  {
    id: 'anticerol', titulo: '¿Para qué sirve la antena anticerol?', buscar: 'antena anticerol',
    palabras: ['que es la antena', 'para que sirve la antena', 'antena anticerol', 'anticerol', 'corta hilo', 'hilo curado', 'hilo de volantin', 'volantin', 'volantines'],
    respuesta: 'Te protege del hilo curado de los volantines, que puede cortar el cuello. Va en el manubrio y ataja el hilo antes de que llegue a ti. En septiembre, sobre todo, es un gesto de cuidado enorme contigo y con los tuyos.',
  },
  {
    id: 'ropa', titulo: '¿Tienen ropa para motociclista?', derivar: true,
    palabras: ['ropa', 'chaqueta', 'chaquetas', 'casaca', 'casacas', 'traje de agua', 'ropa de agua', 'impermeable', 'pantalon', 'pantalones', 'botas', 'rodilleras', 'coderas', 'botas de moto'],
    respuesta: 'Ir bien equipado es quererse un poco. Lo que ves en Accesorios es lo que tenemos publicado; si no aparece lo que buscas, un vendedor te dice si hay en el local.',
    enlaces: [{ texto: 'Ver accesorios', ruta: '/accesorios' }],
  },
];

/* ---------- Motos 0 km ---------- */

const MOTOS: PreguntaInicial[] = [
  {
    id: 'financiamiento', titulo: '¿Financian motos?', derivar: true,
    palabras: ['financiamiento', 'financian', 'financiar', 'credito automotriz', 'credito para moto', 'pie', 'cuotas moto', 'moto en cuotas', 'moto a credito', 'estoy en dicom', 'dicom'],
    respuesta: 'Sabemos que una moto es un sueño y también un esfuerzo. Las opciones de financiamiento las ve un vendedor, que te cuenta las condiciones sin compromiso.',
    enlaces: VER_MOTOS, siguientes: ['papeles-moto'],
  },
  {
    id: 'papeles-moto', titulo: '¿La moto incluye los papeles?', derivar: true,
    palabras: ['papeles', 'inscripcion', 'inscrita', 'patente', 'permiso de circulacion', 'soap', 'seguro obligatorio', 'documentos de la moto', 'padron', 'precio incluye', 'sale lista para andar', 'soy extranjero', 'rut provisorio', 'me entregan la moto', 'entregan la moto con patente'],
    respuesta: 'Que los trámites no te quiten la emoción. Las motos 0 km se entregan en el local con su documentación al día. Un vendedor te detalla qué está incluido en el precio y qué se paga aparte: inscripción, patente, permiso de circulación y SOAP.',
    siguientes: ['financiamiento', 'licencia'],
  },
  {
    id: 'licencia', titulo: '¿Qué licencia necesito?',
    palabras: ['licencia', 'licencia de conducir', 'clase c', 'carnet de moto', 'carnet de conducir', 'sin licencia', 'que edad'],
    respuesta: 'Para manejar moto en Chile necesitas licencia clase C, que se saca en la dirección de tránsito de tu municipalidad. Si estás partiendo, un curso de manejo es el mejor regalo que te puedes hacer.',
    siguientes: ['primera-moto', 'papeles-moto'],
  },
  {
    id: 'primera-moto', titulo: '¿Cuál me conviene como primera moto?',
    palabras: ['primera moto', 'para principiante', 'para principiantes', 'soy principiante', 'para aprender', 'estoy aprendiendo', 'estoy empezando', 'nunca he manejado', 'moto recomiendan', 'moto me recomiendan', 'moto me conviene', 'para empezar', 'me conviene para empezar'],
    respuesta: '¡Qué emoción, la primera no se olvida nunca! Para empezar conviene algo liviano y fácil, como una 150, y apoyar bien los pies en el suelo. Guarda parte del presupuesto para casco y guantes. Ven a sentarte en ellas y siente cuál es la tuya.',
    enlaces: VER_MOTOS, siguientes: ['licencia', 'casco-tipo', 'visita-moto'],
  },
  {
    id: 'visita-moto', titulo: '¿Puedo ver o probar las motos?', derivar: true,
    palabras: ['probar la moto', 'probar una moto', 'probar las motos', 'test drive', 'test ride', 'prueba de manejo', 'dar una vuelta', 'ver la moto', 'ver las motos', 'ver una moto', 'moto en persona', 'motos en persona', 'agendar', 'reservar visita', 'sentarme en la moto'],
    respuesta: 'Las fotos no le hacen justicia. En la ficha de cada moto puedes reservar una visita al local, en {{direccion}}. Si quieres manejarla antes de decidir, un vendedor te dice si se puede.',
    enlaces: VER_MOTOS,
  },
  {
    id: 'parte-pago', titulo: '¿Reciben mi moto en parte de pago?', derivar: true,
    palabras: ['parte de pago', 'reciben mi moto', 'reciben motos', 'reciben moto', 'retoma', 'permuta', 'permutan', 'compran motos', 'vender mi moto', 'quiero vender mi moto'],
    respuesta: 'Despedirse de una compañera de ruta no es fácil. Cuéntale a un vendedor la marca, el modelo, el año y el kilometraje de tu moto, y te dice si la podemos recibir.',
  },
  {
    id: 'motos-usadas', titulo: '¿Venden motos usadas?', derivar: true,
    palabras: ['moto usada', 'motos usadas', 'moto de segunda', 'motos de segunda', 'segunda mano', 'seminueva', 'seminuevas', 'semi nueva'],
    respuesta: 'Lo que ves publicado son motos 0 km, listas para escribir su historia contigo. Si buscas una usada, un vendedor te dice si hay algo.',
    enlaces: VER_MOTOS,
  },
  {
    id: 'moto-trabajo', titulo: '¿Qué moto sirve para reparto?', derivar: true,
    palabras: ['para reparto', 'para repartir', 'para delivery', 'hacer delivery', 'para trabajar', 'moto de trabajo', 'uber eats', 'pedidos ya', 'rappi', 'para la pega', 'para mi pega', 'moto para reparto', 'delivery la'],
    respuesta: 'Mucho respeto para quienes se ganan la vida sobre dos ruedas. Para trabajar conviene algo económico, cómodo y con espacio para la carga; una 150 suele andar bien. Un vendedor te ayuda a comparar según cuántos kilómetros haces.',
    enlaces: VER_MOTOS, siguientes: ['consumo', 'financiamiento'],
  },
  {
    id: 'consumo', titulo: '¿Cuánto rinde la moto?', derivar: true,
    palabras: ['cuanto rinde', 'cuanto gasta', 'cuanto consume', 'consumo', 'rendimiento', 'kilometros por litro', 'km por litro', 'gasta mucha bencina', 'cuanto corre', 'velocidad maxima', 'por litro'],
    respuesta: 'Con el precio de la bencina, se entiende la duda. Depende del modelo, de tu peso y de cómo manejas. En la ficha están los datos técnicos, y un vendedor te da el rendimiento de la que te gusta.',
    enlaces: VER_MOTOS,
  },
  {
    id: 'altura-moto', titulo: 'Soy de baja estatura, ¿cuál me queda?', derivar: true,
    palabras: ['soy bajo', 'soy baja', 'soy bajito', 'soy bajita', 'baja estatura', 'mido', 'altura del asiento', 'soy alto', 'soy alta', 'llego al suelo', 'no alcanzo el piso', 'moto para mujer', 'soy mujer'],
    respuesta: 'Hay una moto para cada persona, no te desanimes. Lo que importa es la altura del asiento y el peso, y lo mejor es venir a sentarte en ellas. Un vendedor te dice cuáles son las más bajas y livianas.',
    enlaces: VER_MOTOS, siguientes: ['visita-moto'],
  },
  {
    id: 'garantia-moto', titulo: '¿Qué garantía tienen las motos?', derivar: true,
    palabras: ['garantia de la moto', 'garantia de las motos', 'garantia la moto', 'garantia las motos', 'garantia tienen las motos', 'garantia moto', 'garantia motos', 'servicio tecnico', 'mantencion de garantia', 'repuestos motorrad', 'repuestos para motorrad', 'garantia trae la moto', 'garantia moto nueva'],
    respuesta: 'Es una compra importante y mereces certezas. Las motos nuevas tienen la garantía legal de {{garantiaMeses}} meses. Las mantenciones, el servicio técnico y los repuestos del modelo te los detalla un vendedor antes de que decidas.',
    siguientes: ['papeles-moto'],
  },
];

/* ---------- Conversación y momentos personales ---------- */

const CONVERSACION: PreguntaInicial[] = [
  {
    id: 'como-estas', titulo: '¿Cómo estás?',
    palabras: ['como estas', 'como esta', 'como andas', 'como andamos', 'como va', 'que tal', 'todo bien', 'como te va', 'como amaneciste', 'como amanecieron', 'como estan'],
    respuesta: '¡Muy bien, gracias por preguntar! Espero que tú también, y que tu moto ande de lujo. Cuéntame, ¿en qué te doy una mano?',
    siguientes: ['que-haces', 'aceite-cual', 'talla-casco'],
  },
  {
    id: 'robot', titulo: '¿Eres una persona?',
    palabras: ['eres un robot', 'eres robot', 'eres un bot', 'eres bot', 'es un bot', 'es un robot', 'eres humano', 'eres persona', 'eres una persona', 'eres real', 'hablo con una persona', 'hablo con un robot', 'inteligencia artificial', 'eres una maquina', 'como te llamas', 'cual es tu nombre'],
    respuesta: 'Te digo la verdad: soy el asistente automático de {{nombre}}, no una persona. Pero me escribieron con cariño para ayudarte, y cuando algo se me escapa, te paso con alguien del equipo.',
    siguientes: ['que-haces'],
  },
  {
    id: 'que-haces', titulo: '¿En qué me puedes ayudar?',
    palabras: ['que haces', 'que puedes hacer', 'en que me ayudas', 'en que me puedes ayudar', 'como funciona esto', 'como funcionas', 'que sabes', 'que te puedo preguntar', 'ayudame', 'me ayudas', 'me puedes ayudar'],
    respuesta: 'Feliz de ayudarte. Puedo buscar repuestos, cascos y lubricantes con su precio, mostrarte las motos, contarte del despacho, los pagos y la garantía, y darte consejos para cuidar tu moto. Escríbeme como le escribirías a un amigo.',
    siguientes: ['aceite-cual', 'despacho-costo', 'talla-casco', 'primera-moto'],
  },
  {
    id: 'accidente', titulo: 'Tuve un accidente', prioridad: true,
    palabras: ['accidente', 'choque', 'choque la moto', 'me chocaron', 'me atropellaron', 'me cai', 'me cai en la moto', 'me saque la cresta', 'me saque la mugre', 'sufri una caida', 'tuve una caida'],
    respuesta: 'Lo siento mucho. Lo primero eres tú: si hay alguien herido, llama ahora al 131 (ambulancia) o al 133 (Carabineros). Aunque te sientas bien, hazte revisar. La moto se arregla después, y cuando estés listo te ayudo con calma a buscar lo que necesite.',
    siguientes: ['foto-pieza', 'casco-duracion'],
  },
  {
    id: 'robo', titulo: 'Me robaron la moto', prioridad: true,
    palabras: ['me robaron', 'robaron mi moto', 'me la robaron', 'robo de moto', 'me asaltaron', 'encargo por robo'],
    respuesta: 'Qué impotencia, de verdad lo lamento. Ojalá tú estés bien, que es lo más importante. Haz la denuncia cuanto antes llamando al 133 o en Carabineros o la PDI, con la patente y los números de motor y chasis, y avisa a tu seguro si tienes. Ojalá aparezca pronto.',
  },
  {
    id: 'en-panne', titulo: 'Quedé en panne',
    palabras: ['quede botado', 'quede botada', 'quede tirado', 'quede tirada', 'quede en pana', 'quede en panne', 'en panne', 'estoy botado', 'estoy en pana', 'pinche', 'pinchazo', 'se me pincho', 'grua'],
    respuesta: 'Uf, qué mal momento. Primero ponte a salvo: saca la moto de la calzada y hazte ver. En una autopista concesionada, llama al número de asistencia de la ruta. Cuando sepas qué pieza falló, escríbemela y la busco altiro.',
    siguientes: ['foto-pieza', 'ubicacion'],
  },
  {
    id: 'duelo', titulo: 'Heredé la moto de un ser querido', prioridad: true,
    palabras: ['fallecio', 'fallecido', 'se murio mi', 'murio mi papa', 'murio mi abuelo', 'murio mi hermano', 'me dejo su moto', 'herede', 'herencia', 'moto heredada'],
    respuesta: 'Lamento mucho tu pérdida. Una moto así guarda recuerdos, y cuidarla es una linda forma de tener cerca a esa persona. Cuando quieras, vamos de a poco: dime la marca, el modelo y el año, y qué le falta, y buscamos los repuestos.',
    siguientes: ['foto-pieza', 'mantencion'],
  },
  {
    id: 'regalo', titulo: 'Busco un regalo',
    palabras: ['regalo', 'regalar', 'regalarle', 'cumpleanos', 'navidad', 'dia del padre', 'aniversario', 'amigo secreto', 'gift card', 'giftcard'],
    respuesta: '¡Qué lindo gesto! Quien ama las motos agradece todo lo que lo cuide. Si no sabes la talla ni el modelo, un kit para la cadena o unos guantes son buena idea; un casco es un regalazo, pero averigua su talla antes. Cuéntame qué presupuesto o producto tienes en mente.',
    enlaces: [{ texto: 'Ver accesorios', ruta: '/accesorios' }], siguientes: ['talla-casco', 'cambio-talla'],
  },
  {
    id: 'animo', titulo: 'No estoy en mi mejor día',
    palabras: ['estoy triste', 'mal dia', 'estoy mal', 'me siento mal', 'ando mal', 'ando bajoneado', 'ando bajoneada', 'estoy bajoneado', 'estoy cansado', 'estoy cansada', 'dia pesimo', 'estoy estresado', 'estoy estresada', 'estoy aburrido', 'no estoy en mi mejor dia', 'me echaron de la pega', 'termine con mi'],
    respuesta: 'Lamento que estés pasando por eso, gracias por contármelo. Soy un asistente automático y no reemplazo un abrazo, así que ojalá puedas hablar con alguien que te quiera. Si necesitas apoyo, Salud Responde atiende en el 600 360 7777. Y si te puedo aliviar en algo de tu moto, aquí estoy.',
  },
  {
    id: 'crisis', titulo: 'Estoy pasando un momento muy difícil', prioridad: true,
    palabras: ['me quiero morir', 'quiero morirme', 'no quiero vivir', 'no quiero seguir viviendo', 'quitarme la vida', 'matarme', 'suicidarme', 'suicidio', 'hacerme dano', 'momento muy dificil'],
    respuesta: 'Siento mucho que estés pasando por esto, y me alegra que lo digas. No tienes que cargarlo a solas. Llama ahora al *4141, es gratis y atiende a toda hora, y si estás en peligro llama al 131. Si puedes, quédate cerca de alguien de confianza. Soy un asistente automático, pero al otro lado de esa línea hay personas preparadas para escucharte.',
  },
  {
    id: 'felicitacion', titulo: 'Gracias por la atención',
    palabras: ['excelente atencion', 'buena atencion', 'muy amable', 'muy amables', 'son los mejores', 'los felicito', 'felicitaciones', 'te pasaste', 'se pasaron', 'eres un amor', 'buena onda', 'me encanto', 'dejar un comentario', 'dejar una resena', 'buen servicio', 'gracias por la atencion', 'me ayudaste', 'me ayudaste mucho', 'me sirvio mucho'],
    respuesta: '¡Me alegraste el día! Gracias por darte el tiempo de decirlo, al equipo le hace muy bien. Que tengas una linda ruta y vuelve cuando quieras.',
  },
];

const TODAS = [...TIENDA, ...COMPRA, ...DESPACHO, ...POSVENTA, ...REPUESTOS, ...LUBRICANTES, ...ACCESORIOS, ...MOTOS, ...CONVERSACION];
/** Las que responden por el tema completo: van al final para que gane antes una más específica. */
const GENERALES = ['garantia', 'cambios', 'compatibilidad', 'horario', 'ubicacion', 'contacto', 'pagos', 'despacho-regiones', 'despacho-plazo', 'despacho-costo'];

/** Preguntas frecuentes iniciales. A igualdad de palabras gana la primera de la lista. */
export const PREGUNTAS_INICIALES: PreguntaInicial[] = [
  ...TODAS.filter((q) => !GENERALES.includes(q.id)),
  ...TODAS.filter((q) => GENERALES.includes(q.id)),
];

/** Lo que el asistente no resuelve: responde con empatía y pasa al vendedor. */
export const FUERA_INICIALES: { id: string; palabras: string[]; respuesta: string }[] = [
  {
    id: 'diagnostico',
    palabras: ['ruido', 'no parte', 'no enciende', 'no arranca', 'se apaga', 'falla', 'tiembla', 'humo', 'pierde aceite', 'que tiene', 'bota aceite', 'gotea', 'se ahoga', 'tironea', 'no tiene fuerza', 'suena raro'],
    respuesta: 'Qué lata cuando la moto falla, te entiendo. No puedo diagnosticarla por aquí y prefiero no hacerte gastar de más. Si ya sabes qué pieza necesitas, te ayudo a buscarla; si no, cuéntale a un vendedor qué le pasa y te orienta.',
  },
  {
    id: 'pedido',
    palabras: ['mi pedido', 'mi compra', 'numero de pedido', 'seguimiento', 'no me ha llegado', 'no llega mi', 'estado del pedido', 'mi paquete', 'todavia no llega', 'no me llega', 'no llega', 'donde va', 'no ha llegado'],
    respuesta: 'Entiendo las ganas de tenerlo ya. En el correo de tu compra viene un enlace privado para ver cómo va tu pedido; revisa también la carpeta de spam. Si no lo encuentras, un vendedor te ayuda.',
  },
  { id: 'reclamo', palabras: ['reclamo', 'queja', 'mala atencion', 'sernac', 'nadie contesta', 'no contestan', 'nadie responde', 'no responden', 'pesimo servicio', 'pesima atencion', 'estoy enojado', 'estoy molesto', 'me tienen aburrido'], respuesta: 'Lamento mucho que hayas pasado un mal rato, y gracias por decirlo. Cuéntale a un vendedor por WhatsApp qué pasó, con tu número de pedido si lo tienes, para que lo revise contigo.' },
];

/** Grupos "término del catálogo ← cómo lo escriben los clientes" (a confirmar con el vendedor). */
export const SINONIMOS_INICIALES: { termino: string; variantes: string[] }[] = [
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
  { termino: 'kit transmision', variantes: ['kit de arrastre', 'kit arrastre', 'kit de transmision', 'cadena pinon corona', 'kit de cadena'] },
  { termino: '2t', variantes: ['2 tiempos', 'dos tiempos'] },
  { termino: '4t', variantes: ['4 tiempos', 'cuatro tiempos'] },
  { termino: 'espejo', variantes: ['retrovisor', 'retrovisores'] },
  { termino: 'manilla', variantes: ['maneta', 'palanca de freno', 'palanca de embrague'] },
  { termino: 'chaqueta', variantes: ['casaca', 'parka', 'campera'] },
  { termino: 'filtro de aire', variantes: ['filtro aire'] },
];
