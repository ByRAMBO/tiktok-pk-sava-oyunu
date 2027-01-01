import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kim Daha İyi? — TikTok LIVE VS Oyunu",
  description: "İzleyicilerin yarışmacıya dönüştüğü canlı yayın oylama oyunu.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,500;0,700;0,800;0,900;1,900&display=swap" />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
