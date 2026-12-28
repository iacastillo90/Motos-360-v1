/**
 * Pedidos: entrada única del módulo para las rutas, los correos, el resumen y las pruebas. Cada parte vive en
 * su archivo; entre ellas se importan directo, no por aquí (evita ciclos).
 */
export { siguienteNumeroPedido, crearPedido } from './crear-pedido';
export type { Contexto } from './cobro-pedido';
export { cotizarPedido } from './cotizar-pedido';
export { aAdmin, aPublico as publico, urlPedido } from './presentar-pedido';
export { obtenerAdmin, obtenerConToken } from './leer-pedido';
export { aplicarPago, type ResultadoPago } from './aplicar-pago';
export { avisarAlVencer, camposVencimiento, liberarVencidos, venceEnPara } from './vencer-pedidos';
export { FILTRO_DEVOLUCION_PENDIENTE, FILTRO_DOCUMENTO_PENDIENTE, listarAdmin } from './listar-pedidos';
export { cambiarPedido } from './cambiar-pedido';
export { documentosPendientes, registrarDocumento, type DocumentoPendiente } from './documentos-pedido';
export { registrarDevolucion } from './devolucion-pedido';
