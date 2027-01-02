import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MARKD — Artificial Life Experiment",
  description: "Four autonomous pixel artists. One evolving world. An experiment in artificial creativity.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
