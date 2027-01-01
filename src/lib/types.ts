export type Side = 0 | 1;

export interface Viewer {
  id: string;
  username: string;
  nickname: string;
  avatar: string | null;
  demo?: boolean;
}

export interface Contestant extends Viewer {
  streak: number;
  customAvatar?: string | null;
  enteredAt: number;
}

export interface QueueEntry extends Viewer {
  vip: boolean;
  joinedAt: number;
}

export interface GiftInfo {
  id: string;
  name: string;
  coins: number;
  emoji: string;
  image: string | null;
}

export interface GiftSlot extends GiftInfo {
  points: number;
}

export interface Settings {
  title: string;
  watermark: string;
  duration: number;
  resultSeconds: number;
  autopilot: boolean;
  allowVoteChange: boolean;
  slots: [GiftSlot[], GiftSlot[]];
}

export type Phase = "waiting" | "live" | "result";

export interface FeedItem {
  id: number;
  text: string;
  side: Side | null;
  kind: "gift" | "vote" | "join" | "system";
}

export interface GameState {
  settings: Settings;
  phase: Phase;
  sides: [Contestant | null, Contestant | null];
  scores: [number, number];
  votes: [number, number];
  remainingMs: number;
  roundMs: number;
  extensions: number;
  overtimes: number;
  winner: Side | null;
  round: number;
  paused: boolean;
  hidden: boolean;
  demo: boolean;
  queue: QueueEntry[];
  queueCount: number;
  champion: { nickname: string; streak: number; avatar: string | null } | null;
  feed: FeedItem[];
  notice: { id: number; text: string } | null;
  connection: { status: "off" | "connecting" | "live" | "error"; username: string; message: string };
}
