import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../system/auth/guards/jwt-auth.guard.js';
import { AlertasService } from './alertas.service.js';
import { ActualizarConfiguracionAlertaDto } from './dto/actualizar-configuracion-alerta.dto.js';
import { ActualizarEstadoAlertaDto, CrearAlertaDto } from './dto/crear-alerta.dto.js';

@UseGuards(JwtAuthGuard)
@Controller('alertas')
export class AlertasController {
  constructor(private readonly alertasService: AlertasService) {}

  // HU-33 (#362, #363) y HU-34 (#373): Consultar configuración de alertas de un curso
  @Get('curso/:cursoId/configuracion')
  getConfiguracion(@Param('cursoId') cursoId: string) {
    return this.alertasService.getConfiguracion(cursoId);
  }

  // HU-33 (#362, #363) y HU-34 (#373): Actualizar configuración y límites
  @Put('curso/:cursoId/configuracion')
  updateConfiguracion(
    @Param('cursoId') cursoId: string,
    @Body() dto: ActualizarConfiguracionAlertaDto,
  ) {
    return this.alertasService.updateConfiguracion(cursoId, dto);
  }

  // HU-33 (#368) y HU-34 (#375): Listar todas las alertas activas del curso
  @Get('curso/:cursoId')
  getAlertasCurso(@Param('cursoId') cursoId: string) {
    return this.alertasService.getAlertasCurso(cursoId);
  }

  // HU-33 (#365, #366): Obtener solo alertas de inasistencias consecutivas
  @Get('curso/:cursoId/inasistencias-consecutivas')
  getAlertasInasistencias(@Param('cursoId') cursoId: string) {
    return this.alertasService.detectarAlertasInasistenciasConsecutivas(cursoId);
  }

  // HU-34 (#374, #379): Obtener solo alertas de bajo rendimiento
  @Get('curso/:cursoId/bajo-rendimiento')
  getAlertasBajoRendimiento(@Param('cursoId') cursoId: string) {
    return this.alertasService.detectarAlertasBajoRendimiento(cursoId);
  }

  // HU-34 (#376): Consultar alertas de un alumno específico
  @Get('curso/:cursoId/alumno/:alumnoId')
  getAlertasAlumno(
    @Param('cursoId') cursoId: string,
    @Param('alumnoId') alumnoId: string,
  ) {
    return this.alertasService.getAlertasAlumno(cursoId, alumnoId);
  }

  // HU-33 (#367) y HU-34 (#376): Registrar alerta
  @Post()
  createAlerta(@Body() dto: CrearAlertaDto) {
    return this.alertasService.createAlerta(dto);
  }

  // Cambiar estado de una alerta
  @Patch(':id/estado')
  updateEstado(
    @Param('id') id: string,
    @Body() dto: ActualizarEstadoAlertaDto,
  ) {
    return this.alertasService.updateEstado(id, dto.estado);
  }
}
