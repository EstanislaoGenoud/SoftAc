export const ALLOWED_DAYS = [
  { value: "LUNES", label: "Lunes", order: 1 },
  { value: "MARTES", label: "Martes", order: 2 },
  { value: "MIERCOLES", label: "Miércoles", order: 3 },
  { value: "JUEVES", label: "Jueves", order: 4 },
  { value: "VIERNES", label: "Viernes", order: 5 },
  { value: "SABADO", label: "Sábado", order: 6 },
];

export const MIN_START_MINUTES = 7 * 60; // 07:00
export const MAX_END_MINUTES = 23 * 60; // 23:00
export const MIN_DURATION_MINUTES = 30;

const DAY_ALIASES = {
  LUNES: "LUNES",
  MARTES: "MARTES",
  MIERCOLES: "MIERCOLES",
  MIÉRCOLES: "MIERCOLES",
  JUEVES: "JUEVES",
  VIERNES: "VIERNES",
  SABADO: "SABADO",
  SÁBADO: "SABADO",
  DOMINGO: "DOMINGO",
};

export function normalizeDay(day) {
  if (!day) return "";
  const upper = String(day).trim().toUpperCase();
  return DAY_ALIASES[upper] || upper;
}

export function getDayLabel(day) {
  const normalized = normalizeDay(day);
  const found = ALLOWED_DAYS.find((d) => d.value === normalized);
  if (found) return found.label;
  if (normalized === "DOMINGO") return "Domingo";
  return String(day || "");
}

/**
 * Convierte "HH:mm" o "HH:mm:ss" a minutos desde 00:00.
 * Devuelve null si el formato no es válido en 24hs.
 */
export function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== "string") return null;
  const trimmed = timeStr.trim();
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Normaliza "HH:mm:ss" o "HH:mm" a "HH:mm".
 */
export function formatTimeShort(timeStr) {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return String(timeStr || "");
  const h = String(Math.floor(mins / 60)).padStart(2, "0");
  const m = String(mins % 60).padStart(2, "0");
  return `${h}:${m}`;
}

/**
 * Valida un bloque horario individual (día, rango 07:00-23:00, fin > inicio, duración >= 30 min).
 * Devuelve un objeto de errores por campo o null si es válido.
 */
export function validateScheduleBlock(block) {
  const errors = {};
  const dia = normalizeDay(block?.diaSemana ?? block?.dia_semana);

  if (!dia) {
    errors.diaSemana = "Seleccioná un día de la semana.";
  } else if (dia === "DOMINGO" || !ALLOWED_DAYS.some((d) => d.value === dia)) {
    errors.diaSemana = "Solo se permiten días de lunes a sábado.";
  }

  const startRaw = block?.horaInicio ?? block?.hora_inicio;
  const endRaw = block?.horaFin ?? block?.hora_fin;
  const startMin = parseTimeToMinutes(startRaw);
  const endMin = parseTimeToMinutes(endRaw);

  if (startMin === null) {
    errors.horaInicio = "Ingresá una hora de inicio válida (HH:mm).";
  } else if (startMin < MIN_START_MINUTES || startMin > MAX_END_MINUTES) {
    errors.horaInicio = "La hora de inicio debe estar entre 07:00 y 23:00.";
  }

  if (endMin === null) {
    errors.horaFin = "Ingresá una hora de fin válida (HH:mm).";
  } else if (endMin > MAX_END_MINUTES || endMin < MIN_START_MINUTES) {
    errors.horaFin = "La hora de fin debe estar entre 07:00 y 23:00.";
  }

  if (startMin !== null && endMin !== null) {
    if (endMin <= startMin) {
      errors.horaFin = "La hora de fin debe ser posterior a la hora de inicio.";
    } else if (endMin - startMin < MIN_DURATION_MINUTES) {
      errors.horaFin = "La duración mínima del bloque es de 30 minutos.";
    }
  }

  return Object.keys(errors).length > 0 ? errors : null;
}

/**
 * Determina si dos bloques horarios se superponen.
 * Los bloques consecutivos (finA === inicioB o finB === inicioA) NO se superponen.
 */
export function blocksOverlap(blockA, blockB) {
  const dayA = normalizeDay(blockA?.diaSemana ?? blockA?.dia_semana);
  const dayB = normalizeDay(blockB?.diaSemana ?? blockB?.dia_semana);
  if (!dayA || !dayB || dayA !== dayB) return false;

  const startA = parseTimeToMinutes(blockA?.horaInicio ?? blockA?.hora_inicio);
  const endA = parseTimeToMinutes(blockA?.horaFin ?? blockA?.hora_fin);
  const startB = parseTimeToMinutes(blockB?.horaInicio ?? blockB?.hora_inicio);
  const endB = parseTimeToMinutes(blockB?.horaFin ?? blockB?.hora_fin);

  if (startA === null || endA === null || startB === null || endB === null) {
    return false;
  }

  return startA < endB && startB < endA;
}

/**
 * Formatea el mensaje de error por superposición de horario.
 * Ej: "Este horario se superpone con Matemática 3°B (Lunes 08:00 a 09:20)"
 */
export function formatOverlapMessage(conflict) {
  const dayLabel = getDayLabel(conflict.diaSemana ?? conflict.dia_semana);
  const start = formatTimeShort(conflict.horaInicio ?? conflict.hora_inicio);
  const end = formatTimeShort(conflict.horaFin ?? conflict.hora_fin);
  const subject = conflict.materiaNombre || conflict.materia || "";
  const course = conflict.cursoNombre || conflict.curso || "este curso";
  const label = [subject, course].filter(Boolean).join(" ");

  return `Este horario se superpone con ${label} (${dayLabel} ${start} a ${end})`;
}

/**
 * Valida una lista de bloques nuevos contra:
 * 1) Reglas individuales de cada bloque
 * 2) Superposiciones entre los mismos bloques del formulario
 * 3) Superposiciones con horarios ya existentes (mismo curso u otros cursos del docente)
 *
 * Devuelve { isValid, blockErrors: Array<object|null>, formError: string }
 */
export function validateScheduleBlocks(
  newBlocks = [],
  existingSchedules = [],
  currentCourseContext = {}
) {
  if (!Array.isArray(newBlocks) || newBlocks.length === 0) {
    return {
      isValid: false,
      blockErrors: [],
      formError: "Agregá al menos un bloque horario.",
    };
  }

  const blockErrors = newBlocks.map(() => ({}));
  let hasErrors = false;

  // 1. Validación individual por bloque
  newBlocks.forEach((block, index) => {
    const fieldErrors = validateScheduleBlock(block);
    if (fieldErrors) {
      blockErrors[index] = { ...fieldErrors };
      hasErrors = true;
    }
  });

  // 2. Superposición entre bloques del mismo formulario
  for (let i = 0; i < newBlocks.length; i++) {
    for (let j = i + 1; j < newBlocks.length; j++) {
      if (blocksOverlap(newBlocks[i], newBlocks[j])) {
        const msgForJ = formatOverlapMessage({
          ...newBlocks[i],
          cursoNombre: currentCourseContext.cursoNombre || "este mismo curso",
          materiaNombre: currentCourseContext.materiaNombre || "",
        });
        const msgForI = formatOverlapMessage({
          ...newBlocks[j],
          cursoNombre: currentCourseContext.cursoNombre || "este mismo curso",
          materiaNombre: currentCourseContext.materiaNombre || "",
        });
        blockErrors[i].overlap = blockErrors[i].overlap || msgForI;
        blockErrors[j].overlap = blockErrors[j].overlap || msgForJ;
        hasErrors = true;
      }
    }
  }

  // 3. Superposición contra horarios ya existentes del docente (mismo u otro curso)
  newBlocks.forEach((block, index) => {
    const conflict = existingSchedules.find((existing) => blocksOverlap(block, existing));
    if (conflict) {
      blockErrors[index].overlap = blockErrors[index].overlap || formatOverlapMessage(conflict);
      hasErrors = true;
    }
  });

  return {
    isValid: !hasErrors,
    blockErrors: blockErrors.map((err) => (Object.keys(err).length > 0 ? err : null)),
    formError: hasErrors ? "Revisá los errores antes de guardar los horarios." : "",
  };
}
