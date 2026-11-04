/**
 * Domain Model: Product
 * Represents high-performance automotive and motorcycle racing components.
 */

export type ProductCategory = 'battery' | 'filter' | 'chain' | 'spark-plug' | 'all';

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  subtitle: string;
  category: 'battery' | 'filter' | 'chain' | 'spark-plug';
  price: number;
  originalPrice?: number;
  rating: number;
  reviewsCount: number;
  inStock: boolean;
  leadTime: string;
  tag?: string;
  description: string;
  longDescription: string;
  specs: ProductSpec[];
  compatibility: string[];
  imageUrl?: string;
  badgeLabel?: string;
  features: string[];
  warranty: string;
}

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prod-quick-starter-ytx7a',
    sku: 'QS-YTX7A-BS',
    name: 'Batería Quick Starter Motoring',
    subtitle: 'YTX7A-BS · 12V 7Ah Racing AGM High-Crank',
    category: 'battery',
    price: 95900,
    originalPrice: 115900,
    rating: 4.9,
    reviewsCount: 142,
    inStock: true,
    leadTime: 'Envío Inmediato 24h',
    tag: 'Bestseller Pista',
    imageUrl: '/assets/Motor/Baterias/WhatsApp Image 2026-10-29 at 13.03.01.jpeg',
    description: 'Batería de arranque de alta descarga de tecnología AGM sellada. Máxima potencia de giro inmediato incluso en condiciones térmicas extremas.',
    longDescription: 'Diseñada con tecnología de microfibra de vidrio absorbente (AGM) y aleación plomo-calcio reforzada con nano-carbono. Proporciona una corriente de arranque en frío (CCA) de 180A con resistencia superior a vibraciones de alta frecuencia típicas en motos deportivas de altas revoluciones.',
    specs: [
      { label: 'Voltaje / Capacidad', value: '12V / 7.0 Ah (10 HR)' },
      { label: 'Arranque en Frío (CCA)', value: '180 Amperios' },
      { label: 'Tecnología', value: 'AGM VRLA 100% Sellada y Libre de Mantenimiento' },
      { label: 'Resistencia Vibración', value: 'Grado Competición 20G' },
      { label: 'Dimensiones', value: '150 x 87 x 94 mm' },
      { label: 'Peso', value: '2.65 kg' },
    ],
    compatibility: [
      'KTM Duke 390 / 690 / 890 / 1290 Super Duke',
      'Yamaha MT-07 / MT-09 / YZF-R6',
      'Kawasaki Ninja 400 / 650 / ZX-6R',
      'Honda CB650R / CBR600RR / CBR1000RR',
      'Suzuki GSX-R600 / GSX-S750',
    ],
    badgeLabel: 'MÁXIMA POTENCIA',
    features: [
      'Activada de fábrica con sellado hermético permanente',
      'Baja tasa de autodescarga (< 2% mensual en reposo)',
      'Bornes de cobre macizo con recubrimiento anticorrosión',
      'Apta para montaje en ángulos inclinados hasta 45°',
    ],
    warranty: '2 Años de Garantía Directa de Competición',
  },
  {
    id: 'prod-oil-filter-ultraflow',
    sku: 'AF-MICRO-10',
    name: 'Filtro de Aceite Ultra-Flow High Density',
    subtitle: 'Matriz Sintética Micro-Fibra 10 Micras',
    category: 'filter',
    price: 18500,
    originalPrice: 22900,
    rating: 4.9,
    reviewsCount: 98,
    inStock: true,
    leadTime: 'Envío Inmediato 24h',
    tag: 'Flujo Continuo',
    imageUrl: '/assets/Lubricantes y Fluidos/WhatsApp Image 2026-10-28 at 16.23.35.jpeg',
    description: 'Filtrado de precisión micrométrica con tasa de flujo un 35% superior a filtros OEM, protegiendo cojinetes y levas a más de 14.000 RPM.',
    longDescription: 'Carcasa de acero embutido en frío tratada con recubrimiento térmico disipador en acabado rojo de alta visibilidad. Incorpora válvula de bypass calibrada a 14 PSI con muelle de silicona de grado aeroespacial que previene el estrangulamiento de flujo de lubricante durante el calentamiento matutino.',
    specs: [
      { label: 'Eficiencia de Filtrado', value: '99.4% a 10 micras' },
      { label: 'Capacidad de Flujo', value: '18 GPM a presión nominal' },
      { label: 'Válvula Antirretorno', value: 'Membrana de Silicona Fluorada' },
      { label: 'Presión de Reventón', value: '> 320 PSI' },
      { label: 'Acabado Exterior', value: 'Rojo Carmín Cerámico Disipador' },
    ],
    compatibility: [
      'KTM RC 390 / 790 Adventure / Duke Series',
      'Yamaha YZF-R1 / R6 / MT-10 / Tracer 9',
      'BMW S1000RR / M1000R / F900R',
      'Kawasaki ZX-10R / Z900 / Z650',
      'Ducati Monster 821 / Panigale V2',
    ],
    badgeLabel: 'FLUJO RACING',
    features: [
      'Plisado uniforme con separadores estructurales de nylon',
      'Tuerca hexagonal de 17mm en la base para extracción rápida',
      'Sellado tórico pre-lubricado con resistencia a 260°C',
    ],
    warranty: 'Garantía de Integridad Estructural 1 Año',
  },
  {
    id: 'prod-chain-xring-gold',
    sku: 'XRC-525-GLD',
    name: 'Cadena de Transmisión X-Ring Gold Alloy',
    subtitle: 'Paso 525 · Aleación Níquel-Cromo de 9.800 lbs',
    category: 'chain',
    price: 125000,
    originalPrice: 155000,
    rating: 5.0,
    reviewsCount: 189,
    inStock: true,
    leadTime: 'Envío Inmediato 24h',
    tag: 'Resistencia Extrema',
    imageUrl: '/assets/Repuestos/Neumaticos/WhatsApp Image 2026-10-29 at 10.11.37.jpeg',
    description: 'Cadena reforzada para superbikes con sellos X-Ring de cuatro labios que retienen el lubricante un 40% más tiempo y minimizan la fricción parásita.',
    longDescription: 'Pernos rectificados y templados por inducción de alta frecuencia con recubrimiento de carburo de cromo (CRH). Sus placas exteriores en oro brillante ofrecen máxima resistencia a la corrosión salina y estrés mecánico en aceleraciones bruscas en circuito.',
    specs: [
      { label: 'Paso / Ancho', value: '525 (120 Eslabones)' },
      { label: 'Resistencia a Tracción', value: '9.800 lbs (43.6 kN)' },
      { label: 'Tipo de Sellado', value: 'Quad-Lip X-Ring Low Drag' },
      { label: 'Perno', value: 'Remachado cuádruple de cabeza maciza' },
      { label: 'Acabado', value: 'Placas exteriores doradas / Interiores pavonadas' },
    ],
    compatibility: [
      'KTM Super Duke 1290 / 890 Duke R / 790 Duke',
      'Yamaha MT-09 / Tracer 9 GT / YZF-R7',
      'Honda CBR600RR / CB1000R / Africa Twin',
      'Kawasaki Z900 / Ninja ZX-6R / Versys 1000',
      'Suzuki GSX-R750 / V-Strom 1050',
    ],
    badgeLabel: 'ALTO PAR MOTOR',
    features: [
      'Pre-estirada de fábrica con carga previa calibrada',
      'Retén X-Ring que reduce la pérdida de potencia en un 50% vs O-Ring convencional',
      'Incluye eslabón de remache hueco de seguridad ZJ',
    ],
    warranty: 'Garantía 25.000 km o 2 Años',
  },
  {
    id: 'prod-spark-plug-sovko',
    sku: 'SPK-SOV-299V',
    name: 'Bujías Sovkó Laser Iridium 299V',
    subtitle: 'Electrodo Láser 0.6mm · Rango Térmico Competición',
    category: 'spark-plug',
    price: 32000,
    originalPrice: 38000,
    rating: 4.9,
    reviewsCount: 165,
    inStock: true,
    leadTime: 'Envío Inmediato 24h',
    tag: 'Ignición Láser',
    imageUrl: '/assets/Motor/Bujia/WhatsApp Image 2026-10-28 at 16.19.17.jpeg',
    description: 'Bujía de encendido de punta ultrafina de iridio puro soldado por láser de 360 grados. Asegura chispa estable por encima de las 15.000 RPM.',
    longDescription: 'El electrodo de masa cónico con ranura en V promueve la propagación radial de la llama hacia el centro de la cámara de combustión, mejorando la respuesta del acelerador y eliminando fallos de encendido causados por mezclas ricas a plena apertura.',
    specs: [
      { label: 'Diámetro de Punta', value: '0.6 mm Iridio Puro Soldado Láser' },
      { label: 'Rango Térmico', value: 'Equivalente 9 (Alta Disipación)' },
      { label: 'Núcleo', value: 'Cobre electrolítico de disipación rápida' },
      { label: 'Rosca / Alcance', value: 'M10 x 1.0 / 19.0 mm con junta de sellado triple' },
      { label: 'Resistor', value: '5k Ohm Monolítico Cerámico' },
    ],
    compatibility: [
      'Motos deportivas 250cc a 1200cc (KTM, Yamaha, Honda, Kawasaki, Ducati)',
      'Motores monocilíndricos y bicilíndricos de alta compresión',
      'Configuraciones de mapa de inyección Stage 1 / Stage 2 y escape abierto',
    ],
    badgeLabel: 'CHISPA PRECISA',
    features: [
      'Enchapado de metal trivalente antiadherente y anticorrosión',
      'Encendido instantáneo con menor demanda de voltaje en frío',
      'Aislador de silicato de alúmina puro con 5 costillas antichispa externa',
    ],
    warranty: 'Garantía de Encendido 30.000 km',
  },
];
