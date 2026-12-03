import { Module } from '@nestjs/common';
import { HorarioDetectorService } from './horario-detector.service.js';
import { HorariosController } from './horarios.controller.js';
import { HorariosService } from './horarios.service.js';

@Module({
  controllers: [HorariosController],
  providers: [HorariosService, HorarioDetectorService],
  exports: [HorariosService, HorarioDetectorService],
})
export class HorariosModule {}
