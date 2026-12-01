import { useNavigate, useParams } from "react-router-dom";
import "../styles/CourseDetail.css";

const MONTHS_ES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export function CourseMetricsGrid({
  attendancePercentage,
  academicAverage,
  ultimaClase
}) {
  const { id, courseId } = useParams();
  const navigate = useNavigate();

  function formatFechaCorta(fechaStr) {
    if (!fechaStr) return "—";
    const clean = fechaStr.split("T")[0];
    const parts = clean.split("-");
    if (parts.length === 3) {
      const day = Number(parts[2]);
      const month = MONTHS_ES[Number(parts[1]) - 1] || parts[1];
      return `${day} ${month}`;
    }
    return fechaStr;
  }

  const attendanceStatus =
    attendancePercentage === null
      ? "neutral"
      : attendancePercentage >= 75
      ? "good"
      : attendancePercentage >= 60
      ? "warning"
      : "danger";

  const gradeStatus =
    academicAverage === null
      ? "neutral"
      : academicAverage >= 7
      ? "good"
      : academicAverage >= 6
      ? "warning"
      : "danger";

  return (
    <section className="course-summary-strip" aria-label="Desempeño general">
      <h2 className="course-summary-title">Desempeño general</h2>

      <div className="course-summary-items">
        <button
          type="button"
          className={`course-summary-item metric-${attendanceStatus}`}
          onClick={() => navigate(`/escuelas/${id}/cursos/${courseId}/asistencia`)}
        >
          <span className="summary-label">Asistencia</span>
          <strong className="summary-value">
            {attendancePercentage === null ? "—" : `${attendancePercentage}%`}
          </strong>
        </button>

        <button
          type="button"
          className={`course-summary-item metric-${gradeStatus}`}
          onClick={() => navigate(`/escuelas/${id}/cursos/${courseId}/evaluaciones`)}
        >
          <span className="summary-label">Promedio</span>
          <strong className="summary-value">
            {academicAverage === null ? "—" : academicAverage}
          </strong>
        </button>

        <button
          type="button"
          className="course-summary-item metric-neutral"
          onClick={() => navigate(`/escuelas/${id}/cursos/${courseId}/asistencia`)}
        >
          <span className="summary-label">Últ. clase</span>
          <strong className="summary-value summary-value-date">
            {ultimaClase ? formatFechaCorta(ultimaClase.fecha) : "—"}
          </strong>
        </button>
      </div>
    </section>
  );
}

export default CourseMetricsGrid;
