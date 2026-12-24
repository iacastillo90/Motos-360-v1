import { useCallback, useRef } from 'react';

/**
 * Para las listas con filtros: las respuestas de la API pueden llegar en otro orden que los pedidos.
 * Cada llamada toma un turno y recibe una función que dice si sigue siendo la última; si no, su
 * respuesta se descarta, para no mostrar datos de un filtro que ya no está elegido.
 */
export function useTurno() {
  const ultimo = useRef(0);
  return useCallback(() => {
    const mio = ++ultimo.current;
    return () => mio === ultimo.current;
  }, []);
}
