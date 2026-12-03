import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { coursesData } from "@/modules/cursos";
import { getCourseById } from "@/modules/cursos/services/courseService";
import { studentsData } from "@/modules/alumnos";
import { getStudentsByCourse } from "@/modules/alumnos/services/studentService";
import { CheckIcon, CrossIcon } from "@/shared/components/Icon";
import CreateClassModal from "../components/CreateClassModal";
import { getClasesByCursoMateria, saveObservacionClase } from "../services/clasesService";
import {
  ATTENDANCE_STATES,
  calculateAttendancePercentage,
  getAttendance,
  isStudentAtOrBelowRiskLimit,
  saveAttendance,
  buildClassRecords
} from "../services/attendanceService";
import {
  getPeriodMonthCount,
  suggestPeriodEndDate,
  suggestPeriodName
} from "../utils/attendancePeriod";
import "../styles/Attendance.css";

const DEFAULT_RISK_LIMIT = 75;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatDate(date) {
  if (!date) return "-";
  const parts = String(date).split("T")[0].split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : date;
}

function createDefaultRecords(students) {
  return students.reduce((result, student) => {
    result[student.id] = {
      alumnoId: String(student.id),
      estado: ATTENDANCE_STATES.PRESENTE,
      observacion: ""
    };
    return result;
  }, {});
}

function getAttendanceStateLabel(state) {
  const labels = {
    [ATTENDANCE_STATES.PRESENTE]: "Presente",
    [ATTENDANCE_STATES.AUSENTE]: "Ausente",
    [ATTENDANCE_STATES.MEDIA_FALTA]: "Media falta",
    [ATTENDANCE_STATES.AUSENTE_CON_CERTIFICADO]: "Ausente justificada",
  };
  return labels[state] || "Sin registrar";
}

function normalizeStudent(student) {
  const fullName = [student.nombre, student.apellido].filter(Boolean).join(" ");

  return {
    ...student,
    id: student.id ?? student.alumnoId,
    name: student.name || fullName || student.nombreCompleto || "Alumno sin nombre",
    dni: student.dni || student.identificacion || ""
  };
}

function Attendance() {
  const { courseId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const [course, setCourse] = useState(() => 
    coursesData.find((item) => String(item.id) === String(courseId)) || null
  );

  const [isCreateClassOpen, setIsCreateClassOpen] = useState(() => Boolean(location.state?.openCreateClassModal));
  const [courseStudents, setCourseStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentsError, setStudentsError] = useState("");
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [classesLoading, setClassesLoading] = useState(true);
  const [classesError, setClassesError] = useState("");
  const [attendanceByClass, setAttendanceByClass] = useState({});
  const [attendanceProgressByClass, setAttendanceProgressByClass] = useState({});
  const attendanceRequestsRef = useRef(new Map());
  const [activeStudentIndex, setActiveStudentIndex] = useState(0);
  const [isAttendanceReview, setIsAttendanceReview] = useState(false);
  const [periodStartDate, setPeriodStartDate] = useState("");
  const [periodEndDate, setPeriodEndDate] = useState("");
  const [periodRegime, setPeriodRegime] = useState("");
  const [customPeriodMonths, setCustomPeriodMonths] = useState("");
  const [periodName, setPeriodName] = useState("");
  const [periodAttendanceLoading, setPeriodAttendanceLoading] = useState(false);
  const [periodAttendanceError, setPeriodAttendanceError] = useState("");
  const periodRequestSequenceRef = useRef(0);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [riskLimit, setRiskLimit] = useState(() => {
    try {
      return Number(localStorage.getItem(`softac_risk_limit_${courseId}`)) || DEFAULT_RISK_LIMIT;
    } catch {
      return DEFAULT_RISK_LIMIT;
    }
  });
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");
  const [notesMessage, setNotesMessage] = useState("");

  const ensureAttendanceLoaded = useCallback((classId) => {
    const classKey = String(classId);
    if (attendanceByClass[classKey]) {
      return Promise.resolve({
        records: attendanceByClass[classKey],
        completedIds: attendanceProgressByClass[classKey] || []
      });
    }
    if (attendanceRequestsRef.current.has(String(classId))) {
      return attendanceRequestsRef.current.get(String(classId));
    }

    const request = getAttendance(classId).then((records) => {
      const validStudentIds = new Set(courseStudents.map((student) => String(student.id)));
      const filteredRecords = Object.fromEntries(
        Object.entries(records || {}).filter(([id]) => validStudentIds.has(String(id)))
      );
      const completedIds = Object.keys(filteredRecords);
      setAttendanceByClass((current) => ({
        ...current,
        [classId]: { ...createDefaultRecords(courseStudents), ...filteredRecords }
      }));
      setAttendanceProgressByClass((current) => ({ ...current, [classId]: completedIds }));
      return { records: filteredRecords, completedIds };
    }).finally(() => {
      attendanceRequestsRef.current.delete(String(classId));
    });

    attendanceRequestsRef.current.set(String(classId), request);
    return request;
  }, [attendanceByClass, attendanceProgressByClass, courseStudents]);

  async function loadPeriodAttendance(startDate, endDate) {
    setPeriodAttendanceError("");
    const sequence = ++periodRequestSequenceRef.current;
    if (!startDate || !endDate || startDate > endDate) {
      setPeriodAttendanceLoading(false);
      return;
    }

    const matchingClasses = classes.filter((item) => {
      const date = String(item.fecha || "").slice(0, 10);
      const status = String(item.estado || "DICTADA").toUpperCase();
      return date >= startDate && date <= endDate && !["SUSPENDIDA", "FERIADO"].includes(status);
    });
    setPeriodAttendanceLoading(true);
    try {
      await Promise.all(matchingClasses.map((item) => ensureAttendanceLoaded(item.id)));
    } catch (error) {
      if (sequence === periodRequestSequenceRef.current) {
        setPeriodAttendanceError(error.message || "No se pudo cargar la asistencia del período.");
      }
    } finally {
      if (sequence === periodRequestSequenceRef.current) setPeriodAttendanceLoading(false);
    }
  }

  function updateSuggestedPeriod(nextRegime, nextStartDate, nextCustomMonths = customPeriodMonths) {
    const months = getPeriodMonthCount(nextRegime, nextCustomMonths);
    const suggestedEndDate = months ? suggestPeriodEndDate(nextStartDate, months) : "";
    const suggestedName = months ? suggestPeriodName(nextStartDate, nextRegime, months) : "";
    setPeriodRegime(nextRegime);
    setPeriodStartDate(nextStartDate);
    setPeriodEndDate(suggestedEndDate);
    setPeriodName(suggestedName);
    loadPeriodAttendance(nextStartDate, suggestedEndDate);
  }

  function handlePeriodEndDateChange(value) {
    setPeriodEndDate(value);
    loadPeriodAttendance(periodStartDate, value);
  }

  useEffect(() => {
    if (!location.state?.openCreateClassModal) return;
    navigate(location.pathname, {
      replace: true,
      state: { ...location.state, openCreateClassModal: false },
    });
  }, [location.pathname, location.state, navigate]);

  // Cargar datos del curso desde la API con fallback local
  useEffect(() => {
    let isMounted = true;
    getCourseById(courseId)
      .then((data) => {
        if (isMounted && data) setCourse(data);
      })
      .catch(() => {});
    return () => { isMounted = false; };
  }, [courseId]);

  useEffect(() => {
    let isMounted = true;

    async function loadStudents() {
      setStudentsLoading(true);
      setStudentsError("");

      // Un curso real (id UUID) solo muestra alumnos reales: si se mezclaran los
      // alumnos de prueba, su asistencia se enviaría al servidor y fallaría.
      const isRealCourse = UUID_PATTERN.test(String(courseId));

      try {
        const data = await getStudentsByCourse(courseId);
        if (!isMounted) return;

        const apiStudents = Array.isArray(data) ? data.map(normalizeStudent) : [];
        if (apiStudents.length > 0 || isRealCourse) {
          setCourseStudents(apiStudents);
          if (apiStudents.length === 0) {
            setStudentsError("No hay alumnos inscriptos en este curso. Inscribilos desde la sección Alumnos.");
          }
          return;
        }

        throw new Error("La API no devolvió alumnos para este curso de prueba.");
      } catch {
        if (!isMounted) return;

        if (isRealCourse) {
          setCourseStudents([]);
          setStudentsError("No se pudieron cargar los alumnos del curso. Verificá que el servidor esté funcionando.");
          return;
        }

        const localStudents = studentsData.filter(
          (student) => String(student.courseId) === String(courseId) || student.courseId === Number(courseId)
        );
        const fallbackStudents = localStudents.length > 0
          ? localStudents
          : studentsData.filter((student) => student.courseId === 1);

        setCourseStudents(fallbackStudents);
        setStudentsError("Alumnos de prueba cargados localmente porque la API no está disponible.");
      } finally {
        if (isMounted) setStudentsLoading(false);
      }
    }

    loadStudents();
    return () => { isMounted = false; };
  }, [courseId]);

  const selectedClass = classes.find((item) => String(item.id) === String(selectedClassId));
  // Solo los alumnos visibles: así nunca se envían registros viejos de la caché local.
  const currentRecords = buildClassRecords(courseStudents, attendanceByClass[selectedClassId] || {});
  const courseStudentIdSet = new Set(courseStudents.map((student) => String(student.id)));
  const completedStudentIdSet = new Set(
    (attendanceProgressByClass[selectedClassId] || [])
      .map(String)
      .filter((studentId) => courseStudentIdSet.has(studentId))
  );
  const allStudentsCompleted = courseStudents.length > 0 && courseStudents.every(
    (student) => completedStudentIdSet.has(String(student.id))
  );
  const activeStudent = courseStudents[activeStudentIndex] || null;
  const periodRangeValid = Boolean(
    periodStartDate && periodEndDate && periodStartDate <= periodEndDate
  );
  const classesInPeriod = useMemo(() => {
    if (!periodRangeValid) return [];
    return classes.filter((item) => {
      const classDate = String(item.fecha || "").slice(0, 10);
      const classState = String(item.estado || "DICTADA").toUpperCase();
      return classDate >= periodStartDate && classDate <= periodEndDate &&
        !["SUSPENDIDA", "FERIADO"].includes(classState);
    });
  }, [classes, periodEndDate, periodRangeValid, periodStartDate]);

  const studentPeriodRecords = useMemo(() => {
    return courseStudents.reduce((result, student) => {
      const studentId = String(student.id);
      result[studentId] = classesInPeriod.flatMap((classItem) => {
        const recordedIds = attendanceProgressByClass[classItem.id] || [];
        if (!recordedIds.map(String).includes(studentId)) return [];
        const records = attendanceByClass[classItem.id] || {};
        const record = records[studentId] || records[student.id];
        return record ? [record] : [];
      });
      return result;
    }, {});
  }, [attendanceByClass, attendanceProgressByClass, classesInPeriod, courseStudents]);

  const studentPeriodPercentages = useMemo(() => {
    return courseStudents.reduce((result, student) => {
      const studentId = String(student.id);
      result[studentId] = calculateAttendancePercentage(studentPeriodRecords[studentId] || []);
      return result;
    }, {});
  }, [courseStudents, studentPeriodRecords]);

  const studentsAtRisk = periodRangeValid
    ? courseStudents.filter((student) =>
        isStudentAtOrBelowRiskLimit(studentPeriodRecords[String(student.id)] || [], riskLimit)
      )
    : [];
  const studentsWithPeriodRecords = courseStudents.filter(
    (student) => studentPeriodPercentages[String(student.id)] !== null
  ).length;

  useEffect(() => {
    let isMounted = true;

    async function loadClasses() {
      setClassesLoading(true);
      setClassesError("");
      try {
        const data = await getClasesByCursoMateria(courseId);
        if (!isMounted) return;
        setClasses(data);
        setSelectedClassId((current) => current || String(data[0]?.id || ""));
      } catch (error) {
        if (isMounted) setClassesError(error.message || "No se pudieron cargar las clases.");
      } finally {
        if (isMounted) setClassesLoading(false);
      }
    }

    loadClasses();
    return () => { isMounted = false; };
  }, [courseId]);

  useEffect(() => {
    if (!selectedClassId || studentsLoading || attendanceByClass[selectedClassId]) return;
    let isMounted = true;

    async function loadAttendance() {
      setAttendanceLoading(true);
      setAttendanceError("");
      try {
        const { completedIds } = await ensureAttendanceLoaded(selectedClassId);
        if (!isMounted) return;
        const firstPendingIndex = courseStudents.findIndex(
          (student) => !completedIds.includes(String(student.id))
        );
        setActiveStudentIndex(firstPendingIndex >= 0 ? firstPendingIndex : 0);
        setIsAttendanceReview(courseStudents.length > 0 && firstPendingIndex === -1);
      } catch (error) {
        if (isMounted) setAttendanceError(error.message || "No se pudo cargar la asistencia.");
      } finally {
        if (isMounted) setAttendanceLoading(false);
      }
    }

    loadAttendance();
    return () => { isMounted = false; };
  }, [selectedClassId, courseStudents, attendanceByClass, studentsLoading, ensureAttendanceLoaded]);

  function updateStudentState(studentId, estado) {
    setSaveMessage("");
    const validStudentIds = new Set(courseStudents.map((student) => String(student.id)));
    const nextCompletedIds = [...new Set([...completedStudentIdSet, String(studentId)])]
      .filter((id) => validStudentIds.has(id));
    setAttendanceByClass((current) => ({
      ...current,
      [selectedClassId]: {
        ...(current[selectedClassId] || createDefaultRecords(courseStudents)),
        [studentId]: {
          ...(current[selectedClassId]?.[studentId] || { alumnoId: String(studentId) }),
          alumnoId: String(studentId),
          estado
        }
      }
    }));
    setAttendanceProgressByClass((current) => ({
      ...current,
      [selectedClassId]: nextCompletedIds,
    }));

    const currentIndex = courseStudents.findIndex((student) => String(student.id) === String(studentId));
    const nextPendingIndex = courseStudents.findIndex(
      (student, index) => index > currentIndex && !nextCompletedIds.includes(String(student.id))
    );
    if (nextPendingIndex >= 0) {
      setActiveStudentIndex(nextPendingIndex);
    } else if (nextCompletedIds.length >= courseStudents.length) {
      setIsAttendanceReview(true);
    } else {
      const firstPendingIndex = courseStudents.findIndex(
        (student) => !nextCompletedIds.includes(String(student.id))
      );
      setActiveStudentIndex(firstPendingIndex >= 0 ? firstPendingIndex : 0);
    }
  }

  async function handleSaveAttendance() {
    if (!selectedClassId || isSaving) return;
    setIsSaving(true);
    setSaveMessage("");
    const result = await saveAttendance(selectedClassId, currentRecords);
    setIsSaving(false);
    setSaveMessage(result.synced
      ? "Asistencia guardada correctamente en el servidor."
      : result.error
        ? `No se pudo guardar la asistencia: ${result.error}`
        : "Asistencia guardada localmente (modo offline).");
  }

  function handleClassCreated(newClass) {
    setClasses((current) => [newClass, ...current]);
    setSelectedClassId(String(newClass.id));
    setNotesDraft(newClass.observaciones || "");
    setIsEditingNotes(false);
    setAttendanceByClass((current) => ({
      ...current,
      [newClass.id]: createDefaultRecords(courseStudents)
    }));
    setAttendanceProgressByClass((current) => ({ ...current, [newClass.id]: [] }));
    setActiveStudentIndex(0);
    setIsAttendanceReview(false);
    setIsCreateClassOpen(false);
    setSaveMessage("Clase registrada correctamente.");
  }

  function handleAttendanceClassChange(nextClassId) {
    setSelectedClassId(nextClassId);
    setSaveMessage("");
    const completedIds = new Set((attendanceProgressByClass[nextClassId] || []).map(String));
    const firstPendingIndex = courseStudents.findIndex(
      (student) => !completedIds.has(String(student.id))
    );
    setActiveStudentIndex(firstPendingIndex >= 0 ? firstPendingIndex : 0);
    setIsAttendanceReview(courseStudents.length > 0 && firstPendingIndex === -1);
  }

  function reviewStudent(index) {
    setActiveStudentIndex(index);
    setIsAttendanceReview(false);
  }

  function handleRiskLimitChange(event) {
    const value = Math.min(100, Math.max(0, Number(event.target.value)));
    setRiskLimit(value);
    try {
      localStorage.setItem(`softac_risk_limit_${courseId}`, String(value));
    } catch {
      // La configuración sigue activa durante esta sesión.
    }
  }

  async function handleSaveNotes() {
    if (!selectedClass) return;
    await saveObservacionClase(selectedClass.id, notesDraft.trim());
    setClasses((current) => current.map((item) => (
      item.id === selectedClass.id ? { ...item, observaciones: notesDraft.trim() } : item
    )));
    setIsEditingNotes(false);
    setNotesMessage("Observaciones guardadas en el servidor.");
  }

  return (
    <main className="attendance-page">
      <section className="attendance-card">
        <header className="attendance-header">
          <span className="attendance-kicker">Asistencia</span>
          <h1>{course?.nombre || course?.name || "Curso"}</h1>
          <h2>Registro de asistencia</h2>
          <p className="attendance-summary">{courseStudents.length} alumnos</p>
        </header>

        <section className="attendance-top-actions" aria-label="Gestión de clases">
          <div className="class-current-badge">
            <small>Clase actual</small>
            <span>
              {selectedClass
                ? `${formatDate(selectedClass.fecha)} · ${selectedClass.tema || "Sin tema"}`
                : "Todavía no seleccionaste una clase"}
            </span>
          </div>
          <label className="attendance-class-selector" htmlFor="attendance-class">
            <span>Clase</span>
            <select
              id="attendance-class"
              className="attendance-class-select"
              value={selectedClassId}
              onChange={(event) => handleAttendanceClassChange(event.target.value)}
              disabled={classesLoading || classes.length === 0}
            >
              {classes.length === 0 && <option value="">No hay clases registradas</option>}
              {classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {formatDate(item.fecha)} · {item.tema || "Sin tema"}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn-new-class" onClick={() => setIsCreateClassOpen(true)}>
            + Registrar clase
          </button>
        </section>

        {classesLoading && <p className="attendance-feedback" role="status">Cargando clases...</p>}
        {classesError && <p className="attendance-feedback attendance-feedback-error" role="alert">{classesError}</p>}
        {!classesLoading && !classesError && classes.length === 0 && (
          <p className="attendance-feedback">No hay clases registradas. Creá una clase para comenzar.</p>
        )}

        {selectedClass && (
          <>
            {attendanceLoading && <p className="attendance-feedback" role="status">Cargando asistencia...</p>}
            {attendanceError && <p className="attendance-feedback attendance-feedback-error" role="alert">{attendanceError}</p>}
            {studentsLoading && <p className="attendance-feedback" role="status">Cargando alumnos...</p>}
            {studentsError && <p className="attendance-feedback" role="status">{studentsError}</p>}

            {courseStudents.length === 0 && !studentsLoading ? (
              <p className="attendance-feedback">No hay alumnos para este curso.</p>
            ) : !studentsLoading && !attendanceLoading && courseStudents.length > 0 && (
              <>
                {!isAttendanceReview ? (
                  <section className="attendance-taking" aria-label="Registro secuencial de asistencia">
                    <div className="attendance-step-progress" aria-live="polite">
                      <strong>Alumno {Math.min(activeStudentIndex + 1, courseStudents.length)} de {courseStudents.length}</strong>
                      <span>{completedStudentIdSet.size} de {courseStudents.length} registrados</span>
                      <progress value={completedStudentIdSet.size} max={courseStudents.length} aria-label="Progreso de asistencia" />
                    </div>

                    {activeStudent && (() => {
                      const studentId = String(activeStudent.id);
                      const record = currentRecords[studentId] || { estado: ATTENDANCE_STATES.PRESENTE };
                      const hasRecordedState = completedStudentIdSet.has(studentId);
                      return (
                        <article className="attendance-current-student" key={studentId}>
                          <p className="attendance-current-student-label">Registrá el estado de</p>
                          <h3>{activeStudent.name}</h3>
                          {activeStudent.dni && <p className="attendance-current-student-dni">DNI: {activeStudent.dni}</p>}
                          <div className="attendance-controls attendance-current-controls" aria-label={`Estado de ${activeStudent.name}`}>
                            <button type="button" className={`present-button ${hasRecordedState && record.estado === ATTENDANCE_STATES.PRESENTE ? "is-selected" : ""}`} onClick={() => updateStudentState(studentId, ATTENDANCE_STATES.PRESENTE)}>
                              <CheckIcon /> Presente
                            </button>
                            <button type="button" className={`absent-button ${hasRecordedState && record.estado === ATTENDANCE_STATES.AUSENTE ? "is-selected" : ""}`} onClick={() => updateStudentState(studentId, ATTENDANCE_STATES.AUSENTE)}>
                              <CrossIcon /> Ausente
                            </button>
                            <button type="button" className={`half-absence-button ${hasRecordedState && record.estado === ATTENDANCE_STATES.MEDIA_FALTA ? "is-selected" : ""}`} onClick={() => updateStudentState(studentId, ATTENDANCE_STATES.MEDIA_FALTA)}>
                              ½ Media falta
                            </button>
                            <button type="button" className={`justified-button ${hasRecordedState && record.estado === ATTENDANCE_STATES.AUSENTE_CON_CERTIFICADO ? "is-selected" : ""}`} onClick={() => updateStudentState(studentId, ATTENDANCE_STATES.AUSENTE_CON_CERTIFICADO)}>
                              Justificada
                            </button>
                          </div>
                          {activeStudentIndex > 0 && (
                            <button type="button" className="attendance-previous-student" onClick={() => setActiveStudentIndex((index) => Math.max(0, index - 1))}>
                              ← Alumno anterior
                            </button>
                          )}
                        </article>
                      );
                    })()}
                  </section>
                ) : (
                  <>
                    <section className="attendance-review" aria-labelledby="attendance-review-title">
                      <header>
                        <h3 id="attendance-review-title">Revisá la asistencia</h3>
                        <p>Confirmá los estados de todos los alumnos antes de guardar.</p>
                      </header>
                      <ul className="attendance-review-list">
                        {courseStudents.map((student, index) => {
                          const record = currentRecords[String(student.id)] || { estado: ATTENDANCE_STATES.PRESENTE };
                          const studentId = String(student.id);
                          const percentage = studentPeriodPercentages[studentId];
                          const hasPeriod = periodRangeValid;
                          const hasPeriodData = percentage !== null;
                          const atRisk = hasPeriodData && percentage <= riskLimit;
                          return (
                            <li key={student.id}>
                              <div>
                                <strong>{student.name}</strong>
                                <span>{getAttendanceStateLabel(record.estado)}</span>
                                <span className="attendance-student-risk-meta">
                                  {periodAttendanceLoading && hasPeriod
                                    ? "Calculando período…"
                                    : !hasPeriod
                                      ? "Elegí un período para calcular"
                                      : !hasPeriodData
                                        ? "Sin asistencias registradas en el período"
                                        : `${percentage}% de asistencia · ${atRisk ? "En riesgo" : "Sin riesgo"}`}
                                </span>
                              </div>
                              <button type="button" onClick={() => reviewStudent(index)}>Cambiar</button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>

                    <section className="attendance-class-notes" aria-labelledby="class-notes-title">
                      <div className="class-notes-header">
                        <h3 id="class-notes-title" className="class-notes-title">Observaciones de la clase</h3>
                        {!isEditingNotes && (
                          <button type="button" className="btn-edit-note" onClick={() => { setNotesDraft(selectedClass.observaciones || ""); setIsEditingNotes(true); }}>
                            Editar
                          </button>
                        )}
                      </div>
                      {isEditingNotes ? (
                        <div className="class-notes-form">
                          <textarea className="class-notes-textarea" value={notesDraft} onChange={(event) => setNotesDraft(event.target.value)} aria-label="Observaciones de la clase" />
                          <div className="class-notes-actions">
                            <button type="button" className="btn-cancel-note" onClick={() => setIsEditingNotes(false)}>Cancelar</button>
                            <button type="button" className="btn-save-note" onClick={handleSaveNotes}>Guardar</button>
                          </div>
                        </div>
                      ) : (
                        <p className={selectedClass.observaciones ? "class-note-content" : "class-note-empty"}>
                          {selectedClass.observaciones || "Sin observaciones registradas."}
                        </p>
                      )}
                      {notesMessage && <small className="attendance-inline-message" role="status">{notesMessage}</small>}
                    </section>

                    <section className="attendance-period-settings" aria-labelledby="attendance-period-title">
                      <h3 id="attendance-period-title">Asistencia por período académico</h3>
                      <p>El porcentaje se calcula individualmente con las asistencias registradas dentro del rango elegido.</p>
                      <div className="attendance-period-fields">
                        <label htmlFor="attendance-period-regime">
                          Tipo de período
                          <select
                            id="attendance-period-regime"
                            value={periodRegime}
                            onChange={(event) => updateSuggestedPeriod(event.target.value, periodStartDate)}
                          >
                            <option value="">Seleccioná un régimen</option>
                            <option value="ANUAL">Anual (12 meses)</option>
                            <option value="SEMESTRAL">Semestral (6 meses)</option>
                            <option value="CUATRIMESTRAL">Cuatrimestral (4 meses)</option>
                            <option value="TRIMESTRAL">Trimestral (3 meses)</option>
                            <option value="BIMESTRAL">Bimestral (2 meses)</option>
                            <option value="PERSONALIZADO">Personalizado</option>
                          </select>
                        </label>
                        {periodRegime === "PERSONALIZADO" && (
                          <label htmlFor="attendance-period-months">
                            Cantidad de meses
                            <input
                              id="attendance-period-months"
                              type="number"
                              min="1"
                              step="1"
                              value={customPeriodMonths}
                              onChange={(event) => {
                                setCustomPeriodMonths(event.target.value);
                                updateSuggestedPeriod(periodRegime, periodStartDate, event.target.value);
                              }}
                            />
                          </label>
                        )}
                        <label htmlFor="attendance-period-start">
                          Fecha de inicio
                          <input
                            id="attendance-period-start"
                            type="date"
                            value={periodStartDate}
                            onChange={(event) => updateSuggestedPeriod(periodRegime, event.target.value)}
                          />
                        </label>
                        <label htmlFor="attendance-period-end">
                          Fecha de fin (editable)
                          <input id="attendance-period-end" type="date" value={periodEndDate} onChange={(event) => handlePeriodEndDateChange(event.target.value)} />
                        </label>
                        <label htmlFor="attendance-period-name">
                          Nombre del período (editable)
                          <input
                            id="attendance-period-name"
                            type="text"
                            value={periodName}
                            onChange={(event) => setPeriodName(event.target.value)}
                            placeholder="Ej.: 1.º Cuatrimestre 2026"
                          />
                        </label>
                      </div>
                      <small className="attendance-period-hint">El nombre sugerido toma marzo como inicio del ciclo académico. La fecha de fin puede ajustarse manualmente.</small>
                      {periodStartDate && periodEndDate && periodStartDate > periodEndDate && (
                        <p className="attendance-period-error" role="alert">La fecha de inicio no puede ser posterior a la fecha de fin.</p>
                      )}
                      {periodAttendanceLoading && <p role="status">Cargando asistencias del período…</p>}
                      {periodAttendanceError && <p className="attendance-period-error" role="alert">{periodAttendanceError}</p>}
                      {periodRangeValid && !periodAttendanceLoading && (
                        <p className="attendance-period-counts">
                          {classesInPeriod.length} {classesInPeriod.length === 1 ? "clase" : "clases"} en el rango · {studentsWithPeriodRecords} alumnos con datos · {studentsAtRisk.length} en riesgo
                        </p>
                      )}
                      <div className="risk-settings">
                        <label htmlFor="risk-limit">Mínimo de asistencia para no estar en riesgo (%)</label>
                        <input id="risk-limit" type="number" min="0" max="100" value={riskLimit} onChange={handleRiskLimitChange} />
                      </div>
                      <small>Para no estar en riesgo, cada alumno debe superar este porcentaje. Si queda igual o por debajo, está en riesgo.</small>
                    </section>

                    <div className="attendance-save-actions">
                      <button type="button" className="btn-save-attendance" onClick={handleSaveAttendance} disabled={isSaving || attendanceLoading || !allStudentsCompleted}>
                        {isSaving ? "Guardando..." : "Guardar asistencia"}
                      </button>
                      {saveMessage && <p role="status">{saveMessage}</p>}
                    </div>
                  </>
                )}
              </>
            )}
          </>
        )}
      </section>

      <CreateClassModal
        isOpen={isCreateClassOpen}
        onClose={() => setIsCreateClassOpen(false)}
        cursoId={courseId}
        cursoNombre={course?.nombre || course?.name}
        onClassCreated={handleClassCreated}
      />
    </main>
  );
}

export default Attendance;
