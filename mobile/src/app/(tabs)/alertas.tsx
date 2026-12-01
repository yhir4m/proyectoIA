import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { RiskBadge } from '../../components/Risk';
import { Vacio } from '../../components/UI';
import { useApp } from '../../context/AppState';
import { api } from '../../lib/api';
import { C, haceCuanto, nivelInfo } from '../../lib/theme';
import type { Alerta } from '../../lib/types';

export default function AlertasScreen() {
  const { prefs, datos } = useApp();
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [soloMias, setSoloMias] = useState(true);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(false);
  const nombres = Object.fromEntries((datos?.zonas ?? []).map((z) => [z.id, z.nombre]));

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const filtro = soloMias && prefs.zonas.length ? prefs.zonas : undefined;
      setAlertas((await api.alertas(filtro)).alertas);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setCargando(false);
    }
  }, [soloMias, prefs.zonas]);

  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));

  return (
    <FlatList
      data={alertas}
      keyExtractor={(a) => String(a.id)}
      contentContainerStyle={s.c}
      refreshControl={<RefreshControl refreshing={cargando} onRefresh={cargar} />}
      ListHeaderComponent={
        <View style={s.filtros}>
          {[{ v: true, t: 'Mis zonas' }, { v: false, t: 'Toda la ciudad' }].map((f) => (
            <Pressable key={f.t} onPress={() => setSoloMias(f.v)} style={[s.filtro, soloMias === f.v && s.filtroOn]} accessibilityRole="button" accessibilityState={{ selected: soloMias === f.v }}>
              <Text style={[s.filtroTxt, soloMias === f.v && { color: '#fff' }]}>{f.t}</Text>
            </Pressable>
          ))}
        </View>
      }
      ListEmptyComponent={
        error ? (
          <Vacio icono="cloud-offline" titulo="Sin conexión" texto="No se pudo cargar el historial de alertas." />
        ) : (
          <Vacio icono="notifications-off" titulo="Sin alertas" texto={soloMias && prefs.zonas.length ? 'No se han emitido alertas para tus zonas.' : 'No se han emitido alertas recientemente.'} />
        )
      }
      renderItem={({ item: a }) => {
        const sube = a.nivel > a.nivel_anterior;
        return (
          <Pressable
            style={[s.item, { borderLeftColor: nivelInfo(a.nivel).color }]}
            onPress={() => router.push({ pathname: '/zona/[id]', params: { id: a.zona_id } })}
            accessibilityRole="button"
          >
            <View style={s.itemTop}>
              <Ionicons name={sube ? 'trending-up' : 'trending-down'} size={18} color={sube ? '#C62828' : '#2E7D32'} />
              <Text style={s.zona}>{nombres[a.zona_id] ?? a.zona_id}</Text>
              <RiskBadge nivel={a.nivel} />
            </View>
            <Text style={s.titulo}>{a.titulo}</Text>
            <Text style={s.msg}>{a.mensaje}</Text>
            <Text style={s.meta}>
              {haceCuanto(a.creado)} · de {nivelInfo(a.nivel_anterior).texto} a {nivelInfo(a.nivel).texto}
              {a.simulacion ? ' · simulacro' : ''}
            </Text>
          </Pressable>
        );
      }}
    />
  );
}

const s = StyleSheet.create({
  c: { padding: 16, gap: 10, paddingBottom: 40 },
  filtros: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  filtro: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 99, backgroundColor: '#E6EFF9' },
  filtroOn: { backgroundColor: C.primario },
  filtroTxt: { color: C.primario, fontWeight: '700' },
  item: { backgroundColor: C.tarjeta, borderRadius: 12, padding: 14, borderLeftWidth: 6, borderWidth: 1, borderColor: C.borde, gap: 4 },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  zona: { flex: 1, fontSize: 13, fontWeight: '700', color: C.textoSecundario },
  titulo: { fontSize: 16, fontWeight: '800', color: C.texto },
  msg: { fontSize: 14, color: C.texto, lineHeight: 20 },
  meta: { fontSize: 12, color: C.textoSecundario },
});
