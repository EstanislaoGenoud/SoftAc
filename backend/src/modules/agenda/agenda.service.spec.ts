import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AgendaService } from './agenda.service.js';
import { TipoEventoAgenda } from './entities/agenda-evento.entity.js';

describe('AgendaService', () => {
  let service: AgendaService;
  let mockRepo: any;

  beforeEach(() => {
    mockRepo = {
      find: vi.fn(async () => []),
      findOne: vi.fn(async () => null),
      create: vi.fn((data) => ({ ...data })),
      save: vi.fn(async (entity) => entity),
      delete: vi.fn(async () => ({ affected: 1 })),
    };

    const mockDataSource: any = {
      getRepository: vi.fn(() => mockRepo),
    };

    service = new AgendaService(mockDataSource);
  });

  it('crea un evento de agenda válido con todos sus campos', async () => {
    const created = await service.create({
      titulo: 'Parcial Matemática',
      fecha: '2026-12-10',
      tipo: TipoEventoAgenda.EXAMEN,
      hora: '08:30',
      escuelaCurso: 'ISFT 118 · 3°B',
      detalle: 'Unidad 1 y 2',
    });

    expect(created.id).toBeTruthy();
    expect(created.titulo).toBe('Parcial Matemática');
    expect(created.escuela_curso).toBe('ISFT 118 · 3°B');
    expect(mockRepo.save).toHaveBeenCalled();
  });

  it('rechaza fechas calendario inválidas u horas fuera de rango', async () => {
    await expect(
      service.create({ titulo: 'Test', fecha: '2026-02-30' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.create({ titulo: 'Test', fecha: '2026-12-10', hora: '25:99' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('ordena los eventos por fecha y hora (sin hora al final del día)', async () => {
    mockRepo.find.mockResolvedValue([
      { id: '1', titulo: 'Sin hora', fecha: '2026-12-10', hora: null },
      { id: '2', titulo: 'Tarde', fecha: '2026-12-10', hora: '14:00' },
      { id: '3', titulo: 'Mañana', fecha: '2026-12-10', hora: '08:30' },
    ]);

    const res = await service.findAll();
    expect(res.map((e) => e.id)).toEqual(['3', '2', '1']);
  });

  it('elimina un evento existente o lanza 404 si no existe', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'ev-1' });
    const removed = await service.remove('ev-1');
    expect(removed).toEqual({ deleted: true, id: 'ev-1' });

    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.remove('inexistente')).rejects.toBeInstanceOf(NotFoundException);
  });
});
