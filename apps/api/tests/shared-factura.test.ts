/**
 * Tarea 3.7: modelos compartidos de factura, documento tributario y mayorista (packages/shared).
 * - RUT chileno: dígito verificador (módulo 11), K mayúscula o minúscula, con o sin puntos y guion.
 * - Normalización a un formato único ("12345678-5").
 * - Esquemas de datos de factura, documento tributario y cliente mayorista, válidos e inválidos.
 * Solo valida esquemas: no usa la base de datos ni la API.
 */
import { describe, expect, it } from 'vitest';
import {
  clienteMayoristaSchema,
  condicionesMayoristaSchema,
  datosFacturaDeMayorista,
  datosFacturaSchema,
  digitoVerificadorRut,
  documentoEsperado,
  formatearRut,
  mayoristaPuedeComprar,
  normalizarRut,
  nuevoPedidoSchema,
  problemaRut,
  registroDocumentoSchema,
  reglaPrecioMayoristaSchema,
  rutSchema,
  rutValido,
  type ClienteMayoristaEntrada,
  type DatosFacturaEntrada,
} from '@motos360/shared';

/** Mensajes de error por campo ("a.b" → mensaje), como los arma la API. */
function errores(r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  expect(r.success).toBe(false);
  return Object.fromEntries((r.error?.issues ?? []).map((i) => [i.path.join('.'), i.message]));
}

describe('RUT', () => {
  it('acepta RUT válidos con o sin puntos y guion, y K mayúscula o minúscula', () => {
    for (const rut of ['12.345.678-5', '12345678-5', '123456785', '12.345.6785', '1.234.567-4', '1234567-4', '10.000.013-K', '10.000.013-k', '10000013k', '76.354.771-K', ' 76123456-0 ', '20.000.000-5']) {
      expect(rutValido(rut), rut).toBe(true);
    }
  });

  it('rechaza dígito equivocado, vacío, demasiado corto, largo o con letras', () => {
    for (const rut of ['12.345.678-9', '12345678-K', '10.000.013-1', '', '   ', '123-4', '123456-0', '1.234-5', '123456789-0', '12.34.5678-5', '12,345,678-5', 'abc', '12345678-', '12345678-55', '76.123.456-7']) {
      expect(rutValido(rut), rut).toBe(false);
    }
  });

  it('explica qué está mal en español', () => {
    expect(problemaRut('')).toBe('Escribe el RUT');
    expect(problemaRut('123')).toMatch(/dígito verificador, por ejemplo 12\.345\.678-5/);
    expect(problemaRut('12.345.678-9')).toMatch(/revisa el dígito verificador/);
    expect(problemaRut('12.345.678-5')).toBeNull();
  });

  it('calcula el dígito verificador con módulo 11 (0 y K incluidos)', () => {
    expect(digitoVerificadorRut('12345678')).toBe('5');
    expect(digitoVerificadorRut('76123456')).toBe('0');
    expect(digitoVerificadorRut('10000013')).toBe('K');
  });

  it('normaliza a un formato único y formatea para mostrar', () => {
    for (const rut of ['12.345.678-5', '12345678-5', '123456785', ' 12.345.678-5 ']) expect(normalizarRut(rut)).toBe('12345678-5');
    expect(normalizarRut('10.000.013-k')).toBe('10000013-K');
    expect(normalizarRut('10000013K')).toBe('10000013-K');
    expect(normalizarRut('01.234.567-4')).toBe('1234567-4');
    expect(normalizarRut('12.345.678-9')).toBeNull();
    expect(normalizarRut('')).toBeNull();
    expect(formatearRut('123456785')).toBe('12.345.678-5');
    expect(formatearRut('1234567-4')).toBe('1.234.567-4');
    expect(formatearRut('10000013k')).toBe('10.000.013-K');
    expect(formatearRut('1')).toBeNull();
  });

  it('rutSchema valida y entrega el RUT normalizado', () => {
    expect(rutSchema.parse('76.354.771-k')).toBe('76354771-K');
    expect(errores(rutSchema.safeParse(''))['']).toBe('Escribe el RUT');
    expect(errores(rutSchema.safeParse('12.345.678-9'))['']).toMatch(/dígito verificador/);
    expect(errores(rutSchema.safeParse(12345678))['']).toBe('Escribe el RUT');
  });

  it('el RUT opcional del pedido sigue funcionando igual', () => {
    const pedido = {
      items: [{ productoId: 'p1', cantidad: 1 }],
      cliente: { nombre: 'María González', email: 'maria@correo.cl', telefono: '+56 9 1234 5678', rut: '12.345.678-5' },
      despacho: { tipo: 'retiro' },
      aceptaTerminos: true,
    };
    expect(nuevoPedidoSchema.safeParse(pedido).success).toBe(true);
    expect(nuevoPedidoSchema.safeParse({ ...pedido, cliente: { ...pedido.cliente, rut: undefined } }).success).toBe(true);
    expect(errores(nuevoPedidoSchema.safeParse({ ...pedido, cliente: { ...pedido.cliente, rut: '12.345.678-9' } }))['cliente.rut']).toBe('El RUT no es válido');
  });
});

const factura: DatosFacturaEntrada = {
  rut: '76.354.771-k',
  razonSocial: '  Repuestos   del Sur <b>SpA</b> ',
  giro: 'Venta de repuestos de motos',
  direccion: 'Av. Matta 1234, of. 5',
  comuna: 'Santiago',
  region: 'Metropolitana de Santiago',
};

describe('datos de factura', () => {
  it('acepta datos completos, normaliza el RUT y limpia los textos', () => {
    const d = datosFacturaSchema.parse(factura);
    expect(d).toEqual({ ...factura, rut: '76354771-K', razonSocial: 'Repuestos del Sur SpA' });
  });

  it('rechaza cada campo faltante o inválido con su mensaje', () => {
    const e = errores(datosFacturaSchema.safeParse({ rut: '76.354.771-1', razonSocial: 'ab', giro: '', direccion: 'x', comuna: '', region: 'Mendoza' }));
    expect(e).toMatchObject({
      rut: expect.stringMatching(/dígito verificador/),
      razonSocial: 'Escribe la razón social',
      giro: 'Escribe el giro de la empresa',
      direccion: 'Escribe la dirección de la empresa',
      comuna: 'Escribe la comuna',
      region: 'Elige la región',
    });
    expect(Object.keys(errores(datosFacturaSchema.safeParse({})))).toEqual(expect.arrayContaining(['rut', 'razonSocial', 'giro', 'direccion', 'comuna', 'region']));
  });

  it('rechaza textos demasiado largos y campos de más', () => {
    expect(errores(datosFacturaSchema.safeParse({ ...factura, giro: 'g'.repeat(81) })).giro).toMatch(/máximo 80/);
    expect(datosFacturaSchema.safeParse({ ...factura, email: 'a@b.cl' }).success).toBe(false);
  });
});

describe('documento tributario', () => {
  const boleta = { tipo: 'boleta', folio: 1234, fecha: '2026-12-20' } as const;

  it('acepta boleta y factura, con o sin PDF', () => {
    expect(registroDocumentoSchema.parse(boleta)).toEqual(boleta);
    expect(registroDocumentoSchema.safeParse({ ...boleta, tipo: 'factura', pdf: '/v1/documentos/0123456789abcdef01234567.pdf' }).success).toBe(true);
  });

  it('la nota de crédito exige el documento que anula, y solo ella lo lleva', () => {
    expect(registroDocumentoSchema.safeParse({ tipo: 'nota-credito', folio: 88, fecha: '2026-12-21', referencia: { tipo: 'factura', folio: 1234 } }).success).toBe(true);
    expect(errores(registroDocumentoSchema.safeParse({ tipo: 'nota-credito', folio: 88, fecha: '2026-12-21' })).referencia).toMatch(/qué boleta o factura anula/);
    expect(errores(registroDocumentoSchema.safeParse({ ...boleta, referencia: { tipo: 'boleta', folio: 1 } })).referencia).toMatch(/Solo la nota de crédito/);
    expect(registroDocumentoSchema.safeParse({ tipo: 'nota-credito', folio: 88, fecha: '2026-12-21', referencia: { tipo: 'nota-credito', folio: 1 } }).success).toBe(false);
  });

  it('rechaza tipo, folio, fecha y PDF inválidos', () => {
    const e = errores(registroDocumentoSchema.safeParse({ tipo: 'guia', folio: 0, fecha: '2026-02-30', pdf: 'https://otro.cl/x.pdf' }));
    expect(e).toMatchObject({ tipo: 'Elige el tipo de documento', folio: 'El folio debe ser mayor que 0', fecha: 'La fecha de emisión no es válida', pdf: 'PDF no válido' });
    expect(errores(registroDocumentoSchema.safeParse({ ...boleta, folio: 12.5 })).folio).toMatch(/entero/);
    expect(errores(registroDocumentoSchema.safeParse({ ...boleta, folio: '1234' })).folio).toMatch(/número/);
    expect(errores(registroDocumentoSchema.safeParse({ ...boleta, fecha: '20-12-2026' })).fecha).toMatch(/AAAA-MM-DD/);
  });

  it('quién lo registró no viene del navegador', () => {
    expect(registroDocumentoSchema.safeParse({ ...boleta, registradoPor: 'otro@motos360.cl' }).success).toBe(false);
  });

  it('boleta por defecto, factura si el cliente la pidió', () => {
    expect(documentoEsperado(false)).toBe('boleta');
    expect(documentoEsperado(true)).toBe('factura');
  });
});

const mayorista: ClienteMayoristaEntrada = {
  ...factura,
  contacto: 'Pedro Soto',
  email: ' Compras@RepuestosDelSur.cl ',
  telefono: '+56 2 2345 6789',
  estado: 'aprobado',
  condiciones: { reglaPrecio: { tipo: 'porcentaje', descuento: 12.5 }, compraMinima: 150_000, formasPago: ['transferencia', 'credito'], diasCredito: 30 },
};

describe('cliente mayorista', () => {
  it('acepta un mayorista completo y normaliza RUT y correo', () => {
    const m = clienteMayoristaSchema.parse(mayorista);
    expect(m.rut).toBe('76354771-K');
    expect(m.email).toBe('compras@repuestosdelsur.cl');
    expect(datosFacturaDeMayorista(m)).toEqual(datosFacturaSchema.parse(factura));
  });

  it('acepta lista propia y compra mínima 0 (sin mínimo)', () => {
    const c = { reglaPrecio: { tipo: 'lista', listaId: 'mayorista-a' }, compraMinima: 0, formasPago: ['mercadopago'] };
    expect(condicionesMayoristaSchema.safeParse(c).success).toBe(true);
    expect(clienteMayoristaSchema.safeParse({ ...mayorista, estado: 'pendiente', condiciones: c }).success).toBe(true);
  });

  it('solo el aprobado puede comprar', () => {
    expect(mayoristaPuedeComprar('aprobado')).toBe(true);
    expect(mayoristaPuedeComprar('pendiente')).toBe(false);
    expect(mayoristaPuedeComprar('suspendido')).toBe(false);
  });

  it('rechaza datos de contacto, estado y RUT inválidos', () => {
    const e = errores(clienteMayoristaSchema.safeParse({ ...mayorista, rut: '76.123.456-7', email: 'no', telefono: '12', estado: 'activo', contacto: '' }));
    expect(e).toMatchObject({
      rut: expect.stringMatching(/dígito verificador/),
      email: 'Escribe un correo válido',
      telefono: expect.stringMatching(/teléfono válido/),
      estado: 'Estado no válido',
      contacto: 'Escribe el nombre del contacto',
    });
  });

  it('rechaza reglas de precio inválidas', () => {
    expect(reglaPrecioMayoristaSchema.safeParse({ tipo: 'porcentaje', descuento: 0 }).success).toBe(false);
    expect(errores(reglaPrecioMayoristaSchema.safeParse({ tipo: 'porcentaje', descuento: 95 })).descuento).toMatch(/90 %/);
    expect(errores(reglaPrecioMayoristaSchema.safeParse({ tipo: 'porcentaje', descuento: 10.25 })).descuento).toMatch(/un decimal/);
    expect(errores(reglaPrecioMayoristaSchema.safeParse({ tipo: 'lista', listaId: 'Lista A' })).listaId).toBe('Lista de precios no válida');
    expect(reglaPrecioMayoristaSchema.safeParse({ tipo: 'lista', listaId: 'a', descuento: 5 }).success).toBe(false);
    expect(reglaPrecioMayoristaSchema.safeParse({ tipo: 'fijo', monto: 1000 }).success).toBe(false);
  });

  it('rechaza condiciones inválidas: compra mínima, formas de pago y días de crédito', () => {
    const base = mayorista.condiciones;
    expect(errores(condicionesMayoristaSchema.safeParse({ ...base, compraMinima: -1 })).compraMinima).toMatch(/negativa/);
    expect(errores(condicionesMayoristaSchema.safeParse({ ...base, compraMinima: 1000.5 })).compraMinima).toMatch(/entero/);
    expect(errores(condicionesMayoristaSchema.safeParse({ ...base, formasPago: [] })).formasPago).toBe('Elige al menos una forma de pago');
    expect(errores(condicionesMayoristaSchema.safeParse({ ...base, formasPago: ['transferencia', 'transferencia'], diasCredito: undefined })).formasPago).toBe('Hay formas de pago repetidas');
    expect(condicionesMayoristaSchema.safeParse({ ...base, formasPago: ['efectivo'] }).success).toBe(false);
    expect(errores(condicionesMayoristaSchema.safeParse({ ...base, diasCredito: undefined })).diasCredito).toBe('Indica los días de crédito');
    expect(errores(condicionesMayoristaSchema.safeParse({ ...base, formasPago: ['transferencia'] })).diasCredito).toMatch(/solo van con el pago a crédito/);
    expect(errores(condicionesMayoristaSchema.safeParse({ ...base, diasCredito: 365 })).diasCredito).toMatch(/120/);
  });
});
