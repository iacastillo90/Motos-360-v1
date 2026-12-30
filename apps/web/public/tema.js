// Pone el modo elegido (claro u oscuro) antes de pintar la página, para que no parpadee.
// Va como archivo aparte, y no en línea, para no tener que sumar su hash a la Content-Security-Policy.
// Misma clave, colores y regla del panel que src/lib/tema.ts. Los .js se guardan un año en caché:
// si cambias este archivo, sube el número de /tema.js?v= en index.html.
(function () {
  var oscuro = /^\/admin(\/|$)/.test(location.pathname);
  try { oscuro = oscuro || localStorage.getItem('motos360:tema') === 'oscuro'; } catch (e) { /* sin almacenamiento: claro */ }
  if (!oscuro) return;
  document.documentElement.classList.add('dark');
  var barra = document.querySelector('meta[name="theme-color"]');
  if (barra) barra.setAttribute('content', '#0B0B0E');
})();
