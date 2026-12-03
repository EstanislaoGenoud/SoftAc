import { ALLOWED_DAYS, normalizeDay, parseTimeToMinutes } from "./horarioValidation.js";

export function getBrowserWeekday(date = new Date()) {
  const jsDay = date.getDay();
  if (jsDay === 0) return "DOMINGO";
  return ALLOWED_DAYS[jsDay - 1]?.value || "";
}

export function sortWeeklySchedules(schedules = []) {
  const dayOrder = new Map(ALLOWED_DAYS.map((day) => [day.value, day.order]));
  return [...schedules].sort((a, b) => {
    const dayA = dayOrder.get(normalizeDay(a.diaSemana ?? a.dia_semana)) ?? 99;
    const dayB = dayOrder.get(normalizeDay(b.diaSemana ?? b.dia_semana)) ?? 99;
    if (dayA !== dayB) return dayA - dayB;

    const timeA = parseTimeToMinutes(a.horaInicio ?? a.hora_inicio) ?? Number.MAX_SAFE_INTEGER;
    const timeB = parseTimeToMinutes(b.horaInicio ?? b.hora_inicio) ?? Number.MAX_SAFE_INTEGER;
    return timeA - timeB;
  });
}

export function groupSchedulesByDay(schedules = []) {
  const sorted = sortWeeklySchedules(schedules);
  return ALLOWED_DAYS.map((day) => ({
    ...day,
    schedules: sorted.filter(
      (schedule) => normalizeDay(schedule.diaSemana ?? schedule.dia_semana) === day.value
    ),
  }));
}
