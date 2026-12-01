import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import type { Nivel } from './types';

// Mostrar las alertas aunque la app esté abierta (API de SDK 58)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** Canales Android: las alertas críticas suenan e interrumpen con prioridad máxima. */
export async function configurarCanales() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('alertas', {
    name: 'Alertas de riesgo',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#E65100',
  });
  await Notifications.setNotificationChannelAsync('alertas-criticas', {
    name: 'Alertas críticas (riesgo alto y muy alto)',
    importance: AndroidImportance.MAX,
    vibrationPattern: [0, 600, 300, 600, 300, 600],
    lightColor: '#C62828',
    bypassDnd: true,
  });
}

export async function pedirPermiso(): Promise<boolean> {
  const actual = await Notifications.getPermissionsAsync();
  if (actual.granted) return true;
  const r = await Notifications.requestPermissionsAsync();
  return r.granted;
}

/**
 * Obtiene el token de Expo Push. Devuelve null cuando no es posible
 * (simulador, permiso denegado, Expo Go en Android, sin projectId de EAS).
 * En esos casos la app recurre a notificaciones locales al consultar la API.
 */
export async function obtenerTokenPush(): Promise<string | null> {
  if (!Device.isDevice) return null;
  await configurarCanales(); // Android 13+: crear canal antes de pedir el token
  if (!(await pedirPermiso())) return null;
  const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
  if (!projectId) return null;
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return data;
  } catch (e) {
    console.warn('[FREXUS] No se pudo obtener token push:', e);
    return null;
  }
}

export async function notificacionLocal(titulo: string, cuerpo: string, zonaId: string, nivel: Nivel) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: titulo,
      body: cuerpo,
      data: { zona_id: zonaId, nivel },
      sound: 'default',
    },
    // Inmediata; en Android se envía por el canal según la gravedad
    trigger: Platform.OS === 'android' ? { channelId: nivel >= 2 ? 'alertas-criticas' : 'alertas' } : null,
  });
}
