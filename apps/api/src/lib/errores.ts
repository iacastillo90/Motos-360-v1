/** Error con código HTTP y mensaje listo para mostrar al usuario. */
export class ErrorHttp extends Error {
  constructor(
    public status: number,
    message: string,
    public campos?: Record<string, string>,
  ) {
    super(message);
  }
}

export const noEncontrado = (que = 'Recurso') => new ErrorHttp(404, `${que} no encontrado`);
export const prohibido = (msg = 'Solicitud no permitida') => new ErrorHttp(403, msg);
export const noAutorizado = (msg = 'Sesión vencida. Vuelve a ingresar.') => new ErrorHttp(401, msg);
