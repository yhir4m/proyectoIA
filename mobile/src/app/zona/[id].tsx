import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RainChart } from '../../components/RainChart';
import { ForecastStrip, RiskHero } from '../../components/Risk';
import { Card, Vacio } from '../../components/UI';
import { useApp } from '../../context/AppState';
import { api } from '../../lib/api';
import { C, haceCuanto, nivelInfo } from '../../lib/theme';
import type { DetalleZona } from '../../lib/types';

export default function ZonaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { prefs, actualizarPrefs } = useApp();
  const [d, setD] = useState<DetalleZona | null>(null);
  const [error, setError] = useState(false);
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      setD(await api.zona(id));
      setError(false);
    } catch {
      setError(true);
    } finally {
      setCargando(false);
    }
  }, [id]);

  useEffect(() => {
    let vigente = true;
    api.zona(id)
      .then((r) => { if (vigente) { setD(r); setError(false); } })
      .catch(() => { if (vigente) setError(true); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [id]);

  if (!d) {
    return (
      <View style={s.centro}>
        {cargando ? <ActivityIndicator size="large" color={C.primario} /> : (
          <Vacio icono="cloud-offline" titulo="No se pudo cargar la zona" texto="Revisa tu conexión e intenta de nuevo.">
            <Pressable onPress={cargar} style={s.boton}><Text style={s.botonTxt}>Reintentar</Text></Pressable>
          </Vacio>
        )}
      </View>
    );
  }

  const { prediccion: p, condiciones: c, recomendaciones: r } = d;
  const info = nivelInfo(p.nivel);
  const sigue = prefs.zonas.includes(d.zona.id);

  return (
    <ScrollView contentContainerStyle={s.c} refreshControl={<RefreshControl refreshing={cargando} onRefresh={cargar} />}>
      <Stack.Screen options={{ title: d.zona.nombre }} />
      {d.simulacion ? (
        <View style={s.sim}><Ionicons name="flask" size={16} color={C.simulacionTexto} /><Text style={s.simTxt}>SIMULACRO: datos no reales</Text></View>
      ) : null}
      {error ? <Text style={s.meta}>No se pudo actualizar; mostrando la última consulta.</Text> : null}

      <RiskHero nombre={d.zona.nombre} nivel={p.nivel} subtitulo={r.resumen} />

      <Pressable
        style={[s.seguir, sigue && s.siguiendo]}
        onPress={() => actualizarPrefs({ zonas: sigue ? prefs.zonas.filter((z) => z !== d.zona.id) : [...prefs.zonas, d.zona.id] })}
        accessibilityRole="button"
      >
        <Ionicons name={sigue ? 'notifications' : 'notifications-outline'} size={18} color={sigue ? '#fff' : C.primario} />
        <Text style={[s.seguirTxt, sigue && { color: '#fff' }]}>{sigue ? 'Recibiendo alertas de esta zona' : 'Recibir alertas de esta zona'}</Text>
      </Pressable>

      <Card titulo="Qué hacer ahora">
        {r.acciones.map((a, i) => (
          <View key={i} style={s.accion}>
            <View style={[s.num, { backgroundColor: info.color }]}><Text style={[s.numTxt, { color: info.textoSobre }]}>{i + 1}</Text></View>
            <Text style={s.accionTxt}>{a}</Text>
          </View>
        ))}
        {p.nivel >= 2 ? (
          <Pressable style={[s.boton, { backgroundColor: '#C62828' }]} onPress={() => Linking.openURL('tel:911')} accessibilityRole="button">
            <Ionicons name="call" size={18} color="#fff" />
            <Text style={s.botonTxt}>Llamar al 911</Text>
          </Pressable>
        ) : null}
      </Card>

      <Card titulo="Pronóstico de riesgo">
        <ForecastStrip dias={d.pronostico} />
      </Card>

      <Card titulo="¿Por qué este nivel?">
        {p.factores.map((f, i) => (
          <View key={i} style={s.factor}>
            <Ionicons name="ellipse" size={8} color={C.primario} style={{ marginTop: 7 }} />
            <Text style={s.factorTxt}>{f}</Text>
          </View>
        ))}
        <Text style={s.sub}>Probabilidad estimada por el modelo</Text>
        {Object.entries(p.probabilidades).map(([nivel, prob], i) => (
          <View key={nivel} style={s.probFila} accessibilityLabel={`${nivel}: ${Math.round(prob * 100)} por ciento`}>
            <Text style={s.probEtq}>{nivel}</Text>
            <View style={s.probPista}><View style={[s.probBarra, { width: `${prob * 100}%`, backgroundColor: nivelInfo(i).color }]} /></View>
            <Text style={s.probVal}>{Math.round(prob * 100)}%</Text>
          </View>
        ))}
      </Card>

      <Card titulo="Lluvia pronosticada">
        <RainChart horas={d.lluvia_horaria} />
      </Card>

      <Card titulo="Condiciones actuales">
        <View style={s.grid}>
          <Dato icono="rainy" etq="Lluvia últimas 24 h" val={`${c.lluvia_24h} mm`} />
          <Dato icono="rainy-outline" etq="Lluvia últimas 72 h" val={`${c.lluvia_72h} mm`} />
          <Dato icono="cloud" etq="Pronóstico 24 h" val={`${c.pronostico_lluvia_24h} mm`} />
          <Dato icono="water" etq="Caudal Grijalva" val={`${c.caudal_grijalva_m3s.toLocaleString('es-MX')} m³/s`} />
          <Dato icono="leaf" etq="Humedad del suelo" val={`${Math.round(c.humedad_suelo * 100)} %`} />
          <Dato icono="trending-up" etq="Elevación aprox." val={`${d.zona.elevacion_m} m`} />
        </View>
        <Text style={s.meta}>Actualizado {haceCuanto(d.evaluado)} · {d.fuente}</Text>
      </Card>

      <Text style={s.aviso}>
        Esta aplicación es una herramienta de apoyo. Ante cualquier emergencia sigue siempre las indicaciones de Protección Civil y las autoridades.
      </Text>
    </ScrollView>
  );
}

function Dato({ icono, etq, val }: { icono: keyof typeof Ionicons.glyphMap; etq: string; val: string }) {
  return (
    <View style={s.dato}>
      <Ionicons name={icono} size={18} color={C.primario} />
      <Text style={s.datoVal}>{val}</Text>
      <Text style={s.datoEtq}>{etq}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  c: { padding: 16, gap: 12, paddingBottom: 40 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  sim: { flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: C.simulacion, padding: 8, borderRadius: 8 },
  simTxt: { color: C.simulacionTexto, fontWeight: '700' },
  seguir: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: C.primario, borderRadius: 12, paddingVertical: 11 },
  siguiendo: { backgroundColor: C.primario },
  seguirTxt: { color: C.primario, fontWeight: '700', fontSize: 15 },
  accion: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  num: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  numTxt: { fontWeight: '800', fontSize: 13 },
  accionTxt: { flex: 1, fontSize: 16, lineHeight: 22, color: C.texto },
  factor: { flexDirection: 'row', gap: 8 },
  factorTxt: { flex: 1, fontSize: 15, color: C.texto, lineHeight: 21 },
  sub: { fontSize: 13, fontWeight: '700', color: C.textoSecundario, marginTop: 6 },
  probFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  probEtq: { width: 72, fontSize: 13, color: C.texto },
  probPista: { flex: 1, height: 10, backgroundColor: '#EDF1F6', borderRadius: 5, overflow: 'hidden' },
  probBarra: { height: '100%', borderRadius: 5 },
  probVal: { width: 40, textAlign: 'right', fontSize: 13, fontWeight: '700', color: C.texto },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dato: { width: '48%', flexGrow: 1, backgroundColor: '#F4F7FB', borderRadius: 10, padding: 10, gap: 2 },
  datoVal: { fontSize: 17, fontWeight: '800', color: C.texto },
  datoEtq: { fontSize: 12, color: C.textoSecundario },
  meta: { fontSize: 12, color: C.textoSecundario },
  aviso: { fontSize: 12, color: C.textoSecundario, textAlign: 'center', paddingHorizontal: 8 },
  boton: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: C.primario, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12, marginTop: 4 },
  botonTxt: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
