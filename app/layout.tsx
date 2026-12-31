import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Markd — The internet's shared canvas",
  description: "One infinite canvas. Two worlds. Leave your mark.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
