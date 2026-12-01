import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Preferencias, RespuestaZonas } from './types';

const K = {
  prefs: 'frexus:prefs',
  cache: 'frexus:zonas-cache',
  vistos: 'frexus:niveles-vistos',
};

export const PREFS_INICIALES: Preferencias = { zonas: [], umbral: 2, notificaciones: true };

async function leer<T>(k: string, def: T): Promise<T> {
  try {
    const v = await AsyncStorage.getItem(k);
    return v ? { ...def, ...JSON.parse(v) } : def;
  } catch {
    return def;
  }
}

export const almacen = {
  prefs: () => leer(K.prefs, PREFS_INICIALES),
  guardarPrefs: (p: Preferencias) => AsyncStorage.setItem(K.prefs, JSON.stringify(p)),
  // Último mapa de riesgo descargado: permite consultar la app sin conexión,
  // algo frecuente durante una inundación.
  cache: async () => {
    const v = await AsyncStorage.getItem(K.cache);
    return v ? (JSON.parse(v) as RespuestaZonas) : null;
  },
  guardarCache: (d: RespuestaZonas) => AsyncStorage.setItem(K.cache, JSON.stringify(d)),
  // Niveles ya notificados localmente, para no repetir avisos
  vistos: () => leer<Record<string, number>>(K.vistos, {}),
  guardarVistos: (v: Record<string, number>) => AsyncStorage.setItem(K.vistos, JSON.stringify(v)),
};
