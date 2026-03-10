import { Injectable } from '@nestjs/common';
import { Not, Repository } from 'typeorm';
import { Tracker } from './entity/tracker.entity';
import { Peer, TrackerEvent } from './tracker.types';
import { encodeToString } from 'bencodec';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { HttpService } from '@nestjs/axios';
import axios from 'axios';
import z from 'zod';
import { info } from 'console';

const StatsSchema = z.object({
  downloaded: z.number(),
  uploaded: z.number(),
});

type Stats = z.infer<typeof StatsSchema>;

@Injectable()
export class TrackerService {
  constructor(
    private readonly configService: ConfigService,

    private readonly httpService: HttpService,

    @InjectRepository(Tracker)
    private readonly trackerRepository: Repository<Tracker>,
  ) {}

  async registerStats(
    infoHash: string,
    peerId: string,
    uploaded: number,
    downloaded: number,
  ): Promise<Stats> {
    const url = this.configService.get<string>('ORCHESTRATOR_URL');

    // TODO: attach jwt?
    const fetchStats = async (): Promise<Stats> => {
      const response = await axios.post(url + '/ratio/report', {
        infoHash,
        peerId,
        uploaded,
        downloaded,
      });

      return StatsSchema.parse(response.data);
    };

    return await fetchStats();
  }

  async register(
    infoHash: string,
    userKey: string,
    peerId: string,
    ip: string,
    port: number,
    uploaded: number,
    downloaded: number,
    event: TrackerEvent,
  ): Promise<void> {
    const { uploaded: up, downloaded: down } = await this.registerStats(
      infoHash,
      peerId,
      uploaded,
      downloaded,
    );

    const ratio = down / up;

    // TODO: do something with ratio
    await this.trackerRepository.upsert(
      {
        infoHash,
        userKey,
        peerId,
        ip,
        port,
        event,
      },
      [infoHash, userKey],
    );
  }

  async findPeers(infoHash: string, userKey: string): Promise<Tracker[]> {
    const ratio = this.configService.get<number>('TRACKER_RATIO', 1);
    const userRatio = 1; // TODO: await this.getRatio(userKey);
    const allowPeers = userRatio >= ratio;
    return allowPeers
      ? this.trackerRepository.findBy({ infoHash, userKey: Not(userKey) })
      : [];
  }

  ipToHex(ip: string): string {
    return ip
      .split('.')
      .map((octet) => {
        return parseInt(octet, 10).toString(16).padStart(2, '0');
      })
      .join('');
  }

  portToHex(port: number) {
    return port.toString().padStart(2, '0');
  }

  compactPeers(peers: Peer[]) {
    return peers.map(
      (peer) => this.ipToHex(peer.ip) + this.portToHex(peer.port),
    );
  }

  encodeTrackerResponse(peersList: Peer[], compact: boolean) {
    const interval = this.configService.get<number>(
      'TRACKER_INTERVAL_MS',
      3600,
    );

    const peers = compact ? this.compactPeers(peersList) : peersList;
    return encodeToString({ interval, peers });
  }

  async handleAnnounce(
    userKey: string,
    infoHash: string,
    peerId: string,
    ip: string,
    port: number,
    uploaded: number,
    downloaded: number,
    left: number,
    event: TrackerEvent,
    noPeerId: boolean,
    compact: boolean,
  ) {
    // TODO: validate user
    await this.register(
      infoHash,
      userKey,
      peerId,
      ip,
      port,
      uploaded,
      downloaded,
      event,
    );

    const peers = (await this.findPeers(infoHash, userKey)).map(
      ({ peerId, ip, port }) => ({
        ...(noPeerId ? {} : { id: peerId }),
        ip,
        port,
      }),
    );

    return this.encodeTrackerResponse(peers, !!compact);
  }

  // async handleScrape(userKey: string, infoHashes: string[]) {
  //   // TODO: validate user

  //   //const stats = await this.getStats(infoHashes);

  //   return encodeToString({ files: {} });
  // }
}
