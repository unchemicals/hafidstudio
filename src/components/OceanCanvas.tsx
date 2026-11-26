"use client";

import { useEffect, useRef } from "react";
import type { ThemeMode } from "@/data/portfolio";

interface OceanCanvasProps {
  theme: ThemeMode;
  paused?: boolean;
  interactive?: boolean;
  onThemeChange?: (next: ThemeMode) => void;
}

interface Sailboat {
  nx: number;
  depth: number; // 0 = horizon, 1 = bottom
  speed: number;
  dir: 1 | -1;
  bobPhase: number;
  scale: number;
}

interface DolphinUnit {
  active: boolean;
  startX: number;
  depth: number;
  dir: 1 | -1;
  progress: number;
  duration: number;
  arcWidth: number;
  arcHeight: number;
  delay: number;
  splashedOut: boolean;
  splashedIn: boolean;
}

interface WaterRipple {
  x: number;
  y: number;
  depth: number;
  age: number;
  maxAge: number;
}

interface SprayDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  size: number;
}

export const HORIZON = 0.672;

function evalOrbArc(t: number, vw: number): [number, number] {
  const isMobile = vw < 640;
  const sunNx = isMobile ? 0.56 : 0.608;
  const sunNy = HORIZON - 0.004;
  const moonNx = isMobile ? 0.835 : 0.932;
  const moonNy = isMobile ? 0.34 : 0.368;
  const arcLift = Math.sin(t * Math.PI) * 0.045;
  return [lerp(sunNx, moonNx, t), lerp(sunNy, moonNy, t) - arcLift];
}

function projectPointerToArc(
  px: number,
  py: number,
  vw: number,
  vh: number
): number {
  const safeW = Math.max(1, vw);
  const safeH = Math.max(1, vh);
  let bestT = 0;
  let bestDistSq = Infinity;

  const coarseSteps = 48;
  for (let i = 0; i <= coarseSteps; i++) {
    const t = i / coarseSteps;
    const [nx, ny] = evalOrbArc(t, safeW);
    const dx = nx * safeW - px;
    const dy = ny * safeH - py;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestT = t;
    }
  }

  // Local refinement for silky sub-pixel arc tracking
  const step = 1 / coarseSteps;
  const lo = Math.max(0, bestT - step);
  const hi = Math.min(1, bestT + step);
  for (let i = 0; i <= 16; i++) {
    const t = lo + ((hi - lo) * i) / 16;
    const [nx, ny] = evalOrbArc(t, safeW);
    const dx = nx * safeW - px;
    const dy = ny * safeH - py;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestT = t;
    }
  }

  return clamp(bestT, 0, 1);
}

const VERTEX_SHADER_SRC = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

/**
 * Full-resolution GPU fragment shader faithfully capturing reference 1.mp4:
 * - Smooth brooding velvet Sunset & Night sky gradients
 * - Organic multi-octave FBM clouds rendered with delicate 2px stipple dithering
 * - Radiant atmospheric Moonlight corona lighting up billowing right-side night clouds
 * - Subtle realistic pinpoint Night stars (zero chunky blocks)
 * - Perspective ocean composed of thousands of razor-sharp glittering horizontal micro-dashes
 */
const FRAGMENT_SHADER_SRC = `
precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform float u_night;
uniform vec2 u_orb;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.04 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

// 4x4 ordered Bayer threshold in [0..1]
float bayer4(vec2 p) {
  vec2 c = mod(floor(p), 4.0);
  int x = int(c.x);
  int y = int(c.y);
  int idx = y * 4 + x;
  if (idx == 0) return 0.0 / 16.0;
  if (idx == 1) return 8.0 / 16.0;
  if (idx == 2) return 2.0 / 16.0;
  if (idx == 3) return 10.0 / 16.0;
  if (idx == 4) return 12.0 / 16.0;
  if (idx == 5) return 4.0 / 16.0;
  if (idx == 6) return 14.0 / 16.0;
  if (idx == 7) return 6.0 / 16.0;
  if (idx == 8) return 3.0 / 16.0;
  if (idx == 9) return 11.0 / 16.0;
  if (idx == 10) return 1.0 / 16.0;
  if (idx == 11) return 9.0 / 16.0;
  if (idx == 12) return 15.0 / 16.0;
  if (idx == 13) return 7.0 / 16.0;
  if (idx == 14) return 13.0 / 16.0;
  return 5.0 / 16.0;
}

// Fine organic pointillist stipple pattern (~2px cells)
float stippleThreshold(vec2 fragCoord) {
  vec2 cell = floor(fragCoord * 0.5);
  float b = bayer4(cell);
  float j = hash21(cell + vec2(13.7, 29.3));
  return mix(b, j, 0.42);
}

vec3 sunsetSkyRamp(float sy) {
  vec3 c0 = vec3(0.062, 0.024, 0.036); // deep velvet dark plum top
  vec3 c1 = vec3(0.145, 0.032, 0.048); // brooding wine
  vec3 c2 = vec3(0.305, 0.058, 0.062); // deep crimson
  vec3 c3 = vec3(0.545, 0.142, 0.082); // burnt vermilion
  vec3 c4 = vec3(0.715, 0.238, 0.108); // warm ember horizon
  vec3 col = mix(c0, c1, smoothstep(0.0, 0.32, sy));
  col = mix(col, c2, smoothstep(0.32, 0.66, sy));
  col = mix(col, c3, smoothstep(0.66, 0.90, sy));
  col = mix(col, c4, smoothstep(0.90, 1.0, sy));
  return col;
}

vec3 nightSkyRamp(float sy) {
  vec3 c0 = vec3(0.024, 0.024, 0.072); // deep cosmos navy
  vec3 c1 = vec3(0.038, 0.040, 0.112); // midnight indigo
  vec3 c2 = vec3(0.064, 0.070, 0.168); // soft marine horizon
  vec3 col = mix(c0, c1, smoothstep(0.0, 0.58, sy));
  col = mix(col, c2, smoothstep(0.58, 1.0, sy));
  return col;
}

void main() {
  // Normalized top-down UV: y=0 at top, y=1 at bottom
  vec2 uv = vec2(gl_FragCoord.x / u_res.x, 1.0 - gl_FragCoord.y / u_res.y);
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 fragTop = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);

  float night = u_night;
  float horizon = ${HORIZON.toFixed(3)};

  // Aspect-corrected vector from current pixel to Sun/Moon center
  vec2 orbDelta = vec2((uv.x - u_orb.x) * aspect, uv.y - u_orb.y);
  float orbDist = length(orbDelta);

  if (uv.y < horizon) {
    // ==================== SKY + STIPPLED CLOUDS + MOON CORONA ====================
    float sy = uv.y / horizon;
    vec3 skyCol = mix(sunsetSkyRamp(sy), nightSkyRamp(sy), night);

    // Subtle smooth atmospheric scattering around Sun (Sunset) & Moon (Night)
    float sunAtmosphere = exp(-orbDist * 2.65) * (1.0 - night);
    skyCol += vec3(0.30, 0.11, 0.048) * sunAtmosphere * (0.45 + 0.55 * sy);

    // Restrained velvety Moon radiance so the bright white Moon pops out of lacy stippled clouds (ref_night.png)
    float moonHaloWide = exp(-orbDist * 2.85) * night;
    float moonHaloTight = exp(-orbDist * 8.2) * night;
    skyCol += vec3(0.085, 0.10, 0.22) * moonHaloWide;
    skyCol += vec3(0.24, 0.27, 0.46) * moonHaloTight;

    // Multi-octave organic clouds stretched horizontally across the sky
    vec2 cloudUvA = vec2(uv.x * 2.25 + u_time * 0.0055, uv.y * 8.8);
    vec2 cloudUvB = vec2(uv.x * 5.2 - u_time * 0.0035, uv.y * 16.5);
    float cBase = fbm(cloudUvA);
    float cDetail = fbm(cloudUvB + vec2(cBase * 1.45, -cBase * 0.65));
    float cloudField = cBase * 0.62 + cDetail * 0.38;

    // Fine 2px stipple threshold (clouds dissolve into delicate pointillist mist!)
    float stip = stippleThreshold(fragTop);

    // ---- Sunset Painterly Stippled Clouds (ref_sunset.png) ----
    if (night < 0.99) {
      float strata = smoothstep(0.41, 0.74, cloudField);
      // Rich wispy horizontal cloud strata across upper, mid, and lower sunset sky
      float bandWeight = 0.48 + 0.52 * sin(sy * 3.14159);
      float sunProx = exp(-orbDist * 2.15);
      float cloudDensity = strata * bandWeight * (0.68 + 0.55 * sunProx);

      float speckA = step(stip, cloudDensity * 0.78);
      float speckB = step(stip, smoothstep(0.53, 0.82, cloudField) * (0.45 + 0.58 * sunProx));

      vec3 sunsetCloudTint = mix(
        vec3(0.32, 0.078, 0.095),
        vec3(0.82, 0.31, 0.16),
        clamp(sy * 0.85 + sunProx * 0.45, 0.0, 1.0)
      );
      vec3 sunsetCloudBright = mix(
        vec3(0.58, 0.17, 0.14),
        vec3(0.95, 0.52, 0.28),
        clamp(sy * 0.68 + sunProx * 0.65, 0.0, 1.0)
      );

      // Low stippled mist band drifting along the sunset horizon
      float horizMist = smoothstep(0.80, 1.0, sy) * smoothstep(0.34, 0.72, cDetail);
      float mistSpeck = step(stip, horizMist * (0.52 + 0.48 * sunProx));

      float w = 1.0 - night;
      skyCol = mix(skyCol, sunsetCloudTint, speckA * 0.42 * w);
      skyCol = mix(skyCol, sunsetCloudBright, speckB * 0.30 * w);
      skyCol = mix(skyCol, vec3(0.84, 0.36, 0.18), mistSpeck * 0.36 * w);
    }

    // ---- Night Radiant Moonlit Cloud Banks (ref_night.png) ----
    if (night > 0.01) {
      // Sculpted lacy clouds illuminated around & below the Moon with deep velvety dark pockets between wisps!
      vec2 moonCloudUv = vec2(uv.x * 3.2 + u_time * 0.004, uv.y * 4.8);
      float warp = fbm(moonCloudUv * 1.9 + vec2(4.2, 1.7));
      float billow = fbm(moonCloudUv + vec2(warp * 0.85, -warp * 0.45));

      float radialMoon = exp(-orbDist * 2.55);
      float downwardWash =
        exp(-pow((uv.x - u_orb.x) * aspect * 2.35, 2.0)) *
        smoothstep(0.18, 0.98, sy) * 0.62;
      float moonIllum = clamp(radialMoon * 1.05 + downwardWash * 0.48, 0.0, 1.15);

      // Higher threshold carves organic lacy cloud openings instead of washing out the whole corner
      float cloudMask = smoothstep(0.38, 0.78, billow);
      float litCloud = cloudMask * moonIllum;
      float tightCorona = exp(-orbDist * 5.8) * (0.45 + 0.55 * billow);

      float speckIndigo = step(stip, litCloud * 0.92);
      float speckLilac = step(stip, smoothstep(0.22, 0.82, litCloud) * 0.72);
      float speckSilver = step(stip, clamp(tightCorona * 0.88 + smoothstep(0.48, 0.95, litCloud) * 0.58, 0.0, 1.0));

      vec3 cIndigo = vec3(0.17, 0.20, 0.42);
      vec3 cLilac = vec3(0.36, 0.40, 0.68);
      vec3 cSilver = vec3(0.68, 0.72, 0.92);

      skyCol = mix(skyCol, cIndigo, speckIndigo * 0.52 * night);
      skyCol = mix(skyCol, cLilac, speckLilac * 0.44 * night);
      skyCol = mix(skyCol, cSilver, speckSilver * 0.38 * night);

      // ---- Whisper-fine realistic pinpoint stars (zero big squares!) ----
      // Layer 1: very fine faint dust stars
      vec2 starGrid1 = fragTop / 26.0;
      vec2 cell1 = floor(starGrid1);
      vec2 f1 = fract(starGrid1);
      float rnd1 = hash21(cell1 + 71.3);
      if (rnd1 > 0.72) {
        vec2 starPos = vec2(hash21(cell1 + 11.1), hash21(cell1 + 43.7)) * 0.72 + 0.14;
        float distPx = length((f1 - starPos) * 26.0);
        float core = exp(-distPx * distPx * 1.9);
        float mag = pow(hash21(cell1 + 91.9), 2.4);
        float twink = 0.68 + 0.32 * sin(u_time * (0.9 + mag * 2.2) + rnd1 * 62.8);
        float skyClear = (1.0 - smoothstep(0.72, 1.0, sy)) * (1.0 - smoothstep(0.06, 0.38, moonHaloWide));
        float intensity = core * (0.14 + mag * 0.52) * twink * skyClear * night;
        vec3 starTint = mix(vec3(0.78, 0.84, 1.0), vec3(1.0, 0.95, 0.88), hash21(cell1 + 5.2));
        skyCol += starTint * intensity;
      }

      // Layer 2: rarer slightly crisper pinpoints
      vec2 starGrid2 = fragTop / 58.0;
      vec2 cell2 = floor(starGrid2);
      vec2 f2 = fract(starGrid2);
      float rnd2 = hash21(cell2 + 219.4);
      if (rnd2 > 0.76) {
        vec2 starPos2 = vec2(hash21(cell2 + 31.4), hash21(cell2 + 88.2)) * 0.7 + 0.15;
        float distPx2 = length((f2 - starPos2) * 58.0);
        float core2 = exp(-distPx2 * distPx2 * 1.45);
        float twink2 = 0.75 + 0.25 * sin(u_time * 1.4 + rnd2 * 50.0);
        float skyClear2 = (1.0 - smoothstep(0.78, 1.0, sy));
        skyCol += vec3(0.90, 0.93, 1.0) * core2 * 0.55 * twink2 * skyClear2 * night;
      }
    }

    // Ultra-subtle dark vignette at very top corners so headline pops cleanly
    float topDepth = smoothstep(0.35, 0.0, sy);
    skyCol *= 1.0 - topDepth * 0.14;

    gl_FragColor = vec4(clamp(skyCol, 0.0, 1.0), 1.0);
  } else {
    // ==================== PERSPECTIVE GLITTERING MICRO-DASH OCEAN ====================
    float d = (uv.y - horizon) / max(0.001, 1.0 - horizon); // 0 horizon -> 1 bottom
    float z = 1.0 / (d + 0.036); // true perspective foreshortening

    // Deep velvet water trough colors
    vec3 sunsetWaterBase = mix(vec3(0.11, 0.025, 0.032), vec3(0.055, 0.014, 0.022), pow(d, 0.45));
    vec3 nightWaterBase = mix(vec3(0.032, 0.034, 0.095), vec3(0.016, 0.018, 0.052), pow(d, 0.5));
    vec3 waterCol = mix(sunsetWaterBase, nightWaterBase, night);

    // Fine 2px horizontal scanline rows (the signature crisp horizontal water texture of reference 1.mp4!)
    float rowStep = 2.0;
    float rowIdx = floor(fragTop.y / rowStep);
    float rowLocal = fract(fragTop.y / rowStep);
    // Razor-thin gap between shimmer rows creates crisp horizontal light needles
    float scanMask = smoothstep(0.0, 0.15, rowLocal) * (1.0 - smoothstep(0.74, 0.96, rowLocal));

    // Horizontal dash length grows subtly with perspective depth
    float dashWidthPx = mix(3.5, 11.5, pow(d, 0.85));
    float rowJitter = hash21(vec2(rowIdx, 3.7)) * 12.0;
    float dashCellX = floor((fragTop.x + rowJitter * dashWidthPx) / dashWidthPx);
    float dashFrac = fract((fragTop.x + rowJitter * dashWidthPx) / dashWidthPx);
    float dashEdge = smoothstep(0.0, 0.14, dashFrac) * (1.0 - smoothstep(0.84, 1.0, dashFrac));

    // Continuous animated 2D perspective wave field (drifting swells + shimmering chop)
    float wx = (uv.x - 0.5) * aspect;
    vec2 waveCoordA = vec2(wx * (2.6 + z * 0.12) + u_time * 0.06, z * 0.36 - u_time * 0.38);
    vec2 waveCoordB = vec2(wx * (6.2 + z * 0.25) - u_time * 0.11, z * 0.82 - u_time * 0.62);
    float swell = fbm(waveCoordA);
    float chop = vnoise(waveCoordB);

    // Per-dash animated twinkle phase so individual horizontal bars sparkle smoothly
    float cellSeed = hash21(vec2(dashCellX, rowIdx));
    float twinkle = 0.5 + 0.5 * sin(u_time * (1.9 + cellSeed * 2.8) + cellSeed * 62.83 + z * 0.45);
    float ridge = swell * 0.56 + chop * 0.28 + twinkle * 0.26;

    // Celestial reflection path directly underneath u_orb.x
    float refractOffset = (swell - 0.5) * (0.018 + d * 0.042);
    float dxOrb = (uv.x - u_orb.x) + refractOffset;
    float colWidth = mix(0.038, 0.072, pow(d, 0.72));
    float colCore = exp(-pow(dxOrb / colWidth, 2.0));
    float colSpread = exp(-pow(dxOrb / (colWidth * 2.35), 2.0));

    // Broad organic ocean patches catching ambient sky/moonlight across entire viewport width
    float patchNoise = fbm(vec2(wx * 2.1 + u_time * 0.035, z * 0.16 - u_time * 0.12));
    float broadCrest = smoothstep(0.46, 0.82, ridge + (patchNoise - 0.45) * 0.45);

    // Crisp horizontal dash gating with dark wave troughs slicing cleanly through the reflection column!
    float troughCut = mix(0.32, 1.0, smoothstep(0.24, 0.62, swell * 0.62 + chop * 0.38));
    float colDashGate = step(0.18, hash21(vec2(dashCellX * 1.7, rowIdx * 3.1)));
    float colBarMid = smoothstep(0.32, 0.70, ridge + colCore * 0.14) * troughCut * colSpread * scanMask * dashEdge * (0.45 + 0.55 * colDashGate);
    float colBarHot = smoothstep(0.52, 0.84, ridge + colCore * 0.16 + twinkle * 0.14) * troughCut * colCore * scanMask * dashEdge;

    // Broad sea micro-dashes (richer across whole width in Night mode, just like ref_night.png!)
    float broadDensity = mix(0.52, 0.98, night) * (0.64 + 0.36 * (1.0 - d * 0.32));
    float broadBar =
      broadCrest *
      step(0.26, hash21(vec2(dashCellX * 1.3, rowIdx * 2.1))) *
      scanMask *
      dashEdge *
      broadDensity;

    // Horizon dense glittering seam
    float horizonGlint = exp(-d * 18.0) * smoothstep(0.38, 0.78, chop + twinkle * 0.35) * scanMask;

    // Color palettes matching ref_sunset.png & ref_night.png
    vec3 sunsetBroadCol = mix(vec3(0.54, 0.15, 0.13), vec3(0.84, 0.35, 0.20), patchNoise);
    vec3 sunsetColMid = vec3(0.84, 0.36, 0.23);
    vec3 sunsetColHot = vec3(1.0, 0.82, 0.68);

    vec3 nightBroadCol = mix(vec3(0.24, 0.27, 0.56), vec3(0.58, 0.62, 0.88), smoothstep(0.55, 0.9, ridge));
    vec3 nightColMid = vec3(0.54, 0.58, 0.86);
    vec3 nightColHot = vec3(0.95, 0.97, 1.0);

    vec3 broadCol = mix(sunsetBroadCol, nightBroadCol, night);
    vec3 midCol = mix(sunsetColMid, nightColMid, night);
    vec3 hotCol = mix(sunsetColHot, nightColHot, night);

    // Subtle soft water underglow directly inside the reflection path (restrained so dark troughs stay crisp)
    waterCol += mix(vec3(0.14, 0.035, 0.025), vec3(0.06, 0.075, 0.18), night) * colSpread * 0.45;

    // Layer crisp glittering horizontal dashes
    waterCol = mix(waterCol, broadCol, clamp(broadBar * 0.82, 0.0, 0.92));
    waterCol = mix(waterCol, midCol, clamp(colBarMid * 0.95, 0.0, 0.95));
    waterCol = mix(waterCol, hotCol, clamp(colBarHot * 1.15, 0.0, 1.0));
    waterCol += mix(vec3(0.45, 0.18, 0.11), vec3(0.36, 0.40, 0.68), night) * horizonGlint * 0.55;

    // Clean sharp horizon seam contrast line
    float seam = exp(-abs(uv.y - horizon) * u_res.y * 0.75);
    waterCol = mix(waterCol, mix(vec3(0.26, 0.06, 0.06), vec3(0.14, 0.16, 0.32), night), seam * 0.45);

    gl_FragColor = vec4(clamp(waterCol, 0.0, 1.0), 1.0);
  }
}
`;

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

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error("Ocean shader compile error:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * Draws a razor-sharp full-DPI smooth vector dolphin silhouette (inspired by ref_sunset.png & ref_mid.png)
 * with graceful body flexion, swept dorsal fin, pectoral fin, and crescent flukes.
 */
function drawSmoothDolphin(
  ctx: CanvasRenderingContext2D,
  vw: number,
  cx: number,
  cy: number,
  waterY: number,
  angle: number,
  scale: number,
  flipX: boolean,
  nightMix: number,
  bend: number
) {
  ctx.save();
  // Clip strictly above the water surface plane in viewport space so breach & splashdown slice cleanly
  ctx.beginPath();
  ctx.rect(0, 0, vw, waterY + 1);
  ctx.clip();

  ctx.translate(cx, cy);
  if (flipX) {
    ctx.scale(-1, 1);
  }
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // Subtle luminous dolphin tint matching Sunset coral-white -> Night pearl-silver
  const fillGrad = ctx.createLinearGradient(-22, -10, 22, 10);
  if (nightMix < 0.5) {
    fillGrad.addColorStop(0, "rgba(255, 232, 224, 0.96)");
    fillGrad.addColorStop(0.55, "rgba(255, 218, 206, 0.94)");
    fillGrad.addColorStop(1, "rgba(242, 186, 174, 0.92)");
  } else {
    fillGrad.addColorStop(0, "rgba(248, 250, 255, 0.97)");
    fillGrad.addColorStop(0.55, "rgba(222, 232, 255, 0.94)");
    fillGrad.addColorStop(1, "rgba(182, 198, 240, 0.9)");
  }

  ctx.fillStyle = fillGrad;
  ctx.shadowColor =
    nightMix < 0.5 ? "rgba(255, 195, 165, 0.35)" : "rgba(180, 205, 255, 0.45)";
  ctx.shadowBlur = 8;

  const b = bend * 3.2;

  ctx.beginPath();
  // Pointed sleek rostrum (snout) at right (+23)
  ctx.moveTo(23, 0.5 + b * 0.25);
  // Melon forehead curving up smoothly to arched back
  ctx.bezierCurveTo(18.5, -1.6, 15.5, -5.2, 8.0, -6.2 - b * 0.35);
  // Swept-back dorsal fin
  ctx.bezierCurveTo(4.2, -6.6 - b * 0.35, 1.5, -10.8 - b * 0.4, -2.8, -11.6 - b * 0.4);
  ctx.bezierCurveTo(-0.8, -8.5 - b * 0.3, -1.2, -6.2 - b * 0.25, -4.5, -5.2 - b * 0.2);
  // Tapering peduncle toward tail
  ctx.bezierCurveTo(-11.5, -3.4, -16.8, -1.0 + b * 0.4, -21.5, 0.8 + b * 0.8);
  // Upper tail fluke
  ctx.bezierCurveTo(-24.8, -2.8 + b * 0.85, -27.2, -4.4 + b * 0.9, -28.2, -3.8 + b * 0.9);
  ctx.bezierCurveTo(-26.4, -0.8 + b * 0.8, -25.4, 1.0 + b * 0.8, -24.8, 1.9 + b * 0.85);
  // Lower tail fluke
  ctx.bezierCurveTo(-26.4, 4.2 + b * 0.9, -27.6, 6.2 + b * 0.95, -26.4, 6.8 + b * 0.95);
  ctx.bezierCurveTo(-24.0, 5.2 + b * 0.85, -22.2, 3.6 + b * 0.8, -20.5, 2.5 + b * 0.72);
  // Sleek tapered underside back toward pectoral fin
  ctx.bezierCurveTo(-14.2, 3.6 + b * 0.35, -7.2, 4.8 + b * 0.1, 2.2, 4.6);
  // Swept pectoral fin
  ctx.bezierCurveTo(3.2, 7.6, 0.6, 9.8, -1.4, 9.6);
  ctx.bezierCurveTo(2.4, 8.2, 6.2, 6.4, 8.5, 4.1);
  // Smooth chin up to rostrum tip
  ctx.bezierCurveTo(14.5, 3.4, 19.2, 2.4 + b * 0.15, 23, 0.5 + b * 0.25);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Draws a crisp full-DPI vector sailboat with delicate trailing wake dashes
 * (exact aesthetic from ref_sunset.png & ref_mid.png).
 */
function drawSmoothSailboat(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  scale: number,
  dir: 1 | -1,
  nightMix: number,
  time: number,
  phase: number
) {
  const mastH = 19 * scale;
  const hullW = 9.5 * scale;
  const heel = Math.sin(time * 1.45 + phase) * 0.04;

  ctx.save();

  // Delicate dotted horizontal trailing wake line behind boat (exact detail from ref_sunset.png!)
  ctx.save();
  ctx.strokeStyle =
    nightMix < 0.5 ? "rgba(255, 196, 174, 0.22)" : "rgba(195, 210, 255, 0.24)";
  ctx.lineWidth = Math.max(0.75, 0.9 * scale);
  ctx.setLineDash([2.2, 4.2]);
  ctx.beginPath();
  ctx.moveTo(bx - dir * (hullW * 0.9), by + 0.5);
  ctx.lineTo(bx - dir * (78 * scale), by + 0.5);
  ctx.stroke();
  ctx.restore();

  // Subtle broken water reflection directly below hull
  ctx.save();
  const refAlpha = nightMix < 0.5 ? 0.24 : 0.28;
  ctx.fillStyle =
    nightMix < 0.5
      ? `rgba(255, 224, 208, ${refAlpha})`
      : `rgba(220, 232, 255, ${refAlpha})`;
  for (let r = 1; r <= 5; r++) {
    const ry = by + 2 + r * 2.2 * scale;
    const rw = Math.max(1.2, (1 - r / 6.5) * hullW * 0.85);
    const rx = bx + Math.sin(time * 3.1 + r * 1.7 + phase) * 1.6;
    ctx.fillRect(rx - rw * 0.5, ry, rw, 1.1);
  }
  ctx.restore();

  ctx.translate(bx, by);
  ctx.rotate(heel);

  const mainSailFill =
    nightMix < 0.5 ? "rgba(255, 240, 234, 0.95)" : "rgba(244, 247, 255, 0.96)";
  const jibSailFill =
    nightMix < 0.5 ? "rgba(232, 186, 178, 0.86)" : "rgba(186, 198, 232, 0.86)";
  const hullFill =
    nightMix < 0.5 ? "rgba(42, 18, 24, 0.95)" : "rgba(24, 28, 52, 0.95)";
  const hullRim =
    nightMix < 0.5 ? "rgba(255, 206, 188, 0.7)" : "rgba(210, 222, 255, 0.72)";

  // Main sail (curved crisp triangular sloop sail)
  ctx.fillStyle = mainSailFill;
  ctx.beginPath();
  ctx.moveTo(0, -mastH);
  ctx.quadraticCurveTo(4.2 * scale * dir, -mastH * 0.45, 7.6 * scale * dir, -2.4 * scale);
  ctx.lineTo(0, -2.2 * scale);
  ctx.closePath();
  ctx.fill();

  // Secondary jib sail
  ctx.fillStyle = jibSailFill;
  ctx.beginPath();
  ctx.moveTo(-0.8 * scale * dir, -mastH * 0.82);
  ctx.quadraticCurveTo(-3.2 * scale * dir, -mastH * 0.38, -5.6 * scale * dir, -2.5 * scale);
  ctx.lineTo(-0.8 * scale * dir, -2.3 * scale);
  ctx.closePath();
  ctx.fill();

  // Thin crisp mast
  ctx.strokeStyle = mainSailFill;
  ctx.lineWidth = Math.max(0.7, 0.85 * scale);
  ctx.beginPath();
  ctx.moveTo(0, -mastH);
  ctx.lineTo(0, -0.5 * scale);
  ctx.stroke();

  // Sleek boat hull
  ctx.fillStyle = hullFill;
  ctx.beginPath();
  ctx.moveTo(-hullW, -0.8 * scale);
  ctx.lineTo(hullW, -0.8 * scale);
  ctx.lineTo(hullW * 0.74, 1.5 * scale);
  ctx.lineTo(-hullW * 0.74, 1.5 * scale);
  ctx.closePath();
  ctx.fill();

  // Crisp sunlit/moonlit deck highlight line
  ctx.strokeStyle = hullRim;
  ctx.lineWidth = Math.max(0.7, 0.9 * scale);
  ctx.beginPath();
  ctx.moveTo(-hullW * 0.95, -0.9 * scale);
  ctx.lineTo(hullW * 0.95, -0.9 * scale);
  ctx.stroke();

  ctx.restore();
}

export default function OceanCanvas({
  theme,
  paused = false,
  interactive = true,
  onThemeChange,
}: OceanCanvasProps) {
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const spriteCanvasRef = useRef<HTMLCanvasElement>(null);
  const targetThemeRef = useRef<number>(theme === "night" ? 1 : 0);
  const pausedRef = useRef<boolean>(paused);
  const interactiveRef = useRef<boolean>(interactive);
  const onThemeChangeRef = useRef(onThemeChange);

  useEffect(() => {
    targetThemeRef.current = theme === "night" ? 1 : 0;
  }, [theme]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

  useEffect(() => {
    onThemeChangeRef.current = onThemeChange;
  }, [onThemeChange]);

  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const spriteCanvas = spriteCanvasRef.current;
    if (!glCanvas || !spriteCanvas) return;

    const spriteCtx = spriteCanvas.getContext("2d");
    if (!spriteCtx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Initialize WebGL for full-resolution sky/clouds/ocean shader
    const gl = glCanvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });

    let program: WebGLProgram | null = null;
    let uResLoc: WebGLUniformLocation | null = null;
    let uTimeLoc: WebGLUniformLocation | null = null;
    let uNightLoc: WebGLUniformLocation | null = null;
    let uOrbLoc: WebGLUniformLocation | null = null;
    let quadBuf: WebGLBuffer | null = null;

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      if (vs && fs) {
        program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            console.error("Ocean program link error:", gl.getProgramInfoLog(program));
            gl.deleteProgram(program);
            program = null;
          }
        }
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      }

      if (program) {
        gl.useProgram(program);
        quadBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );
        const aPos = gl.getAttribLocation(program, "a_pos");
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        uResLoc = gl.getUniformLocation(program, "u_res");
        uTimeLoc = gl.getUniformLocation(program, "u_time");
        uNightLoc = gl.getUniformLocation(program, "u_night");
        uOrbLoc = gl.getUniformLocation(program, "u_orb");
      }
    }

    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      // WebGL canvas runs crisp full-res (capped at 1.5x DPR for silky 60fps on 4K displays)
      const glDpr = Math.min(dpr, 1.5);
      glCanvas.width = Math.max(1, Math.floor(vw * glDpr));
      glCanvas.height = Math.max(1, Math.floor(vh * glDpr));
      glCanvas.style.width = `${vw}px`;
      glCanvas.style.height = `${vh}px`;
      if (gl) {
        gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      }

      // Vector sprite canvas runs at full native HiDPI
      spriteCanvas.width = Math.max(1, Math.floor(vw * dpr));
      spriteCanvas.height = Math.max(1, Math.floor(vh * dpr));
      spriteCanvas.style.width = `${vw}px`;
      spriteCanvas.style.height = `${vh}px`;
      spriteCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    // 3 sleek right-side sailboats matching ref_sunset.png & ref_mid.png composition
    const boats: Sailboat[] = [
      { nx: 0.755, depth: 0.16, speed: 0.0024, dir: 1, bobPhase: 0.4, scale: 0.72 },
      { nx: 0.682, depth: 0.30, speed: 0.0031, dir: 1, bobPhase: 1.9, scale: 0.94 },
      { nx: 0.635, depth: 0.48, speed: 0.0028, dir: 1, bobPhase: 3.4, scale: 1.15 },
    ];

    // Smooth dolphin choreography (solo + occasional twin synchronized leaps like ref_mid.png!)
    const dolphins: DolphinUnit[] = [];
    const ripples: WaterRipple[] = [];
    const sprays: SprayDrop[] = [];
    let nextPodTimer = 1.6;

    const spawnDolphinPod = () => {
      const isPair = Math.random() > 0.45;
      const baseStartX = 0.14 + Math.random() * 0.24;
      const baseDepth = 0.22 + Math.random() * 0.38;
      const dir: 1 | -1 = Math.random() > 0.3 ? 1 : -1;
      const dur = 1.18 + Math.random() * 0.22;

      dolphins.push({
        active: true,
        startX: baseStartX,
        depth: baseDepth,
        dir,
        progress: 0,
        duration: dur,
        arcWidth: 0.072 + baseDepth * 0.035,
        arcHeight: 0.056 + baseDepth * 0.03,
        delay: 0,
        splashedOut: false,
        splashedIn: false,
      });

      if (isPair) {
        dolphins.push({
          active: true,
          startX: clamp(baseStartX + (dir === 1 ? -0.045 : 0.045), 0.08, 0.44),
          depth: clamp(baseDepth + 0.06, 0.16, 0.68),
          dir,
          progress: 0,
          duration: dur * 1.03,
          arcWidth: 0.072 + baseDepth * 0.035,
          arcHeight: 0.054 + baseDepth * 0.028,
          delay: 0.22,
          splashedOut: false,
          splashedIn: false,
        });
      }
    };

    const spawnWaterImpact = (x: number, y: number, depth: number, dropCount: number) => {
      ripples.push({
        x,
        y,
        depth,
        age: 0,
        maxAge: 1.35,
      });
      for (let i = 0; i < dropCount; i++) {
        const ang = -Math.PI * (0.18 + Math.random() * 0.64);
        const spd = 28 + Math.random() * 52;
        sprays.push({
          x: x + (Math.random() - 0.5) * 8,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          age: 0,
          maxAge: 0.36 + Math.random() * 0.34,
          size: 0.9 + Math.random() * 1.35,
        });
      }
    };

    let currentNight = targetThemeRef.current;
    let time = 0;
    let lastTs = performance.now();
    let rafId = 0;

    // Arc-locked draggable Moon / Sun state (works with mouse press-and-drag & mobile touch press-and-drag)
    let isDraggingOrb = false;
    let dragPointerId: number | null = null;
    let dragTargetT = currentNight;
    let liveOrbX = 0;
    let liveOrbY = 0;
    let liveOrbR = 54;

    const isInteractiveUiTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      return Boolean(
        target.closest(
          "button, input, textarea, a, form, [data-chat-scroll='true'], [role='radiogroup']"
        )
      );
    };

    const isHitOnOrb = (clientX: number, clientY: number): boolean => {
      const hitR = Math.max(liveOrbR * 1.48, 56);
      return Math.hypot(clientX - liveOrbX, clientY - liveOrbY) <= hitR;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!interactiveRef.current || pausedRef.current) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (isInteractiveUiTarget(e.target)) return;
      if (!isHitOnOrb(e.clientX, e.clientY)) return;

      isDraggingOrb = true;
      dragPointerId = e.pointerId;
      dragTargetT = projectPointerToArc(e.clientX, e.clientY, vw, vh);
      document.documentElement.dataset.draggingOrb = "true";
      document.body.style.cursor = "grabbing";
      if (e.cancelable) e.preventDefault();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!interactiveRef.current || pausedRef.current) {
        if (!isDraggingOrb && document.body.style.cursor === "grab") {
          document.body.style.cursor = "";
        }
        return;
      }

      if (isDraggingOrb) {
        if (dragPointerId !== null && e.pointerId !== dragPointerId) return;
        dragTargetT = projectPointerToArc(e.clientX, e.clientY, vw, vh);
        if (e.cancelable) e.preventDefault();
        return;
      }

      if (e.pointerType === "mouse") {
        if (!isInteractiveUiTarget(e.target) && isHitOnOrb(e.clientX, e.clientY)) {
          document.body.style.cursor = "grab";
        } else if (document.body.style.cursor === "grab") {
          document.body.style.cursor = "";
        }
      }
    };

    const finishOrbDrag = (e?: PointerEvent) => {
      if (!isDraggingOrb) return;
      if (e && dragPointerId !== null && e.pointerId !== dragPointerId) return;
      isDraggingOrb = false;
      dragPointerId = null;
      delete document.documentElement.dataset.draggingOrb;
      document.body.style.cursor = "";

      const snappedTheme: ThemeMode = currentNight >= 0.5 ? "night" : "sunset";
      targetThemeRef.current = snappedTheme === "night" ? 1 : 0;
      onThemeChangeRef.current?.(snappedTheme);
    };

    // Prevent mobile touch scrolling/pull-to-refresh while dragging the Moon/Sun along its arc
    const onTouchMoveGuard = (e: TouchEvent) => {
      if (isDraggingOrb && e.cancelable) {
        e.preventDefault();
      }
    };

    window.addEventListener("pointerdown", onPointerDown, { passive: false });
    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", finishOrbDrag);
    window.addEventListener("pointercancel", finishOrbDrag);
    window.addEventListener("touchmove", onTouchMoveGuard, { passive: false });

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);

      if (pausedRef.current || document.hidden) {
        lastTs = now;
        return;
      }

      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      if (!prefersReducedMotion) {
        time += dt;
      }

      // When dragging Moon/Sun, scrub smoothly along the exact curved arc; otherwise morph Sunset <-> Night
      if (isDraggingOrb) {
        const follow = 1 - Math.exp(-dt * 18);
        currentNight += (dragTargetT - currentNight) * follow;
      } else {
        const target = targetThemeRef.current;
        const diff = target - currentNight;
        if (Math.abs(diff) > 0.0004) {
          currentNight += Math.sign(diff) * Math.min(Math.abs(diff), dt * 0.82);
        } else {
          currentNight = target;
        }
      }
      const nightMix = isDraggingOrb ? clamp(currentNight, 0, 1) : easeInOutCubic(currentNight);

      // Celestial trajectory synced between WebGL shader & vector disc layer (strictly locked to curved arc!)
      const [orbNx, orbNy] = evalOrbArc(nightMix, vw);

      // ---------- PASS 1: FULL-RES WEBGL SKY, CLOUDS, MOON RADIANCE & OCEAN ----------
      if (gl && program) {
        gl.useProgram(program);
        gl.uniform2f(uResLoc, glCanvas.width, glCanvas.height);
        gl.uniform1f(uTimeLoc, time);
        gl.uniform1f(uNightLoc, nightMix);
        gl.uniform2f(uOrbLoc, orbNx, orbNy);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      // ---------- PASS 2: FULL-HIDPI VECTOR OVERLAY ----------
      spriteCtx.clearRect(0, 0, vw, vh);

      const horizonY = vh * HORIZON;
      const waterH = vh - horizonY;
      const orbX = orbNx * vw;
      const orbY = orbNy * vh;
      const orbR = Math.max(
        vw < 640 ? 34 : 44,
        Math.min(vw, vh) * lerp(0.068, 0.078, nightMix)
      );
      liveOrbX = orbX;
      liveOrbY = orbY;
      liveOrbR = orbR;

      // ---- 2A. Ultra-smooth anti-aliased Sun / Moon Disc (clipped cleanly at horizon) ----
      spriteCtx.save();
      spriteCtx.beginPath();
      spriteCtx.rect(0, 0, vw, horizonY + 0.5);
      spriteCtx.clip();

      // Soft outer bloom around the Moon / Sun disc itself
      const bloomRad = orbR * lerp(2.2, 2.85, nightMix);
      const bloomGrad = spriteCtx.createRadialGradient(
        orbX,
        orbY,
        orbR * 0.72,
        orbX,
        orbY,
        bloomRad
      );
      if (nightMix < 0.5) {
        const sVis = 1 - nightMix * 2;
        bloomGrad.addColorStop(0, `rgba(246, 166, 114, ${0.32 * sVis})`);
        bloomGrad.addColorStop(0.5, `rgba(218, 92, 54, ${0.12 * sVis})`);
        bloomGrad.addColorStop(1, "rgba(218, 92, 54, 0)");
      } else {
        const mVis = (nightMix - 0.5) * 2;
        bloomGrad.addColorStop(0, `rgba(225, 232, 255, ${0.42 * mVis})`);
        bloomGrad.addColorStop(0.45, `rgba(148, 164, 236, ${0.18 * mVis})`);
        bloomGrad.addColorStop(1, "rgba(110, 128, 220, 0)");
      }
      spriteCtx.fillStyle = bloomGrad;
      spriteCtx.beginPath();
      spriteCtx.arc(orbX, orbY, bloomRad, 0, Math.PI * 2);
      spriteCtx.fill();

      // Main celestial disc
      spriteCtx.save();
      spriteCtx.beginPath();
      spriteCtx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
      spriteCtx.clip();

      const discGrad = spriteCtx.createRadialGradient(
        orbX - orbR * 0.25,
        orbY - orbR * 0.28,
        orbR * 0.1,
        orbX,
        orbY,
        orbR * 1.05
      );
      const rTop = Math.round(lerp(228, 252, nightMix));
      const gTop = Math.round(lerp(174, 253, nightMix));
      const bTop = Math.round(lerp(144, 255, nightMix));
      const rBot = Math.round(lerp(198, 212, nightMix));
      const gBot = Math.round(lerp(116, 218, nightMix));
      const bBot = Math.round(lerp(92, 240, nightMix));
      discGrad.addColorStop(0, `rgb(${rTop}, ${gTop}, ${bTop})`);
      discGrad.addColorStop(0.72, `rgb(${Math.round(lerp(rTop, rBot, 0.5))}, ${Math.round(lerp(gTop, gBot, 0.5))}, ${Math.round(lerp(bTop, bBot, 0.5))})`);
      discGrad.addColorStop(1, `rgb(${rBot}, ${gBot}, ${bBot})`);

      spriteCtx.fillStyle = discGrad;
      spriteCtx.fillRect(orbX - orbR - 2, orbY - orbR - 2, orbR * 2 + 4, orbR * 2 + 4);

      // Subtle atmospheric horizontal slits on Sunset Sun (exact 4 crisp bands from ref_sunset.png!)
      const slitAlpha = 1 - smoothstep(0.06, 0.46, nightMix);
      if (slitAlpha > 0.01) {
        spriteCtx.fillStyle = `rgba(136, 44, 26, ${0.72 * slitAlpha})`;
        const slitOffsets = [
          { yFrac: -0.52, hFrac: 0.038 },
          { yFrac: -0.34, hFrac: 0.052 },
          { yFrac: -0.17, hFrac: 0.065 },
          { yFrac: -0.03, hFrac: 0.072 },
        ];
        for (const s of slitOffsets) {
          spriteCtx.fillRect(
            orbX - orbR - 2,
            orbY + s.yFrac * orbR,
            orbR * 2 + 4,
            s.hFrac * orbR
          );
        }
      }

      spriteCtx.restore();
      spriteCtx.restore();

      // ---- 2B. Expanding Perspective Elliptical Ripple Rings (ref_sunset.png left) ----
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.age += dt;
        if (rp.age >= rp.maxAge) {
          ripples.splice(i, 1);
          continue;
        }
        const t = rp.age / rp.maxAge;
        const rx = lerp(5, 34 + rp.depth * 22, 1 - Math.pow(1 - t, 2.5));
        const ry = rx * (0.19 + rp.depth * 0.08);
        const alpha = (1 - t) * (1 - t) * 0.42;

        spriteCtx.save();
        spriteCtx.strokeStyle =
          nightMix < 0.5
            ? `rgba(255, 212, 192, ${alpha})`
            : `rgba(205, 222, 255, ${alpha})`;
        spriteCtx.lineWidth = 1;
        spriteCtx.beginPath();
        spriteCtx.ellipse(rp.x, rp.y, rx, ry, 0, 0, Math.PI * 2);
        spriteCtx.stroke();
        spriteCtx.restore();
      }

      // ---- 2C. Smooth Full-DPI Sailboats + Trailing Dotted Wakes ----
      for (let i = 0; i < boats.length; i++) {
        const boat = boats[i];
        if (!prefersReducedMotion) {
          boat.nx += boat.speed * boat.dir * dt;
          if (boat.nx > 1.08) boat.nx = -0.08;
          if (boat.nx < -0.08) boat.nx = 1.08;
        }

        const bx = boat.nx * vw;
        const bob = Math.sin(time * 1.85 + boat.bobPhase) * (1.2 + boat.depth * 1.5);
        const by = horizonY + boat.depth * waterH + bob;
        const scale = boat.scale * (0.68 + boat.depth * 0.52);

        drawSmoothSailboat(
          spriteCtx,
          bx,
          by,
          scale,
          boat.dir,
          nightMix,
          time,
          boat.bobPhase
        );
      }

      // ---- 2D. Fluid Vector Dolphins (Solo & Twin Synchronized Leaps) ----
      if (!prefersReducedMotion) {
        nextPodTimer -= dt;
        if (nextPodTimer <= 0 && dolphins.length < 3) {
          spawnDolphinPod();
          nextPodTimer = 3.6 + Math.random() * 3.8;
        }

        for (let i = dolphins.length - 1; i >= 0; i--) {
          const d = dolphins[i];
          if (d.delay > 0) {
            d.delay -= dt;
            continue;
          }

          d.progress += dt / d.duration;
          const p = clamp(d.progress, 0, 1);
          const waterY = horizonY + d.depth * waterH;

          const curX = (d.startX + p * d.arcWidth * d.dir) * vw;
          const arcH = d.arcHeight * vh;
          const curY = waterY - Math.sin(p * Math.PI) * arcH + 5;

          const dxDt = d.arcWidth * d.dir * vw;
          const dyDt = -Math.cos(p * Math.PI) * Math.PI * arcH;

          if (!d.splashedOut && p >= 0.03) {
            d.splashedOut = true;
            spawnWaterImpact(curX, waterY, d.depth, 7);
          }

          if (!d.splashedIn && p >= 0.92) {
            d.splashedIn = true;
            spawnWaterImpact(curX, waterY, d.depth, 9);
          }

          const dScale = (0.72 + d.depth * 0.45) * clamp(vw / 1280, 0.72, 1.15);
          const forwardAngle = Math.atan2(dyDt, Math.abs(dxDt));
          drawSmoothDolphin(
            spriteCtx,
            vw,
            curX,
            curY,
            waterY,
            forwardAngle,
            dScale,
            d.dir === -1,
            nightMix,
            Math.sin(p * Math.PI)
          );

          if (d.progress >= 1.06) {
            dolphins.splice(i, 1);
          }
        }
      }

      // ---- 2E. Delicate Water Spray Droplets ----
      for (let i = sprays.length - 1; i >= 0; i--) {
        const sp = sprays[i];
        sp.age += dt;
        if (sp.age >= sp.maxAge) {
          sprays.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 155 * dt;
        const alpha = (1 - sp.age / sp.maxAge) * 0.85;
        spriteCtx.fillStyle =
          nightMix < 0.5
            ? `rgba(255, 224, 210, ${alpha})`
            : `rgba(225, 236, 255, ${alpha})`;
        spriteCtx.beginPath();
        spriteCtx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        spriteCtx.fill();
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", finishOrbDrag);
      window.removeEventListener("pointercancel", finishOrbDrag);
      window.removeEventListener("touchmove", onTouchMoveGuard);
      delete document.documentElement.dataset.draggingOrb;
      document.body.style.cursor = "";
      if (gl) {
        if (quadBuf) gl.deleteBuffer(quadBuf);
        if (program) gl.deleteProgram(program);
      }
    };
  }, []);

  return (
    <>
      <canvas
        ref={glCanvasRef}
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none select-none z-0"
      />
      <canvas
        ref={spriteCanvasRef}
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none select-none z-[1]"
      />
    </>
  );
}
