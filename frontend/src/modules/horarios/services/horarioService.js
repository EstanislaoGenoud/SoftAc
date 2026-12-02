import { getSchools, getSchoolById } from "@/modules/escuelas/services/schoolService";
import {
  getSavedCourseMateria,
  getSavedCursoMateriaId,
  saveCourseMateria,
  saveCursoMateriaId,
} from "@/modules/cursos/services/courseService";
import { getClasesByCursoMateria, getUltimaClase } from "@/modules/asistencias/services/clasesService";
import { formatTimeShort, normalizeDay } from "../utils/horarioValidation";

const API_URL = "http://localhost:3000";

function getAuthHeaders() {
  const token = localStorage.getItem("token");
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

function normalizeHorarioRecord(record, extra = {}) {
  return {
    id: record.id,
    cursoMateriaId: record.curso_materia_id || record.cursoMateriaId || extra.cursoMateriaId,
    diaSemana: normalizeDay(record.dia_semana || record.diaSemana),
    horaInicio: formatTimeShort(record.hora_inicio || record.horaInicio),
    horaFin: formatTimeShort(record.hora_fin || record.horaFin),
    ...extra,
  };
}

export async function getHorariosByCursoMateria(cursoMateriaId) {
  if (!cursoMateriaId) return [];
  const response = await fetch(`${API_URL}/horarios/curso-materia/${cursoMateriaId}`, {
    method: "GET",
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error("Error al obtener los horarios del curso.");
  const data = await response.json();
  return Array.isArray(data) ? data.map((item) => normalizeHorarioRecord(item)) : [];
}

export async function createHorario({ cursoMateriaId, diaSemana, horaInicio, horaFin }) {
  const response = await fetch(`${API_URL}/horarios`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({
      cursoMateriaId,
      diaSemana: normalizeDay(diaSemana),
      horaInicio: formatTimeShort(horaInicio),
      horaFin: formatTimeShort(horaFin),
    }),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData?.message || "No se pudo guardar el horario.");
  }
  const created = await response.json();
  return normalizeHorarioRecord(created);
}

/**
 * Resuelve cursoMateriaId y materiaNombre para un curso usando caché local y clases existentes.
 */
export async function resolveCourseHorarioContext(courseId) {
  let cursoMateriaId = getSavedCursoMateriaId(courseId);
  let materiaNombre = getSavedCourseMateria(courseId);

  if (!cursoMateriaId || !materiaNombre) {
    const ultimaClase = await getUltimaClase(courseId).catch(() => null);
    if (ultimaClase) {
      cursoMateriaId =
        cursoMateriaId || ultimaClase.curso_materia_id || ultimaClase.cursoMateria?.id || null;
      materiaNombre = materiaNombre || ultimaClase.cursoMateria?.materia?.nombre || null;
    }
  }

  if (!cursoMateriaId || !materiaNombre) {
    const clases = await getClasesByCursoMateria(courseId).catch(() => []);
    if (Array.isArray(clases) && clases.length > 0) {
      const first = clases[0];
      cursoMateriaId = cursoMateriaId || first.curso_materia_id || first.cursoMateria?.id || null;
      materiaNombre = materiaNombre || first.cursoMateria?.materia?.nombre || null;
    }
  }

  if (cursoMateriaId) saveCursoMateriaId(courseId, cursoMateriaId);
  if (materiaNombre) saveCourseMateria(courseId, materiaNombre);

  return { cursoMateriaId, materiaNombre };
}

/**
 * Obtiene todos los horarios de todos los cursos del docente actual
 * (agregando escuelas -> cursos -> cursoMateriaId -> horarios en el frontend).
 */
export async function getTeacherSchedulesSnapshot({ allowUnresolvedCourses = false } = {}) {
  const schools = await getSchools();
  if (!Array.isArray(schools) || schools.length === 0) {
    return { schedules: [], unresolvedCourses: [] };
  }

  // Si falla la carga de una escuela, no se puede asegurar que la validación
  // de superposiciones incluya todos los cursos del docente.
  const schoolDetails = await Promise.all(schools.map((school) => getSchoolById(school.id)));

  const courseEntries = [];
  for (const school of schoolDetails) {
    const schoolName = school.nombre || school.name || "Escuela";
    const courses = Array.isArray(school.cursos) ? school.cursos : [];
    for (const course of courses) {
      courseEntries.push({
        escuelaId: school.id,
        escuelaNombre: schoolName,
        cursoId: course.id,
        cursoNombre: course.nombre || course.name || "Curso",
      });
    }
  }

  const resolvedPerCourse = await Promise.all(
    courseEntries.map(async (entry) => {
      const { cursoMateriaId, materiaNombre } = await resolveCourseHorarioContext(entry.cursoId);
      if (!cursoMateriaId) {
        return {
          unresolvedCourse: { ...entry, materiaNombre },
          schedules: [],
        };
      }
      const horarios = await getHorariosByCursoMateria(cursoMateriaId);
      return {
        schedules: horarios.map((h) => ({
          ...h,
          cursoId: entry.cursoId,
          cursoNombre: entry.cursoNombre,
          escuelaId: entry.escuelaId,
          escuelaNombre: entry.escuelaNombre,
          materiaNombre: materiaNombre || "",
        })),
      };
    })
  );

  const unresolvedCourses = resolvedPerCourse
    .map((result) => result.unresolvedCourse)
    .filter(Boolean);
  if (unresolvedCourses.length > 0 && !allowUnresolvedCourses) {
    const unresolved = unresolvedCourses[0];
    throw new Error(
      `La materia ${unresolved.materiaNombre ? `"${unresolved.materiaNombre}" de ` : ""}${unresolved.cursoNombre} (${unresolved.escuelaNombre}) está visible, pero falta el identificador cursoMateriaId que requiere la API para consultar horarios; no es posible comprobar sus superposiciones.`
    );
  }

  return {
    schedules: resolvedPerCourse.flatMap((result) => result.schedules),
    unresolvedCourses,
  };
}

export async function getAllTeacherSchedules() {
  const snapshot = await getTeacherSchedulesSnapshot();
  return snapshot.schedules;
}
