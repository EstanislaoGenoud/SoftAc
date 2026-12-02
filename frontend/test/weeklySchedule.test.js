import test from "node:test";
import assert from "node:assert/strict";
import { getBrowserWeekday, groupSchedulesByDay, sortWeeklySchedules } from "../src/modules/horarios/utils/weeklySchedule.js";

const schedule = (diaSemana, horaInicio, escuelaNombre = "Escuela") => ({
  diaSemana,
  horaInicio,
  horaFin: "10:00",
  escuelaNombre,
});

test("HU-47 (#432): semana ordenada de lunes a sábado y por hora", () => {
  const ordered = sortWeeklySchedules([
    schedule("VIERNES", "09:00"),
    schedule("LUNES", "10:00"),
    schedule("LUNES", "08:00"),
    schedule("MIERCOLES", "07:30"),
  ]);

  assert.deepEqual(ordered.map((item) => `${item.diaSemana} ${item.horaInicio}`), [
    "LUNES 08:00",
    "LUNES 10:00",
    "MIERCOLES 07:30",
    "VIERNES 09:00",
  ]);
});

test("HU-47 (#432): agrupa escuela y horarios del mismo día sin perder cursos", () => {
  const groups = groupSchedulesByDay([
    schedule("MARTES", "11:00", "Escuela Sur"),
    schedule("MARTES", "08:00", "Escuela Norte"),
    schedule("MARTES", "10:00", "Escuela Este"),
    schedule("MARTES", "09:00", "Escuela Oeste"),
  ]);
  const tuesday = groups.find((group) => group.value === "MARTES");

  assert.equal(tuesday.schedules.length, 4);
  assert.deepEqual(tuesday.schedules.map((item) => item.escuelaNombre), [
    "Escuela Norte",
    "Escuela Oeste",
    "Escuela Este",
    "Escuela Sur",
  ]);
  assert.equal(groups[0].value, "LUNES");
  assert.equal(groups.at(-1).value, "SABADO");
});

test("HU-47 (#432): representa docente sin horarios y obtiene el día local del navegador", () => {
  assert.equal(groupSchedulesByDay([]).every((group) => group.schedules.length === 0), true);
  assert.equal(groupSchedulesByDay([schedule("SABADO", "08:00")])[5].schedules.length, 1);
  assert.equal(getBrowserWeekday(new Date(2026, 11, 7, 8, 0)), "LUNES");
  assert.equal(getBrowserWeekday(new Date(2026, 11, 6, 8, 0)), "DOMINGO");
});
