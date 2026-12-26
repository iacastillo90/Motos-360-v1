/**
 * Las más de 100 preguntas frecuentes iniciales (packages/shared/src/asistente-preguntas.ts): que cada una se
 * alcance, que no prometan lo que el dueño no ha confirmado y que el motor entienda mensajes escritos por
 * alguien que no conocía las palabras clave.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { asistenteConfigSchema, asistenteDelSitio, PREGUNTAS_INICIALES } from '@motos360/shared';
import tipicos from './mensajes-tipicos.json';
import { probar } from '../../src/modules/asistente/conversaciones';
import { olvidarCache, variablesAsistente } from '../../src/modules/asistente/datos';
import { rellenar } from '../../src/modules/asistente/texto';
import { cargarCatalogoInicial, SITIO_SEMILLA } from '../../src/seed/seed';

const preguntar = (texto: string) => probar(texto, { urlApi: 'https://api.motos360.cl' });
const config = asistenteConfigSchema.parse({});

/** Cada respuesta como la lee el cliente, con la venta en línea encendida y apagada. */
const redactadas = [true, false].flatMap((ventaEnLinea) => {
  const sitio = { ...SITIO_SEMILLA, tienda: { ...SITIO_SEMILLA.tienda, ventaEnLinea } };
  const { variables, banderas } = variablesAsistente(sitio, asistenteDelSitio(sitio), config);
  return config.preguntas.map((q) => ({ id: q.id, texto: rellenar(q.respuesta, variables, banderas) }));
});

describe('contenido de las preguntas frecuentes', () => {
  it('son al menos 100, sin ids ni títulos repetidos y con enlaces entre ellas que existen', () => {
    const ids = config.preguntas.map((q) => q.id);
    expect(ids.length).toBeGreaterThanOrEqual(100);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(config.preguntas.map((q) => q.titulo)).size).toBe(ids.length);
    expect(config.preguntas.flatMap((q) => q.siguientes).filter((s) => !ids.includes(s))).toEqual([]);
  });

  it('todos los datos del sitio que usan existen', () => {
    expect(redactadas.filter((r) => /\{\{|\}\}|undefined/.test(r.texto))).toEqual([]);
  });

  it('no prometen cuotas sin interés, plazos de despacho ni envío gratis', () => {
    const promesa = /cuotas sin inter[eé]s|\b\d+ cuotas|(llega|entrega|despach)\w* en \d+|24 a 48|env[ií]o gratis (desde|sobre)|despacho gratis (desde|sobre)/i;
    expect(redactadas.filter((r) => promesa.test(r.texto))).toEqual([]);
    expect(redactadas.find((r) => r.id === 'despacho-gratis')!.texto).toContain('no tenemos envío gratis');
  });
});

describe('el motor las reconoce', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial({ edicionesDueno: true });
    olvidarCache();
  });

  it('cada título y cada palabra clave lleva a su propia pregunta', async () => {
    const mal: string[] = [];
    for (const q of PREGUNTAS_INICIALES)
      for (const texto of [q.titulo, ...q.palabras]) {
        const r = await preguntar(texto);
        if (r.intencion !== `faq:${q.id}`) mal.push(`${q.id}: "${texto}" → ${r.intencion}`);
      }
    expect(mal).toEqual([]);
  });

  it(`entiende ${tipicos.mensajes.length} mensajes típicos escritos sin conocer las palabras clave`, async () => {
    const mal: string[] = [];
    for (const m of tipicos.mensajes) {
      const r = await preguntar(m.pregunta);
      if (r.intencion !== m.espera) mal.push(`${m.pregunta} → ${r.intencion} (se esperaba ${m.espera})`);
    }
    expect(mal).toEqual([]);
  });

  it('un consejo muestra los productos de su tema, y los que nombra el cliente si nombra uno', async () => {
    const nombres = async (t: string) => (await preguntar(t)).bloques.flatMap((b) => (b.tipo === 'productos' ? b.productos.map((p) => p.nombre) : []));
    expect((await nombres('que aceite le pongo a mi moto 150')).every((n) => /aceite.*4t/i.test(n))).toBe(true);
    expect((await nombres('cuanto sale el envio de un casco')).every((n) => /casco/i.test(n))).toBe(true);
    // "más" no es "Máscara" ni "años" es "manos"
    expect(await nombres('me quedo chico, quiero una talla mas')).toEqual([]);
  });

  it('"el casco más barato" ordena por precio y solo muestra cascos', async () => {
    const b = (await preguntar('cuanto cuesta el casco mas barato')).bloques.find((x) => x.tipo === 'productos');
    const lista = b?.tipo === 'productos' ? b.productos : [];
    expect(lista.length).toBeGreaterThan(1);
    expect(lista.every((p) => /casco/i.test(p.nombre))).toBe(true);
    const precios = lista.map((p) => p.precio ?? Infinity);
    expect(precios).toEqual([...precios].sort((x, y) => x - y));
  });

  it('un neumático sin neumáticos publicados no muestra otra pieza', async () => {
    const r = await preguntar('busco neumatico trasero 130 70 17');
    expect(r.intencion).toBe('sin-resultados');
    expect(r.bloques.some((b) => b.tipo === 'productos')).toBe(false);
  });

  it('lo delicado va antes que cualquier otra cosa del mensaje', async () => {
    const crisis = await preguntar('me quiero morir, necesito hablar con alguien');
    expect(crisis.intencion).toBe('faq:crisis');
    expect(crisis.bloques[0]).toMatchObject({ tipo: 'texto', texto: expect.stringContaining('*4141') });
    expect((await preguntar('tuve un accidente y se me quebro el foco delantero')).intencion).toBe('faq:accidente');
    // Sin hacerse pasar por una persona, y sin perder la opción de hablar con una
    expect((await preguntar('eres una persona?')).intencion).toBe('faq:robot');
    expect((await preguntar('quiero hablar con una persona')).intencion).toBe('vendedor');
  });
});
