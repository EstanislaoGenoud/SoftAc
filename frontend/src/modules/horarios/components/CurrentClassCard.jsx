import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getStudentsByCourse } from "@/modules/alumnos/services/studentService";
import { getDayLabel } from "../utils/horarioValidation";
import "../styles/CurrentClassCard.css";

function StudentCount({ courseId }) {
  const [count, setCount] = useState({ loading: true, value: null, error: "" });

  useEffect(() => {
    let active = true;
    getStudentsByCourse(courseId)
      .then((students) => {
        if (active) setCount({ loading: false, value: Array.isArray(students) ? students.length : 0, error: "" });
      })
      .catch((error) => {
        if (active) setCount({ loading: false, value: null, error: error.message || "No se pudo obtener la cantidad de alumnos." });
      });
    return () => { active = false; };
  }, [courseId]);

  if (count.loading) return <span>Cargando…</span>;
  if (count.error) return <span title={count.error}>No disponible</span>;
  return <span>{count.value}</span>;
}

function CurrentClassCard({ detection, now, unresolvedCourses = [] }) {
  const navigate = useNavigate();
  const course = detection.current || detection.next;
  const unresolvedDescription = unresolvedCourses.map((item) => (
    item.materiaNombre
      ? `La materia “${item.materiaNombre}” de ${item.cursoNombre} (${item.escuelaNombre}) está cargada, pero falta su identificador cursoMateriaId.`
      : `No se pudo resolver el vínculo curso-materia de ${item.cursoNombre} (${item.escuelaNombre}).`
  )).join(" ");

  if (unresolvedCourses.length > 0) {
    return (
      <section className="current-class-card current-class-conflict" aria-labelledby="current-class-title">
        <p className="current-class-status">Clase actual</p>
        <h2 id="current-class-title">No se pudo determinar la clase actual</h2>
        <p role="alert">
          {unresolvedDescription} La API necesita ese identificador para consultar horarios, por eso la detección no puede asegurar cuál clase corresponde.
        </p>
      </section>
    );
  }

  if (detection.state === "conflict") {
    return (
      <section className="current-class-card current-class-conflict" aria-labelledby="current-class-title">
        <p className="current-class-status">Revisar horarios</p>
        <h2 id="current-class-title">Se detectaron horarios superpuestos</h2>
        <p role="alert">Los datos muestran más de una clase coincidente. No se eligió un curso automáticamente.</p>
        <ul>
          {detection.conflicts.map((item) => (
            <li key={item.id}>{item.materiaNombre} {item.cursoNombre} · {item.horaInicio} a {item.horaFin}</li>
          ))}
        </ul>
      </section>
    );
  }

  if (detection.state === "none") {
    return (
      <section className="current-class-card current-class-none" aria-labelledby="current-class-title">
        <p className="current-class-status">Clase actual</p>
        <h2 id="current-class-title">Sin clase en este momento</h2>
        <p>Hoy no quedan horarios de cursada.</p>
      </section>
    );
  }

  const isCurrent = detection.state === "current";
  const coursePath = `/escuelas/${course.escuelaId}/cursos/${course.cursoId}`;
  const attendancePath = `${coursePath}/asistencia`;
  const title = isCurrent
    ? "Clase en curso"
    : `Próxima clase: ${course.materiaNombre || "Materia"} ${course.cursoNombre || "Curso"} a las ${course.horaInicio}`;

  return (
    <section className={`current-class-card ${isCurrent ? "current-class-active" : "current-class-upcoming"}`} aria-labelledby="current-class-title">
      <p className="current-class-status">{isCurrent ? "Clase actual" : "Más tarde hoy"}</p>
      <h2 id="current-class-title">{title}</h2>
      <dl className="current-class-details">
        <div><dt>Escuela</dt><dd>{course.escuelaNombre || "Escuela"}</dd></div>
        <div><dt>Curso</dt><dd>{course.cursoNombre || "Curso"}</dd></div>
        <div><dt>Materia</dt><dd>{course.materiaNombre || "Materia no identificada"}</dd></div>
        <div><dt>Horario</dt><dd>{getDayLabel(course.diaSemana)} · {course.horaInicio} a {course.horaFin}</dd></div>
        {isCurrent && (
          <div>
            <dt>Alumnos</dt>
            <dd>{detection.current?.cursoId ? <StudentCount key={detection.current.cursoId} courseId={detection.current.cursoId} /> : "—"}</dd>
          </div>
        )}
      </dl>
      {isCurrent && (
        <>
          <h3 className="current-class-action-heading">Comenzar clase</h3>
          <div className="current-class-actions">
            <button type="button" onClick={() => navigate(attendancePath)}>Ir a Asistencia</button>
            <button
              type="button"
              className="current-class-secondary-action"
              onClick={() => navigate(attendancePath, { state: { openCreateClassModal: true } })}
            >
              Ir a Libro de temas
            </button>
          </div>
        </>
      )}
      {!isCurrent && <p className="current-class-start-hint">La clase estará disponible desde 10 minutos antes de su inicio.</p>}
      <span className="current-class-updated">Actualizado según la hora del navegador: {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
    </section>
  );
}

export default CurrentClassCard;
