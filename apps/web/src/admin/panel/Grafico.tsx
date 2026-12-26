/**
 * Gráficos de Estadísticas (4.13): columnas por periodo y barras de ranking. Un solo color, porque cada gráfico
 * muestra una sola cosa. Al pasar el mouse o tocar una columna sale su valor; la tabla de abajo trae todos.
 */
import { useState, type PointerEvent, type ReactNode } from 'react';
import type { Agrupacion, Periodo } from '@motos360/shared';

export const numero = (n: number) => n.toLocaleString('es-CL');
const fecha = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('es-CL', { timeZone: 'UTC', ...o });

/** "26 dic", "21 dic" (el lunes de la semana) o "dic 26". */
const corto = (por: Agrupacion, p: Periodo) =>
  por === 'mes' ? `${fecha(p.desde, { month: 'short' }).replace('.', '')} ${p.desde.slice(2, 4)}` : fecha(p.desde, { day: 'numeric', month: 'short' }).replace('.', '');

export function nombrePeriodo(por: Agrupacion, p: Periodo) {
  if (por === 'mes') return fecha(p.desde, { month: 'long', year: 'numeric' });
  if (por === 'dia') return fecha(p.desde, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${fecha(p.desde, { day: 'numeric', month: 'short' })} al ${fecha(p.hasta, { day: 'numeric', month: 'short' })}`;
}

/** Tope del eje: un número redondo (1, 2 o 5 por una potencia de 10) igual o mayor que el máximo. */
export function topeEje(max: number) {
  if (max <= 2) return 2;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 10].map((m) => m * p).find((t) => t >= max && Number.isInteger(t / 2)) ?? 10 * p;
}

export interface Columna<F> {
  titulo: string;
  valor: (f: F) => string;
}

interface PropsColumnas<F extends Periodo> {
  por: Agrupacion;
  filas: F[];
  valor: (f: F) => number;
  /** Cómo se lee un valor: "$45.000", "3 visitas". */
  leer: (n: number) => string;
  /** Números del eje, cortos. */
  eje?: (n: number) => string;
  /** Qué muestra, para lectores de pantalla. */
  etiqueta: string;
  /** Columnas de la tabla, después del periodo. */
  tabla: Columna<F>[];
}

export function Columnas<F extends Periodo>({ por, filas, valor, leer, eje = numero, etiqueta, tabla }: PropsColumnas<F>) {
  const [activo, setActivo] = useState<number | null>(null);
  const valores = filas.map(valor);
  const tope = topeEje(Math.max(...valores));
  // Etiquetas del eje: caben 4 en el celular sin montarse
  const cada = Math.ceil(filas.length / 4);
  const elegir = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setActivo(Math.min(filas.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * filas.length))));
  };
  const centro = (i: number) => ((i + 0.5) / filas.length) * 100;

  return (
    <div className="mt-3 rounded-2xl border border-linea bg-superficie p-4">
      <div className="flex gap-2" role="img" aria-label={`${etiqueta}. Total: ${leer(valores.reduce((a, b) => a + b, 0))}. El detalle está en la tabla.`}>
        <div className="relative w-12 shrink-0 text-right font-mono text-[11px] text-suave" aria-hidden>
          {[tope, tope / 2, 0].map((t, i) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${i * 80}px` }}>{eje(t)}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-40 touch-pan-y" onPointerMove={elegir} onPointerDown={elegir} onPointerLeave={() => setActivo(null)}>
            {[0, 50].map((t) => <span key={t} className="absolute inset-x-0 border-t border-linea" style={{ top: `${t}%` }} />)}
            <div className="absolute inset-0 flex items-end border-b border-suave/50">
              {valores.map((v, i) => (
                <div key={filas[i].desde} className={`flex h-full flex-1 items-end justify-center px-px ${activo === i ? 'bg-tarjeta' : ''}`}>
                  <div className="w-full max-w-6 rounded-t bg-marca" style={{ height: `${(v / tope) * 100}%`, minHeight: v > 0 ? 2 : 0 }} />
                </div>
              ))}
            </div>
            {activo !== null && (
              <div
                className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-lg border border-linea bg-fondo px-3 py-1.5 text-xs shadow-lg"
                style={centro(activo) < 50 ? { left: `${(activo / filas.length) * 100}%` } : { right: `${100 - ((activo + 1) / filas.length) * 100}%` }}
              >
                <strong className="block text-sm text-texto">{leer(valores[activo])}</strong>
                <span className="text-suave">{nombrePeriodo(por, filas[activo])}</span>
              </div>
            )}
          </div>
          <div className="relative mt-1.5 h-4 font-mono text-[11px] text-suave" aria-hidden>
            {filas.map((f, i) =>
              (filas.length - 1 - i) % cada === 0 ? (
                <span
                  key={f.desde}
                  className="absolute whitespace-nowrap"
                  style={i === filas.length - 1 ? { right: 0 } : { left: `${centro(i)}%`, transform: 'translateX(-50%)' }}
                >
                  {corto(por, f)}
                </span>
              ) : null,
            )}
          </div>
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-suave hover:text-texto">Ver la tabla</summary>
        <div className="mt-2 max-h-80 overflow-auto">
          <table className="w-full text-left">
            <caption className="sr-only">{etiqueta}</caption>
            <thead>
              <tr className="border-b border-linea text-xs text-suave">
                <th scope="col" className="py-1.5 pr-3 font-normal">Periodo</th>
                {tabla.map((c) => <th key={c.titulo} scope="col" className="py-1.5 pl-3 text-right font-normal">{c.titulo}</th>)}
              </tr>
            </thead>
            <tbody>
              {[...filas].reverse().map((f) => (
                <tr key={f.desde} className="border-b border-linea/60">
                  <th scope="row" className="py-1.5 pr-3 font-normal">{nombrePeriodo(por, f)}</th>
                  {tabla.map((c) => <td key={c.titulo} className="py-1.5 pl-3 text-right tabular-nums">{c.valor(f)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

export interface FilaRanking {
  clave: string;
  nombre: ReactNode;
  /** Segunda línea, en gris. */
  detalle?: string;
  n: number;
  /** El valor como se lee. Por defecto, el número. */
  valor?: string;
}

/** Lista de más a menos con una barra proporcional al primero. Muestra 5 y el resto con "Ver más". */
export function Ranking({ filas, vacio, muestra = 5 }: { filas: FilaRanking[]; vacio: string; muestra?: number }) {
  const [todas, setTodas] = useState(false);
  if (!filas.length) return <p className="mt-3 rounded-2xl border border-dashed border-linea p-4 text-sm text-suave">{vacio}</p>;
  const max = Math.max(...filas.map((f) => f.n), 1);
  return (
    <div className="mt-3 rounded-2xl border border-linea bg-superficie p-4">
      <ol className="space-y-3">
        {(todas ? filas : filas.slice(0, muestra)).map((f) => (
          <li key={f.clave} className="text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words">{f.nombre}</span>
              <span className="shrink-0 font-semibold tabular-nums">{f.valor ?? numero(f.n)}</span>
            </div>
            <div className="mt-1 h-2 rounded-r bg-tarjeta" aria-hidden>
              <div className="h-2 rounded-r bg-marca" style={{ width: `${(f.n / max) * 100}%`, minWidth: f.n ? 2 : 0 }} />
            </div>
            {f.detalle && <p className="mt-1 text-xs text-suave">{f.detalle}</p>}
          </li>
        ))}
      </ol>
      {filas.length > muestra && (
        <button type="button" onClick={() => setTodas(!todas)} aria-expanded={todas} className="mt-3 min-h-9 text-sm text-suave underline underline-offset-2 hover:text-texto">
          {todas ? 'Ver menos' : `Ver ${filas.length - muestra} más`}
        </button>
      )}
    </div>
  );
}
