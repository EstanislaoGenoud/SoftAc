import { CalendarIcon, FileTextIcon, StudentIcon } from "@/shared/components/Icon";
import { useNavigate, useParams } from "react-router-dom";
import "../styles/Reports.css";

export function ReportsHub() {
  const { id: schoolId, courseId } = useParams();
  const navigate = useNavigate();

  return (
    <main className="reports-page">
      <section className="reports-card">
        <header className="reports-header">
          <div className="reports-header-info">
            <h1>Centro de Reportes Académicos</h1>
            <p className="reports-subtitle">
              Generá, consultá e imprimí reportes oficiales de asistencia, calificaciones e informes individuales.
            </p>
          </div>
        </header>

        <div className="reports-hub-grid">
          {/* Card 1: Asistencia */}
          <article
            className="report-hub-card"
            onClick={() => navigate(`/escuelas/${schoolId}/cursos/${courseId}/reportes/asistencia`)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                navigate(`/escuelas/${schoolId}/cursos/${courseId}/reportes/asistencia`);
              }
            }}
          >
            <div>
              <div className="hub-card-icon" aria-hidden="true"><CalendarIcon /></div>
              <h2 className="hub-card-title">Reporte de Asistencia</h2>
              <p className="hub-card-desc">
                Planilla consolidada de asistencias, inasistencias justificadas, medias faltas y detección de alumnos en riesgo (&lt;75%).
              </p>
            </div>
            <span className="hub-card-link">Generar reporte &rarr;</span>
          </article>

          {/* Card 2: Calificaciones */}
          <article
            className="report-hub-card"
            onClick={() => navigate(`/escuelas/${schoolId}/cursos/${courseId}/reportes/calificaciones`)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                navigate(`/escuelas/${schoolId}/cursos/${courseId}/reportes/calificaciones`);
              }
            }}
          >
            <div>
              <div className="hub-card-icon" aria-hidden="true"><FileTextIcon /></div>
              <h2 className="hub-card-title">Planilla de Calificaciones</h2>
              <p className="hub-card-desc">
                Sábana de notas de todas las evaluaciones del curso, cómputo de promedios ponderados y alumnos aprobados vs en riesgo.
              </p>
            </div>
            <span className="hub-card-link">Generar planilla &rarr;</span>
          </article>

          {/* Card 3: Informe Integral del Alumno */}
          <article
            className="report-hub-card"
            onClick={() => navigate(`/escuelas/${schoolId}/cursos/${courseId}/reportes/alumno`)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                navigate(`/escuelas/${schoolId}/cursos/${courseId}/reportes/alumno`);
              }
            }}
          >
            <div>
              <div className="hub-card-icon" aria-hidden="true"><StudentIcon /></div>
              <h2 className="hub-card-title">Informe Integral del Alumno</h2>
              <p className="hub-card-desc">
                Ficha individual imprimible que unifica asistencia, notas de exámenes, trabajos entregados y observaciones pedagógicas.
              </p>
            </div>
            <span className="hub-card-link">Ver informe individual &rarr;</span>
          </article>
        </div>
      </section>
    </main>
  );
}

export default ReportsHub;
