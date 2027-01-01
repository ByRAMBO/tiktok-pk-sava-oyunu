"use client";

import { useState } from "react";

export const initials = (name: string) =>
  Array.from(name.replace(/[^\p{L}\p{N}]/gu, "") || "?").slice(0, 2).join("").toLocaleUpperCase("tr");

export function Avatar({ src, name, className = "" }: { src?: string | null; name: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (src && failed !== src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={name} referrerPolicy="no-referrer" onError={() => setFailed(src)} className={`object-cover ${className}`} />
    );
  }
  return <span className={`flex items-center justify-center bg-white/15 font-black ${className}`}>{initials(name)}</span>;
}
