/**
 * Métricas y reglas de alertas para el Dashboard del Curso (#337 HU-31, #329 HU-30, #361 HU-33 y #372 HU-34)
 */

export const ALERT_SEVERITY = {
  CRITICO: "CRITICO",
  ALTO: "ALTO",
  MEDIO: "MEDIO"
};

/**
 * Calcula el promedio académico general del curso a partir de los promedios de los alumnos
 */
export function calculateCourseAcademicAverage(studentAverages = []) {
  const valid = studentAverages
    .map((item) => (typeof item === "number" ? item : item?.average))
    .filter((avg) => typeof avg === "number" && !isNaN(avg) && avg !== null);

  if (valid.length === 0) return null;
  const sum = valid.reduce((acc, curr) => acc + curr, 0);
  return Math.round((sum / valid.length) * 100) / 100;
}

/**
 * Agrupa los trabajos no entregados por alumno para generar alertas
 */
export function countUnsubmittedTasksByStudent(trabajosNoEntregados = []) {
  const counts = {};
  for (const item of trabajosNoEntregados) {
    const sid = String(item.alumnoId);
    counts[sid] = (counts[sid] || 0) + 1;
  }
  return counts;
}

/**
 * #361 HU-33: Calcula la racha de inasistencias consecutivas injustificadas de un alumno
 * Analiza cronológicamente las clases dictadas.
 * Regla confirmada:
 * - AUSENTE: suma 1 a la racha.
 * - AUSENTE_CON_CERTIFICADO (justificada): corta la racha de inasistencias críticas.
 * - PRESENTE o MEDIA_FALTA: corta la racha de ausencias completas.
 *
 * @param {Array<{ fecha: string, estado: string }>} records
 * @returns {{ streak: number, lastAbsenceDate: string|null, currentStreak: number, maxStreak: number, dates: string[] }}
 */
export function calculateConsecutiveAbsences(records = []) {
  if (!records || records.length === 0) {
    return { streak: 0, lastAbsenceDate: null, currentStreak: 0, maxStreak: 0, dates: [] };
  }

  // Ordenar cronológicamente de más antigua a más reciente
  const sortedAsc = [...records].sort((a, b) => (a.fecha || "").localeCompare(b.fecha || ""));

  let currentStreak = 0;
  let maxStreak = 0;
  let currentDates = [];
  let maxDates = [];

  for (const record of sortedAsc) {
    if (record.estado === "AUSENTE") {
      currentStreak += 1;
      if (record.fecha) currentDates.push(record.fecha);
      if (currentStreak > maxStreak) {
        maxStreak = currentStreak;
        maxDates = [...currentDates];
      }
    } else {
      // Cualquier presencia, media falta o falta con certificado corta la racha
      currentStreak = 0;
      currentDates = [];
    }
  }

  const lastAbsenceDate = currentDates.length > 0 ? currentDates[currentDates.length - 1] : null;

  return {
    streak: currentStreak,
    lastAbsenceDate,
    currentStreak,
    maxStreak,
    dates: currentStreak > 0 ? currentDates : maxDates
  };
}

/**
 * Detecta y jerarquiza todas las alertas académicas del curso (#337, #361, #372)
 * @param {Object} params
 * @param {Array} params.students - Lista de alumnos
 * @param {Array} params.attendancePercentages - Lista de { alumno: { id }, porcentaje }
 * @param {Object} [params.attendanceRecordsByStudent] - Mapa { [alumnoId]: records[] } para inasistencias consecutivas
 * @param {Array} params.studentAverages - Lista de { studentId, average }
 * @param {Object} [params.qualitativeGradesByStudent] - Mapa { [alumnoId]: string[] } de notas cualitativas
 * @param {Array} params.trabajosNoEntregados - Lista de trabajos adeudados
 * @param {number} [params.consecutiveLimit=3] - Umbral configurable de inasistencias consecutivas
 * @param {{ first?: number, second?: number }} [params.consecutiveAbsenceThresholds] - Umbrales alternativos primer/segundo nivel
 * @param {number} [params.attendanceThreshold=75] - Umbral mínimo de asistencia
 * @param {number} [params.gradeThreshold=6] - Umbral mínimo de promedio
 * @param {number} [params.gradeCriticalThreshold=4] - Umbral crítico de promedio
 */
export function detectCourseAlerts({
  students = [],
  attendancePercentages = [],
  attendanceRecordsByStudent = {},
  studentAverages = [],
  qualitativeGradesByStudent = {},
  trabajosNoEntregados = [],
  consecutiveLimit,
  consecutiveAbsenceThresholds,
  attendanceThreshold = 75,
  gradeThreshold = 6,
  gradeCriticalThreshold = 4
}) {
  const alerts = [];

  const firstThreshold = consecutiveLimit ?? consecutiveAbsenceThresholds?.first ?? 3;
  const secondThreshold = consecutiveAbsenceThresholds?.second ?? null;

  // Mapear porcentajes de asistencia por ID
  const attendanceMap = {};
  for (const item of attendancePercentages) {
    const sid = String(item?.alumno?.id ?? item?.alumnoId ?? item?.id);
    if (sid && item.porcentaje !== undefined && item.porcentaje !== null) {
      attendanceMap[sid] = item.porcentaje;
    }
  }

  // Mapear promedios por ID
  const gradeMap = {};
  for (const item of studentAverages) {
    const sid = String(item?.studentId ?? item?.id);
    if (sid && item.average !== undefined && item.average !== null) {
      gradeMap[sid] = item.average;
    }
  }

  // Conteo de trabajos adeudados por alumno
  const unsubmittedCountMap = countUnsubmittedTasksByStudent(trabajosNoEntregados);

  for (const student of students) {
    const sid = String(student.id ?? student.alumnoId);
    const studentName =
      [student.nombre, student.apellido].filter(Boolean).join(" ") ||
      student.name ||
      "Alumno";

    // 1. #361 HU-33: Alerta por Inasistencias Consecutivas
    const studentRecords = attendanceRecordsByStudent[sid] || [];
    const { streak, lastAbsenceDate } = calculateConsecutiveAbsences(studentRecords);

    if (streak >= firstThreshold) {
      const isCritical = secondThreshold !== null ? streak >= secondThreshold : streak > firstThreshold;
      const fingerprint = `alert-consec-${sid}-${streak}`;
      alerts.push({
        id: `alert-consec-${sid}`,
        fingerprint,
        alumnoId: sid,
        alumnoNombre: studentName,
        tipo: "INASISTENCIA_CONSECUTIVA",
        titulo: `${studentName}: ${streak} inasistencias consecutivas`,
        descripcion: `Faltó a las últimas ${streak} clases de forma consecutiva sin justificación${
          lastAbsenceDate ? ` (última el ${lastAbsenceDate})` : ""
        }.`,
        severidad: isCritical ? ALERT_SEVERITY.CRITICO : ALERT_SEVERITY.ALTO,
        valor: `${streak} faltas seguidas`
      });
    }

    // 2. Alerta de Porcentaje General de Inasistencia (#205 HU-16)
    const attendance = attendanceMap[sid];
    if (attendance !== undefined && attendance < attendanceThreshold) {
      const isCritical = attendance < 60;
      const fingerprint = `alert-att-${sid}-${attendance}`;
      alerts.push({
        id: `alert-att-${sid}`,
        fingerprint,
        alumnoId: sid,
        alumnoNombre: studentName,
        tipo: "ASISTENCIA",
        titulo: `${studentName}: Asistencia baja (${attendance}%)`,
        descripcion: `Porcentaje por debajo del umbral mínimo del ${attendanceThreshold}%.`,
        severidad: isCritical ? ALERT_SEVERITY.CRITICO : ALERT_SEVERITY.ALTO,
        valor: `${attendance}%`
      });
    }

    // 3. #372 HU-34: Alerta de Bajo Rendimiento (Numérico y Cualitativo)
    const avg = gradeMap[sid];
    if (avg !== undefined && avg < gradeThreshold) {
      const isCritical = avg < (gradeCriticalThreshold || 4);
      const fingerprint = `alert-grade-${sid}-${avg}`;
      alerts.push({
        id: `alert-grade-${sid}`,
        fingerprint,
        alumnoId: sid,
        alumnoNombre: studentName,
        tipo: "CALIFICACION",
        titulo: `${studentName}: Promedio en riesgo (${avg})`,
        descripcion: `Calificación por debajo de la nota mínima requerida (${gradeThreshold}).`,
        severidad: isCritical ? ALERT_SEVERITY.CRITICO : ALERT_SEVERITY.MEDIO,
        valor: `${avg}`
      });
    } else {
      // Regla de bajo rendimiento cualitativo (#372): "Insuficiente" en 2 o más evaluaciones
      const qualGrades = qualitativeGradesByStudent[sid] || [];
      const insuficientes = qualGrades.filter((g) => g === "Insuficiente").length;
      if (insuficientes >= 2) {
        const fingerprint = `alert-grade-qual-${sid}-${insuficientes}`;
        alerts.push({
          id: `alert-grade-qual-${sid}`,
          fingerprint,
          alumnoId: sid,
          alumnoNombre: studentName,
          tipo: "CALIFICACION",
          titulo: `${studentName}: Bajo rendimiento cualitativo (${insuficientes} Insuficientes)`,
          descripcion: `Acumula ${insuficientes} evaluaciones con calificación Insuficiente en el período.`,
          severidad: ALERT_SEVERITY.ALTO,
          valor: `${insuficientes} Insuficientes`
        });
      }
    }

    // 4. Alerta de Trabajos No Entregados (#329)
    const pendingCount = unsubmittedCountMap[sid] || 0;
    if (pendingCount >= 1) {
      const isCritical = pendingCount >= 3;
      const fingerprint = `alert-task-${sid}-${pendingCount}`;
      alerts.push({
        id: `alert-task-${sid}`,
        fingerprint,
        alumnoId: sid,
        alumnoNombre: studentName,
        tipo: "TAREA",
        titulo: `${studentName}: ${pendingCount} ${pendingCount === 1 ? "tarea vencida" : "tareas vencidas"} sin entregar`,
        descripcion: `Adeuda entregas con fecha límite superada.`,
        severidad: isCritical ? ALERT_SEVERITY.ALTO : ALERT_SEVERITY.MEDIO,
        valor: `${pendingCount} adeudadas`
      });
    }
  }

  // Ordenar alertas: CRITICO primero, luego ALTO, luego MEDIO
  const priority = {
    [ALERT_SEVERITY.CRITICO]: 1,
    [ALERT_SEVERITY.ALTO]: 2,
    [ALERT_SEVERITY.MEDIO]: 3
  };

  return alerts.sort((a, b) => (priority[a.severidad] || 99) - (priority[b.severidad] || 99));
}
