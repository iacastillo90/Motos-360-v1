/** Datos de ficha de un producto o una moto (no se restauran con "Restaurar original"). */
import type { Compatibilidad, FamiliaId, FichaMoto, FichaProducto, TipoMoto } from '@motos360/shared';
import { FAMILIA_SIN_ASIGNAR, NOMBRE_FAMILIA_SIN_ASIGNAR, SUBCATEGORIA_SIN_ASIGNAR, TIPOS_MOTO } from '@motos360/shared';
import { FAMILIAS } from '@/data/categorias';
import { urlImagen } from '@/lib/api';
import { Campo, ListaEditable, Numero, Seleccion, Texto } from './campos';

const NOMBRE_TIPO: Record<TipoMoto, string> = { calle: 'Calle', deportiva: 'Deportiva', touring: 'Touring', enduro: 'Enduro', custom: 'Custom', atv: 'ATV' };

export function FichaProductoForm({ ficha, onCambio, errorSku, stockSinEscribir }: { ficha: FichaProducto; onCambio: (f: FichaProducto, stockEscrito?: number | null) => void; errorSku?: string; /** Stock de muestra que nadie ha confirmado: el campo parte vacío. */ stockSinEscribir?: boolean }) {
  const set = <K extends keyof FichaProducto>(k: K, v: FichaProducto[K]) => onCambio({ ...ficha, [k]: v });
  const familia = FAMILIAS.find((f) => f.id === ficha.categoria);
  // Creado desde el Excel: sigue sin familia hasta que elijan una (y no puede mostrarse en la tienda)
  const sinFamilia = ficha.categoria === FAMILIA_SIN_ASIGNAR;
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="familia" etiqueta="Familia" {...(sinFamilia ? { ayuda: 'Creado desde el Excel: elige su familia para poder mostrarlo en la tienda.' } : {})}>
          <Seleccion
            id="familia"
            valor={ficha.categoria}
            onCambio={(v) => {
              const f = FAMILIAS.find((x) => x.id === v);
              onCambio({ ...ficha, categoria: v as FamiliaId, subcategoria: f?.subcategorias[0]?.slug ?? '' });
            }}
            opciones={[...(sinFamilia ? [{ valor: FAMILIA_SIN_ASIGNAR, etiqueta: NOMBRE_FAMILIA_SIN_ASIGNAR }] : []), ...FAMILIAS.map((f) => ({ valor: f.id, etiqueta: f.nombre }))]}
          />
        </Campo>
        <Campo id="subcategoria" etiqueta="Subcategoría">
          <Seleccion id="subcategoria" valor={ficha.subcategoria} onCambio={(v) => set('subcategoria', v)} opciones={sinFamilia ? [{ valor: SUBCATEGORIA_SIN_ASIGNAR, etiqueta: 'Por asignar' }] : (familia?.subcategorias ?? []).map((s) => ({ valor: s.slug, etiqueta: s.nombre }))} />
        </Campo>
        <Campo id="marca" etiqueta="Marca" ayuda='"Genérico" si no tiene marca visible'>
          <Texto id="marca" valor={ficha.marca} onCambio={(v) => set('marca', v)} max={60} />
        </Campo>
        <Campo id="stock" etiqueta="Stock (unidades)" ayuda={stockSinEscribir
            ? `Por confirmar. La tienda dice "Consultar disponibilidad" hasta que escribas aquí el stock real${ficha.sku ? '' : ' o le pongas SKU'}.`
            : 'Si lo cambias aquí, queda en el inventario como ajuste. Para entradas y mermas usa Inventario, más abajo.'}>
          <Numero id="stock" valor={stockSinEscribir ? undefined : ficha.stock} onCambio={(v) => onCambio({ ...ficha, stock: v ?? 0 }, v ?? null)} max={1000000} />
        </Campo>
        <Campo id="stock-minimo" etiqueta="Stock mínimo (alerta)" ayuda="Avisa cuando el stock llega a este número. 0 = sin alerta.">
          <Numero id="stock-minimo" valor={ficha.stockMinimo} onCambio={(v) => set('stockMinimo', v ?? 0)} max={1000000} />
        </Campo>
        <Campo id="sku" etiqueta="SKU o código (opcional)" ayuda="El mismo código del sistema de inventario del local, para actualizar su precio y stock. No se puede repetir en otro producto." error={errorSku}>
          <Texto id="sku" valor={ficha.sku ?? ''} onCambio={(v) => set('sku', v)} max={60} />
        </Campo>
      </div>

      <label className="flex items-start gap-3 rounded-xl border border-linea bg-fondo p-3">
        <input type="checkbox" checked={!!ficha.manual} onChange={(e) => set('manual', e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-marca)]" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Manual: no sincronizar con el sistema del local</span>
          <span className="block text-xs text-suave">
            El precio y el stock de este producto se manejan solo desde el panel. Sin esta marca, el sistema de inventario del local manda en el precio y el stock.
          </span>
        </span>
      </label>

      <Campo etiqueta="Motos compatibles" ayuda="Solo motos confirmadas: el cliente compra guiándose por esto. Deja los años vacíos si sirve para todos los años del modelo. La cilindrada es opcional.">
        <ListaEditable<Compatibilidad>
          items={ficha.compatibilidad}
          onCambio={(l) => set('compatibilidad', l)}
          nuevo={() => ({ marca: '', modelo: '' })}
          etiquetaAgregar="Agregar moto compatible"
          vacio="Sin datos de compatibilidad: la ficha invita a confirmar por WhatsApp."
          nombreFila={(c) => `${c.marca} ${c.modelo}`}
          fila={(c, cambiar, i) => (
            <div className="grid gap-2 sm:grid-cols-5">
              <Texto valor={c.marca} onCambio={(v) => cambiar({ ...c, marca: v })} placeholder="Marca (Honda)" etiqueta={`Marca de la moto ${i + 1}`} max={40} />
              <Texto valor={c.modelo} onCambio={(v) => cambiar({ ...c, modelo: v })} placeholder="Modelo (CB190R)" etiqueta={`Modelo de la moto ${i + 1}`} max={60} />
              <Numero valor={c.cilindrada} onCambio={(v) => cambiar({ ...c, cilindrada: v })} placeholder="Cilindrada (cc)" etiqueta={`Cilindrada, moto ${i + 1}`} max={3000} />
              <Numero valor={c.anioDesde} onCambio={(v) => cambiar({ ...c, anioDesde: v })} placeholder="Desde (año)" etiqueta={`Año desde, moto ${i + 1}`} max={2100} />
              <Numero valor={c.anioHasta} onCambio={(v) => cambiar({ ...c, anioHasta: v })} placeholder="Hasta (año)" etiqueta={`Año hasta, moto ${i + 1}`} max={2100} />
            </div>
          )}
        />
      </Campo>

      <Campo etiqueta="Especificaciones (opcional)" ayuda="Por ejemplo: Voltaje · 12 V">
        <ListaEditable
          items={ficha.specs}
          onCambio={(l) => set('specs', l)}
          nuevo={() => ({ nombre: '', valor: '' })}
          etiquetaAgregar="Agregar especificación"
          nombreFila={(x) => x.nombre}
          fila={(x, cambiar, i) => (
            <div className="grid gap-2 sm:grid-cols-2">
              <Texto valor={x.nombre} onCambio={(v) => cambiar({ ...x, nombre: v })} placeholder="Nombre" etiqueta={`Nombre de la especificación ${i + 1}`} max={40} />
              <Texto valor={x.valor} onCambio={(v) => cambiar({ ...x, valor: v })} placeholder="Valor" etiqueta={`Valor de la especificación ${i + 1}`} max={120} />
            </div>
          )}
        />
      </Campo>
    </div>
  );
}

export function FichaMotoForm({ ficha, onCambio, onSubirFoto }: { ficha: FichaMoto; onCambio: (f: FichaMoto) => void; onSubirFoto: (archivo: File) => Promise<string | null> }) {
  const set = <K extends keyof FichaMoto>(k: K, v: FichaMoto[K]) => onCambio({ ...ficha, [k]: v });
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="tipo" etiqueta="Tipo">
          <Seleccion id="tipo" valor={ficha.tipo} onCambio={(v) => set('tipo', v as TipoMoto)} opciones={TIPOS_MOTO.map((t) => ({ valor: t, etiqueta: NOMBRE_TIPO[t] }))} />
        </Campo>
        <Campo id="marca" etiqueta="Marca"><Texto id="marca" valor={ficha.marca} onCambio={(v) => set('marca', v)} max={60} /></Campo>
        <Campo id="modelo" etiqueta="Modelo"><Texto id="modelo" valor={ficha.modelo} onCambio={(v) => set('modelo', v)} max={60} /></Campo>
        <Campo id="anio" etiqueta="Año"><Numero id="anio" valor={ficha.anio} onCambio={(v) => set('anio', v ?? 0)} max={2100} /></Campo>
        <Campo id="cilindrada" etiqueta="Cilindrada (cc)"><Numero id="cilindrada" valor={ficha.cilindrada} onCambio={(v) => set('cilindrada', v ?? 0)} max={3000} /></Campo>
        <Campo id="potencia" etiqueta="Potencia"><Texto id="potencia" valor={ficha.potencia} onCambio={(v) => set('potencia', v)} max={60} placeholder="21 HP @ 8.500 rpm" /></Campo>
        <Campo id="peso" etiqueta="Peso"><Texto id="peso" valor={ficha.peso} onCambio={(v) => set('peso', v)} max={60} placeholder="148 kg" /></Campo>
        <Campo id="freno" etiqueta="Frenos"><Texto id="freno" valor={ficha.freno} onCambio={(v) => set('freno', v)} max={80} /></Campo>
      </div>
      <Campo etiqueta="Galería (fotos extra de la ficha)" ayuda="La foto principal se cambia arriba. Estas van después, en este orden.">
        <ListaEditable
          items={ficha.galeria}
          onCambio={(l) => set('galeria', l)}
          max={12}
          vacio="Sin fotos extra."
          fila={(src, _c, i) => <img src={urlImagen(src)} alt={`Foto ${i + 1} de la galería`} className="h-20 w-28 rounded-lg bg-white object-contain" />}
        />
        <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-linea px-3 py-2 text-sm text-suave hover:border-marca hover:text-texto has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-acento">
          + Agregar foto a la galería
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={async (e) => {
              const a = e.target.files?.[0];
              e.target.value = '';
              if (!a) return;
              const ruta = await onSubirFoto(a);
              if (ruta) set('galeria', [...ficha.galeria, ruta]);
            }}
          />
        </label>
      </Campo>
    </div>
  );
}
