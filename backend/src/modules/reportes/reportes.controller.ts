import {
  Controller,
  Get,
  Param,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../../system/auth/guards/jwt-auth.guard.js';
import { ReportesService } from './reportes.service.js';
import { FormatoReporte } from './reportes.enums.js';

@UseGuards(JwtAuthGuard)
@Controller('reportes')
export class ReportesController {
  constructor(private readonly reportesService: ReportesService) {}

  // HU-38: Consulta centralizada de información académica
  @Get('centralizado/curso/:cursoId')
  getCentralizado(
    @Param('cursoId') cursoId: string,
    @Query('alumnoId') alumnoId?: string,
  ) {
    return this.reportesService.getCentralizedAcademicSummary(cursoId, alumnoId);
  }

  // HU-35: Reporte de Asistencia del Curso
  @Get('asistencia/curso/:cursoId')
  async getReporteAsistenciaCurso(
    @Param('cursoId') cursoId: string,
    @Query('formato') formato: FormatoReporte = FormatoReporte.JSON,
    @Res() res: Response,
  ) {
    const doc = await this.reportesService.generarReporteAsistenciaCurso(cursoId, formato);
    this.enviarRespuesta(res, doc);
  }

  // HU-35: Reporte de Asistencia Individual del Alumno
  @Get('asistencia/curso/:cursoId/alumno/:alumnoId')
  async getReporteAsistenciaAlumno(
    @Param('cursoId') cursoId: string,
    @Param('alumnoId') alumnoId: string,
    @Query('formato') formato: FormatoReporte = FormatoReporte.JSON,
    @Res() res: Response,
  ) {
    const doc = await this.reportesService.generarReporteAsistenciaAlumno(cursoId, alumnoId, formato);
    this.enviarRespuesta(res, doc);
  }

  // HU-36: Reporte de Calificaciones del Curso
  @Get('calificaciones/curso/:cursoId')
  async getReporteCalificacionesCurso(
    @Param('cursoId') cursoId: string,
    @Query('formato') formato: FormatoReporte = FormatoReporte.JSON,
    @Res() res: Response,
  ) {
    const doc = await this.reportesService.generarReporteCalificacionesCurso(cursoId, formato);
    this.enviarRespuesta(res, doc);
  }

  // HU-36: Reporte de Calificaciones Individual del Alumno
  @Get('calificaciones/curso/:cursoId/alumno/:alumnoId')
  async getReporteCalificacionesAlumno(
    @Param('cursoId') cursoId: string,
    @Param('alumnoId') alumnoId: string,
    @Query('formato') formato: FormatoReporte = FormatoReporte.JSON,
    @Res() res: Response,
  ) {
    const doc = await this.reportesService.generarReporteCalificacionesAlumno(cursoId, alumnoId, formato);
    this.enviarRespuesta(res, doc);
  }

  // HU-37: Reporte Integral del Alumno (#396 - #406)
  @Get('integral/curso/:cursoId/alumno/:alumnoId')
  async getReporteIntegralAlumno(
    @Param('cursoId') cursoId: string,
    @Param('alumnoId') alumnoId: string,
    @Query('formato') formato: FormatoReporte = FormatoReporte.JSON,
    @Res() res: Response,
  ) {
    const doc = await this.reportesService.generarReporteIntegralAlumno(cursoId, alumnoId, formato);
    this.enviarRespuesta(res, doc);
  }

  // Método auxiliar para responder o descargar según formato
  private enviarRespuesta(res: Response, doc: any) {
    if (doc.formato === FormatoReporte.JSON) {
      return res.json(doc.contenido);
    }

    res.setHeader('Content-Type', doc.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${doc.nombreArchivo}"`);
    return res.send(doc.contenido);
  }
}
