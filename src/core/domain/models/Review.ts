/**
 * Domain Model: Review
 * Customer and racing engineering pilot reviews.
 */

export interface Review {
  id: string;
  authorName: string;
  role: string;
  teamOrWorkshop: string;
  vehicleModel: string;
  rating: number;
  date: string;
  verifiedBuyer: boolean;
  content: string;
  performanceDelta: string;
  avatarInitials: string;
  productMentioned: string;
}

export const INITIAL_REVIEWS: Review[] = [
  {
    id: 'rev-01',
    authorName: 'Marcos Del Río',
    role: 'Jefe de Mecánicos',
    teamOrWorkshop: 'Torque Racing Lab (Madrid)',
    vehicleModel: 'KTM 890 Duke R (2024)',
    rating: 5,
    date: '14 Octubre 2026',
    verifiedBuyer: true,
    content: 'Cambiamos a la batería Quick Starter y las bujías Sovkó antes de la fecha final del Campeonato de SuperSport. Cero caídas de tensión en parrilla de salida y una respuesta inmediata de gas en curva 3. La calidad de mecanizado supera los estándares OEM.',
    performanceDelta: '+3.4 HP en banco Dyno y arranque instantáneo a 4°C',
    avatarInitials: 'MR',
    productMentioned: 'Batería Quick Starter & Bujías Sovkó',
  },
  {
    id: 'rev-02',
    authorName: 'Carlos Santillana',
    role: 'Piloto Federado & Monitor de Tandas',
    teamOrWorkshop: 'Apex Track Academy (Navarra)',
    vehicleModel: 'Yamaha YZF-R6 Track Spec',
    rating: 5,
    date: '28 Septiembre 2026',
    verifiedBuyer: true,
    content: 'La cadena X-Ring Gold Alloy lleva 14 tandas consecutivas a ritmo de vuelta rápida sin apenas requerir tensado. La retención de grasa en los eslabones cuádruples es impecable incluso rodando a más de 250 km/h en la recta principal.',
    performanceDelta: 'Fricción reducida en 50% y holgura constante en 1.200 km de circuito',
    avatarInitials: 'CS',
    productMentioned: 'Cadena X-Ring Gold Alloy 525',
  },
  {
    id: 'rev-03',
    authorName: 'Elena Varela',
    role: 'Ingeniera de Adquisición de Datos',
    teamOrWorkshop: 'Varela Performance Moto',
    vehicleModel: 'Honda CBR1000RR-R Fireblade',
    rating: 5,
    date: '02 Octubre 2026',
    verifiedBuyer: true,
    content: 'El filtro de aceite Ultra-Flow mantuvo la presión de lubricación estable en 62 PSI durante todo el stint de resistencia de 4 horas. Al desarmar la muestra de aceite, la turbidez de partículas metálicas fue prácticamente nula.',
    performanceDelta: 'Presión de aceite 100% estable en régimen continuo >13.500 RPM',
    avatarInitials: 'EV',
    productMentioned: 'Filtro de Aceite Ultra-Flow High Density',
  },
];
