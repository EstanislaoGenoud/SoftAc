import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { getCourseById } from "@/modules/cursos";
import { CalendarIcon, CheckIcon, PlusIcon, TrashIcon } from "@/shared/components/Icon";
import {
  createHorario,
  getAllTeacherSchedules,
  resolveCourseHorarioContext,
} from "../services/horarioService";
import {
  ALLOWED_DAYS,
  getDayLabel,
  validateScheduleBlocks,
} from "../utils/horarioValidation";
import "../styles/CourseSchedule.css";

function createEmptyBlock() {
  return {
    diaSemana: "LUNES",
    horaInicio: "08:00",
    horaFin: "09:00",
  };
}

function CourseSchedule() {
  const { courseId } = useParams();

  const [course, setCourse] = useState(null);
  const [cursoMateriaId, setCursoMateriaId] = useState(null);
  const [materiaNombre, setMateriaNombre] = useState("");
  const [existingCourseSchedules, setExistingCourseSchedules] = useState([]);
  const [allTeacherSchedules, setAllTeacherSchedules] = useState([]);
  const [teacherSchedulesError, setTeacherSchedulesError] = useState("");

  const [blocks, setBlocks] = useState([createEmptyBlock()]);
  const [blockErrors, setBlockErrors] = useState([]);
  const [formError, setFormError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    let active = true;

    async function loadScheduleData() {
      setLoading(true);
      setLoadError("");
      try {
        const [courseData, context, teacherSchedules] = await Promise.all([
          getCourseById(courseId),
          resolveCourseHorarioContext(courseId),
          getAllTeacherSchedules().catch((error) => ({ error })),
        ]);

        if (!active) return;
        setCourse(courseData);
        setCursoMateriaId(context.cursoMateriaId);
        setMateriaNombre(context.materiaNombre || "");
        if (teacherSchedules?.error) {
          setTeacherSchedulesError(
            `${teacherSchedules.error.message || "No se pudieron cargar todos los horarios."} No se habilitó el guardado para evitar superposiciones.`
          );
        } else {
          setAllTeacherSchedules(teacherSchedules);
          const courseSchedules = teacherSchedules.filter(
            (schedule) => schedule.cursoId === courseId
          );
          setExistingCourseSchedules(courseSchedules);
        }
      } catch (err) {
        if (active) setLoadError(err.message || "No se pudo cargar la información del curso.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadScheduleData();
    return () => {
      active = false;
    };
  }, [courseId]);

  function handleBlockChange(index, field, value) {
    setBlocks((prev) =>
      prev.map((block, i) => (i === index ? { ...block, [field]: value } : block))
    );
    setBlockErrors((prev) => prev.map((err, i) => (i === index ? null : err)));
    setFormError("");
    setSuccessMsg("");
  }

  function handleAddBlock() {
    setBlocks((prev) => [...prev, createEmptyBlock()]);
    setBlockErrors((prev) => [...prev, null]);
    setFormError("");
    setSuccessMsg("");
  }

  function handleRemoveBlock(index) {
    if (blocks.length <= 1) return;
    setBlocks((prev) => prev.filter((_, i) => i !== index));
    setBlockErrors((prev) => prev.filter((_, i) => i !== index));
    setFormError("");
    setSuccessMsg("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current || isSubmitting) return;

    setFormError("");
    setSuccessMsg("");

    if (teacherSchedulesError) {
      setFormError(teacherSchedulesError);
      return;
    }

    if (!cursoMateriaId) {
      setFormError(
        "No pudimos identificar la materia asociada a este curso. Si es un curso anterior sin clases cargadas, registrá primero una clase o creá el curso con su materia."
      );
      return;
    }

    const courseName = course?.nombre || course?.name || "este curso";
    // Combinamos horarios de otros cursos + horarios ya cargados de este curso
    const existingForValidation = [
      ...allTeacherSchedules,
      ...existingCourseSchedules
        .filter((h) => !allTeacherSchedules.some((t) => t.id === h.id))
        .map((h) => ({
          ...h,
          cursoNombre: courseName,
          materiaNombre,
        })),
    ];

    const validation = validateScheduleBlocks(blocks, existingForValidation, {
      cursoNombre: courseName,
      materiaNombre,
    });

    if (!validation.isValid) {
      setBlockErrors(validation.blockErrors);
      setFormError(validation.formError);
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    const createdList = [];
    try {
      for (const block of blocks) {
        const created = await createHorario({
          cursoMateriaId,
          diaSemana: block.diaSemana,
          horaInicio: block.horaInicio,
          horaFin: block.horaFin,
        });
        createdList.push({
          ...created,
          cursoId: courseId,
          cursoNombre: courseName,
          materiaNombre,
        });
      }

      setExistingCourseSchedules((prev) => [...prev, ...createdList]);
      setAllTeacherSchedules((prev) => [...prev, ...createdList]);
      setBlocks([createEmptyBlock()]);
      setBlockErrors([]);
      setSuccessMsg(
        createdList.length === 1
          ? "Horario registrado correctamente."
          : `Se registraron ${createdList.length} bloques horarios correctamente.`
      );
    } catch (err) {
      if (createdList.length > 0) {
        setExistingCourseSchedules((prev) => [...prev, ...createdList]);
        setAllTeacherSchedules((prev) => [...prev, ...createdList]);
        setBlocks((prev) => prev.slice(createdList.length));
        setBlockErrors((prev) => prev.slice(createdList.length));
        setFormError(
          `Se registraron ${createdList.length} de ${blocks.length} bloques. Los restantes quedaron en el formulario para reintentar. Error: ${err.message || "no se pudo guardar el bloque."}`
        );
      } else {
        setFormError(err.message || "Error al guardar los horarios.");
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="schedule-page">
        <section className="schedule-card">
          <h1>Cargando horarios...</h1>
        </section>
      </main>
    );
  }

  if (loadError || !course) {
    return (
      <main className="schedule-page">
        <section className="schedule-card">
          <h1>No se pudo cargar el curso</h1>
          <p role="alert">{loadError || "Curso no encontrado."}</p>
        </section>
      </main>
    );
  }

  const courseName = course.nombre || course.name || "Curso";
  const schoolName = course.escuela?.nombre || course.escuela?.name || "Escuela";

  return (
    <main className="schedule-page">
      <section className="schedule-card">
        <header className="schedule-header">
          <span className="schedule-kicker">
            <CalendarIcon /> {schoolName} · {courseName}
          </span>
          <h1>Horario del curso</h1>
          <p className="schedule-subtitle">
            {materiaNombre ? `Materia: ${materiaNombre}` : "Registrá los días y horarios semanales de cursada."}
          </p>
        </header>

        {!cursoMateriaId && (
          <div className="schedule-warning" role="alert">
            {materiaNombre
              ? `La materia “${materiaNombre}” está cargada, pero falta el identificador cursoMateriaId que requiere la API para registrar el horario. Si el curso ya tiene una clase, volvé a cargar esta pantalla para recuperar su vínculo.`
              : "No se pudo resolver el identificador cursoMateriaId requerido por la API para registrar el horario. Si el curso ya tiene una clase, volvé a cargar esta pantalla para recuperar su vínculo."}
          </div>
        )}

        <section className="schedule-existing" aria-labelledby="existing-schedules-heading">
          <h2 id="existing-schedules-heading">
            Horarios registrados ({existingCourseSchedules.length})
          </h2>
          {existingCourseSchedules.length === 0 ? (
            <p className="schedule-empty">Todavía no hay bloques horarios cargados para este curso.</p>
          ) : (
            <ul className="schedule-existing-list">
              {existingCourseSchedules.map((item) => (
                <li key={item.id || `${item.diaSemana}-${item.horaInicio}`} className="schedule-existing-item">
                  <strong>{getDayLabel(item.diaSemana)}</strong>
                  <span>
                    {item.horaInicio} a {item.horaFin}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <form className="schedule-form" onSubmit={handleSubmit} noValidate>
          <div className="schedule-form-header">
            <h2>Agregar bloques horarios</h2>
            <p className="schedule-rules-hint">
              Lunes a sábado · Entre 07:00 y 23:00 · Duración mínima: 30 min.
            </p>
          </div>

          <div className="schedule-blocks-list">
            {blocks.map((block, index) => {
              const err = blockErrors[index] || {};
              return (
                <fieldset key={index} className="schedule-block-card">
                  <div className="schedule-block-top">
                    <legend>Bloque {index + 1}</legend>
                    {blocks.length > 1 && (
                      <button
                        type="button"
                        className="schedule-remove-btn"
                        onClick={() => handleRemoveBlock(index)}
                        aria-label={`Quitar bloque ${index + 1}`}
                      >
                        <TrashIcon /> Quitar
                      </button>
                    )}
                  </div>

                  <div className="schedule-block-fields">
                    <div className="schedule-field">
                      <label htmlFor={`dia-${index}`}>Día de la semana</label>
                      <select
                        id={`dia-${index}`}
                        value={block.diaSemana}
                        onChange={(e) => handleBlockChange(index, "diaSemana", e.target.value)}
                        aria-invalid={Boolean(err.diaSemana)}
                      >
                        {ALLOWED_DAYS.map((day) => (
                          <option key={day.value} value={day.value}>
                            {day.label}
                          </option>
                        ))}
                      </select>
                      {err.diaSemana && (
                        <span className="schedule-field-error" role="alert">
                          {err.diaSemana}
                        </span>
                      )}
                    </div>

                    <div className="schedule-field">
                      <label htmlFor={`inicio-${index}`}>Hora de inicio</label>
                      <input
                        id={`inicio-${index}`}
                        type="time"
                        min="07:00"
                        max="23:00"
                        value={block.horaInicio}
                        onChange={(e) => handleBlockChange(index, "horaInicio", e.target.value)}
                        aria-invalid={Boolean(err.horaInicio)}
                      />
                      {err.horaInicio && (
                        <span className="schedule-field-error" role="alert">
                          {err.horaInicio}
                        </span>
                      )}
                    </div>

                    <div className="schedule-field">
                      <label htmlFor={`fin-${index}`}>Hora de fin</label>
                      <input
                        id={`fin-${index}`}
                        type="time"
                        min="07:00"
                        max="23:00"
                        value={block.horaFin}
                        onChange={(e) => handleBlockChange(index, "horaFin", e.target.value)}
                        aria-invalid={Boolean(err.horaFin)}
                      />
                      {err.horaFin && (
                        <span className="schedule-field-error" role="alert">
                          {err.horaFin}
                        </span>
                      )}
                    </div>
                  </div>

                  {err.overlap && (
                    <div className="schedule-overlap-error" role="alert">
                      {err.overlap}
                    </div>
                  )}
                </fieldset>
              );
            })}
          </div>

          <button
            type="button"
            className="schedule-add-block-btn"
            onClick={handleAddBlock}
            disabled={isSubmitting}
          >
            <PlusIcon /> Agregar otro bloque
          </button>

          {formError && (
            <div className="schedule-form-error" role="alert">
              {formError}
            </div>
          )}

          {teacherSchedulesError && (
            <div className="schedule-form-error" role="alert">
              {teacherSchedulesError}
            </div>
          )}

          {successMsg && (
            <div className="schedule-form-success" role="status">
              <CheckIcon /> {successMsg}
            </div>
          )}

          <button
            type="submit"
            className="schedule-submit-btn"
            disabled={isSubmitting || !cursoMateriaId || Boolean(teacherSchedulesError)}
          >
            {isSubmitting ? "Guardando..." : "Guardar horario"}
          </button>
        </form>
      </section>
    </main>
  );
}

export default CourseSchedule;
