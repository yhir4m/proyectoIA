import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState as RNAppState, Platform } from 'react-native';
import { api } from '../lib/api';
import { notificacionLocal, obtenerTokenPush } from '../lib/notifications';
import { almacen, PREFS_INICIALES } from '../lib/storage';
import { nivelInfo } from '../lib/theme';
import type { Nivel, Preferencias, RespuestaZonas, ZonaResumen } from '../lib/types';

const INTERVALO_MS = 5 * 60 * 1000;

interface Estado {
  datos: RespuestaZonas | null;
  cargando: boolean;
  sinConexion: boolean;
  error: string | null;
  prefs: Preferencias;
  listo: boolean;
  pushToken: string | null;
  refrescar: () => Promise<void>;
  actualizarPrefs: (p: Partial<Preferencias>) => Promise<void>;
  zonasSeguidas: ZonaResumen[];
}

const Ctx = createContext<Estado | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [datos, setDatos] = useState<RespuestaZonas | null>(null);
  const [cargando, setCargando] = useState(true);
  const [sinConexion, setSinConexion] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<Preferencias>(PREFS_INICIALES);
  const [listo, setListo] = useState(false);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const prefsRef = useRef(prefs);
  const tokenRef = useRef<string | null>(null);
  const guardarToken = useCallback((t: string | null) => {
    tokenRef.current = t;
    setPushToken(t);
  }, []);

  /** Respaldo cuando no hay push remoto (p. ej. Expo Go): avisar localmente. */
  const revisarAlertasLocales = useCallback(async (d: RespuestaZonas) => {
    const p = prefsRef.current;
    const vistos = await almacen.vistos();
    const nuevos = { ...vistos };
    for (const z of d.zonas.filter((x) => p.zonas.includes(x.id))) {
      const previo = vistos[z.id] ?? 0;
      if (p.notificaciones && !tokenRef.current && z.nivel >= p.umbral && z.nivel > previo) {
        const info = nivelInfo(z.nivel);
        const pref = d.simulacion ? '[SIMULACRO] ' : '';
        await notificacionLocal(`${pref}⚠️ Riesgo ${info.texto.toLowerCase()} en ${z.nombre}`, `${info.corto}. Toca para ver recomendaciones.`, z.id, z.nivel as Nivel);
      }
      nuevos[z.id] = z.nivel;
    }
    await almacen.guardarVistos(nuevos);
  }, []);

  const refrescar = useCallback(async () => {
    setCargando(true);
    try {
      const d = await api.zonas();
      setDatos(d);
      setSinConexion(false);
      setError(null);
      await almacen.guardarCache(d);
      await revisarAlertasLocales(d);
    } catch {
      const cache = await almacen.cache();
      if (cache) {
        setDatos((prev) => prev ?? cache);
        setSinConexion(true);
      } else {
        setError('No se pudo conectar con el servidor. Revisa tu conexión a internet.');
      }
    } finally {
      setCargando(false);
    }
  }, [revisarAlertasLocales]);

  const registrar = useCallback(async (p: Preferencias, token: string | null) => {
    if (!token) return;
    try {
      if (p.notificaciones && p.zonas.length) {
        await api.registrarDispositivo({ token, zonas: p.zonas, umbral: p.umbral, plataforma: Platform.OS });
      } else {
        await api.bajaDispositivo(token);
      }
    } catch {
      // se reintenta en el próximo cambio de preferencias o al reabrir la app
    }
  }, []);

  const actualizarPrefs = useCallback(async (cambios: Partial<Preferencias>) => {
    const nuevas = { ...prefsRef.current, ...cambios };
    prefsRef.current = nuevas;
    setPrefs(nuevas);
    await almacen.guardarPrefs(nuevas);
    let token = tokenRef.current;
    if (nuevas.notificaciones && !token) {
      token = await obtenerTokenPush();
      guardarToken(token);
    }
    await registrar(nuevas, token);
  }, [registrar, guardarToken]);

  // Arranque: cargar caché y preferencias, luego datos frescos y token push
  useEffect(() => {
    (async () => {
      const [p, cache] = await Promise.all([almacen.prefs(), almacen.cache()]);
      setPrefs(p);
      prefsRef.current = p;
      if (cache) setDatos(cache);
      setListo(true);
      await refrescar();
      if (p.notificaciones) {
        const token = await obtenerTokenPush();
        guardarToken(token);
        await registrar(p, token);
      }
    })();
  }, [refrescar, registrar, guardarToken]);

  // Actualización periódica mientras la app está en primer plano
  useEffect(() => {
    const id = setInterval(() => {
      if (RNAppState.currentState === 'active') refrescar();
    }, INTERVALO_MS);
    const sub = RNAppState.addEventListener('change', (s) => s === 'active' && refrescar());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [refrescar]);

  const zonasSeguidas = useMemo(
    () => (datos?.zonas ?? []).filter((z) => prefs.zonas.includes(z.id)),
    [datos, prefs.zonas],
  );

  const valor = useMemo<Estado>(
    () => ({ datos, cargando, sinConexion, error, prefs, listo, pushToken, refrescar, actualizarPrefs, zonasSeguidas }),
    [datos, cargando, sinConexion, error, prefs, listo, pushToken, refrescar, actualizarPrefs, zonasSeguidas],
  );
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp debe usarse dentro de AppStateProvider');
  return v;
}
