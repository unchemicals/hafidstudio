"use client";

import { useEffect, useRef } from "react";
import type { ThemeMode } from "@/data/portfolio";

interface ScrollBurstTransitionProps {
  active: boolean;
  direction: "dive" | "surface";
  theme: ThemeMode;
  onMidpoint: () => void;
  onComplete: () => void;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeInExpo(t: number): number {
  return t === 0 ? 0 : Math.pow(2, 10 * t - 10);
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

export default function ScrollBurstTransition({
  active,
  direction,
  theme,
  onMidpoint,
  onComplete,
}: ScrollBurstTransitionProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const callbacksRef = useRef({ onMidpoint, onComplete });

  useEffect(() => {
    callbacksRef.current = { onMidpoint, onComplete };
  }, [onMidpoint, onComplete]);

  useEffect(() => {
    if (!active) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      callbacksRef.current.onMidpoint();
      callbacksRef.current.onComplete();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    canvas.style.width = `${vw}px`;
    canvas.style.height = `${vh}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isNight = theme === "night";
    const isDive = direction === "dive";
    const duration = isDive ? 1150 : 780;

    // Generate subtle spark motes carried in the chevron exhaust plume
    const motes = Array.from({ length: 34 }, (_, idx) => ({
      offsetX: (Math.sin(idx * 17.3) * 0.5 + (Math.random() - 0.5) * 0.6) * 58,
      lag: 0.04 + Math.random() * 0.34,
      size: 1.2 + Math.random() * 2.2,
      alpha: 0.35 + Math.random() * 0.65,
    }));

    // Theme palettes calibrated to Sunset Ocean & Night Abyss (reference scroll.mp4)
    const palette = isNight
      ? {
          bg: [4, 6, 13] as const,
          fogA: "rgba(56, 86, 255, ",
          fogB: "rgba(92, 174, 255, ",
          plumeCore: "rgba(235, 245, 255, ",
          plumeMid: "rgba(116, 154, 255, ",
          plumeOuter: "rgba(52, 74, 230, ",
          ring1: "rgba(64, 96, 255, ",
          ring2: "rgba(74, 222, 212, ",
          ring3: "rgba(218, 206, 255, ",
          ring4: "rgba(76, 88, 245, ",
          chevronGlow: "rgba(118, 168, 255, 0.95)",
        }
      : {
          bg: [9, 5, 7] as const,
          fogA: "rgba(212, 62, 34, ",
          fogB: "rgba(248, 146, 62, ",
          plumeCore: "rgba(255, 245, 224, ",
          plumeMid: "rgba(255, 148, 66, ",
          plumeOuter: "rgba(196, 52, 30, ",
          ring1: "rgba(198, 42, 64, ",
          ring2: "rgba(248, 132, 48, ",
          ring3: "rgba(255, 224, 152, ",
          ring4: "rgba(176, 56, 42, ",
          chevronGlow: "rgba(255, 156, 72, 0.95)",
        };

    let midpointFired = false;
    const startTs = performance.now();
    let rafId = 0;

    const drawChevron = (
      cx: number,
      cy: number,
      size: number,
      thickness: number,
      alpha: number,
      pointUp: boolean
    ) => {
      if (alpha <= 0.01) return;
      const dirSign = pointUp ? 1 : -1;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Wide outer bloom
      ctx.beginPath();
      ctx.moveTo(cx - size, cy + size * 0.68 * dirSign);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + size, cy + size * 0.68 * dirSign);
      ctx.strokeStyle = palette.chevronGlow;
      ctx.shadowColor = palette.chevronGlow;
      ctx.shadowBlur = 42;
      ctx.lineWidth = thickness * 2.1;
      ctx.globalAlpha = alpha * 0.55;
      ctx.stroke();

      // Intense inner glow
      ctx.shadowBlur = 22;
      ctx.lineWidth = thickness * 1.25;
      ctx.globalAlpha = alpha * 0.85;
      ctx.stroke();

      // Pure luminous white core
      ctx.strokeStyle = "#ffffff";
      ctx.shadowColor = "#ffffff";
      ctx.shadowBlur = 10;
      ctx.lineWidth = thickness * 0.72;
      ctx.globalAlpha = alpha;
      ctx.stroke();

      ctx.restore();
    };

    const tick = (now: number) => {
      const elapsed = now - startTs;
      const p = clamp(elapsed / duration, 0, 1);

      // Fire midpoint right as obsidian canvas covers the screen & burst ignites
      if (!midpointFired && p >= 0.48) {
        midpointFired = true;
        callbacksRef.current.onMidpoint();
      }

      ctx.clearRect(0, 0, vw, vh);

      const cx = vw * 0.5;
      const maxDim = Math.hypot(vw, vh);

      // ---- 1. OBSIDIAN VEIL BACKDROP ----
      const veilIn = smoothstep(0.0, 0.24, p);
      const veilOut = 1 - smoothstep(0.68, 1.0, p);
      const veilAlpha = veilIn * veilOut;

      if (veilAlpha > 0.005) {
        ctx.fillStyle = `rgba(${palette.bg[0]}, ${palette.bg[1]}, ${palette.bg[2]}, ${veilAlpha * 0.98})`;
        ctx.fillRect(0, 0, vw, vh);
      }

      // ---- 2. VOLUMETRIC NEBULA MIST AT IGNITION (00:00-00:01 of reference scroll.mp4) ----
      const fogAlpha =
        smoothstep(0.0, 0.14, p) * (1 - smoothstep(0.32, 0.56, p));
      if (fogAlpha > 0.005) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const fogY = isDive ? vh * lerp(0.84, 0.48, p * 1.8) : vh * lerp(0.16, 0.52, p * 1.8);
        const fogRad = maxDim * 0.52;
        const fogGrad = ctx.createRadialGradient(cx, fogY, 10, cx, fogY, fogRad);
        fogGrad.addColorStop(0, `${palette.fogB}${fogAlpha * 0.62})`);
        fogGrad.addColorStop(0.42, `${palette.fogA}${fogAlpha * 0.45})`);
        fogGrad.addColorStop(1, `${palette.fogA}0)`);
        ctx.fillStyle = fogGrad;
        ctx.fillRect(0, 0, vw, vh);
        ctx.restore();
      }

      // ---- 3. LUMINOUS CHEVRON LAUNCH + COMET PLUME (00:01-00:02 of reference scroll.mp4) ----
      if (p < 0.58) {
        const launchT = clamp(p / 0.48, 0, 1);
        const travel = easeInExpo(launchT) * 0.72 + launchT * 0.28;

        const startY = isDive ? vh * 0.8 : vh * 0.2;
        const endY = isDive ? vh * 0.24 : vh * 0.76;
        const curY = lerp(startY, endY, travel);

        // Shrinks gracefully as it accelerates into depth (exact 00:00 -> 00:02 motion!)
        const chevSize = lerp(Math.min(vw * 0.1, 64), 13, smoothstep(0.05, 0.92, launchT));
        const chevThick = lerp(14, 4.2, smoothstep(0.05, 0.92, launchT));
        const chevAlpha =
          smoothstep(0.0, 0.08, p) * (1 - smoothstep(0.42, 0.53, p));

        // Tapered glowing plasma comet exhaust trail behind the chevron
        const plumeAlpha =
          smoothstep(0.06, 0.22, p) * (1 - smoothstep(0.4, 0.56, p));
        if (plumeAlpha > 0.01) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const tailLen = lerp(60, vh * 0.64, smoothstep(0.08, 0.85, launchT));
          const tailEndY = isDive ? curY + tailLen : curY - tailLen;

          // Wide feathered cone
          const plumeGrad = ctx.createLinearGradient(cx, curY, cx, tailEndY);
          plumeGrad.addColorStop(0, `${palette.plumeCore}${plumeAlpha * 0.9})`);
          plumeGrad.addColorStop(0.24, `${palette.plumeMid}${plumeAlpha * 0.68})`);
          plumeGrad.addColorStop(0.65, `${palette.plumeOuter}${plumeAlpha * 0.3})`);
          plumeGrad.addColorStop(1, `${palette.plumeOuter}0)`);

          ctx.beginPath();
          const tipW = Math.max(4, chevSize * 0.28);
          const baseW = lerp(52, Math.min(vw * 0.22, 195), smoothstep(0.1, 0.9, launchT));
          ctx.moveTo(cx - tipW, curY);
          ctx.lineTo(cx + tipW, curY);
          ctx.lineTo(cx + baseW, tailEndY);
          ctx.lineTo(cx - baseW, tailEndY);
          ctx.closePath();
          ctx.fillStyle = plumeGrad;
          ctx.filter = "blur(18px)";
          ctx.fill();

          // Sharp white-hot center light beam
          ctx.filter = "blur(4px)";
          ctx.beginPath();
          ctx.moveTo(cx - tipW * 0.45, curY);
          ctx.lineTo(cx + tipW * 0.45, curY);
          ctx.lineTo(cx + baseW * 0.22, tailEndY);
          ctx.lineTo(cx - baseW * 0.22, tailEndY);
          ctx.closePath();
          ctx.fillStyle = plumeGrad;
          ctx.fill();

          // Sparkling plasma motes trailing behind
          ctx.filter = "none";
          for (let i = 0; i < motes.length; i++) {
            const m = motes[i];
            const mt = clamp(launchT - m.lag * 0.6, 0, 1);
            if (mt <= 0) continue;
            const spread = 0.25 + m.lag * 2.1;
            const mx = cx + m.offsetX * spread;
            const my = curY + (isDive ? 1 : -1) * (m.lag * tailLen * 1.15);
            ctx.beginPath();
            ctx.arc(mx, my, m.size, 0, Math.PI * 2);
            ctx.fillStyle = `${palette.plumeCore}${plumeAlpha * m.alpha * 0.7})`;
            ctx.fill();
          }

          ctx.restore();
        }

        drawChevron(cx, curY, chevSize, chevThick, chevAlpha, isDive);
      }

      // ---- 4. RADIAL IRIDESCENT CHROMATIC SHOCKWAVE BURST (00:03-00:05 of reference scroll.mp4) ----
      if (p > 0.36) {
        const burstT = clamp((p - 0.36) / 0.62, 0, 1);
        const eased = easeOutQuart(burstT);

        // Ring expands outward past viewport corners, settling into ambient perimeter aura
        const outerR = lerp(maxDim * 0.14, maxDim * 0.92, eased);
        const ringAlpha =
          smoothstep(0.0, 0.16, burstT) * (1 - smoothstep(0.54, 1.0, burstT));

        if (ringAlpha > 0.005) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";

          const ringCenterY = vh * 0.5;
          const grad = ctx.createRadialGradient(
            cx,
            ringCenterY,
            Math.max(1, outerR * 0.38),
            cx,
            ringCenterY,
            outerR
          );

          grad.addColorStop(0.0, `${palette.ring1}0)`);
          grad.addColorStop(0.45, `${palette.ring1}${ringAlpha * 0.52})`);
          grad.addColorStop(0.66, `${palette.ring2}${ringAlpha * 0.72})`);
          grad.addColorStop(0.8, `${palette.ring3}${ringAlpha * 0.62})`);
          grad.addColorStop(0.92, `${palette.ring4}${ringAlpha * 0.42})`);
          grad.addColorStop(1.0, `${palette.ring4}0)`);

          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, vw, vh);
          ctx.restore();
        }

        // Luminous edge-frame halo handoff (exact 00:04-00:06 glowing border frame!)
        const frameAlpha =
          smoothstep(0.18, 0.48, burstT) * (1 - smoothstep(0.75, 1.0, burstT));
        if (frameAlpha > 0.005) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const edgeGrad = ctx.createRadialGradient(
            cx,
            vh * 0.5,
            Math.min(vw, vh) * 0.32,
            cx,
            vh * 0.5,
            maxDim * 0.64
          );
          edgeGrad.addColorStop(0, `${palette.ring1}0)`);
          edgeGrad.addColorStop(0.74, `${palette.ring1}${frameAlpha * 0.22})`);
          edgeGrad.addColorStop(1, `${palette.ring2}${frameAlpha * 0.48})`);
          ctx.fillStyle = edgeGrad;
          ctx.fillRect(0, 0, vw, vh);
          ctx.restore();
        }
      }

      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        callbacksRef.current.onComplete();
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [active, direction, theme]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-50 w-full h-full pointer-events-none select-none"
    />
  );
}
