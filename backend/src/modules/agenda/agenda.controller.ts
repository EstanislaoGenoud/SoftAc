import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../system/auth/guards/jwt-auth.guard.js';
import { AgendaService } from './agenda.service.js';
import { CreateAgendaEventoDto } from './dto/create-agenda-evento.dto.js';

@UseGuards(JwtAuthGuard)
@Controller('agenda')
export class AgendaController {
  constructor(private readonly agendaService: AgendaService) {}

  @Get()
  findAll(@Query('fecha') fecha?: string) {
    return this.agendaService.findAll(fecha);
  }

  @Get('hoy')
  findToday(@Query('fecha') fecha?: string) {
    return this.agendaService.findToday(fecha);
  }

  @Post()
  create(@Body() dto: CreateAgendaEventoDto) {
    return this.agendaService.create(dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.agendaService.remove(id);
  }
}
