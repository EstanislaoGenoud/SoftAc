import { describe, it, expect, beforeEach, vi } from 'vitest';
import { HorariosService } from './horarios.service.js';

describe('HorariosService - Sprint 8 (HU-46 #419 y HU-47 #432)', () => {
  let service: HorariosService;
  let mockHorarioRepo: any;
  let mockCursoMateriaRepo: any;

  const cmSample = {
    id: 'cm-1',
    curso_id: 'curso-1',
    materia_id: 'mat-1',
    curso: {
      id: 'curso-1',
      nombre: '4to A',
      escuela_id: 'esc-1',
      escuela: { id: 'esc-1', nombre: 'Escuela San Martín' },
    },
    materia: { id: 'mat-1', nombre: 'Matemática' },
  };

  beforeEach(() => {
    mockHorarioRepo = {
      create: vi.fn((dto) => ({ ...dto })),
      save: vi.fn(async (entity) => entity),
      find: vi.fn(async () => []),
      findOne: vi.fn(async () => null),
      delete: vi.fn(async () => ({ affected: 1 })),
    };

    mockCursoMateriaRepo = {
      findOne: vi.fn(async ({ where }) => (where.id === 'cm-1' ? cmSample : null)),
      find: vi.fn(async ({ where }) => (where.curso_id === 'curso-1' ? [cmSample] : [])),
    };

    const mockDataSource: any = {
      getRepository: vi.fn((entity) => {
        if (entity?.name === 'CursoMateria') return mockCursoMateriaRepo;
        return mockHorarioRepo;
      }),
    };

    service = new HorariosService(mockDataSource);
  });

  // HU-46 (#420-#428): Registro con escuela, curso y materia
  it('#420-#426: crea un bloque horario válido y lo enriquece con escuela, curso y materia', async () => {
    const res = await service.create({
      cursoMateriaId: 'cm-1',
      diaSemana: 'LUNES',
      horaInicio: '08:00',
      horaFin: '09:30',
    });

    expect(res.dia_semana).toBe('LUNES');
    expect(res.hora_inicio).toBe('08:00');
    expect(res.hora_fin).toBe('09:30');
    expect(res.escuela).toEqual({ id: 'esc-1', nombre: 'Escuela San Martín' });
    expect(res.curso).toEqual({ id: 'curso-1', nombre: '4to A' });
    expect(res.materia).toEqual({ id: 'mat-1', nombre: 'Matemática' });
    expect(mockHorarioRepo.save).toHaveBeenCalled();
  });

  it('#424-#426: permite registrar pasando cursoId y valida coherencia con escuelaId', async () => {
    const res = await service.create({
      cursoId: 'curso-1',
      escuelaId: 'esc-1',
      diaSemana: 'MARTES',
      horaInicio: '10:00',
      horaFin: '11:30',
    });

    expect(res.curso_materia_id).toBe('cm-1');
    expect(res.escuela_id).toBe('esc-1');

    await expect(
      service.create({
        cursoId: 'curso-1',
        escuelaId: 'otra-escuela',
        diaSemana: 'MARTES',
        horaInicio: '10:00',
        horaFin: '11:30',
      }),
    ).rejects.toThrow('no pertenece a la escuela');
  });

  it('#421: rechaza días inválidos (DOMINGO)', async () => {
    await expect(
      service.create({
        cursoMateriaId: 'cm-1',
        diaSemana: 'DOMINGO',
        horaInicio: '08:00',
        horaFin: '09:00',
      }),
    ).rejects.toThrow('lunes a sábado');
  });

  it('#422, #423: rechaza bloques fuera de 07:00-23:00, < 30 min o fin anterior al inicio', async () => {
    await expect(
      service.create({
        cursoMateriaId: 'cm-1',
        diaSemana: 'MARTES',
        horaInicio: '06:30',
        horaFin: '08:00',
      }),
    ).rejects.toThrow('07:00 y 23:00');

    await expect(
      service.create({
        cursoMateriaId: 'cm-1',
        diaSemana: 'MARTES',
        horaInicio: '10:00',
        horaFin: '10:15',
      }),
    ).rejects.toThrow('30 minutos');

    await expect(
      service.create({
        cursoMateriaId: 'cm-1',
        diaSemana: 'MARTES',
        horaInicio: '10:00',
        horaFin: '09:00',
      }),
    ).rejects.toThrow('posterior');
  });

  // #430: Detección de conflictos
  it('#430: detecta superposición al crear con un horario existente del mismo día', async () => {
    mockHorarioRepo.find.mockResolvedValue([
      {
        id: 'h-1',
        curso_materia_id: 'cm-2',
        dia_semana: 'LUNES',
        hora_inicio: '08:00:00',
        hora_fin: '10:00:00',
        cursoMateria: {
          curso: { nombre: '2do B', escuela: { id: 'esc-2', nombre: 'Escuela Norte' } },
        },
      },
    ]);

    await expect(
      service.create({
        cursoMateriaId: 'cm-1',
        diaSemana: 'LUNES',
        horaInicio: '09:00',
        horaFin: '11:00',
      }),
    ).rejects.toThrow('superpone');
  });

  it('#430: permite bloques consecutivos sin superposición y detectarConflictos reporta solapamientos existentes e internos', async () => {
    mockHorarioRepo.find.mockResolvedValue([
      {
        id: 'h-1',
        curso_materia_id: 'cm-2',
        dia_semana: 'LUNES',
        hora_inicio: '08:00:00',
        hora_fin: '10:00:00',
        cursoMateria: cmSample,
      },
    ]);

    const res = await service.create({
      cursoMateriaId: 'cm-1',
      diaSemana: 'LUNES',
      horaInicio: '10:00',
      horaFin: '11:30',
    });
    expect(res.hora_inicio).toBe('10:00');

    const check = await service.detectarConflictos([
      { diaSemana: 'LUNES', horaInicio: '09:00', horaFin: '10:30' }, // choca con h-1
      { diaSemana: 'MIERCOLES', horaInicio: '14:00', horaFin: '15:30' },
      { diaSemana: 'MIERCOLES', horaInicio: '15:00', horaFin: '16:00' }, // choca interno con bloque 2
    ]);
    expect(check.tieneConflictos).toBe(true);
    expect(check.cantidadConflictos).toBe(2);
    expect(check.conflictos[0].origen).toBe('EXISTENTE');
    expect(check.conflictos[1].origen).toBe('INTERNO');
  });

  // HU-47 (#432, #433): Horario semanal estructurado y ordenado
  it('#433: getHorarioSemanal agrupa lunes a sábado y ordena cronológicamente por día y hora', async () => {
    mockHorarioRepo.find.mockResolvedValue([
      { id: 'h-vie', curso_materia_id: 'cm-1', dia_semana: 'VIERNES', hora_inicio: '09:00:00', hora_fin: '10:00:00', cursoMateria: cmSample },
      { id: 'h-lun-2', curso_materia_id: 'cm-1', dia_semana: 'LUNES', hora_inicio: '10:30:00', hora_fin: '12:00:00', cursoMateria: cmSample },
      { id: 'h-lun-1', curso_materia_id: 'cm-1', dia_semana: 'LUNES', hora_inicio: '08:00:00', hora_fin: '09:30:00', cursoMateria: cmSample },
    ]);

    const semanal = await service.getHorarioSemanal();
    expect(semanal.totalHorarios).toBe(3);
    expect(semanal.dias.length).toBe(6);
    expect(semanal.dias[0].dia).toBe('LUNES');
    expect(semanal.dias[0].horarios.map((h) => h.id)).toEqual(['h-lun-1', 'h-lun-2']);
    expect(semanal.dias[4].dia).toBe('VIERNES');
    expect(semanal.dias[4].horarios.map((h) => h.id)).toEqual(['h-vie']);
    expect(semanal.dias[5].dia).toBe('SABADO');
    expect(semanal.dias[5].horarios).toEqual([]);
  });
});
