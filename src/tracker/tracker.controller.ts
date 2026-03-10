import { Controller, Get, Ip, Param, Query } from '@nestjs/common';
import { AnnounceRequestDto } from './dto/AnnounceRequest.dto';
import { TrackerService } from './tracker.service';
import { ScrapeRequestDto } from './dto/ScrapeRequest.dto';

@Controller('tracker')
export class TrackerController {
  constructor(private readonly trackerService: TrackerService) {}

  @Get('/:userKey/announce')
  announce(
    @Ip() requestIp: string,
    @Param('userKey') userKey: string,
    @Query() query: AnnounceRequestDto,
  ) {
    const ip = query.ip ?? requestIp;

    return this.trackerService.handleAnnounce(
      userKey,
      query.infoHash,
      query.peerId,
      ip,
      query.port,
      query.uploaded,
      query.downloaded,
      query.left,
      query.event,
      !!query.noPeerId,
      !!query.compact,
    );
  }

  @Get('/:userKey/scrape')
  scrape(@Param('userKey') userKey: string, @Query() query: ScrapeRequestDto) {
    //return this.trackerService.handleScrape(userKey, query.infoHash ?? []);
  }
}
