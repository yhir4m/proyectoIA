import Ionicons from '@expo/vector-icons/Ionicons';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ForecastStrip, RiskHero, ZoneRow } from '../../components/Risk';
import { Card, StatusBanner, Vacio } from '../../components/UI';
import { useApp } from '../../context/AppState';
import { api } from '../../lib/api';
import { C } from '../../lib/theme';

export default function MiZonaScreen() {
  const { datos, zonasSeguidas, prefs, actualizarPrefs, cargando, refrescar } = useApp();
  const [ubicando, setUbicando] = useState(false);

  async function usarUbicacion() {
    setUbicando(true);
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) {
        Alert.alert('Permiso denegado', 'Puedes elegir tu zona manualmente de la lista.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const r = await api.zonaCercana(pos.coords.latitude, pos.coords.longitude);
      if (!r.dentro_cobertura) {
        Alert.alert('Fuera de cobertura', `Tu ubicación está a ${(r.distancia_m / 1000).toFixed(1)} km de la zona monitoreada más cercana (${r.nombre}). Puedes elegir una zona manualmente.`);
        return;
      }
      if (!prefs.zonas.includes(r.zona_id)) await actualizarPrefs({ zonas: [...prefs.zonas, r.zona_id] });
      Alert.alert('Zona agregada', `Recibirás alertas de ${r.nombre}.`);
    } catch {
      Alert.alert('No se pudo obtener tu ubicación', 'Verifica que el GPS esté activo o elige tu zona de la lista.');
    } finally {
      setUbicando(false);
    }
  }

  const alternar = (id: string) =>
    actualizarPrefs({ zonas: prefs.zonas.includes(id) ? prefs.zonas.filter((z) => z !== id) : [...prefs.zonas, id] });

  const otras = (datos?.zonas ?? []).filter((z) => !prefs.zonas.includes(z.id)).sort((a, b) => a.nombre.localeCompare(b.nombre));

  return (
    <ScrollView contentContainerStyle={s.c} refreshControl={<RefreshControl refreshing={cargando} onRefresh={refrescar} />}>
      <StatusBanner />

      {zonasSeguidas.length === 0 ? (
        <Card>
          <Vacio icono="home" titulo="¿Dónde vives o trabajas?" texto="Elige una o más zonas para ver su riesgo y recibir alertas automáticas cuando aumente.">
            <Pressable style={s.boton} onPress={usarUbicacion} disabled={ubicando} accessibilityRole="button">
              {ubicando ? <ActivityIndicator color="#fff" /> : <Ionicons name="locate" size={20} color="#fff" />}
              <Text style={s.botonTxt}>Usar mi ubicación</Text>
            </Pressable>
          </Vacio>
        </Card>
      ) : (
        zonasSeguidas.map((z) => (
          <Card key={z.id}>
            <Pressable onPress={() => router.push({ pathname: '/zona/[id]', params: { id: z.id } })} accessibilityRole="button" accessibilityLabel={`Ver detalle de ${z.nombre}`}>
              <RiskHero nombre={z.nombre} nivel={z.nivel} />
            </Pressable>
            <Text style={s.sub}>Pronóstico de riesgo</Text>
            <ForecastStrip dias={z.pronostico} />
            <View style={s.acciones}>
              <Pressable style={s.enlace} onPress={() => router.push({ pathname: '/zona/[id]', params: { id: z.id } })}>
                <Text style={s.enlaceTxt}>Ver qué hacer y detalles</Text>
                <Ionicons name="arrow-forward" size={16} color={C.primario} />
              </Pressable>
              <Pressable onPress={() => alternar(z.id)} hitSlop={8} accessibilityLabel={`Dejar de seguir ${z.nombre}`}>
                <Text style={s.quitar}>Quitar</Text>
              </Pressable>
            </View>
          </Card>
        ))
      )}

      {zonasSeguidas.length > 0 ? (
        <Pressable style={[s.boton, s.botonSec]} onPress={usarUbicacion} disabled={ubicando}>
          {ubicando ? <ActivityIndicator color={C.primario} /> : <Ionicons name="locate" size={18} color={C.primario} />}
          <Text style={[s.botonTxt, { color: C.primario }]}>Agregar zona por mi ubicación</Text>
        </Pressable>
      ) : null}

      <Text style={s.seccion}>Agregar otra zona</Text>
      {otras.map((z) => (
        <View key={z.id} style={s.fila}>
          <View style={{ flex: 1 }}><ZoneRow zona={z} /></View>
          <Pressable style={s.mas} onPress={() => alternar(z.id)} accessibilityRole="button" accessibilityLabel={`Seguir ${z.nombre}`}>
            <Ionicons name="add" size={24} color="#fff" />
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  c: { padding: 16, gap: 12, paddingBottom: 40 },
  sub: { fontSize: 14, fontWeight: '700', color: C.textoSecundario },
  acciones: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  enlace: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  enlaceTxt: { color: C.primario, fontWeight: '700', fontSize: 15 },
  quitar: { color: C.textoSecundario, fontSize: 14 },
  boton: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: C.primario, paddingVertical: 13, paddingHorizontal: 20, borderRadius: 12, marginTop: 8 },
  botonSec: { backgroundColor: '#E6EFF9', marginTop: 0 },
  botonTxt: { color: '#fff', fontWeight: '700', fontSize: 16 },
  seccion: { fontSize: 17, fontWeight: '800', color: C.texto, marginTop: 8 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mas: { backgroundColor: C.primario, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
