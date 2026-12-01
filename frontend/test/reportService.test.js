import test from "node:test";
import assert from "node:assert/strict";
import {
  exportToCsv,
  buildAttendanceReportExport,
  buildGradesReportExport,
  buildStudentIntegralReportExport
} from "../src/modules/reportes/services/reportService.js";

test("HU-35 #380: exportToCsv formatea correctamente delimitadores y cabecera BOM", () => {
  const headers = ["Nombre", "DNI", "Porcentaje"];
  const rows = [
    ["Gómez, Ana", "12345678", "85%"],
    ['Pérez; "Juan"', "87654321", "60%"]
  ];

  const csv = exportToCsv("test.csv", headers, rows);
  
  // Debe incluir BOM UTF-8
  assert.ok(csv.startsWith("\uFEFF"));
  
  // Debe delimitar columnas con punto y coma
  assert.ok(csv.includes("Nombre;DNI;Porcentaje"));
  
  // Debe escapar comillas y comas adecuadamente
  assert.ok(csv.includes('"Gómez, Ana";12345678;85%'));
  assert.ok(csv.includes('""Juan""'));
});

test("HU-35 #380: buildAttendanceReportExport calcula totales y condición de riesgo", () => {
  const course = { nombre: "4to A", escuela: { nombre: "San Martín" } };
  const students = [
    { id: "s1", nombre: "Carlos", apellido: "Rios", dni: "44111222" },
    { id: "s2", nombre: "Lucia", apellido: "Mendez", dni: "44333444" }
  ];

  const attendanceRecords = {
    s1: [
      { estado: "PRESENTE" },
      { estado: "PRESENTE" },
      { estado: "PRESENTE" },
      { estado: "AUSENTE" }
    ], // 75% -> Regular
    s2: [
      { estado: "AUSENTE" },
      { estado: "AUSENTE" },
      { estado: "PRESENTE" },
      { estado: "AUSENTE" }
    ] // 25% -> En Riesgo
  };

  const { headers, rows } = buildAttendanceReportExport(course, students, attendanceRecords);

  assert.equal(headers.length, 9);
  assert.equal(rows.length, 2);

  // Fila s1
  assert.equal(rows[0][0], "Rios, Carlos");
  assert.equal(rows[0][1], "44111222");
  assert.equal(rows[0][3], 3); // Presentes
  assert.equal(rows[0][4], 1); // Ausentes
  assert.equal(rows[0][7], "75%");
  assert.equal(rows[0][8], "REGULAR");

  // Fila s2
  assert.equal(rows[1][0], "Mendez, Lucia");
  assert.equal(rows[1][4], 3); // Ausentes
  assert.equal(rows[1][7], "25%");
  assert.equal(rows[1][8], "EN RIESGO");
});

test("HU-36 #388: buildGradesReportExport incluye columnas dinámicas de evaluaciones y condición", () => {
  const course = { nombre: "Matemática 5to" };
  const students = [
    { id: "s1", nombre: "Marcos", apellido: "Paz", dni: "42000111" }
  ];
  const evaluations = [
    { id: 1, nombre: "Parcial 1" },
    { id: 2, nombre: "Parcial 2" }
  ];
  const gradesByEval = {
    1: { s1: 8 },
    2: { s1: 4 }
  };
  const studentAverages = [
    { studentId: "s1", average: 6.0 }
  ];

  const { headers, rows } = buildGradesReportExport(course, students, evaluations, gradesByEval, studentAverages);

  assert.deepEqual(headers, [
    "Apellido y Nombre",
    "DNI",
    "Parcial 1",
    "Parcial 2",
    "Promedio Final",
    "Condición Académica"
  ]);

  assert.equal(rows.length, 1);
  assert.equal(rows[0][0], "Paz, Marcos");
  assert.equal(rows[0][2], 8);
  assert.equal(rows[0][3], 4);
  assert.equal(rows[0][4], "6.00");
  assert.equal(rows[0][5], "APROBADO");
});

test("HU-37 #396: buildStudentIntegralReportExport genera estructura completa de alumno", () => {
  const studentData = {
    student: { nombre: "Sofía", apellido: "Alvarez", dni: "45123987", id: "10" },
    course: { nombre: "Historia 3ro", escuela: { nombre: "Belgrano" } },
    attendance: {
      percentage: 90,
      totalClases: 20,
      presentes: 18,
      ausentes: 2,
      justificadas: 1
    },
    grades: {
      average: 8.5,
      evaluations: [
        { nombre: "Trabajo Integrador", calificacion: 9, fecha: "2026-04-10", peso: 2 }
      ]
    },
    tasks: {
      total: 5,
      entregadas: 4,
      tardes: 0,
      pendientes: 1,
      list: [
        { titulo: "Ensayo Revolución de Mayo", estadoEntrega: "ENTREGADO", fechaEntrega: "2026-05-25" }
      ]
    }
  };

  const { headers, rows } = buildStudentIntegralReportExport(studentData);

  assert.equal(headers.length, 4);
  assert.ok(rows.length >= 6);

  // Debe contener datos personales
  assert.ok(rows.some((r) => r[1] === "Nombre completo" && r[2] === "Alvarez, Sofía"));
  // Debe contener porcentaje de asistencia
  assert.ok(rows.some((r) => r[0] === "Asistencia" && r[2] === "90%"));
  // Debe contener promedio
  assert.ok(rows.some((r) => r[0] === "Rendimiento Académico" && r[2] === "8.50"));
  // Debe contener tareas
  assert.ok(rows.some((r) => r[0] === "Trabajos y Tareas" && r[1] === "Ensayo Revolución de Mayo"));
});
