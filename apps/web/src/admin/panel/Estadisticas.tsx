/**
 * Panel → Estadísticas (tarea 4.13, docs/ESTADISTICAS.md): visitas, productos, ventas, asistente y zonas calientes,
 * cada una en su página del submenú, por día, semana o mes, y con su descarga a Excel. Los montos en pesos
 * solo llegan si el rol puede verlos (la API decide).
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams, Navigate } from 'react-router-dom';
import { Download, RefreshCw } from 'lucide-react';
import {
  AGRUPACIONES, SECCIONES_ESTADISTICAS, type Agrupacion, type EstadisticasAsistente, type EstadisticasProductos, type EstadisticasVentas,
  type EstadisticasVisitas, type EstadisticasZonas, type ProductoContado, type SeccionEstadisticas, type TotalVentas,
} from '@motos360/shared';
import { formatCLP } from '@/config/site';
import { descargarEstadisticas, leerEstadisticas } from './api';
import { Mensajes, primerError } from './campos';
import { Columnas, Ranking, numero, type FilaRanking } from './Grafico';

const plural = (n: number, uno: string, varios: string) => `${numero(n)} ${n === 1 ? uno : varios}`;
const porcentaje = (n: number, de: number) => (de > 0 ? `${Math.round((n / de) * 100)} %` : '');
/** Pesos cortos para el eje: $450 mil, $1,2 M. */
const pesosEje = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-CL')} M` : n >= 1000 ? `$${(n / 1000).toLocaleString('es-CL')} mil` : `$${n}`);

const TITULOS: Record<SeccionEstadisticas, { titulo: string; resalte: string; ayuda: string }> = {
  visitas: { titulo: 'Visitas', resalte: 'de la tienda', ayuda: 'Cuánta gente entra y qué páginas mira.' },
  productos: { titulo: 'Productos', resalte: 'más mirados', ayuda: 'Lo que la gente ve, busca y pregunta.' },
  ventas: { titulo: 'Ventas', resalte: 'en línea', ayuda: 'Pedidos con el pago aprobado, sin los anulados. No incluye lo que se vende en el local ni por WhatsApp.' },
  asistente: { titulo: 'Asistente', resalte: 'de la tienda', ayuda: 'Cuántas conversaciones parten, cuántas pasan al vendedor y cuántas terminan en compra.' },
  zonas: { titulo: 'Zonas', resalte: 'calientes', ayuda: 'En qué partes de la página hace clic o toca la gente.' },
};

function Bloque({ id, titulo, descripcion, children }: { id: string; titulo: string; descripcion?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-8 min-w-0">
      <h2 id={id} className="font-titulo text-xl font-bold uppercase tracking-wide">{titulo}</h2>
      {descripcion && <p className="mt-1 text-sm text-suave">{descripcion}</p>}
      {children}
    </section>
  );
}

function Cifra({ titulo, valor, ayuda }: { titulo: string; valor: string; ayuda?: string }) {
  return (
    <li className="rounded-2xl border border-linea bg-superficie p-4">
      <h3 className="text-sm text-suave">{titulo}</h3>
      <p className="mt-1 font-titulo text-3xl font-extrabold leading-none">{valor}</p>
      {ayuda && <p className="mt-2 text-xs text-suave">{ayuda}</p>}
    </li>
  );
}
const cifras = 'mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4';

/** De dónde salen los números, o que todavía no hay ninguno. */
function Medicion({ desde }: { desde: string | null }) {
  return (
    <p className={`mt-4 rounded-xl border p-3 text-sm text-suave ${desde ? 'border-linea' : 'border-dashed border-linea bg-superficie'}`}>
      {desde ? (
        <>Se mide desde el {new Date(`${desde}T12:00:00Z`).toLocaleDateString('es-CL', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })}. Cuenta solo a quienes aceptan el aviso de cookies, así que las cifras reales son mayores. Los navegadores donde alguien entró al panel no suman.</>
      ) : (
        <><strong className="text-texto">Todavía no hay mediciones.</strong> Empiezan a aparecer cuando alguien entra a la tienda y acepta el aviso de cookies. Los navegadores donde alguien entró al panel no suman: para probar, usa una ventana de incógnito. Lo de antes no se puede recuperar.</>
      )}
    </p>
  );
}

const PAGINAS: Record<string, string> = {
  '/': 'Inicio', '/producto': 'Fichas de productos', '/motos': 'Motos', '/motos/ficha': 'Fichas de motos', '/carro': 'Carro', '/checkout': 'Datos y pago',
  '/pedido': 'Seguimiento del pedido', '/contacto': 'Contacto', '/nosotros': 'Nosotros', '/privacidad': 'Política de privacidad',
};
const nombrePagina = (ruta: string) => {
  if (PAGINAS[ruta]) return PAGINAS[ruta];
  const t = ruta.slice(1).split('/').map((x) => x.replace(/-/g, ' ')).join(' › ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

function Visitas({ e, por }: { e: EstadisticasVisitas; por: Agrupacion }) {
  return (
    <>
      <Medicion desde={e.medidoDesde} />
      <ul className={cifras}>
        <Cifra titulo="En línea ahora" valor={numero(e.enLinea)} ayuda="Con la tienda abierta en los últimos 3 minutos" />
        <Cifra titulo="Hoy" valor={numero(e.hoy)} ayuda="visitas" />
        <Cifra titulo="Esta semana" valor={numero(e.semana)} ayuda="visitas, desde el lunes" />
        <Cifra titulo="Este mes" valor={numero(e.mes)} ayuda="visitas" />
      </ul>
      <Bloque id="est-visitas" titulo={`Visitas ${AGRUPACIONES[por].texto.toLowerCase()}`} descripcion="Si alguien vuelve después de 30 minutos, cuenta como otra visita.">
        <Columnas
          por={por}
          filas={e.periodos}
          valor={(f) => f.visitas}
          leer={(n) => plural(n, 'visita', 'visitas')}
          etiqueta={`Visitas ${AGRUPACIONES[por].texto.toLowerCase()}`}
          tabla={[{ titulo: 'Visitas', valor: (f) => numero(f.visitas) }, { titulo: 'Páginas vistas', valor: (f) => numero(f.paginas) }]}
        />
      </Bloque>
      <Bloque id="est-paginas" titulo="Páginas más vistas">
        <Ranking filas={e.paginas.map((p) => ({ clave: p.ruta, nombre: nombrePagina(p.ruta), n: p.vistas }))} vacio="Sin páginas vistas en estas fechas." />
      </Bloque>
    </>
  );
}

const filaProducto = (p: ProductoContado, detalle?: string): FilaRanking => ({
  clave: p.id,
  nombre: <Link to={p.tipo === 'moto' ? `/motos/${p.id}` : `/admin/inventario/${p.id}`} className="underline-offset-2 hover:underline">{p.nombre}{p.sku && <span className="font-mono text-xs text-suave"> · {p.sku}</span>}</Link>,
  n: p.n,
  ...(detalle ? { detalle } : {}),
});

function Productos({ e }: { e: EstadisticasProductos }) {
  return (
    <>
      <Medicion desde={e.medidoDesde} />
      <div className="grid gap-x-6 lg:grid-cols-2">
        <Bloque id="est-vistos" titulo="Más vistos" descripcion="Veces que se abrió su ficha.">
          <Ranking filas={e.vistos.map((p) => filaProducto(p))} vacio="Nadie abrió una ficha en estas fechas." />
        </Bloque>
        <Bloque id="est-buscados" titulo="Más buscados" descripcion="Lo que escriben en el buscador del catálogo.">
          <Ranking
            filas={e.busquedas.map((b) => ({ clave: b.texto, nombre: `“${b.texto}”`, n: b.n, ...(b.sinResultados ? { detalle: b.sinResultados === b.n ? 'No encontró nada' : `${plural(b.sinResultados, 'vez', 'veces')} no encontró nada` } : {}) }))}
            vacio="Sin búsquedas en estas fechas."
          />
        </Bloque>
        <Bloque id="est-preguntados" titulo="Por los que más preguntan" descripcion="Cotizaciones por WhatsApp y fichas abiertas mientras conversan con el asistente.">
          <Ranking filas={e.preguntados.map((p) => filaProducto(p, `${numero(p.whatsapp)} por WhatsApp · ${numero(p.asistente)} desde el asistente`))} vacio="Nadie preguntó por un producto en estas fechas." />
        </Bloque>
        <Bloque id="est-carro" titulo="Más agregados al carro">
          <Ranking filas={e.alCarro.map((p) => filaProducto(p))} vacio="Nadie agregó productos al carro en estas fechas." />
        </Bloque>
        <Bloque id="est-temas" titulo="Lo que le piden al asistente" descripcion="Lo que buscan al conversar.">
          <Ranking filas={e.temasAsistente.map((t) => ({ clave: t.texto, nombre: t.texto, n: t.n }))} vacio="Sin conversaciones sobre productos en estas fechas." />
        </Bloque>
      </div>
    </>
  );
}

function Ventas({ e, por }: { e: EstadisticasVentas; por: Agrupacion }) {
  const conMonto = e.verMontos;
  const cifra = (titulo: string, t: TotalVentas) => (
    <Cifra titulo={titulo} valor={conMonto ? formatCLP(t.monto ?? 0) : plural(t.pedidos, 'pedido', 'pedidos')} ayuda={conMonto ? plural(t.pedidos, 'pedido pagado', 'pedidos pagados') : plural(t.unidades, 'unidad vendida', 'unidades vendidas')} />
  );
  const cuando = AGRUPACIONES[por].texto.toLowerCase();
  return (
    <>
      <ul className={cifras}>
        {cifra('Hoy', e.hoy)}
        {cifra('Esta semana', e.semana)}
        {cifra('Este mes', e.mes)}
        {conMonto && <Cifra titulo="Promedio por pedido" valor={e.total.pedidos ? formatCLP(Math.round((e.total.monto ?? 0) / e.total.pedidos)) : '—'} ayuda={AGRUPACIONES[por].rango} />}
      </ul>
      <Bloque id="est-ventas" titulo={`Ventas ${cuando}`} descripcion={conMonto ? 'En pesos, con el despacho cobrado y sin lo devuelto.' : 'Cantidad de pedidos pagados.'}>
        <Columnas
          por={por}
          filas={e.periodos}
          valor={(f) => (conMonto ? (f.monto ?? 0) : f.pedidos)}
          leer={(n) => (conMonto ? formatCLP(n) : plural(n, 'pedido', 'pedidos'))}
          eje={conMonto ? pesosEje : numero}
          etiqueta={`Ventas ${cuando}`}
          tabla={[
            { titulo: 'Pedidos', valor: (f) => numero(f.pedidos) },
            { titulo: 'Unidades', valor: (f) => numero(f.unidades) },
            ...(conMonto ? [{ titulo: 'Ventas', valor: (f: TotalVentas) => formatCLP(f.monto ?? 0) }] : []),
          ]}
        />
      </Bloque>
      <Bloque id="est-vendidos" titulo="Productos más vendidos" descripcion="Unidades vendidas en línea.">
        <Ranking filas={e.productos.map((p) => filaProducto(p, p.monto !== undefined ? formatCLP(p.monto) : undefined))} vacio="Sin ventas en línea en estas fechas." />
      </Bloque>
    </>
  );
}

function Asistente({ e, por }: { e: EstadisticasAsistente; por: Agrupacion }) {
  const { total: t } = e;
  const paso = (clave: string, nombre: string, n: number, detalle: string): FilaRanking => ({ clave, nombre, n, detalle: [n !== t.iniciadas && porcentaje(n, t.iniciadas) && `${porcentaje(n, t.iniciadas)} de las conversaciones`, detalle].filter(Boolean).join(' · ') });
  return (
    <>
      <Bloque id="est-embudo" titulo="De la conversación a la compra" descripcion={`Total de ${por === 'semana' ? 'las' : 'los'} ${AGRUPACIONES[por].rango}.`}>
        {t.iniciadas || t.compras ? (
          <Ranking
            vacio=""
            filas={[
              paso('iniciadas', 'Conversaciones iniciadas', t.iniciadas, 'Personas que escribieron o tocaron una opción'),
              paso('listas', 'Listas para comprar', t.listas, 'El asistente notó interés real en comprar'),
              paso('vendedor', 'Pasaron al vendedor', t.vendedor, 'Siguieron por WhatsApp'),
              paso('compras', 'Terminaron en compra', t.compras, `Pedidos pagados en línea después de conversar${t.montoCompras ? `: ${formatCLP(t.montoCompras)}` : ''}`),
            ]}
          />
        ) : (
          <p className="mt-3 rounded-2xl border border-dashed border-linea p-4 text-sm text-suave">Sin conversaciones en estas fechas. Se cuentan desde que se instaló esta pantalla y con el asistente encendido.</p>
        )}
        <p className="mt-2 text-sm text-suave">Las compras que se cierran por WhatsApp no aparecen: la tienda no se entera de ellas.</p>
      </Bloque>
      <Bloque id="est-chats" titulo={`Conversaciones ${AGRUPACIONES[por].texto.toLowerCase()}`}>
        <Columnas
          por={por}
          filas={e.periodos}
          valor={(f) => f.iniciadas}
          leer={(n) => plural(n, 'conversación', 'conversaciones')}
          etiqueta={`Conversaciones ${AGRUPACIONES[por].texto.toLowerCase()}`}
          tabla={[
            { titulo: 'Iniciadas', valor: (f) => numero(f.iniciadas) },
            { titulo: 'Listas', valor: (f) => numero(f.listas) },
            { titulo: 'Al vendedor', valor: (f) => numero(f.vendedor) },
            { titulo: 'Compras', valor: (f) => numero(f.compras) },
          ]}
        />
      </Bloque>
    </>
  );
}

function Zonas({ e }: { e: EstadisticasZonas }) {
  const paginas = [...new Set(e.zonas.map((z) => z.pagina))];
  return (
    <>
      <Medicion desde={e.medidoDesde} />
      {!e.zonas.length && e.medidoDesde && <p className="mt-6 text-sm text-suave">Sin clics en estas fechas.</p>}
      {e.zonas.length > 0 && (
        <Bloque id="est-zonas" titulo="Lo más tocado de la tienda" descripcion={`${plural(e.total, 'clic o toque', 'clics y toques')} en total.`}>
          <Ranking muestra={8} vacio="" filas={e.zonas.map((z) => ({ clave: z.id, nombre: <>{z.nombre} <span className="text-xs text-suave">· {z.pagina}</span></>, n: z.toques, detalle: `${porcentaje(z.toques, e.total)} del total` }))} />
        </Bloque>
      )}
      <div className="grid gap-x-6 lg:grid-cols-2">
        {paginas.map((p) => (
          <Bloque key={p} id={`est-zona-${p.toLowerCase().replace(/\s/g, '-').normalize('NFD').replace(/[^\w-]/g, '')}`} titulo={p}>
            <Ranking vacio="" filas={e.zonas.filter((z) => z.pagina === p).map((z) => ({ clave: z.id, nombre: z.nombre, n: z.toques }))} />
          </Bloque>
        ))}
      </div>
    </>
  );
}

type Datos =
  | { seccion: 'visitas'; por: Agrupacion; e: EstadisticasVisitas }
  | { seccion: 'productos'; por: Agrupacion; e: EstadisticasProductos }
  | { seccion: 'ventas'; por: Agrupacion; e: EstadisticasVentas }
  | { seccion: 'asistente'; por: Agrupacion; e: EstadisticasAsistente }
  | { seccion: 'zonas'; por: Agrupacion; e: EstadisticasZonas };

function Contenido({ d }: { d: Datos }) {
  switch (d.seccion) {
    case 'visitas': return <Visitas e={d.e} por={d.por} />;
    case 'productos': return <Productos e={d.e} />;
    case 'ventas': return <Ventas e={d.e} por={d.por} />;
    case 'asistente': return <Asistente e={d.e} por={d.por} />;
    case 'zonas': return <Zonas e={d.e} />;
  }
}

/** Cada cuánto se refresca "En línea ahora" con la página abierta. */
const REFRESCO = 30_000;

export function Estadisticas({ onError }: { onError: (e: unknown) => void }) {
  const params = useParams<{ seccion: string }>();
  const seccion = SECCIONES_ESTADISTICAS.find((s) => s === params.seccion);
  const [consulta, setConsulta] = useSearchParams();
  const pedida = consulta.get('por') ?? 'dia';
  const por = (Object.hasOwn(AGRUPACIONES, pedida) ? pedida : 'dia') as Agrupacion;
  const [datos, setDatos] = useState<Datos | null>(null);
  const [cargando, setCargando] = useState(false);
  const [descargando, setDescargando] = useState(false);
  const [error, setError] = useState('');

  const cargar = useCallback(
    async (vigente: () => boolean = () => true) => {
      if (!seccion) return;
      setCargando(true);
      try {
        const e = await leerEstadisticas(seccion, por);
        if (!vigente()) return;
        setDatos({ seccion, por, e } as Datos);
        setError('');
      } catch (e) {
        if (!vigente()) return;
        onError(e);
        setError(primerError(e, 'No se pudieron cargar las estadísticas.'));
      } finally {
        if (vigente()) setCargando(false);
      }
    },
    [seccion, por, onError],
  );
  useEffect(() => {
    let vigente = true;
    const c = () => cargar(() => vigente);
    c();
    const t = seccion === 'visitas' ? setInterval(() => document.visibilityState !== 'hidden' && c(), REFRESCO) : undefined;
    return () => {
      vigente = false;
      clearInterval(t);
    };
  }, [cargar, seccion]);

  if (!seccion) return <Navigate to="/admin/estadisticas/visitas" replace />;

  const descargar = async () => {
    if (descargando) return;
    setDescargando(true);
    setError('');
    try {
      await descargarEstadisticas(seccion, por);
    } catch (e) {
      onError(e);
      setError(primerError(e, 'No se pudo descargar el Excel.'));
    } finally {
      setDescargando(false);
    }
  };

  const { titulo, resalte, ayuda } = TITULOS[seccion];
  // Al cambiar de sección o de periodo no se muestran los números de la anterior
  const vigentes = datos?.seccion === seccion && datos.por === por ? datos : null;
  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Estadísticas</p>
      <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
        {titulo} <span className="text-marca-claro">{resalte}</span>
      </h1>
      <p className="mt-2 text-sm text-suave">{ayuda}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Ver por" className="flex rounded-lg border border-linea p-0.5">
          {(Object.keys(AGRUPACIONES) as Agrupacion[]).map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={a === por}
              onClick={() => setConsulta(a === 'dia' ? {} : { por: a }, { replace: true })}
              className={`min-h-10 rounded-md px-3 text-sm ${a === por ? 'bg-tarjeta font-semibold text-texto' : 'text-suave hover:text-texto'}`}
            >
              {AGRUPACIONES[a].texto}
            </button>
          ))}
        </div>
        <span className="text-sm text-suave">{AGRUPACIONES[por].rango}</span>
        <div className="flex gap-2 sm:ml-auto">
          <button type="button" onClick={() => cargar()} aria-disabled={cargando} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-linea px-3 text-sm text-suave hover:border-marca hover:text-texto aria-disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} aria-hidden /> Actualizar
          </button>
          <button type="button" onClick={descargar} aria-disabled={descargando} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-linea px-3 text-sm hover:border-marca aria-disabled:opacity-50">
            <Download className="h-4 w-4" aria-hidden /> {descargando ? 'Descargando…' : 'Descargar Excel'}
          </button>
        </div>
      </div>
      <Mensajes error={error} />
      <p className="sr-only" aria-live="polite">{vigentes ? 'Estadísticas cargadas.' : ''}</p>
      {vigentes ? <Contenido d={vigentes} /> : !error && <p className="mt-6 text-sm text-suave">Cargando…</p>}
    </>
  );
}
