"use client";

import type { Contestant, GameState, GiftSlot, Side } from "@/lib/types";
import { Avatar, initials } from "./Avatar";

export const STAGE_W = 660;
export const STAGE_H = 820;

export function GiftIcon({ gift, size = 22 }: { gift: { image: string | null; emoji: string; name: string }; size?: number }) {
  return gift.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={gift.image} alt={gift.name} referrerPolicy="no-referrer" style={{ width: size, height: size }} className="object-contain" />
  ) : (
    <span style={{ fontSize: size * 0.85, lineHeight: 1 }}>{gift.emoji}</span>
  );
}

function PlayerCard({
  player,
  side,
  votes,
  gifts,
  state,
}: {
  player: Contestant | null;
  side: Side;
  votes: number;
  gifts: GiftSlot[];
  state: GameState;
}) {
  const result = state.phase === "result";
  const won = result && state.winner === side;
  const lost = result && state.winner !== side;
  const photo = player?.customAvatar || player?.avatar;

  return (
    <div
      className={`player ${side === 0 ? "player-left" : "player-right"} ${won ? "player-won" : ""} ${lost ? "player-lost" : ""}`}
      style={won ? { transform: `translateX(${side === 0 ? 156 : -156}px) scale(1.07)` } : undefined}
    >
      <div className="player-inner">
        {player ? (
          <div key={player.id} className="absolute inset-0">
            {photo ? (
              <Avatar src={photo} name={player.nickname} className="absolute inset-0 h-full w-full text-8xl" />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[104px] font-black leading-none drop-shadow-xl">{initials(player.nickname)}</span>
                <span className="mt-4 text-sm font-bold tracking-[0.25em] text-white/35">PROFİL</span>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/90 to-transparent" />
            <div className="absolute inset-x-3 bottom-4 truncate text-center text-[28px] font-extrabold drop-shadow">
              {player.nickname}
            </div>
            <div className="laser">
              <span className="laser-mark">{state.settings.watermark}</span>
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-4 text-center">
            <span className="animate-pulse text-7xl">❔</span>
            <span className="text-xl font-extrabold">Rakip bekleniyor</span>
            <span className="rounded-full bg-black/40 px-4 py-1.5 text-base font-bold text-amber-300">“katıl” yaz</span>
          </div>
        )}

        <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {!!player?.streak && <span className="pill">🔥 {player.streak} SERİ</span>}
          <span className="pill">💬 {votes}</span>
        </div>
        <div className="absolute right-3 top-3 flex flex-col items-end gap-1.5">
          {gifts.map((g, i) => (
            <span key={i} className="pill !text-[15px]" title={g.name}>
              <GiftIcon gift={g} /> +{g.points}
            </span>
          ))}
        </div>
      </div>
      {won && <div className="win-badge">👑 KAZANDI</div>}
    </div>
  );
}

export function Stage({ state }: { state: GameState }) {
  const { settings, scores, sides } = state;
  const total = scores[0] + scores[1];
  const left = total ? Math.round((scores[0] / total) * 100) : 50;
  const seconds = Math.ceil(state.remainingMs / 1000);
  const live = state.phase === "live";
  const danger = live && seconds <= 5;
  const progress = live ? Math.min(1, state.remainingMs / state.roundMs) : 1;
  const words = settings.title.trim().split(/\s+/);
  const lastWord = words.pop();
  const color = danger ? "#ff3b5c" : "#fbbf24";

  return (
    <div className="stage-card" style={{ width: STAGE_W, height: STAGE_H }}>
      <header className="grid grid-cols-[1fr_88px_1fr] items-center gap-2">
        <div className="flex items-center gap-2 font-black italic leading-tight" style={{ fontSize: settings.title.length > 18 ? 19 : 25 }}>
          <span className="not-italic">👑</span>
          <span>
            {words.join(" ")} <span className="gold-text">{lastWord}</span>
          </span>
        </div>
        <div className={`relative h-[88px] w-[88px] ${danger ? "animate-pulse" : ""}`}>
          <svg viewBox="0 0 88 88" className="-rotate-90">
            <circle cx="44" cy="44" r="39" fill="#0b0d14" stroke="#ffffff18" strokeWidth="6" />
            <circle cx="44" cy="44" r="39" fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeDasharray={245} strokeDashoffset={245 * (1 - progress)} />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-3xl font-black" style={{ color: danger ? color : undefined }}>
            {state.paused ? "⏸" : live ? seconds : state.phase === "result" ? "👑" : "…"}
          </span>
        </div>
        <div className="justify-self-end rounded-full border border-amber-300/25 bg-black/30 px-3 py-2 text-[13px] font-bold">
          {state.champion ? (
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="text-white/50">Bugün</span> 👑
              <span className="max-w-[80px] truncate">{state.champion.nickname}</span>•
              <span className="text-amber-300">{state.champion.streak} seri</span>
            </span>
          ) : (
            <span className="text-white/50">Günün birincisi?</span>
          )}
        </div>
      </header>

      <div className="relative mt-4 grid grid-cols-2 gap-5">
        {([0, 1] as Side[]).map((side) => (
          <PlayerCard key={side} side={side} player={sides[side]} votes={state.votes[side]} gifts={settings.slots[side]} state={state} />
        ))}
        {state.phase !== "result" && (
          <div className="vs-badge">
            <span className="text-3xl font-black italic leading-none text-amber-200">VS</span>
            {settings.watermark && <span className="max-w-[100px] truncate text-[10px] font-extrabold tracking-wide text-white/70">{settings.watermark}</span>}
          </div>
        )}
        {state.notice && (
          <div key={state.notice.id} className="notice">
            {state.notice.text}
          </div>
        )}
        {state.phase === "result" && (
          <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
            {Array.from({ length: 36 }, (_, i) => (
              <i
                key={i}
                className="confetti"
                style={{ left: `${(i * 37) % 100}%`, background: ["#fbbf24", "#ff4d6d", "#2dd4a7", "#fff"][i % 4], animationDelay: `${(i % 12) * 0.14}s` }}
              />
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-5">
        <div className="score border-orange-500/50">
          <span className="flex items-center gap-2">
            <b className="num bg-orange-500">1</b> SOL
          </span>
          <span key={scores[0]} className="bump text-4xl font-black">{scores[0]}</span>
          <span className="w-14 text-right text-orange-300">%{total ? left : 50}</span>
        </div>
        <div className="score border-emerald-400/50">
          <span className="w-14 text-emerald-300">%{total ? 100 - left : 50}</span>
          <span key={scores[1]} className="bump text-4xl font-black">{scores[1]}</span>
          <span className="flex items-center gap-2">
            SAĞ <b className="num bg-emerald-500">2</b>
          </span>
        </div>
      </div>

      <div className="relative mt-3 h-3.5 overflow-visible rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600">
        <div className="h-full rounded-l-full bg-gradient-to-r from-rose-500 via-orange-500 to-amber-400 transition-all duration-500" style={{ width: `${left}%` }} />
        <div className="absolute -top-1.5 h-[26px] w-2 -translate-x-1/2 rounded bg-white shadow-[0_0_14px_#fff] transition-all duration-500" style={{ left: `${left}%` }} />
      </div>

      <div className="mt-4 flex h-11 items-center gap-2 overflow-hidden">
        <span className="shrink-0 text-xs font-extrabold tracking-widest text-white/45">SIRADA ({state.queueCount})</span>
        {state.queue.slice(0, 7).map((q) => (
          <div key={q.id} className="relative shrink-0">
            <Avatar src={q.avatar} name={q.nickname} className={`h-10 w-10 rounded-full text-sm ${q.vip ? "ring-2 ring-amber-300" : ""}`} />
            {q.vip && <span className="absolute -right-1 -top-1 text-[11px]">⭐</span>}
          </div>
        ))}
        {!state.queueCount && <span className="text-sm font-bold text-white/60">“katıl” yaz, sahneye çık!</span>}
      </div>

      <div className="mt-2 flex h-[58px] flex-col gap-0.5 overflow-hidden text-[14px] font-bold">
        {state.feed.slice(0, 3).map((f) => (
          <div key={f.id} className={`feed-item truncate ${f.side === 0 ? "text-orange-300" : f.side === 1 ? "text-emerald-300" : "text-white/70"}`}>
            {f.text}
          </div>
        ))}
      </div>

      <footer className="mt-2 rounded-xl border border-white/10 bg-black/30 py-2 text-center text-[14px] font-extrabold">
        <span className="text-orange-300">1</span> / <span className="text-emerald-300">2</span> yaz oy ver • <span className="text-amber-300">katıl</span> yaz yarış • 🎁 1 Jeton = 1 Puan
      </footer>
    </div>
  );
}
