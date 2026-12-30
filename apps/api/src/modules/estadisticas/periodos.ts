/** Los días, semanas o meses que muestra una estadística, como fechas AAAA-MM-DD de Chile. */
import { AGRUPACIONES, type Agrupacion, type Periodo } from '@motos360/shared';
import { fechaLocal } from '../../lib/zona-horaria';

const DIA = 24 * 60 * 60 * 1000;
// Las fechas se mueven en UTC: son solo calendario, sin hora ni cambio de horario
const aUtc = (f: string) => new Date(`${f}T00:00:00Z`);
const texto = (d: Date) => d.toISOString().slice(0, 10);
const masDias = (f: string, n: number) => texto(new Date(aUtc(f).getTime() + n * DIA));

/** Primer día del periodo que contiene la fecha. La semana parte el lunes. */
export function inicioDe(por: Agrupacion, fecha: string): string {
  if (por === 'dia') return fecha;
  if (por === 'mes') return `${fecha.slice(0, 7)}-01`;
  return masDias(fecha, -((aUtc(fecha).getUTCDay() + 6) % 7));
}

function mover(por: Agrupacion, inicio: string, n: number): string {
  if (por === 'dia') return masDias(inicio, n);
  if (por === 'semana') return masDias(inicio, n * 7);
  const d = aUtc(inicio);
  return texto(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)));
}

/** Los últimos periodos, del más antiguo al actual. El actual termina hoy. */
export function periodosDe(por: Agrupacion, ahora = new Date()): Periodo[] {
  const hoy = fechaLocal(ahora);
  const actual = inicioDe(por, hoy);
  const { cantidad } = AGRUPACIONES[por];
  return Array.from({ length: cantidad }, (_, i) => {
    const desde = mover(por, actual, i - cantidad + 1);
    const fin = masDias(mover(por, desde, 1), -1);
    return { desde, hasta: fin < hoy ? fin : hoy };
  });
}

/** Suma los valores por día dentro de cada periodo. Los periodos sin datos quedan en 0. */
export function agrupar<C extends string>(periodos: Periodo[], filas: ({ dia: string } & Record<C, number>)[], campos: readonly C[]): (Periodo & Record<C, number>)[] {
  return periodos.map((p) => {
    const suyas = filas.filter((f) => f.dia >= p.desde && f.dia <= p.hasta);
    return { ...p, ...(Object.fromEntries(campos.map((c) => [c, suyas.reduce((s, f) => s + f[c], 0)])) as Record<C, number>) };
  });
}
