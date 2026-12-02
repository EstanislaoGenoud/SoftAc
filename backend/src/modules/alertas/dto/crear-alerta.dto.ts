import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { TipoAlerta, SeveridadAlerta, EstadoAlerta } from '../alertas.enums.js';

// HU-33 (#367) y HU-34 (#376): DTO para crear o registrar alerta
export class CrearAlertaDto {
  @IsNotEmpty({ message: 'El cursoId es obligatorio' })
  @IsString()
  cursoId: string;

  @IsNotEmpty({ message: 'El alumnoId es obligatorio' })
  @IsString()
  alumnoId: string;

  @IsEnum(TipoAlerta, { message: 'El tipo de alerta no es válido' })
  tipo: TipoAlerta;

  @IsOptional()
  @IsEnum(SeveridadAlerta, { message: 'La severidad no es válida' })
  severidad?: SeveridadAlerta;

  @IsNotEmpty({ message: 'El título es obligatorio' })
  @IsString()
  titulo: string;

  @IsOptional()
  @IsString()
  descripcion?: string;

  @IsOptional()
  detalles?: Record<string, any>;
}

export class ActualizarEstadoAlertaDto {
  @IsEnum(EstadoAlerta, { message: 'El estado de la alerta no es válido' })
  estado: EstadoAlerta;
}
