import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/barlow-condensed/900.css';
import '@fontsource/barlow-condensed/700-italic.css';
import '@fontsource/barlow-condensed/800-italic.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import './styles/design-tokens.css';
import App from './App.tsx';
import './index.css';
import { cargarDatos } from './ui/components/Arranque';

const raiz = document.getElementById('root')!;
const montar = () => createRoot(raiz).render(<App />);

// En producción el HTML ya trae la página dibujada en el build (scripts/prerender.mjs), para que se
// lea sin JavaScript. Se deja a la vista mientras llegan los datos de la API y recién entonces React
// la reemplaza por la versión interactiva (sin pasar por la pantalla de carga).
// Si la API no responde, Arranque muestra el aviso con "Reintentar".
if (raiz.childElementCount > 0) cargarDatos().catch(() => {}).finally(montar);
else montar();
