"use client";

import { useEffect, useState } from "react";

interface LiquidGlassFilterProps {
  id: string;
  width: number;
  height: number;
  radius: number;
  /** Thickness of the curved optical bevel rim in px */
  bevel?: number;
  /** Peak refraction displacement strength in px */
  refractScale?: number;
  /** Chromatic R/G/B dispersion spread at the curved rim in px */
  dispersion?: number;
  /** Whisper-subtle surface optical softness (keep low ~0.4-0.8 for crystal-clear glass!) */
  microBlur?: number;
}

/**
 * Generates an exact SDF-based convex rounded-rectangle normal/displacement map
 * plus a real 3-channel (R/G/B) chromatic dispersion SVG filter for Chromium
 * `backdrop-filter: url(#id)`.
 *
 * Uses exact CSS-pixel `userSpaceOnUse` coordinates + a neutral `rgb(128,128,128)`
 * `feFlood` backing under `<feImage>` so out-of-bounds samples always evaluate to
 * zero displacement (never `(0,0,0)` dark edge seams!).
 */
export default function LiquidGlassFilter({
  id,
  width,
  height,
  radius,
  bevel = 15,
  refractScale = 16,
  dispersion = 3.0,
  microBlur = 0.5,
}: LiquidGlassFilterProps) {
  const [mapHref, setMapHref] = useState<string | null>(null);

  const w = Math.max(32, Math.round(width));
  const h = Math.max(24, Math.round(height));

  useEffect(() => {
    const r = Math.min(radius, w * 0.5, h * 0.5);
    const bevelPx = Math.min(bevel, Math.min(w, h) * 0.44);

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = ctx.createImageData(w, h);
    const data = img.data;

    const halfW = w * 0.5;
    const halfH = h * 0.5;
    const innerHalfW = Math.max(0, halfW - r);
    const innerHalfH = Math.max(0, halfH - r);

    const sdfRoundedBox = (px: number, py: number): number => {
      const qx = Math.abs(px - halfW) - innerHalfW;
      const qy = Math.abs(py - halfH) - innerHalfH;
      const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const inDist = Math.min(Math.max(qx, qy), 0);
      return outDist + inDist - r;
    };

    const smoothstep = (e0: number, e1: number, v: number) => {
      const t = Math.max(0, Math.min(1, (v - e0) / Math.max(0.0001, e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const d = sdfRoundedBox(px, py); // <= 0 inside pill
        const distFromEdge = Math.max(0, -d);

        let dx = 0;
        let dy = 0;

        if (distFromEdge > 0 && distFromEdge < bevelPx) {
          const t = 1 - distFromEdge / bevelPx;
          // Feather smoothly to 0 in outermost 3px so rim never pulls outside bounds
          const outerSafe = smoothstep(0, 3.0, distFromEdge);
          const bend = Math.pow(t, 2.0) * outerSafe;

          const gx = sdfRoundedBox(px + 0.75, py) - sdfRoundedBox(px - 0.75, py);
          const gy = sdfRoundedBox(px, py + 0.75) - sdfRoundedBox(px, py - 0.75);
          const gLen = Math.hypot(gx, gy) || 1;
          const nx = gx / gLen;
          const ny = gy / gLen;

          // Displace strictly INWARD toward pill center
          dx = -nx * bend;
          dy = -ny * bend;
        }

        const idx = (y * w + x) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.round(128 + dx * 127)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + dy * 127)));
        data[idx + 2] = 128;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    setMapHref(canvas.toDataURL("image/png"));
  }, [w, h, radius, bevel]);

  if (!mapHref) return null;

  const scaleR = refractScale + dispersion;
  const scaleG = refractScale;
  const scaleB = Math.max(0, refractScale - dispersion);

  return (
    <svg
      aria-hidden="true"
      className="fixed w-0 h-0 pointer-events-none overflow-hidden"
    >
      <defs>
        <filter
          id={id}
          x="0"
          y="0"
          width={w}
          height={h}
          filterUnits="userSpaceOnUse"
          primitiveUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          {/* Neutral (128,128,128) = zero displacement everywhere outside/around map */}
          <feFlood floodColor="rgb(128, 128, 128)" floodOpacity="1" result="neutral" />
          <feImage
            href={mapHref}
            x="0"
            y="0"
            width={w}
            height={h}
            preserveAspectRatio="none"
            result="rawMap"
          />
          <feComposite in="rawMap" in2="neutral" operator="over" result="dispMap" />

          <feGaussianBlur
            in="SourceGraphic"
            stdDeviation={microBlur}
            edgeMode="duplicate"
            result="softSrc"
          />

          {/* Red channel — stronger refractive bend */}
          <feDisplacementMap
            in="softSrc"
            in2="dispMap"
            scale={scaleR}
            xChannelSelector="R"
            yChannelSelector="G"
            result="dispR"
          />
          <feColorMatrix
            in="dispR"
            type="matrix"
            values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
            result="rChan"
          />

          {/* Green channel — baseline refractive bend */}
          <feDisplacementMap
            in="softSrc"
            in2="dispMap"
            scale={scaleG}
            xChannelSelector="R"
            yChannelSelector="G"
            result="dispG"
          />
          <feColorMatrix
            in="dispG"
            type="matrix"
            values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
            result="gChan"
          />

          {/* Blue channel — subtle chromatic prism offset at the curved rim */}
          <feDisplacementMap
            in="softSrc"
            in2="dispMap"
            scale={scaleB}
            xChannelSelector="R"
            yChannelSelector="G"
            result="dispB"
          />
          <feColorMatrix
            in="dispB"
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
            result="bChan"
          />

          <feBlend in="rChan" in2="gChan" mode="screen" result="rg" />
          <feBlend in="rg" in2="bChan" mode="screen" result="recombined" />
          <feComposite in="recombined" in2="softSrc" operator="over" result="safeGlass" />

          <feComponentTransfer in="safeGlass">
            <feFuncR type="linear" slope="1.03" intercept="0.002" />
            <feFuncG type="linear" slope="1.03" intercept="0.002" />
            <feFuncB type="linear" slope="1.03" intercept="0.002" />
          </feComponentTransfer>
        </filter>
      </defs>
    </svg>
  );
}
