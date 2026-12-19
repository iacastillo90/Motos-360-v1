import PanelApp from './panel/PanelApp';

/**
 * Panel administrativo de Motos 360 (rutas bajo /admin).
 *
 * Versión publicada en Hostinger: solo el panel de productos, con clave real y cambios
 * guardados en el servidor (ver src/admin/panel y public/api). El panel de demostración
 * anterior (dashboard, bodega, ventas, clientes, campañas) sigue en src/admin/pages,
 * pero no se publica.
 */
export default function AdminApp() {
  return <PanelApp />;
}
