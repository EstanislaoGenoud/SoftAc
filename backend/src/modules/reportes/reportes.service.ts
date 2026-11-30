import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, In, Repository } from 'typeorm';
import { TENANT_CONNECTION } from '../../core/tenant/tenant.provider.js';
import { Curso } from '../cursos/entities/curso.entity.js';
import { CursoMateria } from '../cursos/entities/curso-materia.entity.js';
import { Alumno } from '../alumnos/entities/alumno.entity.js';
import { Inscripcion } from '../alumnos/entities/inscripcion.entity.js';
import { Asistencia, EstadoAsistencia, CATALOGO_ESTADOS_ASISTENCIA } from '../asistencias/entities/asistencia.entity.js';
import { Clase } from '../clases/entities/clase.entity.js';
import { Evaluacion } from '../evaluaciones/entities/evaluacion.entity.js';
import { Calificacion } from '../evaluaciones/entities/calificacion.entity.js';
import { ConfiguracionEvaluacion } from '../evaluaciones/entities/configuracion-evaluacion.entity.js';
import { ModoRecuperatorio, TipoEvaluacion } from '../evaluaciones/evaluation.enums.js';
import { FormatoReporte, TipoReporte } from './reportes.enums.js';

export interface DocumentoGenerado {
  tipo: TipoReporte;
  formato: FormatoReporte;
  nombreArchivo: string;
  contentType: string;
  contenido: string | object;
}

@Injectable()
export class ReportesService {
  private readonly cursoRepo: Repository<Curso>;
  private readonly cursoMateriaRepo: Repository<CursoMateria>;
  private readonly alumnoRepo: Repository<Alumno>;
  private readonly inscripcionRepo: Repository<Inscripcion>;
  private readonly asistenciaRepo: Repository<Asistencia>;
  private readonly claseRepo: Repository<Clase>;
  private readonly evaluacionRepo: Repository<Evaluacion>;
  private readonly calificacionRepo: Repository<Calificacion>;
  private readonly configEvalRepo: Repository<ConfiguracionEvaluacion>;

  constructor(@Inject(TENANT_CONNECTION) private readonly dataSource: DataSource) {
    this.cursoRepo = dataSource.getRepository(Curso);
    this.cursoMateriaRepo = dataSource.getRepository(CursoMateria);
    this.alumnoRepo = dataSource.getRepository(Alumno);
    this.inscripcionRepo = dataSource.getRepository(Inscripcion);
    this.asistenciaRepo = dataSource.getRepository(Asistencia);
    this.claseRepo = dataSource.getRepository(Clase);
    this.evaluacionRepo = dataSource.getRepository(Evaluacion);
    this.calificacionRepo = dataSource.getRepository(Calificacion);
    this.configEvalRepo = dataSource.getRepository(ConfiguracionEvaluacion);
  }

  // =========================================================================
  // HU-38: CENTRALIZACIÓN Y NORMALIZACIÓN DE INFORMACIÓN ACADÉMICA
  // #409, #410, #411, #412
  // =========================================================================
  async getCentralizedAcademicSummary(cursoId: string, alumnoId?: string) {
    await this.ensureCurso(cursoId);
    const alumnos = alumnoId
      ? [await this.ensureAlumno(alumnoId)]
      : await this.obtenerAlumnosDelCurso(cursoId);

    const [asistenciasReporte, calificacionesReporte] = await Promise.all([
      alumnoId
        ? this.generarReporteAsistenciaAlumno(cursoId, alumnoId)
        : this.generarReporteAsistenciaCurso(cursoId),
      alumnoId
        ? this.generarReporteCalificacionesAlumno(cursoId, alumnoId)
        : this.generarReporteCalificacionesCurso(cursoId),
    ]);

    return {
      fuente_unica: 'SoftAcademic - DB Centralizada Multi-Tenant',
      entidades_normalizadas: [
        'alumnos',
        'cursos',
        'cursos_materias',
        'inscripciones',
        'clases',
        'asistencias',
        'evaluaciones',
        'calificaciones',
      ],
      curso_id: cursoId,
      alumno_id: alumnoId || null,
      total_alumnos: alumnos.length,
      asistencia: asistenciasReporte,
      calificaciones: calificacionesReporte,
    };
  }

  // =========================================================================
  // HU-35: GENERAR REPORTE DE ASISTENCIA (#380 - #387)
  // #381 Diseñar formato, #382 Crear consulta, #383 Seleccionar curso/alumno,
  // #384 Calcular porcentajes, #385 Generar documento, #387 Probar reporte
  // =========================================================================
  async generarReporteAsistenciaCurso(cursoId: string, formato: FormatoReporte = FormatoReporte.JSON): Promise<any> {
    const curso = await this.ensureCurso(cursoId);
    const cursoMateriaIds = await this.obtenerCursoMateriaIds(cursoId);
    const alumnos = await this.obtenerAlumnosDelCurso(cursoId);

    // Obtener todas las clases del curso
    const clases = cursoMateriaIds.length
      ? await this.claseRepo.find({
          where: { curso_materia_id: In(cursoMateriaIds) },
          order: { fecha: 'ASC' },
        })
      : [];

    const clasesValidas = clases.filter((c) => c.estado !== 'SUSPENDIDA');
    const claseIds = clasesValidas.map((c) => c.id);

    const asistencias = claseIds.length
      ? await this.asistenciaRepo.find({
          where: { clase_id: In(claseIds) },
          relations: ['clase'],
        })
      : [];

    const resumenAlumnos = alumnos.map((alumno) => {
      const asistenciasAlumno = asistencias.filter((a) => a.alumno_id === alumno.id);
      let presentes = 0;
      let mediasFaltas = 0;
      let ausentes = 0;
      let ausentesConCertificado = 0;

      for (const a of asistenciasAlumno) {
        if (a.estado === EstadoAsistencia.PRESENTE) presentes++;
        else if (a.estado === EstadoAsistencia.MEDIA_FALTA) mediasFaltas++;
        else if (a.estado === EstadoAsistencia.AUSENTE_CON_CERTIFICADO) ausentesConCertificado++;
        else ausentes++;
      }

      const totalClases = clasesValidas.length;
      const puntos = presentes * 1.0 + mediasFaltas * 0.5 + ausentesConCertificado * 1.0;
      const porcentaje = totalClases > 0 ? Number(((puntos / totalClases) * 100).toFixed(2)) : 100.0;
      const faltas = ausentes * 1.0 + mediasFaltas * 0.5;

      return {
        alumnoId: alumno.id,
        nombre: alumno.nombre,
        apellido: alumno.apellido,
        identificacion: alumno.identificacion || '-',
        totalClases,
        presentes,
        mediasFaltas,
        ausentes,
        ausentesConCertificado,
        faltasTotales: faltas,
        porcentajeAsistencia: porcentaje,
      };
    });

    const promedioAsistenciaCurso = resumenAlumnos.length > 0
      ? Number((resumenAlumnos.reduce((acc, r) => acc + r.porcentajeAsistencia, 0) / resumenAlumnos.length).toFixed(2))
      : 100.0;

    const reporteDatos = {
      titulo: `Reporte de Asistencia - ${curso.nombre}`,
      curso: { id: curso.id, nombre: curso.nombre },
      fechaGeneracion: new Date().toISOString(),
      totalClasesDictadas: clasesValidas.length,
      promedioAsistenciaCurso,
      alumnos: resumenAlumnos,
    };

    return this.renderizarDocumento(reporteDatos, TipoReporte.ASISTENCIA_CURSO, formato, `reporte_asistencia_${curso.nombre.replace(/\s+/g, '_')}`);
  }

  async generarReporteAsistenciaAlumno(cursoId: string, alumnoId: string, formato: FormatoReporte = FormatoReporte.JSON): Promise<any> {
    const [curso, alumno] = await Promise.all([
      this.ensureCurso(cursoId),
      this.ensureAlumno(alumnoId),
    ]);
    const cursoMateriaIds = await this.obtenerCursoMateriaIds(cursoId);

    const clases = cursoMateriaIds.length
      ? await this.claseRepo.find({
          where: { curso_materia_id: In(cursoMateriaIds) },
          order: { fecha: 'ASC' },
        })
      : [];

    const clasesValidas = clases.filter((c) => c.estado !== 'SUSPENDIDA');
    const claseIds = clasesValidas.map((c) => c.id);

    const asistencias = claseIds.length
      ? await this.asistenciaRepo.find({
          where: { clase_id: In(claseIds), alumno_id: alumnoId },
          relations: ['clase'],
        })
      : [];

    let presentes = 0;
    let mediasFaltas = 0;
    let ausentes = 0;
    let ausentesConCertificado = 0;

    const historialDetallado = clasesValidas.map((clase) => {
      const asist = asistencias.find((a) => a.clase_id === clase.id);
      const estado = asist ? asist.estado : EstadoAsistencia.PRESENTE;
      if (estado === EstadoAsistencia.PRESENTE) presentes++;
      else if (estado === EstadoAsistencia.MEDIA_FALTA) mediasFaltas++;
      else if (estado === EstadoAsistencia.AUSENTE_CON_CERTIFICADO) ausentesConCertificado++;
      else ausentes++;

      return {
        claseId: clase.id,
        fecha: clase.fecha,
        tema: clase.tema || 'Sin tema especificado',
        estado,
        observacion: asist?.observacion || null,
      };
    });

    const totalClases = clasesValidas.length;
    const puntos = presentes * 1.0 + mediasFaltas * 0.5 + ausentesConCertificado * 1.0;
    const porcentaje = totalClases > 0 ? Number(((puntos / totalClases) * 100).toFixed(2)) : 100.0;

    const reporteDatos = {
      titulo: `Reporte Individual de Asistencia - ${alumno.nombre} ${alumno.apellido}`,
      alumno: {
        id: alumno.id,
        nombre: alumno.nombre,
        apellido: alumno.apellido,
        identificacion: alumno.identificacion || '-',
      },
      curso: { id: curso.id, nombre: curso.nombre },
      fechaGeneracion: new Date().toISOString(),
      resumen: {
        totalClases,
        presentes,
        mediasFaltas,
        ausentes,
        ausentesConCertificado,
        faltasTotales: ausentes * 1.0 + mediasFaltas * 0.5,
        porcentajeAsistencia: porcentaje,
      },
      historial: historialDetallado,
    };

    return this.renderizarDocumento(reporteDatos, TipoReporte.ASISTENCIA_ALUMNO, formato, `asistencia_${alumno.apellido}_${alumno.nombre}`);
  }

  // =========================================================================
  // HU-36: GENERAR REPORTE DE CALIFICACIONES (#388 - #394)
  // #389 Diseñar formato, #390 Obtener evaluaciones, #391 Obtener calificaciones,
  // #392 Obtener promedios, #393 Generar documento, #394 Descarga
  // =========================================================================
  async generarReporteCalificacionesCurso(cursoId: string, formato: FormatoReporte = FormatoReporte.JSON): Promise<any> {
    const curso = await this.ensureCurso(cursoId);
    const alumnos = await this.obtenerAlumnosDelCurso(cursoId);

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

    const resumenAlumnos = alumnos.map((alumno) => {
      let totalPonderado = 0;
      let ponderacionValida = 0;
      const notasPorEvaluacion: Record<string, any> = {};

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

        let notaFinal = notaOrig;
        if (notaRecup !== undefined && notaOrig === undefined) {
          notaFinal = notaRecup;
        } else if (notaRecup !== undefined && notaOrig !== undefined) {
          notaFinal = modoRecuperatorio === ModoRecuperatorio.PROMEDIO
            ? (notaOrig + notaRecup) / 2
            : Math.max(notaOrig, notaRecup);
        }

        notasPorEvaluacion[original.nombre] = notaFinal !== undefined ? notaFinal : '-';

        if (notaFinal !== undefined) {
          const peso = Number(original.ponderacion) || 1;
          totalPonderado += notaFinal * peso;
          ponderacionValida += peso;
        }
      }

      const promedio = ponderacionValida > 0 ? Number((totalPonderado / ponderacionValida).toFixed(2)) : null;

      return {
        alumnoId: alumno.id,
        nombre: alumno.nombre,
        apellido: alumno.apellido,
        identificacion: alumno.identificacion || '-',
        calificaciones: notasPorEvaluacion,
        promedioFinal: promedio !== null ? promedio : '-',
      };
    });

    const promediosValidos = resumenAlumnos
      .map((a) => (typeof a.promedioFinal === 'number' ? a.promedioFinal : null))
      .filter((p): p is number => p !== null);

    const promedioGeneral = promediosValidos.length > 0
      ? Number((promediosValidos.reduce((acc, p) => acc + p, 0) / promediosValidos.length).toFixed(2))
      : null;

    const reporteDatos = {
      titulo: `Reporte de Calificaciones - ${curso.nombre}`,
      curso: { id: curso.id, nombre: curso.nombre },
      fechaGeneracion: new Date().toISOString(),
      evaluaciones: originales.map((e) => ({ id: e.id, nombre: e.nombre, ponderacion: e.ponderacion })),
      promedioGeneralCurso: promedioGeneral,
      alumnos: resumenAlumnos,
    };

    return this.renderizarDocumento(reporteDatos, TipoReporte.CALIFICACIONES_CURSO, formato, `reporte_calificaciones_${curso.nombre.replace(/\s+/g, '_')}`);
  }

  async generarReporteCalificacionesAlumno(cursoId: string, alumnoId: string, formato: FormatoReporte = FormatoReporte.JSON): Promise<any> {
    const [curso, alumno] = await Promise.all([
      this.ensureCurso(cursoId),
      this.ensureAlumno(alumnoId),
    ]);

    const [evaluaciones, configEval] = await Promise.all([
      this.evaluacionRepo.find({ where: { curso_id: cursoId }, order: { fecha: 'ASC' } }),
      this.configEvalRepo.findOne({ where: { curso_id: cursoId } }),
    ]);

    const modoRecuperatorio = configEval?.modo_recuperatorio ?? ModoRecuperatorio.MAYOR;
    const originales = evaluaciones.filter((e) => e.tipo !== TipoEvaluacion.RECUPERATORIO);
    const recuperatorios = evaluaciones.filter((e) => e.tipo === TipoEvaluacion.RECUPERATORIO);

    const evaluacionIds = evaluaciones.map((e) => e.id);
    const calificaciones = evaluacionIds.length
      ? await this.calificacionRepo.find({ where: { evaluacion_id: In(evaluacionIds), alumno_id: alumnoId } })
      : [];

    let totalPonderado = 0;
    let ponderacionValida = 0;

    const detalleEvaluaciones = originales.map((original) => {
      const califOriginal = calificaciones.find((c) => c.evaluacion_id === original.id);
      const notaOrig = califOriginal?.valor_numerico !== null && califOriginal?.valor_numerico !== undefined
        ? Number(califOriginal.valor_numerico)
        : null;

      const recups = recuperatorios.filter((r) => r.evaluacion_original_id === original.id);
      const califRecup = calificaciones.find((c) => recups.some((r) => r.id === c.evaluacion_id));
      const notaRecup = califRecup?.valor_numerico !== null && califRecup?.valor_numerico !== undefined
        ? Number(califRecup.valor_numerico)
        : null;

      let notaFinal = notaOrig;
      if (notaRecup !== null && notaOrig === null) {
        notaFinal = notaRecup;
      } else if (notaRecup !== null && notaOrig !== null) {
        notaFinal = modoRecuperatorio === ModoRecuperatorio.PROMEDIO
          ? (notaOrig + notaRecup) / 2
          : Math.max(notaOrig, notaRecup);
      }

      if (notaFinal !== null) {
        const peso = Number(original.ponderacion) || 1;
        totalPonderado += notaFinal * peso;
        ponderacionValida += peso;
      }

      return {
        evaluacion: original.nombre,
        tipo: original.tipo,
        fecha: original.fecha,
        ponderacion: original.ponderacion,
        notaOriginal: notaOrig !== null ? notaOrig : '-',
        recuperatorio: notaRecup !== null ? notaRecup : '-',
        notaDefinitiva: notaFinal !== null ? Number(notaFinal.toFixed(2)) : '-',
      };
    });

    const promedio = ponderacionValida > 0 ? Number((totalPonderado / ponderacionValida).toFixed(2)) : null;

    const reporteDatos = {
      titulo: `Reporte de Calificaciones - ${alumno.nombre} ${alumno.apellido}`,
      alumno: {
        id: alumno.id,
        nombre: alumno.nombre,
        apellido: alumno.apellido,
        identificacion: alumno.identificacion || '-',
      },
      curso: { id: curso.id, nombre: curso.nombre },
      fechaGeneracion: new Date().toISOString(),
      evaluaciones: detalleEvaluaciones,
      promedioFinal: promedio,
    };

    return this.renderizarDocumento(reporteDatos, TipoReporte.CALIFICACIONES_ALUMNO, formato, `calificaciones_${alumno.apellido}_${alumno.nombre}`);
  }

  // =========================================================================
  // HU-37: GENERAR REPORTE INTEGRAL DEL ALUMNO (#396 - #406)
  // #397 Diseñar plantilla, #398 Datos personales, #399 Asistencia, #400 Calificaciones,
  // #401 Promedio, #402 Observaciones, #403 Historial, #404 Integrar info,
  // #405 Generar documento, #406 Descarga
  // =========================================================================
  async generarReporteIntegralAlumno(cursoId: string, alumnoId: string, formato: FormatoReporte = FormatoReporte.JSON): Promise<any> {
    const [curso, alumno] = await Promise.all([
      this.ensureCurso(cursoId),
      this.ensureAlumno(alumnoId),
    ]);

    // #398: Datos personales y de inscripción
    const inscripciones = await this.inscripcionRepo.find({
      where: { alumno_id: alumnoId },
      relations: ['cursoMateria', 'cursoMateria.curso', 'cursoMateria.materia'],
    });

    // #399, #403: Obtener asistencia e historial
    const docAsistencia = await this.generarReporteAsistenciaAlumno(cursoId, alumnoId, FormatoReporte.JSON);
    const dataAsistencia = docAsistencia.contenido;

    // #400, #401: Obtener calificaciones y promedio
    const docCalificaciones = await this.generarReporteCalificacionesAlumno(cursoId, alumnoId, FormatoReporte.JSON);
    const dataCalificaciones = docCalificaciones.contenido;

    // #402: Obtener observaciones registradas en clases y asistencias
    const observacionesList: Array<{ fecha: string; origen: string; texto: string }> = [];
    if (dataAsistencia.historial) {
      for (const h of dataAsistencia.historial) {
        if (h.observacion) {
          observacionesList.push({
            fecha: h.fecha,
            origen: 'Asistencia',
            texto: h.observacion,
          });
        }
      }
    }

    // #404: Integración completa de la información
    const reporteIntegral = {
      titulo: `Reporte Integral del Alumno - ${alumno.nombre} ${alumno.apellido}`,
      fechaGeneracion: new Date().toISOString(),
      institucion: 'SoftAcademic Management System',
      datosPersonales: {
        id: alumno.id,
        nombre: alumno.nombre,
        apellido: alumno.apellido,
        identificacion: alumno.identificacion || 'Sin identificación',
        fechaIngreso: alumno.created_at,
      },
      cursoActual: {
        id: curso.id,
        nombre: curso.nombre,
      },
      historialAcademico: inscripciones.map((ins) => ({
        curso: ins.cursoMateria?.curso?.nombre || 'General',
        materia: ins.cursoMateria?.materia?.nombre || 'General',
        estado: ins.estado,
      })),
      asistencia: {
        totalClases: dataAsistencia.resumen.totalClases,
        presentes: dataAsistencia.resumen.presentes,
        mediasFaltas: dataAsistencia.resumen.mediasFaltas,
        ausentes: dataAsistencia.resumen.ausentes,
        ausentesConCertificado: dataAsistencia.resumen.ausentesConCertificado,
        faltasTotales: dataAsistencia.resumen.faltasTotales,
        porcentajeAsistencia: dataAsistencia.resumen.porcentajeAsistencia,
      },
      rendimientoAcademico: {
        evaluaciones: dataCalificaciones.evaluaciones,
        promedioFinal: dataCalificaciones.promedioFinal,
        estadoRendimiento: dataCalificaciones.promedioFinal >= 6.0 ? 'APROBADO' : (dataCalificaciones.promedioFinal ? 'EN_RIESGO' : 'SIN_CALIFICAR'),
      },
      observacionesPedagogicas: observacionesList,
    };

    // #405, #406: Generar documento y preparar descarga
    return this.renderizarDocumento(reporteIntegral, TipoReporte.INTEGRAL_ALUMNO, formato, `reporte_integral_${alumno.apellido}_${alumno.nombre}`);
  }

  // =========================================================================
  // MOTOR DE GENERACIÓN Y DESCARGA DE DOCUMENTOS (#385, #393, #405, #406)
  // Formatos soportados: JSON, CSV, HTML Imprimible (exportable/guardable como PDF)
  // =========================================================================
  renderizarDocumento(
    data: any,
    tipo: TipoReporte,
    formato: FormatoReporte,
    nombreBase: string,
  ): DocumentoGenerado {
    if (formato === FormatoReporte.JSON) {
      return {
        tipo,
        formato: FormatoReporte.JSON,
        nombreArchivo: `${nombreBase}.json`,
        contentType: 'application/json',
        contenido: data,
      };
    }

    if (formato === FormatoReporte.CSV) {
      const csv = this.convertirACSV(data, tipo);
      return {
        tipo,
        formato: FormatoReporte.CSV,
        nombreArchivo: `${nombreBase}.csv`,
        contentType: 'text/csv; charset=utf-8',
        contenido: csv,
      };
    }

    // HTML limpio imprimible / descargable
    const html = this.convertirAHTML(data, tipo);
    return {
      tipo,
      formato: FormatoReporte.HTML,
      nombreArchivo: `${nombreBase}.html`,
      contentType: 'text/html; charset=utf-8',
      contenido: html,
    };
  }

  private convertirACSV(data: any, tipo: TipoReporte): string {
    const separador = ',';
    const escape = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    if (tipo === TipoReporte.ASISTENCIA_CURSO) {
      const headers = ['Alumno ID', 'Apellido', 'Nombre', 'Identificación', 'Clases Dictadas', 'Presentes', 'Medias Faltas', 'Ausentes', 'Faltas Totales', '% Asistencia'];
      const rows = (data.alumnos || []).map((a: any) => [
        escape(a.alumnoId),
        escape(a.apellido),
        escape(a.nombre),
        escape(a.identificacion),
        a.totalClases,
        a.presentes,
        a.mediasFaltas,
        a.ausentes,
        a.faltasTotales,
        `${a.porcentajeAsistencia}%`,
      ].join(separador));
      return [headers.join(separador), ...rows].join('\n');
    }

    if (tipo === TipoReporte.CALIFICACIONES_CURSO) {
      const evalNames = (data.evaluaciones || []).map((e: any) => e.nombre);
      const headers = ['Alumno ID', 'Apellido', 'Nombre', ...evalNames, 'Promedio Final'];
      const rows = (data.alumnos || []).map((a: any) => {
        const notas = evalNames.map((n: string) => escape(a.calificaciones[n] ?? '-'));
        return [escape(a.alumnoId), escape(a.apellido), escape(a.nombre), ...notas, escape(a.promedioFinal)].join(separador);
      });
      return [headers.join(separador), ...rows].join('\n');
    }

    // Reporte Integral / Individual en CSV
    const rows = [
      ['Reporte', escape(data.titulo)],
      ['Fecha', escape(data.fechaGeneracion)],
      ['Alumno', escape(`${data.datosPersonales?.nombre || data.alumno?.nombre} ${data.datosPersonales?.apellido || data.alumno?.apellido}`)],
      ['Curso', escape(data.curso?.nombre || data.cursoActual?.nombre)],
      ['Promedio Final', escape(data.rendimientoAcademico?.promedioFinal || data.promedioFinal || '-')],
      ['% Asistencia', escape(`${data.asistencia?.porcentajeAsistencia || data.resumen?.porcentajeAsistencia || 100}%`)],
    ];
    return rows.map((r) => r.join(separador)).join('\n');
  }

  private convertirAHTML(data: any, tipo: TipoReporte): string {
    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${data.titulo || 'Reporte Académico'}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 30px; color: #1e293b; }
    h1 { color: #0f172a; border-bottom: 2px solid #2563eb; padding-bottom: 10px; }
    .meta { font-size: 0.9em; color: #64748b; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
    th, td { border: 1px solid #cbd5e1; padding: 10px 12px; text-align: left; }
    th { background: #f8fafc; font-weight: 600; }
    tr:nth-child(even) { background: #f1f5f9; }
    .badge { display: inline-block; padding: 4px 8px; border-radius: 4px; font-size: 0.85em; font-weight: bold; }
    .badge-success { background: #dcfce7; color: #166534; }
    .badge-warning { background: #fef9c3; color: #854d0e; }
    .badge-danger { background: #fee2e2; color: #991b1b; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <h1>${data.titulo}</h1>
  <div class="meta">
    <p><strong>Institución:</strong> SoftAcademic Management System</p>
    <p><strong>Fecha de Emisión:</strong> ${new Date(data.fechaGeneracion).toLocaleString()}</p>
    ${data.curso ? `<p><strong>Curso:</strong> ${data.curso.nombre}</p>` : ''}
    ${data.alumno ? `<p><strong>Alumno:</strong> ${data.alumno.nombre} ${data.alumno.apellido} (${data.alumno.identificacion})</p>` : ''}
  </div>
  ${this.generarCuerpoHTML(data, tipo)}
</body>
</html>`;
  }

  private generarCuerpoHTML(data: any, tipo: TipoReporte): string {
    if (tipo === TipoReporte.ASISTENCIA_CURSO) {
      const rows = (data.alumnos || []).map((a: any) => `
        <tr>
          <td>${a.apellido}, ${a.nombre}</td>
          <td>${a.identificacion}</td>
          <td>${a.totalClases}</td>
          <td>${a.presentes}</td>
          <td>${a.faltasTotales}</td>
          <td><strong>${a.porcentajeAsistencia}%</strong></td>
        </tr>`).join('');
      return `
        <h3>Resumen General (Promedio del curso: ${data.promedioAsistenciaCurso}%)</h3>
        <table>
          <thead>
            <tr><th>Alumno</th><th>Identificación</th><th>Clases</th><th>Presentes</th><th>Faltas</th><th>% Asistencia</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    }

    if (tipo === TipoReporte.CALIFICACIONES_CURSO) {
      const headers = (data.evaluaciones || []).map((e: any) => `<th>${e.nombre}</th>`).join('');
      const rows = (data.alumnos || []).map((a: any) => {
        const celdas = (data.evaluaciones || []).map((e: any) => `<td>${a.calificaciones[e.nombre] ?? '-'}</td>`).join('');
        return `<tr><td>${a.apellido}, ${a.nombre}</td>${celdas}<td><strong>${a.promedioFinal}</strong></td></tr>`;
      }).join('');
      return `
        <h3>Promedio General del Curso: ${data.promedioGeneralCurso ?? '-'}</h3>
        <table>
          <thead><tr><th>Alumno</th>${headers}<th>Promedio</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>`;
    }

    // Reporte Integral
    return `
      <h3>1. Datos Académicos y Personales</h3>
      <p><strong>Nombre Completo:</strong> ${data.datosPersonales?.nombre} ${data.datosPersonales?.apellido}</p>
      <p><strong>DNI / Identificación:</strong> ${data.datosPersonales?.identificacion}</p>
      <p><strong>Curso Actual:</strong> ${data.cursoActual?.nombre}</p>

      <h3>2. Asistencia</h3>
      <p><strong>Porcentaje General:</strong> ${data.asistencia?.porcentajeAsistencia}% (Presentes: ${data.asistencia?.presentes}, Faltas: ${data.asistencia?.faltasTotales})</p>

      <h3>3. Rendimiento y Calificaciones</h3>
      <p><strong>Promedio Final:</strong> ${data.rendimientoAcademico?.promedioFinal ?? 'Sin calificar'} (${data.rendimientoAcademico?.estadoRendimiento})</p>

      <h3>4. Observaciones Pedagógicas</h3>
      ${(data.observacionesPedagogicas || []).length > 0
        ? `<ul>${data.observacionesPedagogicas.map((o: any) => `<li>[${o.fecha}] (${o.origen}): ${o.texto}</li>`).join('')}</ul>`
        : '<p>Sin observaciones registradas.</p>'}`;
  }

  // =========================================================================
  // AUXILIARES
  // =========================================================================
  private async ensureCurso(cursoId: string): Promise<Curso> {
    const curso = await this.cursoRepo.findOne({ where: { id: cursoId } });
    if (!curso) throw new NotFoundException('Curso no encontrado');
    return curso;
  }

  private async ensureAlumno(alumnoId: string): Promise<Alumno> {
    const alumno = await this.alumnoRepo.findOne({ where: { id: alumnoId } });
    if (!alumno) throw new NotFoundException('Alumno no encontrado');
    return alumno;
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
