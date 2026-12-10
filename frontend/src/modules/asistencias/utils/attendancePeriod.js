const FIXED_PERIOD_MONTHS = {
  ANUAL: 12,
  SEMESTRAL: 6,
  CUATRIMESTRAL: 4,
  TRIMESTRAL: 3,
  BIMESTRAL: 2
};

const PERIOD_NAMES = {
  ANUAL: "Ciclo lectivo",
  SEMESTRAL: "Semestre",
  CUATRIMESTRAL: "Cuatrimestre",
  TRIMESTRAL: "Trimestre",
  BIMESTRAL: "Bimestre"
};

function parseDateOnly(value) {
  const [year, month, day] = String(value).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatDateOnly(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function getPeriodMonthCount(regime, customMonths) {
  if (regime === "PERSONALIZADO") {
    const months = Number(customMonths);
    return Number.isInteger(months) && months > 0 ? months : null;
  }
  return FIXED_PERIOD_MONTHS[regime] || null;
}

export function suggestPeriodEndDate(startDate, months) {
  if (!startDate || !Number.isInteger(months) || months <= 0) return "";

  const start = parseDateOnly(startDate);
  const targetMonthStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, 1));
  const targetMonthLastDay = new Date(Date.UTC(
    targetMonthStart.getUTCFullYear(),
    targetMonthStart.getUTCMonth() + 1,
    0
  )).getUTCDate();
  const anniversary = new Date(Date.UTC(
    targetMonthStart.getUTCFullYear(),
    targetMonthStart.getUTCMonth(),
    Math.min(start.getUTCDate(), targetMonthLastDay)
  ));
  anniversary.setUTCDate(anniversary.getUTCDate() - 1);
  return formatDateOnly(anniversary);
}

export function suggestPeriodName(startDate, regime, months) {
  if (!startDate || !months) return "";
  const start = parseDateOnly(startDate);
  const month = start.getUTCMonth();
  // El ciclo lectivo de referencia comienza en marzo (mes 2) y termina en febrero.
  const academicYear = month >= 2 ? start.getUTCFullYear() : start.getUTCFullYear() - 1;

  if (regime === "ANUAL") return `Ciclo lectivo ${academicYear}`;
  if (regime === "PERSONALIZADO") return `Período de ${months} meses ${academicYear}`;

  const monthOffsetFromMarch = (month - 2 + 12) % 12;
  const ordinal = Math.floor(monthOffsetFromMarch / months) + 1;
  const ordinalLabel = ordinal === 1 ? "1.º" : `${ordinal}.º`;
  return `${ordinalLabel} ${PERIOD_NAMES[regime]} ${academicYear}`;
}
