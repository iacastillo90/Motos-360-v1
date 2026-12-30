/**
 * Se carga dentro de la API de las pruebas (`node --import`, ver playwright.config.ts). Lo que la API manda a un
 * proveedor de IA llega al de mentira (ia.ts), en este mismo equipo: se prueban los conectores reales, el cifrado
 * del token y el gasto, sin credenciales y sin salir a internet.
 */
const PROVEEDORES = ['api.anthropic.com', 'api.openai.com', 'generativelanguage.googleapis.com', 'api.deepseek.com', 'openrouter.ai'];
const original = globalThis.fetch;

globalThis.fetch = (entrada, opciones) => {
  const url = new URL(entrada instanceof Request ? entrada.url : entrada);
  if (!PROVEEDORES.includes(url.hostname)) return original(entrada, opciones);
  const destino = `http://localhost:${process.env.E2E_PUERTO_IA}/${url.hostname}${url.pathname}`;
  return original(entrada instanceof Request ? new Request(destino, entrada) : destino, opciones);
};
