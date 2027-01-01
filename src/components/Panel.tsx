"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GameState, GiftInfo, GiftSlot, Settings, Side } from "@/lib/types";
import { Avatar } from "./Avatar";
import { GiftIcon } from "./Stage";
import { useGame } from "./useGame";

type Send = (action: string, extra?: Record<string, unknown>) => Promise<void>;

const SHORTCUTS = [
  ["H", "Ekranı acil gizle / göster"],
  ["Boşluk", "Duraklat / devam"],
  ["N", "Turu bitir / sıradaki tur"],
  ["R", "Turu yeniden başlat"],
  ["D", "Demo modu aç / kapat"],
  ["1 / 2", "Test oyu ver"],
  ["J", "Test yarışmacısı ekle"],
];

export function Panel() {
  const { state, online } = useGame();
  const [error, setError] = useState("");

  const send: Send = useCallback(async (action, extra = {}) => {
    const post = () =>
      fetch("/api/control", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-panel-key": encodeURIComponent(localStorage.getItem("panelKey") ?? ""),
        },
        body: JSON.stringify({ action, ...extra }),
      });
    try {
      let res = await post();
      if (res.status === 401) {
        const key = window.prompt("Panel şifresi:");
        if (key === null) return;
        localStorage.setItem("panelKey", key);
        res = await post();
      }
      setError(res.ok ? "" : ((await res.json().catch(() => ({}))).error ?? "Komut başarısız"));
    } catch {
      setError("Sunucuya ulaşılamadı");
    }
  }, []);

  const demoOn = state?.demo ?? false;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || el.closest("input, textarea, select")) return;
      const map: Record<string, () => void> = {
        h: () => send("hide"),
        " ": () => send("pause"),
        n: () => send("skip"),
        r: () => send("restart"),
        d: () => send("demo", { on: !demoOn }),
        j: () => send("testJoin"),
        "1": () => send("testVote", { side: 0 }),
        "2": () => send("testVote", { side: 1 }),
      };
      const fn = map[e.key.toLowerCase()];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [send, demoOn]);

  if (!state) return <main className="min-h-screen bg-[#0b0c12] p-10 font-bold">Oyun yükleniyor…</main>;

  const conn = state.connection;
  const dot = { off: "bg-gray-500", connecting: "bg-amber-400 animate-pulse", live: "bg-rose-500", error: "bg-red-700" }[conn.status];

  return (
    <main className="min-h-screen bg-[#0b0c12] p-4 lg:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black italic">
          👑 KİM DAHA <span className="gold-text">İYİ?</span>
          <span className="ml-2 text-sm font-bold not-italic text-white/40">Yayıncı Paneli</span>
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <button className={`btn ${state.demo ? "!border-amber-400 !bg-amber-400 !text-black" : ""}`} onClick={() => send("demo", { on: !state.demo })}>
            🧪 Demo {state.demo ? "Açık" : "Başlat"}
          </button>
          <button className="btn" onClick={() => send("pause")}>{state.paused ? "▶️ Devam" : "⏸ Duraklat"}</button>
          <button className="btn" onClick={() => send("skip")}>⏭ Turu bitir</button>
          <button className={`btn ${state.hidden ? "!bg-red-600" : "!border-red-500/60"}`} onClick={() => send("hide")}>
            🛡️ {state.hidden ? "EKRAN GİZLİ — Göster" : "Acil Gizle"}
          </button>
        </div>
      </header>

      {(error || !online) && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm font-bold">
          {error || "Sunucu bağlantısı koptu, yeniden deneniyor…"}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(320px,440px)_1fr]">
        <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <section className="panel">
            <h2 className="mb-2 font-black">📺 Anlık Önizleme</h2>
            <iframe src="/sahne" title="Önizleme" className="pointer-events-none aspect-[660/820] w-full rounded-xl border border-white/10" />
          </section>
          <StageLinks />
        </div>

        <div className="grid content-start gap-4 xl:grid-cols-2">
          <section className="panel xl:col-span-2">
            <h2 className="mb-2 flex items-center gap-2 font-black">
              <span className={`h-3 w-3 rounded-full ${dot}`} /> TikTok LIVE Bağlantısı
            </h2>
            <ConnectForm conn={conn} send={send} />
            <p className="mt-2 text-xs text-white/50">
              {conn.message || "Yayını başlat, kullanıcı adını yaz ve Bağlan'a bas. Yayın açmadan denemek için Demo'yu kullan."}
            </p>
          </section>

          <Contestants state={state} send={send} />

          <section className="panel">
            <h2 className="mb-3 font-black">🕹️ Test Araçları</h2>
            <div className="grid grid-cols-2 gap-2">
              {([0, 1] as Side[]).map((side) => (
                <div key={side} className="space-y-2">
                  <button className="btn w-full" onClick={() => send("testVote", { side })}>
                    {side ? "Sağa" : "Sola"} oy ({side + 1})
                  </button>
                  {state.settings.slots[side].map((g, index) => (
                    <button key={index} className="btn flex w-full items-center justify-center gap-2" onClick={() => send("testGift", { side, index })}>
                      <GiftIcon gift={g} size={18} /> +{g.points}
                    </button>
                  ))}
                </div>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <button className="btn" onClick={() => send("testJoin")}>➕ Yarışmacı</button>
              <button className="btn" onClick={() => send("restart")}>🔁 Tur</button>
              <button className="btn" onClick={() => window.confirm("Sahne ve sıra sıfırlansın mı?") && send("reset")}>🗑 Sıfırla</button>
            </div>
            <h3 className="mb-1 mt-4 text-xs font-black text-white/50">KLAVYE KISAYOLLARI</h3>
            {SHORTCUTS.map(([k, d]) => (
              <div key={k} className="flex justify-between py-0.5 text-xs">
                <kbd className="rounded bg-white/10 px-2">{k}</kbd>
                <span className="text-white/60">{d}</span>
              </div>
            ))}
          </section>

          <SettingsForm settings={state.settings} send={send} connMessage={conn.message} />
        </div>
      </div>
    </main>
  );
}

function ConnectForm({ conn, send }: { conn: GameState["connection"]; send: Send }) {
  const [username, setUsername] = useState("");
  useEffect(() => setUsername((u) => u || conn.username || localStorage.getItem("ttUser") || ""), [conn.username]);
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        localStorage.setItem("ttUser", username);
        void send("connect", { username });
      }}
    >
      <input className="field" placeholder="@kullaniciadi" value={username} onChange={(e) => setUsername(e.target.value)} />
      <button className="btn !bg-rose-600">Bağlan</button>
      {conn.status !== "off" && (
        <button type="button" className="btn" onClick={() => send("disconnect")}>Kes</button>
      )}
    </form>
  );
}

function StageLinks() {
  const [copied, setCopied] = useState("");
  return (
    <section className="panel">
      <h2 className="mb-1 font-black">🔗 Sahne Linkleri</h2>
      <p className="mb-2 text-xs text-white/50">OBS / LIVE Studio’da “Tarayıcı kaynağı” olarak ekle. 9:16 için 1080×1920, 16:9 için 1920×1080.</p>
      {[["koyu", "Koyu neon"], ["seffaf", "Şeffaf"], ["yesil", "Yeşil ekran"]].map(([bg, label]) => (
        <div key={bg} className="mb-1.5 flex gap-2">
          <a className="btn flex-1" href={`/sahne?bg=${bg}`} target="_blank">↗ {label}</a>
          <button
            className="btn"
            onClick={async () => {
              const url = `${location.origin}/sahne?bg=${bg}`;
              try {
                await navigator.clipboard.writeText(url);
                setCopied(bg);
              } catch {
                window.prompt("Linki kopyala:", url);
              }
            }}
          >
            {copied === bg ? "✅ Kopyalandı" : "Kopyala"}
          </button>
        </div>
      ))}
    </section>
  );
}

async function toJpeg(file: File) {
  const img = await createImageBitmap(file);
  const size = 600;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const s = Math.max(size / img.width, size / img.height);
  canvas.getContext("2d")!.drawImage(img, (size - img.width * s) / 2, (size - img.height * s) / 2, img.width * s, img.height * s);
  return canvas.toDataURL("image/jpeg", 0.85);
}

function Contestants({ state, send }: { state: GameState; send: Send }) {
  return (
    <section className="panel">
      <h2 className="mb-3 font-black">🎤 Sahne & Sıra</h2>
      {([0, 1] as Side[]).map((side) => {
        const c = state.sides[side];
        return (
          <div key={side} className="mb-2 flex items-center gap-2 rounded-xl bg-white/5 p-2 text-sm">
            <b className={`rounded px-2 ${side ? "bg-emerald-500" : "bg-orange-500"}`}>{side + 1}</b>
            <span className="min-w-0 flex-1 truncate font-bold">{c ? `${c.nickname} (🔥${c.streak})` : "Boş"}</span>
            {c && (
              <>
                <label className="btn !px-2 !py-1" title="Özel fotoğraf yükle">
                  📷
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void send("avatar", { side, data: await toJpeg(file) });
                    }}
                  />
                </label>
                {c.customAvatar && (
                  <button className="btn !px-2 !py-1" title="TikTok fotoğrafına dön" onClick={() => send("avatar", { side, data: null })}>↺</button>
                )}
                <button className="btn !px-2 !py-1" title="Sahneden çıkar" onClick={() => send("removeContestant", { side })}>✕</button>
              </>
            )}
          </div>
        );
      })}
      <h3 className="mb-1 mt-3 text-xs font-black text-white/50">SIRA ({state.queueCount})</h3>
      <div className="max-h-48 space-y-1 overflow-auto">
        {state.queue.map((q, i) => (
          <div key={q.id} className="flex items-center gap-2 text-sm">
            <span className="w-5 text-white/40">{i + 1}</span>
            <Avatar src={q.avatar} name={q.nickname} className="h-7 w-7 rounded-full text-[10px]" />
            <span className="min-w-0 flex-1 truncate">{q.nickname} {q.vip && "⭐ VIP"}</span>
            <button className="text-white/40 hover:text-white" onClick={() => send("removeQueue", { id: q.id })}>✕</button>
          </div>
        ))}
        {!state.queueCount && <p className="text-xs text-white/40">Sırada kimse yok.</p>}
      </div>
    </section>
  );
}

function SettingsForm({ settings, send, connMessage }: { settings: Settings; send: Send; connMessage: string }) {
  const [draft, setDraft] = useState<Settings | null>(null);
  const [gifts, setGifts] = useState<GiftInfo[]>([]);
  const [saved, setSaved] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const d = draft ?? settings;

  // Bağlantı durumu değişince (katalog indiğinde) listeyi yenile
  useEffect(() => {
    fetch("/api/gifts").then((r) => r.json()).then(setGifts).catch(() => {});
  }, [connMessage]);

  const set = (patch: Partial<Settings>) => setDraft({ ...d, ...patch });
  const setSlot = (side: Side, index: number, slot: GiftSlot) => {
    const slots = d.slots.map((l) => [...l]) as Settings["slots"];
    slots[side][index] = slot;
    set({ slots });
  };

  const save = async () => {
    await send("settings", { settings: d });
    setDraft(null);
    setSaved(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaved(false), 2000);
  };

  return (
    <section className="panel xl:col-span-2">
      <h2 className="mb-3 font-black">⚙️ Ayarlar</h2>
      <div className="grid gap-3 md:grid-cols-4">
        <label className="text-xs text-white/60">Başlık
          <input className="field" maxLength={40} value={d.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <label className="text-xs text-white/60">Filigran (kanal adın)
          <input className="field" maxLength={18} value={d.watermark} onChange={(e) => set({ watermark: e.target.value })} />
        </label>
        <label className="text-xs text-white/60">Tur süresi (sn)
          <input className="field" type="number" min={10} max={600} value={d.duration || ""} onChange={(e) => set({ duration: Number(e.target.value) })} />
        </label>
        <label className="text-xs text-white/60">Kazanan ekranı (sn)
          <input className="field" type="number" min={3} max={30} value={d.resultSeconds || ""} onChange={(e) => set({ resultSeconds: Number(e.target.value) })} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-5 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={d.autopilot} onChange={(e) => set({ autopilot: e.target.checked })} /> Otomatik pilot (yeni tur kendisi başlar)
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={d.allowVoteChange} onChange={(e) => set({ allowVoteChange: e.target.checked })} /> Oy değiştirmeye izin ver
        </label>
      </div>

      <h3 className="mb-2 mt-4 font-black">
        🎁 Kart Hediyeleri <span className="text-xs font-bold text-white/40">Katalogda {gifts.length} hediye</span>
      </h3>
      <div className="grid gap-3 md:grid-cols-2">
        {([0, 1] as Side[]).map((side) => (
          <div key={side} className={`space-y-2 rounded-xl border p-3 ${side ? "border-emerald-500/40" : "border-orange-500/40"}`}>
            <b className="text-sm">{side ? "SAĞ (2)" : "SOL (1)"} yarışmacı</b>
            {d.slots[side].map((slot, i) => (
              <GiftPicker key={i} slot={slot} gifts={gifts} onChange={(s) => setSlot(side, i, s)} />
            ))}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-white/50">
        Bu 6 hediye dışındakiler 1 jeton = 1 puan olarak, gönderenin oy verdiği tarafa yazılır. Aynı hediyeyi iki karta birden koyma (sola sayılır).
      </p>
      <div className="mt-3 flex items-center gap-3">
        <button className="btn !bg-amber-400 !text-black" onClick={save}>Kaydet</button>
        {draft && <button className="btn" onClick={() => setDraft(null)}>Vazgeç</button>}
        {saved && <span className="text-sm text-emerald-400">✅ Kaydedildi</span>}
      </div>
    </section>
  );
}

function GiftPicker({ slot, gifts, onChange }: { slot: GiftSlot; gifts: GiftInfo[]; onChange: (s: GiftSlot) => void }) {
  const [query, setQuery] = useState<string | null>(null);
  const q = (query ?? "").toLocaleLowerCase("en");
  const results = query === null ? [] : gifts.filter((g) => g.name.toLocaleLowerCase("en").includes(q) || String(g.coins) === q).slice(0, 40);

  return (
    <div className="relative flex items-center gap-2">
      <GiftIcon gift={slot} />
      <input
        className="field"
        value={query ?? `${slot.name} (${slot.coins} jeton)`}
        placeholder="İsim veya jeton ara"
        onFocus={() => setQuery("")}
        onBlur={() => setQuery(null)}
        onChange={(e) => setQuery(e.target.value)}
      />
      <span className="text-sm">+</span>
      <input
        className="field !w-20"
        type="number"
        min={1}
        aria-label="Puan"
        value={slot.points || ""}
        onChange={(e) => onChange({ ...slot, points: Number(e.target.value) })}
      />
      {query !== null && (
        <div className="absolute left-7 right-0 top-full z-20 max-h-56 overflow-auto rounded-xl border border-white/20 bg-[#171a25] shadow-2xl">
          {results.map((g) => (
            <button
              key={g.id}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-white/10"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange({ ...g, points: slot.points });
                setQuery(null);
                (document.activeElement as HTMLElement)?.blur();
              }}
            >
              <GiftIcon gift={g} size={20} />
              <span className="flex-1">{g.name}</span>
              <span className="text-white/40">{g.coins} 💎</span>
            </button>
          ))}
          {!results.length && <p className="p-3 text-xs text-white/50">Sonuç yok</p>}
        </div>
      )}
    </div>
  );
}
