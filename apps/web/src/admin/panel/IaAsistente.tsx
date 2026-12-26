/**
 * Panel → Asistente → Inteligencia artificial (tarea 9.3, docs/ASISTENTE-IA.md). Solo el dueño.
 * Elige entre el modo guiado y el modo con IA, el proveedor, el modelo, el tope de gasto y el token. El token se
 * escribe una vez: la API guarda la versión cifrada y devuelve solo los últimos 4 caracteres.
 */
import { useEffect, useState, type FormEvent } from 'react';
import {
  configIaSchema, FICHAS_IA, PROVEEDORES_IA, tokenIaSchema, type ConfigIa, type EstadoBusquedaIa, type ModoAsistente, type PanelIa, type ProveedorIaId,
} from '@motos360/shared';
import { borrarTokenIa, ErrorApi, guardarIa, guardarTokenIa, leerIa, probarIa } from './api';
import { Bloque, Campo, Entrada, Mensajes, Seleccion } from './campos';

const MODOS: { id: ModoAsistente; titulo: string; texto: string }[] = [
  { id: 'guiado', titulo: 'Modo guiado', texto: 'Responde con botones, el catálogo y las preguntas frecuentes. No tiene costo por uso.' },
  { id: 'ia', titulo: 'Modo con IA', texto: 'Una IA redacta la respuesta a lo que escribe el cliente, solo con datos de la tienda. El proveedor cobra por uso.' },
];

const BUSQUEDA: Record<EstadoBusquedaIa, string> = {
  vectorial: 'Búsqueda por significado activa.',
  preparando: 'MongoDB Atlas está preparando la búsqueda por significado. Mientras tanto se busca por palabras.',
  palabras: 'Se busca por palabras: esta base de datos no tiene la búsqueda por significado de MongoDB Atlas.',
};

const dolares = (n: number) => `US$ ${n.toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: n > 0 && n < 0.01 ? 4 : 2 })}`;
const fecha = (iso: string) => new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Acepta coma o punto decimal. Vacío o con letras = NaN, que la validación rechaza. */
const monto = (t: string) => (t.trim() ? Number(t.trim().replace(',', '.')) : NaN);

type Errores = Partial<Record<'modelo' | 'topeDiarioUsd' | 'topeMensualUsd' | 'token', string>>;

export function IaAsistente({ onError, onModo }: { onError: (e: unknown) => void; onModo: (m: ModoAsistente) => void }) {
  const [panel, setPanel] = useState<PanelIa | null>(null);
  const [c, setC] = useState<ConfigIa | null>(null);
  const [topes, setTopes] = useState({ diario: '', mensual: '' });
  const [token, setToken] = useState('');
  const [errores, setErrores] = useState<Errores>({});
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState<'' | 'guardar' | 'token' | 'borrar' | 'probar'>('');

  const recibir = (p: PanelIa) => {
    setPanel(p);
    setC(p.config);
    setTopes({ diario: String(p.config.topeDiarioUsd).replace('.', ','), mensual: String(p.config.topeMensualUsd).replace('.', ',') });
    onModo(p.config.modo);
  };

  useEffect(() => {
    leerIa().then(recibir).catch((e) => {
      onError(e);
      setError('No se pudo cargar la configuración de la IA.');
    });
    // Solo al abrir la pestaña
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!panel || !c) return error ? <Mensajes error={error} /> : <p className="text-sm text-suave">Cargando…</p>;

  const ficha = FICHAS_IA[c.proveedor];
  const guardado = panel.tokens[c.proveedor];
  const guardada = panel.config;

  const hacer = async (que: typeof ocupado, tarea: () => Promise<void>, porDefecto: string) => {
    if (ocupado) return;
    setError('');
    setAviso('');
    setErrores({});
    setOcupado(que);
    try {
      await tarea();
    } catch (e) {
      onError(e);
      if (e instanceof ErrorApi) setErrores(e.campos as Errores);
      setError(e instanceof ErrorApi ? e.message : porDefecto);
    } finally {
      setOcupado('');
    }
  };

  const guardar = (e: FormEvent) => {
    e.preventDefault();
    const r = configIaSchema.safeParse({ ...c, topeDiarioUsd: monto(topes.diario), topeMensualUsd: monto(topes.mensual) });
    if (!r.success) {
      const campos: Errores = {};
      for (const i of r.error.issues) campos[i.path[0] as keyof Errores] ??= i.message;
      setAviso('');
      setError('Revisa los campos marcados.');
      setErrores(campos);
      document.getElementById(campos.topeDiarioUsd ? 'ia-tope-diario' : campos.topeMensualUsd ? 'ia-tope-mensual' : 'ia-modelo')?.focus();
      return;
    }
    hacer('guardar', async () => {
      recibir(await guardarIa(r.data));
      setAviso(r.data.modo === 'ia' ? 'Guardado. El asistente responde con IA.' : 'Guardado. El asistente responde en modo guiado.');
    }, 'No se pudo guardar.');
  };

  const enviarToken = (e: FormEvent) => {
    e.preventDefault();
    const r = tokenIaSchema.safeParse({ proveedor: c.proveedor, token });
    if (!r.success) {
      setAviso('');
      setErrores({ token: r.error.issues[0].message });
      document.getElementById('ia-token')?.focus();
      return;
    }
    hacer('token', async () => {
      // Lo que se está editando arriba no se pierde: solo se actualizan los tokens
      setPanel(await guardarTokenIa(r.data.proveedor, r.data.token));
      setToken('');
      setAviso(`Token de ${ficha.nombre} guardado.`);
    }, 'No se pudo guardar el token.');
  };

  const borrar = () => {
    if (!window.confirm(`¿Borrar el token de ${ficha.nombre}?${guardada.modo === 'ia' && guardada.proveedor === c.proveedor ? ' El asistente volverá al modo guiado.' : ''}`)) return;
    hacer('borrar', async () => {
      recibir(await borrarTokenIa(c.proveedor));
      setAviso(`Token de ${ficha.nombre} borrado.`);
    }, 'No se pudo borrar el token.');
  };

  const probar = () =>
    hacer('probar', async () => {
      const r = await probarIa();
      if (r.ok) setAviso(r.mensaje);
      else setError(r.mensaje);
      setPanel(await leerIa());
    }, 'No se pudo probar la conexión.');

  const boton = 'rounded-xl border border-linea px-5 py-2 text-sm hover:border-marca aria-disabled:opacity-50';

  return (
    <div className="space-y-5">
      {panel.simulada && (
        <p className="rounded-lg border border-amber-500/60 p-3 text-sm text-amber-300">IA simulada: las respuestas son de prueba y no las redacta ningún proveedor. Solo existe en desarrollo.</p>
      )}
      {panel.ultimoError && (
        <p className="rounded-lg border border-marca/60 bg-marca/10 p-3 text-sm text-marca-claro">
          Última falla ({fecha(panel.ultimoError.en)}): {panel.ultimoError.mensaje} Esa vez respondió el modo guiado.
        </p>
      )}

      <form onSubmit={guardar} noValidate aria-label="Modo del asistente" className="space-y-5">
        <Bloque titulo="Cómo responde" descripcion="Los botones, los precios, el stock y la derivación a WhatsApp funcionan igual en los dos modos.">
          <fieldset>
            <legend className="sr-only">Modo del asistente</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {MODOS.map((m) => (
                <label key={m.id} className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${c.modo === m.id ? 'border-marca bg-marca/5' : 'border-linea'}`}>
                  <input id={`ia-modo-${m.id}`} type="radio" name="ia-modo" value={m.id} checked={c.modo === m.id} onChange={() => setC({ ...c, modo: m.id })} className="mt-1 h-4 w-4 shrink-0 accent-marca" />
                  <span>
                    <span className="block font-semibold text-texto">{m.titulo}</span>
                    <span className="mt-1 block text-sm text-suave">{m.texto}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </Bloque>

        <Bloque titulo="Proveedor y presupuesto" descripcion="Al llegar a cualquiera de los dos topes, el asistente vuelve solo al modo guiado hasta el día o el mes siguiente.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo id="ia-proveedor" etiqueta="Proveedor">
              <Seleccion id="ia-proveedor" valor={c.proveedor} opciones={PROVEEDORES_IA.map((p) => ({ valor: p, etiqueta: FICHAS_IA[p].nombre }))}
                onCambio={(v) => {
                  const proveedor = v as ProveedorIaId;
                  setC({ ...c, proveedor, modelo: FICHAS_IA[proveedor].modelos[0].id });
                  setToken('');
                  setErrores({});
                }} />
            </Campo>
            <Campo id="ia-modelo" etiqueta="Modelo" error={errores.modelo}>
              <Seleccion id="ia-modelo" valor={c.modelo} opciones={ficha.modelos.map((m) => ({ valor: m.id, etiqueta: m.nombre }))} onCambio={(v) => setC({ ...c, modelo: v })} />
            </Campo>
            <Campo id="ia-tope-diario" etiqueta="Tope por día (US$)" error={errores.topeDiarioUsd}>
              <Entrada id="ia-tope-diario" inputMode="decimal" autoComplete="off" value={topes.diario} onChange={(e) => setTopes({ ...topes, diario: e.target.value })} />
            </Campo>
            <Campo id="ia-tope-mensual" etiqueta="Tope por mes (US$)" error={errores.topeMensualUsd}>
              <Entrada id="ia-tope-mensual" inputMode="decimal" autoComplete="off" value={topes.mensual} onChange={(e) => setTopes({ ...topes, mensual: e.target.value })} />
            </Campo>
          </div>
          {ficha.nota && <p className="text-sm text-suave">{ficha.nota}</p>}
          <p className="text-sm text-texto">
            Gasto estimado: <strong>{dolares(panel.gasto.hoyUsd)}</strong> hoy y <strong>{dolares(panel.gasto.mesUsd)}</strong> este mes, en {panel.gasto.respuestasMes.toLocaleString('es-CL')} respuestas.
          </p>
        </Bloque>

        <button type="submit" aria-disabled={!!ocupado} className="rounded-xl bg-marca px-6 py-3 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
          {ocupado === 'guardar' ? 'Guardando…' : 'Guardar'}
        </button>
      </form>

      <Mensajes error={error} aviso={aviso} />

      <form onSubmit={enviarToken} noValidate aria-label="Token del proveedor">
        <Bloque titulo={`Token de ${ficha.nombre}`} descripcion="Se guarda cifrado y no se vuelve a mostrar. Para cambiarlo, pega uno nuevo.">
          {guardado ? (
            <p className="text-sm text-texto">Termina en <strong className="font-mono">{guardado.final}</strong> (guardado el {fecha(guardado.guardado)}).</p>
          ) : (
            <p className="text-sm text-suave">
              Todavía no hay un token de este proveedor. <a href={ficha.urlToken} target="_blank" rel="noopener noreferrer" className="text-marca-claro underline">Crear un token<span className="sr-only"> (se abre en otra pestaña)</span></a>
            </p>
          )}
          {panel.puedeGuardarTokens ? (
            <Campo id="ia-token" etiqueta={guardado ? 'Token nuevo' : 'Token'} error={errores.token}>
              <Entrada id="ia-token" type="password" autoComplete="new-password" spellCheck={false} value={token} maxLength={400} onChange={(e) => setToken(e.target.value)} />
            </Campo>
          ) : (
            <p className="text-sm text-amber-300">Para guardar tokens falta configurar IA_CLAVE_CIFRADO en el servidor de la API.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {panel.puedeGuardarTokens && <button type="submit" aria-disabled={!!ocupado} className={boton}>{ocupado === 'token' ? 'Guardando…' : 'Guardar token'}</button>}
            {guardado && <button type="button" onClick={borrar} aria-disabled={!!ocupado} className={boton}>Borrar token</button>}
            {(panel.tokens[guardada.proveedor] || panel.simulada) && (
              <button type="button" onClick={probar} aria-disabled={!!ocupado} className={boton}>{ocupado === 'probar' ? 'Probando…' : `Probar conexión con ${FICHAS_IA[guardada.proveedor].nombre}`}</button>
            )}
          </div>
        </Bloque>
      </form>

      <Bloque titulo="Qué sabe la IA" descripcion="Solo lo que ya se ve en la tienda: productos, motos, preguntas frecuentes, cambios y garantía, y datos de la empresa. No ve clientes, pedidos ni conversaciones de otras personas.">
        <p className="text-sm text-texto">{panel.conocimiento.documentos.toLocaleString('es-CL')} documentos, que se actualizan solos cuando cambias el catálogo o los textos. {BUSQUEDA[panel.conocimiento.busqueda]}</p>
      </Bloque>
    </div>
  );
}
