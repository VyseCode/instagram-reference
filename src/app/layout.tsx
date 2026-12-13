import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Prism — Share the light",
    template: "%s | Prism",
  },
  description:
    "Prism is a fictional photo-sharing reference app inspired by Instagram web: feed, stories, reels, explore, profiles, DMs and notifications — all local with fictional data.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full antialiased">{children}</body>
    </html>
  );
}
