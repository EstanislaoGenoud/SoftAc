// Enums y constantes para Alertas Académicas (Sprint 6: HU-33 #361, HU-34 #372)

export enum TipoAlerta {
  INASISTENCIAS_CONSECUTIVAS = 'INASISTENCIAS_CONSECUTIVAS', // HU-33 #361
  BAJO_RENDIMIENTO = 'BAJO_RENDIMIENTO',                     // HU-34 #372
  ASISTENCIA_BAJA = 'ASISTENCIA_BAJA',                       // HU-16 #205
}

export enum SeveridadAlerta {
  MEDIO = 'MEDIO',
  ALTO = 'ALTO',
  CRITICO = 'CRITICO',
}

export enum EstadoAlerta {
  ACTIVA = 'ACTIVA',
  REVISADA = 'REVISADA',
  DESCARTADA = 'DESCARTADA',
}

// Configuración por defecto de inasistencias consecutivas (HU-33 #362, #363, #365, #366)
export const DEFAULT_CONFIG_ALERTAS = {
  // HU-33: Inasistencias consecutivas
  primerUmbralInasistencias: 3,  // Primer umbral -> Nivel ALTO (#365)
  segundoUmbralInasistencias: 5, // Segundo umbral -> Nivel CRITICO (#366)
  
  // HU-34: Rendimiento académico (#373)
  limiteBajoRendimiento: 6.0,    // Límite configurable de aprobación/rendimiento
  limiteCriticoRendimiento: 4.0, // Bajo rendimiento crítico
};
