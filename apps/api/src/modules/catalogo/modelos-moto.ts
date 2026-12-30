/**
 * Modelos que se reconocen en el nombre de un producto para PROPONER la moto compatible (tarea 2.3).
 * No es una lista de lo que vende la tienda ni afirma que una pieza sirva: el dueño confirma cada propuesta.
 *
 * Cada modelo: [modelo, cilindrada, otras formas de escribirlo]. Los espacios, guiones y mayúsculas no
 * importan. Solo van nombres que apuntan a una marca: "CG150" o "GY6" los usan muchas motos y motores
 * chinos, así que no se proponen (el dueño los puede asignar en grupo desde el panel). La cilindrada va
 * en null cuando el mismo nombre se vendió en más de una.
 */
type Modelo = [modelo: string, cilindrada: number | null, otras?: string[]];

export const MODELOS_MOTO: Record<string, Modelo[]> = {
  Honda: [
    ['CG125', 125], ['CG125 Titan', 125, ['CG125 Tit']], ['CG125 Today', 125], ['CGL125', 125], ['GLH125', 125], ['Storm 125', 125, ['GLH Storm 125', 'CB125 Storm']], ['CB125F', 125], ['CBF125', 125, ['CBF125 Twister', 'CBF125 Stunner']], ['CBF150', 150], ['CB160F', 160],
    ['CB190', 190], ['CB190R', 190], ['CB250 Twister', 250, ['CBX250', 'CBX250 Twister', 'Twister 250']], ['CB300', 300, ['CB300R', 'CB300F']], ['CB400', 400], ['CB450', 450], ['CB550', 550], ['CB750F', 750],
    ['CB1', null], ['CBR250', 250], ['CBR250R', 250], ['CBR400', 400], ['CBR600', 600], ['CD100', 100], ['CD110', 110], ['C90', 90], ['C100', 100],
    ['CR80', 80], ['CR125', 125], ['CR250', 250], ['CRF150', 150], ['CRF230', 230], ['CRF250', 250], ['CRF300L', 300], ['CRF450', 450], ['CRF450R', 450],
    ['Dio', 110, ['Dio 110']], ['Elite 125', 125, ['Elite']], ['New Elite 125', 125, ['Elite New 125', 'New Elite']], ['Navi', 110, ['Navi 110']], ['Wave 110', 110, ['Wave']], ['Today', null],
    ['NXR125', 125, ['NXR125 Bross', 'Bross 125']], ['NXR150', 150, ['NXR150 Bross', 'Bross 150']], ['NX250', 250], ['NX350', 350], ['NSR150', 150], ['VFR400', 400],
    ['Titan', null, ['CG Titan']], ['Titan 150', 150, ['CG150 Titan']], ['XL125', 125], ['XL125S', 125], ['XL185', 185, ['XL185S']], ['XL200', 200], ['XL250', 250], ['XL250R', 250], ['XL250S', 250], ['XL500', 500],
    ['XLR125', 125], ['XLX250', 250], ['XLX350R', 350], ['XR125', 125, ['XR125L']], ['XR150', 150], ['XR150L', 150], ['XR190', 190, ['XR190L']], ['XR190CT', 190], ['XR200', 200],
    ['XR250', 250], ['XR250 Tornado', 250, ['Tornado', 'Tornado 250']], ['XR300', 300, ['XR300L']], ['XR400', 400], ['XR500', 500], ['XR600', 600], ['XRE300', 300], ['Tact 50', 50],
  ],
  Yamaha: [
    ['BWS', 125, ['BWS125']], ['Crypton', null, ['Cripton', 'Crypton 110', 'Cripton 110']], ['Crux', null], ['DT125', 125], ['DT200R', 200], ['Enticer', 125, ['Enticer 125']],
    ['FZ16', 150, ['FZ 1.6']], ['FZ 2.0', 150, ['FZ16 2.0']], ['FZ150', 150], ['FZ25', 250, ['FZ250']], ['FZ400R', 400], ['FZR250', 250], ['FZR400', 400], ['FZR400R', 400],
    ['Jog 50', 50, ['Jog']], ['MT-03', null], ['MT-07', 689], ['MT-15', 155], ['NMAX 155', 155, ['NMAX']], ['Raptor 700', 700], ['RS100', 100], ['RS125', 125], ['RX100', 100],
    ['TTR250', 250], ['TW200', 200], ['TZR250', 250], ['XT225', 225], ['XT600', 600], ['XTZ125', 125], ['XTZ150', 150], ['XTZ250', 250, ['XTZ250 Lander', 'Lander', 'Lander 250']], ['XV400', 400],
    ['YBR125', 125, ['YBR125G', 'YBR125ESD']], ['YBR250', 250], ['YFZ450', 450], ['YZ80', 80], ['YZ85', 85], ['YZ125', 125], ['YZ250', 250], ['YZ250F', 250], ['YZ450F', 450, ['YZF450']],
    ['YZF-R15', 155, ['R15', 'YZF R15', 'YZFR15', 'YZR R15']], ['YZF-R3', 321, ['R3', 'YZF R3']], ['YZF-R6', 600, ['R6']],
  ],
  Suzuki: [
    ['AN125', 125], ['AX100', 100], ['AX4', null], ['DL650 V-Strom', 650, ['DL650', 'V-Strom 650', 'VStrom DL650']], ['V-Strom 250', 250, ['VStrom 250']], ['DR125', 125], ['DR150', 150], ['DR200', 200], ['DR250', 250], ['DR350', 350], ['DR650', 650], ['DR800', 800],
    ['EN125', 125], ['FB100', 100], ['Gixxer 150', 150, ['GSX150 Gixxer', 'Gixxer SF150']], ['Gixxer 250', 250], ['GN125', 125], ['GN125H', 125], ['GP125', 125], ['GS125', 125], ['GS150R', 150],
    ['GSX250', 250], ['GSX400R', 400], ['GSX750', 750], ['GSXR400', 400], ['GZ150', 150], ['LTZ400', 400], ['RGV250', 250], ['RM85', 85], ['RM125', 125], ['RM250', 250], ['RMZ250', 250], ['RMZ450', 450], ['TS125', 125],
  ],
  Kawasaki: [
    ['GPX250', 250], ['GPZ250', 250], ['KDX200', 200], ['KFX400', 400], ['KH100', 100], ['KLR250', 250], ['KLR600', 600], ['KLR650', 650], ['KLX150', 150], ['KLX250', 250], ['KLX650', 650], ['KMX125', 125], ['KX60', 60], ['KX65', 65], ['KX85', 85], ['KX125', 125], ['KX250', 250],
    ['KX250F', 250, ['KXF250']], ['KX450F', 450, ['KXF450']], ['Ninja 250', 250], ['Ninja 300', 300], ['Ninja 400', 400], ['Vulcan 500', 500], ['Z400', 400], ['ZX250', 250], ['ZXR400', 400], ['ZZR400', 400],
  ],
  Bajaj: [
    ['Boxer 150', 150], ['CT125', 125], ['Discover', 125, ['Discover 125']], ['Dominar 250', 250], ['Dominar 400', 400], ['Pulsar 150', 150], ['Pulsar 180', 180], ['Pulsar 200', 200],
    ['Pulsar NS160', 160, ['Pulsar 160NS']], ['Pulsar NS200', 200, ['Pulsar 200NS', 'NS200', '200NS']], ['Pulsar RS200', 200, ['Pulsar 200RS']],
  ],
  KTM: [
    ['Duke 200', 200, ['KTM200', 'KTM 200 Duke', '200 Duke', 'KTM Duke 200']], ['Duke 250', 250], ['Duke 390', 390, ['390 Duke']], ['85 SX', 85, ['KTM85', 'KTM85SX']],
  ],
  Benelli: [['TNT 150', 150], ['TNT 300', 300], ['Leoncino 250', 250], ['180 S', 180, ['Benelli 180S']]],
  TVS: [['Apache 160', 160, ['Apache RTR160']], ['Apache 200', 200, ['Apache RTR200']], ['Sport 100', 100, ['TVS Sport 100']]],
};
