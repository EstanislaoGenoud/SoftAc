import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { TENANT_CONNECTION } from '../../core/tenant/tenant.provider.js';
import { CursoMateria } from '../cursos/entities/curso-materia.entity.js';
import { CreateHorarioDto, DIAS_SEMANA_VALIDOS } from './dto/create-horario.dto.js';
import { Horario } from './entities/horario.entity.js';

const MIN_START_MINUTES = 7 * 60; // 07:00
const MAX_END_MINUTES = 23 * 60;  // 23:00
const MIN_DURATION_MINUTES = 30;

function parseMinutes(timeStr: string): number {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(timeStr || '').trim());
  if (!match) return -1;
  return Number(match[1]) * 60 + Number(match[2]);
}

@Injectable()
export class HorariosService {
  private horarioRepo: Repository<Horario>;
  private cursoMateriaRepo: Repository<CursoMateria>;

  constructor(@Inject(TENANT_CONNECTION) private dataSource: DataSource) {
    this.horarioRepo = this.dataSource.getRepository(Horario);
    this.cursoMateriaRepo = this.dataSource.getRepository(CursoMateria);
  }

  async create(data: CreateHorarioDto) {
    const diaSemana = String(data.diaSemana || '').trim().toUpperCase();
    if (!DIAS_SEMANA_VALIDOS.includes(diaSemana as (typeof DIAS_SEMANA_VALIDOS)[number])) {
      throw new BadRequestException('Solo se permiten días de lunes a sábado.');
    }

    const startMin = parseMinutes(data.horaInicio);
    const endMin = parseMinutes(data.horaFin);
    if (startMin < MIN_START_MINUTES || startMin > MAX_END_MINUTES) {
      throw new BadRequestException('La hora de inicio debe estar entre 07:00 y 23:00.');
    }
    if (endMin < MIN_START_MINUTES || endMin > MAX_END_MINUTES) {
      throw new BadRequestException('La hora de fin debe estar entre 07:00 y 23:00.');
    }
    if (endMin <= startMin) {
      throw new BadRequestException('La hora de fin debe ser posterior a la hora de inicio.');
    }
    if (endMin - startMin < MIN_DURATION_MINUTES) {
      throw new BadRequestException('La duración mínima del bloque es de 30 minutos.');
    }

    const cursoMateria = await this.cursoMateriaRepo.findOne({
      where: { id: data.cursoMateriaId },
    });
    if (!cursoMateria) {
      throw new NotFoundException('La materia del curso indicada no existe.');
    }

    // Verificar superposición con cualquier horario existente del docente en el mismo día
    const mismosDia = await this.horarioRepo.find({
      where: { dia_semana: diaSemana },
      relations: ['cursoMateria', 'cursoMateria.curso'],
    });
    const superpuesto = mismosDia.find((h) => {
      const hStart = parseMinutes(h.hora_inicio);
      const hEnd = parseMinutes(h.hora_fin);
      return startMin < hEnd && hStart < endMin;
    });
    if (superpuesto) {
      const cursoNombre = superpuesto.cursoMateria?.curso?.nombre || 'otro curso';
      throw new ConflictException(
        `El bloque se superpone con un horario existente (${diaSemana} ${superpuesto.hora_inicio.slice(0, 5)}-${superpuesto.hora_fin.slice(0, 5)} en ${cursoNombre}).`,
      );
    }

    const horario = this.horarioRepo.create({
      id: uuidv4(),
      curso_materia_id: data.cursoMateriaId,
      dia_semana: diaSemana,
      hora_inicio: data.horaInicio,
      hora_fin: data.horaFin,
    });
    return this.horarioRepo.save(horario);
  }

  async findAll() {
    return this.horarioRepo.find({
      relations: ['cursoMateria', 'cursoMateria.curso', 'cursoMateria.materia'],
    });
  }

  async findByCursoMateria(cursoMateriaId: string) {
    return this.horarioRepo.find({ where: { curso_materia_id: cursoMateriaId } });
  }

  async remove(id: string) {
    const horario = await this.horarioRepo.findOne({ where: { id } });
    if (!horario) {
      throw new NotFoundException('Horario no encontrado.');
    }
    await this.horarioRepo.delete({ id });
    return { deleted: true, id };
  }
}
