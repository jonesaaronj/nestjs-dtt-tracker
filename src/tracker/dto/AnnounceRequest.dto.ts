import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsEnum,
  IsBoolean,
} from 'class-validator';
import { Expose, Transform, Type } from 'class-transformer';
import { TrackerEvent } from '../tracker.types';

export class AnnounceRequestDto {
  @IsString()
  @IsNotEmpty()
  @Expose({ name: 'info_hash' })
  readonly infoHash: string;

  @IsString()
  @IsNotEmpty()
  @Expose({ name: 'peer_id' })
  readonly peerId: string;

  @IsString()
  @IsOptional()
  readonly ip?: string;

  @IsNumber()
  @Type(() => Number)
  readonly port: number;

  @IsNumber()
  @Type(() => Number)
  readonly uploaded: number;

  @IsNumber()
  @Type(() => Number)
  readonly downloaded: number;

  @IsNumber()
  @Type(() => Number)
  readonly left: number;

  @IsEnum(TrackerEvent)
  readonly event: TrackerEvent;

  @IsNumber()
  @Type(() => Number)
  readonly numwant: number;

  @IsOptional()
  @Expose({ name: 'no_peer_id' })
  @Transform(({ value }) => {
    return value !== undefined && value !== null;
  })
  @IsBoolean()
  noPeerId?: boolean;

  @IsOptional()
  @Expose({ name: 'compact' })
  @Transform(({ value }) => {
    return value !== undefined && value !== null;
  })
  @IsBoolean()
  compact?: boolean;
}
