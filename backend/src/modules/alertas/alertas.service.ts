import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, In, Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { TENANT_CONNECTION } from '../../core/tenant/tenant.provider.js';
import { Alerta } from './entities/alerta.entity.js';
import { ConfiguracionAlerta } from './entities/configuracion-alerta.entity.js';
import {
  DEFAULT_CONFIG_ALERTAS,
  EstadoAlerta,
  SeveridadAlerta,
  TipoAlerta,
} from './alertas.enums.js';
import { ActualizarConfiguracionAlertaDto } from './dto/actualizar-configuracion-alerta.dto.js';
import { CrearAlertaDto } from './dto/crear-alerta.dto.js';
import { Curso } from '../cursos/entities/curso.entity.js';
import { CursoMateria } from '../cursos/entities/curso-materia.entity.js';
import { Alumno } from '../alumnos/entities/alumno.entity.js';
import { Inscripcion } from '../alumnos/entities/inscripcion.entity.js';
import { Asistencia, EstadoAsistencia } from '../asistencias/entities/asistencia.entity.js';
import { Evaluacion } from '../evaluaciones/entities/evaluacion.entity.js';
import { Calificacion } from '../evaluaciones/entities/calificacion.entity.js';
import { ConfiguracionEvaluacion } from '../evaluaciones/entities/configuracion-evaluacion.entity.js';
import { ModoRecuperatorio, TipoEvaluacion } from '../evaluaciones/evaluation.enums.js';

export interface SecuenciaInasistencia {
  consecutivasActuales: number;
  maximasConsecutivas: number;
  fechasConsecutivas: string[];
  detalles: Array<{
    claseId: string;
    fecha: string;
    estado: string;
  }>;
}

@Injectable()
export class AlertasService {
  private readonly alertaRepo: Repository<Alerta>;
  private readonly configAlertaRepo: Repository<ConfiguracionAlerta>;
  private readonly cursoRepo: Repository<Curso>;
  private readonly cursoMateriaRepo: Repository<CursoMateria>;
  private readonly alumnoRepo: Repository<Alumno>;
  private readonly inscripcionRepo: Repository<Inscripcion>;
  private readonly asistenciaRepo: Repository<Asistencia>;
  private readonly evaluacionRepo: Repository<Evaluacion>;
  private readonly calificacionRepo: Repository<Calificacion>;
  private readonly configEvalRepo: Repository<ConfiguracionEvaluacion>;

  constructor(@Inject(TENANT_CONNECTION) private readonly dataSource: DataSource) {
    this.alertaRepo = dataSource.getRepository(Alerta);
    this.configAlertaRepo = dataSource.getRepository(ConfiguracionAlerta);
    this.cursoRepo = dataSource.getRepository(Curso);
    this.cursoMateriaRepo = dataSource.getRepository(CursoMateria);
    this.alumnoRepo = dataSource.getRepository(Alumno);
    this.inscripcionRepo = dataSource.getRepository(Inscripcion);
    this.asistenciaRepo = dataSource.getRepository(Asistencia);
    this.evaluacionRepo = dataSource.getRepository(Evaluacion);
    this.calificacionRepo = dataSource.getRepository(Calificacion);
    this.configEvalRepo = dataSource.getRepository(ConfiguracionEvaluacion);
  }

  // =========================================================================
  // CONFIGURACIÓN DE ALERTAS (HU-33 #362, #363 / HU-34 #373)
  // =========================================================================
  async getConfiguracion(cursoId: string): Promise<ConfiguracionAlerta> {
    await this.ensureCurso(cursoId);
    let config = await this.configAlertaRepo.findOne({ where: { curso_id: cursoId } });
    if (!config) {
      config = this.configAlertaRepo.create({
        curso_id: cursoId,
        primer_umbral_inasistencias: DEFAULT_CONFIG_ALERTAS.primerUmbralInasistencias,
        segundo_umbral_inasistencias: DEFAULT_CONFIG_ALERTAS.segundoUmbralInasistencias,
        limite_bajo_rendimiento: DEFAULT_CONFIG_ALERTAS.limiteBajoRendimiento,
        limite_critico_rendimiento: DEFAULT_CONFIG_ALERTAS.limiteCriticoRendimiento,
      });
      config = await this.configAlertaRepo.save(config);
    }
    return config;
  }

  async updateConfiguracion(cursoId: string, dto: ActualizarConfiguracionAlertaDto): Promise<ConfiguracionAlerta> {
    const config = await this.getConfiguracion(cursoId);

    const primerUmbral = dto.primerUmbralInasistencias ?? config.primer_umbral_inasistencias;
    const segundoUmbral = dto.segundoUmbralInasistencias ?? config.segundo_umbral_inasistencias;

    if (segundoUmbral <= primerUmbral) {
      throw new BadRequestException('El segundo umbral debe ser estrictamente mayor que el primer umbral.');
    }

    const limiteBajo = dto.limiteBajoRendimiento !== undefined ? Number(dto.limiteBajoRendimiento) : Number(config.limite_bajo_rendimiento);
    const limiteCritico = dto.limiteCriticoRendimiento !== undefined ? Number(dto.limiteCriticoRendimiento) : Number(config.limite_critico_rendimiento);

    if (limiteCritico >= limiteBajo) {
      throw new BadRequestException('El límite crítico de rendimiento debe ser menor que el límite de bajo rendimiento.');
    }

    config.primer_umbral_inasistencias = primerUmbral;
    config.segundo_umbral_inasistencias = segundoUmbral;
    config.limite_bajo_rendimiento = limiteBajo;
    config.limite_critico_rendimiento = limiteCritico;

    return this.configAlertaRepo.save(config);
  }

  // =========================================================================
  // HU-33 (#364, #371): CÁLCULO DE DÍAS / INASISTENCIAS CONSECUTIVAS
  // =========================================================================
  /**
   * Implementa el cálculo de secuencias de inasistencias consecutivas cronológicas.
   * Valida diferentes secuencias (#371):
   * - Solo cuentan faltas no justificadas (AUSENTE y MEDIA_FALTA suman racha de faltas; AUSENTE_CON_CERTIFICADO y PRESENTE cortan la racha).
   * - Retorna las consecutivas más recientes (racha activa al final) y el máximo histórico.
   */
  calcularSecuenciaInasistencias(
    asistenciasOrdenadasCronologicamente: Array<{ fecha: string; estado: string; claseId?: string }>,
  ): SecuenciaInasistencia {
    if (!asistenciasOrdenadasCronologicamente || asistenciasOrdenadasCronologicamente.length === 0) {
      return {
        consecutivasActuales: 0,
        maximasConsecutivas: 0,
        fechasConsecutivas: [],
        detalles: [],
      };
    }

    // Ordenar de más antigua a más reciente para evaluar la secuencia cronológica
    const ordenadas = [...asistenciasOrdenadasCronologicamente].sort((a, b) =>
      a.fecha.localeCompare(b.fecha),
    );

    let streakActual = 0;
    let maxStreak = 0;
    let fechasStreakActual: string[] = [];
    let fechasMaxStreak: string[] = [];

    for (const item of ordenadas) {
      // Las faltas injustificadas (AUSENTE o MEDIA_FALTA) suman a la racha
      const esFaltaInjustificada =
        item.estado === EstadoAsistencia.AUSENTE ||
        item.estado === EstadoAsistencia.MEDIA_FALTA;

      if (esFaltaInjustificada) {
        streakActual++;
        fechasStreakActual.push(item.fecha);
        if (streakActual > maxStreak) {
          maxStreak = streakActual;
          fechasMaxStreak = [...fechasStreakActual];
        }
      } else {
        // PRESENTE o AUSENTE_CON_CERTIFICADO corta la racha
        streakActual = 0;
        fechasStreakActual = [];
      }
    }

    return {
      consecutivasActuales: streakActual,
      maximasConsecutivas: maxStreak,
      fechasConsecutivas: streakActual > 0 ? fechasStreakActual : fechasMaxStreak,
      detalles: ordenadas.map((o) => ({
        claseId: o.claseId || '',
        fecha: o.fecha,
        estado: o.estado,
      })),
    };
  }

  // =========================================================================
  // HU-33 (#365, #366, #367, #368): DETECTAR INASISTENCIAS CONSECUTIVAS
  // =========================================================================
  async detectarAlertasInasistenciasConsecutivas(
    cursoId: string,
    alumnoId?: string,
  ): Promise<Alerta[]> {
    await this.ensureCurso(cursoId);
    const config = await this.getConfiguracion(cursoId);
    const primerUmbral = config.primer_umbral_inasistencias;   // #365: Primer umbral -> ALTO
    const segundoUmbral = config.segundo_umbral_inasistencias; // #366: Segundo umbral -> CRITICO

    const alumnos = alumnoId
      ? [await this.alumnoRepo.findOne({ where: { id: alumnoId } })]
      : await this.obtenerAlumnosDelCurso(cursoId);

    const cursoMateriaIds = await this.obtenerCursoMateriaIds(cursoId);
    if (cursoMateriaIds.length === 0) return [];

    const alertasGeneradas: Alerta[] = [];

    for (const alumno of alumnos) {
      if (!alumno) continue;

      // Obtener asistencias del alumno en este curso
      const asistencias = await this.asistenciaRepo.find({
        where: { alumno_id: alumno.id },
        relations: ['clase'],
      });

      const asistenciasValidas = asistencias
        .filter((a) => a.clase && a.clase.estado !== 'SUSPENDIDA' && cursoMateriaIds.includes(a.clase.curso_materia_id))
        .map((a) => ({
          claseId: a.clase_id,
          fecha: a.clase.fecha,
          estado: a.estado,
        }));

      const secuencia = this.calcularSecuenciaInasistencias(asistenciasValidas);
      const faltasEvaluadas = secuencia.consecutivasActuales > 0 
        ? secuencia.consecutivasActuales 
        : secuencia.maximasConsecutivas;

      // #365: Primer umbral detectado
      // #366: Segundo umbral detectado
      if (faltasEvaluadas >= primerUmbral) {
        const severidad = faltasEvaluadas >= segundoUmbral 
          ? SeveridadAlerta.CRITICO 
          : SeveridadAlerta.ALTO;

        const alerta = this.alertaRepo.create({
          id: uuidv4(),
          curso_id: cursoId,
          alumno_id: alumno.id,
          tipo: TipoAlerta.INASISTENCIAS_CONSECUTIVAS,
          severidad,
          estado: EstadoAlerta.ACTIVA,
          titulo: `${alumno.nombre} ${alumno.apellido}: ${faltasEvaluadas} inasistencias consecutivas`,
          descripcion: `El alumno acumula ${faltasEvaluadas} faltas consecutivas superando el umbral de alerta (${severidad === SeveridadAlerta.CRITICO ? segundoUmbral : primerUmbral}).`,
          detalles: {
            consecutivas: faltasEvaluadas,
            consecutivasActuales: secuencia.consecutivasActuales,
            maximasConsecutivas: secuencia.maximasConsecutivas,
            fechas: secuencia.fechasConsecutivas,
            primerUmbral,
            segundoUmbral,
          },
        });

        alertasGeneradas.push(alerta);
      }
    }

    return alertasGeneradas;
  }

  // =========================================================================
  // HU-34 (#374, #375, #376, #379): DETECTAR BAJO RENDIMIENTO
  // =========================================================================
  /**
   * Detecta alumnos con bajo rendimiento según límite configurable y promedios reales (#374, #375, #376, #379).
   */
  async detectarAlertasBajoRendimiento(
    cursoId: string,
    alumnoId?: string,
  ): Promise<Alerta[]> {
    await this.ensureCurso(cursoId);
    const config = await this.getConfiguracion(cursoId);
    const limiteBajo = Number(config.limite_bajo_rendimiento);
    const limiteCritico = Number(config.limite_critico_rendimiento);

    const [evaluaciones, configEval] = await Promise.all([
      this.evaluacionRepo.find({ where: { curso_id: cursoId }, order: { fecha: 'ASC' } }),
      this.configEvalRepo.findOne({ where: { curso_id: cursoId } }),
    ]);

    const modoRecuperatorio = configEval?.modo_recuperatorio ?? ModoRecuperatorio.MAYOR;
    const originales = evaluaciones.filter((e) => e.tipo !== TipoEvaluacion.RECUPERATORIO);
    const recuperatorios = evaluaciones.filter((e) => e.tipo === TipoEvaluacion.RECUPERATORIO);

    const evaluacionIds = evaluaciones.map((e) => e.id);
    const calificaciones = evaluacionIds.length
      ? await this.calificacionRepo.find({ where: { evaluacion_id: In(evaluacionIds) } })
      : [];

    const alumnos = alumnoId
      ? [await this.alumnoRepo.findOne({ where: { id: alumnoId } })]
      : await this.obtenerAlumnosDelCurso(cursoId);

    const alertasGeneradas: Alerta[] = [];

    for (const alumno of alumnos) {
      if (!alumno) continue;

      let totalPonderado = 0;
      let ponderacionValida = 0;
      let notasDirectas: number[] = [];

      for (const original of originales) {
        const califOriginal = calificaciones.find(
          (c) => c.evaluacion_id === original.id && c.alumno_id === alumno.id,
        );
        const notaOrig = califOriginal?.valor_numerico !== null && califOriginal?.valor_numerico !== undefined
          ? Number(califOriginal.valor_numerico)
          : undefined;

        const recups = recuperatorios.filter((r) => r.evaluacion_original_id === original.id);
        const califRecup = calificaciones.find(
          (c) => recups.some((r) => r.id === c.evaluacion_id) && c.alumno_id === alumno.id,
        );
        const notaRecup = califRecup?.valor_numerico !== null && califRecup?.valor_numerico !== undefined
          ? Number(califRecup.valor_numerico)
          : undefined;

        let notaEfectiva = notaOrig;
        if (notaRecup !== undefined && notaOrig === undefined) {
          notaEfectiva = notaRecup;
        } else if (notaRecup !== undefined && notaOrig !== undefined) {
          notaEfectiva = modoRecuperatorio === ModoRecuperatorio.PROMEDIO
            ? (notaOrig + notaRecup) / 2
            : Math.max(notaOrig, notaRecup);
        }

        if (notaEfectiva !== undefined) {
          const peso = Number(original.ponderacion) || 1;
          totalPonderado += notaEfectiva * peso;
          ponderacionValida += peso;
          notasDirectas.push(notaEfectiva);
        }
      }

      const promedio = ponderacionValida > 0 
        ? Number((totalPonderado / ponderacionValida).toFixed(2)) 
        : null;

      // #374: Si el promedio calculado está por debajo del límite configurable (#373)
      if (promedio !== null && promedio < limiteBajo) {
        const severidad = promedio < limiteCritico 
          ? SeveridadAlerta.CRITICO 
          : SeveridadAlerta.MEDIO;

        const alerta = this.alertaRepo.create({
          id: uuidv4(),
          curso_id: cursoId,
          alumno_id: alumno.id,
          tipo: TipoAlerta.BAJO_RENDIMIENTO,
          severidad,
          estado: EstadoAlerta.ACTIVA,
          titulo: `${alumno.nombre} ${alumno.apellido}: Rendimiento bajo (${promedio})`,
          descripcion: `Promedio académico por debajo del límite configurado (${limiteBajo}).`,
          detalles: {
            promedio,
            limiteBajo,
            limiteCritico,
            cantidadNotas: notasDirectas.length,
          },
        });

        alertasGeneradas.push(alerta);
      }
    }

    return alertasGeneradas;
  }

  // =========================================================================
  // SERVICIO INTEGRADO DE ALERTAS DEL CURSO / ALUMNO (#368, #375)
  // =========================================================================
  async getAlertasCurso(cursoId: string): Promise<Alerta[]> {
    await this.ensureCurso(cursoId);
    const [inasistencias, bajoRendimiento, persistidas] = await Promise.all([
      this.detectarAlertasInasistenciasConsecutivas(cursoId),
      this.detectarAlertasBajoRendimiento(cursoId),
      this.alertaRepo.find({
        where: { curso_id: cursoId, estado: EstadoAlerta.ACTIVA },
        relations: ['alumno', 'curso'],
        order: { created_at: 'DESC' },
      }),
    ]);

    // Combinar detectadas en tiempo real con persistidas evitando duplicados
    const mapaAlertas = new Map<string, Alerta>();

    // Primero las calculadas en tiempo real
    [...inasistencias, ...bajoRendimiento].forEach((alerta) => {
      const clave = `${alerta.tipo}_${alerta.alumno_id}`;
      mapaAlertas.set(clave, alerta);
    });

    // Añadir persistidas que no hayan sido computadas dinámicamente
    persistidas.forEach((alerta) => {
      const clave = `${alerta.tipo}_${alerta.alumno_id}`;
      if (!mapaAlertas.has(clave)) {
        mapaAlertas.set(clave, alerta);
      }
    });

    // Ordenar por severidad: CRITICO -> ALTO -> MEDIO
    const prioridades: Record<SeveridadAlerta, number> = {
      [SeveridadAlerta.CRITICO]: 1,
      [SeveridadAlerta.ALTO]: 2,
      [SeveridadAlerta.MEDIO]: 3,
    };

    return Array.from(mapaAlertas.values()).sort(
      (a, b) => (prioridades[a.severidad] || 99) - (prioridades[b.severidad] || 99),
    );
  }

  async getAlertasAlumno(cursoId: string, alumnoId: string): Promise<Alerta[]> {
    const alertas = await this.getAlertasCurso(cursoId);
    return alertas.filter((a) => a.alumno_id === alumnoId);
  }

  // HU-33 (#367) y HU-34 (#376): Crear alerta manual o específica
  async createAlerta(dto: CrearAlertaDto): Promise<Alerta> {
    await this.ensureCurso(dto.cursoId);
    const alumno = await this.alumnoRepo.findOne({ where: { id: dto.alumnoId } });
    if (!alumno) throw new NotFoundException('Alumno no encontrado');

    const alerta = this.alertaRepo.create({
      id: uuidv4(),
      curso_id: dto.cursoId,
      alumno_id: dto.alumnoId,
      tipo: dto.tipo,
      severidad: dto.severidad || SeveridadAlerta.MEDIO,
      estado: EstadoAlerta.ACTIVA,
      titulo: dto.titulo,
      descripcion: dto.descripcion || null,
      detalles: dto.detalles || null,
    });

    return this.alertaRepo.save(alerta);
  }

  // Modificar estado de la alerta (ej: REVISADA o DESCARTADA)
  async updateEstado(id: string, estado: EstadoAlerta): Promise<Alerta> {
    const alerta = await this.alertaRepo.findOne({ where: { id } });
    if (!alerta) throw new NotFoundException('Alerta no encontrada');
    alerta.estado = estado;
    return this.alertaRepo.save(alerta);
  }

  // =========================================================================
  // AUXILIARES
  // =========================================================================
  private async ensureCurso(cursoId: string): Promise<Curso> {
    const curso = await this.cursoRepo.findOne({ where: { id: cursoId } });
    if (!curso) throw new NotFoundException('Curso no encontrado');
    return curso;
  }

  private async obtenerCursoMateriaIds(cursoId: string): Promise<string[]> {
    const cms = await this.cursoMateriaRepo.find({ where: { curso_id: cursoId } });
    return cms.map((cm) => cm.id);
  }

  private async obtenerAlumnosDelCurso(cursoId: string): Promise<Alumno[]> {
    const inscripciones = await this.inscripcionRepo.find({
      where: { estado: 'REGULAR', cursoMateria: { curso_id: cursoId } },
      relations: ['alumno', 'cursoMateria'],
    });
    const mapa = new Map<string, Alumno>();
    inscripciones.forEach((i) => {
      if (i.alumno) mapa.set(i.alumno.id, i.alumno);
    });
    return Array.from(mapa.values());
  }
}
