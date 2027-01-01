"use client";

import { useEffect, useState } from "react";
import { Stage, STAGE_H, STAGE_W } from "./Stage";
import { useGame } from "./useGame";

const BG = {
  koyu: "radial-gradient(circle at 10% 10%, #3a1616 0%, transparent 45%), radial-gradient(circle at 90% 90%, #0c3329 0%, transparent 45%), #0b0c12",
  seffaf: "transparent",
  yesil: "#00ff00",
};

export function StageScreen({ bg }: { bg: keyof typeof BG }) {
  const { state } = useGame();
  const [scale, setScale] = useState(0);

  useEffect(() => {
    // 9:16 ve 16:9 fark etmeksizin ekrana sığdır
    const fit = () => setScale(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H) * 0.97);
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  return (
    <main className="fixed inset-0 overflow-hidden" style={{ background: BG[bg] }}>
      {state && !state.hidden && scale > 0 && (
        <div className="absolute left-1/2 top-1/2" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
          <Stage state={state} />
        </div>
      )}
    </main>
  );
}
