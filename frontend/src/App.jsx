import { useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import { 
  Login, 
  ForgotPassword, 
  ResetPassword, 
  ProtectedRoute 
} from "@/modules/auth";

import { 
  Schools, 
  CreateSchool, 
  EditSchool, 
  SchoolDashboard, 
  schoolsData 
} from "@/modules/escuelas";

import { 
  Courses, 
  CreateCourse, 
  CourseDetail 
} from "@/modules/cursos";

import { 
  Students, 
  StudentProfile 
} from "@/modules/alumnos";

import { 
  Attendance 
} from "@/modules/asistencias";

import {
  Evaluations
} from "@/modules/evaluaciones";

import {
  Tasks,
  TaskDeliveries
} from "@/modules/tareas";
import {
  ReportsHub,
  AttendanceReport,
  GradesReport,
  StudentIntegralReport
} from "@/modules/reportes";
import AppNavbar from "@/shared/components/AppNavbar";
import { ToastProvider } from "@/shared/components/ToastContext";
import { CourseSchedule, WeeklySchedule } from "@/modules/horarios";
import { Agenda } from "@/modules/agenda";


function App() {

  const [schools, setSchools] = useState(schoolsData);

  function handleCreateSchool(newSchool) {
    setSchools((currentSchools) => [
      ...currentSchools,
      newSchool
    ]);
  }

  function handleUpdateSchool(updatedSchool) {
    setSchools((currentSchools) =>
      currentSchools.map((school) =>
        school.id === updatedSchool.id
          ? updatedSchool
          : school
      )
    );
  }

  function handleDeleteSchool(schoolId) {
    setSchools((currentSchools) =>
      currentSchools.filter(
        (school) => school.id !== schoolId
      )
    );
  }

  return (
    <ToastProvider>
    <BrowserRouter>

      <Routes>

        {/* REDIRECCIÓN POR DEFECTO */}
        <Route path="/" element={<Navigate to="/escuelas" replace />} />

        {/* RUTAS PÚBLICAS */}

        <Route path="/login" element={<Login />} />

        <Route path="/recuperar-contrasena" element={
          <>
            <AppNavbar showAccountMenu={false} />
            <ForgotPassword />
          </>
        } />

        <Route path="/restablecer-contrasena" element={
          <>
            <AppNavbar showAccountMenu={false} />
            <ResetPassword />
          </>
        } />


        {/* RUTAS PROTEGIDAS */}

        <Route path="/agenda" element={
          <ProtectedRoute>
            <Agenda />
          </ProtectedRoute>
        } />

        <Route path="/escuelas" element={
          <ProtectedRoute>
            <Schools schools={schools} onDeleteSchool={handleDeleteSchool} />
          </ProtectedRoute>
        } />

        <Route path="/horarios" element={
          <ProtectedRoute>
            <WeeklySchedule />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/nueva" element={
          <ProtectedRoute>
            <CreateSchool onCreateSchool={handleCreateSchool} />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/editar" element={
          <ProtectedRoute>
            <EditSchool onUpdateSchool={handleUpdateSchool} />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id" element={
          <ProtectedRoute>
            <SchoolDashboard />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/cursos" element={
          <ProtectedRoute>
            <Courses />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/cursos/nuevo" element={
          <ProtectedRoute>
            <CreateCourse />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/cursos/:courseId" element={
          <ProtectedRoute>
            <CourseDetail />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/cursos/:courseId/horario" element={
          <ProtectedRoute>
            <CourseSchedule />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/cursos/:courseId/alumnos" element={
          <ProtectedRoute>
            <Students />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/cursos/:courseId/alumnos/:studentId" element={
          <ProtectedRoute>
            <StudentProfile />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/cursos/:courseId/asistencia" element={
          <ProtectedRoute>
            <Attendance />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/cursos/:courseId/evaluaciones" element={
          <ProtectedRoute>
            <Evaluations />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/cursos/:courseId/tareas" element={
          <ProtectedRoute>
            <Tasks />
          </ProtectedRoute>
        } />

              <Route path="/escuelas/:id/cursos/:courseId/tareas/:taskId" element={
          <ProtectedRoute>
            <TaskDeliveries />
          </ProtectedRoute>
        } />

              {/* REPORTES ACADÉMICOS (#380, #388, #396 HU-35, HU-36, HU-37) */}
        <Route path="/escuelas/:id/cursos/:courseId/reportes" element={
          <ProtectedRoute>
            <ReportsHub />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/cursos/:courseId/reportes/asistencia" element={
          <ProtectedRoute>
            <AttendanceReport />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/cursos/:courseId/reportes/calificaciones" element={
          <ProtectedRoute>
            <GradesReport />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/cursos/:courseId/reportes/alumno" element={
          <ProtectedRoute>
            <StudentIntegralReport />
          </ProtectedRoute>
        } />

        <Route path="/escuelas/:id/cursos/:courseId/reportes/alumno/:studentId" element={
          <ProtectedRoute>
            <StudentIntegralReport />
          </ProtectedRoute>
        } />

      </Routes>

    </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
