import test from "node:test";
import assert from "node:assert/strict";
import {
  invalidateCourseCache,
  getCourseFullAcademicData,
  getStudentIntegralAcademicData
} from "../src/shared/services/academicDataService.js";

// Mock localStorage if in node environment
if (typeof globalThis.localStorage === "undefined") {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => store.get(k) || null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };
}

test("HU-38 #408: academicDataService centraliza y valida estructura académica del curso", async () => {
  invalidateCourseCache();

  const courseId = "c-test-academic-1";
  const data = await getCourseFullAcademicData(courseId, { forceRefresh: true });

  // Estructura integral esperada
  assert.equal(data.courseId, courseId);
  assert.ok(Array.isArray(data.students));
  assert.ok(Array.isArray(data.classes));
  assert.ok(Array.isArray(data.evaluations));
  assert.ok(Array.isArray(data.tareas));
  assert.ok(data.attendance);
  assert.ok(data.grades);
  assert.ok(data.tasks);
  assert.ok(data.alerts);

  // Consistencia de caché: segunda llamada sin forceRefresh devuelve exactamente el mismo objeto
  const cachedData = await getCourseFullAcademicData(courseId);
  assert.equal(data, cachedData);

  // Invalidate cache limpia la entrada
  invalidateCourseCache(courseId);
});

test("HU-38 #408: getStudentIntegralAcademicData extrae la ficha del alumno de forma coherente", async () => {
  const courseId = "c-test-academic-2";
  const studentData = await getStudentIntegralAcademicData(courseId, "student-non-existing");

  assert.ok(studentData);
  assert.ok(studentData.attendance);
  assert.ok(studentData.grades);
  assert.ok(studentData.tasks);
  assert.ok(Array.isArray(studentData.alerts));
  assert.equal(studentData.tasks.total, 0);
});
