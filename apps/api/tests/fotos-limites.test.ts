/**
 * Hallazgo B1 de docs/AUDITORIA-SEGURIDAD.md: fotos grandes que podían hacer que `sharp` usara
 * cientos de MB. Ahora: máximo 8.000 px por lado, `limitInputPixels`, una sola decodificación y
 * una foto a la vez.
 */
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { MAX_LADO, MAX_PIXELES, abrirFoto, enFila, procesarYGuardar } from '../src/modules/fotos/fotos.service';
import { admin } from './ayuda';

const png = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: '#d41a23' } }).png().toBuffer();

const leer = async (ruta: string) => {
  const f = await abrirFoto(ruta.split('/').pop()!);
  const partes: Buffer[] = [];
  for await (const p of f!.stream()) partes.push(p as Buffer);
  return sharp(Buffer.concat(partes)).metadata();
};

describe('fotos: límites de tamaño (B1)', () => {
  it('el tope es de 8.000 px por lado y limitInputPixels va en línea con él', () => {
    expect(MAX_LADO).toBe(8000);
    expect(MAX_PIXELES).toBe(8000 * 8000);
  });

  it('rechaza una foto de más de 8.000 px por lado', async () => {
    const c = await admin();
    const r = await c.post('/v1/admin/fotos').attach('foto', await png(8001, 300), { filename: 'larga.png', contentType: 'image/png' }).expect(400);
    expect(r.body.error).toBe('La foto debe medir entre 200 y 8.000 píxeles por lado');
  });

  it('acepta justo 8.000 px y guarda los dos tamaños', async () => {
    const f = await procesarYGuardar(await png(8000, 400));
    expect((await leer(f.grande)).width).toBe(1200);
    expect((await leer(f.chica)).width).toBe(480);
  });

  it('respeta la orientación EXIF aunque decodifique una sola vez', async () => {
    const jpg = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#123456' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const f = await procesarYGuardar(jpg);
    const g = await leer(f.grande);
    expect([g.width, g.height]).toEqual([300, 400]);
    expect(g.orientation).toBeUndefined();
  });

  it('procesa una foto a la vez, aunque lleguen juntas o una falle', async () => {
    let activas = 0;
    let maximo = 0;
    const tarea = (falla = false) => async () => {
      activas++;
      maximo = Math.max(maximo, activas);
      await new Promise((ok) => setTimeout(ok, 20));
      activas--;
      if (falla) throw new Error('falló');
      return 'ok';
    };
    const r = await Promise.allSettled([enFila(tarea()), enFila(tarea(true)), enFila(tarea()), enFila(tarea())]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected', 'fulfilled', 'fulfilled']);
    expect(maximo).toBe(1);
  });
});
