import { IsNumber, IsOptional, Min, Max } from 'class-validator';

// HU-33 (#362, #363) y HU-34 (#373): DTO para actualizar reglas y límites configurables
export class ActualizarConfiguracionAlertaDto {
  @IsOptional()
  @IsNumber({}, { message: 'El primer umbral de inasistencias debe ser un número entero' })
  @Min(1, { message: 'El primer umbral de inasistencias debe ser al menos 1' })
  @Max(20, { message: 'El primer umbral de inasistencias no puede superar 20' })
  primerUmbralInasistencias?: number;

  @IsOptional()
  @IsNumber({}, { message: 'El segundo umbral de inasistencias debe ser un número entero' })
  @Min(2, { message: 'El segundo umbral de inasistencias debe ser mayor a 1' })
  @Max(30, { message: 'El segundo umbral de inasistencias no puede superar 30' })
  segundoUmbralInasistencias?: number;

  @IsOptional()
  @IsNumber({}, { message: 'El límite de bajo rendimiento debe ser un número' })
  @Min(1, { message: 'El límite de bajo rendimiento debe ser al menos 1' })
  @Max(10, { message: 'El límite de bajo rendimiento no puede superar 10' })
  limiteBajoRendimiento?: number;

  @IsOptional()
  @IsNumber({}, { message: 'El límite crítico de rendimiento debe ser un número' })
  @Min(1, { message: 'El límite crítico de rendimiento debe ser al menos 1' })
  @Max(10, { message: 'El límite crítico de rendimiento no puede superar 10' })
  limiteCriticoRendimiento?: number;
}
