/**
 * Servicio Centralizado de Información Académica (#408 HU-38)
 * 
 * Centraliza la obtención, normalización y cálculo de métricas académicas
 * para cursos y alumnos, evitando duplicación de llamadas a la API y
 * garantizando coherencia entre módulos (Dashboard, Asistencia, Evaluaciones, Tareas y Reportes).
 */

import { getCourseById } from "../../modules/cursos/services/courseService.js";
import { getStudentsByCourse } from "../../modules/alumnos/services/studentService.js";
import {
  getUltimaClase,
  getClasesByCursoMateria
} from "../../modules/asistencias/services/clasesService.js";
import {
  calculateAttendancePercentage,
  getAttendance,
  getAttendancePercentagesByCourse
} from "../../modules/asistencias/services/attendanceService.js";
import {
  getEvaluacionesByCurso,
  getCalificacionesByEvaluacion,
  calculateStudentAverage,
  getRecoveryConfigMock,
  getGradingConfigMock
} from "../../modules/evaluaciones/services/evaluacionMockService.js";
import {
  getTareasByCurso,
  getEntregasByTarea,
  getTrabajosNoEntregadosByCurso
} from "../../modules/tareas/services/tareaService.js";
import {
  detectCourseAlerts,
  calculateCourseAcademicAverage
} from "../../modules/cursos/services/dashboardMetrics.js";
import {
  getCourseAlertSettings,
  partitionAlertsByStatus
} from "../../modules/cursos/services/alertService.js";

// Caché en memoria por courseId con tiempo de expiración
const CACHE_TTL_MS = 60 * 1000; // 1 minuto
const courseCache = new Map();

/**
 * Invalida la caché del curso especificado (o toda si no se provee)
 */
export function invalidateCourseCache(courseId = null) {
  if (courseId) {
    courseCache.delete(String(courseId));
  } else {
    courseCache.clear();
  }
}

/**
 * Obtiene toda la información académica centralizada de un curso.
 * Ejecuta consultas en paralelo y calcula métricas consistentes.
 * 
 * @param {string|number} courseId
 * @param {Object} [options]
 * @param {boolean} [options.forceRefresh=false]
 * @returns {Promise<Object>} Datos académicos consolidados
 */
export async function getCourseFullAcademicData(courseId, { forceRefresh = false } = {}) {
  const cacheKey = String(courseId);

  if (!forceRefresh && courseCache.has(cacheKey)) {
    const cached = courseCache.get(cacheKey);
    if (Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.data;
    }
  }

  // 1. Obtención de datos base del curso y alumnos
  const [course, students] = await Promise.all([
    getCourseById(courseId).catch(() => null),
    getStudentsByCourse(courseId).catch(() => [])
  ]);

  const loadedStudents = Array.isArray(students) ? students : [];

  // 2. Obtención paralela de clases, evaluaciones y tareas
  const [classes, ultimaClase, evaluations, tareas] = await Promise.all([
    getClasesByCursoMateria(courseId).catch(() => []),
    getUltimaClase(courseId).catch(() => null),
    getEvaluacionesByCurso(courseId).catch(() => []),
    getTareasByCurso(courseId).catch(() => [])
  ]);

  // 3. Obtención y consolidación de asistencias
  const attendanceRecordsByStudent = {};
  const allAttendanceRecords = [];

  for (const cls of classes) {
    const att = await getAttendance(cls.id).catch(() => ({}));
    for (const [stId, rec] of Object.entries(att)) {
      if (!attendanceRecordsByStudent[stId]) {
        attendanceRecordsByStudent[stId] = [];
      }
      const enriched = {
        ...rec,
        fecha: cls.fecha,
        claseId: cls.id,
        tema: cls.tema
      };
      attendanceRecordsByStudent[stId].push(enriched);
      allAttendanceRecords.push(enriched);
    }
  }

  // Porcentajes de asistencia por alumno
  let studentAttendanceList = [];
  const backendPercentages = await getAttendancePercentagesByCourse(courseId).catch(() => null);

  if (Array.isArray(backendPercentages) && backendPercentages.length > 0) {
    studentAttendanceList = backendPercentages;
  } else {
    studentAttendanceList = loadedStudents.map((st) => {
      const recs = attendanceRecordsByStudent[st.id] || [];
      return {
        alumno: { id: st.id, nombre: st.nombre, apellido: st.apellido, dni: st.dni },
        porcentaje: calculateAttendancePercentage(recs)
      };
    });
  }

  const overallAttendancePercentage = calculateAttendancePercentage(allAttendanceRecords);

  // 4. Consolidación de calificaciones y promedios
  const gradingConfig = getGradingConfigMock();
  const recoveryConfig = getRecoveryConfigMock(courseId);

  const gradeEntries = await Promise.all(
    evaluations.map(async (ev) => [ev.id, await getCalificacionesByEvaluacion(ev.id).catch(() => ({}))])
  );
  const gradesByEval = Object.fromEntries(gradeEntries);

  const qualitativeGradesByStudent = {};
  const studentAverages = loadedStudents.map((st) => {
    const res = calculateStudentAverage(
      st.id,
      evaluations,
      gradesByEval,
      recoveryConfig?.modo,
      gradingConfig?.modelo
    );
    return {
      studentId: String(st.id),
      average: res.average,
      items: res.items || []
    };
  });

  for (const ev of evaluations) {
    const calificaciones = gradesByEval[ev.id] || {};
    for (const st of loadedStudents) {
      const stCal = calificaciones[st.id];
      if (stCal && typeof stCal === "string") {
        if (!qualitativeGradesByStudent[st.id]) qualitativeGradesByStudent[st.id] = [];
        qualitativeGradesByStudent[st.id].push(stCal);
      }
    }
  }

  const courseAcademicAverage = calculateCourseAcademicAverage(studentAverages);

  // 5. Consolidación de entregas de tareas y trabajos adeudados
  const unsubmittedTasks = await getTrabajosNoEntregadosByCurso(courseId, loadedStudents).catch(() => []);

  const deliveriesByTask = {};
  for (const t of tareas) {
    deliveriesByTask[t.id] = await getEntregasByTarea(t.id).catch(() => ({}));
  }

  // 6. Alertas pedagógicas jerarquizadas (#361, #372)
  const alertSettings = getCourseAlertSettings(courseId);
  const detectedAlerts = detectCourseAlerts({
    students: loadedStudents,
    attendancePercentages: studentAttendanceList,
    attendanceRecordsByStudent,
    studentAverages,
    qualitativeGradesByStudent,
    trabajosNoEntregados: unsubmittedTasks,
    consecutiveLimit: alertSettings.consecutiveLimit,
    attendanceThreshold: alertSettings.attendanceThreshold,
    gradeThreshold: alertSettings.gradeThreshold
  });

  const partitionedAlerts = partitionAlertsByStatus(courseId, detectedAlerts);

  const result = {
    courseId: String(courseId),
    course,
    students: loadedStudents,
    classes,
    ultimaClase,
    evaluations,
    gradesByEval,
    tareas,
    deliveriesByTask,
    attendance: {
      overallPercentage: overallAttendancePercentage,
      byStudent: attendanceRecordsByStudent,
      studentList: studentAttendanceList
    },
    grades: {
      courseAverage: courseAcademicAverage,
      studentAverages,
      qualitativeByStudent: qualitativeGradesByStudent
    },
    tasks: {
      unsubmitted: unsubmittedTasks,
      totalTasks: tareas.length
    },
    alerts: {
      settings: alertSettings,
      raw: detectedAlerts,
      pending: partitionedAlerts.pending,
      attended: partitionedAlerts.attended
    }
  };

  // Guardar en caché
  courseCache.set(cacheKey, {
    timestamp: Date.now(),
    data: result
  });

  return result;
}

/**
 * Obtiene la ficha consolidada integral de un alumno en el curso (#350 HU-32 y #396 HU-37)
 */
export async function getStudentIntegralAcademicData(courseId, studentId, options = {}) {
  const courseData = await getCourseFullAcademicData(courseId, options);
  const sid = String(studentId);

  const student = courseData.students.find((s) => String(s.id) === sid) || null;
  const attendanceRecords = courseData.attendance.byStudent[sid] || [];
  const attendancePercentage = calculateAttendancePercentage(attendanceRecords);

  const avgObj = courseData.grades.studentAverages.find((a) => a.studentId === sid);
  const evaluationsList = courseData.evaluations.map((ev) => {
    const cal = courseData.gradesByEval[ev.id]?.[sid] ?? null;
    return {
      evaluationId: ev.id,
      nombre: ev.nombre,
      fecha: ev.fecha,
      peso: ev.peso,
      calificacion: cal
    };
  });

  const studentTasks = courseData.tareas.map((task) => {
    const entrega = courseData.deliveriesByTask[task.id]?.[sid] || null;
    return {
      taskId: task.id,
      titulo: task.titulo,
      fechaEntrega: task.fechaEntrega,
      estadoEntrega: entrega ? entrega.estado : "PENDIENTE",
      observacion: entrega?.observacion || ""
    };
  });

  const studentAlerts = courseData.alerts.raw.filter((a) => String(a.alumnoId) === sid);

  return {
    student,
    course: courseData.course,
    attendance: {
      percentage: attendancePercentage,
      records: attendanceRecords,
      totalClases: courseData.classes.length,
      presentes: attendanceRecords.filter((r) => r.estado === "PRESENTE").length,
      ausentes: attendanceRecords.filter((r) => r.estado === "AUSENTE").length,
      mediasFaltas: attendanceRecords.filter((r) => r.estado === "MEDIA_FALTA").length,
      justificadas: attendanceRecords.filter((r) => r.estado === "AUSENTE_CON_CERTIFICADO").length
    },
    grades: {
      average: avgObj?.average ?? null,
      evaluations: evaluationsList
    },
    tasks: {
      list: studentTasks,
      total: studentTasks.length,
      entregadas: studentTasks.filter((t) => t.estadoEntrega === "ENTREGADO").length,
      tardes: studentTasks.filter((t) => t.estadoEntrega === "ENTREGADO_TARDE").length,
      pendientes: studentTasks.filter((t) => t.estadoEntrega === "PENDIENTE" || t.estadoEntrega === "NO_ENTREGADO").length
    },
    alerts: studentAlerts
  };
}
