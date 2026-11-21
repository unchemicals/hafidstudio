"use client";

import { useId, useRef, useState } from "react";
import type { ThemeMode } from "@/data/portfolio";
import LiquidGlassFilter from "@/components/LiquidGlassFilter";

interface ThemeTogglePillProps {
  theme: ThemeMode;
  onThemeChange: (next: ThemeMode) => void;
}

const TRACK_W = 142;
const TRACK_H = 38;

/**
 * Interactive True Optical iOS 26 Liquid Glass Segmented Pill (Night | Sunset):
 * - Crystal-clear optical SDF + chromatic-dispersion refraction filter on both track & droplet
 * - Press & hold (desktop mouse or mobile touch) inflates the crystal droplet lens
 *   proudly outside the capsule while bending & magnifying the stars/clouds underneath
 * - Drag horizontally while holding to slide between Night & Sunset with jelly squash/stretch
 */
export default function ThemeTogglePill({
  theme,
  onThemeChange,
}: ThemeTogglePillProps) {
  const uid = useId().replace(/:/g, "");
  const trackFilterId = `lg-track-${uid}`;
  const dropletFilterId = `lg-drop-${uid}`;

  const trackRef = useRef<HTMLDivElement>(null);
  const tapBloomTimerRef = useRef<number | null>(null);
  const dragMovedRef = useRef(false);
  const startXRef = useRef(0);

  const [isHolding, setIsHolding] = useState(false);
  const [isTapBlooming, setIsTapBlooming] = useState(false);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const [dragVelocity, setDragVelocity] = useState(0);

  const activeRatio = dragRatio !== null ? dragRatio : theme === "sunset" ? 1 : 0;
  const previewTheme: ThemeMode = activeRatio >= 0.5 ? "sunset" : "night";
  const isInflated = isHolding || isTapBlooming;

  const computeRatioFromClientX = (clientX: number): number => {
    const track = trackRef.current;
    if (!track) return theme === "sunset" ? 1 : 0;
    const rect = track.getBoundingClientRect();
    const pad = 4;
    const halfSpan = (rect.width - pad * 2) * 0.5;
    const minCenter = rect.left + pad + halfSpan * 0.5;
    const maxCenter = rect.right - pad - halfSpan * 0.5;
    const raw = (clientX - minCenter) / Math.max(1, maxCenter - minCenter);
    return Math.max(-0.06, Math.min(1.06, raw));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tapBloomTimerRef.current) {
      window.clearTimeout(tapBloomTimerRef.current);
      tapBloomTimerRef.current = null;
    }
    dragMovedRef.current = false;
    startXRef.current = e.clientX;
    setIsHolding(true);
    setDragVelocity(0);
    setDragRatio(computeRatioFromClientX(e.clientX));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isHolding) return;
    const dx = e.clientX - startXRef.current;
    if (Math.abs(dx) > 4) {
      dragMovedRef.current = true;
    }
    const nextRatio = computeRatioFromClientX(e.clientX);
    setDragRatio((prev) => {
      const delta = prev !== null ? nextRatio - prev : 0;
      setDragVelocity(Math.max(-1, Math.min(1, delta * 9)));
      return nextRatio;
    });

    const crossedTheme: ThemeMode = nextRatio >= 0.5 ? "sunset" : "night";
    if (crossedTheme !== theme && dragMovedRef.current) {
      onThemeChange(crossedTheme);
    }
  };

  const finishInteraction = (clientX: number) => {
    if (!isHolding) return;
    const finalRatio = computeRatioFromClientX(clientX);
    const chosen: ThemeMode = finalRatio >= 0.5 ? "sunset" : "night";

    setIsHolding(false);
    setDragRatio(null);
    setDragVelocity(0);

    if (chosen !== theme) {
      onThemeChange(chosen);
      if (!dragMovedRef.current) {
        setIsTapBlooming(true);
        tapBloomTimerRef.current = window.setTimeout(() => {
          setIsTapBlooming(false);
        }, 280);
      }
    }
  };

  const stretchX = 1 + Math.abs(dragVelocity) * 0.14;
  const squashY = 1 - Math.abs(dragVelocity) * 0.06;

  return (
    <>
      <LiquidGlassFilter
        id={trackFilterId}
        width={TRACK_W}
        height={TRACK_H}
        radius={TRACK_H / 2}
        bevel={13}
        refractScale={15}
        dispersion={2.0}
        microBlur={2.2}
      />
      <LiquidGlassFilter
        id={dropletFilterId}
        width={76}
        height={42}
        radius={21}
        bevel={15}
        refractScale={20}
        dispersion={2.6}
        microBlur={1.4}
      />

      <div
        ref={trackRef}
        role="group"
        aria-label="Atmosphere theme toggle — click or press and slide"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishInteraction(e.clientX)}
        onPointerCancel={() => {
          setIsHolding(false);
          setDragRatio(null);
          setDragVelocity(0);
        }}
        className="liquid-glass-pill relative inline-grid grid-cols-2 items-center p-[3px] rounded-full select-none touch-none cursor-pointer"
        style={{
          width: TRACK_W,
          height: TRACK_H,
          backdropFilter: `url(#${trackFilterId})`,
          WebkitBackdropFilter: `url(#${trackFilterId})`,
        }}
      >
        {/* Floating Crystal Liquid Glass Droplet Lens */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-[3px] bottom-[3px] left-[3px] w-[calc(50%-3px)] rounded-full will-change-transform ${
            isInflated ? "liquid-droplet-lens z-20" : "liquid-droplet-rest z-10"
          }`}
          style={{
            backdropFilter: isInflated ? `url(#${dropletFilterId})` : undefined,
            WebkitBackdropFilter: isInflated
              ? `url(#${dropletFilterId})`
              : undefined,
            transform: `translate3d(${activeRatio * 100}%, 0, 0) scale(${
              isInflated ? (1.18 * stretchX).toFixed(3) : "1"
            }, ${isInflated ? (1.46 * squashY).toFixed(3) : "1"})`,
            transition: isHolding
              ? "transform 110ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 220ms ease, background 220ms ease"
              : "transform 460ms cubic-bezier(0.34, 1.48, 0.64, 1), box-shadow 260ms ease, background 260ms ease",
          }}
        />

        {/* Night Option */}
        <button
          type="button"
          tabIndex={0}
          onClick={(e) => {
            if (e.detail === 0) onThemeChange("night");
          }}
          className={`relative z-30 h-full w-full flex items-center justify-center text-[12.5px] font-medium tracking-[-0.01em] transition-all duration-200 pointer-events-none ${
            previewTheme === "night"
              ? "text-white drop-shadow-[0_1px_10px_rgba(255,255,255,0.4)]"
              : "text-white/55"
          }`}
          style={{
            transform:
              isInflated && previewTheme === "night" ? "scale(1.07)" : "scale(1)",
          }}
        >
          Night
        </button>

        {/* Sunset Option */}
        <button
          type="button"
          tabIndex={0}
          onClick={(e) => {
            if (e.detail === 0) onThemeChange("sunset");
          }}
          className={`relative z-30 h-full w-full flex items-center justify-center text-[12.5px] font-medium tracking-[-0.01em] transition-all duration-200 pointer-events-none ${
            previewTheme === "sunset"
              ? "text-white drop-shadow-[0_1px_10px_rgba(255,255,255,0.4)]"
              : "text-white/55"
          }`}
          style={{
            transform:
              isInflated && previewTheme === "sunset"
                ? "scale(1.07)"
                : "scale(1)",
          }}
        >
          Sunset
        </button>
      </div>
    </>
  );
}
