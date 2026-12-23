import catalogo from '@/data/catalogo.json';
import { MOTOS_DATA } from '@/data/motos-data';
import type {
  AdminProducto,
  MovimientoStock,
  Venta,
  VentaItem,
  Cliente,
  Campana,
  AuditoriaRegistro,
  StoreConfig,
} from '../types';

/** Primera oración de una descripción, para el resumen corto del panel. */
const primeraFrase = (texto?: string) => (texto || '').split(/(?<=\.)\s/)[0]?.trim() || '';

const COMUNAS_SANTIAGO = [
  'Santiago Centro', 'San Miguel', 'Ñuñoa', 'Providencia', 'Macul',
  'La Florida', 'Puente Alto', 'Maipú', 'Estación Central', 'Recoleta',
  'Independencia', 'Quinta Normal', 'Las Condes', 'San Joaquín', 'La Cisterna'
];

const MOTOS_COMUNES = [
  { marca: 'Honda', modelo: 'CB190R', anio: 2023 },
  { marca: 'Yamaha', modelo: 'FZ-25', anio: 2024 },
  { marca: 'Bajaj', modelo: 'Pulsar NS200', anio: 2022 },
  { marca: 'Honda', modelo: 'XR150L', anio: 2023 },
  { marca: 'Suzuki', modelo: 'Gixxer 150', anio: 2021 },
  { marca: 'Yamaha', modelo: 'MT-03', anio: 2024 },
  { marca: 'Benelli', modelo: 'Leoncino 250', anio: 2023 },
  { marca: 'Honda', modelo: 'Navi 110', anio: 2024 },
];

export function generateSeedData(): {
  productos: AdminProducto[];
  kardex: MovimientoStock[];
  ventas: Venta[];
  clientes: Cliente[];
  campanas: Campana[];
  auditoria: AuditoriaRegistro[];
  config: StoreConfig;
} {
  // 1. Transformar Catálogo a AdminProductos
  let skuCounter = 1;
  const productos: AdminProducto[] = [];

  // Productos de repuestos, lubricantes, accesorios
  (catalogo as any[]).forEach((p, idx) => {
    const prefix = p.categoria ? p.categoria.substring(0, 3).toUpperCase() : 'GEN';
    const sku = `${prefix}-${String(skuCounter++).padStart(4, '0')}`;
    const costo = Math.round((p.precioOferta || p.precio) * 0.62); // ~38% margen bruto

    // Stock del catálogo; unos pocos quedan bajos o agotados para que se vean las alertas del panel
    let stock = typeof p.stock === 'number' ? p.stock : 8 + (idx % 20);
    if (idx === 2 || idx === 11 || idx === 25) stock = Math.min(stock, 1);
    if (idx === 7 || idx === 19) stock = 0;

    const pasilloLetra = String.fromCharCode(65 + (idx % 6));
    const estanteNum = (idx % 8) + 1;

    productos.push({
      id: p.id,
      sku,
      nombre: p.nombre,
      slug: p.id,
      categoria: p.categoria || 'repuestos',
      subcategoria: p.subcategoria || '',
      marca: p.marca || 'Genérico',
      descripcionCorta: primeraFrase(p.descripcion) || p.nombre,
      descripcion: p.descripcion || p.nombre,
      precio: p.precio,
      precioOferta: p.precioOferta || null,
      costo,
      stock,
      stockMinimo: 3,
      ubicacionBodega: `Pasillo ${pasilloLetra}-0${estanteNum}`,
      // Compatibilidad real: la entrega el dueño (hoy vacía, ver docs/DATOS-POR-CONFIRMAR.md)
      compatibilidad: (p.compatibilidad || []).map((c: any) => ({
        marca: c.marca,
        modelo: c.modelo,
        anios: c.anioDesde && c.anioHasta
          ? Array.from({ length: c.anioHasta - c.anioDesde + 1 }, (_, i) => c.anioDesde + i)
          : [],
      })),
      esUniversal: false,
      estado: 'publicado',
      destacado: idx < 6,
      imagenes: [
        { id: `img-${p.id}-1`, productoId: p.id, url: p.imagen || p.imagenSm || '/img/placeholder.webp', orden: 0, esPrincipal: true }
      ],
      demo: true,
      createdAt: new Date(Date.now() - 180 * 86400000).toISOString(),
      updatedAt: new Date().toISOString(),
    });
  });

  // Motocicletas
  MOTOS_DATA.forEach((m, idx) => {
    const sku = `MOT-${String(skuCounter++).padStart(4, '0')}`;
    const costo = Math.round(m.precio * 0.78); // Margen de motos ~22%

    productos.push({
      id: m.id,
      sku,
      nombre: m.nombre,
      slug: m.id,
      categoria: 'motos',
      subcategoria: m.tipo,
      marca: m.marca,
      descripcionCorta: primeraFrase(m.descripcion) || `${m.marca} ${m.modelo} ${m.anio}`,
      descripcion: m.descripcion || `${m.marca} ${m.modelo} ${m.anio}.`,
      precio: m.precio,
      costo,
      stock: idx === 1 ? 1 : 2 + (idx % 3),
      stockMinimo: 1,
      ubicacionBodega: `Showroom Piso 1 - Exhibidor ${idx + 1}`,
      compatibilidad: [],
      esUniversal: false,
      fichaTecnica: {
        cilindrada: m.cilindrada,
        potencia: m.potencia,
        peso: m.peso,
        frenos: m.freno,
        transmision: 'Mecánica',
        tipo: m.tipo,
      },
      estado: 'publicado',
      destacado: true,
      imagenes: (m.imagenes?.length ? m.imagenes : [m.imagenPrincipal]).map((url, i) => ({
        id: `img-${m.id}-${i + 1}`,
        productoId: m.id,
        url: url || '/img/placeholder.webp',
        orden: i,
        esPrincipal: i === 0,
      })),
      demo: true,
      createdAt: new Date(Date.now() - 180 * 86400000).toISOString(),
      updatedAt: new Date().toISOString(),
    });
  });

  // 2. Generar 300 Clientes Ficticios (Cumplimiento Ley 19.628 / 21.719)
  const clientes: Cliente[] = [];
  for (let i = 1; i <= 300; i++) {
    const id = `cli-${String(i).padStart(4, '0')}`;
    const nombre = `Cliente ${String(i).padStart(3, '0')}`;
    const email = `cliente${String(i).padStart(3, '0')}@ejemplo.cl`;
    const telefono = `+56 9 ${Math.floor(10000000 + Math.random() * 89999999)}`;
    const comuna = COMUNAS_SANTIAGO[i % COMUNAS_SANTIAGO.length];
    const moto = MOTOS_COMUNES[i % MOTOS_COMUNES.length];

    // 40% suscritos con consentimiento explícito
    const suscrito = i % 10 < 4;
    const diasAtras = Math.floor(Math.random() * 180);
    const fechaConsentimiento = suscrito
      ? new Date(Date.now() - diasAtras * 86400000).toISOString()
      : undefined;

    const origen = i % 3 === 0 ? 'checkout_web' : i % 3 === 1 ? 'registro_local' : 'footer_newsletter';

    clientes.push({
      id,
      nombre,
      email,
      telefono,
      comuna,
      motoMarca: moto.marca,
      motoModelo: moto.modelo,
      motoAnio: moto.anio,
      suscrito,
      fechaConsentimiento,
      origenConsentimiento: suscrito ? (origen as any) : undefined,
      tokenBaja: `token-baja-${i}`,
      comprasCount: 0,
      totalGastado: 0,
      demo: true,
      createdAt: new Date(Date.now() - (diasAtras + 10) * 86400000).toISOString(),
    });
  }

  // 3. Generar 6 Meses de Ventas Realistas (8 a 25 diarias, con picos los sábados)
  const ventas: Venta[] = [];
  const kardex: MovimientoStock[] = [];
  let ventaSeq = 1000;

  const hoy = new Date();
  const startTime = hoy.getTime() - 180 * 86400000;

  // Repuestos rápidos para carritos de compra
  const repuestosDisponibles = productos.filter((p) => p.categoria !== 'motos');
  const motosDisponibles = productos.filter((p) => p.categoria === 'motos');

  // Semilla de movimientos iniciales de inventario (Kárdex: Entrada inicial)
  productos.forEach((p) => {
    kardex.push({
      id: `mov-init-${p.id}`,
      productoId: p.id,
      productoSku: p.sku,
      productoNombre: p.nombre,
      tipo: 'entrada',
      cantidad: p.stock + 20, // Entrada inicial para cubrir ventas
      stockResultante: p.stock + 20,
      motivo: 'Inventario inicial carga de temporada Motos 360',
      usuarioNombre: 'Administrador Motos 360',
      createdAt: new Date(startTime - 86400000).toISOString(),
    });
  });

  for (let dia = 0; dia < 180; dia++) {
    const fechaDia = new Date(startTime + dia * 86400000);
    const dayOfWeek = fechaDia.getDay(); // 0 = Domingo, 6 = Sábado

    if (dayOfWeek === 0) continue; // Domingo cerrado en mesón Lira

    // Cantidad de ventas del día: Sábados entre 18 y 28 ventas; semana entre 8 y 16
    const baseVentas = dayOfWeek === 6 ? 18 + Math.floor(Math.random() * 11) : 8 + Math.floor(Math.random() * 9);

    for (let v = 0; v < baseVentas; v++) {
      const clienteIndex = Math.floor(Math.random() * clientes.length);
      const cliente = clientes[clienteIndex];

      // Hora de la venta: 9:30 a 18:30 (sábados concentrado 10:00 a 14:00)
      const hora = dayOfWeek === 6 ? 10 + Math.floor(Math.random() * 4) : 9 + Math.floor(Math.random() * 9);
      const minuto = Math.floor(Math.random() * 60);
      const fechaVenta = new Date(fechaDia.getFullYear(), fechaDia.getMonth(), fechaDia.getDate(), hora, minuto);

      // Canal
      const randCanal = Math.random();
      const canal: 'local' | 'web' | 'whatsapp' = randCanal < 0.6 ? 'local' : randCanal < 0.85 ? 'whatsapp' : 'web';

      // Método de pago
      const randPago = Math.random();
      const metodoPago: any = canal === 'web'
        ? (randPago < 0.7 ? 'webpay' : 'debito')
        : (randPago < 0.4 ? 'debito' : randPago < 0.7 ? 'transferencia' : randPago < 0.9 ? 'credito' : 'efectivo');

      // Ítems de la venta: ocasionalmente una moto (1 de cada 40 ventas)
      const esVentaMoto = Math.random() < 0.025;
      const items: VentaItem[] = [];
      let subtotal = 0;

      const numVenta = `TM-${String(++ventaSeq).padStart(6, '0')}`;
      const ventaId = `vta-${numVenta}`;

      if (esVentaMoto && motosDisponibles.length > 0) {
        const moto = motosDisponibles[Math.floor(Math.random() * motosDisponibles.length)];
        items.push({
          id: `item-${ventaId}-1`,
          ventaId,
          productoId: moto.id,
          skuSnapshot: moto.sku,
          nombreSnapshot: moto.nombre,
          precioUnitario: moto.precio,
          costoSnapshot: moto.costo,
          cantidad: 1,
          total: moto.precio,
        });
        subtotal += moto.precio;
      } else {
        // 1 a 4 repuestos
        const numItems = 1 + Math.floor(Math.random() * 3);
        for (let it = 0; it < numItems; it++) {
          const prod = repuestosDisponibles[Math.floor(Math.random() * repuestosDisponibles.length)];
          const cant = 1 + (Math.random() < 0.2 ? 1 : 0);
          const precio = prod.precioOferta || prod.precio;

          items.push({
            id: `item-${ventaId}-${it + 1}`,
            ventaId,
            productoId: prod.id,
            skuSnapshot: prod.sku,
            nombreSnapshot: prod.nombre,
            precioUnitario: precio,
            costoSnapshot: prod.costo,
            cantidad: cant,
            total: precio * cant,
          });
          subtotal += precio * cant;

          // Registrar kárdex de la venta histórica
          kardex.push({
            id: `mov-${numVenta}-${it}`,
            productoId: prod.id,
            productoSku: prod.sku,
            productoNombre: prod.nombre,
            tipo: 'venta',
            cantidad: -cant,
            stockResultante: Math.max(0, prod.stock),
            motivo: `Venta ${numVenta} canal ${canal}`,
            usuarioNombre: canal === 'local' ? 'Vendedor Mesón' : 'Sistema Web',
            createdAt: fechaVenta.toISOString(),
          });
        }
      }

      const descuento = canal === 'local' && Math.random() < 0.15 ? Math.round(subtotal * 0.05) : 0;
      const costoEnvio = canal === 'web' && subtotal < 50000 ? 3990 : 0;
      const total = subtotal - descuento + costoEnvio;

      ventas.push({
        id: ventaId,
        numero: numVenta,
        clienteId: cliente.id,
        clienteNombre: cliente.nombre,
        clienteEmail: cliente.email,
        clienteTelefono: cliente.telefono,
        canal,
        estado: 'pagada',
        metodoPago,
        subtotal,
        descuento,
        costoEnvio,
        total,
        retiroEnTienda: canal !== 'web' || costoEnvio === 0,
        usuarioNombre: canal === 'local' ? 'Vendedor Mesón' : 'Tienda Online',
        items,
        demo: true,
        createdAt: fechaVenta.toISOString(),
      });

      // Actualizar métricas del cliente
      cliente.comprasCount += 1;
      cliente.totalGastado += total;
      cliente.ultimaCompra = fechaVenta.toISOString();
    }
  }

  // 4. Campañas de Email Ficticias
  const campanas: Campana[] = [
    {
      id: 'camp-01',
      asunto: '🔥 20% OFF en Pastillas de Freno y Discos Brembo / NPC',
      preheader: 'Prepara tu moto para el invierno con stock garantizado en Lira 683.',
      contenidoHtml: '<h2>Frenos con máxima seguridad en Motos 360</h2><p>Aprovecha descuentos en componentes de freno seleccionados.</p>',
      segmento: 'todos_suscritos',
      estado: 'enviada',
      enviados: 120,
      abiertos: 58,
      clics: 29,
      bajas: 1,
      enviadaAt: new Date(Date.now() - 30 * 86400000).toISOString(),
      createdAt: new Date(Date.now() - 35 * 86400000).toISOString(),
    },
    {
      id: 'camp-02',
      asunto: '⚡ Cuida tu Batería Gel & AGM en Mañanas Frías',
      preheader: 'Guía técnica y precios especiales en baterías Quick Starter selladas.',
      contenidoHtml: '<h2>No te quedes sin arranque</h2><p>Revisa la salud de tu batería gratis en nuestro local de Lira 683.</p>',
      segmento: 'honda',
      estado: 'enviada',
      enviados: 48,
      abiertos: 26,
      clics: 14,
      bajas: 0,
      enviadaAt: new Date(Date.now() - 14 * 86400000).toISOString(),
      createdAt: new Date(Date.now() - 18 * 86400000).toISOString(),
    },
    {
      id: 'camp-03',
      asunto: '🏍️ Nuevas Motos 0 km en Showroom Lira — Cuotas con Mercado Pago',
      preheader: 'Honda CB190R y Yamaha MT-03 disponibles para entrega inmediata.',
      contenidoHtml: '<h2>Renueva tu cilindrada este mes</h2><p>Paga hasta en 3 cuotas sin interés y sal rodando con homologación lista.</p>',
      segmento: 'inactivos',
      estado: 'programada',
      enviados: 0,
      abiertos: 0,
      clics: 0,
      bajas: 0,
      programadaPara: new Date(Date.now() + 3 * 86400000).toISOString(),
      createdAt: new Date().toISOString(),
    },
  ];

  // 5. Auditoría
  const auditoria: AuditoriaRegistro[] = [
    {
      id: 'aud-01',
      tabla: 'productos',
      registroId: 'lubricantes-01',
      accion: 'UPDATE',
      usuarioNombre: 'Administrador Motos 360',
      datosAnteriores: { precio: 6490 },
      datosNuevos: { precio: 6900 },
      ipOrigen: '190.161.42.18',
      createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
    },
    {
      id: 'aud-02',
      tabla: 'movimientos_stock',
      registroId: 'mov-ajuste-01',
      accion: 'AJUSTE_STOCK',
      usuarioNombre: 'Vendedor Mesón',
      datosNuevos: { sku: 'FRE-0004', cantidad: 5, motivo: 'Recepción pedido proveedor Starken' },
      ipOrigen: '190.161.42.18',
      createdAt: new Date(Date.now() - 1 * 86400000).toISOString(),
    },
  ];

  // 6. Configuración de la Tienda
  const config: StoreConfig = {
    whatsapp: '+56 9 8765 4987 / +56 9 6602 8916',
    telefono: '+56 9 8765 4987',
    direccion: 'Lira 683, Santiago Centro',
    email: 'ventas@motos360.cl',
    horario: 'Lunes a Viernes 09:30 a 18:30 hrs — Sábado 10:00 a 14:30 hrs',
    envioGratisMinimo: 50000,
    costoEnvioBase: 3990,
    garantiaTexto: 'Garantía legal de 6 meses ante defectos de fábrica en todos los repuestos',
    plazoEnvioTexto: '24 a 48 hrs hábiles en Región Metropolitana / 24 a 72 hrs en Regiones',
  };

  return { productos, kardex, ventas, clientes, campanas, auditoria, config };
}

