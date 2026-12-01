import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';
import { hexAlpha, nivelInfo } from '../lib/theme';
import type { ZonaResumen } from '../lib/types';

// Centro y extensión que abarcan todas las zonas monitoreadas
const VILLAHERMOSA = { latitude: 17.978, longitude: -92.933, latitudeDelta: 0.115, longitudeDelta: 0.08 };
// Espacio ocupado por las tarjetas superpuestas (arriba: estado; abajo: leyenda)
const PADDING = { top: 230, right: 0, bottom: 150, left: 0 };

export function ZoneMap({ zonas, seguidas }: { zonas: ZonaResumen[]; seguidas: string[] }) {
  return (
    <MapView style={StyleSheet.absoluteFill} initialRegion={VILLAHERMOSA} mapPadding={PADDING} showsUserLocation toolbarEnabled={false}>
      {zonas.map((z) => {
        const info = nivelInfo(z.nivel);
        const mia = seguidas.includes(z.id);
        return [
          <Circle
            key={`c-${z.id}`}
            center={{ latitude: z.lat, longitude: z.lon }}
            radius={z.radio_m}
            fillColor={hexAlpha(info.color, z.nivel === 0 ? 0.25 : 0.45)}
            strokeColor={mia ? '#0B2545' : info.color}
            strokeWidth={mia ? 3 : 1.5}
          />,
          <Marker
            key={`m-${z.id}`}
            coordinate={{ latitude: z.lat, longitude: z.lon }}
            title={`${z.nombre}${mia ? ' (mi zona)' : ''}`}
            description={`Riesgo ${info.texto} · toca para ver detalle`}
            pinColor={info.color}
            onCalloutPress={() => router.push({ pathname: '/zona/[id]', params: { id: z.id } })}
          />,
        ];
      })}
    </MapView>
  );
}
