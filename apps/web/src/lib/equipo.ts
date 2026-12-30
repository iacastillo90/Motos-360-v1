/**
 * Marca el navegador de quien trabaja en la tienda, para no contar sus visitas como si fueran de clientes (4.13).
 * No se usa la IP: cambia sola, y en el local la comparten el equipo y los clientes conectados al wifi.
 *
 * Se pone al entrar al panel y queda aunque se cierre la sesión: es un sí en ese navegador, sin decir quién es,
 * y no se manda a la API. Se borra al limpiar los datos del sitio.
 */
const CLAVE = 'motos360:equipo';

let enMemoria = false;

export function esEquipo() {
  try {
    return enMemoria || localStorage.getItem(CLAVE) === '1';
  } catch {
    return enMemoria;
  }
}

export function guardarEquipo() {
  enMemoria = true;
  try {
    localStorage.setItem(CLAVE, '1');
  } catch {
    /* modo privado: dura lo que la pestaña */
  }
}
