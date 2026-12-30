/**
 * Colores para navegadores antiguos (Chrome y Edge 104 a 110, los últimos que funcionan en Windows 7
 * y 8, y Safari anterior a 16.2).
 *
 * Tailwind 4 escribe los colores con transparencia (bg-fondo/85, border-white/10…) con color-mix(), que
 * esos navegadores no entienden. Les deja un color de respaldo fijo, pero lo calcula con los valores de
 * @theme, que son los del modo oscuro: en modo claro el menú quedaba negro con letras oscuras.
 *
 * Este paso de PostCSS corre después de Tailwind y agrega respaldos que sí siguen el modo:
 *  1. Por cada --color-x agrega --rgb-x con sus canales («245 246 248»).
 *  2. Antes de cada @supports con color-mix() pone la misma regla con rgb(var(--rgb-x) / 85%).
 *  3. Los degradados «in oklab» y los colores oklch() quedan dentro de @supports, con su versión sRGB antes.
 * Los navegadores al día siguen usando lo mismo que antes.
 */
import type { AtRule, ChildNode, Container, Declaration, Plugin, Rule } from 'postcss';

const HEX = /^#([\da-f]{3}|[\da-f]{6})$/i;
const VARIABLE = /^var\(--color-([\w-]+)\)$/;
const OKLCH = /^oklch\(\s*([\d.]+)%\s+([\d.]+)\s+([\d.]+|none)\s*\)$/i;
const MEZCLA = /color-mix\(in \w+,\s*var\(--color-([\w-]+)\)\s+([\d.]+%),\s*transparent\)/g;

type Canales = [number, number, number];

function deHex(hex: string): Canales {
  const largo = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  return [0, 2, 4].map((i) => parseInt(largo.slice(i, i + 2), 16)) as Canales;
}

/** oklch a sRGB; lo que queda fuera de sRGB se recorta. */
function deOklch(luz: number, croma: number, tono: number): Canales {
  const h = (tono * Math.PI) / 180;
  const a = croma * Math.cos(h);
  const b = croma * Math.sin(h);
  const l = (luz + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (luz - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (luz - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((lineal) => {
    const c = lineal <= 0.0031308 ? 12.92 * lineal : 1.055 * lineal ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, c)) * 255);
  }) as Canales;
}

const aHex = (c: Canales) => `#${c.map((n) => n.toString(16).padStart(2, '0')).join('')}`;

function dentroDeSupports(nodo: ChildNode): boolean {
  for (let p = nodo.parent as Container | undefined; p; p = p.parent as Container | undefined) {
    if (p.type === 'atrule' && (p as unknown as AtRule).name === 'supports') return true;
  }
  return false;
}

export function respaldoColores(): Plugin {
  return {
    postcssPlugin: 'respaldo-colores',
    OnceExit(root, { atRule }) {
      /** Deja `valor` solo para los navegadores que cumplen `condicion`, justo después de la regla. */
      const soloSi = (condicion: string, cambios: Map<Rule, Declaration[]>) => {
        for (const [regla, modernas] of cambios) {
          const copia = regla.clone({ nodes: [] });
          copia.append(modernas);
          const supports = atRule({ name: 'supports', params: condicion });
          supports.append(copia);
          regla.after(supports);
        }
      };
      const anotar = (mapa: Map<Rule, Declaration[]>, d: Declaration) => {
        const regla = d.parent as Rule;
        mapa.set(regla, [...(mapa.get(regla) ?? []), d.clone()]);
      };

      const oklch = new Map<Rule, Declaration[]>();
      const degradados = new Map<Rule, Declaration[]>();
      root.walkDecls((d) => {
        if (d.parent?.type !== 'rule' || dentroDeSupports(d)) return;
        if (d.prop.startsWith('--color-')) {
          const nombre = d.prop.slice('--color-'.length);
          const hex = HEX.exec(d.value);
          const alias = VARIABLE.exec(d.value);
          const ok = OKLCH.exec(d.value);
          let canales = '';
          if (hex) canales = deHex(hex[1]).join(' ');
          else if (alias) canales = `var(--rgb-${alias[1]})`;
          else if (ok) {
            const rgb = deOklch(Number(ok[1]) / 100, Number(ok[2]), Number(ok[3]) || 0);
            anotar(oklch, d);
            d.value = aHex(rgb);
            canales = rgb.join(' ');
          }
          if (canales) d.cloneAfter({ prop: `--rgb-${nombre}`, value: canales });
        } else if (d.prop === '--tw-gradient-position' && / in oklab$/.test(d.value)) {
          anotar(degradados, d);
          d.value = d.value.replace(/ in oklab$/, '');
        }
      });
      soloSi('(color: oklch(0% 0 0))', oklch);
      soloSi('(background-image: linear-gradient(in oklab, red, red))', degradados);

      root.walkAtRules('supports', (supports) => {
        if (!supports.params.includes('color-mix')) return;
        const respaldo = supports.clone();
        respaldo.walkDecls((d) => {
          const valor = d.value.replace(MEZCLA, 'rgb(var(--rgb-$1) / $2)');
          if (valor === d.value || valor.includes('color-mix(')) d.remove();
          else d.value = valor;
        });
        respaldo.walkRules((r) => { if (!r.nodes.length) r.remove(); });
        if (respaldo.nodes?.length) supports.before(respaldo.nodes);
      });
    },
  };
}
