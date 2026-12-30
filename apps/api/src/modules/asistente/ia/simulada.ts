/**
 * IA de mentira para desarrollo y pruebas (IA_SIMULADA=true, nunca en producción): responde con el primer dato
 * que encontró la búsqueda, sin llamar a ningún proveedor. Sirve para ver la pantalla y el flujo, no para medir calidad.
 */
import type { ConectarIa } from './proveedores';

export const conectarSimulada: ConectarIa = () => ({
  async completar(p) {
    const { datos } = JSON.parse(p.mensajes.at(-1)!.texto) as { datos: { id: string; texto: string }[] };
    const primero = datos[0];
    const productos = datos.filter((x) => primero && !primero.id.startsWith('info:') && x.id.split(':')[0] === primero.id.split(':')[0]).slice(0, 3);
    const lineas = primero?.texto.split('\n') ?? [];
    const respuesta = !primero ? '' : productos.length ? `Tenemos ${productos.length === 1 ? 'esta opción' : `estas ${productos.length} opciones`} para lo que buscas. ¿Te ayudo a elegir?` : (lineas[1] ?? lineas[0]).slice(0, 400);
    return {
      texto: JSON.stringify({ estado: primero ? 'responde' : 'sin_datos', respuesta, fuentes: primero ? [primero.id] : [], recomendados: productos.map((x) => x.id) }),
      usd: 0,
    };
  },
});
