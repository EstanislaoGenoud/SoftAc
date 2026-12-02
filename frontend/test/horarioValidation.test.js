import test from "node:test";
import assert from "node:assert/strict";
import {
  blocksOverlap,
  validateScheduleBlock,
  validateScheduleBlocks,
} from "../src/modules/horarios/utils/horarioValidation.js";

test("HU-46 (#419): rechaza hora de fin anterior a la de inicio", () => {
  const err = validateScheduleBlock({
    diaSemana: "LUNES",
    horaInicio: "10:00",
    horaFin: "09:00",
  });
  assert.ok(err?.horaFin);
});

test("HU-46 (#419): rechaza hora de fin igual a la de inicio", () => {
  const err = validateScheduleBlock({
    diaSemana: "MARTES",
    horaInicio: "10:00",
    horaFin: "10:00",
  });
  assert.ok(err?.horaFin);
});

test("HU-46 (#419): rechaza duración de 29 minutos y acepta 30 minutos", () => {
  const err29 = validateScheduleBlock({
    diaSemana: "MIERCOLES",
    horaInicio: "08:00",
    horaFin: "08:29",
  });
  assert.ok(err29?.horaFin);

  const ok30 = validateScheduleBlock({
    diaSemana: "MIERCOLES",
    horaInicio: "08:00",
    horaFin: "08:30",
  });
  assert.equal(ok30, null);
});

test("HU-46 (#419): rechaza horarios antes de las 07:00 y después de las 23:00", () => {
  const errEarly = validateScheduleBlock({
    diaSemana: "JUEVES",
    horaInicio: "06:59",
    horaFin: "08:00",
  });
  assert.ok(errEarly?.horaInicio);

  const errLate = validateScheduleBlock({
    diaSemana: "JUEVES",
    horaInicio: "22:00",
    horaFin: "23:01",
  });
  assert.ok(errLate?.horaFin);

  const okBounds = validateScheduleBlock({
    diaSemana: "JUEVES",
    horaInicio: "07:00",
    horaFin: "23:00",
  });
  assert.equal(okBounds, null);
});

test("HU-46 (#419): rechaza domingo y acepta lunes a sábado", () => {
  const errSunday = validateScheduleBlock({
    diaSemana: "DOMINGO",
    horaInicio: "09:00",
    horaFin: "10:00",
  });
  assert.ok(errSunday?.diaSemana);

  const okSaturday = validateScheduleBlock({
    diaSemana: "SABADO",
    horaInicio: "09:00",
    horaFin: "10:00",
  });
  assert.equal(okSaturday, null);
});

test("HU-46 (#419): bloquea bloques superpuestos dentro del mismo curso", () => {
  const result = validateScheduleBlocks(
    [
      { diaSemana: "LUNES", horaInicio: "08:00", horaFin: "09:30" },
      { diaSemana: "LUNES", horaInicio: "09:00", horaFin: "10:30" },
    ],
    [],
    { cursoNombre: "3°B", materiaNombre: "Matemática" }
  );

  assert.equal(result.isValid, false);
  assert.ok(result.blockErrors[0]?.overlap);
  assert.ok(result.blockErrors[1]?.overlap);
});

test("HU-46 (#419): bloquea superposición con otro curso del docente e informa curso y horario", () => {
  const existing = [
    {
      id: "h-1",
      diaSemana: "LUNES",
      horaInicio: "08:00",
      horaFin: "09:20",
      cursoNombre: "3°B",
      materiaNombre: "Matemática",
    },
  ];

  const result = validateScheduleBlocks(
    [{ diaSemana: "LUNES", horaInicio: "08:30", horaFin: "10:00" }],
    existing,
    { cursoNombre: "5°1", materiaNombre: "Física" }
  );

  assert.equal(result.isValid, false);
  assert.equal(
    result.blockErrors[0]?.overlap,
    "Este horario se superpone con Matemática 3°B (Lunes 08:00 a 09:20)"
  );
});

test("HU-46 (#419): permite bloques consecutivos sin hueco (fin === inicio)", () => {
  const existing = [
    {
      id: "h-1",
      diaSemana: "LUNES",
      horaInicio: "08:00",
      horaFin: "09:20",
      cursoNombre: "3°B",
      materiaNombre: "Matemática",
    },
  ];

  assert.equal(
    blocksOverlap(existing[0], {
      diaSemana: "LUNES",
      horaInicio: "09:20",
      horaFin: "10:40",
    }),
    false
  );

  const result = validateScheduleBlocks(
    [{ diaSemana: "LUNES", horaInicio: "09:20", horaFin: "10:40" }],
    existing,
    { cursoNombre: "5°1", materiaNombre: "Física" }
  );

  assert.equal(result.isValid, true);
});

test("HU-46 (#419): acepta curso con varios bloques en distintos días", () => {
  const result = validateScheduleBlocks(
    [
      { diaSemana: "LUNES", horaInicio: "08:00", horaFin: "09:20" },
      { diaSemana: "MIERCOLES", horaInicio: "08:00", horaFin: "09:20" },
      { diaSemana: "VIERNES", horaInicio: "10:00", horaFin: "11:30" },
    ],
    [],
    { cursoNombre: "4°A", materiaNombre: "Historia" }
  );

  assert.equal(result.isValid, true);
  assert.deepEqual(result.blockErrors, [null, null, null]);
});
