// WebMCP: cuando el navegador lo ofrece, la tienda registra herramientas de solo lectura con el catálogo de la API.
import { $$, close, esperar, recargar, mongoose } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };

const registradas = [];
document.modelContext = { registerTool: (t) => registradas.push(t) };
await mongoose.connection.collection('productos').updateOne({ slug: 'motor-baterias-02' }, { $set: { precio: 37990 } });
await recargar();
await esperar(() => registradas.length === 4);
check('registra las cuatro herramientas', registradas.map((t) => t.name).join() === 'buscar_productos,ver_producto,listar_motos,datos_contacto', registradas.map((t) => t.name).join());
check('todas son de solo lectura', registradas.every((t) => t.annotations?.readOnlyHint === true));

const usar = async (nombre, args = {}) => JSON.parse(await registradas.find((t) => t.name === nombre).execute(args));
const busqueda = await usar('buscar_productos', { texto: 'bateria', limite: 2 });
check('buscar_productos: encuentra sin tildes y respeta el límite', busqueda.total === 7 && busqueda.productos.length === 2, JSON.stringify(busqueda).slice(0, 200));
const ficha = await usar('ver_producto', { id: 'motor-baterias-02' });
check('ver_producto: usa el precio que viene de la API', ficha.precioCLP === 37990 && ficha.cotizarPorWhatsApp.startsWith('https://wa.me/'), String(ficha.precioCLP));
check('datos_contacto: viene del contenido del sitio', (await usar('datos_contacto')).email === 'ventas@motos360.cl');
check('buscador por moto marcado como herramienta declarativa', $$('form[toolname="buscar_repuestos_por_moto"]').length > 0);

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
