import { ScrollView, StyleSheet, Text } from 'react-native';
import type { ZonaResumen } from '../lib/types';
import { ZoneRow } from './Risk';

/** react-native-maps no funciona en web: se muestra la lista ordenada por riesgo. */
export function ZoneMap({ zonas }: { zonas: ZonaResumen[]; seguidas: string[] }) {
  const orden = [...zonas].sort((a, b) => b.indice - a.indice);
  return (
    <ScrollView contentContainerStyle={s.c}>
      <Text style={s.t}>El mapa está disponible en la app móvil. Zonas ordenadas por riesgo:</Text>
      {orden.map((z) => <ZoneRow key={z.id} zona={z} />)}
    </ScrollView>
  );
}

const s = StyleSheet.create({ c: { padding: 16, paddingTop: 190, paddingBottom: 120, gap: 8 }, t: { color: '#55657A' } });
