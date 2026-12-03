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
import {
  BloqueHorarioVerificacionDto,
  CreateHorarioDto,
  DIAS_SEMANA_VALIDOS,
  ETIQUETAS_DIAS_SEMANA,
  ORDEN_DIAS_SEMANA,
} from './dto/create-horario.dto.js';
import { Horario } from './entities/horario.entity.js';

export const MIN_START_MINUTES = 7 * 60; // 07:00
export const MAX_END_MINUTES = 23 * 60;  // 23:00
export const MIN_DURATION_MINUTES = 30;

export function parseTimeToMinutes(timeStr: string): number {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(timeStr || '').trim());
  if (!match) return -1;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return -1;
  return hours * 60 + minutes;
}

export function formatTimeShort(timeStr: string): string {
  const mins = parseTimeToMinutes(timeStr);
  if (mins < 0) return String(timeStr || '');
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function normalizeDiaSemana(dia: string): string {
  const upper = String(dia || '').trim().toUpperCase();
  const aliases: Record<string, string> = {
    LUNES: 'LUNES',
    MARTES: 'MARTES',
    MIERCOLES: 'MIERCOLES',
    'MIÉRCOLES': 'MIERCOLES',
    JUEVES: 'JUEVES',
    VIERNES: 'VIERNES',
    SABADO: 'SABADO',
    'SÁBADO': 'SABADO',
    DOMINGO: 'DOMINGO',
  };
  return aliases[upper] || upper;
}

export function bloquesSeSuperponen(
  a: { diaSemana: string; horaInicio: string; horaFin: string },
  b: { diaSemana: string; horaInicio: string; horaFin: string },
): boolean {
  if (normalizeDiaSemana(a.diaSemana) !== normalizeDiaSemana(b.diaSemana)) return false;
  const startA = parseTimeToMinutes(a.horaInicio);
  const endA = parseTimeToMinutes(a.horaFin);
  const startB = parseTimeToMinutes(b.horaInicio);
  const endB = parseTimeToMinutes(b.horaFin);
  if (startA < 0 || endA < 0 || startB < 0 || endB < 0) return false;
  // Bloques consecutivos (endA === startB o endB === startA) NO se superponen
  return startA < endB && startB < endA;
}

export interface HorarioEnriquecido {
  id: string;
  curso_materia_id: string;
  dia_semana: string;
  hora_inicio: string;
  hora_fin: string;
  escuela_id: string | null;
  curso_id: string | null;
  materia_id: string | null;
  escuela: { id: string; nombre: string } | null;
  curso: { id: string; nombre: string } | null;
  materia: { id: string; nombre: string } | null;
  cursoMateria?: CursoMateria;
}

const HORARIO_RELATIONS = [
  'cursoMateria',
  'cursoMateria.curso',
  'cursoMateria.curso.escuela',
  'cursoMateria.materia',
];

@Injectable()
export class HorariosService {
  private horarioRepo: Repository<Horario>;
  private cursoMateriaRepo: Repository<CursoMateria>;

  constructor(@Inject(TENANT_CONNECTION) private dataSource: DataSource) {
    this.horarioRepo = this.dataSource.getRepository(Horario);
    this.cursoMateriaRepo = this.dataSource.getRepository(CursoMateria);
  }

  // Enriquecer la entidad Horario con escuela, curso y materia (#424, #425, #426)
  enriquecerHorario(h: Horario): HorarioEnriquecido {
    const cm = h.cursoMateria;
    const curso = cm?.curso;
    const escuela = curso?.escuela;
    const materia = cm?.materia;

    return {
      id: h.id,
      curso_materia_id: h.curso_materia_id,
      dia_semana: normalizeDiaSemana(h.dia_semana),
      hora_inicio: formatTimeShort(h.hora_inicio),
      hora_fin: formatTimeShort(h.hora_fin),
      escuela_id: escuela?.id ?? curso?.escuela_id ?? null,
      curso_id: curso?.id ?? cm?.curso_id ?? null,
      materia_id: materia?.id ?? cm?.materia_id ?? null,
      escuela: escuela ? { id: escuela.id, nombre: escuela.nombre } : null,
      curso: curso ? { id: curso.id, nombre: curso.nombre } : null,
      materia: materia ? { id: materia.id, nombre: materia.nombre } : null,
      ...(cm ? { cursoMateria: cm } : {}),
    };
  }

  ordenarHorarios<T extends { dia_semana: string; hora_inicio: string }>(horarios: T[]): T[] {
    return [...horarios].sort((a, b) => {
      const ordenDiaA = ORDEN_DIAS_SEMANA[normalizeDiaSemana(a.dia_semana)] ?? 99;
      const ordenDiaB = ORDEN_DIAS_SEMANA[normalizeDiaSemana(b.dia_semana)] ?? 99;
      if (ordenDiaA !== ordenDiaB) return ordenDiaA - ordenDiaB;
      return parseTimeToMinutes(a.hora_inicio) - parseTimeToMinutes(b.hora_inicio);
    });
  }

  // HU-46 (#421, #422, #423): Validar día y rango horario de un bloque
  private validarBloque(diaSemanaRaw: string, horaInicio: string, horaFin: string) {
    const diaSemana = normalizeDiaSemana(diaSemanaRaw);
    if (!DIAS_SEMANA_VALIDOS.includes(diaSemana as (typeof DIAS_SEMANA_VALIDOS)[number])) {
      throw new BadRequestException('Solo se permiten días de lunes a sábado.');
    }

    const startMin = parseTimeToMinutes(horaInicio);
    const endMin = parseTimeToMinutes(horaFin);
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

    return {
      diaSemana,
      horaInicio: formatTimeShort(horaInicio),
      horaFin: formatTimeShort(horaFin),
    };
  }

  // HU-46 (#424, #425, #426): Resolver y validar relación Escuela -> Curso -> Materia
  private async resolverCursoMateria(data: CreateHorarioDto): Promise<CursoMateria> {
    let cursoMateria: CursoMateria | null = null;

    if (data.cursoMateriaId) {
      cursoMateria = await this.cursoMateriaRepo.findOne({
        where: { id: data.cursoMateriaId },
        relations: ['curso', 'curso.escuela', 'materia'],
      });
    } else if (data.cursoId) {
      const candidates = await this.cursoMateriaRepo.find({
        where: {
          curso_id: data.cursoId,
          ...(data.materiaId ? { materia_id: data.materiaId } : {}),
        },
        relations: ['curso', 'curso.escuela', 'materia'],
      });
      if (candidates.length > 1 && !data.materiaId) {
        throw new BadRequestException(
          'El curso tiene más de una materia asignada. Indicá materiaId o cursoMateriaId.',
        );
      }
      cursoMateria = candidates[0] ?? null;
    } else {
      throw new BadRequestException('Debés indicar cursoMateriaId o cursoId para registrar el horario.');
    }

    if (!cursoMateria) {
      throw new NotFoundException('La materia del curso indicada no existe.');
    }

    if (data.cursoId && cursoMateria.curso_id && cursoMateria.curso_id !== data.cursoId) {
      throw new BadRequestException('El cursoMateriaId indicado no pertenece al curso especificado.');
    }
    if (data.materiaId && cursoMateria.materia_id && cursoMateria.materia_id !== data.materiaId) {
      throw new BadRequestException('El cursoMateriaId indicado no corresponde a la materia especificada.');
    }
    if (data.escuelaId && cursoMateria.curso?.escuela_id && cursoMateria.curso.escuela_id !== data.escuelaId) {
      throw new BadRequestException('El curso indicado no pertenece a la escuela especificada.');
    }

    return cursoMateria;
  }

  // HU-46 (#420-#428, #430): Registrar horario de un curso validando conflictos
  async create(data: CreateHorarioDto): Promise<HorarioEnriquecido> {
    const { diaSemana, horaInicio, horaFin } = this.validarBloque(
      data.diaSemana,
      data.horaInicio,
      data.horaFin,
    );

    const cursoMateria = await this.resolverCursoMateria(data);

    // #430: Detectar conflictos contra cualquier horario existente del docente en el mismo día
    const mismosDia = await this.horarioRepo.find({
      where: { dia_semana: diaSemana },
      relations: HORARIO_RELATIONS,
    });
    const superpuesto = mismosDia.find((h) =>
      bloquesSeSuperponen(
        { diaSemana, horaInicio, horaFin },
        { diaSemana: h.dia_semana, horaInicio: h.hora_inicio, horaFin: h.hora_fin },
      ),
    );

    if (superpuesto) {
      const cursoNombre = superpuesto.cursoMateria?.curso?.nombre || 'otro curso';
      const escuelaNombre = superpuesto.cursoMateria?.curso?.escuela?.nombre;
      const ubicacion = escuelaNombre ? `${cursoNombre} (${escuelaNombre})` : cursoNombre;
      throw new ConflictException(
        `El bloque se superpone con un horario existente (${diaSemana} ${formatTimeShort(superpuesto.hora_inicio)}-${formatTimeShort(superpuesto.hora_fin)} en ${ubicacion}).`,
      );
    }

    const horario = this.horarioRepo.create({
      id: uuidv4(),
      curso_materia_id: cursoMateria.id,
      dia_semana: diaSemana,
      hora_inicio: horaInicio,
      hora_fin: horaFin,
    });
    const guardado = await this.horarioRepo.save(horario);
    guardado.cursoMateria = cursoMateria;

    return this.enriquecerHorario(guardado);
  }

  // HU-46 (#430): Verificar conflictos de uno o múltiples bloques contra el calendario actual
  async detectarConflictos(
    bloques: BloqueHorarioVerificacionDto[],
    excluirHorarioId?: string,
  ) {
    const existentes = await this.findAll();
    const existentesFiltrados = excluirHorarioId
      ? existentes.filter((h) => h.id !== excluirHorarioId)
      : existentes;

    const conflictos: Array<{
      indiceBloque: number;
      origen: 'EXISTENTE' | 'INTERNO';
      mensaje: string;
      horarioEnConflicto: any;
    }> = [];

    for (let i = 0; i < bloques.length; i++) {
      const actual = bloques[i];
      const dia = normalizeDiaSemana(actual.diaSemana);
      const inicio = formatTimeShort(actual.horaInicio);
      const fin = formatTimeShort(actual.horaFin);

      // 1. Conflicto contra bloques existentes en BD
      for (const existente of existentesFiltrados) {
        if (
          bloquesSeSuperponen(
            { diaSemana: dia, horaInicio: inicio, horaFin: fin },
            {
              diaSemana: existente.dia_semana,
              horaInicio: existente.hora_inicio,
              horaFin: existente.hora_fin,
            },
          )
        ) {
          conflictos.push({
            indiceBloque: i,
            origen: 'EXISTENTE',
            mensaje: `Se superpone con ${existente.curso?.nombre || 'un curso existente'} (${dia} ${existente.hora_inicio}-${existente.hora_fin}).`,
            horarioEnConflicto: existente,
          });
        }
      }

      // 2. Conflicto interno entre los bloques enviados en la misma solicitud
      for (let j = 0; j < i; j++) {
        const previo = bloques[j];
        if (
          bloquesSeSuperponen(
            { diaSemana: dia, horaInicio: inicio, horaFin: fin },
            {
              diaSemana: previo.diaSemana,
              horaInicio: previo.horaInicio,
              horaFin: previo.horaFin,
            },
          )
        ) {
          conflictos.push({
            indiceBloque: i,
            origen: 'INTERNO',
            mensaje: `El bloque ${i + 1} se superpone con el bloque ${j + 1} (${dia} ${formatTimeShort(previo.horaInicio)}-${formatTimeShort(previo.horaFin)}).`,
            horarioEnConflicto: { indiceBloque: j, ...previo },
          });
        }
      }
    }

    return {
      tieneConflictos: conflictos.length > 0,
      cantidadConflictos: conflictos.length,
      conflictos,
    };
  }

  // HU-47 (#433): Listar todos los horarios del docente ordenados y con escuela/curso/materia
  async findAll(): Promise<HorarioEnriquecido[]> {
    const horarios = await this.horarioRepo.find({
      relations: HORARIO_RELATIONS,
    });
    return this.ordenarHorarios(horarios.map((h) => this.enriquecerHorario(h)));
  }

  async findByCursoMateria(cursoMateriaId: string): Promise<HorarioEnriquecido[]> {
    const horarios = await this.horarioRepo.find({
      where: { curso_materia_id: cursoMateriaId },
      relations: HORARIO_RELATIONS,
    });
    return this.ordenarHorarios(horarios.map((h) => this.enriquecerHorario(h)));
  }

  async findByCurso(cursoId: string): Promise<HorarioEnriquecido[]> {
    const cursoMaterias = await this.cursoMateriaRepo.find({
      where: { curso_id: cursoId },
    });
    if (cursoMaterias.length === 0) return [];
    const ids = new Set(cursoMaterias.map((cm) => cm.id));
    const todos = await this.findAll();
    return todos.filter((h) => ids.has(h.curso_materia_id));
  }

  // HU-47 (#432, #433): Visualizar horario semanal estructurado de lunes a sábado
  async getHorarioSemanal() {
    const todos = await this.findAll();
    const dias = DIAS_SEMANA_VALIDOS.map((dia) => ({
      dia,
      etiqueta: ETIQUETAS_DIAS_SEMANA[dia],
      orden: ORDEN_DIAS_SEMANA[dia],
      horarios: todos.filter((h) => h.dia_semana === dia),
    }));

    return {
      totalHorarios: todos.length,
      dias,
      horarios: todos,
    };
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
