const STORAGE_KEY_AGENDA = "softac_teacher_agenda";

export const AGENDA_EVENT_TYPES = [
  { value: "EXAMEN", label: "Examen" },
  { value: "EVENTO", label: "Evento" },
  { value: "ENTREGA", label: "Entrega" },
  { value: "RECORDATORIO", label: "Recordatorio" },
];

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

export function createAgendaEvent(data) {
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

  const newEvent = {
    id:
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `agenda-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    titulo,
    fecha,
    tipo: AGENDA_EVENT_TYPES.some((t) => t.value === tipo) ? tipo : "EVENTO",
    hora,
    escuelaCurso,
    detalle,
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
