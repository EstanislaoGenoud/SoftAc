import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../system/auth/guards/jwt-auth.guard.js';
import {
  CreateHorarioDto,
  IniciarClaseActualDto,
  VerificarConflictosDto,
} from './dto/create-horario.dto.js';
import { HorarioDetectorService } from './horario-detector.service.js';
import { HorariosService } from './horarios.service.js';

@UseGuards(JwtAuthGuard)
@Controller('horarios')
export class HorariosController {
  constructor(
    private readonly horariosService: HorariosService,
    private readonly detectorService: HorarioDetectorService,
  ) {}

  // HU-46 (#428): Registrar un nuevo bloque horario
  @Post()
  create(@Body() body: CreateHorarioDto) {
    return this.horariosService.create(body);
  }

  // HU-46 (#430): Pre-validar conflictos de uno o varios bloques
  @Post('verificar-conflictos')
  verificarConflictos(@Body() body: VerificarConflictosDto) {
    return this.horariosService.detectarConflictos(body.bloques, body.excluirHorarioId);
  }

  // HU-47 (#433): Listar todos los horarios ordenados y enriquecidos
  @Get()
  findAll() {
    return this.horariosService.findAll();
  }

  // HU-47 (#432, #433): Vista semanal agrupada de lunes a sábado
  @Get('semanal')
  getHorarioSemanal() {
    return this.horariosService.getHorarioSemanal();
  }

  // HU-48 (#443-#455): Detectar automáticamente el curso actual según fecha y hora
  @Get('actual')
  detectarCursoActual(
    @Query('fecha') fecha?: string,
    @Query('hora') hora?: string,
    @Query('fechaHora') fechaHora?: string,
  ) {
    return this.detectorService.detectarCursoActual({ fecha, hora, fechaHora });
  }

  // HU-49 (#456, #458): Acceder directamente a la clase actual (incluye alumnos, clase de hoy y rutas)
  @Get('clase-actual')
  obtenerClaseActual(
    @Query('fecha') fecha?: string,
    @Query('hora') hora?: string,
    @Query('fechaHora') fechaHora?: string,
  ) {
    return this.detectorService.obtenerAccesoClaseActual({ fecha, hora, fechaHora });
  }

  // HU-49 (#458, #468): Iniciar / abrir la clase del día vinculada al horario actual
  @Post('clase-actual/iniciar')
  iniciarClaseActual(@Body() body: IniciarClaseActualDto) {
    return this.detectorService.iniciarClaseActual(body);
  }

  // HU-46 (#425): Obtener horarios por cursoId
  @Get('curso/:cursoId')
  findByCurso(@Param('cursoId') cursoId: string) {
    return this.horariosService.findByCurso(cursoId);
  }

  // HU-46 (#426): Obtener horarios por cursoMateriaId
  @Get('curso-materia/:id')
  findByCursoMateria(@Param('id') id: string) {
    return this.horariosService.findByCursoMateria(id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.horariosService.remove(id);
  }
}
