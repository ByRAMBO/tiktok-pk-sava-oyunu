"use client";

import { useEffect, useState } from "react";
import type { GameState } from "@/lib/types";

export function useGame() {
  const [state, setState] = useState<GameState | null>(null);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const source = new EventSource("/api/stream");
    source.onmessage = (e) => {
      setState(JSON.parse(e.data));
      setOnline(true);
    };
    source.onerror = () => setOnline(false);
    return () => source.close();
  }, []);

  return { state, online };
}
