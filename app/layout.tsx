import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NFL Natal Redraft · Seeds dos Playoffs",
  description: "Classificação, critérios de seed e chaveamento dos playoffs da liga.",
};

export const viewport: Viewport = { themeColor: "#151925" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
