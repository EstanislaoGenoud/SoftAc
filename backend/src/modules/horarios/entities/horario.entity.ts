import { Entity, Column, PrimaryColumn, ManyToOne, JoinColumn } from 'typeorm';
import type { Relation } from 'typeorm';
import { CursoMateria } from '../../cursos/entities/curso-materia.entity.js';

// HU-46 (#420-#426): Modelo de horario semanal asociado a CursoMateria (Escuela -> Curso -> Materia)
@Entity('horarios')
export class Horario {
  @PrimaryColumn('uuid') id: string;

  // #424, #425, #426: Asocia el horario con CursoMateria (que vincula escuela, curso y materia)
  @Column() curso_materia_id: string;

  // #421: Día de la semana (LUNES, MARTES, MIERCOLES, JUEVES, VIERNES, SABADO)
  @Column({ length: 15 }) dia_semana: string;

  // #422: Hora de inicio (HH:mm)
  @Column({ type: 'time' }) hora_inicio: string;

  // #423: Hora de finalización (HH:mm)
  @Column({ type: 'time' }) hora_fin: string;

  @ManyToOne(() => CursoMateria, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'curso_materia_id' })
  cursoMateria: Relation<CursoMateria>;
}
