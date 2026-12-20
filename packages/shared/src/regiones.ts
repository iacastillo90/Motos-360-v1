/** Regiones de Chile (despacho y dirección tributaria). Módulo aparte para que pedidos.ts y factura.ts no se importen en círculo. */
export const REGIONES_CHILE = [
  'Arica y Parinacota', 'Tarapacá', 'Antofagasta', 'Atacama', 'Coquimbo', 'Valparaíso', 'Metropolitana de Santiago',
  "Libertador General Bernardo O'Higgins", 'Maule', 'Ñuble', 'Biobío', 'La Araucanía', 'Los Ríos', 'Los Lagos',
  'Aysén del General Carlos Ibáñez del Campo', 'Magallanes y de la Antártica Chilena',
] as const;
export type RegionChile = (typeof REGIONES_CHILE)[number];
