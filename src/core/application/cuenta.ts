/**
 * Cuenta, pedidos y cotizaciones del cliente.
 * Sitio sin backend: todo es una DEMOSTRACIÓN y queda guardado solo en este navegador (localStorage).
 */
import { useSyncExternalStore } from 'react';

export interface Usuario {
  nombre: string;
  email: string;
  telefono?: string;
}

export interface MotoGarage {
  id: string;
  marca: string;
  modelo: string;
  anio: string;
}

export interface LineaPedido {
  id: string;
  /** 'moto' enlaza a la ficha de la moto; sin tipo es un producto del catálogo. */
  tipo?: 'producto' | 'moto';
  nombre: string;
  cantidad: number;
  precioUnitario: number;
}

export type Entrega =
  | { tipo: 'retiro' }
  | { tipo: 'despacho'; direccion: string; comuna: string; region: string };

export interface Pedido {
  numero: string;
  fecha: string; // ISO
  cliente: Usuario;
  entrega: Entrega;
  pago: 'webpay' | 'mercadopago' | 'transferencia';
  lineas: LineaPedido[];
  subtotal: number;
  /** null = despacho por calcular (lo confirma la tienda) */
  envio: number | null;
  total: number;
}

export interface Cotizacion {
  numero: string;
  fecha: string; // ISO
  tipo: 'reserva-moto' | 'mayorista';
  titulo: string;
  email: string;
  datos: Record<string, string>;
}

const K = {
  sesion: 'motos360_user',
  perfiles: 'motos360-perfiles',
  garage: 'motos360-garage',
  pedidos: 'motos360-pedidos',
  cotizaciones: 'motos360-cotizaciones',
} as const;

const EVENTO = 'motos360-cuenta';

function leer<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function escribir(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sin almacenamiento */ }
  cache.clear();
  window.dispatchEvent(new Event(EVENTO));
}

const norm = (email: string) => email.trim().toLowerCase();

/** Número legible: M360-P-251215-4821 (P pedido, R reserva, C cotización mayorista) */
export function nuevoNumero(prefijo: 'P' | 'R' | 'C') {
  const d = new Date();
  const f = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `M360-${prefijo}-${f}-${Math.floor(1000 + Math.random() * 9000)}`;
}

/* ---------- Sesión ---------- */

export function getUsuario(): Usuario | null {
  const u = leer<Partial<Usuario> | null>(K.sesion, null);
  return u && u.email && u.nombre ? { nombre: u.nombre, email: u.email, telefono: u.telefono } : null;
}

/** Inicia sesión (simulada). Si el correo ya se registró en este navegador, recupera su nombre y teléfono. */
export function iniciarSesion(email: string, datos?: Partial<Usuario>) {
  const perfiles = leer<Record<string, Usuario>>(K.perfiles, {});
  const previo = perfiles[norm(email)];
  const usuario: Usuario = {
    email: email.trim(),
    nombre: datos?.nombre?.trim() || previo?.nombre || email.split('@')[0],
    telefono: datos?.telefono?.trim() || previo?.telefono || '',
  };
  guardarPerfil(usuario);
  return usuario;
}

export function guardarPerfil(usuario: Usuario) {
  const perfiles = leer<Record<string, Usuario>>(K.perfiles, {});
  perfiles[norm(usuario.email)] = usuario;
  localStorage.setItem(K.perfiles, JSON.stringify(perfiles));
  escribir(K.sesion, usuario);
}

let cerradaEn = 0;
/** true justo después de cerrar sesión: la ruta protegida manda al inicio y no a /login. */
export const sesionRecienCerrada = () => Date.now() - cerradaEn < 2000;

export function cerrarSesion() {
  cerradaEn = Date.now();
  try { localStorage.removeItem(K.sesion); } catch { /* */ }
  cache.clear();
  window.dispatchEvent(new Event(EVENTO));
}

/* ---------- Garage ---------- */

export function getGarage(email: string): MotoGarage[] {
  return leer<Record<string, MotoGarage[]>>(K.garage, {})[norm(email)] ?? [];
}

export function guardarGarage(email: string, motos: MotoGarage[]) {
  const all = leer<Record<string, MotoGarage[]>>(K.garage, {});
  all[norm(email)] = motos;
  escribir(K.garage, all);
}

/* ---------- Pedidos y cotizaciones ---------- */

export function guardarPedido(p: Pedido) {
  escribir(K.pedidos, [p, ...leer<Pedido[]>(K.pedidos, [])]);
}

export function getPedidos(email: string): Pedido[] {
  return leer<Pedido[]>(K.pedidos, []).filter((p) => norm(p.cliente.email) === norm(email));
}

export function guardarCotizacion(c: Cotizacion) {
  escribir(K.cotizaciones, [c, ...leer<Cotizacion[]>(K.cotizaciones, [])]);
}

export function getCotizaciones(email: string): Cotizacion[] {
  return leer<Cotizacion[]>(K.cotizaciones, []).filter((c) => norm(c.email) === norm(email));
}

/* ---------- Hook reactivo ---------- */

const cache = new Map<string, unknown>();
function snapshot() {
  if (!cache.has('u')) cache.set('u', getUsuario());
  return cache.get('u') as Usuario | null;
}
function subscribe(cb: () => void) {
  const on = () => { cache.clear(); cb(); };
  window.addEventListener(EVENTO, on);
  window.addEventListener('storage', on);
  return () => { window.removeEventListener(EVENTO, on); window.removeEventListener('storage', on); };
}

/** Usuario con sesión iniciada (o null). Se actualiza al iniciar o cerrar sesión. */
export function useUsuario() {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** Versión que cambia con cualquier escritura (para releer pedidos, garage y cotizaciones). */
let version = 0;
function versionSnap() { return version; }
function subscribeVersion(cb: () => void) {
  const on = () => { version++; cb(); };
  window.addEventListener(EVENTO, on);
  return () => window.removeEventListener(EVENTO, on);
}
export function useCuentaVersion() {
  return useSyncExternalStore(subscribeVersion, versionSnap, () => 0);
}
