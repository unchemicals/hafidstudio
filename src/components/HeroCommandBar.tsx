"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowUp, X } from "lucide-react";
import type { ThemeMode } from "@/data/portfolio";
import { getLocalPreviewReply } from "@/lib/localPreviewChat";
import LiquidGlassFilter from "@/components/LiquidGlassFilter";
import PromptLightCanvas, {
  type PromptLightState,
} from "@/components/PromptLightCanvas";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

interface HeroCommandBarProps {
  theme: ThemeMode;
  onDiveToPortfolio: (targetProjectId?: string) => void;
}

const EXAMPLE_PROMPTS: string[] = [
  "Ask about MARTLE underwater ROV...",
  "What is OSEATRIX deep ocean cooling?",
  "What robotics & AI stack do you use?",
  "Tell me about your awards at UNAIR...",
];

const LIVE_COMPLETIONS: string[] = [
  "Tell me about MARTLE underwater ROV",
  "Ask about MARTLE underwater ROV",
  "What is OSEATRIX deep ocean cooling?",
  "Explore OSEATRIX ocean cooling",
  "What robotics & AI stack do you use?",
  "Show me your awards & leadership at UNAIR",
  "How can I contact you?",
];

interface DemoVisualFrame {
  visibleText: string;
  lifting: boolean;
  caretActive: boolean;
  phraseIdx: number;
}

function evaluateDemoFrame(tLoop: number): DemoVisualFrame {
  const PHRASE_DUR = 5.6;
  const totalDur = PHRASE_DUR * EXAMPLE_PROMPTS.length;
  const safeT = Number.isFinite(tLoop)
    ? ((tLoop % totalDur) + totalDur) % totalDur
    : 0;
  const phraseIdx = Math.floor(safeT / PHRASE_DUR) % EXAMPLE_PROMPTS.length;
  const localT = safeT % PHRASE_DUR;
  const prompt = EXAMPLE_PROMPTS[phraseIdx];

  if (localT < 0.3) {
    return {
      visibleText: "",
      lifting: false,
      caretActive: localT > 0.12,
      phraseIdx,
    };
  }
  if (localT < 2.1) {
    const u = (localT - 0.3) / 1.8;
    const count = Math.min(prompt.length, Math.floor(u * prompt.length) + 1);
    return {
      visibleText: prompt.slice(0, count),
      lifting: false,
      caretActive: true,
      phraseIdx,
    };
  }
  if (localT < 4.1) {
    return {
      visibleText: prompt,
      lifting: false,
      caretActive: true,
      phraseIdx,
    };
  }
  if (localT < 5.15) {
    return {
      visibleText: prompt,
      lifting: true,
      caretActive: false,
      phraseIdx,
    };
  }
  return {
    visibleText: "",
    lifting: false,
    caretActive: false,
    phraseIdx,
  };
}

function renderFormattedLine(line: string, lineIdx: number) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return (
    <span key={lineIdx}>
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <strong key={i} className="font-medium text-white">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </span>
  );
}

function FormattedMessageText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 text-[14px] leading-relaxed text-white/88">
      {lines.map((line, idx) => {
        if (!line.trim()) return <div key={idx} className="h-0.5" />;
        const isBullet = line.trim().startsWith("•");
        return (
          <p key={idx} className={isBullet ? "pl-3 relative text-white/84" : ""}>
            {isBullet && <span className="absolute left-0 text-white/40">•</span>}
            {renderFormattedLine(
              isBullet ? line.trim().slice(1).trim() : line,
              idx
            )}
          </p>
        );
      })}
    </div>
  );
}

function pointOnRoundedRect(
  sRaw: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  rIn: number
): [number, number] {
  const r = Math.min(rIn, w * 0.5, h * 0.5);
  const topLen = Math.max(0, w - 2 * r);
  const sideLen = Math.max(0, h - 2 * r);
  const arcLen = 0.5 * Math.PI * r;
  const total = 2 * topLen + 2 * sideLen + 4 * arcLen;

  const s = ((sRaw % 1) + 1) % 1;
  let d = s * total;

  if (d <= topLen) return [x0 + r + d, y0];
  d -= topLen;

  if (d <= arcLen) {
    const a = -Math.PI * 0.5 + (d / arcLen) * (Math.PI * 0.5);
    return [x0 + w - r + Math.cos(a) * r, y0 + r + Math.sin(a) * r];
  }
  d -= arcLen;

  if (d <= sideLen) return [x0 + w, y0 + r + d];
  d -= sideLen;

  if (d <= arcLen) {
    const a = (d / arcLen) * (Math.PI * 0.5);
    return [x0 + w - r + Math.cos(a) * r, y0 + h - r + Math.sin(a) * r];
  }
  d -= arcLen;

  if (d <= topLen) return [x0 + w - r - d, y0 + h];
  d -= topLen;

  if (d <= arcLen) {
    const a = Math.PI * 0.5 + (d / arcLen) * (Math.PI * 0.5);
    return [x0 + r + Math.cos(a) * r, y0 + h - r + Math.sin(a) * r];
  }
  d -= arcLen;

  if (d <= sideLen) return [x0, y0 + h - r - d];
  d -= sideLen;

  const a = Math.PI + (d / Math.max(0.0001, arcLen)) * (Math.PI * 0.5);
  return [x0 + r + Math.cos(a) * r, y0 + r + Math.sin(a) * r];
}

interface PillLandmarks {
  topCenter: number;
  rightCenter: number;
  bottomRightArcEnd: number;
  bottomCenter: number;
  bottomLeftArcStart: number;
  leftCenter: number;
  perimeter: number;
}

function getPillLandmarks(w: number, h: number, rIn: number): PillLandmarks {
  const r = Math.min(rIn, w * 0.5, h * 0.5);
  const topLen = Math.max(0, w - 2 * r);
  const sideLen = Math.max(0, h - 2 * r);
  const arcLen = 0.5 * Math.PI * r;
  const total = Math.max(1, 2 * topLen + 2 * sideLen + 4 * arcLen);

  return {
    topCenter: (topLen * 0.5) / total,
    rightCenter: (topLen + arcLen + sideLen * 0.5) / total,
    bottomRightArcEnd: (topLen + 2 * arcLen + sideLen) / total,
    bottomCenter: (topLen + 2 * arcLen + sideLen + topLen * 0.5) / total,
    bottomLeftArcStart: (2 * topLen + 2 * arcLen + sideLen) / total,
    leftCenter: (2 * topLen + 3 * arcLen + sideLen + sideLen * 0.5) / total,
    perimeter: total,
  };
}

interface BoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

interface ArcPolyline {
  pts: [number, number][];
  cumLen: number[];
  totalLen: number;
}

function buildArcPolyline(pts: [number, number][]): ArcPolyline {
  const cumLen = new Array<number>(pts.length);
  cumLen[0] = 0;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    cumLen[i] = acc;
  }
  return { pts, cumLen, totalLen: Math.max(1, acc) };
}

function samplePolylineAtDist(poly: ArcPolyline, distIn: number): [number, number] {
  const d = Math.max(0, Math.min(poly.totalLen, distIn));
  const { pts, cumLen } = poly;
  let lo = 0;
  let hi = cumLen.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cumLen[mid] <= d) lo = mid;
    else hi = mid;
  }
  const segLen = Math.max(0.0001, cumLen[hi] - cumLen[lo]);
  const t = (d - cumLen[lo]) / segLen;
  return [
    pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t,
    pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t,
  ];
}

function evalCubicBezier(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  t: number
): [number, number] {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return [
    mt2 * mt * p0[0] + 3 * mt2 * t * p1[0] + 3 * mt * t2 * p2[0] + t2 * t * p3[0],
    mt2 * mt * p0[1] + 3 * mt2 * t * p1[1] + 3 * mt * t2 * p2[1] + t2 * t * p3[1],
  ];
}

/**
 * Builds a silky curved path from the Prompt Capsule's exact bottom-center convergence
 * point smoothly down and right directly into the center of the newly appearing User Chat Bubble.
 */
function buildBubbleTransferPath(pill: BoxRect, bubble: BoxRect): ArcPolyline {
  const p0: [number, number] = [pill.x + pill.w * 0.5, pill.y + pill.h];
  const p3: [number, number] = [
    bubble.x + bubble.w * 0.5,
    bubble.y + bubble.h * 0.5,
  ];
  const dy = Math.max(24, p3[1] - p0[1]);
  const dx = p3[0] - p0[0];
  const p1: [number, number] = [p0[0], p0[1] + dy * 0.64];
  const p2: [number, number] = [p3[0] - dx * 0.36, p3[1]];

  const steps = 36;
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    pts.push(evalCubicBezier(p0, p1, p2, p3, i / steps));
  }
  return buildArcPolyline(pts);
}

/**
 * Builds a silky curved teardrop trajectory from a thinking comet's exact live spot on
 * the top Prompt Capsule directly into the head of the newly appearing Assistant Answer.
 */
function buildAnswerCometPath(
  start: [number, number],
  target: [number, number],
  archBiasX: number
): ArcPolyline {
  const dy = Math.max(36, target[1] - start[1]);
  const p1: [number, number] = [start[0] + archBiasX, start[1] + dy * 0.52];
  const p2: [number, number] = [
    target[0] + (start[0] - target[0]) * 0.22,
    target[1] - Math.min(26, dy * 0.28),
  ];
  const steps = 36;
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    pts.push(evalCubicBezier(start, p1, p2, target, i / steps));
  }
  return buildArcPolyline(pts);
}

const GLOW_PAD = 48;
const TEXT_LEFT_PAD = 22;

export default function HeroCommandBar({ theme }: HeroCommandBarProps) {
  const uid = useId().replace(/:/g, "");
  const promptFilterId = `lg-prompt-${uid}`;

  const [greetingPrefix, setGreetingPrefix] = useState("Afternoon");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [pillDims, setPillDims] = useState({ w: 492, h: 54 });

  const [liveAcceptedFrom, setLiveAcceptedFrom] = useState<number | null>(null);
  const [liveTabPressed, setLiveTabPressed] = useState(false);
  const [liveSendPressed, setLiveSendPressed] = useState(false);
  const [liftingText, setLiftingText] = useState<string | null>(null);
  const [hiddenBubbleId, setHiddenBubbleId] = useState<string | null>(null);
  const [materializingBubbleId, setMaterializingBubbleId] = useState<string | null>(null);
  const [demoClock, setDemoClock] = useState(0);
  const [behindGlowX, setBehindGlowX] = useState(110);

  const stackWrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const typedSpanRef = useRef<HTMLSpanElement>(null);
  const ghostSpanRef = useRef<HTMLSpanElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const formBoxRef = useRef<HTMLFormElement>(null);
  const replyPanelRef = useRef<HTMLDivElement>(null);
  const glowCanvasRef = useRef<HTMLCanvasElement>(null);
  const bubbleNodeMapRef = useRef<Map<string, HTMLElement>>(new Map());
  const thinkingBubbleRef = useRef<HTMLDivElement>(null);

  const thinkingTimerRef = useRef<number | null>(null);
  const thinkingStartTimerRef = useRef<number | null>(null);
  const bubbleRevealTimerRef = useRef<number | null>(null);
  const answerRevealTimerRef = useRef<number | null>(null);
  const liftTimerRef = useRef<number | null>(null);
  const livePulseRef = useRef(0);
  const liveSweepRef = useRef(0);
  const thinkingRef = useRef(false);
  const themeRef = useRef<ThemeMode>(theme);
  const boxSizeRef = useRef({ w: 492, h: 54 });

  // Live animation state refs shared with unified stack glow canvas
  const perimeterPosRef = useRef(0.94);
  const sendTransferRef = useRef<{
    stage: "idle" | "converge" | "holding" | "glide";
    elapsed: number;
    bubbleId: string | null;
    path: ArcPolyline | null;
    bubbleRect: BoxRect | null;
  }>({
    stage: "idle",
    elapsed: 0,
    bubbleId: null,
    path: null,
    bubbleRect: null,
  });
  const answerGlideRef = useRef<{
    active: boolean;
    elapsed: number;
    warmPath: ArcPolyline | null;
    coolPath: ArcPolyline | null;
    targetPt: [number, number] | null;
  }>({
    active: false,
    elapsed: 0,
    warmPath: null,
    coolPath: null,
    targetPt: null,
  });

  const promptLightRef = useRef<PromptLightState>({
    caretX: TEXT_LEFT_PAD,
    caretY: 27,
    active: false,
    ghostOpen: 0,
    ghostWidth: 0,
    sendPulse: 0,
    sendX: 466,
    sendY: 27,
    sweepBoost: 0,
  });

  useEffect(() => {
    thinkingRef.current = isThinking;
  }, [isThinking]);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) {
      setGreetingPrefix("Morning");
    } else if (hour >= 12 && hour < 18) {
      setGreetingPrefix("Afternoon");
    } else {
      setGreetingPrefix("Evening");
    }
  }, []);

  const isDemoActive =
    !isFocused &&
    input.length === 0 &&
    !isThinking &&
    !liftingText &&
    messages.length === 0;

  useEffect(() => {
    if (!isDemoActive) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const totalLoop = EXAMPLE_PROMPTS.length * 5.6;

    if (prefersReducedMotion) {
      setDemoClock(2.5);
      return;
    }

    let rafId = 0;
    let startTs: number | null = null;
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (startTs === null) startTs = now;
      const elapsed = Math.max(0, (now - startTs) / 1000) % totalLoop;
      setDemoClock(elapsed);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isDemoActive]);

  const liveGhost = useMemo(() => {
    if (!isFocused || !input.trim() || isThinking || liftingText) return "";
    const lower = input.toLowerCase();
    if (lower.length < 2) return "";
    const match = LIVE_COMPLETIONS.find(
      (c) => c.toLowerCase().startsWith(lower) && c.length > input.length
    );
    return match ? match.slice(input.length) : "";
  }, [input, isFocused, isThinking, liftingText]);

  const demoFrame = useMemo(
    () => (isDemoActive ? evaluateDemoFrame(demoClock) : null),
    [isDemoActive, demoClock]
  );

  const displayText = liftingText
    ? liftingText
    : demoFrame
      ? demoFrame.visibleText
      : input;

  const displayGhost = liftingText || isDemoActive ? "" : liveGhost;
  const displayGhostOpacity = displayGhost ? 1 : 0;
  const showTabKeycap = !liftingText && !isDemoActive && liveGhost.length > 0;
  const tabKeycapPressed = liveTabPressed;
  const acceptedFromIdx = isDemoActive ? null : liveAcceptedFrom;
  const isLifting = Boolean(liftingText) || Boolean(demoFrame?.lifting);
  const sendBtnPressed = liveSendPressed;

  // Sync PromptLightCanvas geometry & caret X to exact rendered character span width
  useEffect(() => {
    const prefixW = typedSpanRef.current?.offsetWidth ?? 0;
    const ghostW = ghostSpanRef.current?.offsetWidth ?? 0;
    const { w, h } = boxSizeRef.current;

    const maxTextX = Math.max(TEXT_LEFT_PAD + 10, w - 64);
    const caretX = Math.min(
      maxTextX,
      TEXT_LEFT_PAD + prefixW + (prefixW > 0 ? 3 : 0)
    );
    const caretY = h * 0.5;

    const active = demoFrame
      ? demoFrame.caretActive
      : isFocused && !isThinking && !liftingText;

    const ghostOpen = !isDemoActive && liveGhost ? 1 : 0;

    promptLightRef.current.caretX = caretX;
    promptLightRef.current.caretY = caretY;
    promptLightRef.current.active = active;
    promptLightRef.current.ghostOpen = ghostOpen;
    promptLightRef.current.ghostWidth = ghostW;
    promptLightRef.current.sendX = w - 26;
    promptLightRef.current.sendY = h * 0.5;
    promptLightRef.current.sendPulse = livePulseRef.current;
    promptLightRef.current.sweepBoost = liveSweepRef.current;

    setBehindGlowX(caretX);
  }, [
    displayText,
    displayGhost,
    demoFrame,
    isDemoActive,
    isFocused,
    isThinking,
    liftingText,
    liveGhost,
    pillDims,
  ]);

  // Smooth decay for live send-button dotted halo pulse & Tab sweep boost
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    const step = (now: number) => {
      rafId = requestAnimationFrame(step);
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      if (livePulseRef.current > 0) {
        livePulseRef.current = Math.max(0, livePulseRef.current - dt * 0.95);
        promptLightRef.current.sendPulse = livePulseRef.current;
      }
      if (liveSweepRef.current > 0) {
        liveSweepRef.current = Math.max(0, liveSweepRef.current - dt * 2.2);
        promptLightRef.current.sweepBoost = liveSweepRef.current;
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    if (messages.length <= 2) {
      el.scrollTop = 0;
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isThinking]);

  /**
   * Unified HiDPI Stack Light Canvas covering BOTH the Prompt Capsule AND Reply Panel:
   * - Stage 1 (Sending, before reply panel opens): Unmistakable twin split waves racing
   *   leftward along top & bottom of the pill from the Send button (~1.12s).
   * - Stage 2 (Thinking, reply panel unfolded): Calm dual-polarity Orange + Blue Gaussian
   *   orbit circling the prompt pill.
   * - Stage 3 (Answering Cascade): Snapshots the EXACT live left/right positions of Orange
   *   and Blue on the prompt pill and pours each color seamlessly around the pill's bottom
   *   corners straight down the LEFT & RIGHT vertical sides of the Reply Panel below!
   */
  useEffect(() => {
    const stackEl = stackWrapRef.current;
    const formEl = formBoxRef.current;
    const canvas = glowCanvasRef.current;
    if (!stackEl || !formEl || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let stackW = 492;
    let stackH = 54;

    const syncSizes = () => {
      const fRect = formEl.getBoundingClientRect();
      const sRect = stackEl.getBoundingClientRect();
      const fw = Math.max(100, Math.round(fRect.width));
      const fh = Math.max(46, Math.round(fRect.height));
      boxSizeRef.current = { w: fw, h: fh };
      setPillDims((prev) => (prev.w === fw && prev.h === fh ? prev : { w: fw, h: fh }));

      stackW = Math.max(fw, Math.round(sRect.width));
      stackH = Math.max(fh, Math.round(sRect.height));

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = stackW + GLOW_PAD * 2;
      const ch = stackH + GLOW_PAD * 2;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
        canvas.style.width = `${cw}px`;
        canvas.style.height = `${ch}px`;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncSizes();
    const ro = new ResizeObserver(syncSizes);
    ro.observe(stackEl);
    ro.observe(formEl);

    let rafId = 0;
    let lastTs = performance.now();
    let cyclePhase = 0;
    let masterAlpha = 0;

    const CYCLE_SECONDS = 6.4;
    const VEL_NORM = 0.11 + 0.89 * 0.375;

    // Reusable 3-layer silky Gaussian ribbon renderer for ANY 2D sampled point array.
    // mode="symmetric" gives a balanced bell curve (orbit/cascade); mode="comet" tapers smoothly from tail -> bright head orb!
    const drawGaussianRibbonPts = (
      pts: [number, number][],
      rgbOuter: [number, number, number],
      rgbMid: [number, number, number],
      rgbCore: [number, number, number],
      alpha: number,
      widthScale = 1,
      mode: "symmetric" | "comet" = "symmetric"
    ) => {
      const segments = pts.length - 1;
      if (segments < 1 || alpha <= 0.004) return;

      const evalProfile = (idx: number, power: number) => {
        const t = (idx + 0.5) / segments;
        if (mode === "comet") {
          // Smooth teardrop: zero at tail (t=0), rising continuously into the bright head orb (t=1)
          return Math.pow(t, power * 0.72);
        }
        const u = t * 2 - 1;
        return Math.pow(Math.cos(u * Math.PI * 0.5), power);
      };

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.globalCompositeOperation = "lighter";

      ctx.filter = "blur(18px)";
      for (let i = 0; i < segments; i++) {
        const bell = evalProfile(i, 2.3);
        const segAlpha = alpha * 0.36 * bell;
        if (segAlpha < 0.004) continue;
        ctx.strokeStyle = `rgba(${rgbOuter[0]}, ${rgbOuter[1]}, ${rgbOuter[2]}, ${segAlpha.toFixed(3)})`;
        ctx.lineWidth = (6 + 15 * bell) * widthScale;
        ctx.beginPath();
        ctx.moveTo(pts[i][0], pts[i][1]);
        ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
        ctx.stroke();
      }

      ctx.filter = "blur(4.5px)";
      for (let i = 0; i < segments; i++) {
        const bell = evalProfile(i, 2.7);
        const segAlpha = alpha * 0.7 * bell;
        if (segAlpha < 0.004) continue;
        ctx.strokeStyle = `rgba(${rgbMid[0]}, ${rgbMid[1]}, ${rgbMid[2]}, ${segAlpha.toFixed(3)})`;
        ctx.lineWidth = (1.6 + 4.4 * bell) * widthScale;
        ctx.beginPath();
        ctx.moveTo(pts[i][0], pts[i][1]);
        ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
        ctx.stroke();
      }

      ctx.filter = "blur(0.7px)";
      for (let i = 0; i < segments; i++) {
        const bell = evalProfile(i, 4.0);
        const segAlpha = alpha * 0.9 * bell;
        if (segAlpha < 0.005) continue;
        ctx.strokeStyle = `rgba(${rgbCore[0]}, ${rgbCore[1]}, ${rgbCore[2]}, ${segAlpha.toFixed(3)})`;
        ctx.lineWidth = (0.65 + 1.5 * bell) * widthScale;
        ctx.beginPath();
        ctx.moveTo(pts[i][0], pts[i][1]);
        ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
        ctx.stroke();
      }

      ctx.restore();
    };

    const drawLuminousOrb = (
      x: number,
      y: number,
      rgbOuter: [number, number, number],
      rgbMid: [number, number, number],
      rgbCore: [number, number, number],
      alpha: number,
      radius = 22
    ) => {
      if (alpha <= 0.004) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      const outerGrad = ctx.createRadialGradient(x, y, 0, x, y, radius * 2.1);
      outerGrad.addColorStop(
        0,
        `rgba(${rgbOuter[0]}, ${rgbOuter[1]}, ${rgbOuter[2]}, ${(alpha * 0.55).toFixed(3)})`
      );
      outerGrad.addColorStop(
        0.5,
        `rgba(${rgbOuter[0]}, ${rgbOuter[1]}, ${rgbOuter[2]}, ${(alpha * 0.16).toFixed(3)})`
      );
      outerGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = outerGrad;
      ctx.beginPath();
      ctx.arc(x, y, radius * 2.1, 0, Math.PI * 2);
      ctx.fill();

      const midGrad = ctx.createRadialGradient(x, y, 0, x, y, radius * 0.95);
      midGrad.addColorStop(
        0,
        `rgba(${rgbMid[0]}, ${rgbMid[1]}, ${rgbMid[2]}, ${(alpha * 0.85).toFixed(3)})`
      );
      midGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = midGrad;
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.95, 0, Math.PI * 2);
      ctx.fill();

      const coreGrad = ctx.createRadialGradient(x, y, 0, x, y, radius * 0.34);
      coreGrad.addColorStop(
        0,
        `rgba(${rgbCore[0]}, ${rgbCore[1]}, ${rgbCore[2]}, ${(alpha * 0.96).toFixed(3)})`
      );
      coreGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.34, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const sampleBoxArc = (
      box: BoxRect,
      centerS: number,
      arcSpan: number,
      segments = 42
    ): [number, number][] => {
      const halfSpan = arcSpan * 0.5;
      const pts: [number, number][] = new Array(segments + 1);
      for (let i = 0; i <= segments; i++) {
        const u = (i / segments) * 2 - 1;
        pts[i] = pointOnRoundedRect(
          centerS + u * halfSpan,
          box.x,
          box.y,
          box.w,
          box.h,
          box.r
        );
      }
      return pts;
    };

    const samplePillArc = (
      centerS: number,
      arcSpan: number,
      segments = 52
    ): [number, number][] => {
      const { w, h } = boxSizeRef.current;
      const radius = Math.min(28, h * 0.5);
      return sampleBoxArc(
        { x: GLOW_PAD, y: GLOW_PAD, w, h, r: radius },
        centerS,
        arcSpan,
        segments
      );
    };

    const samplePolylineRange = (
      poly: ArcPolyline,
      startDist: number,
      endDist: number,
      segments = 36
    ): [number, number][] => {
      const pts: [number, number][] = new Array(segments + 1);
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        pts[i] = samplePolylineAtDist(poly, startDist + (endDist - startDist) * t);
      }
      return pts;
    };

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      // Ensure canvas height stays matched whenever the reply panel opens/grows
      const curStackRect = stackEl.getBoundingClientRect();
      if (
        Math.abs(Math.round(curStackRect.height) - stackH) > 1 ||
        Math.abs(Math.round(curStackRect.width) - stackW) > 1
      ) {
        syncSizes();
      }

      ctx.clearRect(0, 0, stackW + GLOW_PAD * 2, stackH + GLOW_PAD * 2);

      const isSunset = themeRef.current === "sunset";

      const warmOuter: [number, number, number] = isSunset
        ? [245, 118, 52]
        : [238, 134, 72];
      const warmMid: [number, number, number] = isSunset
        ? [255, 182, 114]
        : [255, 196, 140];
      const warmCore: [number, number, number] = [255, 246, 235];

      const coolOuter: [number, number, number] = isSunset
        ? [104, 132, 248]
        : [88, 132, 255];
      const coolMid: [number, number, number] = isSunset
        ? [164, 194, 255]
        : [152, 204, 255];
      const coolCore: [number, number, number] = [242, 248, 255];

      const sweepOuter = isSunset ? warmOuter : coolOuter;
      const sweepMid = isSunset ? warmMid : coolMid;
      const sweepCore = isSunset ? warmCore : coolCore;

      // ==================== STAGE 1A & 1B: TWIN CENTER CONVERGENCE -> SMOOTH GLIDE TO USER CHAT BUBBLE ====================
      const transfer = sendTransferRef.current;
      if (transfer.stage !== "idle") {
        const { w, h } = boxSizeRef.current;
        const radius = Math.min(28, h * 0.5);
        const lm = getPillLandmarks(w, h, radius);
        const bottomCenterX = GLOW_PAD + w * 0.5;
        const bottomCenterY = GLOW_PAD + h;

        if (transfer.stage === "converge") {
          const CONVERGE_DUR = 0.86;
          transfer.elapsed += dt;
          const rawT = Math.min(1, transfer.elapsed / CONVERGE_DUR);
          // Smooth brisk sweep wrapping symmetrically around left & right caps to collide DEAD-CENTER at bottomCenter!
          const travel = 1 - Math.pow(1 - rawT, 2.2);

          const fadeIn = Math.min(1, rawT / 0.1);
          const alpha = fadeIn * 1.06;

          // Wide luminous embrace mid-sweep, condensing into a tight energy core right as they kiss in the exact center!
          const arcSpan =
            rawT < 0.55
              ? 0.24 + Math.sin((rawT / 0.55) * Math.PI * 0.5) * 0.14
              : 0.38 - ((rawT - 0.55) / 0.45) * 0.27;

          const leftPos = lm.topCenter - travel * 0.5;
          const rightPos = lm.topCenter + travel * 0.5;

          drawGaussianRibbonPts(
            samplePillArc(leftPos, arcSpan),
            sweepOuter,
            sweepMid,
            sweepCore,
            alpha,
            1.1
          );
          drawGaussianRibbonPts(
            samplePillArc(rightPos, arcSpan),
            sweepOuter,
            sweepMid,
            sweepCore,
            alpha,
            1.1
          );

          // Luminous convergence bloom right at exact bottom-center as the two tips fuse!
          if (rawT > 0.7) {
            const fuse = (rawT - 0.7) / 0.3;
            drawLuminousOrb(
              bottomCenterX,
              bottomCenterY,
              sweepOuter,
              sweepMid,
              sweepCore,
              fuse * 1.05,
              16 + fuse * 8
            );
          }

          if (rawT >= 1) {
            transfer.stage = "holding";
            transfer.elapsed = 0;
          }
          return;
        }

        if (transfer.stage === "holding") {
          // Zero-flicker bridge for the 1-2 frames while the Reply Panel mounts and measures the user chat bubble
          drawLuminousOrb(
            bottomCenterX,
            bottomCenterY,
            sweepOuter,
            sweepMid,
            sweepCore,
            1.05,
            24
          );
          transfer.elapsed += dt;
          if (transfer.elapsed > 0.4) {
            transfer.stage = "idle";
          }
          return;
        }

        if (transfer.stage === "glide" && transfer.path && transfer.bubbleRect) {
          const GLIDE_DUR = 0.66;
          transfer.elapsed += dt;
          const rawT = Math.min(1, transfer.elapsed / GLIDE_DUR);

          // Refresh target bubble rect cleanly if the panel is finishing its micro-settle
          const bubbleNode = transfer.bubbleId
            ? bubbleNodeMapRef.current.get(transfer.bubbleId)
            : null;
          if (bubbleNode) {
            const sRect = stackEl.getBoundingClientRect();
            const fRect = formEl.getBoundingClientRect();
            const bRect = bubbleNode.getBoundingClientRect();
            if (bRect.width > 12 && bRect.height > 12) {
              const liveBubble: BoxRect = {
                x: GLOW_PAD + (bRect.left - sRect.left),
                y: GLOW_PAD + (bRect.top - sRect.top),
                w: bRect.width,
                h: bRect.height,
                r: Math.min(18, bRect.height * 0.5),
              };
              const livePill: BoxRect = {
                x: GLOW_PAD + (fRect.left - sRect.left),
                y: GLOW_PAD + (fRect.top - sRect.top),
                w: fRect.width,
                h: fRect.height,
                r: Math.min(28, fRect.height * 0.5),
              };
              transfer.bubbleRect = liveBubble;
              transfer.path = buildBubbleTransferPath(livePill, liveBubble);
            }
          }

          // Phase 1B-i (0 -> 0.72): Converged light detaches from exact pill center and glides smoothly into the user chat bubble!
          if (rawT < 0.8) {
            const glideT = Math.min(1, rawT / 0.7);
            const u =
              glideT < 0.5
                ? 4 * glideT * glideT * glideT
                : 1 - Math.pow(-2 * glideT + 2, 3) / 2;
            const headDist = u * transfer.path.totalLen;
            const streakLen = 22 + Math.sin(glideT * Math.PI) * 92;
            const tailDist = Math.max(0, headDist - streakLen);

            const cometFade =
              rawT > 0.58 ? Math.max(0, 1 - (rawT - 0.58) / 0.22) : 1;

            if (headDist - tailDist > 2) {
              drawGaussianRibbonPts(
                samplePolylineRange(transfer.path, tailDist, headDist, 32),
                sweepOuter,
                sweepMid,
                sweepCore,
                cometFade * 1.05,
                1.08,
                "comet"
              );
            }

            const [hx, hy] = samplePolylineAtDist(transfer.path, headDist);
            drawLuminousOrb(
              hx,
              hy,
              sweepOuter,
              sweepMid,
              sweepCore,
              cometFade * 1.05,
              18 + (1 - glideT) * 5
            );
          }

          // Phase 1B-ii (0.52 -> 1.0): Light pours around the chat bubble's rounded pill contour as the text materializes!
          if (rawT >= 0.52) {
            const embraceT = (rawT - 0.52) / 0.48;
            const embraceEase = 1 - Math.pow(1 - embraceT, 2.1);
            const bLm = getPillLandmarks(
              transfer.bubbleRect.w,
              transfer.bubbleRect.h,
              transfer.bubbleRect.r
            );
            const embraceAlpha =
              Math.sin(Math.min(1, embraceT / 0.28) * Math.PI * 0.5) *
              Math.pow(1 - embraceT, 1.35) *
              1.05;
            const bSpan = 0.28 + Math.sin(embraceT * Math.PI) * 0.16;

            drawGaussianRibbonPts(
              sampleBoxArc(
                transfer.bubbleRect,
                bLm.topCenter - embraceEase * 0.5,
                bSpan,
                34
              ),
              sweepOuter,
              sweepMid,
              sweepCore,
              embraceAlpha,
              0.92
            );
            drawGaussianRibbonPts(
              sampleBoxArc(
                transfer.bubbleRect,
                bLm.topCenter + embraceEase * 0.5,
                bSpan,
                34
              ),
              sweepOuter,
              sweepMid,
              sweepCore,
              embraceAlpha,
              0.92
            );
          }

          if (rawT >= 1) {
            transfer.stage = "idle";
            transfer.elapsed = 0;
            transfer.path = null;
            transfer.bubbleRect = null;
            transfer.bubbleId = null;
          }
          return;
        }
      }

      // ==================== STAGE 3: DUAL ORANGE + BLUE TEARDROP COMETS GLIDING INTO THE ANSWER BUBBLE ====================
      const answerGlide = answerGlideRef.current;
      if (
        answerGlide.active &&
        answerGlide.warmPath &&
        answerGlide.coolPath &&
        answerGlide.targetPt
      ) {
        const GLIDE_DUR = 0.88;
        answerGlide.elapsed += dt;
        const rawT = Math.min(1, answerGlide.elapsed / GLIDE_DUR);

        // Phase A (0 -> 0.76): Both Orange & Blue glide smoothly as teardrop comets into the head of the answer bubble
        if (rawT < 0.82) {
          const glideT = Math.min(1, rawT / 0.72);
          const u =
            glideT < 0.5
              ? 4 * glideT * glideT * glideT
              : 1 - Math.pow(-2 * glideT + 2, 3) / 2;

          const streakLen = 28 + Math.sin(glideT * Math.PI) * 102;
          const cometFade =
            rawT > 0.58 ? Math.max(0, 1 - (rawT - 0.58) / 0.24) : 1;

          const drawComet = (
            poly: ArcPolyline,
            outer: [number, number, number],
            mid: [number, number, number],
            core: [number, number, number]
          ) => {
            const headDist = u * poly.totalLen;
            const tailDist = Math.max(0, headDist - streakLen);
            if (headDist - tailDist > 2) {
              drawGaussianRibbonPts(
                samplePolylineRange(poly, tailDist, headDist, 32),
                outer,
                mid,
                core,
                cometFade * 1.05,
                1.06,
                "comet"
              );
            }
            const [hx, hy] = samplePolylineAtDist(poly, headDist);
            drawLuminousOrb(
              hx,
              hy,
              outer,
              mid,
              core,
              cometFade * 1.05,
              18 + (1 - glideT) * 4
            );
          };

          drawComet(answerGlide.warmPath, warmOuter, warmMid, warmCore);
          drawComet(answerGlide.coolPath, coolOuter, coolMid, coolCore);
        }

        // Phase B (0.50 -> 1.0): Dual Orange + Blue arrival bloom right as the answer unfolds downward!
        if (rawT >= 0.5) {
          const bloomT = (rawT - 0.5) / 0.5;
          const bloomAlpha =
            Math.sin(Math.min(1, bloomT / 0.28) * Math.PI * 0.5) *
            Math.pow(1 - bloomT, 1.45) *
            0.95;
          const [tx, ty] = answerGlide.targetPt;
          const spread = 14 + bloomT * 34;

          drawLuminousOrb(
            tx - spread * 0.45,
            ty,
            warmOuter,
            warmMid,
            warmCore,
            bloomAlpha,
            20 + bloomT * 12
          );
          drawLuminousOrb(
            tx + spread * 0.45,
            ty,
            coolOuter,
            coolMid,
            coolCore,
            bloomAlpha,
            20 + bloomT * 12
          );
        }

        if (rawT >= 1) {
          answerGlide.active = false;
          answerGlide.warmPath = null;
          answerGlide.coolPath = null;
          answerGlide.targetPt = null;
          masterAlpha = 0;
        }
        return;
      }

      // ==================== STAGE 2: CALM ORANGE + BLUE THINKING ORBIT ====================
      const active = thinkingRef.current;
      if (active) {
        masterAlpha = Math.min(1, masterAlpha + dt * 2.3);
      } else {
        masterAlpha = Math.max(0, masterAlpha - dt * 1.5);
      }

      if (masterAlpha <= 0.002 && !active) {
        cyclePhase = 0;
        perimeterPosRef.current = 0.94;
        return;
      }

      if (!prefersReducedMotion) {
        const dPhase = dt / CYCLE_SECONDS;
        cyclePhase = (cyclePhase + dPhase) % 1;
        const s = Math.sin(Math.PI * cyclePhase);
        const smoothBell = s * s * s * s;
        const speedFactor = (0.11 + 0.89 * smoothBell) / VEL_NORM;
        perimeterPosRef.current =
          (perimeterPosRef.current + dPhase * speedFactor * (active ? 1 : 0.35)) %
          1;
      }

      const sBreath = Math.sin(Math.PI * cyclePhase);
      const span = 0.34 + sBreath * sBreath * 0.05;

      drawGaussianRibbonPts(
        samplePillArc(perimeterPosRef.current, span),
        warmOuter,
        warmMid,
        warmCore,
        masterAlpha
      );
      drawGaussianRibbonPts(
        samplePillArc(perimeterPosRef.current + 0.5, span),
        coolOuter,
        coolMid,
        coolCore,
        masterAlpha
      );
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const clearAllTimers = useCallback(() => {
    if (thinkingTimerRef.current) window.clearTimeout(thinkingTimerRef.current);
    if (thinkingStartTimerRef.current)
      window.clearTimeout(thinkingStartTimerRef.current);
    if (bubbleRevealTimerRef.current)
      window.clearTimeout(bubbleRevealTimerRef.current);
    if (answerRevealTimerRef.current)
      window.clearTimeout(answerRevealTimerRef.current);
    if (liftTimerRef.current) window.clearTimeout(liftTimerRef.current);
    thinkingTimerRef.current = null;
    thinkingStartTimerRef.current = null;
    bubbleRevealTimerRef.current = null;
    answerRevealTimerRef.current = null;
    liftTimerRef.current = null;
  }, []);

  useEffect(() => {
    return () => clearAllTimers();
  }, [clearAllTimers]);

  /**
   * Measures the newly mounted (initially hidden) user chat bubble right inside the Reply Panel
   * and launches Stage 1B: the converged energy orb gliding smoothly from exact pill bottom-center
   * down into the user chat bubble as it materializes out of light!
   */
  const launchBubbleGlide = useCallback((bubbleId: string) => {
    const stackEl = stackWrapRef.current;
    const formEl = formBoxRef.current;
    const bubbleEl = bubbleNodeMapRef.current.get(bubbleId);
    if (!stackEl || !formEl || !bubbleEl) {
      sendTransferRef.current.stage = "idle";
      setHiddenBubbleId(null);
      return;
    }

    const sRect = stackEl.getBoundingClientRect();
    const fRect = formEl.getBoundingClientRect();
    const bRect = bubbleEl.getBoundingClientRect();

    const pillBox: BoxRect = {
      x: GLOW_PAD + (fRect.left - sRect.left),
      y: GLOW_PAD + (fRect.top - sRect.top),
      w: fRect.width,
      h: fRect.height,
      r: Math.min(28, fRect.height * 0.5),
    };

    const bubbleBox: BoxRect = {
      x: GLOW_PAD + (bRect.left - sRect.left),
      y: GLOW_PAD + (bRect.top - sRect.top),
      w: bRect.width,
      h: bRect.height,
      r: Math.min(18, bRect.height * 0.5),
    };

    sendTransferRef.current = {
      stage: "glide",
      elapsed: 0,
      bubbleId,
      path: buildBubbleTransferPath(pillBox, bubbleBox),
      bubbleRect: bubbleBox,
    };
  }, []);

  /**
   * Captures the exact live positions of the Orange & Blue comets on the top prompt capsule
   * at the millisecond the answer is ready, and glides BOTH smoothly as teardrop comets
   * straight into the center of the live ". . ." thinking bubble so it transforms into the answer on impact!
   */
  const launchAnswerGlide = useCallback(() => {
    const stackEl = stackWrapRef.current;
    const formEl = formBoxRef.current;
    const targetEl = thinkingBubbleRef.current ?? replyPanelRef.current;
    if (!stackEl || !formEl || !targetEl) return;

    const sRect = stackEl.getBoundingClientRect();
    const fRect = formEl.getBoundingClientRect();
    const tRect = targetEl.getBoundingClientRect();

    const pillBox: BoxRect = {
      x: GLOW_PAD + (fRect.left - sRect.left),
      y: GLOW_PAD + (fRect.top - sRect.top),
      w: fRect.width,
      h: fRect.height,
      r: Math.min(28, fRect.height * 0.5),
    };

    const warmS = perimeterPosRef.current;
    const coolS = (warmS + 0.5) % 1;

    const warmStart = pointOnRoundedRect(
      warmS,
      pillBox.x,
      pillBox.y,
      pillBox.w,
      pillBox.h,
      pillBox.r
    );
    const coolStart = pointOnRoundedRect(
      coolS,
      pillBox.x,
      pillBox.y,
      pillBox.w,
      pillBox.h,
      pillBox.r
    );

    // Aim dead-center into the live ". . ." thinking bubble!
    const targetPt: [number, number] = [
      GLOW_PAD + (tRect.left - sRect.left) + tRect.width * 0.5,
      GLOW_PAD + (tRect.top - sRect.top) + tRect.height * 0.5,
    ];

    const warmBias = warmStart[0] <= coolStart[0] ? -24 : 24;
    const coolBias = -warmBias;

    answerGlideRef.current = {
      active: true,
      elapsed: 0,
      warmPath: buildAnswerCometPath(warmStart, targetPt, warmBias),
      coolPath: buildAnswerCometPath(coolStart, targetPt, coolBias),
      targetPt,
    };
  }, []);

  const acceptLiveGhost = useCallback(() => {
    if (!liveGhost) return;
    const prevLen = input.length;
    setLiveTabPressed(true);
    setLiveAcceptedFrom(prevLen);
    liveSweepRef.current = 1;
    setInput(input + liveGhost);

    window.setTimeout(() => setLiveTabPressed(false), 180);
    window.setTimeout(() => setLiveAcceptedFrom(null), 480);
    inputRef.current?.focus();
  }, [input, liveGhost]);

  const submitQuestion = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isThinking || liftingText) return;

    clearAllTimers();

    // Clean reset of any leftover answer glide so the send sequence plays cleanly EVERY single time!
    answerGlideRef.current.active = false;
    answerGlideRef.current.warmPath = null;
    answerGlideRef.current.coolPath = null;
    answerGlideRef.current.targetPt = null;

    const nextUserId = `u-${Date.now()}`;

    // Stage 1A (0 -> 860ms, BEFORE chat bubble appears):
    // Press round Send button -> 5px dotted halo pulse -> symmetric twin light ribbons wrap both
    // sides of the pill and collide DEAD-CENTER at exact bottom-center as the prompt text dissolves into light!
    setLiveSendPressed(true);
    livePulseRef.current = 1;
    sendTransferRef.current = {
      stage: "converge",
      elapsed: 0,
      bubbleId: nextUserId,
      path: null,
      bubbleRect: null,
    };
    setLiftingText(trimmed);
    setInput("");
    setLiveAcceptedFrom(null);

    window.setTimeout(() => setLiveSendPressed(false), 240);

    // Stage 1B (860ms -> 1520ms):
    // Reply panel unfolds below with the user bubble initially hidden while the converged light orb
    // glides smoothly from exact bottom-center directly into the chat bubble's coordinates,
    // blooming around it as the user bubble materializes out of light!
    liftTimerRef.current = window.setTimeout(() => {
      setLiftingText(null);
      setHiddenBubbleId(nextUserId);
      setMessages((prev) => [
        ...prev,
        { id: nextUserId, role: "user", text: trimmed },
      ]);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          launchBubbleGlide(nextUserId);
        });
      });

      // Right as the gliding light comet arrives at the chat bubble (~360ms into glide), materialize the bubble!
      bubbleRevealTimerRef.current = window.setTimeout(() => {
        setHiddenBubbleId(null);
        setMaterializingBubbleId(nextUserId);
      }, 360);

      // Stage 2 (1520ms -> reply arrives):
      // Smoothly enter the calm Orange + Blue thinking orbit around the top prompt pill!
      thinkingStartTimerRef.current = window.setTimeout(() => {
        setIsThinking(true);

        const reply = getLocalPreviewReply(trimmed, "all");
        thinkingTimerRef.current = window.setTimeout(() => {
          // Keep the ". . ." typing bubble visible while Orange & Blue comets fly straight into it!
          launchAnswerGlide();

          // Exact moment the two comets collide with the ". . ." bubble (~480ms), swap it into the downward-unfolding answer!
          answerRevealTimerRef.current = window.setTimeout(() => {
            setIsThinking(false);
            setMaterializingBubbleId(null);
            setMessages((prev) => [
              ...prev,
              { id: `a-${Date.now()}`, role: "assistant", text: reply.text },
            ]);
          }, 480);
        }, 4000);
      }, 660);
    }, 860);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuestion(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Tab" && liveGhost) {
      e.preventDefault();
      acceptLiveGhost();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      submitQuestion(input);
    }
  };

  const hasText = input.trim().length > 0;
  const hasConversation = messages.length > 0;
  const pillRadius = Math.min(28, Math.round(pillDims.h * 0.5));
  const isNight = theme === "night";

  const charEmergeClass = isDemoActive
    ? isNight
      ? "animate-char-placeholder-night"
      : "animate-char-placeholder-sunset"
    : isNight
      ? "animate-char-night"
      : "animate-char-sunset";
  const charAcceptClass = isNight
    ? "animate-char-accept-night"
    : "animate-char-accept-sunset";

  return (
    <div className="w-full flex flex-col items-center px-4 sm:px-5">
      {/* Singular Editorial Headline — Instrument Serif, no subtitle */}
      <h1
        className={`font-display font-normal text-center text-[#faf7f2] tracking-[-0.012em] leading-[1.04] drop-shadow-[0_6px_32px_rgba(0,0,0,0.45)] transition-all duration-500 ${
          hasConversation
            ? "text-[36px] sm:text-[54px] mb-4 sm:mb-5"
            : "text-[42px] sm:text-[66px] md:text-[74px] mb-5 sm:mb-8"
        }`}
      >
        {greetingPrefix}, I&apos;m <span className="italic">Hafid.</span>
      </h1>

      {/* Unified Prompt + Reply Stack wrapped by ONE seamless HiDPI Light Canvas */}
      <div
        ref={stackWrapRef}
        className={`relative w-full transition-[max-width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isFocused || hasConversation || isThinking || Boolean(liftingText) || Boolean(hiddenBubbleId)
            ? "max-w-[530px]"
            : "max-w-[492px]"
        }`}
      >
        <LiquidGlassFilter
          id={promptFilterId}
          width={pillDims.w}
          height={pillDims.h}
          radius={pillRadius}
          bevel={15}
          refractScale={16}
          dispersion={2.2}
          microBlur={2.6}
        />

        {/* UNIFIED HiDPI Stack Glow Canvas (Send Split Sweep -> Orange/Blue Orbit -> Top-to-Bottom Cascade!) */}
        <canvas
          ref={glowCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute z-30 select-none"
          style={{
            left: -GLOW_PAD,
            top: -GLOW_PAD,
          }}
        />

        <div className="relative w-full">
          {/* Wide Ambient Glow moving behind the Liquid Glass following the caret */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-10 -inset-y-8 rounded-full blur-3xl transition-opacity duration-500 -z-0"
            style={{
              opacity:
                (isDemoActive && demoFrame?.caretActive) ||
                (isFocused && !isThinking)
                  ? displayGhostOpacity > 0
                    ? 0.44
                    : 0.32
                  : 0,
              background: isNight
                ? `radial-gradient(240px 85px at ${Math.round(behindGlowX + 55)}px 50%, rgba(74, 126, 255, 0.34) 0%, rgba(56, 94, 224, 0.1) 52%, transparent 80%)`
                : `radial-gradient(240px 85px at ${Math.round(behindGlowX + 55)}px 50%, rgba(246, 126, 54, 0.32) 0%, rgba(212, 78, 36, 0.1) 52%, transparent 80%)`,
            }}
          />

          {/* Core Goldilocks Liquid Glass Capsule — ONLY prompt line + glowing round Send button */}
          <form
            ref={formBoxRef}
            onSubmit={handleSubmit}
            onClick={() => inputRef.current?.focus()}
            className="liquid-glass-pill relative z-10 w-full rounded-full overflow-hidden cursor-text"
            style={{
              height: 54,
              backdropFilter: `url(#${promptFilterId})`,
              WebkitBackdropFilter: `url(#${promptFilterId})`,
            }}
          >
            {/* Synchronized 5px LED Dot-Grid Caret Beam + Sparks + Send Halo Canvas */}
            <PromptLightCanvas
              theme={theme}
              width={pillDims.w}
              height={pillDims.h}
              stateRef={promptLightRef}
            />

            {/* Visual Kinetic Character Stage */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-[20px] sm:left-[22px] right-[56px] sm:right-[58px] z-[15] flex items-center overflow-hidden whitespace-pre text-[14px] sm:text-[15px] font-normal tracking-[-0.01em]"
            >
              {isThinking ? (
                <span className="text-white/55">Thinking...</span>
              ) : displayText.length === 0 && !isDemoActive ? (
                <span className="text-white/45">Ask me anything...</span>
              ) : (
                <div className="inline-flex items-center">
                  <span ref={typedSpanRef} className="inline-flex items-center">
                    {Array.from(displayText).map((ch, idx) => {
                      const isAccepted =
                        acceptedFromIdx !== null && idx >= acceptedFromIdx;
                      const liftDelay = idx * 18;
                      const phraseKey = isDemoActive
                        ? `d${demoFrame?.phraseIdx ?? 0}`
                        : "u";
                      return (
                        <span
                          key={`${phraseKey}-${idx}-${ch}`}
                          className={
                            isLifting
                              ? `animate-char-liftoff ${
                                  isDemoActive ? "text-white/45" : "text-[#f4f5f8]"
                                }`
                              : isAccepted
                                ? charAcceptClass
                                : charEmergeClass
                          }
                          style={
                            isLifting
                              ? { animationDelay: `${liftDelay}ms` }
                              : undefined
                          }
                        >
                          {ch === " " ? "\u00A0" : ch}
                        </span>
                      );
                    })}
                  </span>

                  {displayGhost && (
                    <span
                      ref={ghostSpanRef}
                      className="transition-opacity duration-300"
                      style={{
                        opacity: displayGhostOpacity * 0.72,
                        color: isNight ? "#93b8ff" : "#ffc28d",
                        textShadow: isNight
                          ? "0 0 14px rgba(98, 152, 255, 0.55)"
                          : "0 0 14px rgba(248, 138, 62, 0.55)",
                      }}
                    >
                      {displayGhost}
                    </span>
                  )}

                  {showTabKeycap && (
                    <span
                      onMouseDown={(e) => {
                        if (!isDemoActive && liveGhost) {
                          e.preventDefault();
                          acceptLiveGhost();
                        }
                      }}
                      className={`ml-2.5 inline-flex items-center px-1.5 py-[1px] rounded-[5px] text-[10.5px] font-mono tracking-normal border transition-all duration-150 ${
                        !isDemoActive ? "pointer-events-auto cursor-pointer" : ""
                      } ${
                        tabKeycapPressed
                          ? "scale-[0.88] bg-white/25 text-white border-white/45"
                          : isNight
                            ? "bg-blue-400/15 text-blue-200/90 border-blue-300/30 shadow-[0_0_12px_rgba(92,148,255,0.3)]"
                            : "bg-amber-400/15 text-amber-200/90 border-amber-300/30 shadow-[0_0_12px_rgba(248,142,62,0.3)]"
                      }`}
                    >
                      Tab
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Real Accessible Native Input */}
            <input
              ref={inputRef}
              type="text"
              enterKeyHint="send"
              value={input}
              disabled={isThinking || Boolean(liftingText) || Boolean(hiddenBubbleId)}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              onChange={(e) => {
                setLiveAcceptedFrom(null);
                setInput(e.target.value);
              }}
              onKeyDown={handleKeyDown}
              aria-label="Ask Hafid a question"
              autoComplete="off"
              spellCheck={false}
              className="relative z-20 h-full w-full bg-transparent pl-[20px] sm:pl-[22px] pr-[56px] sm:pr-[58px] text-[14px] sm:text-[15px] tracking-[-0.01em] text-transparent caret-transparent focus:outline-none selection:bg-white/20"
            />

            {/* Glowing Round Send Button */}
            <button
              type="submit"
              disabled={!hasText || isThinking || Boolean(liftingText) || Boolean(hiddenBubbleId)}
              onClick={(e) => e.stopPropagation()}
              aria-label={isThinking ? "Thinking" : "Send message"}
              className={`liquid-glass-orb-btn absolute right-[8px] top-1/2 -translate-y-1/2 z-30 h-[38px] w-[38px] rounded-full flex items-center justify-center transition-all duration-200 ${
                sendBtnPressed ? "scale-[0.88]" : ""
              } ${
                isThinking
                  ? "text-white cursor-wait"
                  : hasText
                    ? "text-white cursor-pointer"
                    : "text-white/60 cursor-default"
              }`}
              style={{
                boxShadow:
                  sendBtnPressed || hasText
                    ? isNight
                      ? "inset 0 0.85px 0.8px rgba(255,255,255,0.55), 0 0 16px rgba(96, 150, 255, 0.45), 0 0 0 1px rgba(132, 178, 255, 0.55)"
                      : "inset 0 0.85px 0.8px rgba(255,255,255,0.55), 0 0 16px rgba(248, 138, 62, 0.42), 0 0 0 1px rgba(255, 182, 114, 0.52)"
                    : undefined,
              }}
            >
              {isThinking ? (
                <span className="h-2 w-2 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.95)] animate-pulse" />
              ) : (
                <ArrowUp size={15} strokeWidth={2.1} />
              )}
            </button>
          </form>
        </div>

        {/* Matching Crystal Glass Response Panel unfolding cleanly BELOW the capsule */}
        {hasConversation && (
          <div
            ref={replyPanelRef}
            data-chat-scroll="true"
            className="liquid-glass-panel animate-glass-panel-in relative z-10 w-full mt-2.5 rounded-[22px] overflow-hidden"
          >
            <div className="flex items-center justify-end px-3.5 pt-2.5">
              <button
                type="button"
                onClick={() => {
                  clearAllTimers();
                  sendTransferRef.current = {
                    stage: "idle",
                    elapsed: 0,
                    bubbleId: null,
                    path: null,
                    bubbleRect: null,
                  };
                  answerGlideRef.current.active = false;
                  answerGlideRef.current.warmPath = null;
                  answerGlideRef.current.coolPath = null;
                  answerGlideRef.current.targetPt = null;
                  setMessages([]);
                  setIsThinking(false);
                  setLiftingText(null);
                  setHiddenBubbleId(null);
                  setMaterializingBubbleId(null);
                }}
                aria-label="Clear conversation"
                className="h-7 w-7 sm:h-6 sm:w-6 rounded-full flex items-center justify-center text-white/45 hover:text-white hover:bg-white/[0.1] transition-colors cursor-pointer touch-manipulation"
              >
                <X size={13} />
              </button>
            </div>
            <div
              ref={chatScrollRef}
              data-chat-scroll="true"
              className="max-h-[34dvh] sm:max-h-[205px] overflow-y-auto px-4 sm:px-5 pb-4 pt-0.5 space-y-3"
            >
              {messages.map((msg) => {
                const isHiddenBubble = msg.id === hiddenBubbleId;
                const isMaterializing = msg.id === materializingBubbleId;
                const materializeClass = isNight
                  ? "animate-bubble-materialize-night"
                  : "animate-bubble-materialize-sunset";
                return (
                  <div
                    key={msg.id}
                    className={
                      msg.role === "user"
                        ? "flex justify-end"
                        : "flex justify-start animate-answer-reveal"
                    }
                  >
                    {msg.role === "user" ? (
                      <p
                        ref={(el) => {
                          if (el) bubbleNodeMapRef.current.set(msg.id, el);
                          else bubbleNodeMapRef.current.delete(msg.id);
                        }}
                        className={`max-w-[88%] sm:max-w-[84%] rounded-full px-3.5 py-1.5 bg-white/[0.08] border border-white/[0.14] text-[13px] text-white/95 transition-opacity duration-200 ${
                          isHiddenBubble
                            ? "opacity-0 scale-90 pointer-events-none"
                            : isMaterializing
                              ? materializeClass
                              : ""
                        }`}
                      >
                        {msg.text}
                      </p>
                    ) : (
                      <div className="max-w-[96%]">
                        <FormattedMessageText text={msg.text} />
                      </div>
                    )}
                  </div>
                );
              })}

              {isThinking && (
                <div className="flex justify-start animate-thinking-bubble-in">
                  <div
                    ref={thinkingBubbleRef}
                    aria-label="Hafid is thinking"
                    className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2.5 bg-white/[0.06] border border-white/[0.12] backdrop-blur-sm"
                  >
                    <span
                      className="animate-thinking-dot h-[5px] w-[5px] rounded-full bg-white/90"
                      style={{ animationDelay: "0ms" }}
                    />
                    <span
                      className="animate-thinking-dot h-[5px] w-[5px] rounded-full bg-white/90"
                      style={{ animationDelay: "190ms" }}
                    />
                    <span
                      className="animate-thinking-dot h-[5px] w-[5px] rounded-full bg-white/90"
                      style={{ animationDelay: "380ms" }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
