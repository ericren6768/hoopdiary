import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { AuthProvider } from "@/contexts/AuthContext";
import ActiveGameResume from "@/components/ActiveGameResume";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import { ToastProvider } from "@/components/ToastProvider";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

const inter = localFont({
  variable: "--font-geist-sans",
  src: [
    {
      path: "../../node_modules/@fontsource/inter/files/inter-latin-400-normal.woff",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../node_modules/@fontsource/inter/files/inter-latin-700-normal.woff",
      weight: "700",
      style: "normal",
    },
    {
      path: "../../node_modules/@fontsource/inter/files/inter-latin-900-normal.woff",
      weight: "900",
      style: "normal",
    },
  ],
});

export const viewport: Viewport = {
  viewportFit: 'cover',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
}

export const metadata: Metadata = {
  metadataBase: new URL('https://hoopdiary.com'),
  title: "HoopDiary",
  description: "Track every rep. Own your game.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "HoopDiary",
  },
  icons: {
    icon: "/icon-192.png",
    apple: "/icon-192.png",
  },
};

// iPhone splash screens — physical pixels (CSS px × DPR)
// Served via /api/splash?w=X&h=Y, cached at CDN after first hit
const SPLASH = [
  { w: 1320, h: 2868, cssW: 440, cssH: 956,  dpr: 3 }, // iPhone 16 Pro Max
  { w: 1206, h: 2622, cssW: 402, cssH: 874,  dpr: 3 }, // iPhone 16 Pro
  { w: 1290, h: 2796, cssW: 430, cssH: 932,  dpr: 3 }, // iPhone 16 Plus / 15 Pro Max / 14 Pro Max / 14 Plus
  { w: 1179, h: 2556, cssW: 393, cssH: 852,  dpr: 3 }, // iPhone 16 / 15 / 14
  { w: 1284, h: 2778, cssW: 428, cssH: 926,  dpr: 3 }, // iPhone 13 Pro Max / 12 Pro Max
  { w: 1170, h: 2532, cssW: 390, cssH: 844,  dpr: 3 }, // iPhone 13 / 13 Pro / 12 / 12 Pro
  { w: 1125, h: 2436, cssW: 375, cssH: 812,  dpr: 3 }, // iPhone 13 mini / X / XS / 11 Pro
  { w: 1242, h: 2688, cssW: 414, cssH: 896,  dpr: 3 }, // iPhone 11 Pro Max / XS Max
  { w:  828, h: 1792, cssW: 414, cssH: 896,  dpr: 2 }, // iPhone 11 / XR
  { w:  750, h: 1334, cssW: 375, cssH: 667,  dpr: 2 }, // iPhone SE / 8 / 7 / 6s
  { w: 1242, h: 2208, cssW: 414, cssH: 736,  dpr: 3 }, // iPhone 8 Plus / 7 Plus
]

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <head>
        {SPLASH.map(({ w, h, cssW, cssH, dpr }) => (
          <link
            key={`${w}x${h}`}
            rel="apple-touch-startup-image"
            href={`/api/splash?w=${w}&h=${h}`}
            media={`screen and (device-width: ${cssW}px) and (device-height: ${cssH}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)`}
          />
        ))}
      </head>
      <body className="min-h-full flex flex-col">
        <ServiceWorkerRegister />
        <AuthProvider>
          <ActiveGameResume />
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
