import { normalizeDay, parseTimeToMinutes } from "./horarioValidation.js";

function getMinutes(date) {
  return date.getHours() * 60 + date.getMinutes();
}

function getTodaySchedules(schedules, date) {
  const jsDay = date.getDay();
  if (jsDay === 0) return [];

  const today = normalizeDay(
    ["", "LUNES", "MARTES", "MIERCOLES", "JUEVES", "VIERNES", "SABADO"][jsDay]
  );

  return schedules
    .filter((schedule) => normalizeDay(schedule.diaSemana ?? schedule.dia_semana) === today)
    .map((schedule) => ({
      ...schedule,
      startMinute: parseTimeToMinutes(schedule.horaInicio ?? schedule.hora_inicio),
      endMinute: parseTimeToMinutes(schedule.horaFin ?? schedule.hora_fin),
    }))
    .filter(
      (schedule) =>
        schedule.startMinute !== null &&
        schedule.endMinute !== null &&
        schedule.startMinute < schedule.endMinute
    )
    .sort((a, b) => a.startMinute - b.startMinute);
}

function result(state, extra = {}) {
  return { state, current: null, next: null, conflicts: [], ...extra };
}

/** Detecta la clase usando exclusivamente la fecha local recibida del navegador. */
export function detectCurrentClass(schedules = [], now = new Date()) {
  const todaySchedules = getTodaySchedules(schedules, now);
  const currentMinute = getMinutes(now);

  const inProgress = todaySchedules.filter(
    (schedule) => currentMinute >= schedule.startMinute && currentMinute < schedule.endMinute
  );
  if (inProgress.length > 1) {
    return result("conflict", { conflicts: inProgress });
  }
  if (inProgress.length === 1) {
    const current = inProgress[0];
    const next = todaySchedules.find(
      (schedule) => schedule.id !== current.id && schedule.startMinute > currentMinute
    ) || null;
    return result("current", { current, next });
  }

  const withinStartMargin = todaySchedules.filter(
    (schedule) =>
      currentMinute >= schedule.startMinute - 10 && currentMinute < schedule.startMinute
  );
  if (withinStartMargin.length > 1) {
    return result("conflict", { conflicts: withinStartMargin });
  }
  if (withinStartMargin.length === 1) {
    return result("current", { current: withinStartMargin[0] });
  }

  const next = todaySchedules.find((schedule) => schedule.startMinute > currentMinute) || null;
  return next ? result("upcoming", { next }) : result("none");
}
