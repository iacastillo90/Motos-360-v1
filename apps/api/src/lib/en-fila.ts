/** Últimas tareas en espera por clave. Cada clave se borra cuando su fila queda vacía. */
const filas = new Map<string, Promise<unknown>>();

/**
 * Ejecuta `tarea` cuando terminan las que llegaron antes con alguna de las mismas claves; las de claves
 * distintas corren a la vez. Sirve para que "contar y después guardar" no se mezcle entre solicitudes
 * simultáneas del mismo cliente. Vale dentro de un proceso, igual que los límites por IP.
 */
export function enFila<T>(claves: string[], tarea: () => Promise<T>): Promise<T> {
  // Se anota en todas sus filas en el mismo instante, así dos tareas nunca se esperan mutuamente
  const antes = claves.map((c) => filas.get(c));
  const resultado = Promise.all(antes).then(tarea);
  const fin = resultado.then(
    () => {},
    () => {},
  );
  for (const c of claves) filas.set(c, fin);
  void fin.then(() => {
    for (const c of claves) if (filas.get(c) === fin) filas.delete(c);
  });
  return resultado;
}
