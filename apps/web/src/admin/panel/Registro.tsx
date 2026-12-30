/**
 * Panel → Registro (solo dueño): quién cambió qué y cuándo (productos, sitio, pedidos,
 * solicitudes y usuarios). Nunca muestra claves ni enlaces de recuperación: la API no los guarda.
 */
import { useCallback, useEffect, useState } from 'react';
import { ENTIDADES_AUDITORIA, type EntidadAuditoria } from '@motos360/shared';
import { listarCambios, type PaginaCambios } from './api';
import { Mensajes } from './campos';

const NOMBRE_ENTIDAD: Record<EntidadAuditoria, string> = {
  producto: 'Productos',
  moto: 'Motos',
  familia: 'Categorías',
  foto: 'Fotos',
  sitio: 'Sitio',
  pedido: 'Pedidos',
  solicitud: 'Solicitudes',
  usuario: 'Usuarios',
  asistente: 'Asistente',
  cliente: 'Clientes',
  testimonio: 'Testimonios',
};

const ACCIONES: Record<string, string> = {
  'item.editado': 'editó',
  'item.restaurado': 'restauró el original de',
  'item.ficha': 'editó la ficha de',
  'item.importado': 'actualizó desde Excel',
  'item.moto-agregada': 'agregó una moto compatible a',
  'item.moto-quitada': 'quitó una moto compatible de',
  'item.creado': 'creó',
  'item.borrado': 'borró',
  'inventario.entrada': 'registró una entrada de stock de',
  'inventario.merma': 'registró una merma de stock de',
  'inventario.ajuste': 'registró un ajuste de stock de',
  'familia.creada': 'creó la categoría',
  'familia.borrada': 'borró la categoría',
  'familia.editada': 'editó la categoría',
  'foto.subida': 'subió la foto',
  'foto.borrada': 'borró por falta de uso la foto',
  'sitio.editado': 'editó el contenido del',
  'testimonio.aprobado': 'aprobó el testimonio',
  'testimonio.rechazado': 'rechazó el testimonio',
  'testimonio.pendiente': 'volvió a revisión el testimonio',
  'testimonio.borrado': 'borró el testimonio',
  'pedido.estado': 'cambió el estado del pedido',
  'pedido.anulado': 'anuló el pedido',
  'pedido.editado': 'anotó en el pedido',
  'solicitud.estado': 'cambió el estado de la solicitud',
  'solicitud.archivada': 'archivó la solicitud',
  'solicitud.desarchivada': 'devolvió a la lista la solicitud',
  'solicitud.borrada': 'borró la solicitud',
  'usuario.creado': 'creó el usuario',
  'usuario.rol': 'cambió el rol de',
  'usuario.activado': 'reactivó a',
  'usuario.desactivado': 'desactivó a',
  'usuario.editado': 'editó a',
  'clave.cambiada': 'cambió la clave de',
  'clave.restablecida': 'creó una clave nueva por correo para',
  'asistente.encendido': 'encendió el',
  'asistente.apagado': 'apagó el',
  'asistente.editado': 'editó la configuración del',
  'asistente.ia-editada': 'cambió la inteligencia artificial del',
  'asistente.ia-token-guardado': 'guardó un token de inteligencia artificial del',
  'asistente.ia-token-borrado': 'borró un token de inteligencia artificial del',
  'asistente.pregunta': 'sumó una pregunta sin respuesta a una pregunta frecuente del',
  'asistente.pregunta-nueva': 'creó una pregunta frecuente del',
  'asistente.sinonimo': 'sumó un sinónimo al',
  'cliente.datos-entregados': 'descargó los datos de',
  'cliente.datos-borrados': 'borró los datos de',
  'solicitud.vencida': 'borró por antigüedad',
  'clientes.exportados': 'descargó la lista de clientes a',
  'asistente.conversacion-borrada': 'borró la conversación del asistente',
};

const fecha = (iso: string) => new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const detalleTexto = (d?: Record<string, string | number | boolean | null>) =>
  d ? Object.entries(d).map(([k, v]) => `${k}: ${v === true ? 'sí' : v === false ? 'no' : v}`).join(' · ') : '';

export function Registro({ onError }: { onError: (e: unknown) => void }) {
  const [entidad, setEntidad] = useState<EntidadAuditoria | ''>('');
  const [datos, setDatos] = useState<PaginaCambios | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(
    async (pagina = 1) => {
      setCargando(true);
      setError('');
      try {
        const r = await listarCambios({ entidad: entidad || undefined, pagina });
        setDatos((prev) => (pagina > 1 && prev ? { ...r, cambios: [...prev.cambios, ...r.cambios] } : r));
      } catch (e) {
        onError(e);
        setError(e instanceof Error ? e.message : 'No se pudo cargar el registro.');
      } finally {
        setCargando(false);
      }
    },
    [entidad, onError],
  );

  useEffect(() => {
    cargar(1);
  }, [cargar]);

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Quién cambió qué</p>
      <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
        Registro <span className="text-marca-claro">de cambios</span>
      </h1>
      <label className="mt-4 flex items-center gap-2 text-sm text-suave">
        Mostrar
        <select value={entidad} onChange={(e) => setEntidad(e.target.value as EntidadAuditoria | '')} className="rounded-lg border borde-campo bg-fondo px-2 py-1.5 text-sm text-texto">
          <option value="">Todo</option>
          {ENTIDADES_AUDITORIA.map((e) => <option key={e} value={e}>{NOMBRE_ENTIDAD[e]}</option>)}
        </select>
      </label>
      <div className="mt-4"><Mensajes error={error} /></div>
      {datos && (
        <>
          <p className="mt-2 font-mono text-[11px] uppercase tracking-widest text-suave" role="status">{datos.total} cambios</p>
          <ul className="mt-2 divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-superficie">
            {datos.cambios.map((c) => (
              <li key={c.id} className="p-3 text-sm sm:p-4">
                <p>
                  <span className="font-semibold">{c.quien}</span> {ACCIONES[c.accion] ?? c.accion} <span className="font-mono text-marca-claro">{c.entidadId}</span>
                </p>
                <p className="font-mono text-[11px] text-suave">
                  {fecha(c.en)}{c.detalle ? ` · ${detalleTexto(c.detalle)}` : ''}
                </p>
              </li>
            ))}
            {!datos.cambios.length && <li className="p-4 text-sm text-suave">Todavía no hay cambios registrados.</li>}
          </ul>
          {datos.pagina < datos.paginas && (
            <button onClick={() => !cargando && cargar(datos.pagina + 1)} aria-disabled={cargando} className="mt-4 rounded-lg border border-linea px-4 py-2 text-sm hover:border-marca aria-disabled:opacity-50">
              {cargando ? 'Cargando…' : 'Ver más'}
            </button>
          )}
        </>
      )}
    </>
  );
}
