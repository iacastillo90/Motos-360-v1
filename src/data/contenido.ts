/**
 * TEXTOS Y CIFRAS COMERCIALES DEL SITIO
 * ------------------------------------------------------------------
 * Todo número que se muestra como promesa comercial (stock, despacho,
 * garantía, años en el rubro, cuotas...) vive aquí, para que el dueño lo
 * confirme o corrija en un solo lugar. Ningún componente escribe estas
 * cifras a mano.
 *
 * Los contadores que salen de los datos (cantidad de motos o de productos)
 * NO van aquí: se calculan solos desde motos-data.ts y catalogo.json.
 */

export const CIFRAS = {
  repuestosEnStock: '+5.000', // CONFIRMAR con el dueño
  despacho: '24-48 h', // CONFIRMAR plazo real de despacho
  garantiaMeses: 6, // CONFIRMAR meses de garantía
  aniosEnRubro: '20+', // CONFIRMAR
  regionesDespacho: 16, // CONFIRMAR
  cuotasSinInteres: 3, // CONFIRMAR con el medio de pago
  respuestaMayorista: '24 h', // CONFIRMAR
};

/** Testimonios de DEMOSTRACIÓN. CONFIRMAR: reemplazar por reseñas reales de clientes (con su permiso). */
export const TESTIMONIOS = [
  {
    nombre: 'Rodrigo M.',
    detalle: 'Taller mecánico · Maipú',
    texto:
      'Compro baterías y bujías por caja para el taller. Siempre hay stock en Lira y, cuando tengo dudas de compatibilidad, me lo confirman por WhatsApp antes de pagar.',
    producto: 'Baterías y bujías',
  },
  {
    nombre: 'Camila F.',
    detalle: 'Uso diario · Ñuñoa',
    texto:
      'Saqué mi primera moto 0 km con ellos. Me explicaron todo el papeleo, la retiré con la documentación lista y salí con casco y top case el mismo día.',
    producto: 'Moto 0 km + accesorios',
  },
  {
    nombre: 'Javier P.',
    detalle: 'Reparto · Puente Alto',
    texto:
      'Trabajo con la moto todos los días, así que no puedo esperar repuestos. Pedí pastillas y aceite en la tarde y al día siguiente ya estaban en la casa.',
    producto: 'Frenos y lubricantes',
  },
];
