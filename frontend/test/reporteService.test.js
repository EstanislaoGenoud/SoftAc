import test from "node:test";
import assert from "node:assert/strict";
import {
  getCentralizedAcademicSummary,
  downloadReporteAsistenciaCurso,
  downloadReporteCalificacionesCurso,
  downloadReporteIntegralAlumno,
} from "../src/modules/cursos/services/reporteService.js";

test("HU-38 #408: getCentralizedAcademicSummary consulta la información académica unificada", async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.ok(url.includes("/reportes/centralizado/curso/c-1"));
    return {
      ok: true,
      json: async () => ({
        fuente_unica: "SoftAcademic",
        curso_id: "c-1",
        total_alumnos: 10,
        asistencia: {},
        calificaciones: {},
      }),
    };
  };

  try {
    const res = await getCentralizedAcademicSummary("c-1");
    assert.equal(res.curso_id, "c-1");
    assert.equal(res.total_alumnos, 10);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("HU-35 #380: downloadReporteAsistenciaCurso solicita el reporte de asistencia en formato json o blob", async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.ok(url.includes("/reportes/asistencia/curso/c-1?formato=json"));
    return {
      ok: true,
      json: async () => ({
        titulo: "Reporte de Asistencia",
        alumnos: [{ alumnoId: "a1", porcentajeAsistencia: 90 }],
      }),
    };
  };

  try {
    const res = await downloadReporteAsistenciaCurso("c-1", "json");
    assert.equal(res.titulo, "Reporte de Asistencia");
    assert.equal(res.alumnos.length, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("HU-36 #388: downloadReporteCalificacionesCurso solicita las calificaciones con promedios", async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.ok(url.includes("/reportes/calificaciones/curso/c-1?formato=json"));
    return {
      ok: true,
      json: async () => ({
        titulo: "Reporte de Calificaciones",
        promedioGeneralCurso: 8.5,
        alumnos: [{ alumnoId: "a1", promedioFinal: 8.5 }],
      }),
    };
  };

  try {
    const res = await downloadReporteCalificacionesCurso("c-1", "json");
    assert.equal(res.promedioGeneralCurso, 8.5);
  } finally {
    globalThis.fetch = origFetch;
  }
});
