import { IsEnum, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { TipoEventoAgenda } from '../entities/agenda-evento.entity.js';

export class CreateAgendaEventoDto {
  @IsNotEmpty({ message: 'El título del evento es obligatorio.' })
  @IsString()
  @MaxLength(160)
  titulo: string;

  @IsNotEmpty({ message: 'La fecha es obligatoria.' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha debe tener formato YYYY-MM-DD.' })
  fecha: string;

  @IsOptional()
  @IsEnum(TipoEventoAgenda, { message: 'El tipo de evento no es válido.' })
  tipo?: TipoEventoAgenda;

  @IsOptional()
  @IsString()
  @Matches(/^$|^\d{2}:\d{2}$/, { message: 'Ingresá una hora válida (HH:mm).' })
  hora?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  escuelaCurso?: string;

  @IsOptional()
  @IsString()
  detalle?: string;
}
