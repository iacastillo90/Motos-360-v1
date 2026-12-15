/**
 * Modelo de Catálogo para Repuestos Moto
 */

export type CatalogCategory =
  | 'motos'
  | 'repuestos'
  | 'accesorios'
  | 'lubricantes';

export type CatalogItem = {
  id: string;
  name: string;
  category: CatalogCategory;
  subcategory?: string;
  imageUrl: string;
  path: string;
};

export const CATALOG_CATEGORIES: { id: CatalogCategory; label: string; icon: string }[] = [
  { id: 'motos', label: 'Motos', icon: 'bike' },
  { id: 'repuestos', label: 'Repuestos', icon: 'wrench' },
  { id: 'accesorios', label: 'Accesorios', icon: 'shoppingBag' },
  { id: 'lubricantes', label: 'Lubricantes y Fluidos', icon: 'droplet' },
];

// Complete catalog items organized by subcategory
export const FEATURED_PRODUCT_IMAGES = {
  'prod-quick-starter-ytx7a': '/assets/Motor/Baterias/WhatsApp Image 2026-10-29 at 13.03.01.jpeg',
  'prod-oil-filter-ultraflow': '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.35.jpeg',
  'prod-chain-xring-gold': '/assets/Repuestos/Neumaticos/WhatsApp Image 2026-10-29 at 10.11.37.jpeg',
  'prod-spark-plug-sovko': '/assets/Motor/Bujia/WhatsApp Image 2026-10-28 at 16.19.17.jpeg',
} as const;

// Asset map for catalog
export const CATALOG_ASSETS: Record<CatalogCategory, string[]> = {
  motos: [
    '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.56.jpeg',
    '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.56 (1).jpeg',
    '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.57.jpeg',
    '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.57 (1).jpeg',
    '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.57 (2).jpeg',
    '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.57 (3).jpeg',
    '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.58.jpeg',
    '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.58 (1).jpeg',
    '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.58 (2).jpeg',
    '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.59.jpeg',
    '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.59 (1).jpeg',
    '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.59 (2).jpeg',
  ],
  repuestos: [
    '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.08.jpeg',
    '/assets/Repuestos/Focos Delanteros/WhatsApp Image 2026-10-29 at 10.15.11.jpeg',
    '/assets/Repuestos/Focos Traseros/WhatsApp Image 2026-10-29 at 10.14.47.jpeg',
    '/assets/Repuestos/Neumaticos/WhatsApp Image 2026-10-29 at 10.11.37.jpeg',
    '/assets/Repuestos/Reloj Velocimetro/WhatsApp Image 2026-10-29 at 10.13.39.jpeg',
  ],
  lubricantes: [
    '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.35.jpeg',
    '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.36.jpeg',
    '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.37.jpeg',
    '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.38.jpeg',
  ],
  accesorios: [
    '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.26.jpeg',
    '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.27.jpeg',
    '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.31.jpeg',
    '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.46.jpeg',
  ],
};

// Complete catalog items organized by subcategory
export const CATALOG_DATA: Record<CatalogCategory, { items: CatalogItem[] }> = {
  motos: {
    items: [
      { id: 'motos-001', name: 'Moto Yamaha YZF-R3 Blue Edition', category: 'motos', imageUrl: '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.56.jpeg', path: '/catalog/motos' },
      { id: 'motos-002', name: 'Moto Yamaha MT-03 Dark Knight', category: 'motos', imageUrl: '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.56 (1).jpeg', path: '/catalog/motos' },
      { id: 'motos-003', name: 'Moto Honda CBR500R Racing Red', category: 'motos', imageUrl: '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.57.jpeg', path: '/catalog/motos' },
      { id: 'motos-004', name: 'Moto Honda CB500F Neo Sports', category: 'motos', imageUrl: '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.57 (1).jpeg', path: '/catalog/motos' },
      { id: 'motos-005', name: 'Moto Kawasaki Ninja 400 KRT', category: 'motos', imageUrl: '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.57 (2).jpeg', path: '/catalog/motos' },
      { id: 'motos-006', name: 'Moto Kawasaki Z400 Performance', category: 'motos', imageUrl: '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.57 (3).jpeg', path: '/catalog/motos' },
      { id: 'motos-007', name: 'Moto Suzuki GSX-250R ABS', category: 'motos', imageUrl: '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.58.jpeg', path: '/catalog/motos' },
      { id: 'motos-008', name: 'Moto Suzuki V-Strom 250 Adventure', category: 'motos', imageUrl: '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.58 (1).jpeg', path: '/catalog/motos' },
      { id: 'motos-009', name: 'Moto KTM RC 390 Ready To Race', category: 'motos', imageUrl: '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.58 (2).jpeg', path: '/catalog/motos' },
      { id: 'motos-010', name: 'Moto KTM Duke 390 Orange', category: 'motos', imageUrl: '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.59.jpeg', path: '/catalog/motos' },
      { id: 'motos-011', name: 'Moto BMW G310R Dynamic Sport', category: 'motos', imageUrl: '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.59 (1).jpeg', path: '/catalog/motos' },
      { id: 'motos-012', name: 'Moto BMW G310GS Adventure Pro', category: 'motos', imageUrl: '/assets/Motos/WhatsApp Image 2026-10-28 at 13.51.59 (2).jpeg', path: '/catalog/motos' },
    ],
  },

  repuestos: {
    items: [
      // Reloj Velocimetro (6 items)
      { id: 'reloj-01', name: 'Reloj Velocimetro Digital v1', category: 'repuestos', subcategory: 'reloj-velocimetro', imageUrl: '/assets/Repuestos/Reloj Velocimetro/WhatsApp Image 2026-10-29 at 10.13.39 (1).jpeg', path: '/repuestos/reloj-velocimetro' },
      { id: 'reloj-02', name: 'Reloj Velocimetro Analogo v2', category: 'repuestos', subcategory: 'reloj-velocimetro', imageUrl: '/assets/Repuestos/Reloj Velocimetro/WhatsApp Image 2026-10-29 at 10.13.39 (2).jpeg', path: '/repuestos/reloj-velocimetro' },
      { id: 'reloj-03', name: 'Reloj Velocimetro Deportivo v3', category: 'repuestos', subcategory: 'reloj-velocimetro', imageUrl: '/assets/Repuestos/Reloj Velocimetro/WhatsApp Image 2026-10-29 at 10.13.39 (3).jpeg', path: '/repuestos/reloj-velocimetro' },
      { id: 'reloj-04', name: 'Reloj Velocimetro Estándar', category: 'repuestos', subcategory: 'reloj-velocimetro', imageUrl: '/assets/Repuestos/Reloj Velocimetro/WhatsApp Image 2026-10-29 at 10.13.39.jpeg', path: '/repuestos/reloj-velocimetro' },
      { id: 'reloj-05', name: 'Reloj Velocimetro LED Pro', category: 'repuestos', subcategory: 'reloj-velocimetro', imageUrl: '/assets/Repuestos/Reloj Velocimetro/WhatsApp Image 2026-10-29 at 10.13.40 (1).jpeg', path: '/repuestos/reloj-velocimetro' },
      { id: 'reloj-06', name: 'Reloj Velocimetro Racing Edition', category: 'repuestos', subcategory: 'reloj-velocimetro', imageUrl: '/assets/Repuestos/Reloj Velocimetro/WhatsApp Image 2026-10-29 at 10.13.40.jpeg', path: '/repuestos/reloj-velocimetro' },

      // Neumaticos (9 items)
      { id: 'neumatico-01', name: 'Neumatico Trasero 120/80-17', category: 'repuestos', subcategory: 'neumaticos', imageUrl: '/assets/Repuestos/Neumaticos/WhatsApp Image 2026-10-29 at 10.11.37 (1).jpeg', path: '/repuestos/neumaticos' },
      { id: 'neumatico-02', name: 'Neumatico Delantero 90/90-21', category: 'repuestos', subcategory: 'neumaticos', imageUrl: '/assets/Repuestos/Neumaticos/WhatsApp Image 2026-10-29 at 10.11.37 (2).jpeg', path: '/repuestos/neumaticos' },
      { id: 'neumatico-03', name: 'Neumatico Trial Off-Road 110/90', category: 'repuestos', subcategory: 'neumaticos', imageUrl: '/assets/Repuestos/Neumaticos/WhatsApp Image 2026-10-29 at 10.11.37.jpeg', path: '/repuestos/neumaticos' },
      { id: 'neumatico-04', name: 'Neumatico Urbano Tubeless 130/70', category: 'repuestos', subcategory: 'neumaticos', imageUrl: '/assets/Repuestos/Neumaticos/WhatsApp Image 2026-10-29 at 10.11.38 (1).jpeg', path: '/repuestos/neumaticos' },
      { id: 'neumatico-05', name: 'Neumatico Deportivo Competicion 140/60', category: 'repuestos', subcategory: 'neumaticos', imageUrl: '/assets/Repuestos/Neumaticos/WhatsApp Image 2026-10-29 at 10.11.38 (2).jpeg', path: '/repuestos/neumaticos' },
      { id: 'neumatico-06', name: 'Neumatico Enduro Heavy Duty 100/100', category: 'repuestos', subcategory: 'neumaticos', imageUrl: '/assets/Repuestos/Neumaticos/WhatsApp Image 2026-10-29 at 10.11.38 (3).jpeg', path: '/repuestos/neumaticos' },
      { id: 'neumatico-07', name: 'Neumatico Scooter 3.50-10', category: 'repuestos', subcategory: 'neumaticos', imageUrl: '/assets/Repuestos/Neumaticos/WhatsApp Image 2026-10-29 at 10.11.38 (4).jpeg', path: '/repuestos/neumaticos' },
      { id: 'neumatico-08', name: 'Neumatico Adventure Dual Sport 150/70', category: 'repuestos', subcategory: 'neumaticos', imageUrl: '/assets/Repuestos/Neumaticos/WhatsApp Image 2026-10-29 at 10.11.38 (5).jpeg', path: '/repuestos/neumaticos' },
      { id: 'neumatico-09', name: 'Neumatico Clincher 2.75-18', category: 'repuestos', subcategory: 'neumaticos', imageUrl: '/assets/Repuestos/Neumaticos/WhatsApp Image 2026-10-29 at 10.11.38.jpeg', path: '/repuestos/neumaticos' },

      // Frenos (13 items)
      { id: 'freno-01', name: 'Pastillas de Freno Sinterizadas Pro', category: 'repuestos', subcategory: 'frenos', imageUrl: '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.08 (1).jpeg', path: '/repuestos/frenos' },
      { id: 'freno-02', name: 'Disco de Freno Lobulado Racing', category: 'repuestos', subcategory: 'frenos', imageUrl: '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.08 (2).jpeg', path: '/repuestos/frenos' },
      { id: 'freno-03', name: 'Caliper de Freno Hidráulico 4 Pistones', category: 'repuestos', subcategory: 'frenos', imageUrl: '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.08 (3).jpeg', path: '/repuestos/frenos' },
      { id: 'freno-04', name: 'Bomba de Freno Delantera Radial', category: 'repuestos', subcategory: 'frenos', imageUrl: '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.08.jpeg', path: '/repuestos/frenos' },
      { id: 'freno-05', name: 'Flexible de Freno Blindado Acero', category: 'repuestos', subcategory: 'frenos', imageUrl: '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.09 (1).jpeg', path: '/repuestos/frenos' },
      { id: 'freno-06', name: 'Zapatas de Freno Trasero Tambor', category: 'repuestos', subcategory: 'frenos', imageUrl: '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.09 (2).jpeg', path: '/repuestos/frenos' },
      { id: 'freno-07', name: 'Liquido de Frenos DOT 5.1 Competicion', category: 'repuestos', subcategory: 'frenos', imageUrl: '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.09 (3).jpeg', path: '/repuestos/frenos' },
      { id: 'freno-08', name: 'Kit Reparacion Bomba de Freno', category: 'repuestos', subcategory: 'frenos', imageUrl: '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.09 (4).jpeg', path: '/repuestos/frenos' },
      { id: 'freno-09', name: 'Sensor Luz de Freno Trasero', category: 'repuestos', subcategory: 'frenos', imageUrl: '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.09 (5).jpeg', path: '/repuestos/frenos' },
      { id: 'freno-10', name: 'Pernos de Fijación Disco Freno Titanium', category: 'repuestos', subcategory: 'frenos', imageUrl: '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.09 (6).jpeg', path: '/repuestos/frenos' },
      { id: 'freno-11', name: 'Manilla de Freno Retráctil CNC', category: 'repuestos', subcategory: 'frenos', imageUrl: '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.09.jpeg', path: '/repuestos/frenos' },
      { id: 'freno-12', name: 'Deposito Aceite Freno Rizoma', category: 'repuestos', subcategory: 'frenos', imageUrl: '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.10 (1).jpeg', path: '/repuestos/frenos' },
      { id: 'freno-13', name: 'Disco de Freno Flotante 320mm', category: 'repuestos', subcategory: 'frenos', imageUrl: '/assets/Repuestos/Frenos/WhatsApp Image 2026-10-29 at 10.05.10.jpeg', path: '/repuestos/frenos' },

      // Focos Traseros (10 items)
      { id: 'foco-trasero-01', name: 'Foco Trasero LED Secuencial Pro', category: 'repuestos', subcategory: 'focos-traseros', imageUrl: '/assets/Repuestos/Focos Traseros/WhatsApp Image 2026-10-29 at 10.14.46.jpeg', path: '/repuestos/focos-traseros' },
      { id: 'foco-trasero-02', name: 'Mica Foco Trasero Ahumada', category: 'repuestos', subcategory: 'focos-traseros', imageUrl: '/assets/Repuestos/Focos Traseros/WhatsApp Image 2026-10-29 at 10.14.47 (1).jpeg', path: '/repuestos/focos-traseros' },
      { id: 'foco-trasero-03', name: 'Stop Trasero Universal con Patente', category: 'repuestos', subcategory: 'focos-traseros', imageUrl: '/assets/Repuestos/Focos Traseros/WhatsApp Image 2026-10-29 at 10.14.47 (2).jpeg', path: '/repuestos/focos-traseros' },
      { id: 'foco-trasero-04', name: 'Foco Trasero Dual LED Matrix', category: 'repuestos', subcategory: 'focos-traseros', imageUrl: '/assets/Repuestos/Focos Traseros/WhatsApp Image 2026-10-29 at 10.14.47 (3).jpeg', path: '/repuestos/focos-traseros' },
      { id: 'foco-trasero-05', name: 'Luz de Freno LED para Maleta', category: 'repuestos', subcategory: 'focos-traseros', imageUrl: '/assets/Repuestos/Focos Traseros/WhatsApp Image 2026-10-29 at 10.14.47 (4).jpeg', path: '/repuestos/focos-traseros' },
      { id: 'foco-trasero-06', name: 'Conjunto Óptico Trasero Original', category: 'repuestos', subcategory: 'focos-traseros', imageUrl: '/assets/Repuestos/Focos Traseros/WhatsApp Image 2026-10-29 at 10.14.47 (5).jpeg', path: '/repuestos/focos-traseros' },
      { id: 'foco-trasero-07', name: 'Foco Stop Led Redondo Custom', category: 'repuestos', subcategory: 'focos-traseros', imageUrl: '/assets/Repuestos/Focos Traseros/WhatsApp Image 2026-10-29 at 10.14.47.jpeg', path: '/repuestos/focos-traseros' },
      { id: 'foco-trasero-08', name: 'Bombilla LED Freno T20 Roja', category: 'repuestos', subcategory: 'focos-traseros', imageUrl: '/assets/Repuestos/Focos Traseros/WhatsApp Image 2026-10-29 at 10.14.48 (1).jpeg', path: '/repuestos/focos-traseros' },
      { id: 'foco-trasero-09', name: 'Base Porta Patente con Foco LED', category: 'repuestos', subcategory: 'focos-traseros', imageUrl: '/assets/Repuestos/Focos Traseros/WhatsApp Image 2026-10-29 at 10.14.48 (2).jpeg', path: '/repuestos/focos-traseros' },
      { id: 'foco-trasero-10', name: 'Foco Trasero Clásico Estilo Cafe Racer', category: 'repuestos', subcategory: 'focos-traseros', imageUrl: '/assets/Repuestos/Focos Traseros/WhatsApp Image 2026-10-29 at 10.14.48.jpeg', path: '/repuestos/focos-traseros' },

      // Focos Delanteros (12 items)
      { id: 'foco-del-01', name: 'Foco Delantero LED H4 Pro', category: 'repuestos', subcategory: 'focos-delanteros', imageUrl: '/assets/Repuestos/Focos Delanteros/WhatsApp Image 2026-10-29 at 10.15.10 (1).jpeg', path: '/repuestos/focos-delanteros' },
      { id: 'foco-del-02', name: 'Optico Delantero Dual Sport', category: 'repuestos', subcategory: 'focos-delanteros', imageUrl: '/assets/Repuestos/Focos Delanteros/WhatsApp Image 2026-10-29 at 10.15.10 (2).jpeg', path: '/repuestos/focos-delanteros' },
      { id: 'foco-del-03', name: 'Foco Auxiliar LED Lupa 40W', category: 'repuestos', subcategory: 'focos-delanteros', imageUrl: '/assets/Repuestos/Focos Delanteros/WhatsApp Image 2026-10-29 at 10.15.10 (3).jpeg', path: '/repuestos/focos-delanteros' },
      { id: 'foco-del-04', name: 'Careta Frontal con Foco LED Enduro', category: 'repuestos', subcategory: 'focos-delanteros', imageUrl: '/assets/Repuestos/Focos Delanteros/WhatsApp Image 2026-10-29 at 10.15.10.jpeg', path: '/repuestos/focos-delanteros' },
      { id: 'foco-del-05', name: 'Foco Delantero Redondo Estilo Vintage', category: 'repuestos', subcategory: 'focos-delanteros', imageUrl: '/assets/Repuestos/Focos Delanteros/WhatsApp Image 2026-10-29 at 10.15.11 (1).jpeg', path: '/repuestos/focos-delanteros' },
      { id: 'foco-del-06', name: 'Bombilla Xenon H7 Alta Potencia', category: 'repuestos', subcategory: 'focos-delanteros', imageUrl: '/assets/Repuestos/Focos Delanteros/WhatsApp Image 2026-10-29 at 10.15.11 (2).jpeg', path: '/repuestos/focos-delanteros' },
      { id: 'foco-del-07', name: 'Foco Frontal Proyector con DRL', category: 'repuestos', subcategory: 'focos-delanteros', imageUrl: '/assets/Repuestos/Focos Delanteros/WhatsApp Image 2026-10-29 at 10.15.11 (3).jpeg', path: '/repuestos/focos-delanteros' },
      { id: 'foco-del-08', name: 'Mica Protectora Foco Delantero', category: 'repuestos', subcategory: 'focos-delanteros', imageUrl: '/assets/Repuestos/Focos Delanteros/WhatsApp Image 2026-10-29 at 10.15.11 (4).jpeg', path: '/repuestos/focos-delanteros' },
      { id: 'foco-del-09', name: 'Kit conversion LED H4 6000K', category: 'repuestos', subcategory: 'focos-delanteros', imageUrl: '/assets/Repuestos/Focos Delanteros/WhatsApp Image 2026-10-29 at 10.15.11 (5).jpeg', path: '/repuestos/focos-delanteros' },
      { id: 'foco-del-10', name: 'Faro Delantero Rectangular LED', category: 'repuestos', subcategory: 'focos-delanteros', imageUrl: '/assets/Repuestos/Focos Delanteros/WhatsApp Image 2026-10-29 at 10.15.11 (6).jpeg', path: '/repuestos/focos-delanteros' },
      { id: 'foco-del-11', name: 'Foco Delantero Universal Naked', category: 'repuestos', subcategory: 'focos-delanteros', imageUrl: '/assets/Repuestos/Focos Delanteros/WhatsApp Image 2026-10-29 at 10.15.11.jpeg', path: '/repuestos/focos-delanteros' },
      { id: 'foco-del-12', name: 'Óptica Delantera Completa Original', category: 'repuestos', subcategory: 'focos-delanteros', imageUrl: '/assets/Repuestos/Focos Delanteros/WhatsApp Image 2026-10-29 at 10.15.12.jpeg', path: '/repuestos/focos-delanteros' },

      // Empaquetaduras (12 items)
      { id: 'emp-01', name: 'Juego Empaquetaduras Motor Completo', category: 'repuestos', subcategory: 'empaquetaduras', imageUrl: '/assets/Motor/Empaquetaduras/WhatsApp Image 2026-10-29 at 13.01.11 (1).jpeg', path: '/repuestos/empaquetaduras' },
      { id: 'emp-02', name: 'Empaquetadura Tapa Embrague', category: 'repuestos', subcategory: 'empaquetaduras', imageUrl: '/assets/Motor/Empaquetaduras/WhatsApp Image 2026-10-29 at 13.01.11 (2).jpeg', path: '/repuestos/empaquetaduras' },
      { id: 'emp-03', name: 'Empaquetadura Culata Reforzada Asbesto', category: 'repuestos', subcategory: 'empaquetaduras', imageUrl: '/assets/Motor/Empaquetaduras/WhatsApp Image 2026-10-29 at 13.01.11 (3).jpeg', path: '/repuestos/empaquetaduras' },
      { id: 'emp-04', name: 'Empaquetadura Cilindro Base 0.5mm', category: 'repuestos', subcategory: 'empaquetaduras', imageUrl: '/assets/Motor/Empaquetaduras/WhatsApp Image 2026-10-29 at 13.01.11 (4).jpeg', path: '/repuestos/empaquetaduras' },
      { id: 'emp-05', name: 'Empaquetadura Tapa Valvulas', category: 'repuestos', subcategory: 'empaquetaduras', imageUrl: '/assets/Motor/Empaquetaduras/WhatsApp Image 2026-10-29 at 13.01.11 (5).jpeg', path: '/repuestos/empaquetaduras' },
      { id: 'emp-06', name: 'Junta Carter de Aceite', category: 'repuestos', subcategory: 'empaquetaduras', imageUrl: '/assets/Motor/Empaquetaduras/WhatsApp Image 2026-10-29 at 13.01.11.jpeg', path: '/repuestos/empaquetaduras' },
      { id: 'emp-07', name: 'Empaquetadura Escape Tubo Salida', category: 'repuestos', subcategory: 'empaquetaduras', imageUrl: '/assets/Motor/Empaquetaduras/WhatsApp Image 2026-10-29 at 13.01.12 (1).jpeg', path: '/repuestos/empaquetaduras' },
      { id: 'emp-08', name: 'Junta Tensor de Cadena Distribucion', category: 'repuestos', subcategory: 'empaquetaduras', imageUrl: '/assets/Motor/Empaquetaduras/WhatsApp Image 2026-10-29 at 13.01.12 (2).jpeg', path: '/repuestos/empaquetaduras' },
      { id: 'emp-09', name: 'Empaquetadura Bomba de Agua', category: 'repuestos', subcategory: 'empaquetaduras', imageUrl: '/assets/Motor/Empaquetaduras/WhatsApp Image 2026-10-29 at 13.01.12 (3).jpeg', path: '/repuestos/empaquetaduras' },
      { id: 'emp-10', name: 'Retenes y Sellos Motor Set', category: 'repuestos', subcategory: 'empaquetaduras', imageUrl: '/assets/Motor/Empaquetaduras/WhatsApp Image 2026-10-29 at 13.01.12 (4).jpeg', path: '/repuestos/empaquetaduras' },
      { id: 'emp-11', name: 'Empaquetadura Multiple de Admision', category: 'repuestos', subcategory: 'empaquetaduras', imageUrl: '/assets/Motor/Empaquetaduras/WhatsApp Image 2026-10-29 at 13.01.12 (5).jpeg', path: '/repuestos/empaquetaduras' },
      { id: 'emp-12', name: 'Kit Juntas de Motor Alta Temperatura', category: 'repuestos', subcategory: 'empaquetaduras', imageUrl: '/assets/Motor/Empaquetaduras/WhatsApp Image 2026-10-29 at 13.01.12.jpeg', path: '/repuestos/empaquetaduras' },

      // Cercha de Partida (6 items)
      { id: 'cercha-01', name: 'Cercha de Partida Principal 45 Dientes', category: 'repuestos', subcategory: 'cercha-partida', imageUrl: '/assets/Motor/Cerchas de Partida/WhatsApp Image 2026-10-28 at 16.22.09 (1).jpeg', path: '/repuestos/cercha-partida' },
      { id: 'cercha-02', name: 'Corona de Arranque Reforzada', category: 'repuestos', subcategory: 'cercha-partida', imageUrl: '/assets/Motor/Cerchas de Partida/WhatsApp Image 2026-10-28 at 16.22.09 (2).jpeg', path: '/repuestos/cercha-partida' },
      { id: 'cercha-03', name: 'Piñón y Cercha de Encendido', category: 'repuestos', subcategory: 'cercha-partida', imageUrl: '/assets/Motor/Cerchas de Partida/WhatsApp Image 2026-10-28 at 16.22.09.jpeg', path: '/repuestos/cercha-partida' },
      { id: 'cercha-04', name: 'Bendix de Arranque con Cercha', category: 'repuestos', subcategory: 'cercha-partida', imageUrl: '/assets/Motor/Cerchas de Partida/WhatsApp Image 2026-10-28 at 16.22.10 (1).jpeg', path: '/repuestos/cercha-partida' },
      { id: 'cercha-05', name: 'Cercha de Partida Competición Acero Forjado', category: 'repuestos', subcategory: 'cercha-partida', imageUrl: '/assets/Motor/Cerchas de Partida/WhatsApp Image 2026-10-28 at 16.22.10 (2).jpeg', path: '/repuestos/cercha-partida' },
      { id: 'cercha-06', name: 'Kit Motor de Arranque y Cercha', category: 'repuestos', subcategory: 'cercha-partida', imageUrl: '/assets/Motor/Cerchas de Partida/WhatsApp Image 2026-10-28 at 16.22.10.jpeg', path: '/repuestos/cercha-partida' },

      // Bujias (10 items)
      { id: 'bujia-01', name: 'Bujia Iridio Racing Pro', category: 'repuestos', subcategory: 'bujias', imageUrl: '/assets/Motor/Bujia/WhatsApp Image 2026-10-28 at 16.19.17 (1).jpeg', path: '/repuestos/bujias' },
      { id: 'bujia-02', name: 'Bujia Electrodo Platino NGK', category: 'repuestos', subcategory: 'bujias', imageUrl: '/assets/Motor/Bujia/WhatsApp Image 2026-10-28 at 16.19.17.jpeg', path: '/repuestos/bujias' },
      { id: 'bujia-03', name: 'Bujia Convencional Alta Temperatura', category: 'repuestos', subcategory: 'bujias', imageUrl: '/assets/Motor/Bujia/WhatsApp Image 2026-10-28 at 16.19.18 (1).jpeg', path: '/repuestos/bujias' },
      { id: 'bujia-04', name: 'Bujia Multielectrodo Competicion', category: 'repuestos', subcategory: 'bujias', imageUrl: '/assets/Motor/Bujia/WhatsApp Image 2026-10-28 at 16.19.18 (2).jpeg', path: '/repuestos/bujias' },
      { id: 'bujia-05', name: 'Bujia de Encendido Reforzada', category: 'repuestos', subcategory: 'bujias', imageUrl: '/assets/Motor/Bujia/WhatsApp Image 2026-10-28 at 16.19.18 (3).jpeg', path: '/repuestos/bujias' },
      { id: 'bujia-06', name: 'Bujia Caliente para Enduro', category: 'repuestos', subcategory: 'bujias', imageUrl: '/assets/Motor/Bujia/WhatsApp Image 2026-10-28 at 16.19.18.jpeg', path: '/repuestos/bujias' },
      { id: 'bujia-07', name: 'Bujia Fria Alta Cilindrada', category: 'repuestos', subcategory: 'bujias', imageUrl: '/assets/Motor/Bujia/WhatsApp Image 2026-10-28 at 16.19.19 (1).jpeg', path: '/repuestos/bujias' },
      { id: 'bujia-08', name: 'Bujia de Chispa Directa', category: 'repuestos', subcategory: 'bujias', imageUrl: '/assets/Motor/Bujia/WhatsApp Image 2026-10-28 at 16.19.19 (2).jpeg', path: '/repuestos/bujias' },
      { id: 'bujia-09', name: 'Bujia Standard Moto 150cc', category: 'repuestos', subcategory: 'bujias', imageUrl: '/assets/Motor/Bujia/WhatsApp Image 2026-10-28 at 16.19.19.jpeg', path: '/repuestos/bujias' },
      { id: 'bujia-10', name: 'Bujia Racing Competition Platinum', category: 'repuestos', subcategory: 'bujias', imageUrl: '/assets/Motor/Bujia/WhatsApp Image 2026-10-28 at 16.19.20.jpeg', path: '/repuestos/bujias' },

      // Baterias (7 items)
      { id: 'bateria-01', name: 'Bateria Libre de Mantenimiento YTX7A-BS 12V', category: 'repuestos', subcategory: 'baterias', imageUrl: '/assets/Motor/Baterias/WhatsApp Image 2026-10-29 at 13.03.01 (1).jpeg', path: '/repuestos/baterias' },
      { id: 'bateria-02', name: 'Bateria AGM Gel 12V 9Ah', category: 'repuestos', subcategory: 'baterias', imageUrl: '/assets/Motor/Baterias/WhatsApp Image 2026-10-29 at 13.03.01 (2).jpeg', path: '/repuestos/baterias' },
      { id: 'bateria-03', name: 'Bateria de Litio Ultraliviana Jump Start', category: 'repuestos', subcategory: 'baterias', imageUrl: '/assets/Motor/Baterias/WhatsApp Image 2026-10-29 at 13.03.01.jpeg', path: '/repuestos/baterias' },
      { id: 'bateria-04', name: 'Bateria Convencional con Ácido 12V 7Ah', category: 'repuestos', subcategory: 'baterias', imageUrl: '/assets/Motor/Baterias/WhatsApp Image 2026-10-29 at 13.03.02 (1).jpeg', path: '/repuestos/baterias' },
      { id: 'bateria-05', name: 'Bateria Sellada Alta Potencia de Arranque', category: 'repuestos', subcategory: 'baterias', imageUrl: '/assets/Motor/Baterias/WhatsApp Image 2026-10-29 at 13.03.02 (2).jpeg', path: '/repuestos/baterias' },
      { id: 'bateria-06', name: 'Bateria Scooter 12V 4Ah YTZ5S', category: 'repuestos', subcategory: 'baterias', imageUrl: '/assets/Motor/Baterias/WhatsApp Image 2026-10-29 at 13.03.02 (2).jpeg', path: '/repuestos/baterias' },
      { id: 'bateria-07', name: 'Bateria de Ciclo Profundo Off-Road 12V', category: 'repuestos', subcategory: 'baterias', imageUrl: '/assets/Motor/Baterias/WhatsApp Image 2026-10-29 at 13.03.02.jpeg', path: '/repuestos/baterias' },
    ],
  },

  lubricantes: {
    items: [
      // Aceites de Motor (7 productos)
      { id: 'lubricantes-001', name: 'Aceite de Motor 10W-40 Full Syn 4L', category: 'lubricantes', subcategory: 'aceites', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.35.jpeg', path: '/lubricantes/aceites' },
      { id: 'lubricantes-002', name: 'Aceite de Motor 15W-50 Racing Premium', category: 'lubricantes', subcategory: 'aceites', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.40.jpeg', path: '/lubricantes/aceites' },
      { id: 'lubricantes-003', name: 'Aceite de Motor 20W-50 V-Twin 5L', category: 'lubricantes', subcategory: 'aceites', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.36.jpeg', path: '/lubricantes/aceites' },
      { id: 'lubricantes-004', name: 'Filtro de Aceite Hibrido Premium', category: 'lubricantes', subcategory: 'aceites', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.36 (1).jpeg', path: '/lubricantes/aceites' },
      { id: 'lubricantes-005', name: 'Filtro de Aceite Original OEM', category: 'lubricantes', subcategory: 'aceites', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.36 (2).jpeg', path: '/lubricantes/aceites' },
      { id: 'lubricantes-006', name: 'Filtro de Aceite Reutilizable', category: 'lubricantes', subcategory: 'aceites', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.37 (1).jpeg', path: '/lubricantes/aceites' },
      { id: 'lubricantes-007', name: 'Filtro de Aceite de Alta Eficiencia', category: 'lubricantes', subcategory: 'aceites', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.38 (1).jpeg', path: '/lubricantes/aceites' },

      // Liquidos de Frenos (6 productos)
      { id: 'lubricantes-008', name: 'Liquidos de Frenos DOT 4 Transparente', category: 'lubricantes', subcategory: 'liquidos', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.36.jpeg', path: '/lubricantes/liquidos' },
      { id: 'lubricantes-009', name: 'Liquidos de Frenos DOT 5.1 Perfomance', category: 'lubricantes', subcategory: 'liquidos', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.36 (1).jpeg', path: '/lubricantes/liquidos' },
      { id: 'lubricantes-010', name: 'Liquido de Frenos DOT 6 Racing', category: 'lubricantes', subcategory: 'liquidos', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.36 (2).jpeg', path: '/lubricantes/liquidos' },
      { id: 'lubricantes-011', name: 'Liquido de Frenos DOT 5.1 4L', category: 'lubricantes', subcategory: 'liquidos', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.37.jpeg', path: '/lubricantes/liquidos' },
      { id: 'lubricantes-012', name: 'Densa Sella Fugas de Freno', category: 'lubricantes', subcategory: 'liquidos', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.37 (1).jpeg', path: '/lubricantes/liquidos' },
      { id: 'lubricantes-013', name: 'Liquido Frenos Tipo 2 1L', category: 'lubricantes', subcategory: 'liquidos', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.38.jpeg', path: '/lubricantes/liquidos' },

      // Refrigerantes (7 productos)
      { id: 'lubricantes-014', name: 'Refrigerante G13 50:50 2L', category: 'lubricantes', subcategory: 'refrigerantes', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.39.jpeg', path: '/lubricantes/refrigerantes' },
      { id: 'lubricantes-015', name: 'Refrigerante G12 + inhibidor', category: 'lubricantes', subcategory: 'refrigerantes', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.39 (1).jpeg', path: '/lubricantes/refrigerantes' },
      { id: 'lubricantes-016', name: 'Refrigerante Ethyl-Guard 1L', category: 'lubricantes', subcategory: 'refrigerantes', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.39 (2).jpeg', path: '/lubricantes/refrigerantes' },
      { id: 'lubricantes-017', name: 'Refrigerante Original OEM 3L', category: 'lubricantes', subcategory: 'refrigerantes', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.40 (1).jpeg', path: '/lubricantes/refrigerantes' },
      { id: 'lubricantes-018', name: 'Solución Antigel Etimil', category: 'lubricantes', subcategory: 'refrigerantes', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.40 (2).jpeg', path: '/lubricantes/refrigerantes' },
      { id: 'lubricantes-019', name: 'Refrigerante PreMezcla 1.5L', category: 'lubricantes', subcategory: 'refrigerantes', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.40 (3).jpeg', path: '/lubricantes/refrigerantes' },
      { id: 'lubricantes-020', name: 'Refrigerante Etanol-Protector 2L', category: 'lubricantes', subcategory: 'refrigerantes', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.41.jpeg', path: '/lubricantes/refrigerantes' },

      // Grasas (5 productos)
      { id: 'lubricantes-021', name: 'Grasa Lithium 3-in-1 200g', category: 'lubricantes', subcategory: 'grasas', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-29 at 09.57.04.jpeg', path: '/lubricantes/grasas' },
      { id: 'lubricantes-022', name: 'Grasa Multipropósito MX-5 100g', category: 'lubricantes', subcategory: 'grasas', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-29 at 09.57.05.jpeg', path: '/lubricantes/grasas' },
      { id: 'lubricantes-023', name: 'Grasa Cerámica Engine 50g', category: 'lubricantes', subcategory: 'grasas', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-29 at 09.57.05 (1).jpeg', path: '/lubricantes/grasas' },
      { id: 'lubricantes-024', name: 'Grasa WD-40 Especial Motor', category: 'lubricantes', subcategory: 'grasas', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-29 at 09.57.05 (2).jpeg', path: '/lubricantes/grasas' },
      { id: 'lubricantes-025', name: 'Grasa de Molinillo 100g', category: 'lubricantes', subcategory: 'grasas', imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-29 at 09.57.05 (3).jpeg', path: '/lubricantes/grasas' },
    ]
  },

  accesorios: {
    items: [
      // Maletas (17 productos)
      { id: 'maleta-001', name: 'Maleta Lateral Perforada Negra', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.46.jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-002', name: 'Maleta Lateral Perforada Gris', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.46 (1).jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-003', name: 'Maleta Top Case Negro Brillante', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.46 (2).jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-004', name: 'Maleta Gómbola 19L Negra', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.47.jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-005', name: 'Maleta Gómbola 19L Roja', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.47 (1).jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-006', name: 'Maleta Lateral 36L Gris', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.47 (2).jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-007', name: 'Maleta Lateral 36L Negro', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.47 (3).jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-008', name: 'Kit Rieles para Maleta Lateral', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.48.jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-009', name: 'Kit Rieles para Top Case', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.48 (1).jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-010', name: 'Soporte Batería para Maletas', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.48 (2).jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-011', name: 'Cableado Kit Completo Maletas', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.48 (3).jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-012', name: 'Soporte Iluminación LED Maleta', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.49.jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-013', name: 'Filtro Posavasos para Maleta', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.49 (1).jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-014', name: 'Porta Documentos para Top Case', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.26.49 (1).jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-015', name: 'Canguro para Maleta Lateral', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.28.25.jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-016', name: 'Cierre Manual Kit para Maleta', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.28.25 (1).jpeg', path: '/accesorios/maletas' },
      { id: 'maleta-017', name: 'Cierre Automático Kit Top Case', category: 'accesorios', subcategory: 'maletas', imageUrl: '/assets/Accesorios/Maletas/WhatsApp Image 2026-10-28 at 16.28.25 (2).jpeg', path: '/accesorios/maletas' },

      // Cascos (15 productos)
      { id: 'casco-001', name: 'Casco Full Face Shoei GTmax Air', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.31.jpeg', path: '/accesorios/cascos' },
      { id: 'casco-002', name: 'Casco Full Face Arai RX-7V', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.32.jpeg', path: '/accesorios/cascos' },
      { id: 'casco-003', name: 'Casco Full Face AGV Pista R1', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.32 (1).jpeg', path: '/accesorios/cascos' },
      { id: 'casco-004', name: 'Casco Dual Purpose Shoei RF-1200', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.32 (2).jpeg', path: '/accesorios/cascos' },
      { id: 'casco-005', name: 'Casco Full Face Icon Airflite', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.32 (3).jpeg', path: '/accesorios/cascos' },
      { id: 'casco-006', name: 'Casco Open Face Shoei Qwest', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.33.jpeg', path: '/accesorios/cascos' },
      { id: 'casco-007', name: 'Casco Open Face HJC CL-Max II', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.33 (1).jpeg', path: '/accesorios/cascos' },
      { id: 'casco-008', name: 'Casco Full Face Shark RIDIUS', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.33 (2).jpeg', path: '/accesorios/cascos' },
      { id: 'casco-009', name: 'Casco Enduro Airoh GP-MC', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.33 (3).jpeg', path: '/accesorios/cascos' },
      { id: 'casco-010', name: 'Casco Dual Sport Bell MX-90', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.33 (4).jpeg', path: '/accesorios/cascos' },
      { id: 'casco-011', name: 'Casco Open Face LS2 FF326 EVO', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.34.jpeg', path: '/accesorios/cascos' },
      { id: 'casco-012', name: 'Casco Full Face Nolan N87', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.34 (1).jpeg', path: '/accesorios/cascos' },
      { id: 'casco-013', name: 'Casco Open Face Schuberth C3 Pro', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.34 (2).jpeg', path: '/accesorios/cascos' },
      { id: 'casco-014', name: 'Casco Full Face Scorpion EX-T 750', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.34 (3).jpeg', path: '/accesorios/cascos' },
      { id: 'casco-015', name: 'Casco Tándem Kymco KM-120', category: 'accesorios', subcategory: 'cascos', imageUrl: '/assets/Accesorios/Cascos/WhatsApp Image 2026-10-29 at 10.02.34 (4).jpeg', path: '/accesorios/cascos' },

      // Otros (20 productos)
      { id: 'otro-001', name: 'Guantes de Cuero 12mm Clásicos', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.26.jpeg', path: '/accesorios/otros' },
      { id: 'otro-002', name: 'Protector de Asfalto Antideslizante', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.27.jpeg', path: '/accesorios/otros' },
      { id: 'otro-003', name: 'Guantes de Cuero Tactico', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.26 (1).jpeg', path: '/accesorios/otros' },
      { id: 'otro-004', name: 'Guantes de Cuero Racing', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.26 (2).jpeg', path: '/accesorios/otros' },
      { id: 'otro-005', name: 'Protector de Asfalto Sport', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.27 (1).jpeg', path: '/accesorios/otros' },
      { id: 'otro-006', name: 'Protector de Asfalto Enduro', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.27 (2).jpeg', path: '/accesorios/otros' },
      { id: 'otro-007', name: 'Protector de Asfalto Dual', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.27 (3).jpeg', path: '/accesorios/otros' },
      { id: 'otro-008', name: 'Soporte Parabrisas Moto', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.28.jpeg', path: '/accesorios/otros' },
      { id: 'otro-009', name: 'Soporte Parallel Laws', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.28 (1).jpeg', path: '/accesorios/otros' },
      { id: 'otro-010', name: 'Soporte de Luces LED Cabeza', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.28 (2).jpeg', path: '/accesorios/otros' },
      { id: 'otro-011', name: 'Guantes de Protección Off-Road', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.29.jpeg', path: '/accesorios/otros' },
      { id: 'otro-012', name: 'Guantes de Cuero Racing Pro', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.29 (1).jpeg', path: '/accesorios/otros' },
      { id: 'otro-013', name: 'Protector de Asfalto Técnico', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.29 (2).jpeg', path: '/accesorios/otros' },
      { id: 'otro-014', name: 'Guantes de Racer', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-28 at 16.28.29 (3).jpeg', path: '/accesorios/otros' },
      { id: 'otro-015', name: 'Kit de Cableado Moto', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-29 at 09.57.54.jpeg', path: '/accesorios/otros' },
      { id: 'otro-016', name: 'PortaEquipajes para Top Case', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-29 at 09.57.54 (1).jpeg', path: '/accesorios/otros' },
      { id: 'otro-017', name: 'Iluminación LED Interior', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-29 at 09.57.54 (2).jpeg', path: '/accesorios/otros' },
      { id: 'otro-018', name: 'Cables de Batería', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-29 at 09.57.55.jpeg', path: '/accesorios/otros' },
      { id: 'otro-019', name: 'Cargador de Batería', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-29 at 09.57.55 (1).jpeg', path: '/accesorios/otros' },
      { id: 'otro-020', name: 'Multitool de Moto', category: 'accesorios', subcategory: 'otros', imageUrl: '/assets/Accesorios/WhatsApp Image 2026-10-29 at 09.57.55 (2).jpeg', path: '/accesorios/otros' },
    ],
  },
};

export function getCatalogItems(category: CatalogCategory): CatalogItem[] {
  const data = CATALOG_DATA[category];
  if (!data) {
    return [];
  }
  return data.items;
}