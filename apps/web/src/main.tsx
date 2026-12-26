import { createRoot } from 'react-dom/client';
// Fuentes: solo los pesos que usa el sitio y solo el subconjunto latin (cubre á, é, ñ, ü, ¿, ¡, comillas y rayas).
// Barlow 900 se dibuja con 800 y JetBrains 600 con 700 (el navegador toma el peso más cercano).
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './styles/design-tokens.css';
import App from './App.tsx';
import './index.css';
import { cargarDatos } from './ui/components/Arranque';
import { vigilarErrores } from './lib/errores';

// Antes de montar la tienda, así también se reportan los errores del arranque (docs/OBSERVABILIDAD.md)
vigilarErrores();

const raiz = document.getElementById('root')!;
const montar = () => createRoot(raiz).render(<App />);

// En producción el HTML ya trae la página dibujada en el build (scripts/prerender.mjs), para que se
// lea sin JavaScript. Se deja a la vista mientras llegan los datos de la API y recién entonces React
// la reemplaza por la versión interactiva (sin pasar por la pantalla de carga).
// Si la API no responde, Arranque muestra el aviso con "Reintentar".
if (raiz.childElementCount > 0) cargarDatos().catch(() => {}).finally(montar);
else montar();
