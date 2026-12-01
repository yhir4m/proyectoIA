import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { useApp } from '../../context/AppState';
import { C } from '../../lib/theme';

type IconName = keyof typeof Ionicons.glyphMap;
function icono(name: IconName) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} size={size} color={color as string} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  const { zonasSeguidas, prefs } = useApp();
  const enAlerta = zonasSeguidas.filter((z) => z.nivel >= prefs.umbral).length;
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: C.primario,
        tabBarInactiveTintColor: '#6B7A8F',
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        headerStyle: { backgroundColor: C.primarioOscuro },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700' },
        sceneStyle: { backgroundColor: C.fondo },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Mapa de riesgo', tabBarLabel: 'Mapa', tabBarIcon: icono('map') }} />
      <Tabs.Screen
        name="mizona"
        options={{
          title: 'Mi zona',
          tabBarIcon: icono('home'),
          tabBarBadge: enAlerta ? enAlerta : undefined,
          tabBarBadgeStyle: { backgroundColor: '#C62828' },
        }}
      />
      <Tabs.Screen name="alertas" options={{ title: 'Alertas', tabBarIcon: icono('notifications') }} />
      <Tabs.Screen name="guia" options={{ title: 'Qué hacer', tabBarIcon: icono('shield-checkmark') }} />
      <Tabs.Screen name="ajustes" options={{ title: 'Ajustes', tabBarIcon: icono('settings') }} />
    </Tabs>
  );
}
