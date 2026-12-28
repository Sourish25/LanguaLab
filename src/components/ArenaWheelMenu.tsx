import { useRef, useState } from 'react';
import { playSound } from '../domain/soundFx';
import { BattleIcon, SpinIcon, SpeakingIcon, TimerIcon, WritingIcon } from './Icons';

export type ArenaWheelModeId = 'duel' | 'blitz' | 'speaking' | 'commons';

interface ArenaWheelOption {
  id: ArenaWheelModeId;
  index: string;
  shortLabel: string;
  wheelLabel: string;
  title: string;
  eyebrow: string;
  summary: string;
  meta: string;
  cta: string;
  accent: 'lime' | 'orange';
}

const WHEEL_OPTIONS: readonly ArenaWheelOption[] = [
  {
    id: 'duel',
    index: '01',
    shortLabel: 'Duel',
    wheelLabel: '1V1 DUEL',
    title: '1v1 Skill Duel',
    eyebrow: '1v1 · 5 min max',
    summary: 'Head-to-head 5-MCQ matches across communication and life skills with optional Double Stakes.',
    meta: 'Power-ups · Live reactions · Double Stakes option',
    cta: 'Play 1v1 Duel',
    accent: 'lime',
  },
  {
    id: 'blitz',
    index: '02',
    shortLabel: 'Blitz',
    wheelLabel: 'BLITZ RUSH',
    title: 'Blitz Rush',
    eyebrow: '15s shot clock',
    summary: 'Rapid-fire 5-MCQ sprint with speed points. Reading gives 15 seconds to read first.',
    meta: '15s clock · 15s read · Speed bonus',
    cta: 'Enter Blitz Rush',
    accent: 'orange',
  },
  {
    id: 'speaking',
    index: '03',
    shortLabel: 'Speaking',
    wheelLabel: 'SPEAKING',
    title: 'Speaking Arcade',
    eyebrow: '4 voice games',
    summary: 'Speed Pronunciation tiles, paired Role Play booths, timed Debates, and team Group Discussions.',
    meta: 'Tiles · Role Play · Debates · GD',
    cta: 'Open Speaking Arcade',
    accent: 'lime',
  },
  {
    id: 'commons',
    index: '04',
    shortLabel: 'Commons',
    wheelLabel: 'COMMONS',
    title: 'Writing Commons',
    eyebrow: '7-day public feed',
    summary: 'Short public writing with likes, replies, shares, and views. Up to 3 posts per week.',
    meta: '3 posts/week · Auto-clears in 7 days',
    cta: 'Open Writing Commons',
    accent: 'orange',
  },
] as const;

const OUTER_R = 148;
const INNER_R = 54;
const LABEL_R = 104;

function polar(radius: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return {
    x: Number((radius * Math.cos(rad)).toFixed(2)),
    y: Number((radius * Math.sin(rad)).toFixed(2)),
  };
}

function makeWedgePath(startDeg: number, endDeg: number): string {
  const p1 = polar(OUTER_R, startDeg);
  const p2 = polar(OUTER_R, endDeg);
  const p3 = polar(INNER_R, endDeg);
  const p4 = polar(INNER_R, startDeg);
  return [
    `M ${p1.x} ${p1.y}`,
    `A ${OUTER_R} ${OUTER_R} 0 0 1 ${p2.x} ${p2.y}`,
    `L ${p3.x} ${p3.y}`,
    `A ${INNER_R} ${INNER_R} 0 0 0 ${p4.x} ${p4.y}`,
    'Z',
  ].join(' ');
}

function WheelModeGlyph({ id }: { id: ArenaWheelModeId }) {
  switch (id) {
    case 'duel':
      return <BattleIcon size={18} />;
    case 'blitz':
      return <TimerIcon size={18} />;
    case 'speaking':
      return <SpeakingIcon size={18} />;
    case 'commons':
      return <WritingIcon size={18} />;
  }
}

interface ArenaWheelMenuProps {
  onEnterMode: (mode: ArenaWheelModeId) => void;
  onSelectMode?: (mode: ArenaWheelModeId) => void;
  initialMode?: ArenaWheelModeId;
  joinCodeInput: string;
  onJoinCodeChange: (next: string) => void;
  onJoinSubmit: (event: React.FormEvent) => void;
  lobbyError: string | null;
}

export function ArenaWheelMenu({
  onEnterMode,
  onSelectMode,
  initialMode = 'duel',
  joinCodeInput,
  onJoinCodeChange,
  onJoinSubmit,
  lobbyError,
}: ArenaWheelMenuProps) {
  const initialIndex = Math.max(
    0,
    WHEEL_OPTIONS.findIndex((item) => item.id === initialMode),
  );
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [wheelAngle, setWheelAngle] = useState(-initialIndex * 90);
  const angleRef = useRef(-initialIndex * 90);

  const activeMode = WHEEL_OPTIONS[activeIndex];

  const rotateToIndex = (targetIdx: number, preferClockwise = false) => {
    const normalizedIdx = ((targetIdx % WHEEL_OPTIONS.length) + WHEEL_OPTIONS.length) % WHEEL_OPTIONS.length;
    if (normalizedIdx === activeIndex && !preferClockwise) return;
    playSound('select');
    const targetMod = ((-normalizedIdx * 90) % 360 + 360) % 360;
    const currentMod = ((angleRef.current % 360) + 360) % 360;
    let delta = ((targetMod - currentMod + 540) % 360) - 180;
    if (preferClockwise) {
      delta = -90;
    } else if (delta === 0) {
      return;
    }
    const nextAngle = angleRef.current + delta;
    angleRef.current = nextAngle;
    setWheelAngle(nextAngle);
    setActiveIndex(normalizedIdx);
    onSelectMode?.(WHEEL_OPTIONS[normalizedIdx].id);
  };

  const handleSpin = () => {
    rotateToIndex(activeIndex + 1, true);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      rotateToIndex(activeIndex + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      rotateToIndex(activeIndex - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      const target = event.target as HTMLElement;
      if (target.tagName === 'BUTTON') return;
      event.preventDefault();
      playSound('select');
      onEnterMode(activeMode.id);
    }
  };

  return (
    <div className="arena-wheel-shell">
      <div className="arena-wheel-stage">
        <div className="arena-wheel-dial-col">
          <div
            className="arena-wheel-frame"
            role="radiogroup"
            aria-label="Choose a Live Arena mode"
            onKeyDown={handleKeyDown}
          >
            <div
              className={`arena-wheel-pointer is-${activeMode.accent}`}
              aria-hidden="true"
            />
            <svg
              className="arena-wheel-svg"
              viewBox="-170 -170 340 340"
              aria-hidden="false"
            >
              <circle className="arena-wheel-track" cx="0" cy="0" r={OUTER_R + 6} />
              <g
                className="arena-wheel-rotor"
                style={{ transform: `rotate(${wheelAngle}deg)` }}
              >
                {WHEEL_OPTIONS.map((opt, idx) => {
                  const centerDeg = -90 + idx * 90;
                  const startDeg = centerDeg - 45;
                  const endDeg = centerDeg + 45;
                  const isActive = idx === activeIndex;
                  const pos = polar(LABEL_R, centerDeg);
                  return (
                    <g
                      key={opt.id}
                      role="radio"
                      tabIndex={isActive ? 0 : -1}
                      aria-checked={isActive}
                      aria-label={`${opt.title}: ${opt.eyebrow}`}
                      className={`arena-wheel-wedge${isActive ? ` is-active is-${opt.accent}` : ''}`}
                      onClick={() => rotateToIndex(idx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (isActive) {
                            playSound('select');
                            onEnterMode(opt.id);
                          } else {
                            rotateToIndex(idx);
                          }
                        }
                      }}
                    >
                      <path
                        className="arena-wheel-slice"
                        d={makeWedgePath(startDeg, endDeg)}
                      />
                      <g transform={`translate(${pos.x} ${pos.y})`}>
                        <g
                          className="arena-wheel-label-upright"
                          style={{ transform: `rotate(${-wheelAngle}deg)` }}
                        >
                          <text
                            className="arena-wheel-num"
                            x="0"
                            y="-10"
                            textAnchor="middle"
                            dominantBaseline="central"
                          >
                            {opt.index}
                          </text>
                          <text
                            className="arena-wheel-text"
                            x="0"
                            y="9"
                            textAnchor="middle"
                            dominantBaseline="central"
                          >
                            {opt.wheelLabel}
                          </text>
                        </g>
                      </g>
                    </g>
                  );
                })}
              </g>
            </svg>

            <button
              type="button"
              className="arena-wheel-hub"
              onClick={handleSpin}
              aria-label="Spin wheel to next game mode"
            >
              <span className="arena-wheel-hub-count">{activeMode.index} / 04</span>
              <span className="arena-wheel-hub-spin">
                <SpinIcon size={13} />
                <span>Spin</span>
              </span>
            </button>
          </div>
          <p className="arena-wheel-hint">Click a wedge, use arrows, or spin to switch.</p>
        </div>

        <div className="arena-wheel-detail-col">
          <div className="arena-mode-tabs" role="tablist" aria-label="Game mode quick tabs">
            {WHEEL_OPTIONS.map((opt, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`arena-mode-tab${active ? ` is-active is-${opt.accent}` : ''}`}
                  onClick={() => rotateToIndex(idx)}
                >
                  <span className="arena-mode-tab-num">{opt.index}</span>
                  <span>{opt.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <article
            className={`arena-spotlight is-${activeMode.accent}`}
            aria-live="polite"
            key={activeMode.id}
          >
            <div className="arena-spotlight-eyebrow">
              <span className={`arena-spotlight-glyph is-${activeMode.accent}`} aria-hidden="true">
                <WheelModeGlyph id={activeMode.id} />
              </span>
              <span className="arena-spotlight-tag">{activeMode.eyebrow}</span>
            </div>

            <h2 className="arena-spotlight-title">{activeMode.title}</h2>
            <p className="arena-spotlight-summary">{activeMode.summary}</p>
            <p className="arena-spotlight-meta">{activeMode.meta}</p>

            <div className="arena-spotlight-actions">
              <button
                type="button"
                className={`btn btn-primary arena-spotlight-cta is-${activeMode.accent}`}
                onClick={() => {
                  playSound('select');
                  onEnterMode(activeMode.id);
                }}
              >
                {activeMode.cta}
              </button>
            </div>
          </article>
        </div>
      </div>

      <div className="arena-quick-join">
        <div className="arena-quick-join-copy">
          <strong>Have a room code?</strong>
          <span>Jump straight into a friend&apos;s match.</span>
        </div>
        <form className="arena-quick-join-form" onSubmit={onJoinSubmit}>
          <label htmlFor="battle-join-code-input" className="visually-hidden">
            Enter battle room code
          </label>
          <input
            id="battle-join-code-input"
            type="text"
            className="text-input battle-code-input"
            placeholder="LL-4K9M"
            value={joinCodeInput}
            onChange={(e) => onJoinCodeChange(e.target.value.toUpperCase())}
            maxLength={10}
          />
          <button type="submit" className="btn btn-secondary">
            Join Battle
          </button>
        </form>
      </div>

      {lobbyError && (
        <div className="status-banner status-banner-warn" role="alert">
          {lobbyError}
        </div>
      )}
    </div>
  );
}
