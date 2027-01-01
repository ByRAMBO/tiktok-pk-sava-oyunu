import { ControlEvent, TikTokLiveConnection, WebcastEvent } from "tiktok-live-connector";
import type { Viewer } from "@/lib/types";
import { getEngine } from "./engine";
import { upsertGifts } from "./store";

interface Session {
  username: string;
  conn: TikTokLiveConnection | null;
  timer: ReturnType<typeof setTimeout> | null;
  attempts: number;
}

const globalForTikTok = globalThis as typeof globalThis & { __tiktok?: Session | null };

type RawImage = { urlList?: string[] } | undefined;
interface RawUser {
  id?: string;
  displayId?: string;
  nickname?: string;
  avatarLarge?: RawImage;
  avatarMedium?: RawImage;
  avatarThumb?: RawImage;
}

function toViewer(u: RawUser | undefined): Viewer | null {
  const id = u?.displayId || u?.id;
  if (!u || !id) return null;
  const avatar = u.avatarLarge?.urlList?.[0] ?? u.avatarMedium?.urlList?.[0] ?? u.avatarThumb?.urlList?.[0] ?? null;
  return { id, username: u.displayId || id, nickname: (u.nickname || id).slice(0, 30), avatar };
}

function setStatus(status: "off" | "connecting" | "live" | "error", message = "") {
  const engine = getEngine();
  engine.connection = { status, username: globalForTikTok.__tiktok?.username ?? "", message };
  engine.changed();
}

interface RawGift {
  id: string | number;
  name?: string;
  diamond_count?: number;
  image?: { url_list?: string[] };
  icon?: { url_list?: string[] };
}

async function syncGifts(conn: TikTokLiveConnection) {
  const list = (await conn.fetchAvailableGifts()) as RawGift[];
  const gifts = list
    .filter((g) => g?.id && g.name)
    .map((g) => ({
      id: String(g.id),
      name: g.name!,
      coins: g.diamond_count ?? 1,
      image: g.image?.url_list?.[0] ?? g.icon?.url_list?.[0] ?? null,
    }));
  await upsertGifts([...new Map(gifts.map((g) => [g.id, g])).values()]);
  return gifts.length;
}

export async function connectTikTok(input: string) {
  const username = input
    .trim()
    .replace(/^https?:\/\/(www\.)?tiktok\.com\//, "")
    .replace(/^@/, "")
    .split(/[/?]/)[0];
  if (!/^[\w.]{2,30}$/.test(username)) throw new Error("Geçersiz TikTok kullanıcı adı");

  await disconnectTikTok();
  const engine = getEngine();
  engine.setDemo(false);
  globalForTikTok.__tiktok = { username, conn: null, timer: null, attempts: 0 };
  void open(globalForTikTok.__tiktok);
}

async function open(session: Session) {
  if (globalForTikTok.__tiktok !== session) return;
  const engine = getEngine();
  setStatus("connecting", "Yayına bağlanılıyor…");

  const conn = new TikTokLiveConnection(session.username, {
    processInitialData: false, // eski sohbet mesajları oy sayılmasın
    ...(process.env.EULER_API_KEY ? { apiKey: process.env.EULER_API_KEY } : {}),
  });
  session.conn = conn;

  const active = () => globalForTikTok.__tiktok === session && session.conn === conn;
  const streaks = new Map<string, number>();

  conn.on(WebcastEvent.CHAT, (d) => {
    const v = toViewer(d.user);
    if (v && active()) engine.chat(v, d.content ?? "");
  });

  conn.on(WebcastEvent.GIFT, (d) => {
    const v = toViewer(d.user);
    if (!v || !active()) return;
    const total = d.repeatCount || 1;
    let delta = total;
    // Seri hediyelerde yalnızca artışı say (aynı hediye iki kez yazılmasın)
    if (d.gift?.type === 1) {
      const key = `${v.id}:${d.giftId}:${d.groupId}`;
      delta = total - (streaks.get(key) ?? 0);
      streaks.set(key, total);
      if (streaks.size > 2000) streaks.delete(streaks.keys().next().value!);
    }
    engine.gift(
      v,
      { id: String(d.giftId), name: d.gift?.name || `Hediye ${d.giftId}`, coins: d.gift?.diamondCount ?? 1 },
      delta,
    );
  });

  const retry = (why: string) => {
    if (!active() || session.timer) return;
    session.conn = null;
    if (session.attempts >= 8) {
      setStatus("error", `${why}. Tekrar bağlanmayı dene.`);
      return;
    }
    const wait = Math.min(30, 3 * ++session.attempts);
    setStatus("connecting", `${why}. ${wait} sn sonra yeniden denenecek (${session.attempts}/8)`);
    session.timer = setTimeout(() => {
      session.timer = null;
      void open(session);
    }, wait * 1000);
  };

  conn.on(ControlEvent.DISCONNECTED, () => retry("Bağlantı koptu"));
  conn.on(WebcastEvent.STREAM_END, () => retry("Yayın sona erdi"));
  conn.on(ControlEvent.ERROR, (e) => console.error("[tiktok]", e));

  try {
    await conn.connect();
    if (!active()) return void conn.disconnect().catch(() => {});
    session.attempts = 0;
    setStatus("live", "Canlı yayına bağlandı");
    syncGifts(conn)
      .then((n) => active() && setStatus("live", `Bağlandı • ${n} hediye kataloğa alındı`))
      .catch(() => active() && setStatus("live", "Bağlandı • hediye kataloğu alınamadı"));
  } catch (e) {
    console.error("[tiktok]", e);
    const name = e instanceof Error ? e.constructor.name : "";
    const msg =
      name === "UserOfflineError"
        ? "Kullanıcı şu an canlı yayında değil"
        : `Bağlanılamadı: ${e instanceof Error ? e.message.slice(0, 140) : "bilinmeyen hata"}`;
    retry(msg);
  }
}

export async function disconnectTikTok() {
  const s = globalForTikTok.__tiktok;
  if (!s) return;
  globalForTikTok.__tiktok = null;
  if (s.timer) clearTimeout(s.timer);
  await s.conn?.disconnect().catch(() => {});
  setStatus("off");
}
