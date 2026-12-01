import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C, etiquetaDia, nivelInfo } from '../lib/theme';
import type { PronosticoDia, ZonaResumen } from '../lib/types';

type IconName = keyof typeof Ionicons.glyphMap;

/** Insignia de nivel: color + ícono + texto (nunca solo color). */
export function RiskBadge({ nivel, grande = false }: { nivel: number; grande?: boolean }) {
  const info = nivelInfo(nivel);
  return (
    <View
      style={[s.badge, { backgroundColor: info.color }, grande && s.badgeGrande]}
      accessibilityRole="text"
      accessibilityLabel={`Riesgo ${info.texto}`}
    >
      <Ionicons name={info.icono as IconName} size={grande ? 18 : 13} color={info.textoSobre} />
      <Text style={[s.badgeTxt, { color: info.textoSobre }, grande && { fontSize: 16 }]}>{info.texto}</Text>
    </View>
  );
}

/** Tarjeta principal de riesgo de una zona. */
export function RiskHero({ nombre, nivel, subtitulo }: { nombre: string; nivel: number; subtitulo?: string }) {
  const info = nivelInfo(nivel);
  return (
    <View style={[s.hero, { backgroundColor: info.fondo, borderColor: info.color }]}>
      <View style={[s.heroIcono, { backgroundColor: info.color }]}>
        <Ionicons name={info.icono as IconName} size={34} color={info.textoSobre} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.heroZona} numberOfLines={1}>{nombre}</Text>
        <Text style={[s.heroNivel, { color: nivel === 1 ? '#7A5C00' : info.color }]}>Riesgo {info.texto.toLowerCase()}</Text>
        <Text style={s.heroCorto}>{subtitulo ?? info.corto}</Text>
      </View>
    </View>
  );
}

export function ForecastStrip({ dias }: { dias: PronosticoDia[] }) {
  return (
    <View style={s.strip}>
      {dias.map((d, i) => {
        const info = nivelInfo(d.nivel);
        return (
          <View key={d.fecha} style={s.stripDia} accessibilityLabel={`${etiquetaDia(d.fecha, i)}: riesgo ${info.texto}`}>
            <Text style={s.stripEtq}>{etiquetaDia(d.fecha, i)}</Text>
            <View style={[s.stripBarra, { backgroundColor: info.color }]} />
            <Text style={s.stripTxt}>{info.texto}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function ZoneRow({ zona, onPress }: { zona: ZonaResumen; onPress?: () => void }) {
  const info = nivelInfo(zona.nivel);
  return (
    <Pressable
      onPress={onPress ?? (() => router.push({ pathname: '/zona/[id]', params: { id: zona.id } }))}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={`${zona.nombre}, riesgo ${info.texto}. Ver detalle`}
    >
      <View style={[s.rowFranja, { backgroundColor: info.color }]} />
      <View style={{ flex: 1 }}>
        <Text style={s.rowNombre}>{zona.nombre}</Text>
        <Text style={s.rowSub}>Río {zona.rio} · índice {Math.round(zona.indice)}/100</Text>
      </View>
      <RiskBadge nivel={zona.nivel} />
      <Ionicons name="chevron-forward" size={18} color={C.textoSecundario} />
    </Pressable>
  );
}

export function Legend() {
  return (
    <View style={s.legend} accessibilityLabel="Leyenda de niveles de riesgo">
      {[0, 1, 2, 3].map((n) => (
        <View key={n} style={s.legendItem}>
          <View style={[s.legendDot, { backgroundColor: nivelInfo(n).color }]} />
          <Text style={s.legendTxt}>{nivelInfo(n).texto}</Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, alignSelf: 'flex-start' },
  badgeGrande: { paddingHorizontal: 14, paddingVertical: 7 },
  badgeTxt: { fontWeight: '700', fontSize: 12 },
  hero: { flexDirection: 'row', gap: 14, alignItems: 'center', padding: 16, borderRadius: 16, borderWidth: 2 },
  heroIcono: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  heroZona: { fontSize: 14, color: C.textoSecundario, fontWeight: '600' },
  heroNivel: { fontSize: 24, fontWeight: '800', marginVertical: 1 },
  heroCorto: { fontSize: 15, color: C.texto },
  strip: { flexDirection: 'row', gap: 8 },
  stripDia: { flex: 1, backgroundColor: C.tarjeta, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: C.borde, alignItems: 'center', gap: 6 },
  stripEtq: { fontSize: 13, color: C.textoSecundario, fontWeight: '600' },
  stripBarra: { height: 8, alignSelf: 'stretch', borderRadius: 4 },
  stripTxt: { fontSize: 14, fontWeight: '700', color: C.texto },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.tarjeta, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: C.borde },
  rowFranja: { width: 5, alignSelf: 'stretch', borderRadius: 3 },
  rowNombre: { fontSize: 16, fontWeight: '700', color: C.texto },
  rowSub: { fontSize: 13, color: C.textoSecundario, marginTop: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 12, height: 12, borderRadius: 6 },
  legendTxt: { fontSize: 13, color: C.texto, fontWeight: '600' },
});
