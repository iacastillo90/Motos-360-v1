export interface Producto {
  id: string;
  nombre: string;
  categoria: string;
  subcategoria: string;
  precio: number;
  precioOferta?: number;
  marca: string;
  compatibilidad: string;
  stock: number;
  imagen: string;
  imagenSm: string;
  imagenLg: string;
  demo: boolean;
}

export interface Moto {
  id: string;
  nombre: string;
  tipo: 'calle' | 'enduro' | 'touring' | 'custom' | 'atv';
  marca: string;
  modelo: string;
  anio: number;
  cilindrada: number;
  potencia: string;
  peso: string;
  freno: string;
  precio: number;
  imagenes: string[];
  imagenPrincipal: string;
  imagenSm: string;
  imagenLg: string;
  demo: boolean;
}

export interface CartItem {
  product: Producto | Moto;
  quantity: number;
}

export interface GarageEntry {
  marca: string;
  modelo: string;
  anio: number;
  label: string;
}

export type Categoria = {
  id: string;
  nombre: string;
  slug: string;
  icono: string;
  subcategorias: { id: string; nombre: string; slug: string }[];
  count: number;
};
