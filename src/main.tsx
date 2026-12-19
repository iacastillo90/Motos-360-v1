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
import { iniciarCatalogo } from './data/catalogo';
import { registrarHerramientasWebMCP } from './agentes/webmcp';

// Antes de dibujar, trae los precios y fotos que el dueño editó en /admin (máximo 1,5 s de espera;
// si la API no responde, el sitio se muestra con el catálogo del repo).
// En producción el HTML ya trae la página dibujada en el build (scripts/prerender.mjs), para que se
// lea sin JavaScript; aquí React la reemplaza por la versión interactiva.
iniciarCatalogo(1500).finally(() => {
  createRoot(document.getElementById('root')!).render(<App />);
  registrarHerramientasWebMCP();
});
