/**
 * Métricas y reglas de alertas para el Dashboard del Curso (#337 HU-31, #329 HU-30, #361 HU-33, #372 HU-34)
 */

export const ALERT_SEVERITY = {
  CRITICO: "CRITICO",
  ALTO: "ALTO",
  MEDIO: "MEDIO"
};

/**
 * Calcula la secuencia de inasistencias consecutivas de un alumno (HU-33 #364, #371)
 */
export function calculateConsecutiveAbsences(records = []) {
  if (!records || records.length === 0) {
    return { currentStreak: 0, maxStreak: 0, dates: [] };
  }

  // Ordenar cronológicamente por fecha ascendente
  const sorted = [...records].sort((a, b) => (a.fecha || "").localeCompare(b.fecha || ""));

  let currentStreak = 0;
  let maxStreak = 0;
  let currentDates = [];
  let maxDates = [];

  for (const item of sorted) {
    const isAbsence = item.estado === "AUSENTE" || item.estado === "MEDIA_FALTA" || item.presente === false;
    if (isAbsence) {
      currentStreak++;
      if (item.fecha) currentDates.push(item.fecha);
      if (currentStreak > maxStreak) {
        maxStreak = currentStreak;
        maxDates = [...currentDates];
      }
    } else {
      currentStreak = 0;
      currentDates = [];
    }
  }

  return {
    currentStreak,
    maxStreak,
    dates: currentStreak > 0 ? currentDates : maxDates
  };
}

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
 * Detecta y jerarquiza todas las alertas académicas del curso
 * @param {Object} params
 * @param {Array} params.students - Lista de alumnos
 * @param {Array} params.attendancePercentages - Lista de { alumno: { id }, porcentaje }
 * @param {Array} params.studentAverages - Lista de { studentId, average }
 * @param {Array} params.trabajosNoEntregados - Lista de trabajos adeudados
 * @param {number} [params.attendanceThreshold=75]
 * @param {number} [params.gradeThreshold=6]
 */
export function detectCourseAlerts({
  students = [],
  attendancePercentages = [],
  studentAverages = [],
  trabajosNoEntregados = [],
  attendanceRecordsByStudent = {},
  consecutiveAbsenceThresholds = { first: 3, second: 5 },
  attendanceThreshold = 75,
  gradeThreshold = 6,
  gradeCriticalThreshold = 4
}) {
  const alerts = [];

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

    // 1. Alerta de Inasistencias Consecutivas (HU-33 #361, #364, #365, #366)
    const records = attendanceRecordsByStudent[sid] || [];
    if (records.length > 0) {
      const { currentStreak, maxStreak } = calculateConsecutiveAbsences(records);
      const streak = currentStreak > 0 ? currentStreak : maxStreak;
      if (streak >= (consecutiveAbsenceThresholds.first || 3)) {
        const isCritical = streak >= (consecutiveAbsenceThresholds.second || 5);
        alerts.push({
          id: `alert-streak-${sid}`,
          alumnoId: sid,
          alumnoNombre: studentName,
          tipo: "INASISTENCIAS_CONSECUTIVAS",
          titulo: `${studentName}: ${streak} inasistencias consecutivas`,
          descripcion: `Superó el umbral configurado (${isCritical ? consecutiveAbsenceThresholds.second : consecutiveAbsenceThresholds.first} faltas seguidas).`,
          severidad: isCritical ? ALERT_SEVERITY.CRITICO : ALERT_SEVERITY.ALTO,
          valor: `${streak} consecutivas`
        });
      }
    }

    // 2. Alerta de Porcentaje General de Asistencia (HU-16 #205)
    const attendance = attendanceMap[sid];
    if (attendance !== undefined && attendance < attendanceThreshold) {
      const isCritical = attendance < 60;
      alerts.push({
        id: `alert-att-${sid}`,
        alumnoId: sid,
        alumnoNombre: studentName,
        tipo: "ASISTENCIA",
        titulo: `${studentName}: Asistencia baja (${attendance}%)`,
        descripcion: `Porcentaje por debajo del umbral mínimo del ${attendanceThreshold}%.`,
        severidad: isCritical ? ALERT_SEVERITY.CRITICO : ALERT_SEVERITY.ALTO,
        valor: `${attendance}%`
      });
    }

    // 3. Alerta de Promedio Académico / Bajo Rendimiento (HU-34 #372, #374, #376)
    const avg = gradeMap[sid];
    if (avg !== undefined && avg < gradeThreshold) {
      const isCritical = avg < (gradeCriticalThreshold || 4);
      alerts.push({
        id: `alert-grade-${sid}`,
        alumnoId: sid,
        alumnoNombre: studentName,
        tipo: "CALIFICACION",
        titulo: `${studentName}: Promedio en riesgo (${avg})`,
        descripcion: `Calificación por debajo de la nota mínima requerida (${gradeThreshold}).`,
        severidad: isCritical ? ALERT_SEVERITY.CRITICO : ALERT_SEVERITY.MEDIO,
        valor: `${avg}`
      });
    }

    // 4. Alerta de Trabajos No Entregados (#329)
    const pendingCount = unsubmittedCountMap[sid] || 0;
    if (pendingCount >= 1) {
      const isCritical = pendingCount >= 3;
      alerts.push({
        id: `alert-task-${sid}`,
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
