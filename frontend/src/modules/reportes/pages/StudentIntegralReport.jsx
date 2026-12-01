import { DownloadIcon, PrintIcon, AlertTriangleIcon, CalendarIcon, FileTextIcon, TaskIcon } from "@/shared/components/Icon";
import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import {
  getCourseFullAcademicData,
  getStudentIntegralAcademicData
} from "@/shared/services/academicDataService";
import {
  exportToCsv,
  triggerNativePrint,
  buildStudentIntegralReportExport
} from "../services/reportService";
import "../styles/Reports.css";

export function StudentIntegralReport() {
  const { courseId, studentId } = useParams();

  const [loading, setLoading] = useState(true);
  const [courseData, setCourseData] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState(studentId || "");
  const [studentReport, setStudentReport] = useState(null);

  // Carga inicial del curso y alumnos
  useEffect(() => {
    let active = true;

    async function loadCourse() {
      try {
        setLoading(true);
        const data = await getCourseFullAcademicData(courseId);
        if (active) {
          setCourseData(data);
          const firstId = studentId || (data.students.length > 0 ? String(data.students[0].id) : "");
          setSelectedStudentId(firstId);
        }
      } catch (err) {
        console.error("Error al cargar curso para reporte integral:", err);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadCourse();
    return () => {
      active = false;
    };
  }, [courseId, studentId]);

  // Cargar datos integrales del alumno seleccionado
  useEffect(() => {
    let active = true;
    if (!selectedStudentId || !courseId) return;

    async function loadStudentReport() {
      try {
        const report = await getStudentIntegralAcademicData(courseId, selectedStudentId);
        if (active) setStudentReport(report);
      } catch (err) {
        console.error("Error al cargar informe del alumno:", err);
      }
    }

    loadStudentReport();
    return () => {
      active = false;
    };
  }, [courseId, selectedStudentId]);

  if (loading) {
    return (
      <main className="reports-page">
        <h1>Cargando informe integral...</h1>
      </main>
    );
  }

  if (!courseData || !courseData.course) {
    return (
      <main className="reports-page">
        <div className="reports-card">
          <h2>Curso no encontrado</h2>
        </div>
      </main>
    );
  }

  const { course, students } = courseData;

  const handleExportCsv = () => {
    if (!studentReport) return;
    const { headers, rows } = buildStudentIntegralReportExport(studentReport);
    const studentName =
      [studentReport.student?.apellido, studentReport.student?.nombre].filter(Boolean).join("-") ||
      `alumno-${selectedStudentId}`;
    const filename = `informe-integral-${studentName.toLowerCase().replace(/\s+/g, "-")}`;
    exportToCsv(filename, headers, rows);
  };

  const student = studentReport?.student;
  const fullName = student ? [student.apellido, student.nombre].filter(Boolean).join(", ") || student.name : "Alumno";

  return (
    <main className="reports-page">
      <section className="reports-card">
        <header className="reports-header">
          <div className="reports-header-info">
            <h1>Informe Académico Integral del Alumno</h1>
            <p className="reports-subtitle">
              {course.nombre || course.name} — {course.escuela ? course.escuela.nombre : "Institución"}
            </p>
          </div>

          <div className="reports-actions-bar">
            <button
              type="button"
              className="btn-report-action btn-report-primary"
              onClick={handleExportCsv}
              disabled={!studentReport}
              title="Descargar informe completo en formato CSV"
            >
              <DownloadIcon /> Descargar CSV
            </button>
            <button
              type="button"
              className="btn-report-action"
              onClick={triggerNativePrint}
              disabled={!studentReport}
              title="Imprimir o generar PDF oficial"
            >
              <PrintIcon /> Imprimir / PDF
            </button>
          </div>
        </header>

        {/* Selector de alumno */}
        <div className="reports-filter-bar">
          <label htmlFor="select-student" style={{ fontWeight: 600, fontSize: "0.9rem" }}>
            Seleccionar alumno para visualizar informe:
          </label>
          <select
            id="select-student"
            className="report-select-filter"
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
          >
            {students.map((st) => (
              <option key={st.id} value={String(st.id)}>
                {[st.apellido, st.nombre].filter(Boolean).join(", ") || st.name} (DNI: {st.dni || "S/D"})
              </option>
            ))}
          </select>
        </div>

        {!studentReport ? (
          <p style={{ textAlign: "center", padding: "24px 0", color: "var(--text)" }}>
            Cargando informe del alumno seleccionado...
          </p>
        ) : (
          <article className="integral-report-sheet" aria-label={`Informe integral de ${fullName}`}>
            {/* Encabezado del alumno */}
            <div style={{ paddingBottom: 16, borderBottom: "2px solid var(--border)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
                <div>
                  <h2 style={{ margin: "0 0 4px", fontSize: "1.4rem", color: "var(--text-h)" }}>
                    {fullName}
                  </h2>
                  <p style={{ margin: 0, color: "var(--text)", fontSize: "0.9rem" }}>
                    <strong>DNI:</strong> {student?.dni || "-"} &nbsp;|&nbsp; <strong>Legajo/ID:</strong> {student?.id}
                  </p>
                </div>
                <div style={{ textAlign: "right", fontSize: "0.85rem", color: "var(--text)" }}>
                  <p style={{ margin: 0 }}><strong>Fecha de emisión:</strong> {new Date().toLocaleDateString("es-AR")}</p>
                  <p style={{ margin: "2px 0 0" }}><strong>Curso:</strong> {course.nombre}</p>
                </div>
              </div>

              {/* Alertas vigentes asociadas (#372) */}
              {studentReport.alerts.length > 0 && (
                <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {studentReport.alerts.map((al) => (
                    <span
                      key={al.id}
                      className={`alert-badge alert-badge-${al.severidad.toLowerCase()}`}
                      style={{ padding: "4px 8px", fontSize: "0.75rem" }}
                    >
                      <AlertTriangleIcon /> {al.titulo}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* SECCIÓN 1: ASISTENCIA (#380) */}
            <section className="integral-section">
              <h3><CalendarIcon /> Desempeño de Asistencia</h3>
              <div className="integral-data-grid">
                <div className="integral-field">
                  <span className="field-label">% Asistencia</span>
                  <span
                    className="field-val"
                    style={{
                      color:
                        studentReport.attendance.percentage !== null &&
                        studentReport.attendance.percentage < 75
                          ? "var(--danger)"
                          : "inherit"
                    }}
                  >
                    {studentReport.attendance.percentage !== null
                      ? `${studentReport.attendance.percentage}%`
                      : "100%"}
                  </span>
                </div>
                <div className="integral-field">
                  <span className="field-label">Clases Presente</span>
                  <span className="field-val" style={{ color: "#16a34a" }}>
                    {studentReport.attendance.presentes} / {studentReport.attendance.totalClases}
                  </span>
                </div>
                <div className="integral-field">
                  <span className="field-label">Ausencias Injustificadas</span>
                  <span
                    className="field-val"
                    style={{
                      color: studentReport.attendance.ausentes > 0 ? "var(--danger)" : "inherit"
                    }}
                  >
                    {studentReport.attendance.ausentes}
                  </span>
                </div>
                <div className="integral-field">
                  <span className="field-label">Faltas Justificadas</span>
                  <span className="field-val">{studentReport.attendance.justificadas}</span>
                </div>
              </div>
            </section>

            {/* SECCIÓN 2: CALIFICACIONES (#388) */}
            <section className="integral-section">
              <h3><FileTextIcon /> Rendimiento Académico y Calificaciones</h3>
              <div className="integral-data-grid" style={{ marginBottom: 14 }}>
                <div className="integral-field">
                  <span className="field-label">Promedio General</span>
                  <span
                    className="field-val"
                    style={{
                      color:
                        studentReport.grades.average !== null && studentReport.grades.average < 6
                          ? "var(--danger)"
                          : "inherit"
                    }}
                  >
                    {studentReport.grades.average !== null
                      ? Number(studentReport.grades.average).toFixed(2)
                      : "Sin notas"}
                  </span>
                </div>
                <div className="integral-field">
                  <span className="field-label">Condición Final</span>
                  <span className="field-val">
                    {studentReport.grades.average === null ? (
                      "Sin calificar"
                    ) : studentReport.grades.average >= 6 ? (
                      <span className="badge-regular">Aprobado</span>
                    ) : (
                      <span className="badge-risk">En Riesgo</span>
                    )}
                  </span>
                </div>
              </div>

              {/* Detalle de evaluaciones */}
              {studentReport.grades.evaluations.length > 0 ? (
                <div className="report-table-wrapper">
                  <table className="report-table">
                    <thead>
                      <tr>
                        <th>Evaluación</th>
                        <th>Fecha</th>
                        <th className="num-col">Peso</th>
                        <th className="num-col">Calificación</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studentReport.grades.evaluations.map((ev) => (
                        <tr key={ev.evaluationId}>
                          <td><strong>{ev.nombre}</strong></td>
                          <td>{ev.fecha || "-"}</td>
                          <td className="num-col">{ev.peso ?? 1}</td>
                          <td className="num-col" style={{ fontWeight: 700 }}>
                            {ev.calificacion !== null && ev.calificacion !== undefined
                              ? ev.calificacion
                              : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p style={{ color: "var(--text)", fontSize: "0.85rem" }}>
                  No hay evaluaciones registradas en este curso.
                </p>
              )}
            </section>

            {/* SECCIÓN 3: TRABAJOS Y TAREAS */}
            <section className="integral-section">
              <h3><TaskIcon /> Trabajos Prácticos y Tareas</h3>
              <div className="integral-data-grid" style={{ marginBottom: 14 }}>
                <div className="integral-field">
                  <span className="field-label">Tareas Asignadas</span>
                  <span className="field-val">{studentReport.tasks.total}</span>
                </div>
                <div className="integral-field">
                  <span className="field-label">Entregadas a Tiempo</span>
                  <span className="field-val" style={{ color: "#16a34a" }}>
                    {studentReport.tasks.entregadas}
                  </span>
                </div>
                <div className="integral-field">
                  <span className="field-label">Entregadas Tarde</span>
                  <span className="field-val" style={{ color: "#d97706" }}>
                    {studentReport.tasks.tardes}
                  </span>
                </div>
                <div className="integral-field">
                  <span className="field-label">Pendientes / No Entregadas</span>
                  <span
                    className="field-val"
                    style={{
                      color: studentReport.tasks.pendientes > 0 ? "var(--danger)" : "inherit"
                    }}
                  >
                    {studentReport.tasks.pendientes}
                  </span>
                </div>
              </div>

              {studentReport.tasks.list.length > 0 && (
                <div className="report-table-wrapper">
                  <table className="report-table">
                    <thead>
                      <tr>
                        <th>Tarea</th>
                        <th>Fecha Límite</th>
                        <th>Estado de Entrega</th>
                        <th>Observación</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studentReport.tasks.list.map((task) => (
                        <tr key={task.taskId}>
                          <td><strong>{task.titulo}</strong></td>
                          <td>{task.fechaEntrega || "-"}</td>
                          <td>
                            <span
                              className={`badge-${
                                task.estadoEntrega === "ENTREGADO"
                                  ? "regular"
                                  : task.estadoEntrega === "ENTREGADO_TARDE"
                                  ? "regular"
                                  : "risk"
                              }`}
                            >
                              {task.estadoEntrega}
                            </span>
                          </td>
                          <td>{task.observacion || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </article>
        )}
      </section>
    </main>
  );
}

export default StudentIntegralReport;
