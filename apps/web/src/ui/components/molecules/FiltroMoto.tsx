import React from 'react';
import { claveMoto, motosConRepuestos, type MotoBuscada, type Producto } from '@motos360/shared';

const selectCls = 'w-full min-w-0 rounded-md border borde-campo bg-hundido/60 px-3 py-2.5 text-sm text-texto focus:border-marca focus:outline-none disabled:opacity-50';

/** Desde el año próximo hacia atrás: las motos nuevas se venden con el año siguiente. */
const ANIOS = Array.from({ length: 50 }, (_, i) => new Date().getFullYear() + 1 - i);

/**
 * Filtro por marca, modelo, cilindrada y año. Las opciones salen de las motos que el dueño ya confirmó en
 * algún producto; mientras no haya ninguna, el filtro no aparece.
 */
export const FiltroMoto: React.FC<{ productos: Producto[]; moto: MotoBuscada | null; onCambio: (m: MotoBuscada | null) => void }> = ({ productos, moto, onCambio }) => {
  const marcas = motosConRepuestos(productos);
  if (!marcas.length) return null;
  const marca = moto && marcas.find((m) => claveMoto(m.marca) === claveMoto(moto.marca));
  const modelo = moto?.modelo && marca ? marca.modelos.find((m) => claveMoto(m.modelo) === claveMoto(moto.modelo!)) : undefined;
  const cilindradas = [...new Set((modelo ? [modelo] : (marca?.modelos ?? [])).flatMap((m) => m.cilindradas))].sort((a, b) => a - b);
  // Con cilindrada elegida quedan solo sus modelos (y los que no la tienen anotada)
  const modelos = (marca?.modelos ?? []).filter((m) => !moto?.cilindrada || !m.cilindradas.length || m.cilindradas.includes(moto.cilindrada));
  const cambiar = (c: Partial<MotoBuscada>) => onCambio({ ...moto!, ...c });

  return (
    <fieldset className="mb-6 rounded-lg border border-white/10 bg-superficie p-4">
      <legend className="px-1 font-mono text-[11px] uppercase tracking-widest text-suave">Filtrar por tu moto</legend>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="min-w-0">
          <label htmlFor="filtro-moto-marca" className="text-xs text-suave">Marca</label>
          <select id="filtro-moto-marca" className={`${selectCls} mt-1`} value={marca?.marca ?? ''} onChange={(e) => onCambio(e.target.value ? { marca: e.target.value } : null)}>
            <option value="">Todas</option>
            {/* Llegó por un enlace con una marca que no tiene nada confirmado */}
            {moto && !marca && <option value="">{moto.marca}</option>}
            {marcas.map((m) => <option key={m.marca} value={m.marca}>{m.marca}</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="filtro-moto-modelo" className="text-xs text-suave">Modelo</label>
          <select id="filtro-moto-modelo" className={`${selectCls} mt-1`} value={modelo?.modelo ?? ''} disabled={!marca} onChange={(e) => cambiar({ modelo: e.target.value || undefined, cilindrada: e.target.value ? undefined : moto?.cilindrada })}>
            <option value="">{marca ? 'Todos' : 'Elige la marca'}</option>
            {modelos.map((m) => <option key={m.modelo} value={m.modelo}>{m.modelo}</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="filtro-moto-cilindrada" className="text-xs text-suave">Cilindrada</label>
          <select id="filtro-moto-cilindrada" className={`${selectCls} mt-1`} value={moto?.cilindrada ?? ''} disabled={!cilindradas.length} onChange={(e) => cambiar({ cilindrada: Number(e.target.value) || undefined })}>
            <option value="">Todas</option>
            {moto?.cilindrada && !cilindradas.includes(moto.cilindrada) && <option value={moto.cilindrada}>{moto.cilindrada} cc</option>}
            {cilindradas.map((c) => <option key={c} value={c}>{c} cc</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="filtro-moto-anio" className="text-xs text-suave">Año</label>
          <select id="filtro-moto-anio" className={`${selectCls} mt-1`} value={moto?.anio ?? ''} disabled={!marca} onChange={(e) => cambiar({ anio: Number(e.target.value) || undefined })}>
            <option value="">Cualquiera</option>
            {moto?.anio && !ANIOS.includes(moto.anio) && <option value={moto.anio}>{moto.anio}</option>}
            {ANIOS.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
      </div>
    </fieldset>
  );
};
