/** Tarjetas de productos y de motos. */
import { compatibilidadSegura, tieneCompatibilidad, type Moto, type MotoBuscada, type Producto, type TarjetaMotoAsistente, type TarjetaProductoAsistente } from '@motos360/shared';
import type { DatosAsistente } from '../datos';
import { enlaceWhatsapp } from '../whatsapp';
import type { Armado } from './armado';

function tarjetaProducto(p: Producto, a: Armado, moto?: MotoBuscada): TarjetaProductoAsistente {
  const d = a.d;
  const precio = p.precioOferta ?? p.precio;
  const venta = d.sitio.tienda.ventaEnLinea && !p.stockPorConfirmar;
  return {
    id: p.id,
    nombre: p.nombre,
    marca: p.marca,
    precio: precio > 0 ? precio : null,
    precioNormal: p.precioOferta != null && p.precio > p.precioOferta ? p.precio : null,
    stock: p.stock,
    estadoStock: p.stockPorConfirmar ? 'consultar' : p.stock <= 0 ? 'agotado' : p.stock <= 3 ? 'ultimas' : 'disponible',
    imagen: d.enlaces.imagen(p.imagenSm || p.imagen),
    url: d.enlaces.url(`/producto/${p.id}`),
    accion: venta ? 'comprar' : 'cotizar',
    ...(venta || !d.whatsapp ? {} : { cotizarUrl: enlaceWhatsapp(d.whatsapp, a.frase('cotizarProducto', { producto: p.nombre })) }),
    ...(moto && tieneCompatibilidad(p) ? { compatible: compatibilidadSegura(p, moto) } : {}),
  };
}

export const tarjetaMoto = (m: Moto, d: DatosAsistente): TarjetaMotoAsistente => ({
  id: m.id,
  nombre: m.nombre,
  marca: m.marca,
  modelo: m.modelo,
  anio: m.anio,
  cilindrada: m.cilindrada,
  precio: m.precio > 0 ? m.precio : null,
  imagen: d.enlaces.imagen(m.imagenSm || m.imagenPrincipal),
  url: d.enlaces.url(`/motos/${m.id}`),
});

export function bloqueProductos(lista: Producto[], a: Armado, moto?: MotoBuscada) {
  const d = a.d;
  const max = d.config.maxTarjetas;
  const muestra = lista.slice(0, max);
  const familias = new Set(lista.map((p) => p.categoria));
  const subs = new Set(lista.map((p) => p.subcategoria));
  let verTodos: { texto: string; url: string } | undefined;
  if (lista.length > max && familias.size === 1) {
    const ruta = `/${lista[0].categoria}${subs.size === 1 ? `/${lista[0].subcategoria}` : ''}`;
    const q = moto ? `?moto=${encodeURIComponent([moto.marca, moto.modelo ?? '', moto.anio ?? ''].join('|').replace(/\|+$/, ''))}` : '';
    verTodos = { texto: d.config.frases.verTodos, url: d.enlaces.url(ruta + q) };
  }
  a.bloques.push({ tipo: 'productos', productos: muestra.map((p) => tarjetaProducto(p, a, moto)), total: lista.length, ...(verTodos ? { verTodos } : {}) });
  for (const p of muestra) if (!a.estado.vistos.includes(p.id)) a.estado.vistos.push(p.id);
  a.estado.vistos = a.estado.vistos.slice(-10);
}
