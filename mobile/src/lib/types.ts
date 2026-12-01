export type Nivel = 0 | 1 | 2 | 3;

export interface MetaEvaluacion {
  evaluado: string;
  fuente: string;
  simulacion: boolean;
  escenario: string | null;
}

export interface PronosticoDia {
  fecha: string;
  nivel: Nivel;
  indice: number;
}

export interface ZonaResumen {
  id: string;
  nombre: string;
  lat: number;
  lon: number;
  radio_m: number;
  rio: string;
  nivel: Nivel;
  nivel_texto: string;
  indice: number;
  pronostico: PronosticoDia[];
}

export interface RespuestaZonas extends MetaEvaluacion {
  zonas: ZonaResumen[];
}

export interface Recomendacion {
  titulo: string;
  resumen: string;
  acciones: string[];
}

export interface DetalleZona extends MetaEvaluacion {
  zona: {
    id: string;
    nombre: string;
    lat: number;
    lon: number;
    elevacion_m: number;
    dist_rio_m: number;
    rio: string;
  };
  prediccion: {
    nivel: Nivel;
    nivel_texto: string;
    indice: number;
    probabilidades: Record<string, number>;
    factores: string[];
  };
  pronostico: (PronosticoDia & { nivel_texto: string })[];
  condiciones: {
    lluvia_24h: number;
    lluvia_72h: number;
    pronostico_lluvia_24h: number;
    pronostico_lluvia_72h: number;
    humedad_suelo: number;
    caudal_grijalva_m3s: number;
  };
  lluvia_horaria: { hora: string; mm: number }[];
  recomendaciones: Recomendacion;
}

export interface Alerta {
  id: number;
  zona_id: string;
  nivel: Nivel;
  nivel_anterior: Nivel;
  titulo: string;
  mensaje: string;
  simulacion: boolean;
  enviadas: number;
  creado: string;
}

export interface Preferencias {
  zonas: string[];
  umbral: 1 | 2 | 3;
  notificaciones: boolean;
}
