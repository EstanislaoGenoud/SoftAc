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
import { Inscripcion } from '../alumnos/entities/inscripcion.entity.js';
import { Clase } from '../clases/entities/clase.entity.js';
import {
  HorarioEnriquecido,
  HorariosService,
  normalizeDiaSemana,
  parseTimeToMinutes,
} from './horarios.service.js';

export const MARGEN_INICIO_MINUTOS = 10;

export type EstadoDeteccionHorario = 'EN_CURSO' | 'PROXIMA' | 'SIN_CLASE' | 'CONFLICTO';

export interface ContextoTemporal {
  fecha: string;          // YYYY-MM-DD (#444)
  hora: string;           // HH:mm (#445)
  minutosActuales: number;
  diaSemana: string;      // LUNES..SABADO | DOMINGO (#446)
}

export interface ResultadoDeteccionCurso {
  estado: EstadoDeteccionHorario;
  contexto: ContextoTemporal;
  enMargenPrevio: boolean;
  minutosParaInicio: number | null;
  cursoActual: HorarioEnriquecido | null;
  proximaClase: HorarioEnriquecido | null;
  conflictos: HorarioEnriquecido[];
  mensaje: string;
}

const DIAS_POR_JS_DAY = [
  'DOMINGO',
  'LUNES',
  'MARTES',
  'MIERCOLES',
  'JUEVES',
  'VIERNES',
  'SABADO',
] as const;

// HU-48 (#443-#455) y HU-49 (#456, #458): Servicio de detección automática de curso/clase actual
@Injectable()
export class HorarioDetectorService {
  private readonly claseRepo: Repository<Clase>;
  private readonly inscripcionRepo: Repository<Inscripcion>;

  constructor(
    @Inject(TENANT_CONNECTION) private readonly dataSource: DataSource,
    private readonly horariosService: HorariosService,
  ) {
    this.claseRepo = this.dataSource.getRepository(Clase);
    this.inscripcionRepo = this.dataSource.getRepository(Inscripcion);
  }

  // #444 Obtener fecha actual, #445 Obtener hora actual, #446 Obtener día de la semana
  obtenerContextoTemporal(params?: {
    fecha?: string;
    hora?: string;
    fechaHora?: Date | string;
  }): ContextoTemporal {
    let baseDate = new Date();

    if (params?.fechaHora) {
      const parsed = params.fechaHora instanceof Date ? params.fechaHora : new Date(params.fechaHora);
      if (Number.isNaN(parsed.getTime())) {
        throw new BadRequestException('El parámetro fechaHora no tiene un formato válido.');
      }
      baseDate = parsed;
    }

    // #444: Fecha actual (YYYY-MM-DD)
    let fecha: string;
    let diaSemana: string;
    if (params?.fecha) {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(params.fecha.trim());
      if (!match) {
        throw new BadRequestException('El parámetro fecha debe tener formato YYYY-MM-DD.');
      }
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const localDate = new Date(year, month - 1, day, 12, 0, 0);
      if (
        localDate.getFullYear() !== year ||
        localDate.getMonth() !== month - 1 ||
        localDate.getDate() !== day
      ) {
        throw new BadRequestException('La fecha indicada no es una fecha calendario válida.');
      }
      fecha = params.fecha.trim();
      // #446: Día de la semana correspondiente a la fecha
      diaSemana = DIAS_POR_JS_DAY[localDate.getDay()];
    } else {
      const y = baseDate.getFullYear();
      const m = String(baseDate.getMonth() + 1).padStart(2, '0');
      const d = String(baseDate.getDate()).padStart(2, '0');
      fecha = `${y}-${m}-${d}`;
      // #446: Día de la semana actual
      diaSemana = DIAS_POR_JS_DAY[baseDate.getDay()];
    }

    // #445: Hora actual (HH:mm) y minutos desde 00:00
    let hora: string;
    let minutosActuales: number;
    if (params?.hora) {
      const mins = parseTimeToMinutes(params.hora);
      if (mins < 0) {
        throw new BadRequestException('El parámetro hora debe tener formato válido HH:mm.');
      }
      minutosActuales = mins;
      hora = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    } else {
      const hh = baseDate.getHours();
      const mm = baseDate.getMinutes();
      minutosActuales = hh * 60 + mm;
      hora = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }

    return { fecha, hora, minutosActuales, diaSemana };
  }

  // #452, #453, #454: Lógica pura de detección evaluable para cualquier fecha/hora (#455)
  detectarEnContexto(
    horarios: HorarioEnriquecido[],
    contexto: ContextoTemporal,
    margenPrevioMinutos: number = MARGEN_INICIO_MINUTOS,
  ): ResultadoDeteccionCurso {
    if (contexto.diaSemana === 'DOMINGO') {
      return {
        estado: 'SIN_CLASE',
        contexto,
        enMargenPrevio: false,
        minutosParaInicio: null,
        cursoActual: null,
        proximaClase: null,
        conflictos: [],
        mensaje: 'Hoy es domingo; no hay cursada programada.',
      };
    }

    const delDia = horarios
      .filter((h) => normalizeDiaSemana(h.dia_semana) === contexto.diaSemana)
      .map((h) => ({
        horario: h,
        inicio: parseTimeToMinutes(h.hora_inicio),
        fin: parseTimeToMinutes(h.hora_fin),
      }))
      .filter((item) => item.inicio >= 0 && item.fin > item.inicio)
      .sort((a, b) => a.inicio - b.inicio);

    // 1. Clases actualmente en curso: [inicio, fin)
    const enCurso = delDia.filter(
      (item) => contexto.minutosActuales >= item.inicio && contexto.minutosActuales < item.fin,
    );

    // #453: Manejar múltiples coincidencias sin elegir arbitrariamente
    if (enCurso.length > 1) {
      return {
        estado: 'CONFLICTO',
        contexto,
        enMargenPrevio: false,
        minutosParaInicio: null,
        cursoActual: null,
        proximaClase: null,
        conflictos: enCurso.map((item) => item.horario),
        mensaje: 'Se detectaron múltiples horarios superpuestos en este momento. Revisá la planificación.',
      };
    }

    if (enCurso.length === 1) {
      const actual = enCurso[0].horario;
      const siguiente =
        delDia.find(
          (item) => item.horario.id !== actual.id && item.inicio > contexto.minutosActuales,
        )?.horario ?? null;

      return {
        estado: 'EN_CURSO',
        contexto,
        enMargenPrevio: false,
        minutosParaInicio: 0,
        cursoActual: actual,
        proximaClase: siguiente,
        conflictos: [],
        mensaje: `Clase en curso: ${actual.curso?.nombre || 'Curso'} (${actual.hora_inicio} a ${actual.hora_fin}).`,
      };
    }

    // 2. Clases dentro del margen previo de inicio (10 minutos antes)
    const enMargen = delDia.filter(
      (item) =>
        contexto.minutosActuales >= item.inicio - margenPrevioMinutos &&
        contexto.minutosActuales < item.inicio,
    );

    // #453: Múltiples coincidencias también en margen previo
    if (enMargen.length > 1) {
      return {
        estado: 'CONFLICTO',
        contexto,
        enMargenPrevio: true,
        minutosParaInicio: null,
        cursoActual: null,
        proximaClase: null,
        conflictos: enMargen.map((item) => item.horario),
        mensaje: 'Se detectaron múltiples clases por comenzar al mismo tiempo.',
      };
    }

    if (enMargen.length === 1) {
      const actual = enMargen[0].horario;
      const minutosParaInicio = enMargen[0].inicio - contexto.minutosActuales;
      const siguiente =
        delDia.find(
          (item) => item.horario.id !== actual.id && item.inicio > enMargen[0].inicio,
        )?.horario ?? null;

      return {
        estado: 'EN_CURSO',
        contexto,
        enMargenPrevio: true,
        minutosParaInicio,
        cursoActual: actual,
        proximaClase: siguiente,
        conflictos: [],
        mensaje: `Próxima clase lista para comenzar en ${minutosParaInicio} min: ${actual.curso?.nombre || 'Curso'}.`,
      };
    }

    // 3. #452: Ausencia de coincidencias activas -> buscar próxima clase del día o informar sin clase
    const proxima = delDia.find((item) => item.inicio > contexto.minutosActuales)?.horario ?? null;
    if (proxima) {
      const minutosParaInicio = parseTimeToMinutes(proxima.hora_inicio) - contexto.minutosActuales;
      return {
        estado: 'PROXIMA',
        contexto,
        enMargenPrevio: false,
        minutosParaInicio,
        cursoActual: null,
        proximaClase: proxima,
        conflictos: [],
        mensaje: `Próxima clase hoy a las ${proxima.hora_inicio}: ${proxima.curso?.nombre || 'Curso'}.`,
      };
    }

    return {
      estado: 'SIN_CLASE',
      contexto,
      enMargenPrevio: false,
      minutosParaInicio: null,
      cursoActual: null,
      proximaClase: null,
      conflictos: [],
      mensaje: 'Sin clase en este momento. Hoy no quedan horarios de cursada.',
    };
  }

  // HU-48 (#443-#454): Detectar automáticamente el curso actual del docente
  async detectarCursoActual(params?: {
    fecha?: string;
    hora?: string;
    fechaHora?: Date | string;
  }): Promise<ResultadoDeteccionCurso> {
    const contexto = this.obtenerContextoTemporal(params);
    const horarios = await this.horariosService.findAll();
    return this.detectarEnContexto(horarios, contexto);
  }

  // HU-49 (#456, #458): Integrar detector de horario para acceder directamente a la clase actual
  async obtenerAccesoClaseActual(params?: {
    fecha?: string;
    hora?: string;
    fechaHora?: Date | string;
  }) {
    const deteccion = await this.detectarCursoActual(params);

    if (deteccion.estado !== 'EN_CURSO' || !deteccion.cursoActual) {
      return {
        ...deteccion,
        accesoDirectoDisponible: false,
        cantidadAlumnos: 0,
        claseHoy: null,
        rutas: null,
      };
    }

    const activo = deteccion.cursoActual;
    const [claseHoy, cantidadAlumnos] = await Promise.all([
      this.claseRepo.findOne({
        where: {
          curso_materia_id: activo.curso_materia_id,
          fecha: deteccion.contexto.fecha,
        },
        order: { created_at: 'DESC' },
      }),
      this.inscripcionRepo.count({
        where: {
          curso_materia_id: activo.curso_materia_id,
          estado: 'REGULAR',
        },
      }),
    ]);

    const rutaCurso =
      activo.escuela_id && activo.curso_id
        ? `/escuelas/${activo.escuela_id}/cursos/${activo.curso_id}`
        : null;

    return {
      ...deteccion,
      accesoDirectoDisponible: true,
      cantidadAlumnos,
      claseHoy,
      rutas: rutaCurso
        ? {
            curso: rutaCurso,
            asistencia: `${rutaCurso}/asistencia`,
            libroTemas: `${rutaCurso}/asistencia`,
          }
        : null,
    };
  }

  // HU-49 (#458, #468): Iniciar o abrir la clase actual (crea la clase del día vinculada al horario si aún no existe)
  async iniciarClaseActual(params?: {
    fecha?: string;
    hora?: string;
    fechaHora?: Date | string;
    tema?: string;
    observaciones?: string;
  }) {
    const acceso = await this.obtenerAccesoClaseActual(params);

    if (acceso.estado === 'CONFLICTO') {
      throw new ConflictException(acceso.mensaje);
    }
    if (acceso.estado !== 'EN_CURSO' || !acceso.cursoActual) {
      throw new NotFoundException('No hay una clase en curso ni próxima a iniciar en este momento.');
    }

    if (acceso.claseHoy) {
      return {
        creada: false,
        clase: acceso.claseHoy,
        ...acceso,
      };
    }

    const nuevaClase = this.claseRepo.create({
      id: uuidv4(),
      curso_materia_id: acceso.cursoActual.curso_materia_id,
      horario_id: acceso.cursoActual.id,
      fecha: acceso.contexto.fecha,
      estado: 'DICTADA',
      tema: params?.tema?.trim() || null,
      observaciones: params?.observaciones?.trim() || null,
    });
    const claseGuardada = await this.claseRepo.save(nuevaClase);

    return {
      creada: true,
      clase: claseGuardada,
      ...acceso,
      claseHoy: claseGuardada,
    };
  }
}
