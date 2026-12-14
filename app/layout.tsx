import type { Metadata, Viewport } from "next";
import { BackgroundFX } from "./components/BackgroundFX";
import SourceCapture from "./components/SourceCapture";
import "./globals.css";

export const metadata: Metadata = {
  title: "Moonbag.ai — the trading system that tests itself",
  description:
    "Moonbag runs a lab of trading strategies on live markets: it tests new ones, promotes what holds up, retires what stops working, and grades every setup in public.",
  metadataBase: new URL("https://moonbag.ai"),
  keywords: [
    "AI trading",
    "crypto",
    "stocks",
    "market intelligence",
    "trade execution",
    "opportunity scanner",
    "trading signals",
  ],
  authors: [{ name: "Moonbag.ai" }],
  openGraph: {
    title: "Moonbag.ai — the trading system that tests itself",
    description:
      "Live levels and setups from a strategy lab that grades itself in public.",
    url: "https://moonbag.ai",
    siteName: "Moonbag.ai",
    type: "website",
    images: [
      {
        url: "/logos/moonbag-logo-black.png",
        width: 1092,
        height: 1092,
        alt: "Moonbag.ai",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "Moonbag.ai",
    description:
      "The trading system that tests itself. Levels, setups and a public scorecard.",
    creator: "@moonbagai",
  },
  icons: {
    icon: [{ url: "/logos/mark.svg", type: "image/svg+xml" }, { url: "/logos/moonbag-icon-dark.png", sizes: "any" }],
    apple: "/logos/moonbag-icon-dark.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="bg-black">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="relative min-h-screen text-white antialiased">
        <BackgroundFX />
        <SourceCapture />
        {children}
      </body>
    </html>
  );
}
