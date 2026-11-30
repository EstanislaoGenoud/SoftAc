/**
 * Servicio de Generación y Exportación de Reportes Académicos (#380, #388, #396)
 * 
 * Implementa visualización estructurada, descarga en formato CSV nativo (con soporte UTF-8 BOM
 * para visualización en Excel y hojas de cálculo sin dependencias externas) y
 * preparación para impresión nativa / guardado en PDF (window.print).
 */

/**
 * Escapa y formatea un valor para una celda CSV
 */
function escapeCsvValue(val) {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (str.includes(",") || str.includes(";") || str.includes("\n") || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Descarga nativa de archivo CSV en el navegador
 * @param {string} filename - Nombre del archivo a descargar (ej: 'reporte-asistencia.csv')
 * @param {Array<string>} headers - Encabezados de columnas
 * @param {Array<Array<any>>} rows - Filas de datos
 */
export function exportToCsv(filename, headers = [], rows = []) {
  const headerLine = headers.map(escapeCsvValue).join(";");
  const rowLines = rows.map((row) => row.map(escapeCsvValue).join(";"));
  
  // Incluye BOM UTF-8 (\uFEFF) para que Excel abra correctamente caracteres acentuados y eñes
  const csvContent = "\uFEFF" + [headerLine, ...rowLines].join("\r\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  
  if (typeof window !== "undefined" && window.navigator && window.navigator.msSaveBlob) {
    window.navigator.msSaveBlob(blob, filename);
  } else if (typeof document !== "undefined") {
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", filename.endsWith(".csv") ? filename : `${filename}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return csvContent;
}

/**
 * Dispara la vista de impresión nativa del navegador para generar PDF
 */
export function triggerNativePrint() {
  if (typeof window !== "undefined" && typeof window.print === "function") {
    window.print();
  }
}

/**
 * Genera el dataset exportable para el Reporte de Asistencia (#380 HU-35)
 */
export function buildAttendanceReportExport(course, students = [], attendanceRecordsByStudent = {}, attendanceList = []) {
  const headers = [
    "Apellido y Nombre",
    "DNI",
    "Clases Totales",
    "Presentes",
    "Ausentes Injustificados",
    "Ausentes con Certificado",
    "Medias Faltas",
    "% Asistencia",
    "Condición Pedagógica"
  ];

  const studentAttMap = {};
  for (const item of attendanceList) {
    const sid = String(item?.alumno?.id ?? item?.alumnoId ?? item?.id);
    if (sid) studentAttMap[sid] = item.porcentaje;
  }

  const rows = students.map((st) => {
    const sid = String(st.id);
    const recs = attendanceRecordsByStudent[sid] || [];
    const presentes = recs.filter((r) => r.estado === "PRESENTE").length;
    const ausentes = recs.filter((r) => r.estado === "AUSENTE").length;
    const justificadas = recs.filter((r) => r.estado === "AUSENTE_CON_CERTIFICADO").length;
    const medias = recs.filter((r) => r.estado === "MEDIA_FALTA").length;
    const perc = studentAttMap[sid] !== undefined ? studentAttMap[sid] : (recs.length > 0 ? Math.round(((presentes + justificadas + medias * 0.5) / recs.length) * 100) : 100);
    const condicion = perc < 75 ? "EN RIESGO" : "REGULAR";

    const name = [st.apellido, st.nombre].filter(Boolean).join(", ") || st.name || "Alumno";

    return [
      name,
      st.dni || "-",
      recs.length,
      presentes,
      ausentes,
      justificadas,
      medias,
      `${perc}%`,
      condicion
    ];
  });

  return { headers, rows };
}

/**
 * Genera el dataset exportable para el Reporte de Calificaciones (#388 HU-36)
 */
export function buildGradesReportExport(course, students = [], evaluations = [], gradesByEval = {}, studentAverages = []) {
  const evalHeaders = evaluations.map((ev) => ev.nombre || `Eval #${ev.id}`);
  const headers = [
    "Apellido y Nombre",
    "DNI",
    ...evalHeaders,
    "Promedio Final",
    "Condición Académica"
  ];

  const avgMap = {};
  for (const item of studentAverages) {
    avgMap[String(item.studentId)] = item.average;
  }

  const rows = students.map((st) => {
    const sid = String(st.id);
    const name = [st.apellido, st.nombre].filter(Boolean).join(", ") || st.name || "Alumno";
    const evalGrades = evaluations.map((ev) => {
      const cal = gradesByEval[ev.id]?.[sid];
      return cal !== undefined && cal !== null ? cal : "-";
    });

    const avg = avgMap[sid];
    const avgFormatted = avg !== null && avg !== undefined ? Number(avg).toFixed(2) : "-";
    const condicion = avg !== null && avg !== undefined ? (avg >= 6 ? "APROBADO" : "EN RIESGO") : "SIN NOTAS";

    return [
      name,
      st.dni || "-",
      ...evalGrades,
      avgFormatted,
      condicion
    ];
  });

  return { headers, rows };
}

/**
 * Genera el dataset exportable para el Reporte Integral del Alumno (#396 HU-37)
 */
export function buildStudentIntegralReportExport(studentData) {
  const { student, course, attendance, grades, tasks } = studentData;

  const headers = ["Área Pedagógica", "Indicador / Evaluación", "Valor / Calificación", "Detalle / Observación"];
  const rows = [];

  // Datos del alumno
  const studentName = [student?.apellido, student?.nombre].filter(Boolean).join(", ") || "Alumno";
  rows.push(["Datos Alumno", "Nombre completo", studentName, `DNI: ${student?.dni || "-"}`]);
  rows.push(["Datos Curso", "Curso / Materia", course?.nombre || "Curso", course?.escuela?.nombre || "Escuela"]);

  // Asistencia
  rows.push(["Asistencia", "Porcentaje General", `${attendance.percentage ?? "-"}%`, attendance.percentage < 75 ? "Alerta: Alumno en riesgo" : "Regular"]);
  rows.push(["Asistencia", "Total de Clases Dictadas", attendance.totalClases, `Presentes: ${attendance.presentes}, Ausentes: ${attendance.ausentes}, Justificadas: ${attendance.justificadas}`]);

  // Calificaciones
  rows.push(["Rendimiento Académico", "Promedio General", grades.average !== null ? Number(grades.average).toFixed(2) : "-", grades.average < 6 ? "Promedio bajo" : "Aprobado"]);
  for (const ev of grades.evaluations || []) {
    rows.push(["Rendimiento Académico", ev.nombre, ev.calificacion ?? "-", `Fecha: ${ev.fecha || "-"}, Peso: ${ev.peso ?? 1}`]);
  }

  // Tareas
  rows.push(["Trabajos y Tareas", "Resumen de Entregas", `Total: ${tasks.total}`, `Entregadas: ${tasks.entregadas}, Tardes: ${tasks.tardes}, Pendientes/No entregadas: ${tasks.pendientes}`]);
  for (const t of tasks.list || []) {
    rows.push(["Trabajos y Tareas", t.titulo, t.estadoEntrega, `Vencimiento: ${t.fechaEntrega || "-"}`]);
  }

  return { headers, rows };
}
