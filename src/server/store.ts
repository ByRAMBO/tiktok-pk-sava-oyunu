import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, dailyRecords, giftCatalog } from "@/db/schema";
import { BASE_GIFTS, DEFAULT_SETTINGS } from "@/lib/gifts";
import type { GiftInfo, Settings, Viewer } from "@/lib/types";

const log = (e: unknown) => console.error("[store]", e instanceof Error ? e.message : e);

export const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());

export async function loadSettings(): Promise<Settings> {
  try {
    const [row] = await db.select().from(appSettings).where(eq(appSettings.key, "settings"));
    return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) };
  } catch (e) {
    log(e);
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(value: Settings) {
  await db
    .insert(appSettings)
    .values({ key: "settings", value })
    .onConflictDoUpdate({ target: appSettings.key, set: { value } })
    .catch(log);
}

export async function upsertGifts(gifts: Omit<GiftInfo, "emoji">[]) {
  for (let i = 0; i < gifts.length; i += 200) {
    await db
      .insert(giftCatalog)
      .values(gifts.slice(i, i + 200).map(({ id, name, coins, image }) => ({ id, name, coins, image })))
      .onConflictDoUpdate({
        target: giftCatalog.id,
        set: { name: sql`excluded.name`, coins: sql`excluded.coins`, image: sql`excluded.image` },
      })
      .catch(log);
  }
}

export async function listGifts(): Promise<GiftInfo[]> {
  let rows: (typeof giftCatalog.$inferSelect)[] = [];
  try {
    rows = await db.select().from(giftCatalog);
  } catch (e) {
    log(e);
  }
  const emojiOf = (name: string) =>
    BASE_GIFTS.find((b) => b.name.toLowerCase() === name.toLowerCase())?.emoji ?? "🎁";
  const real = rows.map((r) => ({ ...r, emoji: emojiOf(r.name) }));
  const names = new Set(real.map((r) => r.name.toLowerCase()));
  return [...real, ...BASE_GIFTS.filter((b) => !names.has(b.name.toLowerCase()))].sort(
    (a, b) => a.coins - b.coins || a.name.localeCompare(b.name),
  );
}

export async function recordWin(v: Viewer, streak: number) {
  await db
    .insert(dailyRecords)
    .values({ day: today(), userId: v.id, nickname: v.nickname, avatar: v.avatar, bestStreak: streak, wins: 1 })
    .onConflictDoUpdate({
      target: [dailyRecords.day, dailyRecords.userId],
      set: {
        nickname: v.nickname,
        avatar: v.avatar,
        bestStreak: sql`greatest(${dailyRecords.bestStreak}, ${streak})`,
        wins: sql`${dailyRecords.wins} + 1`,
        updatedAt: new Date(),
      },
    })
    .catch(log);
}

export async function dailyChampion() {
  try {
    const [r] = await db
      .select()
      .from(dailyRecords)
      .where(eq(dailyRecords.day, today()))
      .orderBy(desc(dailyRecords.bestStreak), desc(dailyRecords.wins))
      .limit(1);
    return r ? { nickname: r.nickname, streak: r.bestStreak, avatar: r.avatar } : null;
  } catch (e) {
    log(e);
    return null;
  }
}
