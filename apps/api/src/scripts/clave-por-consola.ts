/**
 * Cómo recibe `crear-admin` sus datos (hallazgo B11 de docs/AUDITORIA-SEGURIDAD.md): la clave ya no
 * va como argumento, porque queda en el historial de la terminal y en la lista de procesos. Sale de
 * ADMIN_PASSWORD o se pide por la terminal sin mostrarla (o se lee de la primera línea de stdin si
 * no hay terminal, por ejemplo `crear-admin -- correo < archivo-con-la-clave`).
 */
import type { Readable, Writable } from 'node:stream';

export const USO_CREAR_ADMIN = 'Uso: npm run crear-admin -w @motos360/api -- correo@dominio.cl [--nombre "Nombre"]  (la clave se escribe cuando la pide, o va en ADMIN_PASSWORD)';

export interface ArgsCrearAdmin {
  email?: string;
  nombre?: string;
}

/** Lee `correo [--nombre "Nombre"]`. Cualquier otro argumento es un error: así una clave escrita al estilo antiguo no termina como nombre. */
export function interpretarArgs(args: string[]): ArgsCrearAdmin {
  const r: ArgsCrearAdmin = {};
  const sueltos: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--nombre') {
      if (args[i + 1] === undefined) throw new Error(`Falta el nombre después de --nombre. ${USO_CREAR_ADMIN}`);
      r.nombre = args[++i];
    } else if (a.startsWith('--nombre=')) {
      r.nombre = a.slice('--nombre='.length);
    } else {
      sueltos.push(a);
    }
  }
  if (sueltos.length > 1) {
    throw new Error(
      `La clave ya no se pasa como argumento (queda en el historial de la terminal). Escríbela cuando la pida o usa ADMIN_PASSWORD. ${USO_CREAR_ADMIN}`,
    );
  }
  if (sueltos[0] !== undefined) r.email = sueltos[0];
  return r;
}

type Entrada = Readable & { isTTY?: boolean; setRawMode?: (modo: boolean) => unknown };

/** Pide un texto por la terminal sin mostrarlo (modo crudo). Ctrl+C cancela. */
function pedirSinEco(pregunta: string, entrada: Entrada, salida: Writable): Promise<string> {
  return new Promise((ok, mal) => {
    salida.write(pregunta);
    let texto = '';
    entrada.setRawMode?.(true);
    entrada.resume();
    const terminar = (error?: Error) => {
      entrada.off('data', alLeer);
      entrada.setRawMode?.(false);
      entrada.pause();
      salida.write('\n');
      if (error) mal(error);
      else ok(texto);
    };
    const alLeer = (trozo: Buffer | string) => {
      for (const c of String(trozo)) {
        if (c === '\r' || c === '\n' || c === '\u0004') return terminar();
        if (c === '\u0003') return terminar(new Error('Cancelado'));
        if (c === '\u007f' || c === '\b') texto = texto.slice(0, -1);
        else texto += c;
      }
    };
    entrada.on('data', alLeer);
  });
}

/** Primera línea de una entrada que no es terminal (un archivo o una tubería). */
async function primeraLinea(entrada: Readable): Promise<string> {
  let texto = '';
  for await (const trozo of entrada) {
    texto += String(trozo);
    if (texto.includes('\n')) break;
  }
  return texto.split(/\r?\n/)[0];
}

/**
 * La clave para crear-admin: ADMIN_PASSWORD si viene; si no, se pide por la terminal sin eco y dos
 * veces (para no equivocarse); sin terminal, la primera línea de stdin.
 */
export async function obtenerClave({
  env = process.env,
  entrada = process.stdin as Entrada,
  salida = process.stderr as Writable,
}: { env?: NodeJS.ProcessEnv; entrada?: Entrada; salida?: Writable } = {}): Promise<string> {
  if (env.ADMIN_PASSWORD) return env.ADMIN_PASSWORD;
  if (!entrada.isTTY) {
    const clave = await primeraLinea(entrada);
    if (!clave) throw new Error(`Falta la clave: pásala por stdin o en ADMIN_PASSWORD. ${USO_CREAR_ADMIN}`);
    return clave;
  }
  const clave = await pedirSinEco('Clave (no se muestra): ', entrada, salida);
  if (!clave) throw new Error('No escribiste una clave');
  const otra = await pedirSinEco('Repite la clave: ', entrada, salida);
  if (otra !== clave) throw new Error('Las claves no coinciden');
  return clave;
}
