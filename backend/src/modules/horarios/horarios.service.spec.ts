import { describe, it, expect, beforeEach, vi } from 'vitest';
import { HorariosService } from './horarios.service.js';

describe('HorariosService', () => {
  let service: HorariosService;
  let mockHorarioRepo: any;
  let mockCursoMateriaRepo: any;

  beforeEach(() => {
    mockHorarioRepo = {
      create: vi.fn((dto) => dto),
      save: vi.fn(async (entity) => entity),
      find: vi.fn(async () => []),
      findOne: vi.fn(async () => null),
      delete: vi.fn(async () => ({ affected: 1 })),
    };

    mockCursoMateriaRepo = {
      findOne: vi.fn(async ({ where }) =>
        where.id === 'cm-1' ? { id: 'cm-1', curso_id: 'curso-1' } : null,
      ),
    };

    const mockDataSource: any = {
      getRepository: vi.fn((entity) => {
        if (entity?.name === 'CursoMateria') return mockCursoMateriaRepo;
        return mockHorarioRepo;
      }),
    };

    service = new HorariosService(mockDataSource);
  });

  it('crea un bloque horario válido de lunes a sábado', async () => {
    const res = await service.create({
      cursoMateriaId: 'cm-1',
      diaSemana: 'LUNES',
      horaInicio: '08:00',
      horaFin: '09:30',
    });

    expect(res.dia_semana).toBe('LUNES');
    expect(res.hora_inicio).toBe('08:00');
    expect(res.hora_fin).toBe('09:30');
    expect(mockHorarioRepo.save).toHaveBeenCalled();
  });

  it('rechaza días inválidos (DOMINGO)', async () => {
    await expect(
      service.create({
        cursoMateriaId: 'cm-1',
        diaSemana: 'DOMINGO',
        horaInicio: '08:00',
        horaFin: '09:00',
      }),
    ).rejects.toThrow('lunes a sábado');
  });

  it('rechaza bloques con duración menor a 30 minutos o fin anterior al inicio', async () => {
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

  it('detecta superposición con un horario existente del mismo día', async () => {
    mockHorarioRepo.find.mockResolvedValue([
      {
        id: 'h-1',
        curso_materia_id: 'cm-2',
        dia_semana: 'LUNES',
        hora_inicio: '08:00:00',
        hora_fin: '10:00:00',
        cursoMateria: { curso: { nombre: '2do B' } },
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

  it('permite bloques consecutivos sin superposición', async () => {
    mockHorarioRepo.find.mockResolvedValue([
      {
        id: 'h-1',
        curso_materia_id: 'cm-2',
        dia_semana: 'LUNES',
        hora_inicio: '08:00:00',
        hora_fin: '10:00:00',
      },
    ]);

    const res = await service.create({
      cursoMateriaId: 'cm-1',
      diaSemana: 'LUNES',
      horaInicio: '10:00',
      horaFin: '11:30',
    });

    expect(res.hora_inicio).toBe('10:00');
  });
});
