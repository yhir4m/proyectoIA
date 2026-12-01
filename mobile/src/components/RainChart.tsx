import { StyleSheet, Text, View } from 'react-native';
import { C } from '../lib/theme';

/** Lluvia pronosticada en bloques de 6 h para las próximas 72 h (barras simples, sin dependencias). */
export function RainChart({ horas }: { horas: { hora: string; mm: number }[] }) {
  if (!horas.length) return <Text style={s.vacio}>Sin pronóstico de lluvia disponible.</Text>;
  const bloques: { etq: string; mm: number }[] = [];
  for (let i = 0; i < horas.length; i += 6) {
    const grupo = horas.slice(i, i + 6);
    const h = Number(grupo[0].hora.slice(11, 13));
    const dia = i < 24 ? 'Hoy' : i < 48 ? '+1d' : '+2d';
    bloques.push({ etq: i % 24 === 0 ? dia : `${h}h`, mm: grupo.reduce((a, b) => a + b.mm, 0) });
  }
  const max = Math.max(10, ...bloques.map((b) => b.mm));
  const total = bloques.reduce((a, b) => a + b.mm, 0);
  return (
    <View accessibilityLabel={`Lluvia pronosticada en 72 horas: ${total.toFixed(0)} milímetros`}>
      <View style={s.grafica}>
        {bloques.map((b, i) => (
          <View key={i} style={s.col}>
            <View style={[s.barra, { height: `${Math.max(2, (b.mm / max) * 100)}%`, backgroundColor: b.mm >= 30 ? '#E65100' : b.mm >= 10 ? '#1E88E5' : '#90CAF9' }]} />
          </View>
        ))}
      </View>
      <View style={s.ejes}>
        {bloques.map((b, i) => (
          <Text key={i} style={s.etq}>{i % 2 === 0 ? b.etq : ''}</Text>
        ))}
      </View>
      <Text style={s.total}>Total próximas 72 h: <Text style={{ fontWeight: '800' }}>{total.toFixed(0)} mm</Text> · máx. {max.toFixed(0)} mm por bloque de 6 h</Text>
    </View>
  );
}

const s = StyleSheet.create({
  grafica: { height: 110, flexDirection: 'row', alignItems: 'flex-end', gap: 3, borderBottomWidth: 1, borderColor: C.borde },
  col: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  barra: { borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  ejes: { flexDirection: 'row', gap: 3, marginTop: 4 },
  etq: { flex: 1, fontSize: 10, color: C.textoSecundario },
  total: { fontSize: 13, color: C.textoSecundario, marginTop: 8 },
  vacio: { color: C.textoSecundario },
});
