import {
  Entity,
  CreateDateColumn,
  UpdateDateColumn,
  PrimaryColumn,
  Column,
} from 'typeorm';
import { TrackerEvent } from '../tracker.types';

@Entity('tracker')
export class Tracker {
  @PrimaryColumn({ name: 'info_hash' })
  infoHash: string;

  @PrimaryColumn({ name: 'user_key' })
  userKey: string;

  @Column({ name: 'peer_id' })
  peerId: string;

  @Column()
  ip: string;

  @Column()
  port: number;

  @Column({
    type: 'enum',
    enum: TrackerEvent,
  })
  event: TrackerEvent;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
