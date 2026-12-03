import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { HorarioDetectorService } from './horario-detector.service.js';
import { HorarioEnriquecido, HorariosService } from './horarios.service.js';

describe('HorarioDetectorService - Sprint 8 (HU-48 #443 y HU-49 #456)', () => {
  let detector: HorarioDetectorService;
  let mockHorariosService: { findAll: ReturnType<typeof vi.fn> };
  let mockClaseRepo: any;
  let mockInscripcionRepo: any;

  const makeHorario = (
    id: string,
    dia: string,
    inicio: string,
    fin: string,
    overrides: Partial<HorarioEnriquecido> = {},
  ): HorarioEnriquecido => ({
    id,
    curso_materia_id: `cm-${id}`,
    dia_semana: dia,
    hora_inicio: inicio,
    hora_fin: fin,
    escuela_id: 'esc-1',
    curso_id: `curso-${id}`,
    materia_id: `mat-${id}`,
    escuela: { id: 'esc-1', nombre: 'Escuela Belgrano' },
    curso: { id: `curso-${id}`, nombre: `Curso ${id}` },
    materia: { id: `mat-${id}`, nombre: `Materia ${id}` },
    ...overrides,
  });

  beforeEach(() => {
    mockHorariosService = {
      findAll: vi.fn(async () => []),
    };

    mockClaseRepo = {
      findOne: vi.fn(async () => null),
      create: vi.fn((dto) => ({ ...dto })),
      save: vi.fn(async (entity) => entity),
    };

    mockInscripcionRepo = {
      count: vi.fn(async () => 24),
    };

    const mockDataSource: any = {
      getRepository: vi.fn((entity) => {
        if (entity?.name === 'Inscripcion') return mockInscripcionRepo;
        return mockClaseRepo;
      }),
    };

    detector = new HorarioDetectorService(
      mockDataSource,
      mockHorariosService as unknown as HorariosService,
    );
  });

  // #444, #445, #446: Contexto temporal (fecha, hora y día de la semana)
  it('#444, #445, #446: obtiene fecha, hora y día de la semana correctamente', () => {
    // 2026-11-30 es LUNES
    const ctxLunes = detector.obtenerContextoTemporal({ fecha: '2026-11-30', hora: '08:15' });
    expect(ctxLunes.fecha).toBe('2026-11-30');
    expect(ctxLunes.hora).toBe('08:15');
    expect(ctxLunes.minutosActuales).toBe(8 * 60 + 15);
    expect(ctxLunes.diaSemana).toBe('LUNES');

    // 2026-11-29 es DOMINGO
    const ctxDomingo = detector.obtenerContextoTemporal({ fecha: '2026-11-29', hora: '10:00' });
    expect(ctxDomingo.diaSemana).toBe('DOMINGO');
  });

  // #454, #455: Probar diferentes horarios (margen previo, en curso, borde fin, consecutivas)
  it('#454, #455: detecta margen previo (10 min antes), clase en curso y corte exacto al finalizar', async () => {
    mockHorariosService.findAll.mockResolvedValue([makeHorario('A', 'LUNES', '08:00', '09:00')]);

    // 07:49 (11 min antes) -> PROXIMA
    const r749 = await detector.detectarCursoActual({ fecha: '2026-11-30', hora: '07:49' });
    expect(r749.estado).toBe('PROXIMA');
    expect(r749.cursoActual).toBeNull();
    expect(r749.proximaClase?.id).toBe('A');

    // 07:50 (10 min antes) -> EN_CURSO en margen previo
    const r750 = await detector.detectarCursoActual({ fecha: '2026-11-30', hora: '07:50' });
    expect(r750.estado).toBe('EN_CURSO');
    expect(r750.enMargenPrevio).toBe(true);
    expect(r750.minutosParaInicio).toBe(10);
    expect(r750.cursoActual?.id).toBe('A');

    // 08:00 (inicio exacto) -> EN_CURSO
    const r800 = await detector.detectarCursoActual({ fecha: '2026-11-30', hora: '08:00' });
    expect(r800.estado).toBe('EN_CURSO');
    expect(r800.enMargenPrevio).toBe(false);
    expect(r800.cursoActual?.id).toBe('A');

    // 09:00 (fin exacto) -> SIN_CLASE
    const r900 = await detector.detectarCursoActual({ fecha: '2026-11-30', hora: '09:00' });
    expect(r900.estado).toBe('SIN_CLASE');
    expect(r900.cursoActual).toBeNull();
  });

  it('#455: prevalece la clase en curso durante el margen previo de la siguiente clase consecutiva', async () => {
    mockHorariosService.findAll.mockResolvedValue([
      makeHorario('A', 'LUNES', '08:00', '09:20'),
      makeHorario('B', 'LUNES', '09:20', '10:40'),
    ]);

    const r915 = await detector.detectarCursoActual({ fecha: '2026-11-30', hora: '09:15' });
    expect(r915.estado).toBe('EN_CURSO');
    expect(r915.cursoActual?.id).toBe('A');
    expect(r915.proximaClase?.id).toBe('B');

    const r920 = await detector.detectarCursoActual({ fecha: '2026-11-30', hora: '09:20' });
    expect(r920.estado).toBe('EN_CURSO');
    expect(r920.cursoActual?.id).toBe('B');
  });

  // #452: Manejar ausencia de coincidencias
  it('#452: maneja ausencia de coincidencias en hueco, después del último bloque y en domingo', async () => {
    mockHorariosService.findAll.mockResolvedValue([
      makeHorario('A', 'LUNES', '08:00', '09:00'),
      makeHorario('B', 'LUNES', '10:30', '11:30'),
    ]);

    const hueco = await detector.detectarCursoActual({ fecha: '2026-11-30', hora: '09:30' });
    expect(hueco.estado).toBe('PROXIMA');
    expect(hueco.proximaClase?.id).toBe('B');

    const finDia = await detector.detectarCursoActual({ fecha: '2026-11-30', hora: '12:00' });
    expect(finDia.estado).toBe('SIN_CLASE');
    expect(finDia.proximaClase).toBeNull();

    const domingo = await detector.detectarCursoActual({ fecha: '2026-11-29', hora: '08:30' });
    expect(domingo.estado).toBe('SIN_CLASE');
  });

  // #453: Manejar múltiples coincidencias
  it('#453: detecta múltiples coincidencias (conflicto) sin elegir un curso arbitrariamente', async () => {
    mockHorariosService.findAll.mockResolvedValue([
      makeHorario('A', 'LUNES', '08:00', '09:30'),
      makeHorario('B', 'LUNES', '08:30', '10:00'),
    ]);

    const res = await detector.detectarCursoActual({ fecha: '2026-11-30', hora: '08:45' });
    expect(res.estado).toBe('CONFLICTO');
    expect(res.cursoActual).toBeNull();
    expect(res.conflictos.map((c) => c.id)).toEqual(['A', 'B']);
  });

  // HU-49 (#456, #458, #468): Acceso directo e inicio de clase actual (flujo completo)
  it('#458, #468: flujo completo de acceso e inicio de clase actual (crea clase si no existe y reutiliza si ya existe)', async () => {
    mockHorariosService.findAll.mockResolvedValue([makeHorario('A', 'LUNES', '08:00', '09:30')]);

    // 1. Consulta acceso directo antes de crear la clase
    const acceso = await detector.obtenerAccesoClaseActual({ fecha: '2026-11-30', hora: '08:10' });
    expect(acceso.accesoDirectoDisponible).toBe(true);
    expect(acceso.cantidadAlumnos).toBe(24);
    expect(acceso.claseHoy).toBeNull();
    expect(acceso.rutas?.asistencia).toBe('/escuelas/esc-1/cursos/curso-A/asistencia');

    // 2. Iniciar clase actual -> crea una clase nueva vinculada al horario
    const iniciada = await detector.iniciarClaseActual({
      fecha: '2026-11-30',
      hora: '08:10',
      tema: 'Ecuaciones lineales',
    });
    expect(iniciada.creada).toBe(true);
    expect(iniciada.clase.horario_id).toBe('A');
    expect(iniciada.clase.curso_materia_id).toBe('cm-A');
    expect(iniciada.clase.fecha).toBe('2026-11-30');
    expect(iniciada.clase.tema).toBe('Ecuaciones lineales');

    // 3. Reintentar iniciar cuando la clase ya existe -> la reutiliza sin duplicar
    mockClaseRepo.findOne.mockResolvedValue(iniciada.clase);
    const reutilizada = await detector.iniciarClaseActual({ fecha: '2026-11-30', hora: '08:20' });
    expect(reutilizada.creada).toBe(false);
    expect(reutilizada.clase.id).toBe(iniciada.clase.id);

    // 4. Si no hay clase en curso -> NotFoundException
    await expect(
      detector.iniciarClaseActual({ fecha: '2026-11-30', hora: '15:00' }),
    ).rejects.toBeInstanceOf(NotFoundException);

    // 5. Si hay conflicto de horarios -> ConflictException
    mockHorariosService.findAll.mockResolvedValue([
      makeHorario('A', 'LUNES', '08:00', '09:30'),
      makeHorario('B', 'LUNES', '08:30', '10:00'),
    ]);
    await expect(
      detector.iniciarClaseActual({ fecha: '2026-11-30', hora: '08:45' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
