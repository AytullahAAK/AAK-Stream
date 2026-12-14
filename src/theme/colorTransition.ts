import {useEffect, useMemo, useRef, useState} from 'react';
import {AppState} from 'react-native';
import {isUIInteracting} from '../lib/performance/idleWork';
import type {AmbientAtmosphere} from './tokens';

let useSafeReducedMotion: () => boolean = () => false;
try {
  const reanimated = require('react-native-reanimated');
  if (typeof reanimated?.useReducedMotion === 'function') {
    useSafeReducedMotion = reanimated.useReducedMotion;
  }
} catch {}

const HEX6_RE = /^#([0-9a-f]{6})$/i;
const HEX8_RE = /^#([0-9a-f]{8})$/i;
const RGBA_RE =
  /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i;

type ParsedRgba = {r: number; g: number; b: number; a: number; isRgbFunc: boolean};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

const easeInOutCubic = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

export function parseColorRgba(color: string): ParsedRgba | null {
  const trimmed = String(color || '').trim();
  const h6 = HEX6_RE.exec(trimmed);
  if (h6) {
    const raw = h6[1];
    return {
      r: parseInt(raw.slice(0, 2), 16),
      g: parseInt(raw.slice(2, 4), 16),
      b: parseInt(raw.slice(4, 6), 16),
      a: 1,
      isRgbFunc: false,
    };
  }
  const h8 = HEX8_RE.exec(trimmed);
  if (h8) {
    const raw = h8[1];
    return {
      r: parseInt(raw.slice(0, 2), 16),
      g: parseInt(raw.slice(2, 4), 16),
      b: parseInt(raw.slice(4, 6), 16),
      a: parseInt(raw.slice(6, 8), 16) / 255,
      isRgbFunc: false,
    };
  }
  const rgba = RGBA_RE.exec(trimmed);
  if (rgba) {
    return {
      r: Number(rgba[1]),
      g: Number(rgba[2]),
      b: Number(rgba[3]),
      a: rgba[4] !== undefined ? clamp01(Number(rgba[4])) : 1,
      isRgbFunc: true,
    };
  }
  return null;
}

/** Linearly interpolates two hex or rgb/rgba color strings cleanly. */
export function lerpColor(from: string, to: string, t: number): string {
  const progress = clamp01(t);
  if (progress <= 0) return from;
  if (progress >= 1 || from === to) return to;
  const a = parseColorRgba(from);
  const b = parseColorRgba(to);
  if (!a || !b) return to;

  const r = clampByte(a.r + (b.r - a.r) * progress);
  const g = clampByte(a.g + (b.g - a.g) * progress);
  const bl = clampByte(a.b + (b.b - a.b) * progress);
  const alpha = a.a + (b.a - a.a) * progress;

  if (a.isRgbFunc || b.isRgbFunc || alpha < 0.999) {
    return `rgba(${r}, ${g}, ${bl}, ${Math.round(alpha * 1000) / 1000})`;
  }
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`.toUpperCase();
}

export function lerpGradientColors(
  from: readonly string[],
  to: readonly string[],
  t: number,
): string[] {
  const len = Math.max(from.length, to.length);
  const out: string[] = [];
  for (let i = 0; i < len; i += 1) {
    const a = from[Math.min(i, from.length - 1)] ?? to[i] ?? '#000000';
    const b = to[Math.min(i, to.length - 1)] ?? from[i] ?? '#000000';
    out.push(lerpColor(a, b, t));
  }
  return out;
}

export function lerpAtmosphere(
  from: AmbientAtmosphere,
  to: AmbientAtmosphere,
  t: number,
): AmbientAtmosphere {
  const progress = clamp01(t);
  if (progress <= 0) return from;
  if (progress >= 1) return to;
  return {
    base: lerpColor(from.base, to.base, progress),
    primaryGlow: lerpColor(from.primaryGlow, to.primaryGlow, progress),
    secondaryGlow: lerpColor(from.secondaryGlow, to.secondaryGlow, progress),
    accentGlow: lerpColor(from.accentGlow, to.accentGlow, progress),
  };
}

function palettesEqual<T extends Record<string, unknown>>(a: T, b: T): boolean {
  if (a === b) return true;
  const keys = Object.keys(b);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    if (a[k] !== b[k]) return false;
  }
  return true;
}

function lerpPaletteObject<T extends Record<string, unknown>>(
  from: T,
  to: T,
  easedProgress: number,
): T {
  if (easedProgress <= 0) return from;
  if (easedProgress >= 1) return to;
  const result: Record<string, unknown> = {...to};
  for (const key of Object.keys(to)) {
    const startVal = from[key];
    const endVal = to[key];
    if (
      typeof startVal === 'string' &&
      typeof endVal === 'string' &&
      startVal !== endVal
    ) {
      result[key] = lerpColor(startVal, endVal, easedProgress);
    }
  }
  return result as T;
}

const isTestEnv = () =>
  typeof process !== 'undefined' && Boolean(process.env?.JEST_WORKER_ID);

const isDarkHexLuminance = (color: unknown): boolean => {
  const rgba = typeof color === 'string' ? parseColorRgba(color) : null;
  if (!rgba) return true;
  const luminance = (0.299 * rgba.r + 0.587 * rgba.g + 0.114 * rgba.b) / 255;
  return luminance < 0.5;
};

export type SmoothedPaletteOptions = {
  stepMs?: number;
  paused?: boolean;
  respectInteractions?: boolean;
};

/**
 * Smoothly interpolates theme/ambient palette colors over time whenever artwork
 * or accent colors shift within the same light/dark mode, while snapping
 * immediately across Light <-> Dark mode switches so text contrast never dims.
 */
export function useSmoothedPalette<T extends Record<string, unknown>>(
  targetPalette: T,
  durationMs = 1350,
  options?: SmoothedPaletteOptions,
): T {
  const reducedMotion = Boolean(useSafeReducedMotion());
  const stepMs = options?.stepMs ?? 56;
  const paused = Boolean(options?.paused);
  const respectInteractions = options?.respectInteractions ?? true;
  const [displayed, setDisplayed] = useState<T>(targetPalette);
  const displayedRef = useRef<T>(targetPalette);
  const fromRef = useRef<T>(targetPalette);
  const targetRef = useRef<T>(targetPalette);
  const mountedRef = useRef(false);

  const targetSignature = useMemo(
    () =>
      Object.keys(targetPalette)
        .sort()
        .map(k => `${k}:${String(targetPalette[k])}`)
        .join('|'),
    [targetPalette],
  );

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      fromRef.current = targetPalette;
      targetRef.current = targetPalette;
      displayedRef.current = targetPalette;
      setDisplayed(targetPalette);
      return;
    }

    if (palettesEqual(displayedRef.current, targetPalette)) {
      targetRef.current = targetPalette;
      return;
    }

    const modeFlipped =
      isDarkHexLuminance(displayedRef.current.background) !==
      isDarkHexLuminance(targetPalette.background);

    if (
      isTestEnv() ||
      durationMs <= 0 ||
      modeFlipped ||
      reducedMotion ||
      paused ||
      AppState?.currentState === 'background'
    ) {
      fromRef.current = targetPalette;
      targetRef.current = targetPalette;
      displayedRef.current = targetPalette;
      setDisplayed(targetPalette);
      return;
    }

    // Resume smoothly from the currently visible midpoint if interrupted.
    fromRef.current = displayedRef.current;
    targetRef.current = targetPalette;

    let rafId: number | null = null;
    const startTime = Date.now();
    let lastCommitTime = 0;

    const tick = () => {
      const now = Date.now();
      const rawT = clamp01((now - startTime) / durationMs);
      if (rawT >= 1) {
        if (respectInteractions && isUIInteracting()) {
          // Defer final palette broadcast briefly until active scroll settles.
          rafId = requestAnimationFrame(tick);
          return;
        }
        displayedRef.current = targetRef.current;
        setDisplayed(targetRef.current);
        rafId = null;
        return;
      }

      if (
        now - lastCommitTime >= stepMs &&
        (!respectInteractions || !isUIInteracting())
      ) {
        lastCommitTime = now;
        const nextPalette = lerpPaletteObject(
          fromRef.current,
          targetRef.current,
          easeInOutCubic(rawT),
        );
        displayedRef.current = nextPalette;
        setDisplayed(nextPalette);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
    // Depend on value signature so new object identities with matching colors
    // never cancel an in-flight transition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [durationMs, paused, reducedMotion, respectInteractions, stepMs, targetSignature]);

  return displayed;
}
