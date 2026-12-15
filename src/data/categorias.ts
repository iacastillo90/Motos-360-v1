import type { Categoria } from './types';

export const CATEGORIAS: Categoria[] = [
  {
    id: 'motos',
    nombre: 'Motos',
    slug: 'motos',
    icono: 'Bike',
    subcategorias: [],
    count: 12,
  },
  {
    id: 'repuestos',
    nombre: 'Repuestos',
    slug: 'repuestos',
    icono: 'Wrench',
    subcategorias: [
      { id: 'frenos', nombre: 'Frenos', slug: 'frenos' },
      { id: 'focos-delanteros', nombre: 'Focos Delanteros', slug: 'focos-delanteros' },
      { id: 'focos-traseros', nombre: 'Focos Traseros', slug: 'focos-traseros' },
      { id: 'neumaticos', nombre: 'Neumáticos', slug: 'neumaticos' },
      { id: 'reloj-velocimetro', nombre: 'Reloj Velocímetro', slug: 'reloj-velocimetro' },
    ],
    count: 50,
  },
  {
    id: 'motor',
    nombre: 'Motor',
    slug: 'motor',
    icono: 'Cog',
    subcategorias: [
      { id: 'baterias', nombre: 'Baterías', slug: 'baterias' },
      { id: 'bujias', nombre: 'Bujías', slug: 'bujias' },
      { id: 'cerchas-de-partida', nombre: 'Cerchas de Partida', slug: 'cerchas-de-partida' },
      { id: 'empaquetaduras', nombre: 'Empaquetaduras', slug: 'empaquetaduras' },
    ],
    count: 35,
  },
  {
    id: 'lubricantes',
    nombre: 'Lubricantes y Fluidos',
    slug: 'lubricantes',
    icono: 'Droplets',
    subcategorias: [],
    count: 25,
  },
  {
    id: 'accesorios',
    nombre: 'Accesorios',
    slug: 'accesorios',
    icono: 'HardHat',
    subcategorias: [
      { id: 'cascos', nombre: 'Cascos', slug: 'cascos' },
      { id: 'maletas', nombre: 'Maletas', slug: 'maletas' },
      { id: 'general', nombre: 'Otros', slug: 'general' },
    ],
    count: 52,
  },
];
