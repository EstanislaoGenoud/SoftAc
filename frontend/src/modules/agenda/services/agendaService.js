import { API_URL } from "../../../shared/config/api.js";

const STORAGE_KEY_AGENDA = "softac_teacher_agenda";

export const AGENDA_EVENT_TYPES = [
  { value: "EXAMEN", label: "Examen" },
  { value: "EVENTO", label: "Evento" },
  { value: "ENTREGA", label: "Entrega" },
  { value: "RECORDATORIO", label: "Recordatorio" },
];

function getAuthHeaders() {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("token") : "";
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

function normalizeAgendaEvent(record) {
  return {
    id: String(record.id),
    titulo: String(record.titulo || ""),
    fecha: record.fecha ? String(record.fecha).slice(0, 10) : "",
    tipo: AGENDA_EVENT_TYPES.some((t) => t.value === record.tipo) ? record.tipo : "EVENTO",
    hora: record.hora ? String(record.hora).slice(0, 5) : "",
    escuelaCurso: record.escuelaCurso ?? record.escuela_curso ?? "",
    detalle: record.detalle ?? "",
    createdAt: record.createdAt ?? record.created_at ?? null,
  };
}

function readAgendaEvents() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AGENDA);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAgendaEvents(events) {
  try {
    localStorage.setItem(STORAGE_KEY_AGENDA, JSON.stringify(events));
  } catch {
    // Ignorar errores si localStorage no está disponible
  }
}

export function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isValidAgendaDate(dateStr) {
  if (!dateStr || typeof dateStr !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

export function sortAgendaEvents(events = []) {
  return [...events].sort((a, b) => {
    const dateCompare = String(a.fecha || "").localeCompare(String(b.fecha || ""));
    if (dateCompare !== 0) return dateCompare;
    const timeA = a.hora || "99:99";
    const timeB = b.hora || "99:99";
    return timeA.localeCompare(timeB);
  });
}

export function getAgendaEvents() {
  return sortAgendaEvents(readAgendaEvents());
}

export function getAgendaEventsByDate(dateStr, events = getAgendaEvents()) {
  if (!dateStr) return [];
  return sortAgendaEvents(events.filter((item) => item.fecha === dateStr));
}

export function getTodayAgendaEvents(now = new Date(), events = getAgendaEvents()) {
  const todayStr = getLocalDateString(now);
  return getAgendaEventsByDate(todayStr, events);
}

function validateAgendaInput(data) {
  const titulo = String(data?.titulo || "").trim();
  const fecha = String(data?.fecha || "").trim();
  const tipo = String(data?.tipo || "EVENTO").trim().toUpperCase();
  const hora = String(data?.hora || "").trim();
  const detalle = String(data?.detalle || "").trim();
  const escuelaCurso = String(data?.escuelaCurso || "").trim();

  if (!titulo) {
    throw new Error("El título del evento es obligatorio.");
  }
  if (!isValidAgendaDate(fecha)) {
    throw new Error("Ingresá una fecha válida.");
  }
  if (hora && !/^\d{2}:\d{2}$/.test(hora)) {
    throw new Error("Ingresá una hora válida (HH:mm).");
  }

  return {
    titulo,
    fecha,
    tipo: AGENDA_EVENT_TYPES.some((t) => t.value === tipo) ? tipo : "EVENTO",
    hora,
    escuelaCurso,
    detalle,
  };
}

export function createAgendaEvent(data) {
  const validated = validateAgendaInput(data);

  const newEvent = {
    id:
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `agenda-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...validated,
    createdAt: new Date().toISOString(),
  };

  const next = sortAgendaEvents([...readAgendaEvents(), newEvent]);
  writeAgendaEvents(next);
  return newEvent;
}

export function deleteAgendaEvent(eventId) {
  const target = String(eventId);
  const next = readAgendaEvents().filter((item) => String(item.id) !== target);
  writeAgendaEvents(next);
  return { deleted: true, id: eventId };
}

/**
 * Sincroniza todos los eventos de agenda con GET /agenda del backend.
 * Si el backend no responde, usa los datos almacenados localmente.
 */
export async function fetchAgendaEvents() {
  try {
    const response = await fetch(`${API_URL}/agenda`, {
      method: "GET",
      headers: getAuthHeaders(),
    });
    if (!response.ok) throw new Error("No se pudieron cargar los eventos de la agenda.");
    const data = await response.json();
    const normalized = sortAgendaEvents(
      Array.isArray(data) ? data.map(normalizeAgendaEvent) : []
    );
    writeAgendaEvents(normalized);
    return normalized;
  } catch (err) {
    console.warn("Aviso API Agenda (usando respaldo local):", err.message);
    return getAgendaEvents();
  }
}

/**
 * Crea un evento en POST /agenda y actualiza el caché local.
 * Ante errores de validación del servidor (400), propaga el mensaje al usuario;
 * ante servidor caído, guarda localmente como respaldo.
 */
export async function createAgendaEventApi(data) {
  const validated = validateAgendaInput(data);
  let response;
  try {
    response = await fetch(`${API_URL}/agenda`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        titulo: validated.titulo,
        fecha: validated.fecha,
        tipo: validated.tipo,
        ...(validated.hora ? { hora: validated.hora } : {}),
        ...(validated.escuelaCurso ? { escuelaCurso: validated.escuelaCurso } : {}),
        ...(validated.detalle ? { detalle: validated.detalle } : {}),
      }),
    });
  } catch (err) {
    console.warn("Aviso API Agenda (guardado en respaldo local):", err.message);
    return createAgendaEvent(validated);
  }

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const msg = Array.isArray(errData?.message) ? errData.message.join(" ") : errData?.message;
    throw new Error(msg || "No se pudo guardar el evento.");
  }

  const created = normalizeAgendaEvent(await response.json());
  const next = sortAgendaEvents([
    ...readAgendaEvents().filter((item) => String(item.id) !== created.id),
    created,
  ]);
  writeAgendaEvents(next);
  return created;
}

/**
 * Elimina un evento en DELETE /agenda/:id y sincroniza el caché local.
 */
export async function deleteAgendaEventApi(eventId) {
  try {
    const response = await fetch(`${API_URL}/agenda/${eventId}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });
    if (!response.ok && response.status !== 404) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData?.message || "No se pudo eliminar el evento.");
    }
  } catch (err) {
    console.warn("Aviso API Agenda al eliminar (aplicando en respaldo local):", err.message);
  }
  return deleteAgendaEvent(eventId);
}
