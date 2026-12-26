/**
 * Hallazgo B11 de docs/AUDITORIA-SEGURIDAD.md: crear-admin recibía la clave por argumento (quedaba
 * en el historial de la terminal). Ahora sale de ADMIN_PASSWORD o se pide por la terminal sin eco.
 */
import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { interpretarArgs, obtenerClave } from '../src/scripts/clave-por-consola';

/** Terminal falsa: entrada con isTTY y setRawMode, y lo que se escribe en pantalla. */
function terminal() {
  const entrada = Object.assign(new PassThrough(), { isTTY: true, crudo: false, setRawMode(m: boolean) { this.crudo = m; } });
  const salida = new PassThrough();
  let pantalla = '';
  salida.on('data', (d) => { pantalla += String(d); });
  return { entrada, salida, pantalla: () => pantalla };
}

describe('crear-admin: argumentos (B11)', () => {
  it('acepta correo y --nombre', () => {
    expect(interpretarArgs(['a@b.cl'])).toEqual({ email: 'a@b.cl' });
    expect(interpretarArgs(['a@b.cl', '--nombre', 'Juan Pérez'])).toEqual({ email: 'a@b.cl', nombre: 'Juan Pérez' });
    expect(interpretarArgs(['--nombre=Ana', 'a@b.cl'])).toEqual({ email: 'a@b.cl', nombre: 'Ana' });
    expect(interpretarArgs([])).toEqual({});
  });

  it('rechaza la clave como argumento (la forma antigua) en vez de tomarla como nombre', () => {
    expect(() => interpretarArgs(['a@b.cl', 'clave-larga-123'])).toThrow(/ya no se pasa como argumento/);
    expect(() => interpretarArgs(['a@b.cl', 'clave-larga-123', 'Dueño'])).toThrow(/ADMIN_PASSWORD/);
    expect(() => interpretarArgs(['a@b.cl', '--nombre'])).toThrow(/Falta el nombre/);
  });
});

describe('crear-admin: de dónde sale la clave (B11)', () => {
  it('usa ADMIN_PASSWORD si viene, sin preguntar', async () => {
    const t = terminal();
    expect(await obtenerClave({ env: { ADMIN_PASSWORD: 'desde-el-entorno-123' }, entrada: t.entrada, salida: t.salida })).toBe('desde-el-entorno-123');
    expect(t.pantalla()).toBe('');
  });

  it('en una terminal la pide dos veces sin mostrarla y deja la terminal como estaba', async () => {
    const t = terminal();
    const p = obtenerClave({ env: {}, entrada: t.entrada, salida: t.salida });
    t.entrada.write('clave-secreta-123\r');
    await new Promise((ok) => setTimeout(ok, 5));
    // Mientras pide la segunda, la terminal sigue sin eco
    expect(t.entrada.crudo).toBe(true);
    // Borrar con la tecla de retroceso también funciona
    t.entrada.write('clave-secreta-12x\u007f3\r');
    expect(await p).toBe('clave-secreta-123');
    expect(t.pantalla()).toContain('Clave (no se muestra): ');
    expect(t.pantalla()).not.toContain('clave-secreta');
    expect(t.entrada.crudo).toBe(false);
  });

  it('si las dos claves no coinciden o se cancela con Ctrl+C, falla', async () => {
    const t = terminal();
    const p = obtenerClave({ env: {}, entrada: t.entrada, salida: t.salida });
    t.entrada.write('clave-uno-123\r');
    await new Promise((ok) => setTimeout(ok, 5));
    t.entrada.write('clave-dos-123\r');
    await expect(p).rejects.toThrow(/no coinciden/);

    const t2 = terminal();
    const p2 = obtenerClave({ env: {}, entrada: t2.entrada, salida: t2.salida });
    t2.entrada.write('a\u0003');
    await expect(p2).rejects.toThrow(/Cancelado/);
    expect(t2.entrada.crudo).toBe(false);
  });

  it('sin terminal lee la primera línea de stdin (por ejemplo, desde un archivo)', async () => {
    const entrada = new PassThrough();
    const p = obtenerClave({ env: {}, entrada, salida: new PassThrough() });
    entrada.end('clave-desde-archivo-123\notra línea\n');
    expect(await p).toBe('clave-desde-archivo-123');

    const vacia = new PassThrough();
    const p2 = obtenerClave({ env: {}, entrada: vacia, salida: new PassThrough() });
    vacia.end();
    await expect(p2).rejects.toThrow(/Falta la clave/);
  });
});
