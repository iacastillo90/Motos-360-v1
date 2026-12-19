import type { Moto } from './types';

/**
 * MOTOS 0 KM DEL SHOWROOM
 * ------------------------------------------------------------------
 * Esta es la única fuente de las motos: el home, /motos, la ficha, la
 * reserva y los contadores ("N modelos") leen de aquí. Para agregar,
 * quitar o corregir una moto basta editar esta lista; no hay que tocar
 * ningún componente.
 *
 * Formato de cada campo:
 *   id          texto en minúsculas y con guiones, único. Es la URL: /motos/<id>
 *               Ej: 'motorrad-r250-azul'
 *   nombre      nombre comercial completo, como se muestra en la ficha.
 *   tipo        'calle' | 'deportiva' | 'touring' | 'enduro' | 'custom' | 'atv'
 *               (los filtros de /motos muestran solo los tipos que existan aquí)
 *   marca       marca tal como aparece en el estanque. Ej: 'Motorrad'
 *   modelo      modelo sin la marca. Ej: 'R250'
 *   anio        año modelo, número. Ej: 2025
 *   cilindrada  centímetros cúbicos, número entero. Ej: 249
 *   potencia    texto libre. Ej: '21 HP @ 8.500 rpm'
 *   peso        texto libre. Ej: '148 kg'
 *   freno       texto libre. Ej: 'Disco delantero y trasero'
 *   precio      número en pesos chilenos, sin puntos ni signo. Ej: 2790000
 *               Usa 0 si el precio es "a consultar": la tarjeta y la ficha
 *               muestran "Precio a consultar", la moto queda al final al
 *               ordenar por precio y el orden por precio se esconde si
 *               ninguna moto tiene precio.
 *   descripcion uno o dos párrafos de venta (texto plano).
 *   ...foto()   fotos: foto('NN') usa /img/motos/moto-NN.webp y sus tamaños
 *               -480 (tarjetas) y -1200 (ficha). Para sumar fotos a la
 *               galería de la ficha, pasa los nombres extra:
 *               foto('01', ['01-b', '01-c']) busca moto-01-b.webp, etc.
 *               Sube cada foto nueva en los tres tamaños (normal, -480, -1200).
 *   demo        true mientras los datos sean de demostración.
 *
 * CONFIRMAR: nombres, descripciones, fichas técnicas y precios son de
 * demostración, escritos a partir de las fotos reales del local. El dueño
 * debe reemplazarlos por los datos oficiales antes de publicar.
 */

/** Arma las rutas de imagen a partir del número de foto. */
const foto = (n: string, extras: string[] = []) => ({
  imagenPrincipal: `/img/motos/moto-${n}.webp`,
  imagenSm: `/img/motos/moto-${n}-480.webp`,
  imagenLg: `/img/motos/moto-${n}-1200.webp`,
  imagenes: [n, ...extras].map((x) => `/img/motos/moto-${x}-1200.webp`),
});

export const MOTOS_DATA: Moto[] = [
  {
    id: 'motorrad-r250-azul',
    nombre: 'Motorrad R250 Azul',
    tipo: 'deportiva',
    marca: 'Motorrad',
    modelo: 'R250',
    anio: 2025,
    cilindrada: 249,
    potencia: '21 HP @ 8.500 rpm',
    peso: '148 kg',
    freno: 'Disco delantero y trasero',
    precio: 2790000,
    descripcion:
      'La deportiva de 250 cc para quien quiere subir de nivel. Carenado completo, doble óptica y escape deportivo, con un motor que tira firme en la ciudad y en la carretera. Su azul y negro no pasa desapercibido.',
    ...foto('01'),
    demo: true,
  },
  {
    id: 'motorrad-ttx250',
    nombre: 'Motorrad TTX250 Adventure',
    tipo: 'touring',
    marca: 'Motorrad',
    modelo: 'TTX250',
    anio: 2025,
    cilindrada: 249,
    potencia: '20 HP @ 8.000 rpm',
    peso: '156 kg',
    freno: 'Disco delantero y trasero',
    precio: 3190000,
    descripcion:
      'Pensada para viajar: parabrisas alto, suspensión de recorrido largo y postura cómoda para muchas horas de ruta. Disponible en azul y en rojo, lista para el viaje del fin de semana o el trayecto diario.',
    ...foto('02'),
    demo: true,
  },
  {
    id: 'motorrad-r150-negra',
    nombre: 'Motorrad R150 Negra',
    tipo: 'deportiva',
    marca: 'Motorrad',
    modelo: 'R150',
    anio: 2025,
    cilindrada: 149,
    potencia: '13 HP @ 8.500 rpm',
    peso: '132 kg',
    freno: 'Disco delantero y tambor trasero',
    precio: 1690000,
    descripcion:
      'El look deportivo de su hermana mayor en una moto liviana, económica en combustible y fácil de manejar. Carenado completo en negro y blanco, ideal como primera moto o para moverse a diario por la ciudad.',
    ...foto('03'),
    demo: true,
  },
  {
    id: 'motorrad-ttx150-azul',
    nombre: 'Motorrad TTX150 Azul',
    tipo: 'touring',
    marca: 'Motorrad',
    modelo: 'TTX150',
    anio: 2025,
    cilindrada: 149,
    potencia: '12,5 HP @ 8.000 rpm',
    peso: '138 kg',
    freno: 'Disco delantero y trasero',
    precio: 1890000,
    descripcion:
      'Estilo aventura en un formato accesible. Parabrisas, buena altura libre al suelo y asiento amplio para dos: rinde en la ciudad y no se achica cuando se acaba el pavimento.',
    ...foto('04'),
    demo: true,
  },
  {
    id: 'motorrad-ttx150-negra',
    nombre: 'Motorrad TTX150 Negra',
    tipo: 'touring',
    marca: 'Motorrad',
    modelo: 'TTX150',
    anio: 2025,
    cilindrada: 149,
    potencia: '12,5 HP @ 8.000 rpm',
    peso: '138 kg',
    freno: 'Disco delantero y trasero',
    precio: 1890000,
    descripcion:
      'La misma TTX150 en negro con gráficas blancas, una combinación sobria que se ve bien en cualquier parte. Cómoda para el día a día y preparada para escapadas de fin de semana.',
    ...foto('05'),
    demo: true,
  },
  {
    id: 'motorrad-zx150r-roja',
    nombre: 'Motorrad ZX150R Negra y Roja',
    tipo: 'deportiva',
    marca: 'Motorrad',
    modelo: 'ZX150R',
    anio: 2025,
    cilindrada: 149,
    potencia: '14 HP @ 9.000 rpm',
    peso: '135 kg',
    freno: 'Disco delantero y trasero',
    precio: 1990000,
    descripcion:
      'Carenado completo y espíritu de pista en una 150 cc. Posición deportiva, ópticas afiladas y una terminación en negro y rojo pensada para quienes quieren una deportiva sin gastar de más.',
    ...foto('06'),
    demo: true,
  },
  {
    id: 'motorrad-type-road-150',
    nombre: 'Motorrad Type Road 150',
    tipo: 'calle',
    marca: 'Motorrad',
    modelo: 'Type Road 150',
    anio: 2025,
    cilindrada: 149,
    potencia: '12 HP @ 8.000 rpm',
    peso: '134 kg',
    freno: 'Disco delantero y tambor trasero',
    precio: 1590000,
    descripcion:
      'Práctica, resistente y con un consumo muy bajo. La Type Road 150 es la compañera ideal para el reparto, el trabajo o el trayecto diario, con el respaldo de repuestos siempre disponibles en el local.',
    ...foto('08'),
    demo: true,
  },
  {
    id: 'motorrad-r150-azul',
    nombre: 'Motorrad R150 Azul',
    tipo: 'deportiva',
    marca: 'Motorrad',
    modelo: 'R150',
    anio: 2025,
    cilindrada: 149,
    potencia: '13 HP @ 8.500 rpm',
    peso: '132 kg',
    freno: 'Disco delantero y tambor trasero',
    precio: 1690000,
    descripcion:
      'La R150 en un azul intenso que destaca en la calle. Ágil en el tráfico, fácil de estacionar y con un mantenimiento simple y económico.',
    ...foto('09'),
    demo: true,
  },
  {
    id: 'motorrad-zx150r-verde',
    nombre: 'Motorrad ZX150R Verde',
    tipo: 'deportiva',
    marca: 'Motorrad',
    modelo: 'ZX150R',
    anio: 2025,
    cilindrada: 149,
    potencia: '14 HP @ 9.000 rpm',
    peso: '135 kg',
    freno: 'Disco delantero y trasero',
    precio: 1990000,
    descripcion:
      'La ZX150R en verde y negro, la combinación más llamativa de la línea deportiva. Carenado completo, manubrio bajo y toda la actitud de una moto de pista para el uso de todos los días.',
    ...foto('11'),
    demo: true,
  },
  {
    id: 'motorrad-zx250r',
    nombre: 'Motorrad ZX250R',
    tipo: 'deportiva',
    marca: 'Motorrad',
    modelo: 'ZX250R',
    anio: 2025,
    cilindrada: 249,
    potencia: '23 HP @ 9.500 rpm',
    peso: '152 kg',
    freno: 'Disco delantero y trasero',
    precio: 2990000,
    descripcion:
      'La deportiva más completa del showroom. 250 cc para salir a carretera con confianza, carenado aerodinámico y terminaciones en negro y verde que la hacen la favorita de quienes buscan rendimiento.',
    ...foto('12'),
    demo: true,
  },
];

/** True cuando la moto tiene precio de lista cargado (0 = "a consultar"). */
export const tienePrecio = (m: Pick<Moto, 'precio'>) => m.precio > 0;
