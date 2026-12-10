import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';

// HU-46 (#421): Días válidos de cursada semanal
export const DIAS_SEMANA_VALIDOS = [
  'LUNES',
  'MARTES',
  'MIERCOLES',
  'JUEVES',
  'VIERNES',
  'SABADO',
] as const;

export type DiaSemanaValido = (typeof DIAS_SEMANA_VALIDOS)[number];

export const ORDEN_DIAS_SEMANA: Record<string, number> = {
  LUNES: 1,
  MARTES: 2,
  MIERCOLES: 3,
  JUEVES: 4,
  VIERNES: 5,
  SABADO: 6,
  DOMINGO: 7,
};

export const ETIQUETAS_DIAS_SEMANA: Record<DiaSemanaValido, string> = {
  LUNES: 'Lunes',
  MARTES: 'Martes',
  MIERCOLES: 'Miércoles',
  JUEVES: 'Jueves',
  VIERNES: 'Viernes',
  SABADO: 'Sábado',
};

// HU-46 (#421-#426, #428): DTO para registrar un bloque horario asociado a escuela/curso/materia
export class CreateHorarioDto {
  @IsOptional()
  @IsString()
  cursoMateriaId?: string;

  // #425: Alternativa para asociar directamente por cursoId (el servicio resuelve cursoMateria)
  @IsOptional()
  @IsString()
  cursoId?: string;

  // #426: Opcional para desambiguar si el curso tiene más de una materia
  @IsOptional()
  @IsString()
  materiaId?: string;

  // #424: Opcional para validar explícitamente pertenencia a la escuela
  @IsOptional()
  @IsString()
  escuelaId?: string;

  // #421: Día de la semana
  @IsNotEmpty({ message: 'El día de la semana es obligatorio.' })
  @IsIn(DIAS_SEMANA_VALIDOS, {
    message: 'Solo se permiten días de lunes a sábado (LUNES a SABADO).',
  })
  diaSemana: string;

  // #422: Hora de inicio
  @IsNotEmpty({ message: 'La hora de inicio es obligatoria.' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, {
    message: 'La hora de inicio debe tener formato válido HH:mm.',
  })
  horaInicio: string;

  // #423: Hora de finalización
  @IsNotEmpty({ message: 'La hora de fin es obligatoria.' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, {
    message: 'La hora de fin debe tener formato válido HH:mm.',
  })
  horaFin: string;
}

export class BloqueHorarioVerificacionDto {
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

// HU-46 (#430): DTO para pre-validar conflictos de uno o varios bloques
export class VerificarConflictosDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BloqueHorarioVerificacionDto)
  bloques: BloqueHorarioVerificacionDto[];

  @IsOptional()
  @IsString()
  excluirHorarioId?: string;
}

// HU-49 (#458): DTO opcional para iniciar/abrir la clase actual
export class IniciarClaseActualDto {
  @IsOptional()
  @IsString()
  fecha?: string;

  @IsOptional()
  @IsString()
  hora?: string;

  @IsOptional()
  @IsString()
  fechaHora?: string;

  @IsOptional()
  @IsString()
  tema?: string;

  @IsOptional()
  @IsString()
  observaciones?: string;
}
