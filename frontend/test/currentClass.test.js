import test from "node:test";
import assert from "node:assert/strict";
import { detectCurrentClass } from "../src/modules/horarios/utils/currentClass.js";

const mondayAt = (hour, minute = 0) => new Date(2026, 10, 30, hour, minute, 0, 0);
const block = (id, horaInicio, horaFin, overrides = {}) => ({
  id,
  diaSemana: "LUNES",
  horaInicio,
  horaFin,
  ...overrides,
});

test("HU-48 (#443): a 11 minutos no está activa y a 10 minutos sí", () => {
  const schedules = [block("a", "08:00", "09:00")];
  assert.equal(detectCurrentClass(schedules, mondayAt(7, 49)).state, "upcoming");
  assert.equal(detectCurrentClass(schedules, mondayAt(7, 50)).state, "current");
});

test("HU-48 (#443): inicia en la hora exacta y termina al llegar al fin", () => {
  const schedules = [block("a", "08:00", "09:00")];
  assert.equal(detectCurrentClass(schedules, mondayAt(8, 0)).current.id, "a");
  assert.equal(detectCurrentClass(schedules, mondayAt(9, 0)).state, "none");
  assert.equal(detectCurrentClass(schedules, mondayAt(9, 1)).state, "none");
});

test("HU-48 (#443): durante el margen de la siguiente prevalece la clase en curso", () => {
  const schedules = [block("first", "08:00", "09:20"), block("second", "09:20", "10:40")];
  const at915 = detectCurrentClass(schedules, mondayAt(9, 15));
  assert.equal(at915.current.id, "first");
  assert.equal(at915.next.id, "second");
  assert.equal(detectCurrentClass(schedules, mondayAt(9, 20)).current.id, "second");
});

test("HU-48 (#443): en un hueco muestra la próxima y al terminar el día no muestra ninguna", () => {
  const schedules = [block("first", "08:00", "09:00"), block("second", "10:00", "11:00")];
  const gap = detectCurrentClass(schedules, mondayAt(9, 30));
  assert.equal(gap.state, "upcoming");
  assert.equal(gap.next.id, "second");
  assert.equal(detectCurrentClass(schedules, mondayAt(11, 1)).state, "none");
});

test("HU-48 (#443): no activa clases el domingo ni conserva clases del día anterior", () => {
  const schedules = [block("monday", "08:00", "09:00")];
  assert.equal(detectCurrentClass(schedules, new Date(2026, 10, 29, 8, 0)).state, "none");
  assert.equal(detectCurrentClass(schedules, new Date(2026, 11, 1, 0, 1)).state, "none");
});

test("HU-48 (#443): avisa ante más de una coincidencia sin elegir una", () => {
  const schedules = [block("first", "08:00", "09:00"), block("second", "08:30", "09:30")];
  const result = detectCurrentClass(schedules, mondayAt(8, 35));
  assert.equal(result.state, "conflict");
  assert.deepEqual(result.conflicts.map((item) => item.id), ["first", "second"]);
});
