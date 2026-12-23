import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { AppPreferencesProvider } from "@/components/providers/AppPreferencesProvider";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  style: ["normal", "italic"],
  variable: "--font-sans",
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "KeyRush by ArunikaDev | Live Competitive Typing Arena",
  description:
    "Platform kompetisi typing test live oleh ArunikaDev dengan leaderboard real-time, mode Freeze & Hide, dan efek visual Sakuga VFX.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      data-theme="dark"
      data-vfx="full"
      className={`${plusJakarta.variable} ${jetBrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body>
        <AppPreferencesProvider>{children}</AppPreferencesProvider>
      </body>
    </html>
  );
}
