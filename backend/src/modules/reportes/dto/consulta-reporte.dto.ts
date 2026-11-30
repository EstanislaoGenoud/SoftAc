import { IsEnum, IsOptional, IsString } from 'class-validator';
import { FormatoReporte } from '../reportes.enums.js';

// DTO para solicitar reportes con formato configurable y filtros
export class ConsultaReporteDto {
  @IsOptional()
  @IsEnum(FormatoReporte, { message: 'El formato debe ser json, csv o html' })
  formato?: FormatoReporte = FormatoReporte.JSON;

  @IsOptional()
  @IsString()
  cursoId?: string;

  @IsOptional()
  @IsString()
  alumnoId?: string;

  @IsOptional()
  @IsString()
  desde?: string;

  @IsOptional()
  @IsString()
  hasta?: string;
}
