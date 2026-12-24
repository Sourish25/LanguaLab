import { useEffect, useRef, useState } from 'react';
import { playSound } from '../domain/soundFx';

type LetterTone = 'neutral' | 'lime' | 'orange';

interface LetterSpec {
  char: string;
  x: number;
  y: number;
  size: number;
  baseZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  tone: LetterTone;
  floatDelay: number;
  floatDuration: number;
  floatAmp: number;
  opacity: number;
}

// Hand-balanced layout placing all 26 English letters around the login card
// so the field wraps naturally around the viewport without crowding the form.
const LETTER_SPECS: readonly LetterSpec[] = [
  // Left field
  { char: 'A', x: 7, y: 20, size: 7.2, baseZ: -20, rotX: 14, rotY: 22, rotZ: -12, tone: 'lime', floatDelay: 0.0, floatDuration: 9.5, floatAmp: 9, opacity: 0.85 },
  { char: 'B', x: 18, y: 31, size: 4.8, baseZ: -80, rotX: -10, rotY: 18, rotZ: 9, tone: 'neutral', floatDelay: 1.4, floatDuration: 11.2, floatAmp: 7, opacity: 0.62 },
  { char: 'C', x: 9, y: 45, size: 5.8, baseZ: -40, rotX: 18, rotY: 26, rotZ: -6, tone: 'neutral', floatDelay: 2.3, floatDuration: 10.4, floatAmp: 10, opacity: 0.72 },
  { char: 'D', x: 24, y: 54, size: 4.2, baseZ: -110, rotX: -14, rotY: 12, rotZ: 14, tone: 'orange', floatDelay: 0.8, floatDuration: 12.1, floatAmp: 6, opacity: 0.56 },
  { char: 'E', x: 6, y: 71, size: 6.8, baseZ: -10, rotX: 12, rotY: 20, rotZ: -14, tone: 'neutral', floatDelay: 3.1, floatDuration: 9.8, floatAmp: 9, opacity: 0.78 },
  { char: 'F', x: 19, y: 81, size: 5.2, baseZ: -60, rotX: -16, rotY: 24, rotZ: 11, tone: 'lime', floatDelay: 1.9, floatDuration: 11.6, floatAmp: 8, opacity: 0.68 },
  { char: 'G', x: 28, y: 20, size: 4.5, baseZ: -95, rotX: 20, rotY: 14, rotZ: -8, tone: 'neutral', floatDelay: 4.0, floatDuration: 12.8, floatAmp: 7, opacity: 0.54 },
  { char: 'H', x: 15, y: 61, size: 4.0, baseZ: -120, rotX: 8, rotY: 22, rotZ: 6, tone: 'neutral', floatDelay: 2.7, floatDuration: 13.0, floatAmp: 6, opacity: 0.5 },
  { char: 'I', x: 27, y: 72, size: 4.4, baseZ: -105, rotX: -12, rotY: 16, rotZ: -10, tone: 'neutral', floatDelay: 0.5, floatDuration: 10.9, floatAmp: 7, opacity: 0.52 },
  { char: 'J', x: 4, y: 90, size: 4.7, baseZ: -65, rotX: 15, rotY: 19, rotZ: 15, tone: 'orange', floatDelay: 3.6, floatDuration: 11.4, floatAmp: 8, opacity: 0.6 },
  { char: 'K', x: 26, y: 39, size: 3.9, baseZ: -130, rotX: -18, rotY: 20, rotZ: -11, tone: 'neutral', floatDelay: 1.1, floatDuration: 12.5, floatAmp: 6, opacity: 0.46 },
  { char: 'L', x: 31, y: 89, size: 5.0, baseZ: -70, rotX: 10, rotY: 15, rotZ: -7, tone: 'neutral', floatDelay: 2.1, floatDuration: 10.1, floatAmp: 8, opacity: 0.6 },

  // Center-edge upper & lower accents (peeking above/below the card)
  { char: 'M', x: 41, y: 12, size: 4.9, baseZ: -85, rotX: 18, rotY: -12, rotZ: 8, tone: 'neutral', floatDelay: 1.6, floatDuration: 11.8, floatAmp: 7, opacity: 0.55 },
  { char: 'N', x: 56, y: 11, size: 4.6, baseZ: -95, rotX: 16, rotY: 10, rotZ: -10, tone: 'orange', floatDelay: 3.3, floatDuration: 12.2, floatAmp: 6, opacity: 0.54 },
  { char: 'O', x: 45, y: 92, size: 5.1, baseZ: -75, rotX: -18, rotY: 14, rotZ: 6, tone: 'lime', floatDelay: 0.4, floatDuration: 10.7, floatAmp: 7, opacity: 0.6 },
  { char: 'P', x: 60, y: 90, size: 4.6, baseZ: -90, rotX: -15, rotY: -18, rotZ: -9, tone: 'neutral', floatDelay: 2.9, floatDuration: 11.9, floatAmp: 6, opacity: 0.52 },

  // Right field
  { char: 'Q', x: 72, y: 20, size: 4.5, baseZ: -95, rotX: 16, rotY: -16, rotZ: 10, tone: 'neutral', floatDelay: 1.2, floatDuration: 12.4, floatAmp: 7, opacity: 0.54 },
  { char: 'R', x: 84, y: 18, size: 6.4, baseZ: -30, rotX: 12, rotY: -24, rotZ: 11, tone: 'orange', floatDelay: 2.5, floatDuration: 10.0, floatAmp: 9, opacity: 0.78 },
  { char: 'S', x: 93, y: 31, size: 7.0, baseZ: -15, rotX: -10, rotY: -22, rotZ: -13, tone: 'neutral', floatDelay: 0.7, floatDuration: 9.7, floatAmp: 10, opacity: 0.82 },
  { char: 'T', x: 76, y: 38, size: 4.1, baseZ: -125, rotX: 18, rotY: -14, rotZ: 7, tone: 'neutral', floatDelay: 3.8, floatDuration: 12.9, floatAmp: 6, opacity: 0.48 },
  { char: 'U', x: 87, y: 50, size: 5.7, baseZ: -45, rotX: -14, rotY: -25, rotZ: 12, tone: 'lime', floatDelay: 1.8, floatDuration: 10.5, floatAmp: 9, opacity: 0.74 },
  { char: 'V', x: 74, y: 59, size: 4.3, baseZ: -115, rotX: 14, rotY: -18, rotZ: -14, tone: 'neutral', floatDelay: 2.8, floatDuration: 11.7, floatAmp: 6, opacity: 0.52 },
  { char: 'W', x: 91, y: 69, size: 6.6, baseZ: -20, rotX: 12, rotY: -22, rotZ: 10, tone: 'neutral', floatDelay: 0.3, floatDuration: 9.6, floatAmp: 9, opacity: 0.78 },
  { char: 'X', x: 79, y: 79, size: 5.3, baseZ: -60, rotX: -16, rotY: -20, rotZ: -8, tone: 'orange', floatDelay: 3.5, floatDuration: 11.1, floatAmp: 8, opacity: 0.66 },
  { char: 'Y', x: 70, y: 89, size: 4.4, baseZ: -100, rotX: 10, rotY: -16, rotZ: 13, tone: 'neutral', floatDelay: 1.5, floatDuration: 12.3, floatAmp: 7, opacity: 0.54 },
  { char: 'Z', x: 93, y: 88, size: 5.9, baseZ: -35, rotX: -12, rotY: -24, rotZ: -11, tone: 'lime', floatDelay: 2.2, floatDuration: 10.3, floatAmp: 8, opacity: 0.76 },
];

// Full-viewport layout for signed-in workspace pages so the middle of the screen
// stays filled with balanced 3D depth instead of leaving a hollow center gap.
const WORKSPACE_LETTER_SPECS: readonly LetterSpec[] = [
  // Left column
  { char: 'A', x: 7, y: 20, size: 7.0, baseZ: -20, rotX: 14, rotY: 22, rotZ: -12, tone: 'lime', floatDelay: 0.0, floatDuration: 9.5, floatAmp: 9, opacity: 0.85 },
  { char: 'B', x: 17, y: 36, size: 4.9, baseZ: -80, rotX: -10, rotY: 18, rotZ: 9, tone: 'neutral', floatDelay: 1.4, floatDuration: 11.2, floatAmp: 7, opacity: 0.64 },
  { char: 'C', x: 9, y: 54, size: 5.8, baseZ: -40, rotX: 18, rotY: 26, rotZ: -6, tone: 'neutral', floatDelay: 2.3, floatDuration: 10.4, floatAmp: 10, opacity: 0.72 },
  { char: 'D', x: 22, y: 71, size: 4.6, baseZ: -95, rotX: -14, rotY: 12, rotZ: 14, tone: 'orange', floatDelay: 0.8, floatDuration: 12.1, floatAmp: 6, opacity: 0.62 },
  { char: 'E', x: 8, y: 86, size: 6.4, baseZ: -15, rotX: 12, rotY: 20, rotZ: -14, tone: 'neutral', floatDelay: 3.1, floatDuration: 9.8, floatAmp: 9, opacity: 0.78 },
  { char: 'F', x: 21, y: 16, size: 5.0, baseZ: -60, rotX: -16, rotY: 24, rotZ: 11, tone: 'lime', floatDelay: 1.9, floatDuration: 11.6, floatAmp: 8, opacity: 0.68 },

  // Mid-left
  { char: 'G', x: 33, y: 29, size: 5.2, baseZ: -75, rotX: 20, rotY: 14, rotZ: -8, tone: 'neutral', floatDelay: 4.0, floatDuration: 12.8, floatAmp: 7, opacity: 0.62 },
  { char: 'H', x: 40, y: 47, size: 4.8, baseZ: -85, rotX: 8, rotY: 22, rotZ: 6, tone: 'neutral', floatDelay: 2.7, floatDuration: 13.0, floatAmp: 7, opacity: 0.6 },
  { char: 'I', x: 31, y: 64, size: 5.1, baseZ: -65, rotX: -12, rotY: 16, rotZ: -10, tone: 'lime', floatDelay: 0.5, floatDuration: 10.9, floatAmp: 8, opacity: 0.66 },
  { char: 'J', x: 42, y: 78, size: 4.9, baseZ: -70, rotX: 15, rotY: 19, rotZ: 15, tone: 'orange', floatDelay: 3.6, floatDuration: 11.4, floatAmp: 8, opacity: 0.64 },
  { char: 'K', x: 35, y: 13, size: 4.4, baseZ: -110, rotX: -18, rotY: 20, rotZ: -11, tone: 'neutral', floatDelay: 1.1, floatDuration: 12.5, floatAmp: 6, opacity: 0.54 },
  { char: 'L', x: 30, y: 88, size: 5.2, baseZ: -70, rotX: 10, rotY: 15, rotZ: -7, tone: 'neutral', floatDelay: 2.1, floatDuration: 10.1, floatAmp: 8, opacity: 0.62 },

  // Center field (eliminates empty middle gap on workspace pages)
  { char: 'M', x: 49, y: 25, size: 5.4, baseZ: -70, rotX: 16, rotY: -12, rotZ: 8, tone: 'neutral', floatDelay: 1.6, floatDuration: 11.8, floatAmp: 8, opacity: 0.64 },
  { char: 'N', x: 54, y: 41, size: 5.1, baseZ: -65, rotX: 14, rotY: 10, rotZ: -10, tone: 'orange', floatDelay: 3.3, floatDuration: 12.2, floatAmp: 7, opacity: 0.66 },
  { char: 'O', x: 48, y: 59, size: 5.7, baseZ: -50, rotX: -16, rotY: 14, rotZ: 6, tone: 'lime', floatDelay: 0.4, floatDuration: 10.7, floatAmp: 9, opacity: 0.7 },
  { char: 'P', x: 55, y: 74, size: 5.0, baseZ: -75, rotX: -15, rotY: -18, rotZ: -9, tone: 'neutral', floatDelay: 2.9, floatDuration: 11.9, floatAmp: 7, opacity: 0.62 },
  { char: 'Q', x: 46, y: 89, size: 4.8, baseZ: -85, rotX: 16, rotY: -16, rotZ: 10, tone: 'neutral', floatDelay: 1.2, floatDuration: 12.4, floatAmp: 7, opacity: 0.58 },
  { char: 'R', x: 57, y: 13, size: 5.0, baseZ: -75, rotX: 12, rotY: -24, rotZ: 11, tone: 'orange', floatDelay: 2.5, floatDuration: 10.0, floatAmp: 8, opacity: 0.62 },

  // Mid-right
  { char: 'S', x: 67, y: 28, size: 5.6, baseZ: -55, rotX: -10, rotY: -22, rotZ: -13, tone: 'neutral', floatDelay: 0.7, floatDuration: 9.7, floatAmp: 9, opacity: 0.68 },
  { char: 'T', x: 64, y: 49, size: 4.8, baseZ: -85, rotX: 18, rotY: -14, rotZ: 7, tone: 'neutral', floatDelay: 3.8, floatDuration: 12.9, floatAmp: 7, opacity: 0.58 },
  { char: 'U', x: 71, y: 66, size: 5.5, baseZ: -45, rotX: -14, rotY: -25, rotZ: 12, tone: 'lime', floatDelay: 1.8, floatDuration: 10.5, floatAmp: 9, opacity: 0.72 },
  { char: 'V', x: 63, y: 82, size: 4.7, baseZ: -90, rotX: 14, rotY: -18, rotZ: -14, tone: 'neutral', floatDelay: 2.8, floatDuration: 11.7, floatAmp: 6, opacity: 0.58 },
  { char: 'W', x: 73, y: 15, size: 5.2, baseZ: -65, rotX: 12, rotY: -22, rotZ: 10, tone: 'neutral', floatDelay: 0.3, floatDuration: 9.6, floatAmp: 8, opacity: 0.66 },

  // Right column
  { char: 'X', x: 84, y: 34, size: 5.6, baseZ: -55, rotX: -16, rotY: -20, rotZ: -8, tone: 'orange', floatDelay: 3.5, floatDuration: 11.1, floatAmp: 8, opacity: 0.7 },
  { char: 'Y', x: 88, y: 58, size: 5.2, baseZ: -70, rotX: 10, rotY: -16, rotZ: 13, tone: 'neutral', floatDelay: 1.5, floatDuration: 12.3, floatAmp: 8, opacity: 0.66 },
  { char: 'Z', x: 93, y: 88, size: 5.9, baseZ: -35, rotX: -12, rotY: -24, rotZ: -11, tone: 'lime', floatDelay: 2.2, floatDuration: 10.3, floatAmp: 8, opacity: 0.76 },
];

const INFLUENCE_RADIUS_PX = 250;
const HOLD_CANCEL_DISTANCE_PX = 34;
const GRAB_MIN_RADIUS_PX = 64;
export const BACKGROUND_LETTER_HOLD_MS = 3000;

const BLOCKED_GRAB_SELECTOR = [
  'button',
  'a',
  'input',
  'select',
  'textarea',
  'summary',
  'label',
  'dialog',
  'iframe',
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[role="textbox"]',
  '.login-card',
  '.panel-card',
  '.home-notice-dock',
  '.home-notice-board',
  '.bento-card',
  '.assignment-card',
  '.mistake-card',
  '.question-stage',
  '.streak-stat-card',
  '.leaderboard-podium-card',
  '.assignments-empty-card',
  '.empty-state-box',
  '.top-header',
  '.login-topbar',
  '.workspace-rail',
  '.site-corner-btn',
  '.data-table-wrap',
  '.filter-toolbar',
  '.mcq-fieldset',
].join(', ');

function shouldIgnoreBackgroundGrab(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('.login-letter-slot')) return false;
  return Boolean(target.closest(BLOCKED_GRAB_SELECTOR));
}

interface HoldingVisualState {
  index: number;
  tone: LetterTone;
  clientX: number;
  clientY: number;
}

interface CarriedLetterState {
  index: number;
  char: string;
  tone: LetterTone;
  size: number;
  clientX: number;
  clientY: number;
}

function clampPct(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function smoothstep(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped * clamped * (3 - 2 * clamped);
}

export interface LoginLettersBackdropProps {
  variant?: 'login' | 'workspace';
  resetKey?: string;
}

export function LoginLettersBackdrop({
  variant = 'login',
  resetKey,
}: LoginLettersBackdropProps = {}) {
  const isWorkspace = variant === 'workspace';
  const specs = isWorkspace ? WORKSPACE_LETTER_SPECS : LETTER_SPECS;
  const layerRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const carriedGhostRef = useRef<HTMLSpanElement | null>(null);
  const positionsRef = useRef<Array<{ x: number; y: number }>>(
    specs.map((s) => ({ x: s.x, y: s.y })),
  );
  const rotationsRef = useRef<number[]>(specs.map((s) => s.rotZ));
  const nearSetRef = useRef<Set<number>>(new Set());
  const layerRectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef<number | null>(null);
  const holdRef = useRef<{
    index: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    timerId: number;
  } | null>(null);
  const pickedRef = useRef<{
    index: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const [carried, setCarried] = useState<CarriedLetterState | null>(null);
  const [holdingVisual, setHoldingVisual] = useState<HoldingVisualState | null>(null);
  const beginHoldRef = useRef<(idx: number, rawX: number, rawY: number) => void>(() => {});

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resetLetterAt = (i: number) => {
      const el = slotRefs.current[i];
      if (!el) return;
      el.style.setProperty('--lift-y', '0px');
      el.style.setProperty('--lift-z', '0px');
      el.style.setProperty('--lift-scale', '1');
      el.style.setProperty('--tilt-x', '0deg');
      el.style.setProperty('--tilt-y', '0deg');
      el.style.setProperty('--glow', '0');
      el.removeAttribute('data-near');
    };

    const resetLetters = () => {
      layer.style.setProperty('--stage-rx', '0deg');
      layer.style.setProperty('--stage-ry', '0deg');
      if (nearSetRef.current.size === 0) return;
      nearSetRef.current.forEach((i) => resetLetterAt(i));
      nearSetRef.current.clear();
    };

    const invalidateRect = () => {
      layerRectRef.current = null;
    };

    const getLayerRect = () => {
      if (!layerRectRef.current) {
        layerRectRef.current = layer.getBoundingClientRect();
      }
      return layerRectRef.current;
    };

    const applyFrame = () => {
      rafRef.current = null;
      if (prefersReduced) return;
      const pointer = pointerRef.current;
      if (!pointer.active) {
        resetLetters();
        return;
      }

      const rect = getLayerRect();
      const width = rect.width || window.innerWidth || 1;
      const height = rect.height || window.innerHeight || 1;

      const radius = Math.max(190, Math.min(INFLUENCE_RADIUS_PX, width * 0.24));
      const maxLiftY = isWorkspace ? -22 : -28;
      const maxLiftZ = isWorkspace ? 76 : 92;
      const maxScaleBoost = isWorkspace ? 0.13 : 0.16;

      for (let i = 0; i < specs.length; i++) {
        const el = slotRefs.current[i];
        if (!el) continue;
        const pos = positionsRef.current[i] ?? specs[i];
        const cx = rect.left + (pos.x / 100) * width;
        const cy = rect.top + (pos.y / 100) * height;
        const dx = pointer.x - cx;
        const dy = pointer.y - cy;
        const dist = Math.hypot(dx, dy);

        if (dist >= radius) {
          if (nearSetRef.current.has(i)) {
            resetLetterAt(i);
            nearSetRef.current.delete(i);
          }
          continue;
        }

        nearSetRef.current.add(i);
        const strength = smoothstep(1 - dist / radius);
        const liftY = maxLiftY * strength;
        const liftZ = maxLiftZ * strength;
        const liftScale = 1 + maxScaleBoost * strength;
        const tiltY = (dx / radius) * 26 * strength;
        const tiltX = (-dy / radius) * 24 * strength;

        el.style.setProperty('--lift-y', `${liftY.toFixed(1)}px`);
        el.style.setProperty('--lift-z', `${liftZ.toFixed(1)}px`);
        el.style.setProperty('--lift-scale', liftScale.toFixed(3));
        el.style.setProperty('--tilt-x', `${tiltX.toFixed(2)}deg`);
        el.style.setProperty('--tilt-y', `${tiltY.toFixed(2)}deg`);
        el.style.setProperty('--glow', strength.toFixed(3));
        if (strength > 0.12) {
          el.setAttribute('data-near', 'true');
        } else {
          el.removeAttribute('data-near');
        }
      }
    };

    const scheduleFrame = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(applyFrame);
    };

    const clearTextSelection = () => {
      try {
        window.getSelection()?.removeAllRanges();
      } catch {
        // ignore
      }
    };

    const setBodyDragging = (active: boolean) => {
      if (typeof document !== 'undefined') {
        document.body.classList.toggle('is-dragging-letter', active);
      }
    };

    const clearHold = () => {
      const hold = holdRef.current;
      if (!hold) return;
      window.clearTimeout(hold.timerId);
      slotRefs.current[hold.index]?.removeAttribute('data-holding');
      holdRef.current = null;
      setHoldingVisual(null);
      if (!pickedRef.current) setBodyDragging(false);
    };

    const releasePicked = () => {
      const picked = pickedRef.current;
      if (!picked) return;
      slotRefs.current[picked.index]?.removeAttribute('data-picked');
      pickedRef.current = null;
      setCarried(null);
      if (!holdRef.current) setBodyDragging(false);
      scheduleFrame();
    };

    beginHoldRef.current = (idx: number, rawX: number, rawY: number) => {
      if (pickedRef.current) return;
      if (holdRef.current && holdRef.current.index === idx) return;
      clearHold();

      const spec = specs[idx];
      const pos = positionsRef.current[idx] ?? spec;
      const rectInit = layer.getBoundingClientRect();
      const initW = rectInit.width || window.innerWidth || 1;
      const initH = rectInit.height || window.innerHeight || 1;
      const initCx = rectInit.left + (pos.x / 100) * initW;
      const initCy = rectInit.top + (pos.y / 100) * initH;
      const startX = Number.isFinite(rawX) ? rawX : initCx;
      const startY = Number.isFinite(rawY) ? rawY : initCy;

      slotRefs.current[idx]?.setAttribute('data-holding', 'true');
      setBodyDragging(true);
      clearTextSelection();
      setHoldingVisual({
        index: idx,
        tone: spec.tone,
        clientX: initCx,
        clientY: initCy,
      });

      const timerId = window.setTimeout(() => {
        const currentHold = holdRef.current;
        if (!currentHold || currentHold.index !== idx) return;
        holdRef.current = null;
        setHoldingVisual(null);

        const currentPos = positionsRef.current[idx] ?? spec;
        const rect = layer.getBoundingClientRect();
        const width = rect.width || window.innerWidth || 1;
        const height = rect.height || window.innerHeight || 1;
        const letterCx = rect.left + (currentPos.x / 100) * width;
        const letterCy = rect.top + (currentPos.y / 100) * height;

        slotRefs.current[idx]?.removeAttribute('data-holding');
        slotRefs.current[idx]?.setAttribute('data-picked', 'true');
        setBodyDragging(true);
        clearTextSelection();
        pickedRef.current = {
          index: idx,
          offsetX: letterCx - currentHold.lastX,
          offsetY: letterCy - currentHold.lastY,
        };
        playSound('select');
        setCarried({
          index: idx,
          char: spec.char,
          tone: spec.tone,
          size: spec.size,
          clientX: letterCx,
          clientY: letterCy,
        });
      }, BACKGROUND_LETTER_HOLD_MS);

      holdRef.current = {
        index: idx,
        startX,
        startY,
        lastX: startX,
        lastY: startY,
        timerId,
      };
    };

    const findNearestLetterIndex = (clientX: number, clientY: number): number => {
      const rect = layer.getBoundingClientRect();
      const width = rect.width || window.innerWidth || 1;
      const height = rect.height || window.innerHeight || 1;
      let bestIdx = -1;
      let bestDist = Infinity;

      for (let i = 0; i < specs.length; i += 1) {
        const spec = specs[i];
        const pos = positionsRef.current[i] ?? spec;
        const cx = rect.left + (pos.x / 100) * width;
        const cy = rect.top + (pos.y / 100) * height;
        const grabRadius = Math.max(GRAB_MIN_RADIUS_PX, spec.size * 12);
        const dist = Math.hypot(clientX - cx, clientY - cy);
        if (dist <= grabRadius && dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }

      return bestIdx;
    };

    const handleBackgroundPointerDown = (event: MouseEvent) => {
      if (event.button !== 0 && event.button !== undefined) return;
      if (holdRef.current || pickedRef.current) return;
      if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      if (shouldIgnoreBackgroundGrab(event.target)) return;

      const idx = findNearestLetterIndex(event.clientX, event.clientY);
      if (idx === -1) return;
      beginHoldRef.current(idx, event.clientX, event.clientY);
    };

    const movePickedTo = (clientX: number, clientY: number) => {
      const picked = pickedRef.current;
      if (!picked) return;
      const rect = layer.getBoundingClientRect();
      const width = rect.width || window.innerWidth || 1;
      const height = rect.height || window.innerHeight || 1;
      const nextX = clientX + picked.offsetX;
      const nextY = clientY + picked.offsetY;
      const pctX = clampPct(((nextX - rect.left) / width) * 100, 3, 97);
      const pctY = clampPct(((nextY - rect.top) / height) * 100, 5, 95);
      positionsRef.current[picked.index] = { x: pctX, y: pctY };

      const slot = slotRefs.current[picked.index];
      if (slot) {
        slot.style.left = `${pctX.toFixed(2)}%`;
        slot.style.top = `${pctY.toFixed(2)}%`;
      }
      if (carriedGhostRef.current) {
        carriedGhostRef.current.style.left = `${nextX.toFixed(1)}px`;
        carriedGhostRef.current.style.top = `${nextY.toFixed(1)}px`;
      }
    };

    const handlePointerMove = (event: MouseEvent) => {
      if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      pointerRef.current = {
        x: event.clientX,
        y: event.clientY,
        active: true,
      };

      const hold = holdRef.current;
      if (hold) {
        hold.lastX = event.clientX;
        hold.lastY = event.clientY;
        const drift = Math.hypot(event.clientX - hold.startX, event.clientY - hold.startY);
        if (drift > HOLD_CANCEL_DISTANCE_PX) {
          clearHold();
        }
      }

      if (pickedRef.current) {
        clearTextSelection();
        movePickedTo(event.clientX, event.clientY);
        return;
      }

      scheduleFrame();
    };

    const handlePointerUp = () => {
      clearHold();
      releasePicked();
    };

    const handlePointerLeave = () => {
      if (pickedRef.current) return;
      clearHold();
      pointerRef.current.active = false;
      scheduleFrame();
    };

    const handleWheel = (event: WheelEvent) => {
      const picked = pickedRef.current;
      if (!picked) return;
      event.preventDefault();
      const rawDelta = Math.abs(event.deltaY) > 0 ? event.deltaY : event.deltaX;
      // Smooth continuous 360° rotation (~12-15° per wheel notch, any angle in between)
      const stepDeg = Math.max(-15, Math.min(15, rawDelta * 0.15));
      const rawNext = (rotationsRef.current[picked.index] ?? specs[picked.index].rotZ) + stepDeg;
      const nextRot = ((rawNext % 360) + 360) % 360;
      rotationsRef.current[picked.index] = nextRot;

      const slot = slotRefs.current[picked.index];
      if (slot) {
        slot.style.setProperty('--base-rz', `${nextRot.toFixed(1)}deg`);
      }
      if (carriedGhostRef.current) {
        carriedGhostRef.current.style.transform = `translate(-50%, -50%) rotate(${nextRot.toFixed(1)}deg) scale(1.12)`;
      }
    };

    const handleSelectStart = (event: Event) => {
      if (holdRef.current || pickedRef.current) {
        event.preventDefault();
      }
    };

    const hasPointerEvents = typeof window.PointerEvent === 'function';
    window.addEventListener('pointerdown', handleBackgroundPointerDown);
    if (!hasPointerEvents) {
      window.addEventListener('mousedown', handleBackgroundPointerDown);
      window.addEventListener('mousemove', handlePointerMove, { passive: true });
      window.addEventListener('mouseup', handlePointerUp);
    }
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('blur', handlePointerUp);
    window.addEventListener('resize', invalidateRect, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    document.addEventListener('selectstart', handleSelectStart);

    return () => {
      clearHold();
      releasePicked();
      setBodyDragging(false);
      window.removeEventListener('pointerdown', handleBackgroundPointerDown);
      if (!hasPointerEvents) {
        window.removeEventListener('mousedown', handleBackgroundPointerDown);
        window.removeEventListener('mousemove', handlePointerMove);
        window.removeEventListener('mouseup', handlePointerUp);
      }
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('blur', handlePointerUp);
      window.removeEventListener('resize', invalidateRect);
      document.removeEventListener('mouseleave', handlePointerLeave);
      document.removeEventListener('selectstart', handleSelectStart);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isWorkspace, specs]);

  // Reset all moved/rotated background letters back to default whenever switching pages
  useEffect(() => {
    positionsRef.current = specs.map((s) => ({ x: s.x, y: s.y }));
    rotationsRef.current = specs.map((s) => s.rotZ);
    if (holdRef.current) {
      window.clearTimeout(holdRef.current.timerId);
      slotRefs.current[holdRef.current.index]?.removeAttribute('data-holding');
      holdRef.current = null;
      setHoldingVisual(null);
    }
    if (pickedRef.current) {
      slotRefs.current[pickedRef.current.index]?.removeAttribute('data-picked');
      pickedRef.current = null;
      setCarried(null);
    }
    if (typeof document !== 'undefined') {
      document.body.classList.remove('is-dragging-letter');
    }
    for (let i = 0; i < specs.length; i += 1) {
      const slot = slotRefs.current[i];
      if (!slot) continue;
      slot.style.left = `${specs[i].x}%`;
      slot.style.top = `${specs[i].y}%`;
      slot.style.setProperty('--base-rz', `${specs[i].rotZ}deg`);
      slot.style.setProperty('--lift-y', '0px');
      slot.style.setProperty('--lift-z', '0px');
      slot.style.setProperty('--lift-scale', '1');
      slot.style.setProperty('--tilt-x', '0deg');
      slot.style.setProperty('--tilt-y', '0deg');
      slot.style.setProperty('--glow', '0');
      slot.removeAttribute('data-near');
    }
  }, [resetKey, specs]);

  const handleLetterPointerDown = (
    idx: number,
    event: React.PointerEvent<HTMLSpanElement>,
  ) => {
    if (event.button !== 0 && event.button !== undefined) return;
    beginHoldRef.current(idx, event.clientX, event.clientY);
  };

  return (
    <>
      <div
        ref={layerRef}
        className={`login-letters-backdrop${isWorkspace ? ' is-workspace' : ''}`}
        aria-hidden="true"
        data-testid={isWorkspace ? 'site-letters-backdrop' : 'login-letters-backdrop'}
      >
        <div className="login-letters-stage">
          {specs.map((spec, idx) => (
            <span
              key={spec.char}
              ref={(node) => {
                slotRefs.current[idx] = node;
              }}
              className={`login-letter-slot tone-${spec.tone}`}
              onPointerDown={(e) => handleLetterPointerDown(idx, e)}
              style={
                {
                  left: `${spec.x}%`,
                  top: `${spec.y}%`,
                  '--letter-size': `${spec.size}rem`,
                  '--base-z': `${spec.baseZ}px`,
                  '--base-rx': `${spec.rotX}deg`,
                  '--base-ry': `${spec.rotY}deg`,
                  '--base-rz': `${spec.rotZ}deg`,
                  '--float-delay': `${-spec.floatDelay}s`,
                  '--float-duration': `${spec.floatDuration}s`,
                  '--float-amp': `${spec.floatAmp}px`,
                  '--base-opacity': `${spec.opacity}`,
                } as React.CSSProperties
              }
            >
              <span className="login-letter-float">
                <span className="login-letter-body">{spec.char}</span>
              </span>
            </span>
          ))}
        </div>
      </div>

      {holdingVisual && (
        <div
          aria-hidden="true"
          data-testid="letter-hold-ring"
          className={`letter-hold-ring-wrap tone-${holdingVisual.tone}`}
          style={{
            left: `${holdingVisual.clientX}px`,
            top: `${holdingVisual.clientY}px`,
          }}
        >
          <svg width="86" height="86" viewBox="0 0 86 86" className="letter-hold-ring-svg">
            <circle cx="43" cy="43" r="36" className="letter-hold-ring-track" />
            <circle cx="43" cy="43" r="36" className="letter-hold-ring-fill" />
          </svg>
        </div>
      )}

      {carried && (
        <span
          ref={carriedGhostRef}
          aria-hidden="true"
          data-testid="carried-letter"
          className={`carried-letter-ghost tone-${carried.tone}`}
          style={
            {
              left: `${carried.clientX}px`,
              top: `${carried.clientY}px`,
              '--letter-size': `${carried.size}rem`,
            } as React.CSSProperties
          }
        >
          {carried.char}
        </span>
      )}
    </>
  );
}
