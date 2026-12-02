import { DownloadIcon, PrintIcon } from "@/shared/components/Icon";
import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { getCourseFullAcademicData } from "@/shared/services/academicDataService";
import {
  exportToCsv,
  triggerNativePrint,
  buildGradesReportExport
} from "../services/reportService";
import "../styles/Reports.css";

export function GradesReport() {
  const { courseId } = useParams();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCondition, setFilterCondition] = useState("ALL"); // ALL | PASS | RISK

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        setLoading(true);
        const academicData = await getCourseFullAcademicData(courseId);
        if (active) setData(academicData);
      } catch (err) {
        console.error("Error al cargar reporte de calificaciones:", err);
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
        <h1>Cargando reporte de calificaciones...</h1>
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

  const { course, students, evaluations, gradesByEval, grades } = data;
  const avgMap = {};
  for (const item of grades.studentAverages || []) {
    avgMap[String(item.studentId)] = item.average;
  }

  // Filtrado de alumnos
  const filteredStudents = students.filter((st) => {
    const fullName = [st.apellido, st.nombre].filter(Boolean).join(" ").toLowerCase();
    const dni = String(st.dni || "");
    const matchesSearch = fullName.includes(searchTerm.toLowerCase()) || dni.includes(searchTerm);

    if (!matchesSearch) return false;

    const avg = avgMap[String(st.id)];
    if (filterCondition === "PASS") return avg !== null && avg >= 6;
    if (filterCondition === "RISK") return avg !== null && avg < 6;
    return true;
  });

  // Métricas generales
  const passedCount = students.filter((st) => {
    const avg = avgMap[String(st.id)];
    return avg !== null && avg >= 6;
  }).length;

  const riskCount = students.filter((st) => {
    const avg = avgMap[String(st.id)];
    return avg !== null && avg < 6;
  }).length;

  const handleExportCsv = () => {
    const { headers, rows } = buildGradesReportExport(
      course,
      filteredStudents,
      evaluations,
      gradesByEval,
      grades.studentAverages
    );
    const filename = `reporte-calificaciones-${course.nombre?.toLowerCase().replace(/\s+/g, "-") || courseId}`;
    exportToCsv(filename, headers, rows);
  };

  return (
    <main className="reports-page">
      <section className="reports-card">
        <header className="reports-header">
          <div className="reports-header-info">
            <h1>Planilla General de Calificaciones</h1>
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

        {/* Resumen de rendimiento */}
        <div className="reports-summary-grid">
          <div className="report-summary-box box-accent">
            <span className="summary-num">
              {grades.courseAverage !== null ? Number(grades.courseAverage).toFixed(2) : "-"}
            </span>
            <span className="summary-label">Promedio del curso</span>
          </div>

          <div className="report-summary-box">
            <span className="summary-num">{evaluations.length}</span>
            <span className="summary-label">Evaluaciones computadas</span>
          </div>

          <div className="report-summary-box">
            <span className="summary-num" style={{ color: "#16a34a" }}>
              {passedCount}
            </span>
            <span className="summary-label">Aprobados (&ge; 6)</span>
          </div>

          <div className={`report-summary-box ${riskCount > 0 ? "box-danger" : ""}`}>
            <span className="summary-num">{riskCount}</span>
            <span className="summary-label">En riesgo (&lt; 6)</span>
          </div>
        </div>

        {/* Barra de filtros */}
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
            aria-label="Filtrar por rendimiento académico"
          >
            <option value="ALL">Todos los alumnos ({students.length})</option>
            <option value="PASS">Aprobados (&ge; 6) ({passedCount})</option>
            <option value="RISK">En Riesgo (&lt; 6) ({riskCount})</option>
          </select>
        </div>

        {/* Tabla de calificaciones */}
        {filteredStudents.length === 0 ? (
          <p style={{ textAlign: "center", color: "var(--text)", padding: "24px 0" }}>
            No se encontraron alumnos para los criterios seleccionados.
          </p>
        ) : (
          <div className="report-table-wrapper">
            <table className="report-table" aria-label="Planilla de calificaciones">
              <thead>
                <tr>
                  <th>Alumno</th>
                  <th>DNI</th>
                  {evaluations.map((ev) => (
                    <th key={ev.id} className="num-col" title={`Peso: ${ev.peso ?? 1}`}>
                      {ev.nombre}
                    </th>
                  ))}
                  <th className="num-col">Promedio</th>
                  <th>Condición</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((st) => {
                  const sid = String(st.id);
                  const avg = avgMap[sid];
                  const isRisk = avg !== null && avg !== undefined && avg < 6;

                  return (
                    <tr key={st.id}>
                      <td>
                        <strong>{[st.apellido, st.nombre].filter(Boolean).join(", ") || st.name}</strong>
                      </td>
                      <td>{st.dni || "-"}</td>
                      {evaluations.map((ev) => {
                        const mark = gradesByEval[ev.id]?.[sid];
                        return (
                          <td key={ev.id} className="num-col">
                            {mark !== undefined && mark !== null ? (
                              <span
                                style={{
                                  fontWeight: 600,
                                  color:
                                    typeof mark === "number" && mark < 6
                                      ? "var(--danger)"
                                      : "inherit"
                                }}
                              >
                                {mark}
                              </span>
                            ) : (
                              "-"
                            )}
                          </td>
                        );
                      })}
                      <td className="num-col" style={{ fontWeight: 800 }}>
                        {avg !== null && avg !== undefined ? Number(avg).toFixed(2) : "-"}
                      </td>
                      <td>
                        {avg === null || avg === undefined ? (
                          <span style={{ color: "var(--text)", fontSize: "0.8rem" }}>Sin notas</span>
                        ) : isRisk ? (
                          <span className="badge-risk">En Riesgo</span>
                        ) : (
                          <span className="badge-regular">Aprobado</span>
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

export default GradesReport;
