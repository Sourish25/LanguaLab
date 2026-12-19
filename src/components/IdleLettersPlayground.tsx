import { useEffect, useRef, useState } from 'react';
import { playSound } from '../domain/soundFx';
import { BrandSealIcon, PracticeAgainIcon } from './Icons';

export interface FloatingLetterBody {
  char: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotZ: number;
  vRot: number;
  mass: number;
  tone: 'neutral' | 'lime' | 'orange';
  flash: number;
}

export interface IdleLettersPlaygroundProps {
  studentLabel?: string;
  onReturnToLogin: () => void;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const TONES: ReadonlyArray<'neutral' | 'lime' | 'orange'> = ['neutral', 'lime', 'orange'];
const MAX_SPEED = 680;
const WALL_RESTITUTION = 0.88;
const COLLISION_RESTITUTION = 0.92;
const MIN_DRIFT_SPEED = 32;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function createInitialLetterBodies(
  width: number,
  height: number,
): FloatingLetterBody[] {
  const safeW = Math.max(360, width);
  const safeH = Math.max(360, height);
  const cols = safeW < 640 ? 5 : 7;
  const rows = Math.ceil(ALPHABET.length / cols);
  const padX = Math.min(64, safeW * 0.08);
  const padY = Math.min(84, safeH * 0.14);
  const cellW = (safeW - padX * 2) / cols;
  const cellH = (safeH - padY * 2) / rows;
  const baseRadius = clamp(Math.min(safeW, safeH) * 0.044, 24, 42);

  return ALPHABET.map((char, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const tone = TONES[idx % 5 === 0 ? 1 : idx % 7 === 0 ? 2 : 0];
    const sizeFactor = 0.86 + ((idx * 17) % 10) * 0.032;
    const radius = Math.round(baseRadius * sizeFactor);
    const jitterX = (((idx * 37) % 100) / 100 - 0.5) * cellW * 0.42;
    const jitterY = (((idx * 53) % 100) / 100 - 0.5) * cellH * 0.42;
    const x = clamp(padX + (col + 0.5) * cellW + jitterX, radius + 4, safeW - radius - 4);
    const y = clamp(padY + (row + 0.5) * cellH + jitterY, radius + 4, safeH - radius - 4);
    const angle = ((idx * 137.5) * Math.PI) / 180;
    const speed = 52 + ((idx * 29) % 58);

    return {
      char,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      rotZ: (((idx * 23) % 36) - 18),
      vRot: (((idx * 11) % 24) - 12),
      mass: radius * radius,
      tone,
      flash: 0,
    };
  });
}

/**
 * Advances floating letter bodies by `dt` seconds with wall bounces,
 * soft speed regulation, and elastic circle-circle collisions.
 */
export function stepLetterBodies(
  bodies: FloatingLetterBody[],
  width: number,
  height: number,
  dt: number,
  draggedIndex: number | null = null,
): number {
  const safeDt = clamp(dt, 0, 0.05);
  let collisionCount = 0;

  for (let i = 0; i < bodies.length; i += 1) {
    const b = bodies[i];
    if (b.flash > 0) {
      b.flash = Math.max(0, b.flash - safeDt * 2.8);
    }

    if (i === draggedIndex) {
      b.x = clamp(b.x, b.radius, Math.max(b.radius, width - b.radius));
      b.y = clamp(b.y, b.radius, Math.max(b.radius, height - b.radius));
      continue;
    }

    b.x += b.vx * safeDt;
    b.y += b.vy * safeDt;
    b.rotZ += b.vRot * safeDt;

    // Gentle drag on high throws while preserving ambient zero-G drift.
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > MAX_SPEED) {
      const ratio = MAX_SPEED / speed;
      b.vx *= ratio;
      b.vy *= ratio;
    } else if (speed > 130) {
      const damping = Math.pow(0.72, safeDt);
      b.vx *= damping;
      b.vy *= damping;
    } else if (speed < MIN_DRIFT_SPEED) {
      if (speed > 0.001) {
        const boost = 1 + (0.6 * safeDt);
        b.vx *= boost;
        b.vy *= boost;
      } else {
        b.vx = MIN_DRIFT_SPEED * Math.cos(i);
        b.vy = MIN_DRIFT_SPEED * Math.sin(i);
      }
    }

    if (b.vRot > 45 || b.vRot < -45) {
      b.vRot *= Math.pow(0.65, safeDt);
    }

    // Wall collisions
    if (b.x - b.radius < 0) {
      b.x = b.radius;
      b.vx = Math.abs(b.vx) * WALL_RESTITUTION;
      b.vRot += b.vy * 0.04;
    } else if (b.x + b.radius > width) {
      b.x = Math.max(b.radius, width - b.radius);
      b.vx = -Math.abs(b.vx) * WALL_RESTITUTION;
      b.vRot -= b.vy * 0.04;
    }

    if (b.y - b.radius < 0) {
      b.y = b.radius;
      b.vy = Math.abs(b.vy) * WALL_RESTITUTION;
      b.vRot -= b.vx * 0.04;
    } else if (b.y + b.radius > height) {
      b.y = Math.max(b.radius, height - b.radius);
      b.vy = -Math.abs(b.vy) * WALL_RESTITUTION;
      b.vRot += b.vx * 0.04;
    }
  }

  // Pairwise elastic collisions with positional separation
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) {
      const a = bodies[i];
      const b = bodies[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.radius + b.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist) continue;

      const dist = Math.sqrt(distSq) || 0.001;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;

      const aDragged = i === draggedIndex;
      const bDragged = j === draggedIndex;
      const invMassA = aDragged ? 0 : 1 / a.mass;
      const invMassB = bDragged ? 0 : 1 / b.mass;
      const invMassSum = invMassA + invMassB;
      if (invMassSum === 0) continue;

      // Separate overlapping bodies proportionally to inverse mass
      const pushA = (overlap * invMassA) / invMassSum;
      const pushB = (overlap * invMassB) / invMassSum;
      a.x -= nx * pushA;
      a.y -= ny * pushA;
      b.x += nx * pushB;
      b.y += ny * pushB;

      // Relative velocity along collision normal
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;
      if (velAlongNormal > 0) continue;

      const impulse = (-(1 + COLLISION_RESTITUTION) * velAlongNormal) / invMassSum;
      if (!aDragged) {
        a.vx -= impulse * invMassA * nx;
        a.vy -= impulse * invMassA * ny;
      }
      if (!bDragged) {
        b.vx += impulse * invMassB * nx;
        b.vy += impulse * invMassB * ny;
      }

      // Tangential spin transfer on hit
      const tx = -ny;
      const ty = nx;
      const tangentVel = rvx * tx + rvy * ty;
      if (!aDragged) a.vRot += tangentVel * 0.08;
      if (!bDragged) b.vRot -= tangentVel * 0.08;

      a.flash = 1;
      b.flash = 1;
      collisionCount += 1;
    }
  }

  return collisionCount;
}

export function IdleLettersPlayground({
  studentLabel,
  onReturnToLogin,
}: IdleLettersPlaygroundProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const letterRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const bodiesRef = useRef<FloatingLetterBody[]>([]);
  const dragRef = useRef<{
    index: number;
    offsetX: number;
    offsetY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    pointerId: number;
  } | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const [grabbedIndex, setGrabbedIndex] = useState<number | null>(null);
  const [scatterBurst, setScatterBurst] = useState(false);
  const scatterTimerRef = useRef<number | null>(null);
  const [initialBodies] = useState<FloatingLetterBody[]>(() =>
    createInitialLetterBodies(
      typeof window !== 'undefined' ? window.innerWidth : 1200,
      typeof window !== 'undefined' ? window.innerHeight : 800,
    ),
  );

  bodiesRef.current = bodiesRef.current.length > 0 ? bodiesRef.current : initialBodies;

  const paintBodies = () => {
    const bodies = bodiesRef.current;
    for (let i = 0; i < bodies.length; i += 1) {
      const el = letterRefs.current[i];
      if (!el) continue;
      const b = bodies[i];
      const isGrabbed = dragRef.current?.index === i;
      const scale = isGrabbed ? 1.24 : 1 + b.flash * 0.14;
      const zLift = isGrabbed ? 84 : b.flash * 34;
      const rotX = clamp(-b.vy * 0.045, -18, 18);
      const rotY = clamp(b.vx * 0.045, -18, 18);
      el.style.transform = `translate3d(${(b.x - b.radius).toFixed(1)}px, ${(b.y - b.radius).toFixed(1)}px, ${zLift.toFixed(1)}px) rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg) rotateZ(${b.rotZ.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
      if (b.flash > 0.15) {
        el.setAttribute('data-colliding', 'true');
      } else {
        el.removeAttribute('data-colliding');
      }
      if (isGrabbed) {
        el.setAttribute('data-grabbed', 'true');
      } else {
        el.removeAttribute('data-grabbed');
      }
    }
  };

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    paintBodies();

    const tick = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      const rect = stage.getBoundingClientRect();
      const width = rect.width || window.innerWidth || 1200;
      const height = rect.height || window.innerHeight || 800;

      if (!prefersReduced || dragRef.current !== null) {
        stepLetterBodies(bodiesRef.current, width, height, dt, dragRef.current?.index ?? null);
      }
      paintBodies();
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);

    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const rect = stage.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      const now = performance.now();
      const elapsedSec = Math.max(0.008, (now - drag.lastTime) / 1000);
      const body = bodiesRef.current[drag.index];
      if (!body) return;

      const width = rect.width || window.innerWidth || 1200;
      const height = rect.height || window.innerHeight || 800;
      const nextX = clamp(px + drag.offsetX, body.radius, Math.max(body.radius, width - body.radius));
      const nextY = clamp(py + drag.offsetY, body.radius, Math.max(body.radius, height - body.radius));

      body.vx = clamp((nextX - drag.lastX) / elapsedSec, -MAX_SPEED, MAX_SPEED);
      body.vy = clamp((nextY - drag.lastY) / elapsedSec, -MAX_SPEED, MAX_SPEED);
      body.x = nextX;
      body.y = nextY;

      drag.lastX = nextX;
      drag.lastY = nextY;
      drag.lastTime = now;
      paintBodies();
    };

    const handlePointerUp = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      setGrabbedIndex(null);
      paintBodies();
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('blur', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('blur', handlePointerUp);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (scatterTimerRef.current !== null) {
        window.clearTimeout(scatterTimerRef.current);
        scatterTimerRef.current = null;
      }
      lastFrameRef.current = null;
    };
  }, []);

  const handleGrabStart = (index: number, event: React.PointerEvent<HTMLButtonElement>) => {
    const stage = stageRef.current;
    const body = bodiesRef.current[index];
    if (!stage || !body) return;
    event.preventDefault();

    const rect = stage.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;

    dragRef.current = {
      index,
      offsetX: body.x - px,
      offsetY: body.y - py,
      lastX: body.x,
      lastY: body.y,
      lastTime: performance.now(),
      pointerId: event.pointerId,
    };
    body.vx = 0;
    body.vy = 0;
    setGrabbedIndex(index);

    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture.
    }
    paintBodies();
  };

  const handleScatterLetters = () => {
    playSound('click');
    const stage = stageRef.current;
    const width = stage?.getBoundingClientRect().width || window.innerWidth || 1200;
    const height = stage?.getBoundingClientRect().height || window.innerHeight || 800;
    const centerX = width / 2;
    const centerY = height / 2;
    const current = bodiesRef.current;

    // Launch an energetic radial burst outward from the center with organic spin & glow.
    bodiesRef.current = current.map((b, idx) => {
      const dx = b.x - centerX;
      const dy = b.y - centerY;
      const dist = Math.hypot(dx, dy);
      const fallbackAngle = ((idx / current.length) * Math.PI * 2) + Math.random() * 0.35;
      const baseAngle = dist > 12 ? Math.atan2(dy, dx) : fallbackAngle;
      const jitteredAngle = baseAngle + (Math.random() - 0.5) * 0.55;
      const speed = 260 + Math.random() * 240;
      const ringDist = Math.min(width, height) * (0.28 + Math.random() * 0.16);
      const nextX = clamp(
        dist > 12 ? b.x : centerX + Math.cos(baseAngle) * ringDist,
        b.radius + 6,
        Math.max(b.radius + 6, width - b.radius - 6),
      );
      const nextY = clamp(
        dist > 12 ? b.y : centerY + Math.sin(baseAngle) * ringDist,
        b.radius + 6,
        Math.max(b.radius + 6, height - b.radius - 6),
      );
      return {
        ...b,
        x: nextX,
        y: nextY,
        vx: Math.cos(jitteredAngle) * speed,
        vy: Math.sin(jitteredAngle) * speed,
        vRot: (Math.random() > 0.5 ? 1 : -1) * (42 + Math.random() * 68),
        flash: 0.9,
      };
    });

    if (scatterTimerRef.current !== null) {
      window.clearTimeout(scatterTimerRef.current);
    }
    setScatterBurst(false);
    window.requestAnimationFrame(() => setScatterBurst(true));
    scatterTimerRef.current = window.setTimeout(() => {
      setScatterBurst(false);
      scatterTimerRef.current = null;
    }, 380);

    paintBodies();
  };

  return (
    <div
      className="idle-playground-shell"
      role="dialog"
      aria-modal="true"
      aria-labelledby="idle-session-heading"
      data-testid="idle-letters-playground"
    >
      <div
        ref={stageRef}
        className="idle-letters-stage"
        aria-label="Interactive floating letters playground"
      >
        {initialBodies.map((body, idx) => (
          <button
            key={body.char}
            type="button"
            ref={(node) => {
              letterRefs.current[idx] = node;
            }}
            className={`idle-letter-tile tone-${body.tone}${grabbedIndex === idx ? ' is-grabbed' : ''}`}
            aria-label={`Floating letter ${body.char}`}
            style={{
              width: `${body.radius * 2}px`,
              height: `${body.radius * 2}px`,
              fontSize: `${Math.round(body.radius * 2.15)}px`,
            }}
            onPointerDown={(e) => handleGrabStart(idx, e)}
          >
            {body.char}
          </button>
        ))}
      </div>

      <div className="idle-session-overlay">
        <div className="idle-session-card">
          <div className="row-wrap" style={{ justifyContent: 'center', gap: '10px', alignItems: 'center' }}>
            <span className="brand-disc">
              <BrandSealIcon size={26} variant="disc" />
            </span>
            <span className="status-tag status-tag-blocked">Idle Timeout</span>
          </div>
          <h1 id="idle-session-heading">Session Ended</h1>
          <p className="muted-copy" style={{ fontSize: '0.92rem', maxWidth: '42ch' }}>
            {studentLabel ? `${studentLabel}, you` : 'You'} were idle for 10 minutes, so your student session was terminated for security. Grab and toss the floating letters around, or sign in again when you are ready.
          </p>
          <div className="row-wrap" style={{ justifyContent: 'center', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                playSound('click');
                onReturnToLogin();
              }}
            >
              Sign In Again
            </button>
            <button
              type="button"
              className={`btn btn-secondary idle-scatter-btn${scatterBurst ? ' is-bursting' : ''}`}
              onClick={handleScatterLetters}
            >
              <PracticeAgainIcon size={15} />
              <span>Scatter Letters</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
