/**
 * Cliente de la API para el panel /admin (rutas /v1/auth y /v1/admin).
 * La sesión va en una cookie HttpOnly que maneja la API; aquí no se guarda ninguna clave.
 */
import type { EstadoInventarioExterno, MovimientoInventario, MovimientoManual, PaginaMovimientos, PaginaSincronizaciones, ProductoStockBajo, RegistroSincronizacion, SinPareja } from '@motos360/shared';
import type { CambioPedido, CambioRegistrado, Cotizacion, RegistroDevolucion, RegistroDocumento, CambioUsuario, EntidadAuditoria, EstadoPedido, NuevoUsuario, PedidoAdmin, Permiso, Rol, UsuarioPanel } from '@motos360/shared';
import type { DatosFamilia, EdicionFichaMoto, EdicionFichaProducto, Familia, NuevaMoto, NuevoProducto, Sitio, EdicionItem, EstadoSolicitud, FotoSubida, ItemAdmin, Solicitud, TipoItem, TipoSolicitud } from '@motos360/shared';
import type { ConversionSinRespuesta, EdicionPanelAsistente, EstadoSinRespuesta, EtiquetaChat, PanelAsistente, PreguntaSinRespuesta, ConfigIa, PanelIa, ProveedorIaId, PruebaConexionIa, PruebaAsistente } from '@motos360/shared';
import type { CampoPlanilla, DatosPersona, OrigenCliente, ResultadoBorradoDatos, SeleccionDatosPersona, PaginaClientes, ResultadoPlanilla, RevisionPlanilla } from '@motos360/shared';
import type { CompatibilidadGrupo, ResultadoCompatibilidad, SugerenciaMoto } from '@motos360/shared';
import type { EstadoTestimonio, TestimonioPanel } from '@motos360/shared';
import type { Agrupacion, SeccionEstadisticas } from '@motos360/shared';
import type { FotosSinUso, ResultadoLimpiezaFotos } from '@motos360/shared';
import { cargarCatalogo } from '@/data/catalogo';
import { fijarSitio } from '@/data/sitio';
import { API_URL, ErrorApi, pedir } from '@/lib/api';

export { ErrorApi };
export type { TipoItem };

export interface UsuarioSesion {
  email: string;
  nombre: string;
  rol: Rol;
  permisos: Permiso[];
}

export interface EstadoSesion {
  autenticado: boolean;
  configurado: boolean;
  usuario?: UsuarioSesion;
}

export const estadoSesion = () => pedir<EstadoSesion>('/v1/auth/sesion');
export const entrar = (email: string, clave: string) => pedir<EstadoSesion>('/v1/auth/login', { method: 'POST', json: { email, clave } });
export const salir = () => pedir<EstadoSesion>('/v1/auth/logout', { method: 'POST', json: {} });

/* ---------- Clave propia y recuperación ---------- */

export const cambiarClave = (actual: string, nueva: string) => pedir<{ ok: true }>('/v1/auth/clave', { method: 'POST', json: { actual, nueva } });
export const pedirRecuperacion = (email: string) => pedir<{ ok: true; mensaje: string }>('/v1/auth/recuperar', { method: 'POST', json: { email } });
export const restablecerClave = (token: string, clave: string) => pedir<{ ok: true }>('/v1/auth/restablecer', { method: 'POST', json: { token, clave } });

export const listarItems = () => pedir<ItemAdmin[]>('/v1/admin/items');

/** Después de guardar, esta pestaña vuelve a bajar el catálogo para que la vista previa y "Ver en el sitio" muestren lo nuevo. */
const refrescarTienda = <T,>(r: T) => {
  cargarCatalogo().catch(() => {});
  return r;
};

export const guardarItem = (tipo: TipoItem, id: string, edicion: EdicionItem) =>
  pedir<ItemAdmin>(`/v1/admin/items/${tipo}/${id}`, { method: 'PUT', json: edicion }).then(refrescarTienda);

export const restaurarItem = (tipo: TipoItem, id: string) =>
  pedir<ItemAdmin>(`/v1/admin/items/${tipo}/${id}/restaurar`, { method: 'POST', json: {} }).then(refrescarTienda);

export const MAX_FOTO_MB = 5;

export function subirFoto(archivo: File) {
  const fd = new FormData();
  fd.append('foto', archivo);
  return pedir<FotoSubida>('/v1/admin/fotos', { method: 'POST', body: fd, timeoutMs: 60000 });
}

/* ---------- Fotos sin uso (4.7) ---------- */

export const listarFotosSinUso = () => pedir<FotosSinUso>('/v1/admin/fotos/sin-uso', { timeoutMs: 60000 });
export const borrarFotosSinUso = (ids: string[]) =>
  pedir<ResultadoLimpiezaFotos>('/v1/admin/fotos/sin-uso/borrar', { method: 'POST', json: { ids }, timeoutMs: 120000 });

export interface PaginaSolicitudes {
  total: number;
  pagina: number;
  porPagina: number;
  nuevas: number;
  solicitudes: Solicitud[];
}

export function listarSolicitudes(f: { tipo?: TipoSolicitud; estado?: EstadoSolicitud; etiqueta?: EtiquetaChat; archivadas?: boolean; pagina?: number } = {}) {
  const q = new URLSearchParams();
  if (f.tipo) q.set('tipo', f.tipo);
  if (f.estado) q.set('estado', f.estado);
  if (f.etiqueta) q.set('etiqueta', f.etiqueta);
  if (f.archivadas) q.set('archivadas', '1');
  if (f.pagina) q.set('pagina', String(f.pagina));
  return pedir<PaginaSolicitudes>(`/v1/admin/solicitudes${q.size ? `?${q}` : ''}`);
}

export const cambiarEstadoSolicitud = (id: string, estado: EstadoSolicitud, nota?: string) =>
  pedir<Solicitud>(`/v1/admin/solicitudes/${id}`, { method: 'PATCH', json: { estado, ...(nota !== undefined ? { nota } : {}) } });

export const archivarSolicitud = (id: string, archivada: boolean) =>
  pedir<Solicitud>(`/v1/admin/solicitudes/${id}/archivo`, { method: 'PUT', json: { archivada } });

/** Borra de verdad una solicitud de los formularios (los chats van con borrarConversacion). */
export const borrarSolicitud = (id: string) => pedir<{ ok: true }>(`/v1/admin/solicitudes/${id}`, { method: 'DELETE' });

/* ---------- Testimonios de clientes (4.10) ---------- */

export interface ListaTestimonios {
  testimonios: TestimonioPanel[];
  porEstado: Record<EstadoTestimonio, number>;
}

export const listarTestimonios = (estado?: EstadoTestimonio) => pedir<ListaTestimonios>(`/v1/admin/testimonios${estado ? `?estado=${estado}` : ''}`);

/** Aprueba, rechaza o devuelve a revisión. Para aprobar uno con alertas del filtro hay que pasar confirmar. */
export const cambiarEstadoTestimonio = (id: string, estado: EstadoTestimonio, confirmar = false) =>
  pedir<TestimonioPanel>(`/v1/admin/testimonios/${id}`, { method: 'PATCH', json: { estado, ...(confirmar ? { confirmar } : {}) } });

export const borrarTestimonio = (id: string) => pedir<{ ok: true }>(`/v1/admin/testimonios/${id}`, { method: 'DELETE' });

/* ---------- Catálogo completo ---------- */

export const crearProducto = (p: Partial<NuevoProducto>) =>
  pedir<ItemAdmin>('/v1/admin/productos', { method: 'POST', json: p }).then(refrescarTienda);

export const crearMoto = (m: Partial<NuevaMoto>) => pedir<ItemAdmin>('/v1/admin/motos', { method: 'POST', json: m }).then(refrescarTienda);

export const guardarFicha = (tipo: TipoItem, id: string, ficha: EdicionFichaProducto | EdicionFichaMoto) =>
  pedir<ItemAdmin>(`/v1/admin/items/${tipo}/${id}/ficha`, { method: 'PATCH', json: ficha }).then(refrescarTienda);

export const eliminarItem = (tipo: TipoItem, id: string) =>
  pedir<{ ok: true }>(`/v1/admin/items/${tipo}/${id}`, { method: 'DELETE' }).then(refrescarTienda);

export interface FamiliaAdmin extends Familia {
  conteo: Record<string, number>;
  /** Familia de origen: la tienda enlaza a ella, no se borra. */
  base: boolean;
}

export const listarFamilias = () => pedir<FamiliaAdmin[]>('/v1/admin/familias');

export const guardarFamilia = (id: string, datos: DatosFamilia) =>
  pedir<FamiliaAdmin>(`/v1/admin/familias/${id}`, { method: 'PUT', json: datos }).then(refrescarTienda);

export const crearFamilia = (datos: DatosFamilia) => pedir<FamiliaAdmin>('/v1/admin/familias', { method: 'POST', json: datos }).then(refrescarTienda);

export const borrarFamilia = (id: string) => pedir<{ ok: true }>(`/v1/admin/familias/${id}`, { method: 'DELETE' }).then(refrescarTienda);

/* ---------- Contenido del sitio ---------- */

export const leerSitio = () => pedir<{ contenido: Sitio; actualizado: string | null }>('/v1/admin/sitio');

export const guardarSitio = (s: Sitio) =>
  pedir<{ contenido: Sitio; actualizado: string | null }>('/v1/admin/sitio', { method: 'PUT', json: s }).then((r) => {
    // Esta pestaña ve el cambio al tiro (menú, pie, vista previa)
    fijarSitio(r.contenido);
    return r;
  });

/* ---------- Pedidos ---------- */

export interface PaginaPedidos {
  pedidos: PedidoAdmin[];
  total: number;
  pagina: number;
  paginas: number;
  porEstado: Partial<Record<EstadoPedido, number>>;
  /** Pagados y anulados sin la devolución registrada. */
  devolucionesPendientes?: number;
  /** Pagados sin boleta ni factura (3.5A). */
  documentosPendientes?: number;
}

/** Filtros especiales de la lista (enlaces del resumen): reemplazan el filtro por estado. */
export type FiltroPendiente = 'devolucion' | 'documento';

export function listarPedidos(f: { estado?: EstadoPedido; pendiente?: FiltroPendiente; q?: string; pagina?: number } = {}) {
  const q = new URLSearchParams();
  if (f.pendiente) q.set(f.pendiente, 'pendiente');
  else if (f.estado) q.set('estado', f.estado);
  if (f.q) q.set('q', f.q);
  if (f.pagina) q.set('pagina', String(f.pagina));
  return pedir<PaginaPedidos>(`/v1/admin/pedidos${q.size ? `?${q}` : ''}`);
}

export const obtenerPedido = (numero: string) => pedir<PedidoAdmin>(`/v1/admin/pedidos/${encodeURIComponent(numero)}`);

export const cambiarPedido = (numero: string, c: CambioPedido) =>
  pedir<PedidoAdmin>(`/v1/admin/pedidos/${encodeURIComponent(numero)}`, { method: 'PATCH', json: c });

/** Cotiza el despacho (3.4): el pedido pasa a esperar el pago y el cliente recibe el total por correo. */
export const cotizarPedido = (numero: string, c: Cotizacion) =>
  pedir<PedidoAdmin>(`/v1/admin/pedidos/${encodeURIComponent(numero)}/cotizacion`, { method: 'POST', json: c });

/** Enlace privado del pedido y texto del correo vigente, para copiarlos y mandarlos por WhatsApp. */
export interface MensajePedido {
  enlace: string;
  correo?: string;
  asunto?: string;
  texto?: string;
}
/** Registra la boleta, la factura o una nota de crédito emitida en el sistema del local (3.5A). */
export const registrarDocumento = (numero: string, r: RegistroDocumento) =>
  pedir<PedidoAdmin>(`/v1/admin/pedidos/${encodeURIComponent(numero)}/documentos`, { method: 'POST', json: r });

export const MAX_PDF_MB = 5;

/** Sube el PDF del documento; devuelve su ruta para registrarlo. */
export function subirPdfDocumento(numero: string, archivo: File) {
  const fd = new FormData();
  fd.append('pdf', archivo);
  return pedir<{ pdf: string }>(`/v1/admin/pedidos/${encodeURIComponent(numero)}/documentos/pdf`, { method: 'POST', body: fd, timeoutMs: 60000 });
}

/** Pedidos pagados sin boleta ni factura (para el dashboard 4.1). */
export interface DocumentoPendiente {
  numero: string;
  estado: EstadoPedido;
  documento: 'boleta' | 'factura';
  cliente: string;
  total: number;
  pagadoEn?: string;
}
export const documentosPendientes = () => pedir<{ total: number; pedidos: DocumentoPendiente[] }>('/v1/admin/pedidos/documentos-pendientes');

/** Registra que se devolvió el dinero en Mercado Pago de un pedido pagado y anulado (pedidos.anular). */
export const registrarDevolucion = (numero: string, r: RegistroDevolucion) =>
  pedir<PedidoAdmin>(`/v1/admin/pedidos/${encodeURIComponent(numero)}/devolucion`, { method: 'POST', json: r });

/* ---------- Resumen (dashboard 4.1) ---------- */

/** Ventas pagadas de un periodo. `monto` solo llega si el rol puede ver montos. */
export interface PeriodoVentas {
  desde: string;
  pedidos: number;
  monto?: number;
}

/** Lo que entrega GET /v1/admin/resumen (mismo contrato que apps/api/src/modules/resumen). */
export interface ResumenPanel {
  generadoEn: string;
  zonaHoraria: string;
  verMontos: boolean;
  ventas: { dia: PeriodoVentas; semana: PeriodoVentas; mes: PeriodoVentas };
  pedidosPorEstado: Record<EstadoPedido, number>;
  documentosPendientes: number;
  devolucionesPendientes: { total: number; monto?: number };
  stockBajo?: { total: number; productos: ProductoStockBajo[] };
  solicitudesSinResponder?: number;
  chatsListos?: number;
}

/** Estadísticas (4.13): lo que devuelve cada sección está en packages/shared/src/estadisticas.ts. */
export const leerEstadisticas = (seccion: SeccionEstadisticas, por: Agrupacion) => pedir<unknown>(`/v1/admin/estadisticas/${seccion}?por=${por}`);
export const descargarEstadisticas = (seccion: SeccionEstadisticas, por: Agrupacion) =>
  descargarExcel(`/v1/admin/estadisticas/${seccion}/exportar?por=${por}`, `estadisticas-${seccion}`);

export const leerResumen = () => pedir<ResumenPanel>('/v1/admin/resumen');

export const mensajePedido = (numero: string) => pedir<MensajePedido>(`/v1/admin/pedidos/${encodeURIComponent(numero)}/mensaje`);

/* ---------- Usuarios del panel y registro de cambios ---------- */

export const listarUsuarios = () => pedir<UsuarioPanel[]>('/v1/admin/usuarios');
export const crearUsuario = (u: NuevoUsuario) => pedir<UsuarioPanel>('/v1/admin/usuarios', { method: 'POST', json: u });
export const cambiarUsuario = (id: string, c: CambioUsuario) => pedir<UsuarioPanel>(`/v1/admin/usuarios/${id}`, { method: 'PATCH', json: c });

export interface PaginaCambios {
  cambios: CambioRegistrado[];
  total: number;
  pagina: number;
  paginas: number;
}

export function listarCambios(f: { entidad?: EntidadAuditoria; pagina?: number } = {}) {
  const q = new URLSearchParams();
  if (f.entidad) q.set('entidad', f.entidad);
  if (f.pagina) q.set('pagina', String(f.pagina));
  return pedir<PaginaCambios>(`/v1/admin/auditoria${q.size ? `?${q}` : ''}`);
}

/* ---------- Inventario ---------- */

export const listarMovimientos = (id: string, pagina = 1) =>
  pedir<PaginaMovimientos>(`/v1/admin/inventario/${id}/movimientos${pagina > 1 ? `?pagina=${pagina}` : ''}`);

export const registrarMovimiento = (id: string, m: MovimientoManual) =>
  pedir<{ movimiento: MovimientoInventario; item: ItemAdmin }>(`/v1/admin/inventario/${id}/movimientos`, { method: 'POST', json: m }).then(refrescarTienda);

export const listarStockBajo = () => pedir<ProductoStockBajo[]>('/v1/admin/inventario/stock-bajo');

/* ---------- Planilla de productos (tarea 2.2) ---------- */

/** Baja un Excel de la API y lo guarda como motos360-<nombre>-<fecha>.xlsx. */
async function descargarExcel(ruta: string, nombre: string, json?: unknown) {
  let r: Response;
  try {
    r = await fetch(`${API_URL}${ruta}`, {
      credentials: 'include',
      signal: AbortSignal.timeout(60000),
      ...(json ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Motos360': '1' }, body: JSON.stringify(json) } : {}),
    });
  } catch {
    throw new ErrorApi('No pudimos conectar con el servidor. Revisa tu internet e intenta de nuevo.', 0);
  }
  if (!r.ok) throw new ErrorApi(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'No se pudo descargar el Excel.', r.status);
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = url;
  // Fecha de Chile, igual que el nombre que propone la API
  a.download = `motos360-${nombre}-${new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Santiago' })}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Descarga el Excel con todos los productos. */
export const descargarPlanilla = () => descargarExcel('/v1/admin/catalogo/exportar', 'productos');

/** Vista previa de una planilla: no cambia nada. Con `crearSubs`, cuenta con las subcategorías que faltan. */
export function revisarPlanilla(archivo: File, crearSubs = false) {
  const fd = new FormData();
  fd.append('crearSubcategorias', crearSubs ? 'si' : 'no');
  fd.append('archivo', archivo);
  return pedir<RevisionPlanilla>('/v1/admin/catalogo/importar/revisar', { method: 'POST', body: fd, timeoutMs: 60000 });
}

/** Aplica la planilla ya revisada, solo con los datos elegidos. Con `crear`, también crea los productos nuevos. `crearSubs` va igual que en la revisión. */
export function aplicarPlanilla(archivo: File, huella: string, campos: CampoPlanilla[], crear = false, crearSubs = false) {
  const fd = new FormData();
  fd.append('huella', huella);
  fd.append('campos', campos.join(','));
  fd.append('crear', crear ? 'si' : 'no');
  fd.append('crearSubcategorias', crearSubs ? 'si' : 'no');
  fd.append('archivo', archivo);
  return pedir<ResultadoPlanilla>('/v1/admin/catalogo/importar/aplicar', { method: 'POST', body: fd, timeoutMs: 120000 }).then(refrescarTienda);
}

/* ---------- Motos compatibles en grupo (2.3) ---------- */

export const listarSugerenciasMoto = () => pedir<SugerenciaMoto[]>('/v1/admin/catalogo/compatibilidad/sugerencias');
export const cambiarMotoEnGrupo = (g: CompatibilidadGrupo) =>
  pedir<ResultadoCompatibilidad>('/v1/admin/catalogo/compatibilidad', { method: 'POST', json: g, timeoutMs: 60000 }).then(refrescarTienda);

/* ---------- Sistema de inventario del local (tarea 2.5) ---------- */

export const estadoInventarioExterno = () => pedir<EstadoInventarioExterno>('/v1/admin/inventario-externo/estado');

export const listarSincronizaciones = (pagina = 1) =>
  pedir<PaginaSincronizaciones>(`/v1/admin/inventario-externo/sincronizaciones${pagina > 1 ? `?pagina=${pagina}` : ''}`);

export const listarSinPareja = () => pedir<SinPareja>('/v1/admin/inventario-externo/sin-pareja');

export const sincronizarAhora = () =>
  pedir<RegistroSincronizacion>('/v1/admin/inventario-externo/sincronizar', { method: 'POST', json: {}, timeoutMs: 120000 }).then(refrescarTienda);

/* ---------- Clientes (4.4) ---------- */

export interface BusquedaClientes {
  q?: string;
  origen?: OrigenCliente | '';
}

const consultaClientes = (f: BusquedaClientes & { pagina?: number }) => {
  const q = new URLSearchParams();
  if (f.q) q.set('q', f.q);
  if (f.origen) q.set('origen', f.origen);
  if (f.pagina) q.set('pagina', String(f.pagina));
  return q.size ? `?${q}` : '';
};

export const listarClientes = (f: BusquedaClientes & { pagina: number }) => pedir<PaginaClientes>(`/v1/admin/clientes${consultaClientes(f)}`);
export const descargarClientes = (f: BusquedaClientes) => descargarExcel(`/v1/admin/clientes/exportar${consultaClientes(f)}`, 'clientes');

/** Lo que la tienda guarda de una persona. Va por POST para que su correo no quede en los registros de acceso. */
export const buscarDatosPersona = (id: string) => pedir<DatosPersona>('/v1/admin/clientes/datos', { method: 'POST', json: { id } });
export const descargarDatosPersona = (s: SeleccionDatosPersona) => descargarExcel('/v1/admin/clientes/datos/exportar', 'datos-personales', s);
export const borrarDatosPersona = (s: SeleccionDatosPersona) => pedir<ResultadoBorradoDatos>('/v1/admin/clientes/datos/borrar', { method: 'POST', json: s });

/* ---------- Asistente (5.5) ---------- */

export const leerAsistente = () => pedir<PanelAsistente>('/v1/admin/asistente');
export const guardarAsistente = (e: EdicionPanelAsistente) => pedir<PanelAsistente>('/v1/admin/asistente', { method: 'PUT', json: e });

export interface PaginaSinRespuesta {
  total: number;
  pagina: number;
  porPagina: number;
  pendientes: number;
  preguntas: PreguntaSinRespuesta[];
}
export const listarSinRespuesta = (estado: EstadoSinRespuesta = 'pendiente', pagina = 1) =>
  pedir<PaginaSinRespuesta>(`/v1/admin/asistente/sin-respuesta?estado=${estado}&pagina=${pagina}`);
export const cambiarSinRespuesta = (id: string, estado: EstadoSinRespuesta) =>
  pedir<PreguntaSinRespuesta>(`/v1/admin/asistente/sin-respuesta/${id}`, { method: 'PATCH', json: { estado } });
export const convertirSinRespuesta = (id: string, c: ConversionSinRespuesta) =>
  pedir<{ pregunta: PreguntaSinRespuesta; config: PanelAsistente['config'] }>(`/v1/admin/asistente/sin-respuesta/${id}/convertir`, { method: 'POST', json: c });
export const probarAsistente = (texto: string) => pedir<PruebaAsistente>('/v1/admin/asistente/probar', { method: 'POST', json: { texto } });

/* Modo con IA (9.3) */
export const leerIa = () => pedir<PanelIa>('/v1/admin/asistente/ia');
export const guardarIa = (c: ConfigIa) => pedir<PanelIa>('/v1/admin/asistente/ia', { method: 'PUT', json: c });
export const guardarTokenIa = (proveedor: ProveedorIaId, token: string) => pedir<PanelIa>('/v1/admin/asistente/ia/token', { method: 'PUT', json: { proveedor, token } });
export const borrarTokenIa = (proveedor: ProveedorIaId) => pedir<PanelIa>(`/v1/admin/asistente/ia/token/${proveedor}`, { method: 'DELETE' });
export const probarIa = () => pedir<PruebaConexionIa>('/v1/admin/asistente/ia/probar', { method: 'POST' });

export const borrarConversacion = (numero: string) => pedir<{ ok: true }>(`/v1/admin/asistente/conversaciones/${encodeURIComponent(numero)}`, { method: 'DELETE' });
