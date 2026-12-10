import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum TipoEventoAgenda {
  EXAMEN = 'EXAMEN',
  EVENTO = 'EVENTO',
  ENTREGA = 'ENTREGA',
  RECORDATORIO = 'RECORDATORIO',
}

@Entity('agenda_eventos')
@Index('idx_agenda_fecha', ['fecha'])
export class AgendaEvento {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 160 })
  titulo: string;

  @Column({ type: 'date' })
  fecha: string;

  @Column({
    type: 'enum',
    enum: TipoEventoAgenda,
    default: TipoEventoAgenda.EVENTO,
  })
  tipo: TipoEventoAgenda;

  @Column({ type: 'varchar', length: 5, nullable: true })
  hora?: string | null;

  @Column({ name: 'escuela_curso', type: 'varchar', length: 160, nullable: true })
  escuela_curso?: string | null;

  @Column({ type: 'text', nullable: true })
  detalle?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
