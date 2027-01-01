import { getEngine } from "@/server/engine";
import { connectTikTok, disconnectTikTok } from "@/server/tiktok";
import type { Side } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: Request) {
  // İsteğe bağlı: PANEL_KEY tanımlıysa kontrol komutları şifre ister
  const key = process.env.PANEL_KEY;
  if (key && req.headers.get("x-panel-key") !== encodeURIComponent(key)) {
    return Response.json({ error: "Panel şifresi gerekli" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body?.action) return Response.json({ error: "Geçersiz istek" }, { status: 400 });

  const engine = getEngine();
  await engine.ready;
  const side: Side = body.side === 1 ? 1 : 0;

  try {
    switch (body.action) {
      case "connect": await connectTikTok(String(body.username ?? "")); break;
      case "disconnect": await disconnectTikTok(); break;
      case "settings": await engine.updateSettings(body.settings ?? {}); break;
      case "demo": engine.setDemo(Boolean(body.on)); break;
      case "pause": engine.togglePause(); break;
      case "hide": engine.toggleHidden(); break;
      case "skip": engine.skip(); break;
      case "restart": engine.restartRound(); break;
      case "reset": engine.reset(); break;
      case "testVote": engine.testVote(side); break;
      case "testGift": engine.testGift(side, Number(body.index) || 0); break;
      case "testJoin": engine.testJoin(); break;
      case "removeContestant": engine.removeContestant(side); break;
      case "removeQueue": engine.removeFromQueue(String(body.id)); break;
      case "avatar": engine.setCustomAvatar(side, body.data ? String(body.data) : null); break;
      default:
        return Response.json({ error: "Bilinmeyen komut" }, { status: 400 });
    }
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Hata" }, { status: 400 });
  }
  return Response.json({ ok: true });
}
