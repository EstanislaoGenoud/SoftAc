import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Curso } from '../../cursos/entities/curso.entity.js';
import { Alumno } from '../../alumnos/entities/alumno.entity.js';
import { TipoAlerta, SeveridadAlerta, EstadoAlerta } from '../alertas.enums.js';

// HU-33 (#367) y HU-34 (#376): Modelo de Alerta Académica
@Entity('alertas')
@Index('idx_alertas_curso', ['curso_id'])
@Index('idx_alertas_alumno', ['alumno_id'])
@Index('idx_alertas_tipo_estado', ['tipo', 'estado'])
export class Alerta {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'char', length: 36 })
  curso_id: string;

  @Column({ type: 'char', length: 36 })
  alumno_id: string;

  @Column({
    type: 'enum',
    enum: TipoAlerta,
  })
  tipo: TipoAlerta;

  @Column({
    type: 'enum',
    enum: SeveridadAlerta,
    default: SeveridadAlerta.MEDIO,
  })
  severidad: SeveridadAlerta;

  @Column({
    type: 'enum',
    enum: EstadoAlerta,
    default: EstadoAlerta.ACTIVA,
  })
  estado: EstadoAlerta;

  @Column({ type: 'varchar', length: 255 })
  titulo: string;

  @Column({ type: 'text', nullable: true })
  descripcion?: string | null;

  @Column({ type: 'json', nullable: true })
  detalles?: Record<string, any> | null;

  @ManyToOne(() => Curso, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'curso_id' })
  curso: Relation<Curso>;

  @ManyToOne(() => Alumno, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'alumno_id' })
  alumno: Relation<Alumno>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
