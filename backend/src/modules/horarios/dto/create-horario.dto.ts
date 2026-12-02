import { IsIn, IsNotEmpty, IsString, Matches } from 'class-validator';

export const DIAS_SEMANA_VALIDOS = [
  'LUNES',
  'MARTES',
  'MIERCOLES',
  'JUEVES',
  'VIERNES',
  'SABADO',
] as const;

export class CreateHorarioDto {
  @IsNotEmpty({ message: 'El cursoMateriaId es obligatorio.' })
  @IsString()
  cursoMateriaId: string;

  @IsNotEmpty({ message: 'El día de la semana es obligatorio.' })
  @IsIn(DIAS_SEMANA_VALIDOS, {
    message: 'Solo se permiten días de lunes a sábado (LUNES a SABADO).',
  })
  diaSemana: string;

  @IsNotEmpty({ message: 'La hora de inicio es obligatoria.' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, {
    message: 'La hora de inicio debe tener formato válido HH:mm.',
  })
  horaInicio: string;

  @IsNotEmpty({ message: 'La hora de fin es obligatoria.' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, {
    message: 'La hora de fin debe tener formato válido HH:mm.',
  })
  horaFin: string;
}
