/**
 * Servicio frontend de Alertas Académicas (Sprint 6: HU-33 #361, HU-34 #372)
 */

import { API_URL as API_BASE_URL } from "../../../shared/config/api.js";

function getAuthToken() {
  if (typeof localStorage !== "undefined") {
    return localStorage.getItem("token") || "";
  }
  return "";
}

/**
 * Obtiene la configuración de alertas del curso (umbrales de inasistencias y notas)
 */
export async function getConfiguracionAlertas(cursoId) {
  try {
    const res = await fetch(`${API_BASE_URL}/alertas/curso/${cursoId}/configuracion`, {
      headers: {
        Authorization: `Bearer ${getAuthToken()}`,
      },
    });
    if (!res.ok) throw new Error("Error al consultar configuración de alertas");
    return await res.json();
  } catch (err) {
    console.warn("Aviso configuración de alertas (usando default):", err.message);
    return {
      curso_id: cursoId,
      primer_umbral_inasistencias: 3,
      segundo_umbral_inasistencias: 5,
      limite_bajo_rendimiento: 6.0,
      limite_critico_rendimiento: 4.0,
    };
  }
}

/**
 * Guarda o actualiza la configuración de alertas de un curso
 */
export async function saveConfiguracionAlertas(cursoId, data) {
  const res = await fetch(`${API_BASE_URL}/alertas/curso/${cursoId}/configuracion`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getAuthToken()}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || "Error al actualizar configuración de alertas");
  }
  return await res.json();
}

/**
 * Obtiene todas las alertas activas del curso desde el backend
 */
export async function getAlertasByCurso(cursoId) {
  try {
    const res = await fetch(`${API_BASE_URL}/alertas/curso/${cursoId}`, {
      headers: {
        Authorization: `Bearer ${getAuthToken()}`,
      },
    });
    if (!res.ok) throw new Error("Error al obtener alertas del curso");
    return await res.json();
  } catch (err) {
    console.warn("Aviso alertas del backend:", err.message);
    return [];
  }
}
