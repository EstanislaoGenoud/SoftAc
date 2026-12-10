import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getCourseById } from "../services/courseService";
import { getUltimaClase } from "@/modules/asistencias";
import { getClasesByCursoMateria } from "@/modules/asistencias/services/clasesService";
import {
  calculateAttendancePercentage,
  getAttendance,
  getAttendancePercentagesByCourse
} from "@/modules/asistencias/services/attendanceService";
import { getStudentsByCourse, CreateStudentModal } from "@/modules/alumnos";
import { getResumenAcademicoCurso } from "@/modules/evaluaciones/services/evaluacionService";
import {
  getTrabajosNoEntregadosByCurso,
  saveEntrega
} from "@/modules/tareas";
import {
  detectCourseAlerts,
  calculateCourseAcademicAverage
} from "../services/dashboardMetrics";
import { getCourseAlertSettings, syncCourseAlertSettings } from "../services/alertService";
import CourseAlertsSection from "../components/CourseAlertsSection";
import CourseMetricsGrid from "../components/CourseMetricsGrid";
import { UnsubmittedTasksList } from "@/modules/tareas";
import {
  StudentIcon,
  CheckIcon,
  CourseIcon,
  PlusIcon,
  TaskIcon,
  CrossIcon,
  ChartBarIcon,
  CalendarIcon
} from "@/shared/components/Icon";
import { useToast } from "@/shared/components/ToastContext";
import "../styles/CourseDetail.css";

function CourseDetail() {
  const { id, courseId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  // Estados del curso y carga
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);

  // Alumnos
  const [students, setStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);

  // Asistencia
  const [attendancePercentage, setAttendancePercentage] = useState(null);
  const [attendanceList, setAttendanceList] = useState([]);

  // Calificaciones
  const [academicAverage, setAcademicAverage] = useState(null);
  const [studentAverages, setStudentAverages] = useState([]);

  // Tareas y Trabajos No Entregados (#329)
  const [unsubmittedTasks, setUnsubmittedTasks] = useState([]);

  // Última clase
  const [ultimaClase, setUltimaClase] = useState(null);

  // Alertas (#361 HU-33 y #372 HU-34)
  const [alerts, setAlerts] = useState([]);
  const [alertSettings, setAlertSettings] = useState(() => getCourseAlertSettings(courseId));
  const [alertRefreshTrigger, setAlertRefreshTrigger] = useState(0);

  // Secciones colapsables en móvil (Opción 1 Mobile-First)
  const [isUnsubmittedOpen, setIsUnsubmittedOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true
  );
  const [isStudentsPreviewOpen, setIsStudentsPreviewOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true
  );

  useEffect(() => {
    let active = true;

    async function fetchDashboardData() {
      setLoading(true);

      // 1. Cargar datos del curso
      try {
        const courseData = await getCourseById(courseId);
        if (active) setCourse(courseData);
      } catch (err) {
        console.warn("Aviso API Curso:", err.message);
      }

      // 2. Cargar alumnos del curso
      let loadedStudents = [];
      try {
        setLoadingStudents(true);
        const data = await getStudentsByCourse(courseId);
        loadedStudents = Array.isArray(data) ? data : [];
        if (active) setStudents(loadedStudents);
      } catch (err) {
        console.warn("Aviso API Alumnos:", err.message);
      } finally {
        if (active) setLoadingStudents(false);
      }

      // 3. Cargar última clase de forma independiente
      try {
        const claseData = await getUltimaClase(courseId);
        if (active) setUltimaClase(claseData);
      } catch (err) {
        console.warn("Aviso API Clases:", err.message);
      }

      // 4. Cargar asistencia del curso de forma resiliente y acumular historial por alumno (#361)
      let attPerc = null;
      let attList = [];
      const attendanceRecordsByStudent = {};

      try {
        const classes = await getClasesByCursoMateria(courseId).catch(() => []);
        const records = [];

        for (const currentClass of classes) {
          const attendance = await getAttendance(currentClass.id).catch(() => ({}));
          for (const [stId, rec] of Object.entries(attendance)) {
            if (!attendanceRecordsByStudent[stId]) attendanceRecordsByStudent[stId] = [];
            attendanceRecordsByStudent[stId].push({
              ...rec,
              fecha: currentClass.fecha
            });
            records.push(rec);
          }
        }

        // Intentar endpoint de cálculo backend
        const backendPercentages = await getAttendancePercentagesByCourse(courseId).catch(() => null);
        if (Array.isArray(backendPercentages) && backendPercentages.length > 0) {
          attList = backendPercentages;
          const sum = backendPercentages.reduce((acc, curr) => acc + (curr.porcentaje || 0), 0);
          attPerc = Math.round(sum / backendPercentages.length);
        } else {
          attPerc = calculateAttendancePercentage(records);
          attList = loadedStudents.map((st) => {
            const stRecs = attendanceRecordsByStudent[st.id] || [];
            return {
              alumno: { id: st.id, nombre: st.nombre, apellido: st.apellido },
              porcentaje: calculateAttendancePercentage(stRecs) ?? 100
            };
          });
        }

        if (active) {
          setAttendancePercentage(attPerc);
          setAttendanceList(attList);
        }
      } catch (err) {
        console.warn("Aviso cálculo asistencia:", err.message);
      }

      // 5. Cargar calificaciones y calcular promedio académico general (#372)
      let avgList = [];
      const qualitativeGradesByStudent = {};

      try {
        const resumen = await getResumenAcademicoCurso(courseId, loadedStudents.map((st) => st.id));
        if (resumen.evaluations.length > 0 && loadedStudents.length > 0) {
          avgList = resumen.averages.map(({ studentId, average }) => ({ studentId, average }));

          // Recopilar calificaciones cualitativas para bajo rendimiento (#372)
          for (const ev of resumen.evaluations) {
            const calificaciones = resumen.gradesByEvaluation[ev.id] || {};
            for (const st of loadedStudents) {
              const stCal = calificaciones[st.id];
              if (stCal && typeof stCal === "string") {
                if (!qualitativeGradesByStudent[st.id]) qualitativeGradesByStudent[st.id] = [];
                qualitativeGradesByStudent[st.id].push(stCal);
              }
            }
          }

          const courseAvg = calculateCourseAcademicAverage(avgList);
          if (active) {
            setAcademicAverage(courseAvg);
            setStudentAverages(avgList);
          }
        }
      } catch (err) {
        console.warn("Aviso evaluaciones:", err.message);
      }

      // 6. Cargar trabajos no entregados (#329)
      let unsubmitted = [];
      try {
        unsubmitted = await getTrabajosNoEntregadosByCurso(courseId, loadedStudents);
        if (active) setUnsubmittedTasks(unsubmitted);
      } catch (err) {
        console.warn("Aviso trabajos no entregados:", err.message);
      }

      // 7. Detección consolidada de alertas (#337, #361, #372)
      try {
        const currentSettings = await syncCourseAlertSettings(courseId);
        if (active) setAlertSettings(currentSettings);
        const detectedAlerts = detectCourseAlerts({
          students: loadedStudents,
          attendancePercentages: attList,
          attendanceRecordsByStudent,
          studentAverages: avgList,
          qualitativeGradesByStudent,
          trabajosNoEntregados: unsubmitted,
          consecutiveLimit: currentSettings.consecutiveLimit,
          attendanceThreshold: currentSettings.attendanceThreshold,
          gradeThreshold: currentSettings.gradeThreshold
        });
        if (active) setAlerts(detectedAlerts);
      } catch (err) {
        console.warn("Aviso detección de alertas:", err.message);
      }

      if (active) setLoading(false);
    }

    fetchDashboardData();

    return () => {
      active = false;
    };
  }, [courseId, alertRefreshTrigger]);

  function handleStudentEnrolled(newStudent) {
    setStudents((prev) => [newStudent, ...prev]);
    setCourse((prev) =>
      prev
        ? {
            ...prev,
            cantidad_alumnos:
              (prev.cantidad_alumnos !== undefined ? prev.cantidad_alumnos : students.length) + 1
          }
        : prev
    );
  }

  // Marcar trabajo entregado directamente desde la vista del dashboard (#329)
  async function handleMarkDeliveredFromDashboard(tareaId, alumnoId, nuevoEstado) {
    try {
      await saveEntrega({
        tareaId,
        alumnoId,
        estado: nuevoEstado
      });
      // Recalcular lista de no entregados
      const updated = await getTrabajosNoEntregadosByCurso(courseId, students);
      setUnsubmittedTasks(updated);

      // Recalcular alertas
      const updatedAlerts = detectCourseAlerts({
        students,
        attendancePercentages: attendanceList,
        studentAverages,
        trabajosNoEntregados: updated
      });
      setAlerts(updatedAlerts);
    } catch (err) {
      toast.error(`Error al registrar entrega: ${err.message}`);
    }
  }

  if (loading) {
    return (
      <main className="course-detail-page">
        <h1>Cargando resumen del curso...</h1>
      </main>
    );
  }

  if (!course) {
    return (
      <main className="course-detail-page">
        <section className="course-detail-card">
          <header className="course-detail-header">
            <span className="course-detail-kicker">Curso</span>
            <h1>Curso no encontrado</h1>
          </header>
        </section>
      </main>
    );
  }

  const studentCount =
    students.length > 0
      ? students.length
      : course.cantidad_alumnos !== undefined
      ? course.cantidad_alumnos
      : 0;

  return (
    <main className="course-detail-page">
      <section className="course-detail-card">
        {/* Encabezado Compacto del Curso */}
        <header className="course-detail-header">
          <div className="course-detail-header-row">
            <div>
              <span className="course-detail-kicker">
                {course.escuela ? course.escuela.nombre : "Escuela"}
              </span>
              <h1>{course.nombre || course.name}</h1>
            </div>
            <span className="course-detail-student-pill">
              <StudentIcon /> {studentCount} {studentCount === 1 ? "alumno" : "alumnos"}
            </span>
          </div>
          <p className="course-detail-subtitle">
            Resumen visual y métricas integrales de desempeño
          </p>
        </header>

        {/* 1. BANNER COMPACTO DE ALERTAS (#337 HU-31, #361 HU-33, #372 HU-34) */}
        <CourseAlertsSection
          alerts={alerts}
          settings={alertSettings}
          onSettingsChange={(newSettings) => {
            setAlertSettings(newSettings);
            setAlertRefreshTrigger((prev) => prev + 1);
          }}
          onAlertStatusChange={() => {
            setAlertRefreshTrigger((prev) => prev + 1);
          }}
        />

        {/* 2. ACCESOS RÁPIDOS DE GESTIÓN (Grilla 2x2) */}
        <section className="course-detail-management" aria-label="Acciones rápidas">
          <h2>Acciones rápidas</h2>
          <div className="course-management-options">
            <button
              type="button"
              className="course-management-option course-management-option-primary"
              onClick={() => navigate(`/escuelas/${id}/cursos/${courseId}/asistencia`)}
            >
              <span>
                <CheckIcon /> Asistencia
              </span>
              <small>Tomar lista &rarr;</small>
            </button>

            <button
              type="button"
              className="course-management-option"
              onClick={() => navigate(`/escuelas/${id}/cursos/${courseId}/evaluaciones`)}
            >
              <span>
                <CourseIcon /> Notas &amp; Eval
              </span>
              <small>Calificaciones &rarr;</small>
            </button>

            <button
              type="button"
              className="course-management-option"
              onClick={() => navigate(`/escuelas/${id}/cursos/${courseId}/alumnos`)}
            >
              <span>
                <StudentIcon /> Alumnos
              </span>
              <small>Fichas ({studentCount}) &rarr;</small>
            </button>

            <button
              type="button"
              className={`course-management-option ${
                unsubmittedTasks.length > 0 ? "course-management-option-warning" : ""
              }`}
              onClick={() => navigate(`/escuelas/${id}/cursos/${courseId}/tareas`)}
            >
              <span>
                <TaskIcon /> Tareas
              </span>
              <small className={unsubmittedTasks.length > 0 ? "text-warning-hint" : ""}>
                {unsubmittedTasks.length > 0
                  ? `${unsubmittedTasks.length} adeudadas →`
                  : "Crear y revisar →"}
              </small>
            </button>

            <button
              type="button"
              className="course-management-option"
              onClick={() => navigate(`/escuelas/${id}/cursos/${courseId}/horario`)}
            >
              <span>
                <CalendarIcon /> Horario
              </span>
              <small>Días y cursada &rarr;</small>
            </button>

            <button
              type="button"
              className="course-management-option course-management-option-wide"
              onClick={() => navigate(`/escuelas/${id}/cursos/${courseId}/reportes`)}
            >
              <span>
                <ChartBarIcon /> Reportes y Auditoría
              </span>
              <small>Planillas e informe integral</small>
            </button>
          </div>
        </section>

        {/* 3. TARJETAS DE MÉTRICAS DEL CURSO (#337 HU-31) */}
        <CourseMetricsGrid
          attendancePercentage={attendancePercentage}
          academicAverage={academicAverage}
          studentCount={studentCount}
          unsubmittedCount={unsubmittedTasks.length}
          ultimaClase={ultimaClase}
        />

        {/* 4. TRABAJOS NO ENTREGADOS (#329 HU-30) - Colapsable en móvil */}
        {unsubmittedTasks.length > 0 && (
          <section
            className="course-collapsible-section course-pending-tasks-section"
            aria-labelledby="unsubmitted-dashboard-heading"
          >
            <div className="course-collapsible-header">
              <button
                type="button"
                className="course-collapsible-toggle"
                onClick={() => setIsUnsubmittedOpen((prev) => !prev)}
                aria-expanded={isUnsubmittedOpen}
              >
                <h2 id="unsubmitted-dashboard-heading">
                  <CrossIcon /> Trabajos adeudados ({unsubmittedTasks.length})
                </h2>
                <span className="collapsible-chevron">{isUnsubmittedOpen ? "▴" : "Ver ▾"}</span>
              </button>
              <button
                type="button"
                className="last-class-link-action"
                onClick={() => navigate(`/escuelas/${id}/cursos/${courseId}/tareas`)}
              >
                Ver todas &rarr;
              </button>
            </div>
            {isUnsubmittedOpen && (
              <UnsubmittedTasksList
                trabajosNoEntregados={unsubmittedTasks}
                onMarkDelivered={handleMarkDeliveredFromDashboard}
                compact={true}
              />
            )}
          </section>
        )}

        {/* 5. VISTA PREVIA DE ALUMNOS INSCRIPTOS - Colapsable en móvil */}
        <section
          className="course-students-section"
          aria-labelledby="course-students-heading"
        >
          <div className="course-students-header">
            <button
              type="button"
              className="course-collapsible-toggle"
              onClick={() => setIsStudentsPreviewOpen((prev) => !prev)}
              aria-expanded={isStudentsPreviewOpen}
            >
              <h2 id="course-students-heading">
                <StudentIcon /> Alumnos ({studentCount})
              </h2>
              <span className="collapsible-chevron">{isStudentsPreviewOpen ? "▴" : "Ver ▾"}</span>
            </button>
            <div className="course-students-actions">
              <button
                type="button"
                className="btn-enroll-inline"
                onClick={() => setIsEnrollModalOpen(true)}
              >
                <PlusIcon /> Inscribir
              </button>
              {students.length > 0 && (
                <button
                  type="button"
                  className="course-students-link-action"
                  onClick={() => navigate(`/escuelas/${id}/cursos/${courseId}/alumnos`)}
                >
                  Ver todos &rarr;
                </button>
              )}
            </div>
          </div>

          {isStudentsPreviewOpen && (
            <>
              {loadingStudents ? (
                <p className="last-class-hint">Cargando alumnos del curso...</p>
              ) : students.length === 0 ? (
                <div className="last-class-empty-box">
                  <p>No hay alumnos inscriptos en este curso todavía.</p>
                  <button
                    type="button"
                    className="btn-create-first-class"
                    onClick={() => setIsEnrollModalOpen(true)}
                  >
                    <PlusIcon /> Inscribir primer alumno
                  </button>
                </div>
              ) : (
                <div className="course-students-preview-list">
                  {students.slice(0, 5).map((student) => {
                    const fullName =
                      `${student.nombre || ""} ${student.apellido || ""}`.trim() ||
                      student.name ||
                      "Alumno";
                    const dni = student.identificacion || student.dni || "Sin DNI";
                    return (
                      <div
                        key={student.id}
                        className="course-student-preview-item"
                        onClick={() =>
                          navigate(
                            `/escuelas/${id}/cursos/${courseId}/alumnos/${student.id}`
                          )
                        }
                      >
                        <div>
                          <h4>{fullName}</h4>
                          <p>DNI: {dni} · Estado: {student.estado || "REGULAR"}</p>
                        </div>
                        <span className="course-student-arrow">&rarr;</span>
                      </div>
                    );
                  })}
                  {students.length > 5 && (
                    <button
                      type="button"
                      className="last-class-link-action"
                      style={{ alignSelf: "flex-start", marginTop: "6px" }}
                      onClick={() =>
                        navigate(`/escuelas/${id}/cursos/${courseId}/alumnos`)
                      }
                    >
                      Ver los {students.length - 5} alumnos restantes &rarr;
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </section>

      <CreateStudentModal
        isOpen={isEnrollModalOpen}
        onClose={() => setIsEnrollModalOpen(false)}
        cursoId={courseId}
        cursoNombre={course?.nombre || course?.name}
        onStudentEnrolled={handleStudentEnrolled}
      />
    </main>
  );
}

export default CourseDetail;
