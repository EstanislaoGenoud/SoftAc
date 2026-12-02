import {
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Curso } from '../../cursos/entities/curso.entity.js';
import { DEFAULT_CONFIG_ALERTAS } from '../alertas.enums.js';

// HU-33 (#362, #363): Configuración de inasistencias consecutivas y reglas configurables
// HU-34 (#373): Definir límite configurable de bajo rendimiento
@Entity('configuracion_alertas')
export class ConfiguracionAlerta {
  @PrimaryColumn('char', { length: 36 })
  curso_id: string;

  // HU-33 #363, #365: Primer umbral de inasistencias consecutivas (default: 3) -> ALTO
  @Column({
    name: 'primer_umbral_inasistencias',
    type: 'int',
    default: DEFAULT_CONFIG_ALERTAS.primerUmbralInasistencias,
  })
  primer_umbral_inasistencias: number;

  // HU-33 #363, #366: Segundo umbral de inasistencias consecutivas (default: 5) -> CRITICO
  @Column({
    name: 'segundo_umbral_inasistencias',
    type: 'int',
    default: DEFAULT_CONFIG_ALERTAS.segundoUmbralInasistencias,
  })
  segundo_umbral_inasistencias: number;

  // HU-34 #373: Límite configurable de bajo rendimiento académico (default: 6.0)
  @Column({
    name: 'limite_bajo_rendimiento',
    type: 'decimal',
    precision: 4,
    scale: 2,
    default: DEFAULT_CONFIG_ALERTAS.limiteBajoRendimiento,
  })
  limite_bajo_rendimiento: number;

  // HU-34: Límite de rendimiento crítico (default: 4.0)
  @Column({
    name: 'limite_critico_rendimiento',
    type: 'decimal',
    precision: 4,
    scale: 2,
    default: DEFAULT_CONFIG_ALERTAS.limiteCriticoRendimiento,
  })
  limite_critico_rendimiento: number;

  @OneToOne(() => Curso, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'curso_id' })
  curso: Relation<Curso>;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
