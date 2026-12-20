/**
 * Evaluación del asistente (tarea 5.6): corre las preguntas de preguntas-borrador.json contra el motor,
 * con el catálogo y el sitio de prueba, e informa el porcentaje resuelto sin derivar (meta: ≥ 80 %).
 *
 * OJO: las preguntas son un BORRADOR inventado; hay que reemplazarlas por las reales de los clientes.
 * Lo que falle se corrige con sinónimos, palabras clave o campos del sitio, no con casos especiales en el código.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import evaluacion from './preguntas-borrador.json';
import { probar } from '../../src/modules/asistente/conversaciones';
import { olvidarCache } from '../../src/modules/asistente/datos';
import type { Respuesta } from '../../src/modules/asistente/motor';
import { cargarCatalogoInicial } from '../../src/seed/seed';

type Esperado = { tipo: 'productos'; contiene: string } | { tipo: 'faq'; id: string | string[] } | { tipo: 'motos' } | { tipo: 'derivar' };
const PREGUNTAS = evaluacion.preguntas as { pregunta: string; esperado: Esperado }[];
const META = 0.8;

function califica(r: Respuesta, e: Esperado): boolean {
  switch (e.tipo) {
    case 'derivar':
      return r.resultado === 'derivada';
    case 'faq':
      return r.resultado === 'respondida' && [e.id].flat().some((id) => r.intencion === `faq:${id}`);
    case 'motos':
      return r.resultado === 'respondida' && r.intencion === 'motos' && r.bloques.some((b) => b.tipo === 'motos');
    case 'productos': {
      const b = r.bloques.find((x) => x.tipo === 'productos');
      return r.resultado === 'respondida' && b?.tipo === 'productos' && b.productos[0]?.nombre.toLowerCase().includes(e.contiene.toLowerCase());
    }
  }
}

describe('evaluación del asistente con el borrador de preguntas (5.6)', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
    olvidarCache();
  });

  it('el borrador está marcado como tal y tiene 30 preguntas sin datos personales', () => {
    expect(evaluacion._estado).toMatch(/^BORRADOR/);
    expect(PREGUNTAS).toHaveLength(30);
    for (const p of PREGUNTAS) expect(p.pregunta).not.toMatch(/@|\+?56\s?9|\d{1,2}\.\d{3}\.\d{3}-/);
  });

  it(`resuelve sin derivar al menos el ${META * 100} % y deriva bien el resto`, async () => {
    const resultados = [];
    for (const p of PREGUNTAS) {
      const r = await probar(p.pregunta, { urlApi: 'https://api.motos360.cl' });
      resultados.push({ ...p, r, ok: califica(r, p.esperado) });
    }
    const resueltas = resultados.filter((x) => x.ok && x.esperado.tipo !== 'derivar').length;
    const derivadasBien = resultados.filter((x) => x.ok && x.esperado.tipo === 'derivar').length;
    const fallas = resultados.filter((x) => !x.ok).map((x) => `${x.pregunta} → ${x.r.intencion} (${x.r.resultado})`);
    const pct = resueltas / PREGUNTAS.length;
    console.info(
      `Evaluación 5.6 (borrador): ${resueltas}/${PREGUNTAS.length} resueltas sin derivar (${(pct * 100).toFixed(1)} %), ` +
        `${derivadasBien} derivadas como se esperaba, ${fallas.length} fallas${fallas.length ? `:\n  ${fallas.join('\n  ')}` : ''}`,
    );
    expect(fallas, fallas.join('\n')).toEqual([]);
    expect(pct).toBeGreaterThanOrEqual(META);
  });
});
