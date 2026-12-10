import { API_URL } from "../../../shared/config/api.js";
const STORAGE_PREFIX = "softac_asistencia_";

export const ATTENDANCE_STATES = {
  PRESENTE: "PRESENTE",
  AUSENTE: "AUSENTE",
  MEDIA_FALTA: "MEDIA_FALTA",
  AUSENTE_CON_CERTIFICADO: "AUSENTE_CON_CERTIFICADO"
};

function getAuthHeaders() {
  const token = localStorage.getItem("token");
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`
  };
}

function storageKey(claseId) {
  return `${STORAGE_PREFIX}${claseId}`;
}

function syncedKey(claseId) {
  return `${STORAGE_PREFIX}synced_${claseId}`;
}

function readLocalAttendance(claseId) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(claseId)) || "{}");
  } catch {
    return {};
  }
}

function writeLocalAttendance(claseId, records) {
  try {
    localStorage.setItem(storageKey(claseId), JSON.stringify(records));
  } catch {
    // El registro en memoria continúa funcionando si el almacenamiento está lleno.
  }
}

function normalizeState(state) {
  if (state === ATTENDANCE_STATES.AUSENTE) return ATTENDANCE_STATES.AUSENTE;
  if (state === ATTENDANCE_STATES.MEDIA_FALTA) return ATTENDANCE_STATES.MEDIA_FALTA;
  if (state === ATTENDANCE_STATES.AUSENTE_CON_CERTIFICADO) return ATTENDANCE_STATES.AUSENTE_CON_CERTIFICADO;
  return ATTENDANCE_STATES.PRESENTE;
}

export function attendanceValue(state) {
  const normalized = normalizeState(state);
  if (normalized === ATTENDANCE_STATES.AUSENTE) return 0;
  if (normalized === ATTENDANCE_STATES.MEDIA_FALTA) return 0.5;
  if (normalized === ATTENDANCE_STATES.AUSENTE_CON_CERTIFICADO) return 1;
  return 1;
}

export function calculateAttendancePercentage(records = []) {
  if (records.length === 0) return null;
  const total = records.reduce(
    (sum, record) => sum + attendanceValue(record.estado),
    0
  );
  return Math.round((total / records.length) * 100);
}

export function isStudentAtRisk(records = [], minimumPercentage = 75) {
  const percentage = calculateAttendancePercentage(records);
  return percentage !== null && percentage < Number(minimumPercentage);
}

export function isStudentAtOrBelowRiskLimit(records = [], minimumPercentage = 75) {
  const percentage = calculateAttendancePercentage(records);
  return percentage !== null && percentage <= Number(minimumPercentage);
}

export function summarizeAttendance(records = []) {
  const summary = records.reduce(
    (result, record) => {
      const state = normalizeState(record.estado);
      if (result[state] !== undefined) {
        result[state] += 1;
      } else {
        result[state] = 1;
      }
      return result;
    },
    {
      [ATTENDANCE_STATES.PRESENTE]: 0,
      [ATTENDANCE_STATES.AUSENTE]: 0,
      [ATTENDANCE_STATES.MEDIA_FALTA]: 0
    }
  );

  return {
    ...summary,
    total: records.length,
    porcentaje: calculateAttendancePercentage(records)
  };
}

/**
 * Arma los registros de una clase SOLO para los alumnos de la lista actual.
 * Los registros guardados de alumnos que ya no están (p. ej. alumnos de prueba
 * que quedaron en la caché local de intentos anteriores) se descartan, y los
 * alumnos sin registro quedan como PRESENTE, que es lo que muestra la pantalla.
 */
export function buildClassRecords(students = [], storedRecords = {}) {
  return students.reduce((result, student) => {
    const id = String(student.id);
    const stored = storedRecords[id] || storedRecords[student.id];
    result[id] = {
      alumnoId: id,
      estado: stored?.estado || ATTENDANCE_STATES.PRESENTE,
      observacion: stored?.observacion || ""
    };
    return result;
  }, {});
}

export async function getAttendance(claseId) {
  const localRecords = readLocalAttendance(claseId);

  // Si la clase es un mock local generado en el cliente, evitamos peticiones HTTP al servidor que devolverían 404
  if (String(claseId).startsWith("mock-")) {
    return localRecords;
  }

  try {
    const response = await fetch(`${API_URL}/asistencias/clase/${claseId}`, {
      method: "GET",
      headers: getAuthHeaders()
    });

    if (!response.ok) throw new Error("No se pudo obtener la asistencia");
    const backendData = await response.json();
    const items = Array.isArray(backendData) ? backendData : (backendData?.asistencias || []);
    const normalizedBackendRecords = items.reduce((result, item) => {
      result[item.alumno_id] = {
        alumnoId: item.alumno_id,
        estado: item.estado || (item.observacion === ATTENDANCE_STATES.MEDIA_FALTA
          ? ATTENDANCE_STATES.MEDIA_FALTA
          : item.presente
            ? ATTENDANCE_STATES.PRESENTE
            : ATTENDANCE_STATES.AUSENTE),
        observacion: item.observacion || ""
      };
      return result;
    }, {});

    const merged = { ...localRecords, ...normalizedBackendRecords };
    writeLocalAttendance(claseId, merged);
    return merged;
  } catch {
    return localRecords;
  }
}

export async function saveAttendance(claseId, records) {
  writeLocalAttendance(claseId, records);

  const payload = Object.values(records).map((record) => ({
    alumnoId: String(record.alumnoId),
    estado: record.estado || (record.presente ? ATTENDANCE_STATES.PRESENTE : ATTENDANCE_STATES.AUSENTE),
    presente: record.estado ? record.estado !== ATTENDANCE_STATES.AUSENTE : record.presente,
    observacion: record.observacion || undefined
  }));

  let response;
  try {
    response = await fetch(`${API_URL}/asistencias/clase/${claseId}`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ registros: payload })
    });
  } catch (error) {
    // Sin conexión con el servidor: queda en caché local para reintentar.
    console.warn("Aviso API Asistencias (guardado en caché local):", error.message);
    return { records, synced: false };
  }

  if (!response.ok) {
    // El servidor respondió con un error (validación, alumno no inscripto, etc.):
    // no es un problema de conexión, así que se informa en lugar de simular éxito.
    const errorData = await response.json().catch(() => ({}));
    const message = Array.isArray(errorData.message) ? errorData.message.join(" ") : errorData.message;
    return {
      records,
      synced: false,
      error: message || "El servidor no pudo guardar la asistencia."
    };
  }

  try {
    const savedData = await response.json().catch(() => ({}));
    try {
      localStorage.setItem(syncedKey(claseId), "true");
    } catch {}
    return { records, synced: true, data: savedData };
  } catch (error) {
    console.warn("Aviso API Asistencias (guardado en caché local):", error.message);
    return { records, synced: false };
  }
}

export function getStoredAttendance(claseId) {
  return readLocalAttendance(claseId);
}

export function getStudentRecords(studentId, attendanceByClass = {}) {
  return Object.values(attendanceByClass)
    .map((records) => records[studentId])
    .filter(Boolean);
}

// Conexión con endpoints avanzados del backend (HU-15 y HU-16)
export async function getAttendancePercentagesByCourse(courseId) {
  const response = await fetch(`${API_URL}/asistencias/porcentaje/curso/${courseId}`, {
    method: "GET",
    headers: getAuthHeaders()
  });
  if (!response.ok) throw new Error("Error al obtener porcentajes del curso");
  return await response.json();
}

export async function getAtRiskStudents(courseId, umbral = 75) {
  const response = await fetch(`${API_URL}/asistencias/riesgo/curso/${courseId}?umbral=${umbral}`, {
    method: "GET",
    headers: getAuthHeaders()
  });
  if (!response.ok) throw new Error("Error al obtener alumnos en riesgo");
  return await response.json();
}
