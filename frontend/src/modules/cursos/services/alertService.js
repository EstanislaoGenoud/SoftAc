/**
 * Servicio para gestión y persistencia de alertas académicas (#361 HU-33 y #372 HU-34)
 */

import { API_URL } from "../../../shared/config/api.js";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STORAGE_KEY_ATTENDED = "softac_mock_alertas_atendidas";
const STORAGE_PREFIX_SETTINGS = "softac_course_alert_settings_";

function isServerUuid(id) {
  return UUID_PATTERN.test(String(id ?? ""));
}

function getAuthToken() {
  if (typeof localStorage !== "undefined") {
    return localStorage.getItem("token") || "";
  }
  return "";
}

export const DEFAULT_ALERT_SETTINGS = {
  consecutiveLimit: 3,      // #361: Umbral de inasistencias consecutivas configurable
  attendanceThreshold: 75,  // Umbral de asistencia mínima en porcentaje
  gradeThreshold: 6.0       // Umbral de calificación mínima requerida
};

function readAttendedStore() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY_ATTENDED) || "{}");
  } catch {
    return {};
  }
}

function writeAttendedStore(data) {
  try {
    localStorage.setItem(STORAGE_KEY_ATTENDED, JSON.stringify(data));
  } catch {
    // Si localStorage está lleno o restringido, continúa en memoria
  }
}

/**
 * Obtiene la configuración de umbrales de alerta del curso
 */
export function getCourseAlertSettings(courseId) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX_SETTINGS}${courseId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        consecutiveLimit: Number(parsed.consecutiveLimit) || DEFAULT_ALERT_SETTINGS.consecutiveLimit,
        attendanceThreshold: Number(parsed.attendanceThreshold) || DEFAULT_ALERT_SETTINGS.attendanceThreshold,
        gradeThreshold: Number(parsed.gradeThreshold) || DEFAULT_ALERT_SETTINGS.gradeThreshold
      };
    }
  } catch {
    // Fallback a defaults
  }
  return { ...DEFAULT_ALERT_SETTINGS };
}

/**
 * Sincroniza la configuración de alertas con el backend si el curso tiene UUID real.
 * Si el servidor no responde o el curso es local/mock, devuelve la configuración local.
 */
export async function syncCourseAlertSettings(courseId) {
  const local = getCourseAlertSettings(courseId);
  if (!isServerUuid(courseId) || typeof fetch !== "function") {
    return local;
  }

  try {
    const res = await fetch(`${API_URL}/alertas/curso/${courseId}/configuracion`, {
      headers: {
        Authorization: `Bearer ${getAuthToken()}`
      }
    });
    if (!res.ok) return local;
    const remote = await res.json();
    const merged = {
      consecutiveLimit: Number(remote.primer_umbral_inasistencias) || local.consecutiveLimit,
      attendanceThreshold: local.attendanceThreshold,
      gradeThreshold: Number(remote.limite_bajo_rendimiento) || local.gradeThreshold
    };
    try {
      localStorage.setItem(`${STORAGE_PREFIX_SETTINGS}${courseId}`, JSON.stringify(merged));
    } catch {
      // Continuar
    }
    return merged;
  } catch {
    return local;
  }
}

/**
 * Guarda la configuración de umbrales de alerta del curso
 */
export function saveCourseAlertSettings(courseId, settings) {
  const merged = {
    consecutiveLimit: Math.max(1, Math.min(10, Number(settings.consecutiveLimit) || DEFAULT_ALERT_SETTINGS.consecutiveLimit)),
    attendanceThreshold: Math.max(1, Math.min(100, Number(settings.attendanceThreshold) || DEFAULT_ALERT_SETTINGS.attendanceThreshold)),
    gradeThreshold: Math.max(1, Math.min(10, Number(settings.gradeThreshold) || DEFAULT_ALERT_SETTINGS.gradeThreshold))
  };

  try {
    localStorage.setItem(`${STORAGE_PREFIX_SETTINGS}${courseId}`, JSON.stringify(merged));
  } catch {
    // Continuar
  }

  // Persistir también en el backend de alertas cuando el curso es real (UUID)
  if (isServerUuid(courseId) && typeof fetch === "function") {
    const payload = {
      primerUmbralInasistencias: merged.consecutiveLimit,
      segundoUmbralInasistencias: Math.min(30, Math.max(merged.consecutiveLimit + 2, 5)),
      limiteBajoRendimiento: merged.gradeThreshold,
      limiteCriticoRendimiento: Math.max(1, Number(Math.min(4, merged.gradeThreshold - 1).toFixed(2)))
    };
    fetch(`${API_URL}/alertas/curso/${courseId}/configuracion`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getAuthToken()}`
      },
      body: JSON.stringify(payload)
    }).catch((err) => {
      console.warn("Aviso sincronización configuración de alertas:", err.message);
    });
  }

  return merged;
}

/**
 * Genera una clave única para la alerta dentro de un curso
 */
function makeKey(courseId, alertId) {
  return `${courseId}::${alertId}`;
}

/**
 * Marca o desmarca una alerta como atendida (#361 HU-33)
 * @param {string} courseId
 * @param {string} alertId
 * @param {string} fingerprint - Huella digital del estado de la alerta (para reactivación si la condición empeora)
 * @param {boolean} [attended=true]
 * @param {string} [nota=""]
 */
export async function markAlertAttended(courseId, alertId, fingerprint, attended = true, nota = "") {
  const store = readAttendedStore();
  const key = makeKey(courseId, alertId);

  if (attended) {
    store[key] = {
      alertId,
      courseId,
      fingerprint,
      atendida: true,
      fechaAtencion: new Date().toISOString(),
      atendidaPor: "Docente",
      nota: (nota || "").trim()
    };
  } else {
    delete store[key];
  }

  writeAttendedStore(store);
  return store[key] || null;
}

/**
 * Comprueba si una alerta está marcada como atendida
 * Si la condición cambió o empeoró (fingerprint distinta), la alerta se reactiva automáticamente.
 */
export function isAlertAttended(courseId, alertId, currentFingerprint) {
  const store = readAttendedStore();
  const key = makeKey(courseId, alertId);
  const record = store[key];

  if (!record || !record.atendida) return false;

  // Reactivación automática si la racha o gravedad cambió (#361 regla de negocio)
  if (currentFingerprint && record.fingerprint && record.fingerprint !== currentFingerprint) {
    return false;
  }

  return true;
}

/**
 * Divide la lista de alertas generadas en pendientes y atendidas
 */
export function partitionAlertsByStatus(courseId, alerts = []) {
  const store = readAttendedStore();
  const pending = [];
  const attended = [];

  for (const alert of alerts) {
    const key = makeKey(courseId, alert.id);
    const record = store[key];

    // Verificar si está atendida y su huella coincide
    const isAtt = record && record.atendida && (!alert.fingerprint || record.fingerprint === alert.fingerprint);

    if (isAtt) {
      attended.push({
        ...alert,
        isAttended: true,
        fechaAtencion: record.fechaAtencion,
        atendidaPor: record.atendidaPor,
        notaAtencion: record.nota
      });
    } else {
      pending.push({
        ...alert,
        isAttended: false
      });
    }
  }

  return { pending, attended };
}

/**
 * Reinicia el store de alertas atendidas (utilidad para tests)
 */
export function setAttendedStoreMock(data) {
  writeAttendedStore(data);
}
