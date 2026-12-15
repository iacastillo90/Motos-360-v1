import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useDropzone } from 'react-dropzone';
import imageCompression from 'browser-image-compression';
import {
  Save,
  ArrowLeft,
  Upload,
  Star,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Eye,
  Info,
  DollarSign,
  Percent,
  Plus,
  X,
  FileText,
  Boxes,
  HelpCircle,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useAdminToast } from '../context/AdminToastContext';
import { adminDataService } from '../services';
import type { AdminProducto, ProductoImagen } from '../types';
import { CATEGORIAS_ADMIN, categoriaAdmin, urlEnTienda } from '../catalogoAdmin';

// Categorías: las mismas de la tienda (src/data/categorias.ts) más motos 0 km

/** "Honda CB190R (2018-2024)" → { marca, modelo, anios }. "Todos" deja la lista de años vacía. */
function leerCompatibilidad(texto: string) {
  const m = texto.match(/^(\S+)\s+(.+?)\s*\(([^)]*)\)\s*$/);
  const marca = m ? m[1] : texto.split(' ')[0];
  const modelo = m ? m[2] : texto.split(' ').slice(1).join(' ');
  const rango = (m ? m[3] : '').trim();
  let anios: number[] = [];
  const desdeHasta = rango.match(/^(\d{4})\s*-\s*(\d{4})$/);
  if (desdeHasta) {
    const [a, b] = [Number(desdeHasta[1]), Number(desdeHasta[2])].sort((x, y) => x - y);
    anios = Array.from({ length: b - a + 1 }, (_, i) => a + i);
  } else {
    anios = (rango.match(/\d{4}/g) || []).map(Number);
  }
  return { marca, modelo, anios };
}

const MARCAS_POPULARES = [
  'Honda',
  'Yamaha',
  'Suzuki',
  'Kawasaki',
  'Bajaj',
  'KTM',
  'Motul',
  'Maxima Racing Oils',
  'NPC Japan',
  'Braking / BF',
  'NGK Spark Plugs',
  'Quick Starter',
  'Sovkó',
  'D.I.D',
  'Ipone',
];

// Zod schema with Spanish validation
const productoSchema = z
  .object({
    nombre: z
      .string()
      .min(3, 'El nombre debe tener al menos 3 caracteres')
      .max(120, 'Máximo 120 caracteres'),
    sku: z
      .string()
      .min(3, 'El SKU es obligatorio')
      .regex(/^[A-Z0-9-]+$/, 'El SKU debe contener solo mayúsculas, números y guiones'),
    categoria: z.string().min(1, 'Selecciona una categoría'),
    subcategoria: z.string().min(1, 'Selecciona una subcategoría'),
    marca: z.string().min(1, 'Selecciona o ingresa la marca'),
    descripcion: z.string().min(10, 'La descripción debe tener al menos 10 caracteres'),
    descripcionCorta: z
      .string()
      .max(160, 'La descripción corta no puede superar los 160 caracteres')
      .optional(),
    precio: z.coerce.number().min(100, 'El precio debe ser mayor a $100'),
    precioOferta: z.coerce.number().optional().nullable(),
    costo: z.coerce.number().min(0, 'El costo no puede ser negativo'),
    stock: z.coerce.number().min(0, 'El stock no puede ser negativo'),
    stockMinimo: z.coerce.number().min(0, 'El stock mínimo no puede ser negativo'),
    ubicacionBodega: z.string().optional(),
    estado: z.enum(['borrador', 'publicado', 'archivado']),
    destacado: z.boolean().default(false),
  })
  .refine(
    (data) => {
      if (data.precioOferta && data.precioOferta >= data.precio) {
        return false;
      }
      return true;
    },
    {
      message: 'El precio de oferta debe ser estrictamente menor al precio normal.',
      path: ['precioOferta'],
    }
  );

type ProductoFormValues = z.infer<typeof productoSchema>;

export function ProductoEditorPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id && id !== 'nuevo');
  const navigate = useNavigate();
  const { isAdmin } = useAdminAuth();
  const { showToast } = useAdminToast();

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [imagenes, setImagenes] = useState<ProductoImagen[]>([]);
  const [imageWarning, setImageWarning] = useState<string | null>(null);

  // Compatibilities
  const [isUniversal, setIsUniversal] = useState(false);
  const [compatibilidades, setCompatibilidades] = useState<string[]>([]);
  const [newCompatBrand, setNewCompatBrand] = useState('Honda');
  const [newCompatModel, setNewCompatModel] = useState('');
  const [newCompatYears, setNewCompatYears] = useState('2018-2024');

  // Moto technical specs
  const [cilindrada, setCilindrada] = useState('150 cc');
  const [potencia, setPotencia] = useState('12.5 HP');
  const [peso, setPeso] = useState('130 kg');
  const [frenos, setFrenos] = useState('Disco delantero / Tambor trasero');
  const [transmision, setTransmision] = useState('Mecánica 5 velocidades');
  const [tipoMoto, setTipoMoto] = useState('Calle / Urbana');

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<any>({
    resolver: zodResolver(productoSchema),
    defaultValues: {
      nombre: '',
      sku: '',
      categoria: 'repuestos',
      subcategoria: 'frenos',
      marca: '',
      descripcion: '',
      descripcionCorta: '',
      precio: 18900,
      precioOferta: null,
      costo: 11500,
      stock: 12,
      stockMinimo: 3,
      ubicacionBodega: 'Pasillo A-01',
      estado: 'publicado',
      destacado: false,
    },
  });

  const watchedCategoria = watch('categoria');
  const watchedPrecio = watch('precio') || 0;
  const watchedCosto = watch('costo') || 0;
  const watchedPrecioOferta = watch('precioOferta');
  const watchedNombre = watch('nombre');
  const watchedSku = watch('sku');
  const watchedMarca = watch('marca');
  const watchedDescripcionCorta = watch('descripcionCorta');
  const watchedEstado = watch('estado');
  const watchedDestacado = watch('destacado');

  // Margin calculation
  const effectivePrice = watchedPrecioOferta || watchedPrecio;
  const margenMonto = effectivePrice - watchedCosto;
  const margenPct = effectivePrice > 0 ? ((margenMonto / effectivePrice) * 100).toFixed(1) : '0';

  // Load existing product
  useEffect(() => {
    if (isEditing && id) {
      adminDataService
        .getProductoById(id)
        .then((prod) => {
          if (prod) {
            reset({
              nombre: prod.nombre,
              sku: prod.sku,
              categoria: prod.categoria,
              subcategoria: prod.subcategoria,
              marca: prod.marca,
              descripcion: prod.descripcion,
              descripcionCorta: prod.descripcionCorta || '',
              precio: prod.precio,
              precioOferta: prod.precioOferta || null,
              costo: prod.costo,
              stock: prod.stock,
              stockMinimo: prod.stockMinimo,
              ubicacionBodega: prod.ubicacionBodega || '',
              estado: prod.estado,
              destacado: prod.destacado || false,
            });
            setImagenes(prod.imagenes || []);
            if (prod.compatibilidad) {
              setCompatibilidades(
                prod.compatibilidad.map(
                  (c) =>
                    `${c.marca} ${c.modelo} (${
                      c.anios?.length ? `${Math.min(...c.anios)}-${Math.max(...c.anios)}` : 'Todos'
                    })`
                )
              );
            }
            if (prod.esUniversal) {
              setIsUniversal(true);
            }
            if (prod.fichaTecnica) {
              setCilindrada(prod.fichaTecnica.cilindrada ? String(prod.fichaTecnica.cilindrada) : '150');
              setPotencia(prod.fichaTecnica.potencia || '');
              setPeso(prod.fichaTecnica.peso || '');
              setFrenos(prod.fichaTecnica.frenos || '');
              setTransmision(prod.fichaTecnica.transmision || '');
              setTipoMoto(prod.fichaTecnica.tipo || '');
            }
          } else {
            showToast('error', 'Producto no encontrado');
            navigate('/admin/productos');
          }
        })
        .finally(() => setLoading(false));
    }
  }, [id, isEditing, reset, navigate, showToast]);

  // Autogenerate SKU for new products based on category prefix
  const handleGenerateSku = () => {
    const prefix = categoriaAdmin(watchedCategoria)?.prefijoSku || 'PRD';
    const rand = Math.floor(1000 + Math.random() * 9000);
    setValue('sku', `${prefix}-${rand}`);
  };

  // Image dropzone with compression
  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      setImageWarning(null);
      if (imagenes.length + acceptedFiles.length > 8) {
        showToast('error', 'Máximo 8 imágenes por producto.');
        return;
      }

      for (const file of acceptedFiles) {
        try {
          // Check resolution
          const img = new Image();
          const objUrl = URL.createObjectURL(file);
          img.src = objUrl;
          await new Promise((resolve) => {
            img.onload = () => resolve(true);
          });

          if (img.width < 800 || img.height < 800) {
            setImageWarning(
              'Una o más imágenes tienen resolución menor a 800 px. Se recomienda al menos 1000x1000 px para alta fidelidad.'
            );
          }

          // Browser compression to WebP (max 1600px)
          const options = {
            maxSizeMB: 0.12,
            maxWidthOrHeight: 1000,
            useWebWorker: true,
            fileType: 'image/webp' as const,
          };
          const compressedFile = await imageCompression(file, options);
          const reader = new FileReader();
          reader.onload = (e) => {
            const dataUrl = e.target?.result as string;
            setImagenes((prev) => [
              ...prev,
              {
                id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                productoId: id || 'nuevo',
                url: dataUrl,
                orden: prev.length,
                esPrincipal: prev.length === 0,
              },
            ]);
          };
          reader.readAsDataURL(compressedFile);
        } catch (err: any) {
          showToast('error', 'Error al procesar imagen: ' + err.message);
        }
      }
    },
    [imagenes, showToast]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
      'image/webp': ['.webp'],
    },
    maxSize: 5 * 1024 * 1024,
  });

  const setMainImage = (index: number) => {
    setImagenes((prev) =>
      prev.map((img, i) => ({
        ...img,
        esPrincipal: i === index,
      }))
    );
  };

  const removeImage = (index: number) => {
    setImagenes((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length > 0 && !next.some((img) => img.esPrincipal)) {
        next[0].esPrincipal = true;
      }
      return next;
    });
  };

  const addCompat = () => {
    if (!newCompatModel.trim()) return;
    const item = `${newCompatBrand} ${newCompatModel.trim()} (${newCompatYears})`;
    if (!compatibilidades.includes(item)) {
      setCompatibilidades([...compatibilidades, item]);
      setNewCompatModel('');
    }
  };

  const removeCompat = (index: number) => {
    setCompatibilidades(compatibilidades.filter((_, i) => i !== index));
  };

  // Submit Handler
  const onSubmit = async (data: any) => {
    if (data.estado === 'publicado' && imagenes.length === 0) {
      showToast(
        'error',
        'Se requiere al menos 1 imagen para publicar el producto en el catálogo.'
      );
      return;
    }

    try {
      setSaving(true);
      const mappedCompat = isUniversal
        ? []
        : compatibilidades.map(leerCompatibilidad);

      const payload: any = {
        ...data,
        imagenes: imagenes.map((img, i) => ({
          url: img.url,
          orden: img.orden ?? i,
          esPrincipal: img.esPrincipal ?? (i === 0),
        })),
        compatibilidad: mappedCompat,
        esUniversal: isUniversal,
      };

      if (data.categoria === 'motos') {
        payload.fichaTecnica = {
          cilindrada: parseInt(cilindrada, 10) || 150,
          potencia,
          peso,
          frenos,
          transmision,
          tipo: data.subcategoria || tipoMoto,
        };
      }

      if (isEditing && id) {
        await adminDataService.updateProducto(id, payload);
        showToast('success', 'Cambios guardados. Ya se ven en la tienda.');
      } else {
        await adminDataService.createProducto(payload);
        showToast('success', data.estado === 'publicado' ? 'Producto creado y publicado en la tienda.' : 'Producto guardado como borrador.');
      }

      navigate('/admin/productos');
    } catch (err: any) {
      showToast('error', 'Error al guardar producto: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-xs text-[#5B5650] animate-pulse">
        Cargando información del producto...
      </div>
    );
  }

  const mainImageUrl =
    imagenes.find((img) => img.esPrincipal)?.url ||
    imagenes[0]?.url ||
    '/img/placeholder-part.jpg';

  return (
    <div className="space-y-6 pb-16">
      {/* Top action header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/productos"
            className="p-2 rounded-xl bg-white border border-[#E4DDD6] text-[#5B5650] hover:text-[#141414] hover:border-naranja shadow-sm transition-colors"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <h1 className="font-titulo text-2xl font-black text-[#141414] uppercase tracking-tight">
              {isEditing ? `Editar Producto: ${watchedSku}` : 'Nuevo Producto'}
            </h1>
            <p className="text-xs text-[#5B5650]">
              Completa los datos técnicos, fotos y precios para el catálogo en línea.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {isEditing && id && (
            <a
              href={urlEnTienda({ id, categoria: watchedCategoria })}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-xl border border-[#E4DDD6] bg-white text-xs font-semibold text-[#5B5650] hover:bg-[#F7F4F0]"
            >
              Ver en la tienda
            </a>
          )}
          <Link
            to="/admin/productos"
            className="px-4 py-2 rounded-xl border border-[#E4DDD6] bg-white text-xs font-semibold text-[#5B5650] hover:bg-[#F7F4F0]"
          >
            Cancelar
          </Link>
          <button
            type="button"
            onClick={handleSubmit(onSubmit)}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#F05212] px-5 py-2.5 text-xs font-bold text-white uppercase tracking-wider hover:bg-[#d8460c] transition-all shadow-md active:scale-95 disabled:opacity-50"
          >
            <Save size={15} />
            {saving ? 'Guardando...' : isEditing ? 'Actualizar Producto' : 'Crear Producto'}
          </button>
        </div>
      </div>

      {/* Main Grid: Form (2 cols) + Live Preview Card (1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* FORM COLUMN (2 Cols) */}
        <div className="lg:col-span-2 space-y-6">
          {/* SECTION 1: IMÁGENES */}
          <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-titulo text-base font-bold text-[#141414] uppercase flex items-center gap-2">
                  <Upload size={16} className="text-[#F05212]" />
                  1. Galería de Imágenes (Hasta 8)
                </h2>
                <p className="text-xs text-[#5B5650]">
                  Arrastra o haz clic. Se achican solas para que carguen rápido. La marcada como principal es la que se ve en la tienda.
                </p>
              </div>
              <span className="text-xs font-mono font-bold text-[#5B5650]">
                {imagenes.length} / 8
              </span>
            </div>

            {imageWarning && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 text-[#D98E04] text-xs border border-amber-200">
                <AlertTriangle size={16} className="shrink-0" />
                <span>{imageWarning}</span>
              </div>
            )}

            {/* Dropzone Area */}
            <div
              {...getRootProps()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-colors ${
                isDragActive
                  ? 'border-[#F05212] bg-orange-50'
                  : 'border-[#E4DDD6] bg-[#F7F4F0] hover:border-[#F05212]'
              }`}
            >
              <input {...getInputProps()} />
              <Upload size={32} className="mx-auto text-[#F05212] mb-2" />
              <p className="text-xs font-bold text-[#141414]">
                Arrastra aquí tus imágenes o{' '}
                <span className="text-[#F05212] underline">selecciona desde tu equipo</span>
              </p>
              <p className="text-[11px] text-[#5B5650] mt-1">
                JPG, PNG o WebP. Máximo 5 MB por archivo.
              </p>
            </div>

            {/* Image Preview List */}
            {imagenes.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                {imagenes.map((img, idx) => (
                  <div
                    key={img.id || idx}
                    className={`relative rounded-2xl border p-2 bg-[#F7F4F0] group transition-all ${
                      img.esPrincipal ? 'border-[#F05212] ring-2 ring-orange-200' : 'border-[#E4DDD6]'
                    }`}
                  >
                    <div className="aspect-square rounded-xl overflow-hidden bg-white flex items-center justify-center">
                      <img
                        src={img.url}
                        alt=""
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>

                    {/* Actions overlay */}
                    <div className="mt-2 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setMainImage(idx)}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded flex items-center gap-1 transition-colors ${
                          img.esPrincipal
                            ? 'bg-[#F05212] text-white'
                            : 'bg-white text-[#5B5650] hover:text-[#141414]'
                        }`}
                        title="Marcar como imagen principal"
                      >
                        <Star size={11} fill={img.esPrincipal ? 'white' : 'none'} />
                        {img.esPrincipal ? 'Principal' : 'Elegir'}
                      </button>

                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        className="p-1 rounded text-[#5B5650] hover:text-[#C0392B] hover:bg-red-50"
                        title="Eliminar imagen"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SECTION 2: INFORMACIÓN BÁSICA */}
          <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm space-y-4">
            <h2 className="font-titulo text-base font-bold text-[#141414] uppercase">
              2. Información Básica & Categoría
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Nombre del Producto *
                </label>
                <input
                  type="text"
                  {...register('nombre')}
                  placeholder="Ej: Pastillas de Freno Sinterizadas Delanteras"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs text-[#141414] focus:bg-white focus:outline-none focus:border-[#F05212]"
                />
                {errors.nombre?.message && (
                  <p className="text-[11px] text-[#C0392B] mt-1">{String(errors.nombre.message)}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold uppercase text-[#5B5650]">
                    SKU *
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateSku}
                    className="text-[10px] text-[#F05212] hover:underline flex items-center gap-1 font-semibold"
                  >
                    <Sparkles size={11} /> Generar
                  </button>
                </div>
                <input
                  type="text"
                  {...register('sku')}
                  placeholder="FRE-0042"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] font-mono text-xs uppercase font-bold text-[#141414] focus:bg-white focus:outline-none focus:border-[#F05212]"
                />
                {errors.sku?.message && (
                  <p className="text-[11px] text-[#C0392B] mt-1">{String(errors.sku.message)}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Categoría */}
              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Categoría *
                </label>
                <select
                  {...register('categoria')}
                  onChange={(e) => {
                    const cat = e.target.value;
                    setValue('categoria', cat);
                    const subList = categoriaAdmin(cat)?.subcategorias || [];
                    setValue('subcategoria', subList[0]?.slug || '');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F05212]"
                >
                  {CATEGORIAS_ADMIN.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.nombre}
                    </option>
                  ))}
                </select>
              </div>

              {/* Subcategoría dependiente */}
              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Subcategoría *
                </label>
                <select
                  {...register('subcategoria')}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F05212]"
                >
                  {(categoriaAdmin(watchedCategoria)?.subcategorias || []).map((sub) => (
                    <option key={sub.slug} value={sub.slug}>
                      {sub.nombre}
                    </option>
                  ))}
                </select>
              </div>

              {/* Marca */}
              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Marca *
                </label>
                <input
                  type="text"
                  list="marcas-list"
                  {...register('marca')}
                  placeholder="Ej: Braking / BF"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs text-[#141414] focus:bg-white focus:outline-none focus:border-[#F05212]"
                />
                <datalist id="marcas-list">
                  {MARCAS_POPULARES.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
                {errors.marca?.message && (
                  <p className="text-[11px] text-[#C0392B] mt-1">{String(errors.marca.message)}</p>
                )}
              </div>
            </div>
          </div>

          {/* SECTION 3: DESCRIPCIÓN */}
          <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm space-y-4">
            <h2 className="font-titulo text-base font-bold text-[#141414] uppercase">
              3. Descripción & SEO
            </h2>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold uppercase text-[#5B5650]">
                  Descripción Corta (Cards y Resumen SEO)
                </label>
                <span className="text-[11px] font-mono text-[#5B5650]">
                  {watchedDescripcionCorta?.length || 0} / 160
                </span>
              </div>
              <input
                type="text"
                maxLength={160}
                {...register('descripcionCorta')}
                placeholder="Resumen atractivo para la vista en tarjeta y motores de búsqueda..."
                className="w-full px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs focus:bg-white focus:outline-none focus:border-[#F05212]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                Descripción Completa del Producto *
              </label>
              <textarea
                rows={4}
                {...register('descripcion')}
                placeholder="Especificaciones, material, procedencia, recomendaciones de instalación..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs focus:bg-white focus:outline-none focus:border-[#F05212]"
              />
              {errors.descripcion?.message && (
                <p className="text-[11px] text-[#C0392B] mt-1">{String(errors.descripcion.message)}</p>
              )}
            </div>
          </div>

          {/* SECTION 4: COMPATIBILIDAD */}
          <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-titulo text-base font-bold text-[#141414] uppercase">
                  4. Compatibilidad con Motos
                </h2>
                <p className="text-xs text-[#5B5650]">
                  Define las marcas y modelos compatibles para el filtro de garage del cliente.
                </p>
              </div>
              <label className="flex items-center gap-2 cursor-pointer bg-[#F7F4F0] px-3 py-1.5 rounded-xl border border-[#E4DDD6]">
                <input
                  type="checkbox"
                  checked={isUniversal}
                  onChange={(e) => setIsUniversal(e.target.checked)}
                  className="rounded text-[#F05212] focus:ring-[#F05212]"
                />
                <span className="text-xs font-bold text-[#141414]">Compatible Universal</span>
              </label>
            </div>

            {!isUniversal && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={newCompatBrand}
                    onChange={(e) => setNewCompatBrand(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold"
                  >
                    <option value="Honda">Honda</option>
                    <option value="Yamaha">Yamaha</option>
                    <option value="Suzuki">Suzuki</option>
                    <option value="Kawasaki">Kawasaki</option>
                    <option value="Bajaj">Bajaj</option>
                    <option value="KTM">KTM</option>
                    <option value="Haojue">Haojue</option>
                  </select>

                  <input
                    type="text"
                    value={newCompatModel}
                    onChange={(e) => setNewCompatModel(e.target.value)}
                    placeholder="Modelo (ej: CB190R, FZ-16)"
                    className="px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs flex-1 min-w-[140px]"
                  />

                  <input
                    type="text"
                    value={newCompatYears}
                    onChange={(e) => setNewCompatYears(e.target.value)}
                    placeholder="Años (ej: 2016-2024)"
                    className="px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs w-28 font-mono"
                  />

                  <button
                    type="button"
                    onClick={addCompat}
                    className="px-3 py-2 rounded-xl bg-[#151311] text-white text-xs font-bold hover:bg-black flex items-center gap-1"
                  >
                    <Plus size={14} /> Agregar
                  </button>
                </div>

                {/* Compatibility Chips */}
                <div className="flex flex-wrap gap-2 pt-2">
                  {compatibilidades.map((c, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-100 border border-stone-200 text-xs font-mono text-[#141414]"
                    >
                      {c}
                      <button
                        type="button"
                        onClick={() => removeCompat(i)}
                        className="text-stone-400 hover:text-red-600"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                  {compatibilidades.length === 0 && (
                    <p className="text-xs text-[#5B5650] italic">
                      No se han agregado motos compatibles aún.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* SECTION 5: PRECIOS & MARGEN */}
          <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm space-y-4">
            <h2 className="font-titulo text-base font-bold text-[#141414] uppercase">
              5. Precios & Margen Comercial
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Precio de Venta ($ CLP) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#5B5650]">
                    $
                  </span>
                  <input
                    type="number"
                    step="100"
                    {...register('precio')}
                    className="w-full pl-7 pr-3 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] font-mono text-xs font-bold text-[#141414] focus:bg-white focus:outline-none focus:border-[#F05212]"
                  />
                </div>
                {errors.precio?.message && (
                  <p className="text-[11px] text-[#C0392B] mt-1">{String(errors.precio.message)}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Precio de Oferta ($ CLP)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#5B5650]">
                    $
                  </span>
                  <input
                    type="number"
                    step="100"
                    {...register('precioOferta')}
                    placeholder="Opcional"
                    className="w-full pl-7 pr-3 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] font-mono text-xs font-bold text-[#F05212] focus:bg-white focus:outline-none focus:border-[#F05212]"
                  />
                </div>
                {errors.precioOferta?.message && (
                  <p className="text-[11px] text-[#C0392B] mt-1">{String(errors.precioOferta.message)}</p>
                )}
              </div>

              {/* Costo: Visible only for Admin */}
              {isAdmin ? (
                <div>
                  <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                    Costo Proveedor (Solo Admin)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#5B5650]">
                      $
                    </span>
                    <input
                      type="number"
                      step="100"
                      {...register('costo')}
                      className="w-full pl-7 pr-3 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] font-mono text-xs font-bold text-stone-700 focus:bg-white focus:outline-none focus:border-[#F05212]"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-stone-100 rounded-xl text-xs text-[#5B5650] flex items-center justify-center">
                  Costos ocultos para vendedor
                </div>
              )}
            </div>

            {/* Margin visualizer for Admin */}
            {isAdmin && (
              <div className="p-4 rounded-2xl bg-orange-50/70 border border-orange-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-[#5B5650] uppercase">
                    Margen Estimado de Ganancia
                  </span>
                  <div className="font-mono text-lg font-black text-[#F05212] mt-0.5">
                    ${margenMonto.toLocaleString('es-CL')}{' '}
                    <span className="text-xs text-stone-600 font-semibold">({margenPct}%)</span>
                  </div>
                </div>
                <div className="text-right text-[11px] text-[#5B5650]">
                  Precio Efectivo: ${effectivePrice.toLocaleString('es-CL')}
                  <br />
                  Costo Base: ${watchedCosto.toLocaleString('es-CL')}
                </div>
              </div>
            )}
          </div>

          {/* SECTION 6: FICHA TÉCNICA (SOLO SI CATEGORIA === MOTOS) */}
          {watchedCategoria === 'motos' && (
            <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm space-y-4">
              <h2 className="font-titulo text-base font-bold text-[#141414] uppercase">
                6. Ficha Técnica de la Motocicleta
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                    Cilindrada
                  </label>
                  <input
                    type="text"
                    value={cilindrada}
                    onChange={(e) => setCilindrada(e.target.value)}
                    placeholder="Ej: 162.7 cc"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4DDD6] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                    Potencia
                  </label>
                  <input
                    type="text"
                    value={potencia}
                    onChange={(e) => setPotencia(e.target.value)}
                    placeholder="Ej: 14.9 HP @ 8,500 rpm"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4DDD6] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                    Peso en seco
                  </label>
                  <input
                    type="text"
                    value={peso}
                    onChange={(e) => setPeso(e.target.value)}
                    placeholder="Ej: 135 kg"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4DDD6] text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                    Frenos
                  </label>
                  <input
                    type="text"
                    value={frenos}
                    onChange={(e) => setFrenos(e.target.value)}
                    placeholder="Ej: Disco delantero 240mm / Tambor trasero"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4DDD6] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                    Transmisión
                  </label>
                  <input
                    type="text"
                    value={transmision}
                    onChange={(e) => setTransmision(e.target.value)}
                    placeholder="Ej: Mecánica de 5 velocidades"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4DDD6] text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECTION 7: STOCK & BODEGA */}
          <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm space-y-4">
            <h2 className="font-titulo text-base font-bold text-[#141414] uppercase">
              7. Control de Stock & Bodega
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  {isEditing ? 'Unidades en bodega *' : 'Unidades iniciales *'}
                </label>
                <input
                  type="number"
                  {...register('stock')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] font-mono text-xs font-bold text-[#141414] focus:bg-white focus:outline-none focus:border-[#F05212]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Stock Mínimo (Alerta) *
                </label>
                <input
                  type="number"
                  {...register('stockMinimo')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] font-mono text-xs font-bold text-[#141414] focus:bg-white focus:outline-none focus:border-[#F05212]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Ubicación Física en Bodega
                </label>
                <input
                  type="text"
                  {...register('ubicacionBodega')}
                  placeholder="Ej: Pasillo A-02, Estante 4"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs text-[#141414] focus:bg-white focus:outline-none focus:border-[#F05212]"
                />
              </div>
            </div>
          </div>

          {/* SECTION 8: PUBLICACIÓN */}
          <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm space-y-4">
            <h2 className="font-titulo text-base font-bold text-[#141414] uppercase">
              8. Estado de Publicación & Destacado
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Estado
                </label>
                <select
                  {...register('estado')}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-bold uppercase text-[#141414]"
                >
                  <option value="publicado">Publicado (Visible en tienda)</option>
                  <option value="borrador">Borrador (Oculto)</option>
                  <option value="archivado">Archivado (Descontinuado)</option>
                </select>
              </div>

              <div className="pt-4 sm:pt-0">
                <label className="flex items-center gap-3 cursor-pointer p-3 rounded-2xl bg-[#F7F4F0] border border-[#E4DDD6]">
                  <input
                    type="checkbox"
                    {...register('destacado')}
                    className="rounded text-[#F05212] focus:ring-[#F05212] h-4 w-4"
                  />
                  <div>
                    <span className="text-xs font-bold text-[#141414] block">
                      Destacar en Página de Inicio
                    </span>
                    <span className="text-[10px] text-[#5B5650]">
                      Aparece en la sección destacada de la portada de Motos 360.
                    </span>
                  </div>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: LIVE STORE PREVIEW */}
        <div className="sticky top-24 space-y-4">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-[#5B5650] px-1">
            <span className="flex items-center gap-1.5">
              <Eye size={14} className="text-[#F05212]" />
              Vista Previa en Tienda
            </span>
            <span className="text-[10px] font-mono text-stone-400">En tiempo real</span>
          </div>

          {/* Public Product Card Simulation */}
          <div className="bg-[#151311] text-white rounded-3xl p-5 border border-white/10 shadow-2xl relative overflow-hidden group">
            {watchedDestacado && (
              <span className="absolute top-4 left-4 z-10 px-2 py-0.5 rounded-full bg-[#F05212] text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm">
                <Star size={10} fill="white" /> Destacado
              </span>
            )}

            {watchedEstado === 'borrador' && (
              <span className="absolute top-4 right-4 z-10 px-2 py-0.5 rounded-md bg-stone-700 text-stone-300 text-[10px] font-bold uppercase">
                Borrador
              </span>
            )}

            {/* Image box */}
            <div className="aspect-square w-full rounded-2xl bg-[#221f1d] p-6 mb-4 flex items-center justify-center relative overflow-hidden border border-white/5">
              <img
                src={mainImageUrl}
                alt={watchedNombre || 'Producto'}
                className="max-h-full max-w-full object-contain"
              />
            </div>

            {/* Card Content */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-white/50">
                <span className="font-mono font-bold">{watchedSku || 'SKU-0000'}</span>
                <span className="font-semibold uppercase text-naranja">
                  {watchedMarca || 'MOTOS 360'}
                </span>
              </div>

              <h3 className="font-titulo text-sm font-bold text-white line-clamp-2 h-10">
                {watchedNombre || 'Nombre del producto'}
              </h3>

              <p className="text-[11px] text-white/60 line-clamp-2">
                {watchedDescripcionCorta || 'Descripción corta para visualización rápida de clientes.'}
              </p>

              {/* Price section */}
              <div className="pt-2 flex items-baseline justify-between border-t border-white/10">
                <div>
                  {watchedPrecioOferta ? (
                    <div>
                      <span className="font-mono text-lg font-black text-naranja">
                        ${Number(watchedPrecioOferta).toLocaleString('es-CL')}
                      </span>
                      <span className="font-mono text-xs text-white/40 line-through ml-2">
                        ${Number(watchedPrecio).toLocaleString('es-CL')}
                      </span>
                    </div>
                  ) : (
                    <span className="font-mono text-lg font-black text-white">
                      ${Number(watchedPrecio).toLocaleString('es-CL')}
                    </span>
                  )}
                </div>

                <span className="text-[10px] font-mono text-white/40">IVA Incl.</span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-[#E4DDD6] text-xs text-[#5B5650] space-y-1.5 shadow-sm">
            <div className="flex items-center gap-1.5 text-[#141414] font-bold">
              <Info size={14} className="text-[#2563EB]" /> Recomendaciones
            </div>
            <p>• Asegúrate de que el precio de oferta sea real para atraer compradores en Lira.</p>
            <p>• Los productos con compatibilidad clara generan 3x más ventas en línea.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
