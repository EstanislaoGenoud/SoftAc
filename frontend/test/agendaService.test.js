import test from "node:test";
import assert from "node:assert/strict";
import {
  createAgendaEvent,
  deleteAgendaEvent,
  getAgendaEvents,
  getAgendaEventsByDate,
  getLocalDateString,
  getTodayAgendaEvents,
  isValidAgendaDate,
} from "../src/modules/agenda/services/agendaService.js";

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

globalThis.localStorage = createMemoryStorage();

test("Agenda: valida fechas reales YYYY-MM-DD", () => {
  assert.equal(isValidAgendaDate("2026-12-09"), true);
  assert.equal(isValidAgendaDate("2026-02-30"), false);
  assert.equal(isValidAgendaDate("09-12-2026"), false);
});

test("Agenda: crea eventos, ordena por fecha/hora y filtra por fecha", () => {
  globalThis.localStorage.clear();

  createAgendaEvent({
    titulo: "Acto escolar",
    fecha: "2026-12-10",
    tipo: "EVENTO",
    hora: "14:00",
  });
  createAgendaEvent({
    titulo: "Parcial Matemática",
    fecha: "2026-12-10",
    tipo: "EXAMEN",
    hora: "08:30",
    escuelaCurso: "ISFT 118 · 3°B",
  });
  createAgendaEvent({
    titulo: "Entrega TP",
    fecha: "2026-12-12",
    tipo: "ENTREGA",
  });

  const all = getAgendaEvents();
  assert.equal(all.length, 3);
  assert.equal(all[0].titulo, "Parcial Matemática");
  assert.equal(all[1].titulo, "Acto escolar");

  const dec10 = getAgendaEventsByDate("2026-12-10");
  assert.equal(dec10.length, 2);
});

test("Agenda: detecta eventos del día actual según fecha local", () => {
  globalThis.localStorage.clear();
  const fakeToday = new Date(2026, 11, 9, 10, 0, 0); // 2026-12-09
  const todayStr = getLocalDateString(fakeToday);

  createAgendaEvent({
    titulo: "Evaluación hoy",
    fecha: todayStr,
    tipo: "EXAMEN",
    hora: "11:00",
  });
  createAgendaEvent({
    titulo: "Evento mañana",
    fecha: "2026-12-10",
    tipo: "EVENTO",
  });

  const todayEvents = getTodayAgendaEvents(fakeToday);
  assert.equal(todayEvents.length, 1);
  assert.equal(todayEvents[0].titulo, "Evaluación hoy");
});

test("Agenda: permite eliminar un evento guardado", () => {
  globalThis.localStorage.clear();
  const created = createAgendaEvent({
    titulo: "Reunión",
    fecha: "2026-12-15",
    tipo: "RECORDATORIO",
  });

  assert.equal(getAgendaEvents().length, 1);
  deleteAgendaEvent(created.id);
  assert.equal(getAgendaEvents().length, 0);
});
