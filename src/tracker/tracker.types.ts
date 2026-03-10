export type Client = {
  client: string;
  version: string;
};

export type Peer = {
  id?: string;
  ip: string;
  port: number;
};

export enum TrackerEvent {
  Started = 'started',
  Completed = 'completed',
  Stopped = 'stopped',
}

export type Stats = {
  complete: number;
  incomplete: number;
  downloaded: number;
};
