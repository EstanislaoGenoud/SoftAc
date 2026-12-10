import { useEffect, useMemo, useState } from "react";
import { CalendarIcon, CheckIcon, PlusIcon, TrashIcon } from "@/shared/components/Icon";
import ConfirmModal from "@/shared/components/ConfirmModal";
import { useToast } from "@/shared/components/ToastContext";
import {
  AGENDA_EVENT_TYPES,
  createAgendaEventApi,
  deleteAgendaEventApi,
  fetchAgendaEvents,
  getAgendaEvents,
  getAgendaEventsByDate,
  getLocalDateString,
} from "../services/agendaService";
import "../styles/Agenda.css";

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const WEEKDAYS_SHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function formatDateReadable(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

function getTypeLabel(typeValue) {
  return AGENDA_EVENT_TYPES.find((t) => t.value === typeValue)?.label || "Evento";
}

function buildMonthDays(year, month) {
  const firstDay = new Date(year, month, 1);
  // Lunes = 0, Domingo = 6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < startOffset; i++) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const mm = String(month + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    cells.push({
      day,
      dateStr: `${year}-${mm}-${dd}`,
    });
  }
  return cells;
}

function Agenda() {
  const todayStr = getLocalDateString();
  const initialDate = new Date();

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [events, setEvents] = useState(() => getAgendaEvents());

  const [titulo, setTitulo] = useState("");
  const [tipo, setTipo] = useState("EXAMEN");
  const [hora, setHora] = useState("");
  const [escuelaCurso, setEscuelaCurso] = useState("");
  const [detalle, setDetalle] = useState("");
  const [formError, setFormError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [eventToDelete, setEventToDelete] = useState(null);
  const toast = useToast();

  useEffect(() => {
    let active = true;
    fetchAgendaEvents().then((loaded) => {
      if (active) setEvents(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const monthCells = useMemo(() => buildMonthDays(viewYear, viewMonth), [viewYear, viewMonth]);

  const eventsByDateMap = useMemo(() => {
    const map = {};
    for (const ev of events) {
      if (!map[ev.fecha]) map[ev.fecha] = [];
      map[ev.fecha].push(ev);
    }
    return map;
  }, [events]);

  const selectedDayEvents = useMemo(
    () => getAgendaEventsByDate(selectedDate, events),
    [selectedDate, events]
  );

  const upcomingEvents = useMemo(
    () => events.filter((ev) => ev.fecha >= todayStr),
    [events, todayStr]
  );

  function goToPrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goToNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function goToToday() {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(getLocalDateString(now));
  }

  async function handleCreateEvent(event) {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError("");
    setSuccessMsg("");
    setIsSubmitting(true);

    try {
      await createAgendaEventApi({
        titulo,
        fecha: selectedDate,
        tipo,
        hora,
        escuelaCurso,
        detalle,
      });
      setEvents(getAgendaEvents());
      setTitulo("");
      setHora("");
      setEscuelaCurso("");
      setDetalle("");
      setSuccessMsg("Evento guardado en tu agenda.");
      setTimeout(() => setSuccessMsg(""), 3500);
    } catch (err) {
      setFormError(err.message || "No se pudo guardar el evento.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleDeleteEvent(ev) {
    setEventToDelete(ev);
  }

  async function confirmDeleteEvent() {
    if (!eventToDelete) return;
    try {
      await deleteAgendaEventApi(eventToDelete.id);
      setEvents(getAgendaEvents());
      toast.success("Evento eliminado de tu agenda.");
    } catch (err) {
      toast.error(err.message || "No se pudo eliminar el evento.");
    } finally {
      setEventToDelete(null);
    }
  }

  return (
    <main className="agenda-page">
      <section className="agenda-card">
        <header className="agenda-header">
          <span className="agenda-kicker">
            <CalendarIcon /> Agenda docente
          </span>
          <h1>Calendario</h1>
          <p className="agenda-subtitle">
            Guardá fechas importantes. Al ingresar a la app te avisaremos si tenés algo agendado hoy.
          </p>
        </header>

        <div className="agenda-layout">
          {/* Calendario mensual */}
          <section className="agenda-calendar-box" aria-label="Calendario mensual">
            <div className="agenda-month-bar">
              <button type="button" className="agenda-nav-btn" onClick={goToPrevMonth} aria-label="Mes anterior">
                ←
              </button>
              <div className="agenda-month-title">
                <strong>
                  {MONTH_NAMES[viewMonth]} {viewYear}
                </strong>
                <button type="button" className="agenda-today-btn" onClick={goToToday}>
                  Hoy
                </button>
              </div>
              <button type="button" className="agenda-nav-btn" onClick={goToNextMonth} aria-label="Mes siguiente">
                →
              </button>
            </div>

            <div className="agenda-weekdays" aria-hidden="true">
              {WEEKDAYS_SHORT.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>

            <div className="agenda-days-grid">
              {monthCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="agenda-day-empty" aria-hidden="true" />;
                }
                const dayEvents = eventsByDateMap[cell.dateStr] || [];
                const isToday = cell.dateStr === todayStr;
                const isSelected = cell.dateStr === selectedDate;

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    className={`agenda-day-cell ${isToday ? "is-today" : ""} ${
                      isSelected ? "is-selected" : ""
                    } ${dayEvents.length > 0 ? "has-events" : ""}`}
                    onClick={() => setSelectedDate(cell.dateStr)}
                    aria-label={`${cell.day} de ${MONTH_NAMES[viewMonth]}${
                      dayEvents.length > 0 ? `, ${dayEvents.length} eventos` : ""
                    }`}
                    aria-pressed={isSelected}
                  >
                    <span className="agenda-day-number">{cell.day}</span>
                    {dayEvents.length > 0 && (
                      <span className="agenda-day-dot" aria-hidden="true">
                        {dayEvents.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Eventos del día seleccionado + formulario */}
          <section className="agenda-day-panel" aria-label="Eventos del día seleccionado">
            <div className="agenda-day-panel-header">
              <h2>Día {formatDateReadable(selectedDate)}</h2>
              {selectedDate === todayStr && <span className="agenda-today-pill">Hoy</span>}
            </div>

            {selectedDayEvents.length === 0 ? (
              <p className="agenda-empty-day">No hay eventos guardados para esta fecha.</p>
            ) : (
              <ul className="agenda-events-list">
                {selectedDayEvents.map((ev) => (
                  <li key={ev.id} className={`agenda-event-item type-${ev.tipo.toLowerCase()}`}>
                    <div className="agenda-event-main">
                      <div className="agenda-event-badges">
                        <span className="agenda-type-badge">{getTypeLabel(ev.tipo)}</span>
                        {ev.hora && <span className="agenda-time-badge">{ev.hora} hs</span>}
                      </div>
                      <strong>{ev.titulo}</strong>
                      {ev.escuelaCurso && <p className="agenda-event-meta">{ev.escuelaCurso}</p>}
                      {ev.detalle && <p className="agenda-event-detail">{ev.detalle}</p>}
                    </div>
                    <button
                      type="button"
                      className="agenda-delete-btn"
                      onClick={() => handleDeleteEvent(ev)}
                      aria-label={`Eliminar ${ev.titulo}`}
                    >
                      <TrashIcon />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form className="agenda-form" onSubmit={handleCreateEvent} noValidate>
              <h3>Agregar al {formatDateReadable(selectedDate)}</h3>

              <div className="agenda-form-grid">
                <label>
                  Título *
                  <input
                    type="text"
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    placeholder="Ej: Parcial Matemática 4°A"
                    required
                  />
                </label>

                <label>
                  Fecha *
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Tipo
                  <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
                    {AGENDA_EVENT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Hora (opcional)
                  <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
                </label>
              </div>

              <label className="agenda-full-field">
                Escuela / Curso (opcional)
                <input
                  type="text"
                  value={escuelaCurso}
                  onChange={(e) => setEscuelaCurso(e.target.value)}
                  placeholder="Ej: Escuela N° 12 · 5°1"
                />
              </label>

              <label className="agenda-full-field">
                Notas (opcional)
                <textarea
                  rows="2"
                  value={detalle}
                  onChange={(e) => setDetalle(e.target.value)}
                  placeholder="Temas, aula o recordatorios"
                />
              </label>

              {formError && (
                <div className="agenda-error" role="alert">
                  {formError}
                </div>
              )}

              {successMsg && (
                <div className="agenda-success" role="status">
                  <CheckIcon /> {successMsg}
                </div>
              )}

              <button type="submit" className="agenda-submit-btn" disabled={isSubmitting}>
                <PlusIcon /> {isSubmitting ? "Guardando..." : "Guardar en calendario"}
              </button>
            </form>
          </section>
        </div>

        {/* Próximos eventos */}
        <section className="agenda-upcoming" aria-labelledby="upcoming-events-heading">
          <h2 id="upcoming-events-heading">Próximos eventos ({upcomingEvents.length})</h2>
          {upcomingEvents.length === 0 ? (
            <p className="agenda-empty-day">No tenés eventos próximos cargados.</p>
          ) : (
            <ul className="agenda-upcoming-list">
              {upcomingEvents.map((ev) => (
                <li key={`up-${ev.id}`} className="agenda-upcoming-item">
                  <button
                    type="button"
                    className="agenda-upcoming-select"
                    onClick={() => setSelectedDate(ev.fecha)}
                  >
                    <span className="agenda-upcoming-date">{formatDateReadable(ev.fecha)}</span>
                    <strong>{ev.titulo}</strong>
                    <span className="agenda-upcoming-type">
                      {getTypeLabel(ev.tipo)}
                      {ev.hora ? ` · ${ev.hora}` : ""}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="agenda-delete-btn"
                    onClick={() => handleDeleteEvent(ev)}
                    aria-label={`Eliminar ${ev.titulo}`}
                  >
                    <TrashIcon />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </section>

      <ConfirmModal
        isOpen={Boolean(eventToDelete)}
        title="Eliminar evento"
        message={
          eventToDelete
            ? `¿Querés eliminar "${eventToDelete.titulo}" del ${formatDateReadable(eventToDelete.fecha)}?`
            : ""
        }
        confirmLabel="Eliminar"
        onConfirm={confirmDeleteEvent}
        onCancel={() => setEventToDelete(null)}
      />
    </main>
  );
}

export default Agenda;
