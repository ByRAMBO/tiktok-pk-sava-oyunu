import type { GiftInfo, Settings } from "./types";

const g = (name: string, coins: number, emoji: string): GiftInfo => ({
  id: `base:${name.toLowerCase()}`,
  name,
  coins,
  emoji,
  image: null,
});

/**
 * Başlangıç listesi (jeton değerleri yaklaşıktır). Canlı yayına bağlanınca TikTok'un
 * gerçek hediye kataloğu isim, jeton ve görseliyle birlikte otomatik indirilir.
 */
export const BASE_GIFTS: GiftInfo[] = [
  g("Rose", 1, "🌹"),
  g("TikTok", 1, "🎵"),
  g("GG", 1, "🎮"),
  g("Ice Cream Cone", 1, "🍦"),
  g("Heart Me", 1, "💗"),
  g("Finger Heart", 5, "🫰"),
  g("Panda", 5, "🐼"),
  g("Rosa", 10, "🌷"),
  g("Perfume", 20, "🧴"),
  g("Doughnut", 30, "🍩"),
  g("Cap", 99, "🧢"),
  g("Hand Hearts", 100, "🫶"),
  g("Confetti", 100, "🎉"),
  g("Sunglasses", 199, "🕶️"),
  g("Corgi", 299, "🐶"),
  g("Money Gun", 500, "💸"),
  g("Galaxy", 1000, "🌌"),
  g("Lion", 29999, "🦁"),
];

const slot = (name: string, points: number) => ({
  ...BASE_GIFTS.find((x) => x.name === name)!,
  points,
});

export const DEFAULT_SETTINGS: Settings = {
  title: "KİM DAHA İYİ?",
  watermark: "CANLI VS",
  duration: 30,
  resultSeconds: 6,
  autopilot: true,
  allowVoteChange: false,
  slots: [
    [slot("Rose", 1), slot("Finger Heart", 5), slot("Hand Hearts", 100)],
    [slot("GG", 1), slot("Panda", 5), slot("Confetti", 100)],
  ],
};
