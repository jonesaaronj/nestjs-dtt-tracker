import { Expose, Transform } from 'class-transformer';
import { IsArray, IsOptional, IsString } from 'class-validator';

export class ScrapeRequestDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  // eslint-disable-next-line @typescript-eslint/no-unsafe-return
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  @Expose({ name: 'info_hash' })
  infoHash?: string[];
}
