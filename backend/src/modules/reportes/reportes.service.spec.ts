import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ReportesService } from './reportes.service.js';
import { EstadoAsistencia } from '../asistencias/entities/asistencia.entity.js';
import { FormatoReporte, TipoReporte } from './reportes.enums.js';
import { TipoEvaluacion, ModoRecuperatorio } from '../evaluaciones/evaluation.enums.js';

describe('ReportesService - Sprint 7 (HU-35, HU-36, HU-37, HU-38)', () => {
  let service: ReportesService;
  let mockDataSource: any;
  let mockCursoRepo: any;
  let mockCursoMateriaRepo: any;
  let mockAlumnoRepo: any;
  let mockInscripcionRepo: any;
  let mockAsistenciaRepo: any;
  let mockClaseRepo: any;
  let mockEvaluacionRepo: any;
  let mockCalificacionRepo: any;
  let mockConfigEvalRepo: any;

  beforeEach(() => {
    mockCursoRepo = {
      findOne: vi.fn(async ({ where }) => ({ id: where.id, nombre: '3er Año Primaria' })),
    };

    mockCursoMateriaRepo = {
      find: vi.fn(async () => [{ id: 'cm-1', curso_id: 'curso-1', materia_id: 'mat-1' }]),
    };

    mockAlumnoRepo = {
      findOne: vi.fn(async ({ where }) => ({
        id: where.id,
        nombre: 'Sofia',
        apellido: 'Lopez',
        identificacion: '45123987',
        created_at: new Date('2026-03-01'),
      })),
    };

    mockInscripcionRepo = {
      find: vi.fn(async () => [
        {
          id: 'ins-1',
          alumno_id: 'alumno-1',
          estado: 'REGULAR',
          alumno: { id: 'alumno-1', nombre: 'Sofia', apellido: 'Lopez', identificacion: '45123987' },
          cursoMateria: {
            curso: { nombre: '3er Año Primaria' },
            materia: { nombre: 'Matemática' },
          },
        },
      ]),
    };

    mockClaseRepo = {
      find: vi.fn(async () => [
        { id: 'clase-1', curso_materia_id: 'cm-1', fecha: '2026-04-01', estado: 'DICTADA', tema: 'Fracciones' },
        { id: 'clase-2', curso_materia_id: 'cm-1', fecha: '2026-04-02', estado: 'DICTADA', tema: 'Decimales' },
      ]),
    };

    mockAsistenciaRepo = {
      find: vi.fn(async () => [
        { id: 'as-1', clase_id: 'clase-1', alumno_id: 'alumno-1', estado: EstadoAsistencia.PRESENTE, observacion: null },
        { id: 'as-2', clase_id: 'clase-2', alumno_id: 'alumno-1', estado: EstadoAsistencia.AUSENTE, observacion: 'Fiebre' },
      ]),
    };

    mockEvaluacionRepo = {
      find: vi.fn(async () => [
        { id: 'ev-1', curso_id: 'curso-1', nombre: 'Primer Parcial', tipo: TipoEvaluacion.EXAMEN, fecha: '2026-04-10', ponderacion: 50 },
        { id: 'ev-2', curso_id: 'curso-1', nombre: 'Trabajo Práctico', tipo: TipoEvaluacion.TRABAJO_PRACTICO, fecha: '2026-04-20', ponderacion: 50 },
      ]),
    };

    mockCalificacionRepo = {
      find: vi.fn(async () => [
        { evaluacion_id: 'ev-1', alumno_id: 'alumno-1', valor_numerico: 8.0 },
        { evaluacion_id: 'ev-2', alumno_id: 'alumno-1', valor_numerico: 6.0 },
      ]),
    };

    mockConfigEvalRepo = {
      findOne: vi.fn(async () => ({ curso_id: 'curso-1', modo_recuperatorio: ModoRecuperatorio.MAYOR })),
    };

    mockDataSource = {
      getRepository: vi.fn((entity) => {
        const name = entity?.name || '';
        if (name === 'Curso') return mockCursoRepo;
        if (name === 'CursoMateria') return mockCursoMateriaRepo;
        if (name === 'Alumno') return mockAlumnoRepo;
        if (name === 'Inscripcion') return mockInscripcionRepo;
        if (name === 'Clase') return mockClaseRepo;
        if (name === 'Asistencia') return mockAsistenciaRepo;
        if (name === 'Evaluacion') return mockEvaluacionRepo;
        if (name === 'Calificacion') return mockCalificacionRepo;
        if (name === 'ConfiguracionEvaluacion') return mockConfigEvalRepo;
        return mockCursoRepo;
      }),
    };

    service = new ReportesService(mockDataSource);
  });

  // =========================================================================
  // HU-38: Centralizar información académica (#408 - #412)
  // =========================================================================
  describe('HU-38: Centralizar información académica', () => {
    it('#409, #410, #411, #412: Centraliza datos de asistencia y notas desde fuente única normalizada', async () => {
      const summary = await service.getCentralizedAcademicSummary('curso-1');
      expect(summary.fuente_unica).toBeDefined();
      expect(summary.entidades_normalizadas).toContain('alumnos');
      expect(summary.entidades_normalizadas).toContain('asistencias');
      expect(summary.entidades_normalizadas).toContain('evaluaciones');
      expect(summary.asistencia).toBeDefined();
      expect(summary.calificaciones).toBeDefined();
    });
  });

  // =========================================================================
  // HU-35: Generar reporte de asistencia (#380 - #387)
  // =========================================================================
  describe('HU-35: Generar reporte de asistencia', () => {
    it('#381, #382, #384: Genera reporte de asistencia por curso con porcentajes correctos', async () => {
      const doc = await service.generarReporteAsistenciaCurso('curso-1', FormatoReporte.JSON);
      expect(doc.tipo).toBe(TipoReporte.ASISTENCIA_CURSO);
      expect(doc.contenido.totalClasesDictadas).toBe(2);
      expect(doc.contenido.alumnos.length).toBe(1);
      // 1 presente de 2 clases -> 50%
      expect(doc.contenido.alumnos[0].porcentajeAsistencia).toBe(50);
      expect(doc.contenido.alumnos[0].faltasTotales).toBe(1);
    });

    it('#383, #385, #387: Genera reporte individual de asistencia para un alumno con historial', async () => {
      const doc = await service.generarReporteAsistenciaAlumno('curso-1', 'alumno-1', FormatoReporte.JSON);
      expect(doc.tipo).toBe(TipoReporte.ASISTENCIA_ALUMNO);
      expect(doc.contenido.alumno.nombre).toBe('Sofia');
      expect(doc.contenido.resumen.porcentajeAsistencia).toBe(50);
      expect(doc.contenido.historial.length).toBe(2);
      expect(doc.contenido.historial[1].observacion).toBe('Fiebre');
    });

    it('#385: Permite exportar a CSV y HTML', async () => {
      const csvDoc = await service.generarReporteAsistenciaCurso('curso-1', FormatoReporte.CSV);
      expect(csvDoc.formato).toBe(FormatoReporte.CSV);
      expect(typeof csvDoc.contenido).toBe('string');
      expect(csvDoc.contenido).toContain('Alumno ID');
      expect(csvDoc.contenido).toContain('Lopez');

      const htmlDoc = await service.generarReporteAsistenciaCurso('curso-1', FormatoReporte.HTML);
      expect(htmlDoc.formato).toBe(FormatoReporte.HTML);
      expect(htmlDoc.contenido).toContain('<!DOCTYPE html>');
      expect(htmlDoc.contenido).toContain('Reporte de Asistencia');
    });
  });

  // =========================================================================
  // HU-36: Generar reporte de calificaciones (#388 - #394)
  // =========================================================================
  describe('HU-36: Generar reporte de calificaciones', () => {
    it('#389, #390, #391, #392, #393: Genera reporte de notas de curso con promedios', async () => {
      const doc = await service.generarReporteCalificacionesCurso('curso-1', FormatoReporte.JSON);
      expect(doc.tipo).toBe(TipoReporte.CALIFICACIONES_CURSO);
      expect(doc.contenido.evaluaciones.length).toBe(2);
      // Promedio de 8.0 y 6.0 con 50% cada uno -> 7.0
      expect(doc.contenido.alumnos[0].promedioFinal).toBe(7.0);
      expect(doc.contenido.promedioGeneralCurso).toBe(7.0);
    });

    it('#391, #392, #394: Genera reporte individual de notas y permite exportación', async () => {
      const doc = await service.generarReporteCalificacionesAlumno('curso-1', 'alumno-1', FormatoReporte.JSON);
      expect(doc.tipo).toBe(TipoReporte.CALIFICACIONES_ALUMNO);
      expect(doc.contenido.promedioFinal).toBe(7.0);
      expect(doc.contenido.evaluaciones.length).toBe(2);

      const csvDoc = await service.generarReporteCalificacionesCurso('curso-1', FormatoReporte.CSV);
      expect(csvDoc.formato).toBe(FormatoReporte.CSV);
      expect(csvDoc.contentType).toContain('text/csv');
    });
  });

  // =========================================================================
  // HU-37: Generar reporte integral del alumno (#396 - #406)
  // =========================================================================
  describe('HU-37: Generar reporte integral del alumno', () => {
    it('#397 - #406: Integra datos personales, asistencia, calificaciones, observaciones y genera documento', async () => {
      const doc = await service.generarReporteIntegralAlumno('curso-1', 'alumno-1', FormatoReporte.JSON);
      expect(doc.tipo).toBe(TipoReporte.INTEGRAL_ALUMNO);
      expect(doc.contenido.datosPersonales.nombre).toBe('Sofia');
      expect(doc.contenido.datosPersonales.identificacion).toBe('45123987');
      expect(doc.contenido.asistencia.porcentajeAsistencia).toBe(50);
      expect(doc.contenido.rendimientoAcademico.promedioFinal).toBe(7.0);
      expect(doc.contenido.rendimientoAcademico.estadoRendimiento).toBe('APROBADO');
      expect(doc.contenido.observacionesPedagogicas.length).toBeGreaterThanOrEqual(1);

      // Verificación de generación descargable HTML
      const htmlDoc = await service.generarReporteIntegralAlumno('curso-1', 'alumno-1', FormatoReporte.HTML);
      expect(htmlDoc.formato).toBe(FormatoReporte.HTML);
      expect(htmlDoc.contenido).toContain('Reporte Integral del Alumno');
      expect(htmlDoc.contenido).toContain('Sofia Lopez');
      expect(htmlDoc.nombreArchivo).toBe('reporte_integral_Lopez_Sofia.html');
    });
  });
});
