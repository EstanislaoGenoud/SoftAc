import { Controller, Delete, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import { HorariosService } from './horarios.service.js';
import { CreateHorarioDto } from './dto/create-horario.dto.js';
import { JwtAuthGuard } from '../../system/auth/guards/jwt-auth.guard.js';

@UseGuards(JwtAuthGuard)
@Controller('horarios')
export class HorariosController {
  constructor(private readonly horariosService: HorariosService) {}

  @Post()
  create(@Body() body: CreateHorarioDto) {
    return this.horariosService.create(body);
  }

  @Get()
  findAll() {
    return this.horariosService.findAll();
  }

  @Get('curso-materia/:id')
  findByCursoMateria(@Param('id') id: string) {
    return this.horariosService.findByCursoMateria(id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.horariosService.remove(id);
  }
}
