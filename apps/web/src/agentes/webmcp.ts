/**
 * Herramientas WebMCP para agentes que trabajan dentro del navegador.
 *
 * Cuando el navegador ofrece WebMCP (navigator.modelContext o document.modelContext), el sitio
 * registra herramientas de solo lectura que buscan en el catálogo cargado en la página (el mismo
 * que entrega la API). No compran ni envían nada. Si el navegador no tiene WebMCP, no hace nada.
 * Son las mismas herramientas del servidor MCP de la API (apps/api/src/modules/agentes).
 */
import { MOTOS, PRODUCTOS, precioFinal } from '../data/catalogo';
import { FAMILIAS } from '../data/categorias';
import { CONTACTO, SITE, whatsappLink } from '../config/site';

type Ejecutar = (args: Record<string, unknown>) => Promise<unknown> | unknown;
interface Herramienta {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, boolean>;
  execute: Ejecutar;
}

const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const url = (ruta: string) => `${SITE.url.replace(/\/$/, '')}${ruta}`;

function buscarProductos({ texto, familia, limite }: Record<string, unknown>) {
  const palabras = normalizar(String(texto ?? '')).split(/\s+/).filter(Boolean);
  const max = Math.min(Math.max(Number(limite) || 10, 1), 30);
  const lista = PRODUCTOS.filter((p) => !familia || p.categoria === familia).filter((p) => {
    const donde = normalizar([p.nombre, p.marca, p.subcategoria, p.descripcion ?? '', p.sku ?? ''].join(' '));
    return palabras.every((w) => donde.includes(w));
  });
  return {
    total: lista.length,
    productos: lista.slice(0, max).map((p) => ({
      id: p.id,
      nombre: p.nombre,
      marca: p.marca,
      familia: p.categoria,
      subcategoria: p.subcategoria,
      precioCLP: precioFinal(p) || null,
      disponible: p.stock > 0,
      url: url(`/producto/${p.id}`),
    })),
  };
}

function verProducto({ id }: Record<string, unknown>) {
  const p = PRODUCTOS.find((x) => x.id === id);
  if (!p) return { error: `No hay un producto con id "${String(id)}". Usa buscar_productos para encontrarlo.` };
  return {
    id: p.id,
    nombre: p.nombre,
    marca: p.marca,
    familia: p.categoria,
    subcategoria: p.subcategoria,
    sku: p.sku ?? null,
    descripcion: p.descripcion ?? '',
    precioCLP: precioFinal(p) || null,
    precioNormalCLP: p.precio || null,
    precioOfertaCLP: p.precioOferta ?? null,
    disponible: p.stock > 0,
    compatibilidad: p.compatibilidad,
    especificaciones: p.specs ?? [],
    url: url(`/producto/${p.id}`),
    cotizarPorWhatsApp: whatsappLink(`Hola ${SITE.nombre}, quiero cotizar "${p.nombre}"`),
  };
}

const listarMotos = () => ({
  motos: MOTOS.map((m) => ({
    id: m.id,
    nombre: m.nombre,
    marca: m.marca,
    modelo: m.modelo,
    anio: m.anio,
    tipo: m.tipo,
    cilindradaCC: m.cilindrada,
    potencia: m.potencia,
    // 0 = precio a consultar
    precioCLP: m.precio || null,
    url: url(`/motos/${m.id}`),
  })),
});

const datosContacto = () => ({
  nombre: SITE.nombreCompleto,
  web: url('/'),
  direccion: `${CONTACTO.direccion}, ${CONTACTO.region}`,
  horario: [CONTACTO.horarioSemana, CONTACTO.horarioSabado].filter(Boolean),
  whatsapp: CONTACTO.whatsapps.map((w) => ({ texto: w.texto, enlace: `https://wa.me/${w.numero}` })),
  telefono: CONTACTO.telefonoTexto,
  email: CONTACTO.email,
  instagram: CONTACTO.instagram,
  mapa: SITE.mapsLink,
});

const soloLectura = { readOnlyHint: true };

/** Se arma al registrar (después de cargar el catálogo), para que las familias sean las vigentes. */
export const herramientas = (): Herramienta[] => [
  {
    name: 'buscar_productos',
    description:
      'Busca repuestos, lubricantes y accesorios en el catálogo de Motos 360 por texto (nombre, marca o tipo). Devuelve nombre, precio en pesos chilenos, disponibilidad y enlace.',
    inputSchema: {
      type: 'object',
      properties: {
        texto: { type: 'string', description: 'Palabras a buscar, por ejemplo "pastillas de freno" o "casco"' },
        familia: { type: 'string', enum: FAMILIAS.map((f) => f.id), description: 'Limita la búsqueda a una familia' },
        limite: { type: 'number', description: 'Máximo de resultados (1 a 30, por defecto 10)' },
      },
    },
    annotations: soloLectura,
    execute: buscarProductos,
  },
  {
    name: 'ver_producto',
    description: 'Entrega la ficha completa de un producto del catálogo por su id (el que devuelve buscar_productos).',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Id del producto, por ejemplo "motor-baterias-02"' } },
      required: ['id'],
    },
    annotations: soloLectura,
    execute: verProducto,
  },
  {
    name: 'listar_motos',
    description: 'Lista las motos 0 km del showroom de Motos 360 con marca, modelo, año, cilindrada, precio y enlace.',
    inputSchema: { type: 'object', properties: {} },
    annotations: soloLectura,
    execute: listarMotos,
  },
  {
    name: 'datos_contacto',
    description: 'Dirección del local, horario, WhatsApp, teléfono y correo de Motos 360.',
    inputSchema: { type: 'object', properties: {} },
    annotations: soloLectura,
    execute: datosContacto,
  },
];

interface ModelContext {
  registerTool: (tool: Herramienta) => unknown;
}

let registradas = false;

/** Registra las herramientas una vez, si el navegador ofrece WebMCP. */
export function registrarHerramientasWebMCP() {
  if (registradas || typeof window === 'undefined') return;
  const doc = (document as unknown as { modelContext?: ModelContext }).modelContext;
  const nav = (navigator as unknown as { modelContext?: ModelContext }).modelContext;
  const mc = doc ?? nav;
  if (!mc || typeof mc.registerTool !== 'function') return;
  registradas = true;
  for (const h of herramientas()) {
    try {
      mc.registerTool({
        ...h,
        // La API actual (document.modelContext) espera texto; la anterior (navigator.modelContext), contenido MCP.
        execute: async (args) => {
          const texto = JSON.stringify(await h.execute(args ?? {}));
          return doc ? texto : { content: [{ type: 'text', text: texto }] };
        },
      });
    } catch {
      /* el navegador rechazó la herramienta: el sitio sigue igual */
    }
  }
}
