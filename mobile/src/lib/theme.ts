import type { Nivel } from './types';

/**
 * Colores de riesgo tipo semáforo. Cada nivel también lleva ícono y texto para
 * que la información no dependa solo del color (accesibilidad / daltonismo).
 */
export const NIVELES: Record<
  Nivel,
  { texto: string; color: string; fondo: string; textoSobre: string; icono: string; corto: string }
> = {
  0: { texto: 'Bajo', corto: 'Sin riesgo relevante', color: '#2E7D32', fondo: '#E8F5E9', textoSobre: '#FFFFFF', icono: 'checkmark-circle' },
  1: { texto: 'Moderado', corto: 'Mantente atento', color: '#F2B705', fondo: '#FFF8E1', textoSobre: '#1F1A00', icono: 'alert-circle' },
  2: { texto: 'Alto', corto: 'Prepárate para evacuar', color: '#E65100', fondo: '#FFF3E0', textoSobre: '#FFFFFF', icono: 'warning' },
  3: { texto: 'Muy alto', corto: 'Evacúa si te lo indican', color: '#C62828', fondo: '#FFEBEE', textoSobre: '#FFFFFF', icono: 'alert' },
};

export const C = {
  primario: '#0B5CAD',
  primarioOscuro: '#0B2545',
  fondo: '#F4F6F9',
  tarjeta: '#FFFFFF',
  texto: '#0F1C2E',
  textoSecundario: '#55657A',
  borde: '#E1E7EF',
  simulacion: '#FFF3CD',
  simulacionTexto: '#664D03',
};

export const nivelInfo = (n: number) => NIVELES[(Math.max(0, Math.min(3, n)) as Nivel)];

export function hexAlpha(hex: string, alpha: number) {
  const a = Math.round(alpha * 255).toString(16).padStart(2, '0');
  return `${hex}${a}`;
}

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export function etiquetaDia(fechaIso: string, i: number) {
  if (i === 0) return 'Hoy';
  if (i === 1) return 'Mañana';
  const [y, m, d] = fechaIso.split('-').map(Number);
  return DIAS[new Date(y, m - 1, d).getDay()];
}

export function haceCuanto(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  return new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
}
