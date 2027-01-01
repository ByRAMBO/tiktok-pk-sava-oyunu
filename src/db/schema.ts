import { integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export const giftCatalog = pgTable("gift_catalog", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  coins: integer("coins").notNull().default(1),
  image: text("image"),
});

export const dailyRecords = pgTable(
  "daily_records",
  {
    day: text("day").notNull(),
    userId: text("user_id").notNull(),
    nickname: text("nickname").notNull(),
    avatar: text("avatar"),
    bestStreak: integer("best_streak").notNull().default(0),
    wins: integer("wins").notNull().default(0),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.day, t.userId] })],
);
