/**
 * Inicio del día, la semana (lunes) y el mes en la hora de Chile continental (America/Santiago), como
 * instantes UTC para filtrar en MongoDB. Considera el cambio de horario: en Chile el reloj cambia a la
 * medianoche, así que el día en que se adelanta empieza a la 01:00 y no a las 00:00.
 */
export const ZONA_CHILE = 'America/Santiago';

const formatos = new Map<string, Intl.DateTimeFormat>();
function formato(zona: string) {
  let f = formatos.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    formatos.set(zona, f);
  }
  return f;
}

/** Fecha y hora de reloj en la zona: { y, m (1-12), d, h, min, s }. */
function reloj(t: Date, zona: string) {
  const p = Object.fromEntries(formato(zona).formatToParts(t).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour), min: Number(p.minute), s: Number(p.second) };
}

/** Fecha local AAAA-MM-DD de un instante en la zona. */
export function fechaLocal(t: Date, zona = ZONA_CHILE) {
  const r = reloj(t, zona);
  return `${r.y}-${String(r.m).padStart(2, '0')}-${String(r.d).padStart(2, '0')}`;
}

/** Diferencia (ms) entre la hora de reloj de la zona y UTC en el instante `t`. */
function desfase(t: Date, zona: string) {
  const r = reloj(t, zona);
  return Date.UTC(r.y, r.m - 1, r.d, r.h, r.min, r.s) - Math.floor(t.getTime() / 1000) * 1000;
}

/** Primer instante del día local y-m-d en la zona (el mes puede desbordar: Date.UTC lo normaliza). */
export function inicioDeFecha(y: number, m: number, d: number, zona = ZONA_CHILE): Date {
  const medianocheUtc = Date.UTC(y, m - 1, d);
  const objetivo = fechaLocal(new Date(medianocheUtc + 12 * 3600_000), 'UTC');
  // Desfase del mediodía de ese día (ya pasado cualquier cambio de horario de la medianoche)
  let t = new Date(medianocheUtc - desfase(new Date(medianocheUtc + 12 * 3600_000), zona));
  // Si esa medianoche no existe (el reloj se adelantó), el día empieza en la primera hora que sí existe
  for (let i = 0; i < 3 && fechaLocal(t, zona) < objetivo; i++) t = new Date(t.getTime() + 3600_000);
  // Si la hora anterior ya es del mismo día (el reloj se atrasó), el día empezó antes
  for (let i = 0; i < 3 && fechaLocal(new Date(t.getTime() - 3600_000), zona) === objetivo; i++) t = new Date(t.getTime() - 3600_000);
  return t;
}

/** Inicio del día, de la semana (lunes) y del mes que contienen `ahora`, en la zona. */
export function iniciosDePeriodo(ahora = new Date(), zona = ZONA_CHILE) {
  const r = reloj(ahora, zona);
  const diaSemana = new Date(Date.UTC(r.y, r.m - 1, r.d)).getUTCDay(); // 0 = domingo
  const desdeLunes = (diaSemana + 6) % 7;
  return {
    dia: inicioDeFecha(r.y, r.m, r.d, zona),
    semana: inicioDeFecha(r.y, r.m, r.d - desdeLunes, zona),
    mes: inicioDeFecha(r.y, r.m, 1, zona),
  };
}
