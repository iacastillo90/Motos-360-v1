/** Búsqueda por texto de la tienda y del panel: sin tildes ni mayúsculas, y por palabras sueltas. */

/** Para comparar sin tildes ni mayúsculas. */
export const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** La palabra y su singular, para que "baterias" encuentre "Batería" y "motores" encuentre "Motor". */
function formas(palabra: string): string[] {
  if (/\d/.test(palabra) || palabra.length < 5 || !palabra.endsWith('s')) return [palabra];
  return [palabra, palabra.slice(0, -1), ...(palabra.length > 5 && palabra.endsWith('es') ? [palabra.slice(0, -2)] : [])];
}

/**
 * Arma el filtro de una búsqueda: el texto tiene que contener todas las palabras, en cualquier orden.
 * Una búsqueda vacía acepta todo.
 */
export function filtroTexto(consulta: string): (...campos: (string | undefined)[]) => boolean {
  const palabras = normalizar(consulta).split(/\s+/).filter(Boolean).map(formas);
  return (...campos) => {
    if (!palabras.length) return true;
    const texto = normalizar(campos.filter(Boolean).join(' '));
    return palabras.every((p) => p.some((f) => texto.includes(f)));
  };
}
