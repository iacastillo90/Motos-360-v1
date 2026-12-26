/**
 * Permisos de quien tiene la sesión abierta, para mostrar u ocultar botones y secciones del panel.
 * La lista por rol está en packages/shared/src/permisos.ts; la seguridad real la pone la API.
 */
import { createContext, useCallback, useContext } from 'react';
import type { Permiso } from '@motos360/shared';

export const PermisosContexto = createContext<readonly Permiso[]>([]);

/** Devuelve una función que dice si la sesión tiene un permiso. */
export function usePuede() {
  const permisos = useContext(PermisosContexto);
  return useCallback((p: Permiso) => permisos.includes(p), [permisos]);
}
