import PanelApp from './panel/PanelApp';

/**
 * Panel administrativo de Motos 360 (rutas bajo /admin).
 *
 * Panel del dueño con sesión real: productos, motos, categorías, contenido del sitio y
 * solicitudes, todo guardado en la API (ver src/admin/panel).
 */
export default function AdminApp() {
  return <PanelApp />;
}
