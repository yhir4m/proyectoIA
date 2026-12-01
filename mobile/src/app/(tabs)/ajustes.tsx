import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Card } from '../../components/UI';
import { useApp } from '../../context/AppState';
import { API_URL } from '../../lib/api';
import { notificacionLocal, pedirPermiso } from '../../lib/notifications';
import { C, nivelInfo } from '../../lib/theme';

const UMBRALES: { v: 1 | 2 | 3; desc: string }[] = [
  { v: 1, desc: 'Desde riesgo moderado (más avisos)' },
  { v: 2, desc: 'Desde riesgo alto (recomendado)' },
  { v: 3, desc: 'Solo riesgo muy alto' },
];

export default function AjustesScreen() {
  const { prefs, actualizarPrefs, pushToken, zonasSeguidas } = useApp();

  async function probar() {
    if (!(await pedirPermiso())) return;
    await notificacionLocal('Notificación de prueba', 'Así recibirás las alertas de riesgo de tu zona.', zonasSeguidas[0]?.id ?? 'centro', 2);
  }

  return (
    <ScrollView contentContainerStyle={s.c}>
      <Card titulo="Notificaciones">
        <View style={s.fila}>
          <View style={{ flex: 1 }}>
            <Text style={s.etq}>Alertas automáticas</Text>
            <Text style={s.sub}>Te avisamos cuando aumente el riesgo en tus zonas.</Text>
          </View>
          <Switch
            value={prefs.notificaciones}
            onValueChange={(v) => actualizarPrefs({ notificaciones: v })}
            trackColor={{ true: C.primario }}
            accessibilityLabel="Activar alertas automáticas"
          />
        </View>
        <Text style={[s.etq, { marginTop: 6 }]}>Avisarme cuando el riesgo sea:</Text>
        {UMBRALES.map((u) => {
          const sel = prefs.umbral === u.v;
          return (
            <Pressable
              key={u.v}
              style={[s.opcion, sel && { borderColor: C.primario, backgroundColor: '#EEF5FD' }]}
              onPress={() => actualizarPrefs({ umbral: u.v })}
              accessibilityRole="radio"
              accessibilityState={{ selected: sel }}
              disabled={!prefs.notificaciones}
            >
              <Ionicons name={sel ? 'radio-button-on' : 'radio-button-off'} size={20} color={C.primario} />
              <View style={[s.punto, { backgroundColor: nivelInfo(u.v).color }]} />
              <Text style={[s.opcionTxt, !prefs.notificaciones && { opacity: 0.5 }]}>{u.desc}</Text>
            </Pressable>
          );
        })}
        <Pressable style={s.boton} onPress={probar} accessibilityRole="button">
          <Ionicons name="notifications" size={18} color={C.primario} />
          <Text style={s.botonTxt}>Enviar notificación de prueba</Text>
        </Pressable>
      </Card>

      <Card titulo="Estado de la conexión">
        <Info etq="Zonas seguidas" val={zonasSeguidas.length ? zonasSeguidas.map((z) => z.nombre).join(', ') : 'Ninguna'} />
        <Info etq="Alertas push (en la nube)" val={pushToken ? 'Activas' : 'No disponibles — se usan avisos locales al abrir la app'} />
        <Info etq="Servidor" val={API_URL} />
      </Card>

      <Text style={s.legal}>
        FREXUS v1.0 · Proyecto académico de alerta temprana de inundaciones para Villahermosa, Tabasco.
        Los pronósticos son estimaciones y no sustituyen los avisos oficiales de Protección Civil, CONAGUA o el SMN.
      </Text>
    </ScrollView>
  );
}

function Info({ etq, val }: { etq: string; val: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={s.sub}>{etq}</Text>
      <Text style={s.val}>{val}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  c: { padding: 16, gap: 12, paddingBottom: 40 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  etq: { fontSize: 16, fontWeight: '700', color: C.texto },
  sub: { fontSize: 13, color: C.textoSecundario },
  val: { fontSize: 15, color: C.texto },
  opcion: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, borderWidth: 1.5, borderColor: C.borde },
  opcionTxt: { flex: 1, fontSize: 15, color: C.texto },
  punto: { width: 12, height: 12, borderRadius: 6 },
  boton: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E6EFF9', paddingVertical: 12, borderRadius: 10, marginTop: 4 },
  botonTxt: { color: C.primario, fontWeight: '700', fontSize: 15 },
  legal: { fontSize: 12, color: C.textoSecundario, textAlign: 'center', lineHeight: 18, paddingHorizontal: 8 },
});
