"use client";

import { useCallback, useEffect, useState } from "react";
import type { ThemeMode } from "@/data/portfolio";
import OceanCanvas from "@/components/OceanCanvas";
import ThemeTogglePill from "@/components/ThemeTogglePill";
import HeroCommandBar from "@/components/HeroCommandBar";

export default function HomePage() {
  const [theme, setTheme] = useState<ThemeMode>("sunset");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const handleThemeChange = useCallback((next: ThemeMode) => {
    setTheme(next);
  }, []);

  const handleDivePlaceholder = useCallback(() => {}, []);

  return (
    <div className="relative min-h-[100dvh] w-full overflow-hidden">
      {/* Full-Res WebGL Ocean/Clouds/Moon Shader + HiDPI Vector Sprites (with arc-locked draggable Moon/Sun) */}
      <OceanCanvas
        theme={theme}
        paused={false}
        interactive={true}
        onThemeChange={handleThemeChange}
      />

      {/* ================= STAGE 1: OCEAN HORIZON HERO ================= */}
      <section
        aria-label="Hafid Ocean Horizon Hero"
        className="relative z-10 h-[100dvh] w-full flex flex-col justify-between overflow-hidden"
      >
        {/* Top-right Liquid Glass Night / Sunset Toggle */}
        <header className="w-full flex items-center justify-end px-4 sm:px-7 pt-[max(1rem,env(safe-area-inset-top))] sm:pt-5">
          <ThemeTogglePill theme={theme} onThemeChange={handleThemeChange} />
        </header>

        {/* Centered Editorial Headline & Pure Minimal Textbox */}
        <div className="flex-1 flex flex-col items-center justify-center -mt-12 sm:-mt-24">
          <HeroCommandBar
            theme={theme}
            onDiveToPortfolio={handleDivePlaceholder}
          />
        </div>
      </section>
    </div>
  );
}
