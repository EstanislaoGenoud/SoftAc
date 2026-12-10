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

import { API_URL } from "../../../shared/config/api.js";

function getAuthHeaders() {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("token") : "";
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

function formatLocalDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatLocalTime(date = new Date()) {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function normalizeHorarioRecord(record, extra = {}) {
  const cm = record.cursoMateria;
  const curso = record.curso || cm?.curso;
  const escuela = record.escuela || curso?.escuela;
  const materia = record.materia || cm?.materia;

  return {
    id: record.id,
    cursoMateriaId: record.curso_materia_id || record.cursoMateriaId || extra.cursoMateriaId,
    diaSemana: normalizeDay(record.dia_semana || record.diaSemana),
    horaInicio: formatTimeShort(record.hora_inicio || record.horaInicio),
    horaFin: formatTimeShort(record.hora_fin || record.horaFin),
    escuelaId: extra.escuelaId ?? record.escuela_id ?? escuela?.id ?? curso?.escuela_id ?? null,
    escuelaNombre: extra.escuelaNombre ?? escuela?.nombre ?? "",
    cursoId: extra.cursoId ?? record.curso_id ?? curso?.id ?? cm?.curso_id ?? null,
    cursoNombre: extra.cursoNombre ?? curso?.nombre ?? "",
    materiaId: extra.materiaId ?? record.materia_id ?? materia?.id ?? cm?.materia_id ?? null,
    materiaNombre: extra.materiaNombre ?? materia?.nombre ?? "",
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

export async function createHorario({ cursoMateriaId, cursoId, materiaId, escuelaId, diaSemana, horaInicio, horaFin }) {
  const payload = {
    ...(cursoMateriaId ? { cursoMateriaId } : {}),
    ...(cursoId ? { cursoId } : {}),
    ...(materiaId ? { materiaId } : {}),
    ...(escuelaId ? { escuelaId } : {}),
    diaSemana: normalizeDay(diaSemana),
    horaInicio: formatTimeShort(horaInicio),
    horaFin: formatTimeShort(horaFin),
  };

  const response = await fetch(`${API_URL}/horarios`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const msg = Array.isArray(errData?.message) ? errData.message.join(" ") : errData?.message;
    throw new Error(msg || "No se pudo guardar el horario.");
  }
  const created = await response.json();
  return normalizeHorarioRecord(created);
}

export async function deleteHorario(horarioId) {
  const response = await fetch(`${API_URL}/horarios/${horarioId}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData?.message || "No se pudo eliminar el horario.");
  }
  return await response.json();
}

export async function verificarConflictosHorarios(bloques = [], excluirHorarioId) {
  const response = await fetch(`${API_URL}/horarios/verificar-conflictos`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({
      bloques: bloques.map((b) => ({
        diaSemana: normalizeDay(b.diaSemana ?? b.dia_semana),
        horaInicio: formatTimeShort(b.horaInicio ?? b.hora_inicio),
        horaFin: formatTimeShort(b.horaFin ?? b.hora_fin),
      })),
      ...(excluirHorarioId ? { excluirHorarioId } : {}),
    }),
  });
  if (!response.ok) throw new Error("No se pudieron verificar conflictos horarios.");
  return await response.json();
}

export async function getWeeklyScheduleApi() {
  const response = await fetch(`${API_URL}/horarios/semanal`, {
    method: "GET",
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error("No se pudo obtener el horario semanal.");
  return await response.json();
}

export async function detectCurrentCourseApi(now = new Date()) {
  const fecha = formatLocalDate(now);
  const hora = formatLocalTime(now);
  const response = await fetch(
    `${API_URL}/horarios/actual?fecha=${encodeURIComponent(fecha)}&hora=${encodeURIComponent(hora)}`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    }
  );
  if (!response.ok) throw new Error("No se pudo detectar el curso actual.");
  return await response.json();
}

export async function getCurrentClassAccessApi(now = new Date()) {
  const fecha = formatLocalDate(now);
  const hora = formatLocalTime(now);
  const response = await fetch(
    `${API_URL}/horarios/clase-actual?fecha=${encodeURIComponent(fecha)}&hora=${encodeURIComponent(hora)}`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    }
  );
  if (!response.ok) throw new Error("No se pudo obtener el acceso a la clase actual.");
  return await response.json();
}

export async function iniciarClaseActualApi({ now = new Date(), tema, observaciones } = {}) {
  const response = await fetch(`${API_URL}/horarios/clase-actual/iniciar`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({
      fecha: formatLocalDate(now),
      hora: formatLocalTime(now),
      ...(tema ? { tema } : {}),
      ...(observaciones ? { observaciones } : {}),
    }),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData?.message || "No se pudo iniciar la clase actual.");
  }
  return await response.json();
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
 * Usa GET /horarios en el backend (enriquecido con escuela, curso y materia) y mantiene
 * el recorrido por escuelas/cursos como respaldo.
 */
export async function getTeacherSchedulesSnapshot({ allowUnresolvedCourses = false } = {}) {
  try {
    const response = await fetch(`${API_URL}/horarios`, {
      method: "GET",
      headers: getAuthHeaders(),
    });
    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data)) {
        return {
          schedules: data.map((item) => normalizeHorarioRecord(item)),
          unresolvedCourses: [],
        };
      }
    }
  } catch {
    // Fallback al recorrido por escuelas/cursos
  }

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
