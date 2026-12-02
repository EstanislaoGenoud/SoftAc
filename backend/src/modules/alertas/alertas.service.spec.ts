import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AlertasService } from './alertas.service.js';
import { EstadoAsistencia } from '../asistencias/entities/asistencia.entity.js';
import { TipoAlerta, SeveridadAlerta, EstadoAlerta, DEFAULT_CONFIG_ALERTAS } from './alertas.enums.js';
import { TipoEvaluacion, ModoRecuperatorio } from '../evaluaciones/evaluation.enums.js';

describe('AlertasService - Sprint 6 (HU-33 #361 y HU-34 #372)', () => {
  let service: AlertasService;
  let mockDataSource: any;
  let mockAlertaRepo: any;
  let mockConfigAlertaRepo: any;
  let mockCursoRepo: any;
  let mockCursoMateriaRepo: any;
  let mockAlumnoRepo: any;
  let mockInscripcionRepo: any;
  let mockAsistenciaRepo: any;
  let mockEvaluacionRepo: any;
  let mockCalificacionRepo: any;
  let mockConfigEvalRepo: any;

  beforeEach(() => {
    mockAlertaRepo = {
      create: vi.fn((dto) => ({ id: 'mock-uuid', ...dto })),
      save: vi.fn(async (entity) => entity),
      find: vi.fn(async () => []),
      findOne: vi.fn(async () => null),
    };

    mockConfigAlertaRepo = {
      create: vi.fn((dto) => dto),
      save: vi.fn(async (entity) => entity),
      findOne: vi.fn(async () => null),
    };

    mockCursoRepo = {
      findOne: vi.fn(async () => ({ id: 'curso-1', nombre: '1ro A' })),
    };

    mockCursoMateriaRepo = {
      find: vi.fn(async () => [{ id: 'cm-1', curso_id: 'curso-1' }]),
    };

    mockAlumnoRepo = {
      findOne: vi.fn(async ({ where }) => ({ id: where.id, nombre: 'Juan', apellido: 'Perez' })),
    };

    mockInscripcionRepo = {
      find: vi.fn(async () => [
        {
          id: 'i-1',
          alumno_id: 'alumno-1',
          estado: 'REGULAR',
          alumno: { id: 'alumno-1', nombre: 'Juan', apellido: 'Perez' },
          cursoMateria: { curso_id: 'curso-1' },
        },
      ]),
    };

    mockAsistenciaRepo = {
      find: vi.fn(async () => []),
    };

    mockEvaluacionRepo = {
      find: vi.fn(async () => []),
    };

    mockCalificacionRepo = {
      find: vi.fn(async () => []),
    };

    mockConfigEvalRepo = {
      findOne: vi.fn(async () => ({ curso_id: 'curso-1', modo_recuperatorio: ModoRecuperatorio.MAYOR })),
    };

    mockDataSource = {
      getRepository: vi.fn((entity) => {
        const name = entity?.name || '';
        if (name === 'Alerta') return mockAlertaRepo;
        if (name === 'ConfiguracionAlerta') return mockConfigAlertaRepo;
        if (name === 'Curso') return mockCursoRepo;
        if (name === 'CursoMateria') return mockCursoMateriaRepo;
        if (name === 'Alumno') return mockAlumnoRepo;
        if (name === 'Inscripcion') return mockInscripcionRepo;
        if (name === 'Asistencia') return mockAsistenciaRepo;
        if (name === 'Evaluacion') return mockEvaluacionRepo;
        if (name === 'Calificacion') return mockCalificacionRepo;
        if (name === 'ConfiguracionEvaluacion') return mockConfigEvalRepo;
        return mockAlertaRepo;
      }),
    };

    service = new AlertasService(mockDataSource);
  });

  // =========================================================================
  // HU-33 #361: Alertar por inasistencias consecutivas
  // =========================================================================
  describe('HU-33: Alertar por inasistencias consecutivas', () => {
    // #362, #363: Definir reglas y configuración de inasistencias consecutivas
    it('#362, #363: Debería obtener y crear la configuración por defecto del curso', async () => {
      const config = await service.getConfiguracion('curso-1');
      expect(config.primer_umbral_inasistencias).toBe(DEFAULT_CONFIG_ALERTAS.primerUmbralInasistencias);
      expect(config.segundo_umbral_inasistencias).toBe(DEFAULT_CONFIG_ALERTAS.segundoUmbralInasistencias);
      expect(config.limite_bajo_rendimiento).toBe(DEFAULT_CONFIG_ALERTAS.limiteBajoRendimiento);
    });

    it('#362, #363: Debería validar que el segundo umbral sea mayor al primero', async () => {
      mockConfigAlertaRepo.findOne.mockResolvedValue({
        curso_id: 'curso-1',
        primer_umbral_inasistencias: 3,
        segundo_umbral_inasistencias: 5,
        limite_bajo_rendimiento: 6.0,
        limite_critico_rendimiento: 4.0,
      });

      await expect(
        service.updateConfiguracion('curso-1', {
          primerUmbralInasistencias: 4,
          segundoUmbralInasistencias: 3,
        }),
      ).rejects.toThrow('El segundo umbral debe ser estrictamente mayor que el primer umbral.');
    });

    // #364, #371: Implementar cálculo de días consecutivos y probar diferentes secuencias
    it('#364, #371: calcularSecuenciaInasistencias debería calcular rachas activas y máximas con distintas secuencias', () => {
      // Secuencia 1: [P, A, A, A] -> 3 ausentes consecutivos al final
      const seq1 = [
        { fecha: '2026-03-01', estado: EstadoAsistencia.PRESENTE },
        { fecha: '2026-03-02', estado: EstadoAsistencia.AUSENTE },
        { fecha: '2026-03-03', estado: EstadoAsistencia.AUSENTE },
        { fecha: '2026-03-04', estado: EstadoAsistencia.AUSENTE },
      ];
      const r1 = service.calcularSecuenciaInasistencias(seq1);
      expect(r1.consecutivasActuales).toBe(3);
      expect(r1.maximasConsecutivas).toBe(3);
      expect(r1.fechasConsecutivas).toEqual(['2026-03-02', '2026-03-03', '2026-03-04']);

      // Secuencia 2: [A, A, A, P, A] -> Presente corta la racha previa de 3, racha actual es 1
      const seq2 = [
        { fecha: '2026-03-01', estado: EstadoAsistencia.AUSENTE },
        { fecha: '2026-03-02', estado: EstadoAsistencia.AUSENTE },
        { fecha: '2026-03-03', estado: EstadoAsistencia.AUSENTE },
        { fecha: '2026-03-04', estado: EstadoAsistencia.PRESENTE },
        { fecha: '2026-03-05', estado: EstadoAsistencia.AUSENTE },
      ];
      const r2 = service.calcularSecuenciaInasistencias(seq2);
      expect(r2.consecutivasActuales).toBe(1);
      expect(r2.maximasConsecutivas).toBe(3);

      // Secuencia 3: Ausente con certificado (justificada) NO cuenta como falta no justificada
      const seq3 = [
        { fecha: '2026-03-01', estado: EstadoAsistencia.AUSENTE },
        { fecha: '2026-03-02', estado: EstadoAsistencia.AUSENTE_CON_CERTIFICADO },
        { fecha: '2026-03-03', estado: EstadoAsistencia.AUSENTE },
      ];
      const r3 = service.calcularSecuenciaInasistencias(seq3);
      expect(r3.consecutivasActuales).toBe(1);
      expect(r3.maximasConsecutivas).toBe(1);

      // Secuencia 4: Media falta cuenta como falta en la secuencia
      const seq4 = [
        { fecha: '2026-03-01', estado: EstadoAsistencia.MEDIA_FALTA },
        { fecha: '2026-03-02', estado: EstadoAsistencia.AUSENTE },
        { fecha: '2026-03-03', estado: EstadoAsistencia.MEDIA_FALTA },
      ];
      const r4 = service.calcularSecuenciaInasistencias(seq4);
      expect(r4.consecutivasActuales).toBe(3);
      expect(r4.maximasConsecutivas).toBe(3);
    });

    // #365: Detectar primer umbral (ej: 3 inasistencias -> ALTO)
    it('#365: Debería detectar el primer umbral de inasistencias y emitir alerta ALTA', async () => {
      mockConfigAlertaRepo.findOne.mockResolvedValue({
        curso_id: 'curso-1',
        primer_umbral_inasistencias: 3,
        segundo_umbral_inasistencias: 5,
      });

      mockAsistenciaRepo.find.mockResolvedValue([
        { alumno_id: 'alumno-1', clase_id: 'c1', estado: EstadoAsistencia.AUSENTE, clase: { curso_materia_id: 'cm-1', fecha: '2026-04-01', estado: 'DICTADA' } },
        { alumno_id: 'alumno-1', clase_id: 'c2', estado: EstadoAsistencia.AUSENTE, clase: { curso_materia_id: 'cm-1', fecha: '2026-04-02', estado: 'DICTADA' } },
        { alumno_id: 'alumno-1', clase_id: 'c3', estado: EstadoAsistencia.AUSENTE, clase: { curso_materia_id: 'cm-1', fecha: '2026-04-03', estado: 'DICTADA' } },
      ]);

      const alertas = await service.detectarAlertasInasistenciasConsecutivas('curso-1');
      expect(alertas.length).toBe(1);
      expect(alertas[0].tipo).toBe(TipoAlerta.INASISTENCIAS_CONSECUTIVAS);
      expect(alertas[0].severidad).toBe(SeveridadAlerta.ALTO);
      expect(alertas[0].detalles.consecutivas).toBe(3);
    });

    // #366: Detectar segundo umbral (ej: 5 inasistencias -> CRITICO)
    it('#366: Debería detectar el segundo umbral de inasistencias y emitir alerta CRITICA', async () => {
      mockConfigAlertaRepo.findOne.mockResolvedValue({
        curso_id: 'curso-1',
        primer_umbral_inasistencias: 3,
        segundo_umbral_inasistencias: 5,
      });

      mockAsistenciaRepo.find.mockResolvedValue([
        { alumno_id: 'alumno-1', clase_id: 'c1', estado: EstadoAsistencia.AUSENTE, clase: { curso_materia_id: 'cm-1', fecha: '2026-04-01', estado: 'DICTADA' } },
        { alumno_id: 'alumno-1', clase_id: 'c2', estado: EstadoAsistencia.AUSENTE, clase: { curso_materia_id: 'cm-1', fecha: '2026-04-02', estado: 'DICTADA' } },
        { alumno_id: 'alumno-1', clase_id: 'c3', estado: EstadoAsistencia.AUSENTE, clase: { curso_materia_id: 'cm-1', fecha: '2026-04-03', estado: 'DICTADA' } },
        { alumno_id: 'alumno-1', clase_id: 'c4', estado: EstadoAsistencia.AUSENTE, clase: { curso_materia_id: 'cm-1', fecha: '2026-04-04', estado: 'DICTADA' } },
        { alumno_id: 'alumno-1', clase_id: 'c5', estado: EstadoAsistencia.AUSENTE, clase: { curso_materia_id: 'cm-1', fecha: '2026-04-05', estado: 'DICTADA' } },
      ]);

      const alertas = await service.detectarAlertasInasistenciasConsecutivas('curso-1');
      expect(alertas.length).toBe(1);
      expect(alertas[0].severidad).toBe(SeveridadAlerta.CRITICO);
      expect(alertas[0].detalles.consecutivas).toBe(5);
    });

    // #367, #368: Crear modelo de alerta y servicio de alertas
    it('#367, #368: Debería permitir registrar alertas manualmente y actualizar su estado', async () => {
      const alerta = await service.createAlerta({
        cursoId: 'curso-1',
        alumnoId: 'alumno-1',
        tipo: TipoAlerta.INASISTENCIAS_CONSECUTIVAS,
        severidad: SeveridadAlerta.ALTO,
        titulo: 'Alerta manual',
      });

      expect(alerta.id).toBeDefined();
      expect(mockAlertaRepo.save).toHaveBeenCalled();

      mockAlertaRepo.findOne.mockResolvedValue({ id: 'a-1', estado: EstadoAlerta.ACTIVA });
      const actualizada = await service.updateEstado('a-1', EstadoAlerta.REVISADA);
      expect(actualizada.estado).toBe(EstadoAlerta.REVISADA);
    });
  });

  // =========================================================================
  // HU-34 #372: Alertar sobre bajo rendimiento
  // =========================================================================
  describe('HU-34: Alertar sobre bajo rendimiento', () => {
    // #373: Definir límite configurable
    it('#373: Debería permitir actualizar el límite configurable de bajo rendimiento', async () => {
      mockConfigAlertaRepo.findOne.mockResolvedValue({
        curso_id: 'curso-1',
        primer_umbral_inasistencias: 3,
        segundo_umbral_inasistencias: 5,
        limite_bajo_rendimiento: 6.0,
        limite_critico_rendimiento: 4.0,
      });

      const updated = await service.updateConfiguracion('curso-1', {
        limiteBajoRendimiento: 7.0,
        limiteCriticoRendimiento: 4.5,
      });

      expect(updated.limite_bajo_rendimiento).toBe(7.0);
      expect(updated.limite_critico_rendimiento).toBe(4.5);
    });

    // #374, #375, #376, #379: Detección, creación por alumno y prueba de diferentes promedios
    it('#374, #376, #379: Debería alertar sobre bajo rendimiento medio si el promedio está entre crítico y límite', async () => {
      mockConfigAlertaRepo.findOne.mockResolvedValue({
        curso_id: 'curso-1',
        limite_bajo_rendimiento: 6.0,
        limite_critico_rendimiento: 4.0,
      });

      mockEvaluacionRepo.find.mockResolvedValue([
        { id: 'eval-1', curso_id: 'curso-1', tipo: TipoEvaluacion.EXAMEN, ponderacion: 50 },
        { id: 'eval-2', curso_id: 'curso-1', tipo: TipoEvaluacion.TRABAJO_PRACTICO, ponderacion: 50 },
      ]);

      mockCalificacionRepo.find.mockResolvedValue([
        { evaluacion_id: 'eval-1', alumno_id: 'alumno-1', valor_numerico: 5.0 },
        { evaluacion_id: 'eval-2', alumno_id: 'alumno-1', valor_numerico: 5.0 },
      ]);

      const alertas = await service.detectarAlertasBajoRendimiento('curso-1');
      expect(alertas.length).toBe(1);
      expect(alertas[0].tipo).toBe(TipoAlerta.BAJO_RENDIMIENTO);
      expect(alertas[0].severidad).toBe(SeveridadAlerta.MEDIO);
      expect(alertas[0].detalles.promedio).toBe(5.0);
    });

    it('#374, #376, #379: Debería alertar con severidad CRÍTICA si el promedio cae por debajo del límite crítico (< 4)', async () => {
      mockConfigAlertaRepo.findOne.mockResolvedValue({
        curso_id: 'curso-1',
        limite_bajo_rendimiento: 6.0,
        limite_critico_rendimiento: 4.0,
      });

      mockEvaluacionRepo.find.mockResolvedValue([
        { id: 'eval-1', curso_id: 'curso-1', tipo: TipoEvaluacion.EXAMEN, ponderacion: 100 },
      ]);

      mockCalificacionRepo.find.mockResolvedValue([
        { evaluacion_id: 'eval-1', alumno_id: 'alumno-1', valor_numerico: 3.0 },
      ]);

      const alertas = await service.detectarAlertasBajoRendimiento('curso-1');
      expect(alertas.length).toBe(1);
      expect(alertas[0].severidad).toBe(SeveridadAlerta.CRITICO);
      expect(alertas[0].detalles.promedio).toBe(3.0);
    });

    it('#374, #379: No debería alertar si el alumno tiene un promedio igual o superior al límite', async () => {
      mockConfigAlertaRepo.findOne.mockResolvedValue({
        curso_id: 'curso-1',
        limite_bajo_rendimiento: 6.0,
        limite_critico_rendimiento: 4.0,
      });

      mockEvaluacionRepo.find.mockResolvedValue([
        { id: 'eval-1', curso_id: 'curso-1', tipo: TipoEvaluacion.EXAMEN, ponderacion: 100 },
      ]);

      mockCalificacionRepo.find.mockResolvedValue([
        { evaluacion_id: 'eval-1', alumno_id: 'alumno-1', valor_numerico: 8.5 },
      ]);

      const alertas = await service.detectarAlertasBajoRendimiento('curso-1');
      expect(alertas.length).toBe(0);
    });

    it('soporta notas cualitativas e ignora evaluaciones con ponderación 0%', async () => {
      mockConfigAlertaRepo.findOne.mockResolvedValue({
        curso_id: 'curso-1',
        limite_bajo_rendimiento: 6.0,
        limite_critico_rendimiento: 4.0,
      });

      mockEvaluacionRepo.find.mockResolvedValue([
        { id: 'eval-qual', curso_id: 'curso-1', tipo: TipoEvaluacion.EXAMEN, ponderacion: 50 },
        { id: 'eval-cero', curso_id: 'curso-1', tipo: TipoEvaluacion.ORAL, ponderacion: 0 },
      ]);

      mockCalificacionRepo.find.mockResolvedValue([
        { evaluacion_id: 'eval-qual', alumno_id: 'alumno-1', modelo: 'cualitativo', valor_numerico: null, valor_conceptual: 'Insuficiente' },
        { evaluacion_id: 'eval-cero', alumno_id: 'alumno-1', modelo: 'cualitativo', valor_numerico: null, valor_conceptual: 'Muy bueno' },
      ]);

      const alertas = await service.detectarAlertasBajoRendimiento('curso-1');
      expect(alertas.length).toBe(1);
      expect(alertas[0].severidad).toBe(SeveridadAlerta.CRITICO);
      expect(alertas[0].detalles.promedio).toBe(3); // Insuficiente = 3; eval-cero fue ignorada
    });

    it('#368, #375: getAlertasCurso consolida y ordena por severidad las alertas del curso', async () => {
      mockConfigAlertaRepo.findOne.mockResolvedValue({
        curso_id: 'curso-1',
        primer_umbral_inasistencias: 3,
        segundo_umbral_inasistencias: 5,
        limite_bajo_rendimiento: 6.0,
        limite_critico_rendimiento: 4.0,
      });

      // Simular tanto inasistencias como bajo rendimiento
      mockAsistenciaRepo.find.mockResolvedValue([
        { alumno_id: 'alumno-1', clase_id: 'c1', estado: EstadoAsistencia.AUSENTE, clase: { curso_materia_id: 'cm-1', fecha: '2026-04-01', estado: 'DICTADA' } },
        { alumno_id: 'alumno-1', clase_id: 'c2', estado: EstadoAsistencia.AUSENTE, clase: { curso_materia_id: 'cm-1', fecha: '2026-04-02', estado: 'DICTADA' } },
        { alumno_id: 'alumno-1', clase_id: 'c3', estado: EstadoAsistencia.AUSENTE, clase: { curso_materia_id: 'cm-1', fecha: '2026-04-03', estado: 'DICTADA' } },
      ]);

      mockEvaluacionRepo.find.mockResolvedValue([
        { id: 'eval-1', curso_id: 'curso-1', tipo: TipoEvaluacion.EXAMEN, ponderacion: 100 },
      ]);

      mockCalificacionRepo.find.mockResolvedValue([
        { evaluacion_id: 'eval-1', alumno_id: 'alumno-1', valor_numerico: 2.0 }, // Crítico
      ]);

      const alertas = await service.getAlertasCurso('curso-1');
      expect(alertas.length).toBe(2);
      // El crítico debe venir primero
      expect(alertas[0].severidad).toBe(SeveridadAlerta.CRITICO);
      expect(alertas[1].severidad).toBe(SeveridadAlerta.ALTO);
    });
  });
});
