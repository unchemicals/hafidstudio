import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Hafid Musolih — Robotics & AI Engineer",
  description:
    "Portfolio of Hafid Musolih, Robotics & Artificial Intelligence Engineering undergraduate at Universitas Airlangga and Senior Programmer at Team MARVIC.",
  openGraph: {
    title: "Hafid Musolih — Robotics & AI Engineer",
    description:
      "Underwater ROVs, Deep Ocean AI Cooling, Robotics Control Systems, and Conversational AI Interfaces.",
    url: "https://hafidstudio.vercel.app",
    siteName: "Hafid Musolih",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Hafid Musolih — Robotics & AI Engineer",
    description:
      "Robotics & AI Engineering undergraduate at Universitas Airlangga · Team MARVIC · OSEATRIX.",
  },
  icons: {
    icon: "/hafid-photo.jpg",
    apple: "/hafid-photo.jpg",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0508",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} dark`}
    >
      <body className="bg-[#090507] text-white font-sans antialiased selection:bg-amber-400/25 selection:text-white overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
