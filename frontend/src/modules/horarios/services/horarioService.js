import { getSchools, getSchoolById } from "@/modules/escuelas/services/schoolService";
import {
  getCourseById,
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
 * Resuelve cursoMateriaId y materiaNombre para un curso usando caché local, detalle del curso y clases existentes.
 */
export async function resolveCourseHorarioContext(courseId) {
  let cursoMateriaId = getSavedCursoMateriaId(courseId);
  let materiaNombre = getSavedCourseMateria(courseId);

  if (!cursoMateriaId || !materiaNombre) {
    const courseDetail = await getCourseById(courseId).catch(() => null);
    if (courseDetail) {
      cursoMateriaId =
        cursoMateriaId ||
        courseDetail.curso_materia_id ||
        courseDetail.cursoMaterias?.[0]?.id ||
        null;
      materiaNombre =
        materiaNombre ||
        (typeof courseDetail.materia === "string"
          ? courseDetail.materia
          : courseDetail.materia?.nombre) ||
        courseDetail.cursoMaterias?.[0]?.materia?.nombre ||
        null;
    }
  }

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
 * Obtiene todos los horarios de todos los cursos del docente actual.
 * Usa GET /horarios en el backend si está disponible y cae al agregado por escuelas como respaldo.
 */
export async function getAllTeacherSchedules() {
  try {
    const response = await fetch(`${API_URL}/horarios`, {
      method: "GET",
      headers: getAuthHeaders(),
    });
    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data)) {
        return data.map((item) =>
          normalizeHorarioRecord(item, {
            cursoId: item.cursoMateria?.curso_id || item.cursoMateria?.curso?.id,
            cursoNombre: item.cursoMateria?.curso?.nombre || "Curso",
            materiaNombre: item.cursoMateria?.materia?.nombre || "",
          })
        );
      }
    }
  } catch {
    // Fallback al recorrido por escuelas/cursos
  }

  const schools = await getSchools();
  if (!Array.isArray(schools) || schools.length === 0) return [];

  const schoolDetails = await Promise.all(
    schools.map((school) =>
      getSchoolById(school.id).catch(() => ({ ...school, cursos: [] }))
    )
  );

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
      try {
        const { cursoMateriaId, materiaNombre } = await resolveCourseHorarioContext(entry.cursoId);
        if (!cursoMateriaId) return [];
        const horarios = await getHorariosByCursoMateria(cursoMateriaId);
        return horarios.map((h) => ({
          ...h,
          cursoId: entry.cursoId,
          cursoNombre: entry.cursoNombre,
          escuelaId: entry.escuelaId,
          escuelaNombre: entry.escuelaNombre,
          materiaNombre: materiaNombre || "",
        }));
      } catch {
        return [];
      }
    })
  );

  return resolvedPerCourse.flat();
}
