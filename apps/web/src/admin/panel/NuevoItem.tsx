/** Alta de un producto o una moto. Después de crearlo se abre su editor (fotos, ficha completa). */
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { TIPOS_MOTO, type FamiliaId, type TipoMoto } from '@motos360/shared';
import { FAMILIAS } from '@/data/categorias';
import { crearMoto, crearProducto } from './api';
import type { ItemAdmin } from './items';
import { Bloque, Campo, Mensajes, Numero, PrecioInput, Seleccion, Texto, enfocarPrimerError } from './campos';

const NOMBRE_TIPO: Record<TipoMoto, string> = { calle: 'Calle', deportiva: 'Deportiva', touring: 'Touring', enduro: 'Enduro', custom: 'Custom', atv: 'ATV' };

export function NuevoItem({ onCreado, onError }: { onCreado: (i: ItemAdmin) => void; onError: (e: unknown) => void }) {
  const { tipo } = useParams();
  const esMoto = tipo === 'moto';
  const navigate = useNavigate();
  const [nombre, setNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [familia, setFamilia] = useState<FamiliaId>(FAMILIAS[0]?.id ?? 'repuestos');
  const [sub, setSub] = useState(FAMILIAS[0]?.subcategorias[0]?.slug ?? '');
  const [marca, setMarca] = useState('');
  const [sku, setSku] = useState('');
  const [stock, setStock] = useState<number | undefined>(0);
  const [tipoMoto, setTipoMoto] = useState<TipoMoto>('calle');
  const [modelo, setModelo] = useState('');
  const [anio, setAnio] = useState<number | undefined>(new Date().getFullYear());
  const [cc, setCc] = useState<number | undefined>();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});

  const subcats = FAMILIAS.find((f) => f.id === familia)?.subcategorias ?? [];

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    // El botón no se deshabilita (el foco no se pierde): se ignora un segundo envío y el nombre corto se marca en su campo
    if (guardando) return;
    if (nombre.trim().length < 3) {
      setCampos({ nombre: 'El nombre debe tener al menos 3 caracteres.' });
      document.getElementById('nombre')?.focus();
      return;
    }
    setGuardando(true);
    setError('');
    setCampos({});
    try {
      const base = { nombre: nombre.trim(), precio: Number(precio || 0), descripcion: descripcion.trim() };
      const item = esMoto
        ? await crearMoto({ ...base, tipo: tipoMoto, marca: marca.trim(), modelo: modelo.trim(), anio, cilindrada: cc ?? 0 })
        : await crearProducto({ ...base, categoria: familia, subcategoria: sub, marca: marca.trim() || 'Genérico', stock: stock ?? 0, ...(sku.trim() ? { sku: sku.trim() } : {}) });
      onCreado(item);
      navigate(`/admin/editar/${item.tipo}/${item.id}`, { replace: true, state: { creado: true } });
    } catch (err) {
      onError(err);
      setError(err instanceof Error ? err.message : 'No se pudo crear.');
      const errores = (err as { campos?: Record<string, string> }).campos ?? {};
      setCampos(errores);
      enfocarPrimerError(errores, [['nombre', 'nombre'], ['tipo', 'tipo'], ['marca', 'marca'], ['modelo', 'modelo'], ['anio', 'anio'], ['cilindrada', 'cc'], ['subcategoria', 'subcategoria'], ['precio', 'precio'], ['sku', 'sku']]);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={crear} className="space-y-6">
      <Link to="/admin/productos" className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Productos
      </Link>
      <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
        {esMoto ? 'Nueva' : 'Nuevo'} <span className="text-marca-claro">{esMoto ? 'moto' : 'producto'}</span>
      </h1>
      <p className="text-sm text-suave">Completa lo básico. Al crearlo se abre su ficha para agregar la foto y el resto de los datos.</p>

      <Bloque titulo="Datos principales">
        <Campo id="nombre" etiqueta="Nombre" ayuda="La dirección de la página se arma sola con el nombre." error={campos.nombre}>
          <Texto id="nombre" valor={nombre} onCambio={setNombre} max={120} />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          {esMoto ? (
            <>
              <Campo id="tipo" etiqueta="Tipo"><Seleccion id="tipo" valor={tipoMoto} onCambio={(v) => setTipoMoto(v as TipoMoto)} opciones={TIPOS_MOTO.map((t) => ({ valor: t, etiqueta: NOMBRE_TIPO[t] }))} /></Campo>
              <Campo id="marca" etiqueta="Marca" error={campos.marca}><Texto id="marca" valor={marca} onCambio={setMarca} max={60} /></Campo>
              <Campo id="modelo" etiqueta="Modelo" error={campos.modelo}><Texto id="modelo" valor={modelo} onCambio={setModelo} max={60} /></Campo>
              <Campo id="anio" etiqueta="Año" error={campos.anio}><Numero id="anio" valor={anio} onCambio={setAnio} max={2100} /></Campo>
              <Campo id="cc" etiqueta="Cilindrada (cc)" error={campos.cilindrada}><Numero id="cc" valor={cc} onCambio={setCc} max={3000} /></Campo>
            </>
          ) : (
            <>
              <Campo id="familia" etiqueta="Familia">
                <Seleccion id="familia" valor={familia} onCambio={(v) => { setFamilia(v as FamiliaId); setSub(FAMILIAS.find((f) => f.id === v)?.subcategorias[0]?.slug ?? ''); }} opciones={FAMILIAS.map((f) => ({ valor: f.id, etiqueta: f.nombre }))} />
              </Campo>
              <Campo id="subcategoria" etiqueta="Subcategoría" error={campos.subcategoria}>
                <Seleccion id="subcategoria" valor={sub} onCambio={setSub} opciones={subcats.map((s) => ({ valor: s.slug, etiqueta: s.nombre }))} />
              </Campo>
              <Campo id="marca" etiqueta="Marca" ayuda='Vacío = "Genérico"'><Texto id="marca" valor={marca} onCambio={setMarca} max={60} /></Campo>
              <Campo id="sku" etiqueta="SKU o código (opcional)" ayuda="El del sistema de inventario del local." error={campos.sku}><Texto id="sku" valor={sku} onCambio={setSku} max={60} /></Campo>
              <Campo id="stock" etiqueta="Stock (unidades)"><Numero id="stock" valor={stock} onCambio={setStock} max={1000000} /></Campo>
            </>
          )}
          <Campo id="precio" etiqueta="Precio (CLP)" ayuda={esMoto ? '0 = "Precio a consultar"' : undefined} error={campos.precio}>
            <PrecioInput id="precio" valor={precio} onCambio={setPrecio} />
          </Campo>
        </div>
        <Campo id="descripcion" etiqueta="Descripción (opcional)">
          <Texto id="descripcion" valor={descripcion} onCambio={setDescripcion} multilinea max={3000} />
        </Campo>
      </Bloque>

      <Mensajes error={error} />
      <button type="submit" aria-disabled={guardando} className="w-full rounded-xl bg-marca py-3 font-titulo text-lg font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50 sm:w-auto sm:px-8">
        {guardando ? 'Creando…' : esMoto ? 'Crear moto' : 'Crear producto'}
      </button>
    </form>
  );
}
