import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card } from '../../components/UI';
import { C, nivelInfo } from '../../lib/theme';

// Contenido local: debe estar disponible aunque no haya conexión.
const NIVELES_GUIA = [
  { n: 0, que: 'No se esperan inundaciones.', acciones: ['Arma tu mochila de emergencia.', 'Ubica el refugio temporal más cercano y la ruta para llegar.', 'Limpia coladeras y no tires basura a la calle.', 'Acuerda un punto de reunión con tu familia.'] },
  { n: 1, que: 'Pueden presentarse encharcamientos.', acciones: ['Revisa tu mochila de emergencia.', 'Sube documentos y aparatos eléctricos a lugares altos.', 'Carga tu celular y una batería externa.', 'Evita calles con agua acumulada.'] },
  { n: 2, que: 'Es probable que tu zona se inunde.', acciones: ['Prepara a niñas, niños, personas mayores y con discapacidad para salir.', 'Si entra agua, corta la luz y cierra el gas.', 'No cruces corrientes: 15 cm de agua en movimiento pueden derribarte.', 'Sigue las indicaciones de las autoridades.'] },
  { n: 3, que: 'Inundación inminente o en curso.', acciones: ['Evacúa si las autoridades lo indican.', 'No regreses por pertenencias.', 'Aléjate de cables y postes caídos.', 'Si quedas atrapado, sube al punto más alto y llama al 911.'] },
];

const MOCHILA = [
  'Identificaciones, actas y escrituras en bolsa hermética',
  'Agua embotellada y alimentos enlatados para 3 días',
  'Botiquín y medicamentos que tomes regularmente',
  'Linterna, radio de pilas y pilas de repuesto',
  'Cargador y batería externa para el celular',
  'Ropa, impermeable y calzado cerrado',
  'Silbato para pedir ayuda',
  'Efectivo en billetes y monedas',
];

export default function GuiaScreen() {
  const [abierto, setAbierto] = useState<number | null>(null);
  return (
    <ScrollView contentContainerStyle={s.c}>
      <Pressable style={s.emergencia} onPress={() => Linking.openURL('tel:911')} accessibilityRole="button" accessibilityLabel="Llamar al 911">
        <Ionicons name="call" size={26} color="#fff" />
        <View style={{ flex: 1 }}>
          <Text style={s.emergTitulo}>Emergencias: 911</Text>
          <Text style={s.emergSub}>Toca para llamar</Text>
        </View>
      </Pressable>

      <Text style={s.seccion}>¿Qué significa cada nivel?</Text>
      {NIVELES_GUIA.map(({ n, que, acciones }) => {
        const info = nivelInfo(n);
        const abiertoN = abierto === n;
        return (
          <Pressable
            key={n}
            style={[s.nivel, { borderLeftColor: info.color }]}
            onPress={() => setAbierto(abiertoN ? null : n)}
            accessibilityRole="button"
            accessibilityState={{ expanded: abiertoN }}
          >
            <View style={s.nivelTop}>
              <View style={[s.punto, { backgroundColor: info.color }]}>
                <Ionicons name={info.icono as keyof typeof Ionicons.glyphMap} size={18} color={info.textoSobre} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.nivelTitulo}>Riesgo {info.texto.toLowerCase()}</Text>
                <Text style={s.nivelQue}>{que}</Text>
              </View>
              <Ionicons name={abiertoN ? 'chevron-up' : 'chevron-down'} size={20} color={C.textoSecundario} />
            </View>
            {abiertoN ? acciones.map((a, i) => (
              <View key={i} style={s.accion}>
                <Ionicons name="checkmark" size={18} color={info.color} />
                <Text style={s.accionTxt}>{a}</Text>
              </View>
            )) : null}
          </Pressable>
        );
      })}

      <Card titulo="Mochila de emergencia">
        {MOCHILA.map((m) => (
          <View key={m} style={s.accion}>
            <Ionicons name="bag-check-outline" size={18} color={C.primario} />
            <Text style={s.accionTxt}>{m}</Text>
          </View>
        ))}
      </Card>

      <Card titulo="Cómo funciona FREXUS">
        <Text style={s.p}>
          Un modelo de aprendizaje automático entrenado con datos hidrometeorológicos estima el riesgo de inundación de cada zona para las próximas 24 horas y los dos días siguientes.
          Considera la lluvia observada y pronosticada, la humedad del suelo, el caudal de los ríos Grijalva y Carrizal, y la vulnerabilidad de cada zona (elevación, drenaje e historial de inundaciones).
        </Text>
        <Text style={s.p}>Los datos se actualizan cada 30 minutos. Cuando el riesgo de tu zona aumenta, recibes una notificación automática.</Text>
      </Card>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  c: { padding: 16, gap: 12, paddingBottom: 40 },
  emergencia: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#C62828', padding: 16, borderRadius: 14 },
  emergTitulo: { color: '#fff', fontSize: 20, fontWeight: '800' },
  emergSub: { color: '#FFE0E0', fontSize: 14 },
  seccion: { fontSize: 17, fontWeight: '800', color: C.texto, marginTop: 4 },
  nivel: { backgroundColor: C.tarjeta, borderRadius: 12, padding: 14, borderLeftWidth: 6, borderWidth: 1, borderColor: C.borde, gap: 8 },
  nivelTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  punto: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  nivelTitulo: { fontSize: 16, fontWeight: '800', color: C.texto },
  nivelQue: { fontSize: 14, color: C.textoSecundario },
  accion: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  accionTxt: { flex: 1, fontSize: 15, color: C.texto, lineHeight: 21 },
  p: { fontSize: 15, color: C.texto, lineHeight: 22 },
});
