"use client";

import { useEffect, useRef } from "react";
import type { ThemeMode } from "@/data/portfolio";

export interface PromptLightState {
  /** Horizontal pixel X of the caret relative to the pill's left inner edge */
  caretX: number;
  /** Vertical center Y of the text line relative to the pill's top edge */
  caretY: number;
  /** Whether the glowing caret + beam should be visible */
  active: boolean;
  /** Extra horizontal beam opening (0..1) when ghost completion is shown */
  ghostOpen: number;
  /** Extra pixel span of ghost text for the beam to illuminate */
  ghostWidth: number;
  /** 0..1 pulse emitted from the circular send button on press */
  sendPulse: number;
  /** Center of the circular send button relative to pill top-left */
  sendX: number;
  sendY: number;
  /** Optional smooth caret override when sweeping after Tab accept */
  sweepBoost: number;
}

interface PromptLightCanvasProps {
  theme: ThemeMode;
  width: number;
  height: number;
  stateRef: React.MutableRefObject<PromptLightState>;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  size: number;
}

/**
 * Renders the exact multi-layer caret light beam from `reference prompt light.mp4`:
 * 1. Wide atmospheric haze opening rightward from the caret
 * 2. 5px micro LED dot-grid illuminated strictly by the beam & send button pulse
 * 3. Concentrated bright caret core + luminous vertical caret line
 * 4. Tiny light sparks drifting lazily off the beam
 * 5. Circular 5px dotted halo pulsing around the send button on submit
 */
export default function PromptLightCanvas({
  theme,
  width,
  height,
  stateRef,
}: PromptLightCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const themeRef = useRef<ThemeMode>(theme);
  const dimsRef = useRef({ w: width, h: height });

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    dimsRef.current = { w: Math.max(80, width), h: Math.max(44, height) };
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(dimsRef.current.w * dpr);
    canvas.height = Math.round(dimsRef.current.h * dpr);
    canvas.style.width = `${dimsRef.current.w}px`;
    canvas.style.height = `${dimsRef.current.h}px`;
  }, [width, height]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const sparks: Spark[] = [];
    let smoothCaretX = stateRef.current.caretX;
    let smoothActive = 0;
    let smoothGhost = 0;
    let spawnAccum = 0;
    let lastTs = performance.now();
    let rafId = 0;

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      const { w, h } = dimsRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const st = stateRef.current;
      const targetActive = st.active ? 1 : 0;

      // Smooth damped caret glide + active fade
      const followSpeed = prefersReducedMotion ? 1 : Math.min(1, dt * 22);
      smoothCaretX += (st.caretX - smoothCaretX) * followSpeed;
      smoothActive += (targetActive - smoothActive) * Math.min(1, dt * 10);
      smoothGhost += (st.ghostOpen - smoothGhost) * Math.min(1, dt * 8);

      const isNight = themeRef.current === "night";
      // Night = exact reference electric blue (#4b7cff / #84b4ff); Sunset = warm sunlit amber-coral (#f48a42 / #ffc68a)
      const cHaze: [number, number, number] = isNight ? [64, 114, 255] : [238, 114, 48];
      const cLed: [number, number, number] = isNight ? [122, 168, 255] : [255, 178, 108];
      const cCore: [number, number, number] = isNight ? [216, 232, 255] : [255, 240, 222];

      const cx = smoothCaretX;
      const cy = st.caretY;

      if (smoothActive > 0.01) {
        // Unified, restrained brightness for BOTH idle example preview and live typing (zero blinding blowout!)
        const baseLen =
          105 +
          smoothGhost * Math.max(95, st.ghostWidth * 1.05) +
          st.sweepBoost * 50;
        const beamRadiusY = 25 + smoothGhost * 10;
        const intensity = smoothActive * (0.58 + smoothGhost * 0.14 + st.sweepBoost * 0.12);

        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        // ---- 1. Restrained Volumetric Light Haze radiating rightward from caret ----
        const hazeGrad = ctx.createRadialGradient(
          cx + baseLen * 0.28,
          cy,
          2,
          cx + baseLen * 0.34,
          cy,
          baseLen * 0.92
        );
        hazeGrad.addColorStop(
          0,
          `rgba(${cHaze[0]}, ${cHaze[1]}, ${cHaze[2]}, ${(0.2 * intensity).toFixed(3)})`
        );
        hazeGrad.addColorStop(
          0.42,
          `rgba(${cHaze[0]}, ${cHaze[1]}, ${cHaze[2]}, ${(0.09 * intensity).toFixed(3)})`
        );
        hazeGrad.addColorStop(1, `rgba(${cHaze[0]}, ${cHaze[1]}, ${cHaze[2]}, 0)`);

        ctx.save();
        ctx.translate(cx + baseLen * 0.28, cy);
        ctx.scale(1, beamRadiusY / Math.max(1, baseLen * 0.55));
        ctx.translate(-(cx + baseLen * 0.28), -cy);
        ctx.fillStyle = hazeGrad;
        ctx.fillRect(-w, cy - baseLen * 3, w * 3, baseLen * 6);
        ctx.restore();

        // ---- 2. 5px LED Dot-Matrix Grid illuminated cleanly by the beam ----
        const dotStep = 5;
        const minX = Math.max(4, Math.floor((cx - 14) / dotStep) * dotStep);
        const maxX = Math.min(w - 4, Math.ceil((cx + baseLen * 1.1) / dotStep) * dotStep);
        const minY = Math.max(3, Math.floor((cy - beamRadiusY * 1.2) / dotStep) * dotStep);
        const maxY = Math.min(h - 3, Math.ceil((cy + beamRadiusY * 1.2) / dotStep) * dotStep);

        for (let gx = minX; gx <= maxX; gx += dotStep) {
          const dx = gx - cx;
          const normX = dx >= 0 ? dx / baseLen : Math.abs(dx) / 16;
          if (normX >= 1.1) continue;
          const fx = Math.exp(-normX * normX * 2.6);

          for (let gy = minY; gy <= maxY; gy += dotStep) {
            const dy = (gy - cy) / (beamRadiusY * (0.68 + normX * 0.42));
            const fy = Math.exp(-dy * dy * 2.5);
            const dotPower = fx * fy * intensity;
            if (dotPower < 0.04) continue;

            const dotAlpha = Math.min(0.56, dotPower * 0.72);
            const dotR = 0.68 + Math.min(0.4, dotPower * 0.36);
            ctx.fillStyle = `rgba(${cLed[0]}, ${cLed[1]}, ${cLed[2]}, ${dotAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(gx, gy, dotR, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // ---- 3. Balanced Soft Core around the Caret (no harsh white blowout) ----
        const coreRad = 15 + smoothGhost * 4;
        const coreGrad = ctx.createRadialGradient(cx + 2, cy, 0.5, cx + 4, cy, coreRad);
        coreGrad.addColorStop(
          0,
          `rgba(${cCore[0]}, ${cCore[1]}, ${cCore[2]}, ${(0.3 * smoothActive).toFixed(3)})`
        );
        coreGrad.addColorStop(
          0.42,
          `rgba(${cLed[0]}, ${cLed[1]}, ${cLed[2]}, ${(0.18 * smoothActive).toFixed(3)})`
        );
        coreGrad.addColorStop(1, `rgba(${cHaze[0]}, ${cHaze[1]}, ${cHaze[2]}, 0)`);
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(cx + 3, cy, coreRad, 0, Math.PI * 2);
        ctx.fill();

        // Crisp refined vertical caret bar (identical subtle intensity for idle & typing)
        const caretH = 19;
        const caretGrad = ctx.createLinearGradient(cx, cy - caretH * 0.5, cx, cy + caretH * 0.5);
        caretGrad.addColorStop(0, `rgba(${cLed[0]}, ${cLed[1]}, ${cLed[2]}, ${(0.18 * smoothActive).toFixed(3)})`);
        caretGrad.addColorStop(0.5, `rgba(255, 255, 255, ${(0.76 * smoothActive).toFixed(3)})`);
        caretGrad.addColorStop(1, `rgba(${cLed[0]}, ${cLed[1]}, ${cLed[2]}, ${(0.18 * smoothActive).toFixed(3)})`);
        ctx.fillStyle = caretGrad;
        ctx.fillRect(cx - 0.75, cy - caretH * 0.5, 1.5, caretH);

        // ---- 4. Delicate Drifting Sparks detaching from the caret beam ----
        if (!prefersReducedMotion) {
          const spawnRate = 8 + smoothGhost * 7 + st.sweepBoost * 16;
          spawnAccum += dt * spawnRate;
          while (spawnAccum >= 1 && sparks.length < 28) {
            spawnAccum -= 1;
            sparks.push({
              x: cx + 2 + Math.random() * (20 + smoothGhost * 55),
              y: cy + (Math.random() - 0.5) * (14 + smoothGhost * 8),
              vx: 15 + Math.random() * 28,
              vy: (Math.random() - 0.5) * 12,
              age: 0,
              maxAge: 0.45 + Math.random() * 0.6,
              size: 0.6 + Math.random() * 0.75,
            });
          }
        }

        ctx.restore();
      }

      // Render & step drifting sparks
      if (sparks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          sp.age += dt;
          if (sp.age >= sp.maxAge) {
            sparks.splice(i, 1);
            continue;
          }
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          const t = sp.age / sp.maxAge;
          const fade = Math.sin(t * Math.PI) * 0.82;
          ctx.fillStyle = `rgba(${cCore[0]}, ${cCore[1]}, ${cCore[2]}, ${fade.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // ---- 5. Circular 5px Dotted Halo Pulse around the Round Send Button (pl_4.png!) ----
      if (st.sendPulse > 0.01) {
        const pulse = st.sendPulse;
        const sx = st.sendX;
        const sy = st.sendY;
        const haloR = 34 + (1 - pulse) * 18;
        const dotStep = 5;

        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        const minX = Math.max(2, Math.floor((sx - haloR) / dotStep) * dotStep);
        const maxX = Math.min(w - 2, Math.ceil((sx + haloR) / dotStep) * dotStep);
        const minY = Math.max(2, Math.floor((sy - haloR) / dotStep) * dotStep);
        const maxY = Math.min(h - 2, Math.ceil((sy + haloR) / dotStep) * dotStep);

        for (let gx = minX; gx <= maxX; gx += dotStep) {
          for (let gy = minY; gy <= maxY; gy += dotStep) {
            const dist = Math.hypot(gx - sx, gy - sy);
            // Concentric dotted halo wrapping around the send button ring (~16..42px)
            if (dist < 14 || dist > haloR) continue;
            const ringFalloff = Math.exp(-Math.pow((dist - 22) / 14, 2));
            const a = ringFalloff * pulse * 0.85;
            if (a < 0.03) continue;
            ctx.fillStyle = `rgba(${cLed[0]}, ${cLed[1]}, ${cLed[2]}, ${a.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(gx, gy, 0.9, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        const sendGlow = ctx.createRadialGradient(sx, sy, 6, sx, sy, haloR);
        sendGlow.addColorStop(
          0,
          `rgba(${cLed[0]}, ${cLed[1]}, ${cLed[2]}, ${(0.45 * pulse).toFixed(3)})`
        );
        sendGlow.addColorStop(1, `rgba(${cHaze[0]}, ${cHaze[1]}, ${cHaze[2]}, 0)`);
        ctx.fillStyle = sendGlow;
        ctx.beginPath();
        ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [stateRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full rounded-[inherit] z-[12]"
    />
  );
}
