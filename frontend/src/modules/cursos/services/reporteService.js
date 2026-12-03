/**
 * Servicio frontend de Reportes Académicos (Sprint 7: HU-35, HU-36, HU-37, HU-38)
 */

import { API_URL as API_BASE_URL } from "../../../shared/config/api.js";

function getAuthToken() {
  if (typeof localStorage !== "undefined") {
    return localStorage.getItem("token") || "";
  }
  return "";
}

/**
 * HU-38: Consulta centralizada de información académica
 */
export async function getCentralizedAcademicSummary(cursoId, alumnoId) {
  const query = alumnoId ? `?alumnoId=${alumnoId}` : "";
  const res = await fetch(`${API_BASE_URL}/reportes/centralizado/curso/${cursoId}${query}`, {
    headers: { Authorization: `Bearer ${getAuthToken()}` },
  });
  if (!res.ok) throw new Error("Error al obtener información académica centralizada");
  return await res.json();
}

/**
 * HU-35: Descargar o consultar reporte de asistencia de un curso
 */
export async function downloadReporteAsistenciaCurso(cursoId, formato = "csv") {
  const res = await fetch(`${API_BASE_URL}/reportes/asistencia/curso/${cursoId}?formato=${formato}`, {
    headers: { Authorization: `Bearer ${getAuthToken()}` },
  });
  if (!res.ok) throw new Error("Error al descargar reporte de asistencia del curso");
  if (formato === "json") return await res.json();
  return await triggerBlobDownload(res, `reporte_asistencia_curso.${formato}`);
}

/**
 * HU-35: Descargar o consultar reporte de asistencia de un alumno
 */
export async function downloadReporteAsistenciaAlumno(cursoId, alumnoId, formato = "csv") {
  const res = await fetch(`${API_BASE_URL}/reportes/asistencia/curso/${cursoId}/alumno/${alumnoId}?formato=${formato}`, {
    headers: { Authorization: `Bearer ${getAuthToken()}` },
  });
  if (!res.ok) throw new Error("Error al descargar reporte de asistencia del alumno");
  if (formato === "json") return await res.json();
  return await triggerBlobDownload(res, `asistencia_alumno.${formato}`);
}

/**
 * HU-36: Descargar o consultar reporte de calificaciones de un curso
 */
export async function downloadReporteCalificacionesCurso(cursoId, formato = "csv") {
  const res = await fetch(`${API_BASE_URL}/reportes/calificaciones/curso/${cursoId}?formato=${formato}`, {
    headers: { Authorization: `Bearer ${getAuthToken()}` },
  });
  if (!res.ok) throw new Error("Error al descargar reporte de calificaciones del curso");
  if (formato === "json") return await res.json();
  return await triggerBlobDownload(res, `reporte_calificaciones_curso.${formato}`);
}

/**
 * HU-36: Descargar o consultar reporte de calificaciones de un alumno
 */
export async function downloadReporteCalificacionesAlumno(cursoId, alumnoId, formato = "csv") {
  const res = await fetch(`${API_BASE_URL}/reportes/calificaciones/curso/${cursoId}/alumno/${alumnoId}?formato=${formato}`, {
    headers: { Authorization: `Bearer ${getAuthToken()}` },
  });
  if (!res.ok) throw new Error("Error al descargar reporte de calificaciones del alumno");
  if (formato === "json") return await res.json();
  return await triggerBlobDownload(res, `calificaciones_alumno.${formato}`);
}

/**
 * HU-37: Descargar reporte integral del alumno
 */
export async function downloadReporteIntegralAlumno(cursoId, alumnoId, formato = "html") {
  const res = await fetch(`${API_BASE_URL}/reportes/integral/curso/${cursoId}/alumno/${alumnoId}?formato=${formato}`, {
    headers: { Authorization: `Bearer ${getAuthToken()}` },
  });
  if (!res.ok) throw new Error("Error al descargar reporte integral del alumno");
  if (formato === "json") return await res.json();
  return await triggerBlobDownload(res, `reporte_integral_alumno.${formato}`);
}

/**
 * Función auxiliar para iniciar descarga de archivo en el navegador
 */
async function triggerBlobDownload(response, defaultFilename) {
  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition");
  let filename = defaultFilename;
  if (disposition && disposition.includes("filename=")) {
    const match = disposition.match(/filename="?([^";]+)"?/);
    if (match && match[1]) filename = match[1];
  }

  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
  return { success: true, filename };
}
