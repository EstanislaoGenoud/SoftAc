import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { TENANT_CONNECTION } from '../../core/tenant/tenant.provider.js';
import { CreateAgendaEventoDto } from './dto/create-agenda-evento.dto.js';
import { AgendaEvento, TipoEventoAgenda } from './entities/agenda-evento.entity.js';

function isValidCalendarDate(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

@Injectable()
export class AgendaService {
  private readonly agendaRepo: Repository<AgendaEvento>;

  constructor(@Inject(TENANT_CONNECTION) private readonly dataSource: DataSource) {
    this.agendaRepo = this.dataSource.getRepository(AgendaEvento);
  }

  private sortEvents(events: AgendaEvento[]): AgendaEvento[] {
    return [...events].sort((a, b) => {
      const dateCmp = String(a.fecha || '').localeCompare(String(b.fecha || ''));
      if (dateCmp !== 0) return dateCmp;
      const timeA = a.hora || '99:99';
      const timeB = b.hora || '99:99';
      return timeA.localeCompare(timeB);
    });
  }

  async findAll(fecha?: string): Promise<AgendaEvento[]> {
    if (fecha && !isValidCalendarDate(fecha)) {
      throw new BadRequestException('Ingresá una fecha válida (YYYY-MM-DD).');
    }
    const events = await this.agendaRepo.find({
      ...(fecha ? { where: { fecha } } : {}),
    });
    return this.sortEvents(events);
  }

  async findToday(fecha?: string): Promise<AgendaEvento[]> {
    const targetDate = fecha || getTodayDateString();
    return this.findAll(targetDate);
  }

  async create(dto: CreateAgendaEventoDto): Promise<AgendaEvento> {
    const titulo = String(dto.titulo || '').trim();
    const fecha = String(dto.fecha || '').trim();
    const hora = dto.hora ? String(dto.hora).trim() : null;
    const escuelaCurso = dto.escuelaCurso ? String(dto.escuelaCurso).trim() : null;
    const detalle = dto.detalle ? String(dto.detalle).trim() : null;

    if (!titulo) {
      throw new BadRequestException('El título del evento es obligatorio.');
    }
    if (!isValidCalendarDate(fecha)) {
      throw new BadRequestException('Ingresá una fecha válida.');
    }
    if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) {
      throw new BadRequestException('Ingresá una hora válida (HH:mm).');
    }

    const tipo =
      dto.tipo && Object.values(TipoEventoAgenda).includes(dto.tipo)
        ? dto.tipo
        : TipoEventoAgenda.EVENTO;

    const entity = this.agendaRepo.create({
      id: uuidv4(),
      titulo,
      fecha,
      tipo,
      hora: hora || null,
      escuela_curso: escuelaCurso || null,
      detalle: detalle || null,
    });

    return this.agendaRepo.save(entity);
  }

  async remove(id: string) {
    const existing = await this.agendaRepo.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Evento de agenda no encontrado.');
    }
    await this.agendaRepo.delete({ id });
    return { deleted: true, id };
  }
}
