/**
 * Panel → Sitio: todo el contenido que antes estaba fijo en el código de la tienda
 * (contacto, condiciones, cifras, textos, testimonios, marcas, buscador por moto y páginas legales).
 */
import { useEffect, useState } from 'react';
import { MAX_HORAS_COTIZAR, MAX_HORAS_RESERVA, VARIABLES_TEXTO, type SeccionLegal, type Sitio, type TarjetaTexto } from '@motos360/shared';
import { urlImagen } from '@/lib/api';
import { guardarSitio, leerSitio } from './api';
import { Bloque, Campo, ListaEditable, Mensajes, Numero, PrecioInput, Texto, claseInput } from './campos';
import { prepararYSubir } from './EditorProducto';

const SECCIONES: { id: keyof Sitio; titulo: string }[] = [
  { id: 'contacto', titulo: 'Contacto' },
  { id: 'comercial', titulo: 'Condiciones' },
  { id: 'cifras', titulo: 'Cifras' },
  { id: 'inicio', titulo: 'Inicio' },
  { id: 'nosotros', titulo: 'Nosotros' },
  { id: 'testimonios', titulo: 'Testimonios' },
  { id: 'marcas', titulo: 'Marcas' },
  { id: 'tienda', titulo: 'Venta en línea' },
  { id: 'mediosPago', titulo: 'Medios de pago' },
  { id: 'buscador', titulo: 'Buscador por moto' },
  { id: 'legales', titulo: 'Páginas legales' },
  { id: 'marca', titulo: 'Nombre y dominio' },
];

const AYUDA_VARIABLES = `Puedes usar datos entre llaves dobles, por ejemplo {{despacho}} o {{email}}: ${VARIABLES_TEXTO.map((v) => `{{${v}}}`).join(', ')}.`;

/** Lista de tarjetas de largo fijo (los íconos van por posición en la tienda). */
function Tarjetas({ items, onCambio }: { items: TarjetaTexto[]; onCambio: (l: TarjetaTexto[]) => void }) {
  return (
    <ListaEditable
      items={items}
      onCambio={onCambio}
      fija
      nombreFila={(t) => t.titulo}
      fila={(t, cambiar, i) => (
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
          <Texto valor={t.titulo} onCambio={(v) => cambiar({ ...t, titulo: v })} max={60} placeholder="Título" etiqueta={`Título de la tarjeta ${i + 1}`} />
          <Texto valor={t.texto} onCambio={(v) => cambiar({ ...t, texto: v })} max={240} placeholder="Texto" etiqueta={`Texto de la tarjeta ${i + 1}`} />
        </div>
      )}
    />
  );
}

/** Secciones de una página legal: título y párrafos (un párrafo por bloque, separados por una línea en blanco). */
function Legal({ items, onCambio }: { items: SeccionLegal[]; onCambio: (l: SeccionLegal[]) => void }) {
  return (
    <ListaEditable
      items={items}
      onCambio={onCambio}
      nuevo={() => ({ titulo: '', parrafos: [''] })}
      etiquetaAgregar="Agregar sección"
      nombreFila={(s) => s.titulo}
      fila={(s, cambiar, i) => (
        <div className="space-y-2">
          <Texto valor={s.titulo} onCambio={(v) => cambiar({ ...s, titulo: v })} max={80} placeholder="Título de la sección" etiqueta={`Título de la sección ${i + 1}`} />
          <Texto
            multilinea
            etiqueta={`Texto de la sección ${i + 1}`}
            filas={5}
            valor={s.parrafos.join('\n\n')}
            onCambio={(v) => cambiar({ ...s, parrafos: v.split(/\n\s*\n/) })}
            placeholder="Texto. Deja una línea en blanco para separar párrafos."
          />
        </div>
      )}
    />
  );
}

export function SitioEditor({ onError }: { onError: (e: unknown) => void }) {
  const [s, setS] = useState<Sitio | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [subiendo, setSubiendo] = useState(false);

  useEffect(() => {
    leerSitio()
      .then((r) => setS(r.contenido))
      .catch((e) => {
        onError(e);
        setError(e instanceof Error ? e.message : 'No se pudo cargar el contenido.');
      });
  }, [onError]);

  if (!s) return <Mensajes error={error} aviso={error ? undefined : 'Cargando…'} />;

  /** Cambia una parte del contenido: set('contacto', { ...s.contacto, email }) */
  const set = <K extends keyof Sitio>(k: K, v: Sitio[K]) => setS({ ...s, [k]: v });
  const c = s.contacto;
  const setC = (k: keyof Sitio['contacto'], v: string) => set('contacto', { ...c, [k]: v });

  const guardar = async () => {
    // El botón no se deshabilita mientras guarda (el foco no se pierde): se ignora un segundo clic
    if (guardando || subiendo) return;
    setGuardando(true);
    setError('');
    setAviso('');
    try {
      // Párrafos vacíos que quedaron al escribir se descartan antes de enviar
      const limpio: Sitio = {
        ...s,
        legales: {
          ...s.legales,
          terminos: s.legales.terminos.map((x) => ({ ...x, parrafos: x.parrafos.map((p) => p.trim()).filter(Boolean) })),
          privacidad: s.legales.privacidad.map((x) => ({ ...x, parrafos: x.parrafos.map((p) => p.trim()).filter(Boolean) })),
          cambios: s.legales.cambios.map((x) => ({ ...x, parrafos: x.parrafos.map((p) => p.trim()).filter(Boolean) })),
        },
      };
      const r = await guardarSitio(limpio);
      setS(r.contenido);
      setAviso('Guardado. El sitio ya muestra el contenido nuevo.');
    } catch (e) {
      onError(e);
      const campos = (e as { campos?: Record<string, string> }).campos ?? {};
      const [clave] = Object.keys(campos);
      const seccion = SECCIONES.find((x) => clave?.startsWith(x.id))?.titulo;
      setError(`${seccion ? `${seccion}: ` : ''}${e instanceof Error ? e.message : 'No se pudo guardar.'}`);
    } finally {
      setGuardando(false);
    }
  };

  const subirLogo = async (archivo: File) => {
    setSubiendo(true);
    try {
      return (await prepararYSubir(archivo)).chica;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo subir el logo.');
      return undefined;
    } finally {
      setSubiendo(false);
    }
  };

  return (
    <div className="space-y-5 pb-28">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Contenido del sitio</p>
        <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">Sitio</h1>
        <p className="mt-2 text-sm text-suave">Contacto, condiciones, textos y páginas legales que se ven en la tienda.</p>
      </div>

      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Secciones del contenido">
        {SECCIONES.map((x) => (
          <a key={x.id} href={`#sitio-${x.id}`} className="shrink-0 rounded-full border border-linea px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-suave hover:text-texto">{x.titulo}</a>
        ))}
      </nav>

      <div id="sitio-contacto">
        <Bloque titulo="Contacto" descripcion="Se muestra en el menú, el pie, Contacto, las fichas y los botones de WhatsApp.">
          <Campo etiqueta="WhatsApp" ayuda="Número solo con dígitos y código de país (56912345678) y cómo se muestra (+56 9 1234 5678).">
            <ListaEditable
              items={c.whatsapps}
              onCambio={(l) => set('contacto', { ...c, whatsapps: l })}
              nuevo={() => ({ numero: '', texto: '' })}
              max={4}
              etiquetaAgregar="Agregar WhatsApp"
              nombreFila={(w) => w.texto}
              fila={(w, cambiar, i) => (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Texto valor={w.numero} onCambio={(v) => cambiar({ ...w, numero: v.replace(/\D/g, '') })} placeholder="56912345678" max={15} etiqueta={`WhatsApp ${i + 1}: número con código de país`} />
                  <Texto valor={w.texto} onCambio={(v) => cambiar({ ...w, texto: v })} placeholder="+56 9 1234 5678" max={30} etiqueta={`WhatsApp ${i + 1}: cómo se muestra`} />
                </div>
              )}
            />
          </Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo id="s-email" etiqueta="Correo"><Texto id="s-email" valor={c.email} onCambio={(v) => setC('email', v)} max={160} /></Campo>
            <Campo id="s-tel" etiqueta="Teléfono (para llamar, opcional)" ayuda="Con código de país, sin espacios. Vacío: solo se muestran los WhatsApp"><Texto id="s-tel" valor={c.telefono} onCambio={(v) => setC('telefono', v)} max={16} /></Campo>
            <Campo id="s-telt" etiqueta="Teléfono (como se muestra, opcional)"><Texto id="s-telt" valor={c.telefonoTexto} onCambio={(v) => setC('telefonoTexto', v)} max={30} /></Campo>
            <Campo id="s-dir" etiqueta="Dirección del local"><Texto id="s-dir" valor={c.direccion} onCambio={(v) => setC('direccion', v)} max={80} /></Campo>
            <Campo id="s-region" etiqueta="Región"><Texto id="s-region" valor={c.region} onCambio={(v) => setC('region', v)} max={80} /></Campo>
            <Campo id="s-hs" etiqueta="Horario lunes a viernes"><Texto id="s-hs" valor={c.horarioSemana} onCambio={(v) => setC('horarioSemana', v)} max={80} /></Campo>
            <Campo id="s-hsa" etiqueta="Horario sábado (opcional)"><Texto id="s-hsa" valor={c.horarioSabado} onCambio={(v) => setC('horarioSabado', v)} max={80} /></Campo>
            <Campo id="s-ig" etiqueta="Instagram (dirección)"><Texto id="s-ig" valor={c.instagram} onCambio={(v) => setC('instagram', v)} max={400} /></Campo>
            <Campo id="s-igt" etiqueta="Instagram (como se muestra)"><Texto id="s-igt" valor={c.instagramTexto} onCambio={(v) => setC('instagramTexto', v)} max={40} /></Campo>
            <Campo id="s-map" etiqueta="Enlace a Google Maps"><Texto id="s-map" valor={c.mapsLink} onCambio={(v) => setC('mapsLink', v)} max={400} /></Campo>
            <Campo id="s-mape" etiqueta="Mapa incrustado (Google Maps → Compartir → Insertar un mapa)"><Texto id="s-mape" valor={c.mapsEmbed} onCambio={(v) => setC('mapsEmbed', v)} max={400} /></Campo>
          </div>
        </Bloque>
      </div>

      <div id="sitio-comercial">
        <Bloque titulo="Condiciones comerciales" descripcion={AYUDA_VARIABLES}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo id="s-envio" etiqueta="Envío gratis en la RM desde">
              <PrecioInput id="s-envio" valor={String(s.comercial.envioGratisMinimo || '')} onCambio={(v) => set('comercial', { ...s.comercial, envioGratisMinimo: Number(v || 0) })} />
            </Campo>
            <Campo id="s-cuotas" etiqueta="Cuotas"><Texto id="s-cuotas" valor={s.comercial.cuotas} onCambio={(v) => set('comercial', { ...s.comercial, cuotas: v })} max={60} /></Campo>
            <Campo id="s-gar" etiqueta="Garantía"><Texto id="s-gar" valor={s.comercial.garantia} onCambio={(v) => set('comercial', { ...s.comercial, garantia: v })} max={60} /></Campo>
            <Campo id="s-desp" etiqueta="Despacho"><Texto id="s-desp" valor={s.comercial.despacho} onCambio={(v) => set('comercial', { ...s.comercial, despacho: v })} max={80} /></Campo>
          </div>
          <Campo id="s-anuncio" etiqueta="Franja de anuncio (arriba de todas las páginas)">
            <Texto id="s-anuncio" valor={s.comercial.anuncio} onCambio={(v) => set('comercial', { ...s.comercial, anuncio: v })} max={120} />
          </Campo>
        </Bloque>
      </div>

      <div id="sitio-cifras">
        <Bloque titulo="Cifras" descripcion="Se usan en Inicio y Nosotros.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo id="c-stock" etiqueta="Repuestos en stock"><Texto id="c-stock" valor={s.cifras.repuestosEnStock} onCambio={(v) => set('cifras', { ...s.cifras, repuestosEnStock: v })} max={20} placeholder="+5.000" /></Campo>
            <Campo id="c-desp" etiqueta="Plazo de despacho"><Texto id="c-desp" valor={s.cifras.despacho} onCambio={(v) => set('cifras', { ...s.cifras, despacho: v })} max={20} placeholder="24-48 h" /></Campo>
            <Campo id="c-gar" etiqueta="Meses de garantía"><Numero id="c-gar" valor={s.cifras.garantiaMeses} onCambio={(v) => set('cifras', { ...s.cifras, garantiaMeses: v ?? 0 })} max={120} /></Campo>
            <Campo id="c-anios" etiqueta="Años en el rubro"><Texto id="c-anios" valor={s.cifras.aniosEnRubro} onCambio={(v) => set('cifras', { ...s.cifras, aniosEnRubro: v })} max={20} placeholder="20+" /></Campo>
            <Campo id="c-reg" etiqueta="Regiones con despacho"><Numero id="c-reg" valor={s.cifras.regionesDespacho} onCambio={(v) => set('cifras', { ...s.cifras, regionesDespacho: v ?? 0 })} max={16} /></Campo>
            <Campo id="c-cuo" etiqueta="Cuotas sin interés"><Numero id="c-cuo" valor={s.cifras.cuotasSinInteres} onCambio={(v) => set('cifras', { ...s.cifras, cuotasSinInteres: v ?? 0 })} max={48} /></Campo>
            <Campo id="c-resp" etiqueta="Respuesta a mayoristas (en pausa, no se muestra)"><Texto id="c-resp" valor={s.cifras.respuestaMayorista} onCambio={(v) => set('cifras', { ...s.cifras, respuestaMayorista: v })} max={20} placeholder="24 h" /></Campo>
          </div>
        </Bloque>
      </div>

      <div id="sitio-inicio">
        <Bloque titulo="Inicio" descripcion={AYUDA_VARIABLES}>
          <Campo id="i-etq" etiqueta="Etiqueta sobre el título"><Texto id="i-etq" valor={s.inicio.etiqueta} onCambio={(v) => set('inicio', { ...s.inicio, etiqueta: v })} max={60} /></Campo>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <Campo id="i-tit" etiqueta="Título"><Texto id="i-tit" valor={s.inicio.titulo} onCambio={(v) => set('inicio', { ...s.inicio, titulo: v })} max={60} /></Campo>
            <Campo id="i-dest" etiqueta="Palabra destacada"><Texto id="i-dest" valor={s.inicio.destacado} onCambio={(v) => set('inicio', { ...s.inicio, destacado: v })} max={12} /></Campo>
          </div>
          <Campo id="i-txt" etiqueta="Resumen del negocio (para Google y asistentes de IA; no se ve en Inicio)"><Texto id="i-txt" multilinea filas={3} valor={s.inicio.texto} onCambio={(v) => set('inicio', { ...s.inicio, texto: v })} max={300} /></Campo>
          <Campo etiqueta="Franja de beneficios (5)"><Tarjetas items={s.inicio.beneficios} onCambio={(l) => set('inicio', { ...s.inicio, beneficios: l })} /></Campo>
          <Campo etiqueta="Cómo comprar (3 pasos)"><Tarjetas items={s.inicio.pasos} onCambio={(l) => set('inicio', { ...s.inicio, pasos: l })} /></Campo>
          <Campo etiqueta="Calidad (3)"><Tarjetas items={s.inicio.calidad} onCambio={(l) => set('inicio', { ...s.inicio, calidad: l })} /></Campo>
          <Campo etiqueta="Ventajas mayoristas (4, en pausa: no se muestran)"><Tarjetas items={s.inicio.mayoristas} onCambio={(l) => set('inicio', { ...s.inicio, mayoristas: l })} /></Campo>
        </Bloque>
      </div>

      <div id="sitio-nosotros">
        <Bloque titulo="Nosotros">
          <Campo id="n-mis" etiqueta="Misión"><Texto id="n-mis" multilinea filas={3} valor={s.nosotros.mision} onCambio={(v) => set('nosotros', { ...s.nosotros, mision: v })} max={400} /></Campo>
          <Campo id="n-vis" etiqueta="Visión"><Texto id="n-vis" multilinea filas={3} valor={s.nosotros.vision} onCambio={(v) => set('nosotros', { ...s.nosotros, vision: v })} max={400} /></Campo>
          <Campo etiqueta="Valores (4)"><Tarjetas items={s.nosotros.valores} onCambio={(l) => set('nosotros', { ...s.nosotros, valores: l })} /></Campo>
        </Bloque>
      </div>

      <div id="sitio-testimonios">
        <Bloque titulo="Testimonios" descripcion="Testimonios de ejemplo: la portada los muestra solo mientras no apruebes ninguno real en Panel → Testimonios. Sin ninguno, la sección no se muestra.">
          <ListaEditable
            items={s.testimonios}
            onCambio={(l) => set('testimonios', l)}
            nuevo={() => ({ nombre: '', detalle: '', texto: '', producto: '' })}
            max={12}
            etiquetaAgregar="Agregar testimonio"
            nombreFila={(t) => t.nombre}
            fila={(t, cambiar, i) => (
              <div className="grid gap-2 sm:grid-cols-3">
                <Texto valor={t.nombre} onCambio={(v) => cambiar({ ...t, nombre: v })} placeholder="Nombre (Rodrigo M.)" max={60} etiqueta={`Testimonio ${i + 1}: nombre`} />
                <Texto valor={t.detalle} onCambio={(v) => cambiar({ ...t, detalle: v })} placeholder="Detalle (Taller · Maipú)" max={80} etiqueta={`Testimonio ${i + 1}: detalle`} />
                <Texto valor={t.producto} onCambio={(v) => cambiar({ ...t, producto: v })} placeholder="Qué compró" max={60} etiqueta={`Testimonio ${i + 1}: qué compró`} />
                <div className="sm:col-span-3"><Texto multilinea filas={3} valor={t.texto} onCambio={(v) => cambiar({ ...t, texto: v })} placeholder="Lo que dijo" max={400} etiqueta={`Testimonio ${i + 1}: lo que dijo`} /></div>
              </div>
            )}
          />
        </Bloque>
      </div>

      <div id="sitio-marcas">
        <Bloque titulo="Marcas que trabajamos" descripcion="Carrusel de Inicio y Nosotros. Sin logo, se muestra el nombre (CBF, K&N, Maxima y NPC ya traen su logo).">
          <ListaEditable<Sitio['marcas'][number]>
            items={s.marcas}
            onCambio={(l) => set('marcas', l)}
            nuevo={() => ({ nombre: '' })}
            max={24}
            etiquetaAgregar="Agregar marca"
            nombreFila={(m) => m.nombre}
            fila={(m, cambiar, i) => (
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-[10rem] flex-1"><Texto valor={m.nombre} onCambio={(v) => cambiar({ ...m, nombre: v })} placeholder="Nombre de la marca" max={40} etiqueta={`Nombre de la marca ${i + 1}`} /></div>
                {m.logo && <img src={urlImagen(m.logo)} alt="" className="h-10 w-20 rounded bg-white object-contain" />}
                <label className={`cursor-pointer rounded-lg border border-linea px-3 py-2 text-sm text-suave hover:border-marca has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-acento ${subiendo ? 'pointer-events-none opacity-60' : ''}`}>
                  {m.logo ? 'Cambiar logo' : 'Subir logo'}<span className="sr-only"> de la marca {m.nombre || i + 1}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={async (e) => {
                    const a = e.target.files?.[0];
                    e.target.value = '';
                    if (!a) return;
                    const logo = await subirLogo(a);
                    if (logo) cambiar({ ...m, logo });
                  }} />
                </label>
                {m.logo && <button type="button" onClick={() => cambiar({ nombre: m.nombre })} className="text-sm text-suave hover:text-texto">Quitar logo<span className="sr-only"> de la marca {m.nombre || i + 1}</span></button>}
              </div>
            )}
          />
        </Bloque>
      </div>

      <div id="sitio-tienda">
        <Bloque titulo="Venta en línea" descripcion="Carro y pago con Mercado Pago. Apagada, la tienda solo cotiza por WhatsApp. El retiro en el local se paga al confirmar; el despacho se cotiza en Pedidos antes de cobrarlo.">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={s.tienda.ventaEnLinea} onChange={(e) => set('tienda', { ...s.tienda, ventaEnLinea: e.target.checked })} className="h-4 w-4 accent-[var(--color-marca)]" />
            Vender en línea (carro y pago con Mercado Pago)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={s.tienda.retiroEnLocal} onChange={(e) => set('tienda', { ...s.tienda, retiroEnLocal: e.target.checked })} className="h-4 w-4 accent-[var(--color-marca)]" />
            Ofrecer retiro en el local
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo id="t-horas" etiqueta={`Horas para pagar (se guarda el stock, máximo ${MAX_HORAS_RESERVA})`}>
              <Numero id="t-horas" valor={s.tienda.horasParaPagar} onCambio={(v) => set('tienda', { ...s.tienda, horasParaPagar: Math.min(MAX_HORAS_RESERVA, Math.max(1, v ?? 1)) })} min={1} max={MAX_HORAS_RESERVA} />
            </Campo>
            <Campo id="t-horas-cotizar" etiqueta={`Horas para cotizar un despacho (se guarda el stock, máximo ${MAX_HORAS_COTIZAR})`}>
              <Numero id="t-horas-cotizar" valor={s.tienda.horasParaCotizar} onCambio={(v) => set('tienda', { ...s.tienda, horasParaCotizar: Math.min(MAX_HORAS_COTIZAR, Math.max(1, v ?? 1)) })} min={1} max={MAX_HORAS_COTIZAR} />
            </Campo>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={s.tienda.envioPorPagarEnDestino} onChange={(e) => set('tienda', { ...s.tienda, envioPorPagarEnDestino: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[var(--color-marca)]" />
            <span>Ofrecer "envío por pagar en destino": el cliente paga ahora los productos y el envío al recibir, sin esperar la cotización</span>
          </label>
        </Bloque>
      </div>

      <div id="sitio-mediosPago">
        <Bloque titulo="Medios de pago" descripcion="Los que se muestran en el pie de página.">
          <ListaEditable
            items={s.mediosPago}
            onCambio={(l) => set('mediosPago', l)}
            nuevo={() => ''}
            max={12}
            etiquetaAgregar="Agregar medio de pago"
            nombreFila={(m) => m}
            fila={(m, cambiar, i) => <Texto valor={m} onCambio={cambiar} max={40} etiqueta={`Medio de pago ${i + 1}`} />}
          />
        </Bloque>
      </div>

      <div id="sitio-buscador">
        <Bloque titulo="Buscador por moto" descripcion="Marcas, modelos y años que reconoce el asistente de la tienda. Escribe los años separados por coma; un rango se escribe 2019-2024.">
          <ListaEditable
            items={s.buscador}
            onCambio={(l) => set('buscador', l)}
            nuevo={() => ({ marca: '', modelos: [{ modelo: '', anios: [new Date().getFullYear()] }] })}
            max={60}
            etiquetaAgregar="Agregar marca"
            nombreFila={(m) => m.marca}
            fila={(m, cambiar, i) => (
              <div className="space-y-2">
                <Texto valor={m.marca} onCambio={(v) => cambiar({ ...m, marca: v })} placeholder="Marca (Honda)" max={40} etiqueta={`Marca ${i + 1} del buscador`} />
                <ListaEditable
                  items={m.modelos}
                  onCambio={(l) => cambiar({ ...m, modelos: l })}
                  nuevo={() => ({ modelo: '', anios: [new Date().getFullYear()] })}
                  max={80}
                  etiquetaAgregar={`Agregar modelo${m.marca ? ` de ${m.marca}` : ''}`}
                  nombreFila={(x) => `${m.marca} ${x.modelo}`}
                  fila={(x, cambiarM, j) => (
                    <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
                      <Texto valor={x.modelo} onCambio={(v) => cambiarM({ ...x, modelo: v })} placeholder="Modelo" max={40} etiqueta={`Modelo ${j + 1} de ${m.marca || `la marca ${i + 1}`}`} />
                      <Anios anios={x.anios} onCambio={(anios) => cambiarM({ ...x, anios })} etiqueta={`Años del modelo ${x.modelo || j + 1}`} />
                    </div>
                  )}
                />
              </div>
            )}
          />
        </Bloque>
      </div>

      <div id="sitio-legales">
        <Bloque titulo="Páginas legales" descripcion={`Revísalas con tu abogado o contador antes de publicar. ${AYUDA_VARIABLES}`}>
          <Campo id="l-aviso" etiqueta="Aviso al inicio de cada página (déjalo vacío cuando estén revisadas)">
            <Texto id="l-aviso" multilinea filas={2} valor={s.legales.aviso} onCambio={(v) => set('legales', { ...s.legales, aviso: v })} max={300} />
          </Campo>
          <Campo etiqueta="Términos y condiciones"><Legal items={s.legales.terminos} onCambio={(l) => set('legales', { ...s.legales, terminos: l })} /></Campo>
          <Campo etiqueta="Política de privacidad"><Legal items={s.legales.privacidad} onCambio={(l) => set('legales', { ...s.legales, privacidad: l })} /></Campo>
          <Campo etiqueta="Cambios y devoluciones"><Legal items={s.legales.cambios} onCambio={(l) => set('legales', { ...s.legales, cambios: l })} /></Campo>
        </Bloque>
      </div>

      <div id="sitio-marca">
        <Bloque titulo="Nombre y dominio">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo id="m-nom" etiqueta="Nombre corto"><Texto id="m-nom" valor={s.marca.nombre} onCambio={(v) => set('marca', { ...s.marca, nombre: v })} max={40} /></Campo>
            <Campo id="m-nomc" etiqueta="Nombre completo"><Texto id="m-nomc" valor={s.marca.nombreCompleto} onCambio={(v) => set('marca', { ...s.marca, nombreCompleto: v })} max={80} /></Campo>
            <Campo id="m-lema" etiqueta="Lema"><Texto id="m-lema" valor={s.marca.lema} onCambio={(v) => set('marca', { ...s.marca, lema: v })} max={80} /></Campo>
            <Campo id="m-url" etiqueta="Dirección del sitio"><Texto id="m-url" valor={s.marca.url} onCambio={(v) => set('marca', { ...s.marca, url: v })} max={400} /></Campo>
          </div>
        </Bloque>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-10 lg:left-60 border-t border-linea bg-fondo/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex-1"><Mensajes error={error} aviso={aviso} /></div>
          <button type="button" onClick={guardar} aria-disabled={guardando || subiendo} className="rounded-xl bg-marca px-8 py-3 font-titulo text-lg font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
            {guardando ? 'Guardando…' : 'Guardar contenido'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Años como texto: "2019-2022, 2024" ↔ [2019, 2020, 2021, 2022, 2024]. */
function Anios({ anios, onCambio, etiqueta }: { anios: number[]; onCambio: (a: number[]) => void; etiqueta: string }) {
  const [texto, setTexto] = useState(() => aTexto(anios));
  return (
    <input
      value={texto}
      onChange={(e) => {
        setTexto(e.target.value);
        const a = deTexto(e.target.value);
        if (a.length) onCambio(a);
      }}
      onBlur={() => setTexto(aTexto(anios))}
      placeholder="2019-2024"
      aria-label={etiqueta}
      className={`${claseInput} font-mono`}
    />
  );
}

function aTexto(a: number[]) {
  const l = [...new Set(a)].sort((x, y) => x - y);
  const partes: string[] = [];
  for (let i = 0; i < l.length; ) {
    let j = i;
    while (j + 1 < l.length && l[j + 1] === l[j] + 1) j++;
    partes.push(j > i ? `${l[i]}-${l[j]}` : String(l[i]));
    i = j + 1;
  }
  return partes.join(', ');
}

function deTexto(t: string) {
  const r = new Set<number>();
  for (const p of t.split(',')) {
    const m = p.trim().match(/^(\d{4})(?:\s*-\s*(\d{4}))?$/);
    if (!m) continue;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let y = Math.min(a, b); y <= Math.max(a, b) && r.size < 60; y++) r.add(y);
  }
  return [...r].sort((x, y) => x - y);
}
