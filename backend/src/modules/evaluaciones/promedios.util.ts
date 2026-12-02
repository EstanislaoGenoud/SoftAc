import {
  EQUIVALENCIAS_CUALITATIVAS,
  ModeloCalificacion,
  ModoRecuperatorio,
  TipoEvaluacion,
} from './evaluation.enums.js';

export interface EvaluacionCalculable {
  id: string;
  nombre?: string;
  tipo: string;
  fecha?: string;
  ponderacion: number | string;
  evaluacion_original_id?: string | null;
}

export interface CalificacionCalculable {
  evaluacion_id: string;
  alumno_id: string;
  modelo?: string | null;
  valor_numerico?: number | string | null;
  valor_conceptual?: string | null;
}

export interface DetalleEvaluacionAlumno {
  evaluacion: EvaluacionCalculable;
  notaOriginal: number | null;
  notaRecuperatorio: number | null;
  notaEfectiva: number | null;
  ponderacion: number;
  incluidaEnPromedio: boolean;
}

export interface ResultadoPromedioAlumno {
  promedio: number | null;
  ponderacionValida: number;
  cantidadNotasValidas: number;
  detalles: DetalleEvaluacionAlumno[];
}

export const EPSILON_PONDERACION = 0.001;

/**
 * Convierte una calificación (cuantitativa o cualitativa) a su valor numérico equivalente.
 * Devuelve undefined si no tiene una nota válida.
 */
export function obtenerValorNota(calificacion?: CalificacionCalculable | null): number | undefined {
  if (!calificacion) return undefined;

  if (
    calificacion.modelo === ModeloCalificacion.CUALITATIVO ||
    ((calificacion.valor_numerico === null || calificacion.valor_numerico === undefined) &&
      calificacion.valor_conceptual)
  ) {
    const equiv = EQUIVALENCIAS_CUALITATIVAS[String(calificacion.valor_conceptual ?? '')];
    return typeof equiv === 'number' && Number.isFinite(equiv) ? equiv : undefined;
  }

  if (calificacion.valor_numerico === null || calificacion.valor_numerico === undefined || calificacion.valor_numerico === '') {
    return undefined;
  }

  const num = Number(calificacion.valor_numerico);
  return Number.isFinite(num) ? num : undefined;
}

/**
 * Calcula el promedio ponderado de un alumno con reglas unificadas:
 * - Solo cuentan evaluaciones originales (excluye tipo Recuperatorio).
 * - Las evaluaciones con ponderación <= 0 se ignoran en el promedio.
 * - Si hay recuperatorios asociados, toma el más reciente en el que el alumno tenga nota válida
 *   y lo combina según modoRecuperatorio ('mayor' o 'promedio').
 * - Funciona tanto con ponderaciones parciales (< 100%) como completas (100%).
 */
export function calcularPromedioAlumno(
  alumnoId: string,
  evaluaciones: EvaluacionCalculable[],
  calificaciones: CalificacionCalculable[],
  modoRecuperatorio: ModoRecuperatorio = ModoRecuperatorio.MAYOR,
): ResultadoPromedioAlumno {
  const originales = evaluaciones.filter((e) => e.tipo !== TipoEvaluacion.RECUPERATORIO);
  const recuperatorios = evaluaciones.filter((e) => e.tipo === TipoEvaluacion.RECUPERATORIO);

  const gradeMap = new Map<string, number>();
  for (const calif of calificaciones) {
    if (calif.alumno_id !== alumnoId) continue;
    const val = obtenerValorNota(calif);
    if (val !== undefined) {
      gradeMap.set(calif.evaluacion_id, val);
    }
  }

  let totalPonderado = 0;
  let ponderacionValida = 0;
  let cantidadNotasValidas = 0;
  const detalles: DetalleEvaluacionAlumno[] = [];

  for (const original of originales) {
    const notaOriginal = gradeMap.get(original.id);

    // Ordenar recuperatorios asociados por fecha descendente y tomar el más reciente que el alumno haya rendido
    const recupsOrdenados = recuperatorios
      .filter((r) => r.evaluacion_original_id === original.id)
      .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));

    let notaRecuperatorio: number | undefined;
    for (const recup of recupsOrdenados) {
      const val = gradeMap.get(recup.id);
      if (val !== undefined) {
        notaRecuperatorio = val;
        break;
      }
    }

    let notaEfectiva = notaOriginal;
    if (notaRecuperatorio !== undefined && notaOriginal === undefined) {
      notaEfectiva = notaRecuperatorio;
    } else if (notaRecuperatorio !== undefined && notaOriginal !== undefined) {
      notaEfectiva =
        modoRecuperatorio === ModoRecuperatorio.PROMEDIO
          ? (notaOriginal + notaRecuperatorio) / 2
          : Math.max(notaOriginal, notaRecuperatorio);
    }

    const peso = Number(original.ponderacion || 0);
    const incluidaEnPromedio = notaEfectiva !== undefined && peso > 0;

    if (incluidaEnPromedio && notaEfectiva !== undefined) {
      totalPonderado += notaEfectiva * peso;
      ponderacionValida += peso;
      cantidadNotasValidas += 1;
    }

    detalles.push({
      evaluacion: original,
      notaOriginal: notaOriginal !== undefined ? notaOriginal : null,
      notaRecuperatorio: notaRecuperatorio !== undefined ? notaRecuperatorio : null,
      notaEfectiva: notaEfectiva !== undefined ? Number(notaEfectiva.toFixed(2)) : null,
      ponderacion: peso,
      incluidaEnPromedio,
    });
  }

  const promedio =
    ponderacionValida > 0 ? Number((totalPonderado / ponderacionValida).toFixed(2)) : null;

  return {
    promedio,
    ponderacionValida: Number(ponderacionValida.toFixed(2)),
    cantidadNotasValidas,
    detalles,
  };
}

/**
 * Calcula el promedio general del curso como promedio aritmético simple
 * de los promedios válidos (no null) de sus alumnos.
 */
export function calcularPromedioCurso(promediosAlumnos: Array<number | null | undefined>): number | null {
  const validos = promediosAlumnos.filter(
    (p): p is number => typeof p === 'number' && Number.isFinite(p),
  );
  if (validos.length === 0) return null;
  const suma = validos.reduce((acc, p) => acc + p, 0);
  return Number((suma / validos.length).toFixed(2));
}
