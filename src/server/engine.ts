import { DEFAULT_SETTINGS } from "@/lib/gifts";
import type {
  Contestant,
  FeedItem,
  GameState,
  GiftSlot,
  Phase,
  QueueEntry,
  Settings,
  Side,
  Viewer,
} from "@/lib/types";
import { dailyChampion, loadSettings, recordWin, saveSettings, today } from "./store";

const SNIPE_WINDOW = 4000;
const SNIPE_ADD = 5000;
const SNIPE_MIN_POINTS = 5;
const MAX_EXTENSIONS = 3;
const TIE_ADD = 10000;
const MAX_OVERTIMES = 3;
const QUEUE_LIMIT = 500;

const DEMO_NAMES = [
  "Kerem", "Deniz", "Ömer", "Defne", "Emir", "Melis", "Kaan", "Zeynep",
  "Yusuf", "Elif", "Mert", "Ecrin", "Baran", "Nehir", "Arda", "Asya",
];

const sanitize = (s: string, max: number) => s.replace(/[\u0000-\u001f]/g, "").trim().slice(0, max);
const clamp = (n: unknown, min: number, max: number, fallback: number) => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
};

export class Engine {
  settings: Settings = DEFAULT_SETTINGS;
  connection: GameState["connection"] = { status: "off", username: "", message: "" };

  private phase: Phase = "waiting";
  private sides: [Contestant | null, Contestant | null] = [null, null];
  private scores: [number, number] = [0, 0];
  private votes: [number, number] = [0, 0];
  private remaining = 0;
  private roundMs = 30000;
  private extensions = 0;
  private overtimes = 0;
  private winner: Side | null = null;
  private round = 0;
  private paused = false;
  private hidden = false;
  private demo = false;
  private queue: QueueEntry[] = [];
  private champion: GameState["champion"] = null;
  private championDay = today();
  private demoChampion: GameState["champion"] = null;
  private feed: FeedItem[] = [];
  private notice: GameState["notice"] = null;
  private seq = 1;

  /** Bu turdaki sohbet oyları */
  private ballots = new Map<string, Side>();
  /** İzleyicinin son tuttuğu taraf (kart dışı hediyeler için) */
  private loyalty = new Map<string, Side>();
  /** Henüz taraf seçmemiş hediyecilerin bekleyen puanları */
  private pending = new Map<string, number>();
  private gifters = new Set<string>();

  private listeners = new Set<(s: GameState) => void>();
  private dirty = false;
  private last = Date.now();
  private lastDemo = 0;
  ready: Promise<void>;

  constructor() {
    this.ready = (async () => {
      this.settings = await loadSettings();
      this.champion = await dailyChampion();
      this.roundMs = this.remaining = this.settings.duration * 1000;
    })();
    setInterval(() => this.tick(), 200);
  }

  /* ---------- yayın ---------- */

  subscribe(fn: (s: GameState) => void) {
    this.listeners.add(fn);
    fn(this.snapshot());
    return () => void this.listeners.delete(fn);
  }

  changed() {
    this.dirty = true;
  }

  snapshot(): GameState {
    const demoBetter = this.demoChampion && this.demoChampion.streak > (this.champion?.streak ?? 0);
    return {
      settings: this.settings,
      phase: this.phase,
      sides: this.sides,
      scores: this.scores,
      votes: this.votes,
      remainingMs: Math.max(0, this.remaining),
      roundMs: this.roundMs,
      extensions: this.extensions,
      overtimes: this.overtimes,
      winner: this.winner,
      round: this.round,
      paused: this.paused,
      hidden: this.hidden,
      demo: this.demo,
      queue: this.queue.slice(0, 12),
      queueCount: this.queue.length,
      champion: demoBetter ? this.demoChampion : this.champion,
      feed: this.feed,
      notice: this.notice,
      connection: this.connection,
    };
  }

  private log(kind: FeedItem["kind"], text: string, side: Side | null = null) {
    this.feed = [{ id: this.seq++, kind, text, side }, ...this.feed].slice(0, 12);
    this.changed();
  }

  private say(text: string) {
    this.notice = { id: this.seq++, text };
    this.changed();
  }

  /* ---------- zaman ---------- */

  private tick() {
    const now = Date.now();
    const dt = now - this.last;
    this.last = now;

    if (this.championDay !== today()) {
      this.championDay = today();
      this.champion = null;
      this.demoChampion = null;
      this.changed();
    }

    if (!this.paused && !this.hidden) {
      if (this.demo && now - this.lastDemo > 450) {
        this.lastDemo = now;
        this.demoStep();
      }
      if (this.phase === "waiting") {
        this.fillStage();
      } else if (this.phase === "live") {
        this.remaining -= dt;
        if (this.remaining <= 0) this.finishRound();
        this.changed();
      } else if (this.settings.autopilot) {
        this.remaining -= dt;
        if (this.remaining <= 0) this.nextRound();
      }
    }

    if (this.dirty) {
      this.dirty = false;
      const snap = this.snapshot();
      this.listeners.forEach((fn) => fn(snap));
    }
  }

  private fillStage() {
    let moved = false;
    for (const side of [0, 1] as Side[]) {
      if (!this.sides[side] && this.queue.length) {
        const { id, username, nickname, avatar, demo } = this.queue.shift()!;
        this.sides[side] = { id, username, nickname, avatar, demo, streak: 0, enteredAt: Date.now() };
        moved = true;
      }
    }
    if (moved) this.changed();
    if (this.sides[0] && this.sides[1]) this.startRound();
  }

  private startRound() {
    this.phase = "live";
    this.round++;
    this.scores = [0, 0];
    this.votes = [0, 0];
    this.ballots.clear();
    this.winner = null;
    this.extensions = 0;
    this.overtimes = 0;
    this.roundMs = this.remaining = this.settings.duration * 1000;
    this.changed();
  }

  private finishRound(force = false) {
    const [a, b] = this.scores;
    let winner: Side;
    if (a === b) {
      if (!force && this.overtimes < MAX_OVERTIMES) {
        this.overtimes++;
        this.roundMs = this.remaining = TIE_ADD;
        this.say("⚖️ BERABERLİK! +10 SANİYE");
        return;
      }
      // Uzatmalar da berabere biterse tahttaki (daha uzun seri) kalır
      winner = (this.sides[1]?.streak ?? 0) > (this.sides[0]?.streak ?? 0) ? 1 : 0;
    } else {
      winner = a > b ? 0 : 1;
    }

    const champ = this.sides[winner];
    if (!champ) return;
    champ.streak++;
    this.winner = winner;
    this.phase = "result";
    this.remaining = this.roundMs = this.settings.resultSeconds * 1000;
    this.log("system", `👑 ${champ.nickname} kazandı (${champ.streak} seri)`, winner);

    const avatar = champ.customAvatar || champ.avatar;
    const entry = { nickname: champ.nickname, streak: champ.streak, avatar };
    if (champ.demo) {
      if (champ.streak > (this.demoChampion?.streak ?? 0)) this.demoChampion = entry;
    } else {
      void recordWin({ ...champ, avatar: champ.avatar }, champ.streak).then(async () => {
        this.champion = await dailyChampion();
        this.changed();
      });
    }
  }

  private nextRound() {
    if (this.winner !== null) this.sides[this.winner === 0 ? 1 : 0] = null;
    this.winner = null;
    this.phase = "waiting";
    this.scores = [0, 0];
    this.votes = [0, 0];
    this.ballots.clear();
    this.roundMs = this.remaining = this.settings.duration * 1000;
    this.changed();
    this.fillStage();
  }

  /* ---------- izleyici olayları ---------- */

  /** Profil fotoğrafı / isim her olayda yenilenir (TikTok görsel linkleri zamanla eskir) */
  private refresh(v: Viewer) {
    const targets: (Viewer | null | undefined)[] = [...this.sides, this.queue.find((q) => q.id === v.id)];
    for (const t of targets) {
      if (t && t.id === v.id) {
        if (v.avatar) t.avatar = v.avatar;
        t.nickname = v.nickname;
      }
    }
  }

  chat(v: Viewer, raw: string) {
    this.refresh(v);
    const msg = raw.trim().toLocaleLowerCase("tr");
    if (msg === "1" || msg === "2") this.vote(v, msg === "1" ? 0 : 1);
    else if (msg === "katıl" || msg === "katil") this.join(v);
  }

  join(v: Viewer) {
    if (this.sides.some((s) => s?.id === v.id) || this.queue.some((q) => q.id === v.id)) return;
    if (this.queue.length >= QUEUE_LIMIT) return;
    this.enqueue({ ...v, vip: this.gifters.has(v.id), joinedAt: Date.now() });
    this.log("join", `➕ ${v.nickname} sıraya girdi`);
  }

  private enqueue(entry: QueueEntry) {
    const at = entry.vip ? this.queue.findIndex((q) => !q.vip) : -1;
    if (at >= 0) this.queue.splice(at, 0, entry);
    else this.queue.push(entry);
  }

  private makeVip(id: string) {
    this.gifters.add(id);
    const i = this.queue.findIndex((q) => q.id === id);
    if (i >= 0 && !this.queue[i].vip) {
      const [entry] = this.queue.splice(i, 1);
      this.enqueue({ ...entry, vip: true });
      this.changed();
    }
  }

  vote(v: Viewer, side: Side) {
    this.loyalty.set(v.id, side);
    if (this.phase !== "live") return;

    const held = this.pending.get(v.id);
    if (held) {
      this.pending.delete(v.id);
      this.addPoints(side, held, true);
      this.log("gift", `🎁 ${v.nickname} bekleyen +${held} puanını kullandı`, side);
    }

    const prev = this.ballots.get(v.id);
    if (prev === side) return;
    if (prev !== undefined) {
      if (!this.settings.allowVoteChange) return;
      this.votes[prev]--;
      this.scores[prev] = Math.max(0, this.scores[prev] - 1);
    }
    this.ballots.set(v.id, side);
    this.votes[side]++;
    this.addPoints(side, 1, false);
  }

  private addPoints(side: Side, points: number, isGift: boolean) {
    this.scores[side] += points;
    if (
      isGift &&
      points >= SNIPE_MIN_POINTS &&
      this.remaining <= SNIPE_WINDOW &&
      this.extensions < MAX_EXTENSIONS
    ) {
      this.extensions++;
      this.remaining += SNIPE_ADD;
      this.roundMs = Math.max(this.roundMs, this.remaining);
      this.say(`⏱️ ANTI-SNIPE +5 SN (${this.extensions}/${MAX_EXTENSIONS})`);
    }
    this.changed();
  }

  /** count: bu olayda eklenen adet (hediye serilerinde yalnızca yeni gelenler) */
  gift(v: Viewer, gift: { id: string; name: string; coins: number }, count: number) {
    if (count <= 0) return;
    this.refresh(v);
    this.makeVip(v.id);

    const matches = (s: GiftSlot) => s.id === gift.id || s.name.toLowerCase() === gift.name.toLowerCase();
    let side: Side | null = null;
    let unit = Math.max(1, gift.coins);

    for (const s of [0, 1] as Side[]) {
      const slot = this.settings.slots[s].find(matches);
      if (slot) {
        side = s;
        unit = slot.points;
        break;
      }
    }
    if (side === null) {
      const own = this.sides.findIndex((c) => c?.id === v.id);
      side = this.loyalty.get(v.id) ?? (own >= 0 ? (own as Side) : null);
    }

    const points = unit * count;
    if (side === null || this.phase !== "live") {
      this.pending.set(v.id, (this.pending.get(v.id) ?? 0) + points);
      this.log("gift", `🎁 ${v.nickname}: ${gift.name} x${count} — 1 veya 2 yaz!`);
      return;
    }
    this.loyalty.set(v.id, side);
    this.addPoints(side, points, true);
    this.log("gift", `🎁 ${v.nickname}: ${gift.name} x${count} → +${points}`, side);
  }

  /* ---------- yayıncı komutları ---------- */

  async updateSettings(patch: Partial<Settings>) {
    const cur = this.settings;
    const slots = (patch.slots ?? cur.slots).map((list, side) =>
      [0, 1, 2].map((i) => {
        const s = list?.[i] ?? cur.slots[side][i];
        return {
          id: String(s.id).slice(0, 80),
          name: sanitize(String(s.name), 60),
          coins: clamp(s.coins, 0, 100000, 1),
          emoji: String(s.emoji ?? "🎁").slice(0, 8),
          image: typeof s.image === "string" && s.image.startsWith("https://") ? s.image : null,
          points: clamp(s.points, 1, 100000, 1),
        };
      }),
    ) as Settings["slots"];

    this.settings = {
      title: sanitize(String(patch.title ?? cur.title), 40) || DEFAULT_SETTINGS.title,
      watermark: sanitize(String(patch.watermark ?? cur.watermark), 18),
      duration: clamp(patch.duration ?? cur.duration, 10, 600, cur.duration),
      resultSeconds: clamp(patch.resultSeconds ?? cur.resultSeconds, 3, 30, cur.resultSeconds),
      autopilot: Boolean(patch.autopilot ?? cur.autopilot),
      allowVoteChange: Boolean(patch.allowVoteChange ?? cur.allowVoteChange),
      slots,
    };
    if (this.phase === "waiting") this.roundMs = this.remaining = this.settings.duration * 1000;
    this.changed();
    await saveSettings(this.settings);
  }

  setDemo(on: boolean) {
    this.demo = on;
    if (on) this.hidden = this.paused = false;
    else this.clearDemo();
    this.say(on ? "🧪 DEMO MODU AÇIK" : "DEMO MODU KAPANDI");
  }

  private clearDemo() {
    const hadDemo = this.sides.some((s) => s?.demo);
    this.queue = this.queue.filter((q) => !q.demo);
    this.sides = this.sides.map((s) => (s?.demo ? null : s)) as Engine["sides"];
    this.demoChampion = null;
    this.feed = [];
    if (hadDemo) {
      this.phase = "waiting";
      this.winner = null;
      this.scores = [0, 0];
      this.votes = [0, 0];
      this.remaining = this.roundMs = this.settings.duration * 1000;
    }
    this.changed();
  }

  demoViewer(name = DEMO_NAMES[Math.floor(Math.random() * DEMO_NAMES.length)]): Viewer {
    return {
      id: `demo:${name}`,
      username: name.toLocaleLowerCase("tr"),
      nickname: name,
      avatar: null,
      demo: true,
    };
  }

  private demoStep() {
    const r = Math.random();
    const voter = this.demoViewer(`izleyici${Math.floor(Math.random() * 60)}`);
    if (this.queue.length < 4 || r < 0.07) this.join(this.demoViewer());
    else if (r < 0.78) this.vote(voter, Math.random() < 0.52 ? 0 : 1);
    else if (r < 0.92) {
      const side: Side = Math.random() < 0.5 ? 0 : 1;
      const roll = Math.random();
      const slot = this.settings.slots[side][roll < 0.7 ? 0 : roll < 0.95 ? 1 : 2];
      this.gift(voter, slot, 1);
    }
  }

  testGift(side: Side, index: number) {
    const slot = this.settings.slots[side][index];
    if (slot) this.gift(this.demoViewer("Test"), slot, 1);
  }

  testVote(side: Side) {
    this.vote(this.demoViewer(`test${this.seq++}`), side);
  }

  testJoin() {
    const taken = new Set([...this.sides, ...this.queue].map((x) => x?.nickname));
    const name = DEMO_NAMES.find((n) => !taken.has(n)) ?? `Test ${this.seq++}`;
    this.join(this.demoViewer(name));
  }

  togglePause() {
    this.paused = !this.paused;
    this.changed();
  }

  toggleHidden() {
    this.hidden = !this.hidden;
    this.changed();
  }

  /** Canlı turu hemen bitirir; sonuç ekranındaysa sıradaki tura geçer */
  skip() {
    if (this.phase === "live") this.finishRound(true);
    else if (this.phase === "result") this.nextRound();
  }

  restartRound() {
    if (this.sides[0] && this.sides[1]) {
      if (this.winner !== null) this.sides[this.winner]!.streak--;
      this.round--;
      this.startRound();
    }
  }

  removeContestant(side: Side) {
    if (!this.sides[side]) return;
    this.sides[side] = null;
    this.phase = "waiting";
    this.winner = null;
    this.scores = [0, 0];
    this.votes = [0, 0];
    this.remaining = this.roundMs = this.settings.duration * 1000;
    this.changed();
  }

  removeFromQueue(id: string) {
    this.queue = this.queue.filter((q) => q.id !== id);
    this.changed();
  }

  setCustomAvatar(side: Side, data: string | null) {
    const c = this.sides[side];
    if (!c) return;
    if (data && !(data.startsWith("data:image/jpeg;base64,") && data.length < 600_000)) return;
    c.customAvatar = data;
    this.changed();
  }

  reset() {
    this.sides = [null, null];
    this.queue = [];
    this.feed = [];
    this.phase = "waiting";
    this.winner = null;
    this.round = 0;
    this.scores = [0, 0];
    this.votes = [0, 0];
    this.ballots.clear();
    this.loyalty.clear();
    this.pending.clear();
    this.gifters.clear();
    this.demoChampion = null;
    this.paused = false;
    this.remaining = this.roundMs = this.settings.duration * 1000;
    this.changed();
  }
}

const globalForEngine = globalThis as typeof globalThis & { __engine?: Engine };

export function getEngine() {
  return (globalForEngine.__engine ??= new Engine());
}
