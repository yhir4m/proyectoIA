import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppStateProvider } from '../context/AppState';
import { C } from '../lib/theme';

/** Al tocar una alerta, abrir el detalle de la zona correspondiente. */
function useAbrirZonaDesdeNotificacion() {
  const respuesta = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const zona = respuesta?.notification.request.content.data?.zona_id;
    if (typeof zona === 'string' && respuesta?.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
      router.push({ pathname: '/zona/[id]', params: { id: zona } });
      Notifications.clearLastNotificationResponseAsync();
    }
  }, [respuesta]);
}

export default function RootLayout() {
  useAbrirZonaDesdeNotificacion();
  return (
    <AppStateProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: C.primarioOscuro },
          headerTintColor: '#fff',
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: C.fondo },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="zona/[id]" options={{ title: 'Detalle de zona', headerBackTitle: 'Atrás' }} />
      </Stack>
    </AppStateProvider>
  );
}
