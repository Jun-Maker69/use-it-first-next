import type { Metadata, Viewport } from "next";
import { BottomBar } from "../components/BottomBar.tsx";
import { SyncBanner } from "../components/SyncBanner.tsx";
import { THEME_SCRIPT } from "../lib/theme.ts";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MakanFirst",
  description: "Track when your food goes off and use it first. MakanFirst helps Singapore homes waste less food.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <div className="mx-auto min-h-dvh w-full max-w-md px-3 pb-32 pt-4 md:max-w-4xl md:px-6 md:pb-12 md:pt-24"><SyncBanner />{children}</div>
        <BottomBar />
      </body>
    </html>
  );
}
