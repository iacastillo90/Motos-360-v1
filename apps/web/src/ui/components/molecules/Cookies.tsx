import React, { lazy, Suspense, useEffect, useSyncExternalStore } from 'react';
import { mostrarAviso, suscribir } from '../../../lib/consentimiento';
import { iniciarAnalitica } from '../../../lib/analytics';

// El aviso va en su propio archivo y se baja solo si hay que mostrarlo: quien ya eligió no lo descarga.
const AvisoCookies = lazy(() => import('./AvisoCookies'));

/**
 * Aviso de cookies de las páginas públicas (va en PageLayout, así no aparece en el panel /admin).
 * Se dibuja en un portal fuera de #root: el HTML que genera el build (scripts/prerender.mjs) no lo trae,
 * y como queda fijo abajo de la pantalla, al aparecer no mueve el contenido (sin CLS).
 */
export const Cookies: React.FC = () => {
  const visible = useSyncExternalStore(suscribir, mostrarAviso, () => false);
  useEffect(() => iniciarAnalitica(), []);
  if (!visible) return null;
  return (
    <Suspense fallback={null}>
      <AvisoCookies />
    </Suspense>
  );
};
