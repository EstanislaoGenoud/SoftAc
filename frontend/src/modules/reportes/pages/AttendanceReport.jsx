import { DownloadIcon, PrintIcon } from "@/shared/components/Icon";
import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { getCourseFullAcademicData } from "@/shared/services/academicDataService";
import {
  exportToCsv,
  triggerNativePrint,
  buildAttendanceReportExport
} from "../services/reportService";
import "../styles/Reports.css";

export function AttendanceReport() {
  const { courseId } = useParams();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCondition, setFilterCondition] = useState("ALL"); // ALL | RISK | REGULAR

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        setLoading(true);
        const academicData = await getCourseFullAcademicData(courseId);
        if (active) setData(academicData);
      } catch (err) {
        console.error("Error al cargar reporte de asistencia:", err);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [courseId]);

  if (loading) {
    return (
      <main className="reports-page">
        <h1>Cargando reporte de asistencia...</h1>
      </main>
    );
  }

  if (!data || !data.course) {
    return (
      <main className="reports-page">
        <div className="reports-card">
          <h2>Curso no encontrado</h2>
        </div>
      </main>
    );
  }

  const { course, students, classes, attendance } = data;
  const totalClases = classes.length;
  const studentRecordsMap = attendance.byStudent;

  // Filtrado de alumnos
  const filteredStudents = students.filter((st) => {
    const fullName = [st.apellido, st.nombre].filter(Boolean).join(" ").toLowerCase();
    const dni = String(st.dni || "");
    const matchesSearch = fullName.includes(searchTerm.toLowerCase()) || dni.includes(searchTerm);

    if (!matchesSearch) return false;

    const recs = studentRecordsMap[st.id] || [];
    const presentes = recs.filter((r) => r.estado === "PRESENTE").length;
    const justificadas = recs.filter((r) => r.estado === "AUSENTE_CON_CERTIFICADO").length;
    const medias = recs.filter((r) => r.estado === "MEDIA_FALTA").length;
    const perc = recs.length > 0 ? Math.round(((presentes + justificadas + medias * 0.5) / recs.length) * 100) : 100;

    if (filterCondition === "RISK") return perc < 75;
    if (filterCondition === "REGULAR") return perc >= 75;
    return true;
  });

  // Métricas generales
  const studentsInRisk = students.filter((st) => {
    const recs = studentRecordsMap[st.id] || [];
    const presentes = recs.filter((r) => r.estado === "PRESENTE").length;
    const justificadas = recs.filter((r) => r.estado === "AUSENTE_CON_CERTIFICADO").length;
    const medias = recs.filter((r) => r.estado === "MEDIA_FALTA").length;
    const perc = recs.length > 0 ? Math.round(((presentes + justificadas + medias * 0.5) / recs.length) * 100) : 100;
    return perc < 75;
  }).length;

  const handleExportCsv = () => {
    const { headers, rows } = buildAttendanceReportExport(
      course,
      filteredStudents,
      studentRecordsMap,
      attendance.studentList
    );
    const filename = `reporte-asistencia-${course.nombre?.toLowerCase().replace(/\s+/g, "-") || courseId}`;
    exportToCsv(filename, headers, rows);
  };

  return (
    <main className="reports-page">
      <section className="reports-card">
        <header className="reports-header">
          <div className="reports-header-info">
            <h1>Reporte de Asistencia del Curso</h1>
            <p className="reports-subtitle">
              {course.nombre || course.name} — {course.escuela ? course.escuela.nombre : "Institución"}
            </p>
          </div>

          <div className="reports-actions-bar">
            <button
              type="button"
              className="btn-report-action btn-report-primary"
              onClick={handleExportCsv}
              title="Descargar archivo CSV compatible con Excel"
            >
              <DownloadIcon /> Descargar CSV
            </button>
            <button
              type="button"
              className="btn-report-action"
              onClick={triggerNativePrint}
              title="Imprimir o guardar reporte en PDF"
            >
              <PrintIcon /> Imprimir / PDF
            </button>
          </div>
        </header>

        {/* Resumen ejecutivo */}
        <div className="reports-summary-grid">
          <div className="report-summary-box">
            <span className="summary-num">{students.length}</span>
            <span className="summary-label">Alumnos inscriptos</span>
          </div>

          <div className="report-summary-box">
            <span className="summary-num">{totalClases}</span>
            <span className="summary-label">Clases dictadas</span>
          </div>

          <div className="report-summary-box box-accent">
            <span className="summary-num">
              {attendance.overallPercentage !== null ? `${attendance.overallPercentage}%` : "100%"}
            </span>
            <span className="summary-label">Asistencia global</span>
          </div>

          <div className={`report-summary-box ${studentsInRisk > 0 ? "box-danger" : ""}`}>
            <span className="summary-num">{studentsInRisk}</span>
            <span className="summary-label">Alumnos en riesgo (&lt;75%)</span>
          </div>
        </div>

        {/* Filtros */}
        <div className="reports-filter-bar">
          <input
            type="search"
            className="report-search-input"
            placeholder="Buscar por apellido, nombre o DNI..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />

          <select
            className="report-select-filter"
            value={filterCondition}
            onChange={(e) => setFilterCondition(e.target.value)}
            aria-label="Filtrar por condición pedagógica"
          >
            <option value="ALL">Todos los alumnos ({students.length})</option>
            <option value="RISK">En Riesgo (&lt; 75%) ({studentsInRisk})</option>
            <option value="REGULAR">Regulares ({students.length - studentsInRisk})</option>
          </select>
        </div>

        {/* Tabla detallada de asistencia */}
        {filteredStudents.length === 0 ? (
          <p style={{ textAlign: "center", color: "var(--text)", padding: "24px 0" }}>
            No se encontraron alumnos que coincidan con los criterios de búsqueda.
          </p>
        ) : (
          <div className="report-table-wrapper">
            <table className="report-table" aria-label="Planilla de asistencias">
              <thead>
                <tr>
                  <th>Alumno</th>
                  <th>DNI</th>
                  <th className="num-col">Clases</th>
                  <th className="num-col">Presentes</th>
                  <th className="num-col">Ausentes</th>
                  <th className="num-col">Justificadas</th>
                  <th className="num-col">Medias</th>
                  <th className="num-col">% Asistencia</th>
                  <th>Condición</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((st) => {
                  const recs = studentRecordsMap[st.id] || [];
                  const presentes = recs.filter((r) => r.estado === "PRESENTE").length;
                  const ausentes = recs.filter((r) => r.estado === "AUSENTE").length;
                  const justificadas = recs.filter((r) => r.estado === "AUSENTE_CON_CERTIFICADO").length;
                  const medias = recs.filter((r) => r.estado === "MEDIA_FALTA").length;
                  const perc =
                    recs.length > 0
                      ? Math.round(((presentes + justificadas + medias * 0.5) / recs.length) * 100)
                      : 100;
                  const isRisk = perc < 75;

                  return (
                    <tr key={st.id}>
                      <td>
                        <strong>{[st.apellido, st.nombre].filter(Boolean).join(", ") || st.name}</strong>
                      </td>
                      <td>{st.dni || "-"}</td>
                      <td className="num-col">{recs.length}</td>
                      <td className="num-col" style={{ color: "#16a34a", fontWeight: 700 }}>
                        {presentes}
                      </td>
                      <td className="num-col" style={{ color: "#dc2626", fontWeight: 700 }}>
                        {ausentes}
                      </td>
                      <td className="num-col">{justificadas}</td>
                      <td className="num-col">{medias}</td>
                      <td className="num-col" style={{ fontWeight: 800 }}>
                        {perc}%
                      </td>
                      <td>
                        {isRisk ? (
                          <span className="badge-risk">En Riesgo</span>
                        ) : (
                          <span className="badge-regular">Regular</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default AttendanceReport;
