import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateConsecutiveAbsences,
  detectCourseAlerts,
  ALERT_SEVERITY
} from "../src/modules/cursos/services/dashboardMetrics.js";
import {
  getCourseAlertSettings,
  saveCourseAlertSettings,
  markAlertAttended,
  isAlertAttended,
  partitionAlertsByStatus,
  setAttendedStoreMock,
  DEFAULT_ALERT_SETTINGS
} from "../src/modules/cursos/services/alertService.js";

// Mock localStorage for node environment if not present
if (typeof globalThis.localStorage === "undefined") {
  const memoryStore = new Map();
  globalThis.localStorage = {
    getItem: (key) => memoryStore.get(key) || null,
    setItem: (key, val) => memoryStore.set(key, String(val)),
    removeItem: (key) => memoryStore.delete(key),
    clear: () => memoryStore.clear()
  };
}

test("HU-33 #361: calculateConsecutiveAbsences cuenta inasistencias consecutivas recientes", () => {
  // Orden cronológico desordenado o sin ordenar
  const records = [
    { fecha: "2026-03-01", estado: "PRESENTE" },
    { fecha: "2026-03-05", estado: "AUSENTE" },
    { fecha: "2026-03-10", estado: "AUSENTE" },
    { fecha: "2026-03-15", estado: "AUSENTE" }
  ];

  const result = calculateConsecutiveAbsences(records);
  assert.equal(result.streak, 3);
  assert.equal(result.lastAbsenceDate, "2026-03-15");
});

test("HU-33 #361: calculateConsecutiveAbsences se corta con falta justificada o presencia", () => {
  // Una falta justificada corta la racha crítica según la regla de negocio acordada
  const recordsJustificada = [
    { fecha: "2026-03-01", estado: "AUSENTE" },
    { fecha: "2026-03-05", estado: "AUSENTE" },
    { fecha: "2026-03-10", estado: "AUSENTE_CON_CERTIFICADO" },
    { fecha: "2026-03-15", estado: "AUSENTE" }
  ];
  assert.equal(calculateConsecutiveAbsences(recordsJustificada).streak, 1);

  // Una presencia en la última clase deja la racha en 0
  const recordsPresente = [
    { fecha: "2026-03-01", estado: "AUSENTE" },
    { fecha: "2026-03-05", estado: "AUSENTE" },
    { fecha: "2026-03-10", estado: "PRESENTE" }
  ];
  assert.equal(calculateConsecutiveAbsences(recordsPresente).streak, 0);

  // Media falta corta la racha de ausencias completas
  const recordsMedia = [
    { fecha: "2026-03-01", estado: "AUSENTE" },
    { fecha: "2026-03-05", estado: "MEDIA_FALTA" }
  ];
  assert.equal(calculateConsecutiveAbsences(recordsMedia).streak, 0);
});

test("HU-33 #361: detectCourseAlerts dispara alerta por inasistencias consecutivas y respeta umbral configurable", () => {
  const students = [
    { id: "s1", nombre: "Ana", apellido: "Gomez" },
    { id: "s2", nombre: "Bruno", apellido: "Diaz" }
  ];

  const attendanceRecordsByStudent = {
    s1: [
      { fecha: "2026-03-01", estado: "AUSENTE" },
      { fecha: "2026-03-05", estado: "AUSENTE" },
      { fecha: "2026-03-10", estado: "AUSENTE" }
    ],
    s2: [
      { fecha: "2026-03-01", estado: "PRESENTE" },
      { fecha: "2026-03-05", estado: "AUSENTE" },
      { fecha: "2026-03-10", estado: "AUSENTE" }
    ]
  };

  // Con umbral por defecto (3): s1 tiene 3 ausencias -> alerta; s2 tiene 2 -> sin alerta
  const alerts3 = detectCourseAlerts({
    students,
    attendanceRecordsByStudent,
    consecutiveLimit: 3
  });
  const alertS1 = alerts3.find((a) => a.tipo === "INASISTENCIA_CONSECUTIVA" && a.alumnoId === "s1");
  const alertS2 = alerts3.find((a) => a.tipo === "INASISTENCIA_CONSECUTIVA" && a.alumnoId === "s2");
  assert.ok(alertS1);
  assert.equal(alertS2, undefined);
  assert.equal(alertS1.severidad, ALERT_SEVERITY.ALTO);

  // Con umbral configurado en 2: ambos deben alertar
  const alerts2 = detectCourseAlerts({
    students,
    attendanceRecordsByStudent,
    consecutiveLimit: 2
  });
  const alertS1Conf = alerts2.find((a) => a.tipo === "INASISTENCIA_CONSECUTIVA" && a.alumnoId === "s1");
  const alertS2Conf = alerts2.find((a) => a.tipo === "INASISTENCIA_CONSECUTIVA" && a.alumnoId === "s2");
  assert.ok(alertS1Conf);
  assert.ok(alertS2Conf);
  // s1 tiene 3 faltas (> umbral 2), por lo que escala a CRITICO
  assert.equal(alertS1Conf.severidad, ALERT_SEVERITY.CRITICO);
});

test("HU-34 #372: detectCourseAlerts alerta sobre bajo rendimiento numérico y cualitativo", () => {
  const students = [
    { id: "s1", nombre: "Tomas", apellido: "Cruz" },
    { id: "s2", nombre: "Elena", apellido: "Frias" }
  ];

  // Caso 1: Numérico bajo (<6 MEDIO, <4 CRITICO)
  const alertsNum = detectCourseAlerts({
    students,
    studentAverages: [
      { studentId: "s1", average: 3.2 },
      { studentId: "s2", average: 5.4 }
    ],
    gradeThreshold: 6.0
  });

  const a1 = alertsNum.find((a) => a.alumnoId === "s1" && a.tipo === "CALIFICACION");
  const a2 = alertsNum.find((a) => a.alumnoId === "s2" && a.tipo === "CALIFICACION");
  assert.equal(a1.severidad, ALERT_SEVERITY.CRITICO);
  assert.equal(a2.severidad, ALERT_SEVERITY.MEDIO);

  // Caso 2: Cualitativo con 2 o más 'Insuficiente' (#372 regla acordada)
  const alertsQual = detectCourseAlerts({
    students: [{ id: "s3", nombre: "Sofia", apellido: "Vila" }],
    qualitativeGradesByStudent: {
      s3: ["Insuficiente", "Regular", "Insuficiente"]
    }
  });

  const a3 = alertsQual.find((a) => a.alumnoId === "s3" && a.tipo === "CALIFICACION");
  assert.ok(a3);
  assert.equal(a3.severidad, ALERT_SEVERITY.ALTO);
  assert.match(a3.descripcion, /2 evaluaciones con calificación Insuficiente/);
});

test("HU-33 #361: alertService gestiona configuración, atención y reactivación automática", async () => {
  const courseId = "c-test-101";

  // 1. Guardar y leer configuración
  const saved = saveCourseAlertSettings(courseId, {
    consecutiveLimit: 4,
    attendanceThreshold: 80,
    gradeThreshold: 7.0
  });
  assert.equal(saved.consecutiveLimit, 4);

  const read = getCourseAlertSettings(courseId);
  assert.equal(read.consecutiveLimit, 4);
  assert.equal(read.attendanceThreshold, 80);

  // 2. Marcar alerta como atendida
  setAttendedStoreMock({});
  const alertId = "alert-consec-s1";
  const fingerprintV1 = "alert-consec-s1-3";

  await markAlertAttended(courseId, alertId, fingerprintV1, true, "Se habló con los padres");
  assert.equal(isAlertAttended(courseId, alertId, fingerprintV1), true);

  // 3. Reactivación automática si la racha aumenta (cambia fingerprint)
  const fingerprintV2 = "alert-consec-s1-4"; // Sumó una falta más
  assert.equal(isAlertAttended(courseId, alertId, fingerprintV2), false);

  // 4. Partitioning de alertas en pendientes y atendidas
  const testAlerts = [
    { id: "alert-consec-s1", fingerprint: fingerprintV1, titulo: "Ana: 3 inasistencias" },
    { id: "alert-att-s2", fingerprint: "alert-att-s2-50", titulo: "Bruno: Baja asistencia" }
  ];

  const partitioned = partitionAlertsByStatus(courseId, testAlerts);
  assert.equal(partitioned.attended.length, 1);
  assert.equal(partitioned.attended[0].id, "alert-consec-s1");
  assert.equal(partitioned.attended[0].notaAtencion, "Se habló con los padres");
  assert.equal(partitioned.pending.length, 1);
  assert.equal(partitioned.pending[0].id, "alert-att-s2");

  // 5. Desmarcar como atendida (reabrir)
  await markAlertAttended(courseId, alertId, fingerprintV1, false);
  assert.equal(isAlertAttended(courseId, alertId, fingerprintV1), false);
});
