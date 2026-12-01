import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useApp } from '../context/AppState';
import { C, haceCuanto } from '../lib/theme';

export function Card({ titulo, children, style }: { titulo?: string; children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[s.card, style]}>
      {titulo ? <Text style={s.cardTitulo} accessibilityRole="header">{titulo}</Text> : null}
      {children}
    </View>
  );
}

/** Avisos de contexto: simulacro, sin conexión, y hora de la última actualización. */
export function StatusBanner() {
  const { datos, sinConexion, error } = useApp();
  return (
    <View style={{ gap: 8 }}>
      {datos?.simulacion ? (
        <View style={[s.aviso, { backgroundColor: C.simulacion }]}>
          <Ionicons name="flask" size={18} color={C.simulacionTexto} />
          <Text style={[s.avisoTxt, { color: C.simulacionTexto }]}>
            SIMULACRO activo: los niveles mostrados no corresponden a condiciones reales.
          </Text>
        </View>
      ) : null}
      {sinConexion ? (
        <View style={[s.aviso, { backgroundColor: '#E3EAF3' }]}>
          <Ionicons name="cloud-offline" size={18} color={C.primarioOscuro} />
          <Text style={s.avisoTxt}>Sin conexión. Mostrando la última información guardada.</Text>
        </View>
      ) : null}
      {error && !datos ? (
        <View style={[s.aviso, { backgroundColor: '#FFEBEE' }]}>
          <Ionicons name="warning" size={18} color="#C62828" />
          <Text style={s.avisoTxt}>{error}</Text>
        </View>
      ) : null}
      {datos ? (
        <Text style={s.meta}>Actualizado {haceCuanto(datos.evaluado)} · {datos.fuente}</Text>
      ) : null}
    </View>
  );
}

export function Vacio({ icono, titulo, texto, children }: { icono: keyof typeof Ionicons.glyphMap; titulo: string; texto: string; children?: ReactNode }) {
  return (
    <View style={s.vacio}>
      <Ionicons name={icono} size={44} color={C.primario} />
      <Text style={s.vacioTitulo}>{titulo}</Text>
      <Text style={s.vacioTxt}>{texto}</Text>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.tarjeta, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: C.borde, gap: 10 },
  cardTitulo: { fontSize: 17, fontWeight: '800', color: C.texto },
  aviso: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 10, borderRadius: 10 },
  avisoTxt: { flex: 1, fontSize: 13, color: C.texto, fontWeight: '600' },
  meta: { fontSize: 12, color: C.textoSecundario },
  vacio: { alignItems: 'center', padding: 24, gap: 8 },
  vacioTitulo: { fontSize: 18, fontWeight: '800', color: C.texto, textAlign: 'center' },
  vacioTxt: { fontSize: 15, color: C.textoSecundario, textAlign: 'center', lineHeight: 21 },
});
