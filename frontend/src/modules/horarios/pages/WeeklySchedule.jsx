import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarIcon } from "@/shared/components/Icon";
import CurrentClassCard from "../components/CurrentClassCard";
import { getTeacherSchedulesSnapshot } from "../services/horarioService";
import { detectCurrentClass } from "../utils/currentClass";
import { getDayLabel } from "../utils/horarioValidation";
import { getBrowserWeekday, groupSchedulesByDay } from "../utils/weeklySchedule";
import "../styles/WeeklySchedule.css";

function WeeklyScheduleHeader({ now }) {
  const date = now.toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const dateLabel = date.charAt(0).toLocaleUpperCase("es-AR") + date.slice(1);
  const timeLabel = now.toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  return (
    <header className="weekly-schedule-header">
      <span className="weekly-schedule-kicker"><CalendarIcon /> Planificación semanal</span>
      <h1>Horario semanal</h1>
      <p className="weekly-schedule-date-time">
        <time dateTime={now.toISOString()}>{dateLabel} · {timeLabel}</time>
      </p>
    </header>
  );
}

function WeeklySchedule() {
  const [schedules, setSchedules] = useState([]);
  const [unresolvedCourses, setUnresolvedCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => new Date());
  const today = getBrowserWeekday(now);
  const groups = useMemo(() => groupSchedulesByDay(schedules), [schedules]);
  const detection = useMemo(() => detectCurrentClass(schedules, now), [schedules, now]);

  useEffect(() => {
    let active = true;
    getTeacherSchedulesSnapshot({ allowUnresolvedCourses: true })
      .then((snapshot) => {
        if (active) {
          setSchedules(snapshot.schedules);
          setUnresolvedCourses(snapshot.unresolvedCourses);
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "No se pudieron cargar los horarios.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const clockTimer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => {
      active = false;
      window.clearInterval(clockTimer);
    };
  }, []);

  if (loading) {
    return (
      <main className="weekly-schedule-page">
        <WeeklyScheduleHeader now={now} />
        <section className="weekly-schedule-panel" aria-live="polite">
          <p>Cargando horarios semanales…</p>
        </section>
      </main>
    );
  }

  if (error) {
    return (
      <main className="weekly-schedule-page">
        <WeeklyScheduleHeader now={now} />
        <p className="weekly-schedule-error" role="alert">{error}</p>
      </main>
    );
  }

  if (schedules.length === 0 && unresolvedCourses.length === 0) {
    return (
      <main className="weekly-schedule-page">
        <CurrentClassCard detection={detection} now={now} />
        <WeeklyScheduleHeader now={now} />
        <section className="weekly-schedule-panel weekly-schedule-empty">
          <h2>Todavía no hay horarios registrados</h2>
          <p>Cuando registres horarios en tus cursos, van a aparecer acá ordenados por día.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="weekly-schedule-page">
      <CurrentClassCard detection={detection} now={now} unresolvedCourses={unresolvedCourses} />
      <WeeklyScheduleHeader now={now} />

      {today === "DOMINGO" && (
        <p className="weekly-schedule-today-note">Hoy es domingo; no hay cursada programada.</p>
      )}

      {unresolvedCourses.length > 0 && (
        <aside className="weekly-schedule-incomplete" role="status">
          <strong>Vista parcial:</strong> falta el identificador cursoMateriaId de {unresolvedCourses
            .map((course) => `${course.materiaNombre ? `la materia “${course.materiaNombre}” de ` : ""}${course.cursoNombre} (${course.escuelaNombre})`)
            .join(", ")}. La API necesita ese identificador para consultar horarios; esos cursos podrían tener bloques que no aparecen acá.
        </aside>
      )}

      <div className="weekly-schedule-list" aria-label="Horarios agrupados por día">
        {groups.map((group) => (
          <section
            className={`weekly-day${today === group.value ? " weekly-day-today" : ""}`}
            key={group.value}
            aria-labelledby={`weekly-day-${group.value}`}
          >
            <h2 id={`weekly-day-${group.value}`} className="weekly-day-heading">
              {group.label}
              {today === group.value && <span className="weekly-today-badge">Hoy</span>}
            </h2>
            {group.schedules.length === 0 ? (
              <p className="weekly-day-empty">{unresolvedCourses.length > 0 ? "Sin horarios cargados" : "Sin horarios"}</p>
            ) : (
              <ul className="weekly-day-items">
                {group.schedules.map((schedule) => (
                  <li className="weekly-schedule-item" key={schedule.id}>
                    <Link
                      className="weekly-schedule-course-link"
                      to={`/escuelas/${schedule.escuelaId}/cursos/${schedule.cursoId}`}
                      aria-label={`${schedule.escuelaNombre || "Escuela"}, ${schedule.cursoNombre || "Curso"}, ${schedule.materiaNombre || "Materia no identificada"}, ${getDayLabel(schedule.diaSemana)} ${schedule.horaInicio} a ${schedule.horaFin}. Abrir curso.`}
                    >
                      <span className="weekly-schedule-time">{schedule.horaInicio}–{schedule.horaFin}</span>
                      <span className="weekly-schedule-course">{schedule.cursoNombre || "Curso"}</span>
                      <span className="weekly-schedule-subject">{schedule.materiaNombre || "Materia no identificada"}</span>
                      <span className="weekly-schedule-school">{schedule.escuelaNombre || "Escuela"}</span>
                      <span className="weekly-schedule-link-hint">Abrir curso →</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </main>
  );
}

export default WeeklySchedule;
