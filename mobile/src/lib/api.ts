import Constants from 'expo-constants';
import type { Alerta, DetalleZona, RespuestaZonas } from './types';

/**
 * URL de la API:
 *  1. EXPO_PUBLIC_API_URL (producción, p. ej. https://frexus-api.onrender.com)
 *  2. En desarrollo, la IP de la computadora que corre Metro, puerto 8000.
 */
function resolverUrl(): string {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env.replace(/\/$/, '');
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:8000`;
}

export const API_URL = resolverUrl();

async function pedir<T>(ruta: string, init?: RequestInit, timeoutMs = 15000): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`${API_URL}${ruta}`, {
      ...init,
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
    if (!r.ok) throw new Error(`Error ${r.status} en ${ruta}`);
    return (await r.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

export const api = {
  zonas: () => pedir<RespuestaZonas>('/api/zonas'),
  zona: (id: string) => pedir<DetalleZona>(`/api/zonas/${encodeURIComponent(id)}`),
  zonaCercana: (lat: number, lon: number) =>
    pedir<{ zona_id: string; nombre: string; distancia_m: number; dentro_cobertura: boolean }>(
      `/api/zonas/cercana?lat=${lat}&lon=${lon}`,
    ),
  alertas: (zonas?: string[]) =>
    pedir<{ alertas: Alerta[] }>(`/api/alertas?limite=50${zonas?.length ? `&zonas=${zonas.join(',')}` : ''}`),
  registrarDispositivo: (body: { token: string; zonas: string[]; umbral: number; plataforma: string }) =>
    pedir<{ ok: boolean }>('/api/dispositivos', { method: 'POST', body: JSON.stringify(body) }),
  bajaDispositivo: (token: string) =>
    pedir<{ ok: boolean }>(`/api/dispositivos/${encodeURIComponent(token)}`, { method: 'DELETE' }),
};
