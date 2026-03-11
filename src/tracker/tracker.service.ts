import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Tracker } from './entity/tracker.entity';
import { Peer, TrackerEvent } from './tracker.types';
import { encodeToString } from 'bencodec';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { HttpService } from '@nestjs/axios';
import axios from 'axios';
import z from 'zod';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';

const StatsSchema = z.object({
  downloaded: z.number(),
  uploaded: z.number(),
});

type Stats = z.infer<typeof StatsSchema>;

const HourMs = 1000 * 60 * 60;

const statsKey = (userKey: string) => `stats:${userKey}`;
const torrentKey = (infoHash: string) => `torrent:${infoHash}`;

@Injectable()
export class TrackerService {
  constructor(
    private readonly configService: ConfigService,

    private readonly httpService: HttpService,

    @Inject(CACHE_MANAGER)
    private readonly cacheManager: Cache,

    @InjectRepository(Tracker)
    private readonly trackerRepository: Repository<Tracker>,
  ) {}

  async fetchIsAllowed(infoHash: string): Promise<boolean> {
    const url = this.configService.get<string>('ORCHESTRATOR_URL');

    // TODO: attach jwt?
    return axios
      .get<{ success: boolean }>(url + '/torrents/allowed', {
        params: { infoHash },
      })
      .then((e) => e.data.success);
  }

  async isAllowed(infoHash: string, ttl: number): Promise<boolean> {
    return this.cacheManager
      .get<boolean>(torrentKey(infoHash))
      .then(async (isAllowed) => {
        if (isAllowed === undefined) {
          isAllowed = await this.fetchIsAllowed(infoHash);
          void this.cacheManager.set<boolean>(
            torrentKey(infoHash),
            isAllowed,
            ttl,
          );
        }
        return isAllowed;
      });
  }

  async registerStats(
    infoHash: string,
    peerId: string,
    uploaded: number,
    downloaded: number,
  ): Promise<Stats> {
    const url = this.configService.get<string>('ORCHESTRATOR_URL');

    // TODO: attach jwt?
    return axios
      .post(url + '/stats/report', {
        infoHash,
        peerId,
        uploaded,
        downloaded,
      })
      .then((response) => StatsSchema.parse(response.data));
  }

  async getStats(
    infoHash: string,
    userKey: string,
    peerId: string,
    uploaded: number,
    downloaded: number,
    ttl: number,
  ): Promise<Stats> {
    // start the register stats request
    const statsPromise = this.registerStats(
      infoHash,
      peerId,
      uploaded,
      downloaded,
    );

    // get the cache or await the register
    const stats =
      (await this.cacheManager.get<Stats>(statsKey(userKey))) ??
      (await statsPromise);

    // update cache in background
    void (async () =>
      this.cacheManager.set<Stats>(statsKey(userKey), await statsPromise, ttl));

    return stats;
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
  ): Promise<Stats> {
    // always allow tracker to register user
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

    return await this.getStats(
      infoHash,
      userKey,
      peerId,
      uploaded,
      downloaded,
      HourMs,
    );
  }

  async findRandomPeers(
    data: Partial<Tracker>,
    limit: number,
  ): Promise<Tracker[]> {
    return this.trackerRepository
      .createQueryBuilder()
      .where(data)
      .orderBy('RANDOM()')
      .limit(limit)
      .getMany();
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

  isPeersAllowed(stats: Stats): boolean {
    const trackerRatio = this.configService.get<number>('TRACKER_RATIO', 1);
    const uploadAllowance = this.configService.get<number>(
      'TRACKER_UPLOAD_ALLOWANCE_BYTES',
      1,
    );

    const ratio = (uploadAllowance + stats.uploaded) / stats.downloaded;
    return ratio > trackerRatio;
  }

  async getPeers(
    infoHash: string,
    userKey: string,
    stats: Stats,
    noPeerId: boolean,
  ): Promise<{ ip: string; port: number; id?: string }[]> {
    return this.findRandomPeers({ infoHash, userKey }, 50).then((e) =>
      e.map((e) => ({
        ip: e.ip,
        port: e.port,
        ...(noPeerId ? {} : { id: e.peerId }),
      })),
    );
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
    if (!(await this.isAllowed(infoHash, HourMs))) {
      throw new HttpException('Forbidden', HttpStatus.FORBIDDEN);
    }

    const stats = await this.register(
      infoHash,
      userKey,
      peerId,
      ip,
      port,
      uploaded,
      downloaded,
      event,
    );

    const peers = this.isPeersAllowed(stats)
      ? await this.getPeers(infoHash, userKey, stats, noPeerId)
      : [];

    return this.encodeTrackerResponse(peers, !!compact);
  }

  // async handleScrape(userKey: string, infoHashes: string[]) {
  //   // TODO: validate user

  //   //const stats = await this.getStats(infoHashes);

  //   return encodeToString({ files: {} });
  // }
}
