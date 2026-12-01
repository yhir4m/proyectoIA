import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Legend, RiskBadge } from '../../components/Risk';
import { StatusBanner } from '../../components/UI';
import { ZoneMap } from '../../components/ZoneMap';
import { useApp } from '../../context/AppState';
import { C, nivelInfo } from '../../lib/theme';

export default function MapaScreen() {
  const { datos, cargando, refrescar, prefs, zonasSeguidas } = useApp();
  const zonas = datos?.zonas ?? [];
  const enRiesgo = zonas.filter((z) => z.nivel >= 2).length;
  const peor = [...zonasSeguidas].sort((a, b) => b.nivel - a.nivel)[0];

  return (
    <View style={{ flex: 1 }}>
      <ZoneMap zonas={zonas} seguidas={prefs.zonas} />

      <View style={s.arriba} pointerEvents="box-none">
        {peor ? (
          <Pressable
            style={[s.tarjeta, { borderLeftColor: nivelInfo(peor.nivel).color }]}
            onPress={() => router.push({ pathname: '/zona/[id]', params: { id: peor.id } })}
            accessibilityRole="button"
            accessibilityLabel={`Tu zona ${peor.nombre}: riesgo ${nivelInfo(peor.nivel).texto}. Ver detalle`}
          >
            <View style={{ flex: 1 }}>
              <Text style={s.etq}>{zonasSeguidas.length > 1 ? 'Tu zona con mayor riesgo' : 'Tu zona'}</Text>
              <Text style={s.nombre}>{peor.nombre}</Text>
              <Text style={s.corto}>{nivelInfo(peor.nivel).corto}</Text>
            </View>
            <RiskBadge nivel={peor.nivel} grande />
          </Pressable>
        ) : (
          <Pressable style={[s.tarjeta, { borderLeftColor: C.primario }]} onPress={() => router.push('/mizona')} accessibilityRole="button">
            <Ionicons name="location" size={26} color={C.primario} />
            <View style={{ flex: 1 }}>
              <Text style={s.nombre}>Elige tu zona</Text>
              <Text style={s.corto}>Para recibir alertas del lugar donde vives o trabajas.</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.textoSecundario} />
          </Pressable>
        )}
        <View style={s.estado}><StatusBanner /></View>
      </View>

      <View style={s.abajo}>
        <View style={s.resumen}>
          <Text style={s.resumenTxt}>
            {zonas.length
              ? enRiesgo
                ? `${enRiesgo} de ${zonas.length} zonas con riesgo alto o muy alto`
                : `Sin zonas con riesgo alto (${zonas.length} monitoreadas)`
              : 'Cargando zonas…'}
          </Text>
          <Pressable onPress={refrescar} hitSlop={12} accessibilityLabel="Actualizar datos" accessibilityRole="button">
            {cargando ? <ActivityIndicator color={C.primario} /> : <Ionicons name="refresh" size={22} color={C.primario} />}
          </Pressable>
        </View>
        <Legend />
        <Text style={s.ayuda}>Toca un marcador y luego su globo para ver el detalle.</Text>
      </View>
    </View>
  );
}

const sombra = { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 4 };
const s = StyleSheet.create({
  arriba: { position: 'absolute', top: 12, left: 12, right: 12, gap: 8 },
  tarjeta: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', padding: 14, borderRadius: 14, borderLeftWidth: 6, ...sombra },
  etq: { fontSize: 12, color: C.textoSecundario, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4 },
  nombre: { fontSize: 18, fontWeight: '800', color: C.texto },
  corto: { fontSize: 14, color: C.texto, marginTop: 1 },
  estado: { backgroundColor: 'rgba(255,255,255,0.93)', borderRadius: 10, padding: 8 },
  abajo: { position: 'absolute', bottom: 12, left: 12, right: 12, backgroundColor: '#fff', borderRadius: 14, padding: 12, gap: 8, ...sombra },
  resumen: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  resumenTxt: { flex: 1, fontSize: 15, fontWeight: '700', color: C.texto },
  ayuda: { fontSize: 12, color: C.textoSecundario, textAlign: 'center' },
});
