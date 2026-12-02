import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CrossIcon, CheckIcon, SettingsIcon } from "@/shared/components/Icon";
import { ALERT_SEVERITY } from "../services/dashboardMetrics";
import {
  markAlertAttended,
  partitionAlertsByStatus,
  saveCourseAlertSettings,
  DEFAULT_ALERT_SETTINGS
} from "../services/alertService";
import "../styles/CourseDetail.css";

export function CourseAlertsSection({
  alerts = [],
  settings = DEFAULT_ALERT_SETTINGS,
  onSettingsChange,
  onAlertStatusChange
}) {
  const { id, courseId } = useParams();
  const navigate = useNavigate();

  // Estados de interfaz (Opción 1: banner compacto arriba, desplegable al tocar "Ver")
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("pending"); // "pending" | "attended"
  const [showSettings, setShowSettings] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // Formulario de configuración de umbrales (#361)
  const [consecutiveLimit, setConsecutiveLimit] = useState(settings.consecutiveLimit ?? 3);
  const [attendanceThreshold, setAttendanceThreshold] = useState(settings.attendanceThreshold ?? 75);
  const [gradeThreshold, setGradeThreshold] = useState(settings.gradeThreshold ?? 6.0);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState("");

  // Separar alertas activas de atendidas
  const { pending, attended } = partitionAlertsByStatus(courseId, alerts);
  const currentList = activeTab === "pending" ? pending : attended;

  const criticalCount = pending.filter((a) => a.severidad === ALERT_SEVERITY.CRITICO).length;
  const visibleAlerts = expanded ? currentList : currentList.slice(0, 4);

  // Manejador para marcar alerta como atendida o reabrirla (#361 HU-33)
  const handleToggleAttend = async (e, alert, attend) => {
    e.stopPropagation();
    try {
      await markAlertAttended(courseId, alert.id, alert.fingerprint, attend);
      if (onAlertStatusChange) {
        onAlertStatusChange();
      }
    } catch (err) {
      console.error("Error al actualizar estado de alerta:", err);
    }
  };

  // Guardar configuración de umbrales
  const handleSaveSettings = (e) => {
    e.preventDefault();
    const newSettings = saveCourseAlertSettings(courseId, {
      consecutiveLimit: Number(consecutiveLimit),
      attendanceThreshold: Number(attendanceThreshold),
      gradeThreshold: Number(gradeThreshold)
    });
    setSettingsSavedMsg("Umbrales actualizados");
    setTimeout(() => setSettingsSavedMsg(""), 3000);
    if (onSettingsChange) {
      onSettingsChange(newSettings);
    }
  };

  const handleResetSettings = () => {
    setConsecutiveLimit(DEFAULT_ALERT_SETTINGS.consecutiveLimit);
    setAttendanceThreshold(DEFAULT_ALERT_SETTINGS.attendanceThreshold);
    setGradeThreshold(DEFAULT_ALERT_SETTINGS.gradeThreshold);
    const reset = saveCourseAlertSettings(courseId, DEFAULT_ALERT_SETTINGS);
    if (onSettingsChange) {
      onSettingsChange(reset);
    }
  };

  const hasPending = pending.length > 0;
  const criticalSummary = criticalCount > 0 ? `${criticalCount} ${criticalCount === 1 ? "crítica" : "críticas"}` : null;
  const otherCount = pending.length - criticalCount;
  const otherSummary = otherCount > 0 ? `${otherCount} ${otherCount === 1 ? "aviso" : "avisos"}` : null;
  const summaryText = hasPending
    ? [criticalSummary, otherSummary].filter(Boolean).join(" · ")
    : "Sin situaciones de riesgo";

  return (
    <section
      className={`course-alerts-container ${
        hasPending ? "alerts-has-pending" : "alerts-empty"
      } ${!isPanelOpen ? "alerts-collapsed" : ""}`}
      aria-label="Alertas y seguimiento pedagógico"
    >
      <header
        className="course-alerts-header course-alerts-banner-toggle"
        onClick={() => setIsPanelOpen((prev) => !prev)}
        role="button"
        tabIndex={0}
        aria-expanded={isPanelOpen}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setIsPanelOpen((prev) => !prev);
          }
        }}
      >
        <div className="alerts-title-group">
          <span className={hasPending ? "alerts-banner-icon is-warning" : "alerts-banner-icon is-ok"} aria-hidden="true">
            {hasPending ? "⚠" : <CheckIcon />}
          </span>
          <div className="alerts-banner-text">
            <h2 id="course-alerts-heading">
              {hasPending
                ? `${pending.length} ${pending.length === 1 ? "alerta de atención" : "alertas de atención"}`
                : "Sin alertas de atención"}
            </h2>
            <p className="alerts-banner-sub">{summaryText}</p>
          </div>
        </div>

        <div className="alerts-header-actions">
          {isPanelOpen && (
            <button
              type="button"
              className="btn-settings-toggle"
              onClick={(e) => {
                e.stopPropagation();
                if (!showSettings) {
                  setConsecutiveLimit(settings.consecutiveLimit ?? 3);
                  setAttendanceThreshold(settings.attendanceThreshold ?? 75);
                  setGradeThreshold(settings.gradeThreshold ?? 6.0);
                }
                setShowSettings((prev) => !prev);
              }}
              aria-expanded={showSettings}
              title="Configurar umbrales de alerta"
            >
              <SettingsIcon /> <span className="hide-mobile-text">Umbrales</span>
            </button>
          )}
          <span className="alerts-ver-pill" aria-hidden="true">
            {isPanelOpen ? "Ocultar ↑" : "Ver ↓"}
          </span>
        </div>
      </header>

      {isPanelOpen && (
        <div className="course-alerts-body">
          {/* Panel de configuración de umbrales (#361 configurable) */}
          {showSettings && (
        <form className="alerts-settings-panel" onSubmit={handleSaveSettings}>
          <div className="alerts-settings-title">
            <strong>Configuración de Umbrales de Alerta</strong>
            <p className="alerts-settings-hint">
              Define los valores que disparan las alertas automáticas para este curso.
            </p>
          </div>
          <div className="alerts-settings-grid">
            <div className="alerts-setting-field">
              <label htmlFor="setting-consec">Inasistencias consecutivas:</label>
              <input
                id="setting-consec"
                type="number"
                min="1"
                max="10"
                value={consecutiveLimit}
                onChange={(e) => setConsecutiveLimit(e.target.value)}
                required
              />
              <span className="setting-desc">Clases seguidas sin justificar</span>
            </div>

            <div className="alerts-setting-field">
              <label htmlFor="setting-att">Asistencia mínima (%):</label>
              <input
                id="setting-att"
                type="number"
                min="1"
                max="100"
                value={attendanceThreshold}
                onChange={(e) => setAttendanceThreshold(e.target.value)}
                required
              />
              <span className="setting-desc">Porcentaje global de asistencia</span>
            </div>

            <div className="alerts-setting-field">
              <label htmlFor="setting-grade">Calificación mínima:</label>
              <input
                id="setting-grade"
                type="number"
                step="0.5"
                min="1"
                max="10"
                value={gradeThreshold}
                onChange={(e) => setGradeThreshold(e.target.value)}
                required
              />
              <span className="setting-desc">Promedio académico en riesgo</span>
            </div>
          </div>

          <div className="alerts-settings-actions">
            <button type="submit" className="btn-save-settings">
              Guardar configuración
            </button>
            <button type="button" className="btn-reset-settings" onClick={handleResetSettings}>
              Restablecer valores iniciales
            </button>
            {settingsSavedMsg && (
              <span className="alerts-settings-saved" role="status">
                <CheckIcon /> {settingsSavedMsg}
              </span>
            )}
          </div>
        </form>
      )}

      {/* Pestañas: Alertas Pendientes vs Alertas Atendidas (#361 HU-33) */}
      <div className="alerts-tabs-bar" role="tablist" aria-label="Filtrar por estado de atención">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "pending"}
          className={`alerts-tab-btn ${activeTab === "pending" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("pending");
            setExpanded(false);
          }}
        >
          Pendientes ({pending.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "attended"}
          className={`alerts-tab-btn ${activeTab === "attended" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("attended");
            setExpanded(false);
          }}
        >
          Atendidas ({attended.length})
        </button>
      </div>

      {/* Lista de alertas */}
      {currentList.length === 0 ? (
        <div className="alerts-empty-box" style={{ marginTop: 12 }}>
          <span className="alerts-empty-icon"><CheckIcon /></span>
          <div>
            <strong>
              {activeTab === "pending"
                ? "Sin alertas pendientes"
                : "No hay alertas archivadas como atendidas"}
            </strong>
            <p>
              {activeTab === "pending"
                ? "No se registran situaciones pedagógicas de riesgo que requieran atención inmediata."
                : "Las alertas que marques como atendidas figurarán aquí para auditoría y seguimiento."}
            </p>
          </div>
        </div>
      ) : (
        <div className="course-alerts-list">
          {visibleAlerts.map((alert) => (
            <article
              key={alert.id}
              className={`course-alert-item alert-severity-${alert.severidad.toLowerCase()} ${
                alert.isAttended ? "alert-is-attended" : ""
              }`}
              onClick={() =>
                navigate(`/escuelas/${id}/cursos/${courseId}/alumnos/${alert.alumnoId}`)
              }
              tabIndex={0}
              role="button"
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  navigate(`/escuelas/${id}/cursos/${courseId}/alumnos/${alert.alumnoId}`);
                }
              }}
              aria-label={`Ver ficha de ${alert.alumnoNombre}: ${alert.titulo}`}
            >
              <div className="alert-item-content">
                <div className="alert-item-header">
                  <span className={`alert-badge alert-badge-${alert.severidad.toLowerCase()}`}>
                    {alert.severidad}
                  </span>
                  <span className="alert-type-tag">{alert.tipo}</span>
                  {alert.isAttended && (
                    <span className="alert-attended-badge"><CheckIcon /> Atendida</span>
                  )}
                </div>
                <h4 className="alert-item-title">{alert.titulo}</h4>
                <p className="alert-item-desc">{alert.descripcion}</p>

                {alert.isAttended && alert.fechaAtencion && (
                  <p className="alert-attended-meta">
                    Registrada por {alert.atendidaPor || "Docente"} el{" "}
                    {new Date(alert.fechaAtencion).toLocaleDateString("es-AR")}
                    {alert.notaAtencion ? ` - "${alert.notaAtencion}"` : ""}
                  </p>
                )}
              </div>

              <div className="alert-item-actions">
                {activeTab === "pending" ? (
                  <button
                    type="button"
                    className="btn-action-attend"
                    onClick={(e) => handleToggleAttend(e, alert, true)}
                    title="Marcar esta alerta como atendida"
                  >
                    Marcar atendida
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-action-reopen"
                    onClick={(e) => handleToggleAttend(e, alert, false)}
                    title="Reabrir alerta para seguimiento"
                  >
                    Reabrir
                  </button>
                )}
                <span className="alert-arrow" aria-hidden="true">
                  &rarr;
                </span>
              </div>
            </article>
          ))}
        </div>
      )}

      {currentList.length > 4 && (
        <button
          type="button"
          className="btn-toggle-alerts"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
        >
          {expanded
            ? "Ver menos alertas"
            : `Ver ${currentList.length - 4} ${
                currentList.length - 4 === 1 ? "alerta más" : "alertas más"
              }...`}
        </button>
      )}
        </div>
      )}
    </section>
  );
}

export default CourseAlertsSection;
