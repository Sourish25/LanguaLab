import { useState } from 'react';
import {
  ARENA_BADGES,
  ARENA_FORMATS,
  BATTLE_REACTIONS,
  getDailyArenaChallenge,
  getDailyChallengeProgress,
  getPowerUpDescription,
  getPowerUpLabel,
  getRankForXp,
  getReactionMeta,
  type ArenaFormat,
  type ArenaPlayerProfile,
  type BattleFeedEvent,
  type BattleXpBreakdown,
  type PowerUpType,
  type ReactionCode,
} from '../domain/battleGamification';
import { playSound } from '../domain/soundFx';
import { BattleIcon, FlameIcon, TimerIcon, TrophyIcon } from './Icons';

export function ArenaProfileBanner({ profile }: { profile: ArenaPlayerProfile }) {
  const [badgesOpen, setBadgesOpen] = useState(false);
  const rank = getRankForXp(profile.xp);
  const challenge = getDailyArenaChallenge();
  const challengeProg = getDailyChallengeProgress(profile, challenge);

  return (
    <section className="panel-card arena-profile-banner" aria-label="Arena rank and daily challenge">
      <div className="arena-profile-main">
        <div className="arena-rank-block">
          <div className={`arena-rank-crest is-${rank.current.tone}`} aria-hidden="true">
            <TrophyIcon size={20} />
          </div>
          <div className="arena-rank-copy">
            <div className="arena-rank-title-row">
              <span className="meta-label">Arena Rank</span>
              <span className={`arena-tier-chip is-${rank.current.tone}`}>{rank.current.name}</span>
            </div>
            <div className="arena-xp-line">
              <strong>{profile.xp.toLocaleString('en-IN')} XP</strong>
              <span className="muted-copy">
                {rank.next ? `${rank.xpToNext} XP to ${rank.next.name}` : 'Max Rank Reached'}
              </span>
            </div>
            <div className="arena-xp-track" role="progressbar" aria-valuenow={rank.progressPercent} aria-valuemin={0} aria-valuemax={100}>
              <div className="arena-xp-fill" style={{ width: `${rank.progressPercent}%` }} />
            </div>
          </div>
        </div>

        <div className="arena-profile-stats">
          <div className="arena-mini-stat">
            <span className="arena-mini-stat-label">
              <FlameIcon size={14} /> Win Streak
            </span>
            <strong className={profile.currentWinStreak >= 2 ? 'is-hot' : ''}>
              {profile.currentWinStreak}
              {profile.currentWinStreak >= 3 ? ' HOT' : ''}
            </strong>
            <small>Best: {profile.bestWinStreak}</small>
          </div>

          <div className="arena-mini-stat">
            <span className="arena-mini-stat-label">
              <BattleIcon size={14} /> Daily Quest
            </span>
            <strong className={challengeProg.completed ? 'is-done' : ''}>
              {challengeProg.current}/{challengeProg.target}
            </strong>
            <small>{challenge.title}</small>
          </div>

          <button
            type="button"
            className={`arena-badge-toggle${badgesOpen ? ' is-open' : ''}`}
            aria-expanded={badgesOpen}
            onClick={() => {
              playSound('click');
              setBadgesOpen((prev) => !prev);
            }}
          >
            <span className="arena-mini-stat-label">Badges</span>
            <strong>
              {profile.unlockedBadges.length}/{ARENA_BADGES.length}
            </strong>
            <small>{badgesOpen ? 'Hide Shelf' : 'View Trophy Shelf'}</small>
          </button>
        </div>
      </div>

      {badgesOpen && (
        <div className="arena-trophy-grid" role="list" aria-label="Arena badges">
          {ARENA_BADGES.map((badge) => {
            const unlocked = profile.unlockedBadges.includes(badge.id);
            return (
              <div
                key={badge.id}
                role="listitem"
                className={`arena-badge-card${unlocked ? ' is-unlocked' : ' is-locked'}`}
              >
                <span className="arena-badge-code">{badge.shortCode}</span>
                <div className="arena-badge-info">
                  <strong>{badge.label}</strong>
                  <span>{badge.desc}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function ArenaMatchFormatSelector({
  value,
  onChange,
}: {
  value: ArenaFormat;
  onChange: (next: ArenaFormat) => void;
}) {
  return (
    <div className="arena-format-section" role="radiogroup" aria-label="Battle match mode">
      <div className="arena-format-head">
        <span className="meta-label">Match Mode</span>
        <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
          Applies to both players in the room (non-Speaking skills)
        </span>
      </div>
      <div className="arena-format-grid">
        {ARENA_FORMATS.map((fmt) => {
          const active = fmt.id === value;
          return (
            <button
              key={fmt.id}
              type="button"
              role="radio"
              aria-checked={active}
              className={`arena-format-card${active ? ' is-selected' : ''}`}
              onClick={() => {
                playSound('select');
                onChange(fmt.id);
              }}
            >
              <div className="arena-format-card-top">
                <strong>{fmt.label}</strong>
                <span className={`arena-tier-chip${fmt.id === 'blitz' ? ' is-orange' : fmt.id === 'double-stakes' ? ' is-lime' : ''}`}>
                  {fmt.badge}
                </span>
              </div>
              <span className="arena-format-desc">{fmt.description}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function BattlePowerUpBar({
  used,
  activeDoubleOnThisQ,
  activeFreezeOnThisQ,
  hasEliminationsOnThisQ,
  disabled,
  onUse,
}: {
  used: Record<PowerUpType, boolean>;
  activeDoubleOnThisQ: boolean;
  activeFreezeOnThisQ: boolean;
  hasEliminationsOnThisQ: boolean;
  disabled: boolean;
  onUse: (type: PowerUpType) => void;
}) {
  const items: Array<{ type: PowerUpType; active: boolean; tag: string }> = [
    { type: 'fiftyFifty', active: hasEliminationsOnThisQ, tag: '50/50' },
    { type: 'timeBoost', active: activeFreezeOnThisQ, tag: '+10s' },
    { type: 'doublePoints', active: activeDoubleOnThisQ, tag: '2X' },
  ];

  return (
    <div className="arena-powerup-bar" role="group" aria-label="Single-use battle power-ups">
      <span className="arena-powerup-label">Power-Ups (1 each):</span>
      <div className="arena-powerup-list">
        {items.map((item) => {
          const spent = used[item.type];
          return (
            <button
              key={item.type}
              type="button"
              className={`arena-powerup-btn${item.active ? ' is-active' : ''}${spent && !item.active ? ' is-spent' : ''}`}
              disabled={disabled || spent}
              title={getPowerUpDescription(item.type)}
              onClick={() => onUse(item.type)}
            >
              <span className="arena-powerup-tag">{item.tag}</span>
              <span>
                {item.active
                  ? 'Active'
                  : spent
                    ? 'Used'
                    : getPowerUpLabel(item.type)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function BattleReactionStrip({
  onSend,
  cooldownActive,
  latestEvent,
  selfId,
}: {
  onSend: (code: ReactionCode) => void;
  cooldownActive: boolean;
  latestEvent: BattleFeedEvent | null;
  selfId: string;
}) {
  return (
    <div className="arena-reaction-bar">
      <div className="arena-reaction-buttons" role="group" aria-label="Send live reaction">
        {BATTLE_REACTIONS.map((item) => (
          <button
            key={item.code}
            type="button"
            className="arena-reaction-btn"
            disabled={cooldownActive}
            onClick={() => onSend(item.code)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {latestEvent && (
        <div
          className={`arena-feed-toast${latestEvent.senderId === selfId ? ' is-self' : ' is-opponent'}${latestEvent.kind === 'powerup' ? ' is-powerup' : ''}`}
          role="status"
          aria-live="polite"
        >
          <strong>{latestEvent.senderId === selfId ? 'You' : latestEvent.senderName}:</strong>{' '}
          {latestEvent.kind === 'reaction'
            ? getReactionMeta(latestEvent.code as ReactionCode).callout
            : `used ${getPowerUpLabel(latestEvent.code as PowerUpType)}!`}
        </div>
      )}
    </div>
  );
}

export function BattleShotClock({
  remainingSec,
  totalSec,
  isBoosted,
}: {
  remainingSec: number;
  totalSec: number;
  isBoosted: boolean;
}) {
  const pct = Math.max(0, Math.min(100, (remainingSec / Math.max(1, totalSec)) * 100));
  const urgent = remainingSec <= 5;
  return (
    <div className={`arena-shot-clock${urgent ? ' is-urgent' : ''}${isBoosted ? ' is-boosted' : ''}`} aria-live="off">
      <div className="arena-shot-clock-head">
        <span className="arena-shot-clock-label">
          <TimerIcon size={13} /> {isBoosted ? 'Clock Boosted' : urgent ? 'Lock In Fast!' : 'Shot Clock'}
        </span>
        <strong>{Math.ceil(remainingSec)}s</strong>
      </div>
      <div className="arena-shot-clock-track">
        <div className="arena-shot-clock-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function BattleProgressPips({
  total,
  answered,
  tone,
}: {
  total: number;
  answered: number;
  tone: 'lime' | 'orange';
}) {
  return (
    <div className="arena-pip-row" aria-hidden="true">
      {Array.from({ length: total }).map((_, idx) => {
        const done = idx < answered;
        const current = idx === answered;
        return (
          <span
            key={idx}
            className={`arena-pip is-${tone}${done ? ' is-done' : ''}${current ? ' is-current' : ''}`}
          />
        );
      })}
    </div>
  );
}

export function VictoryConfetti() {
  const pieces = Array.from({ length: 14 }).map((_, i) => i);
  return (
    <div className="arena-confetti-layer" aria-hidden="true">
      {pieces.map((i) => (
        <span
          key={i}
          className={`arena-confetti-piece ${i % 2 === 0 ? 'is-lime' : 'is-orange'}`}
          style={{
            left: `${6 + ((i * 7) % 88)}%`,
            animationDelay: `${(i % 5) * 90}ms`,
          }}
        />
      ))}
    </div>
  );
}

export function BattleResultsXpCard({
  breakdown,
  arenaPoints,
  opponentArenaPoints,
  opponentName,
  h2h,
  profile,
}: {
  breakdown: BattleXpBreakdown;
  arenaPoints: number;
  opponentArenaPoints: number;
  opponentName: string;
  h2h: { wins: number; losses: number; ties: number; total: number };
  profile: ArenaPlayerProfile;
}) {
  const rank = getRankForXp(profile.xp);

  return (
    <section className="panel-card arena-xp-card" aria-label="Arena rewards and XP breakdown">
      <div className="arena-xp-card-head">
        <div>
          <span className="meta-label">Arena Rewards</span>
          <h2 className="arena-xp-total">+{breakdown.totalXp} XP Earned</h2>
        </div>
        <div className="arena-points-compare">
          <div className="arena-pts-pill is-lime">
            <span>Your Points</span>
            <strong>{arenaPoints}</strong>
          </div>
          <div className="arena-pts-pill is-orange">
            <span>{opponentName}</span>
            <strong>{opponentArenaPoints}</strong>
          </div>
        </div>
      </div>

      {breakdown.rankedUp && (
        <div className="arena-rankup-banner" role="status">
          <TrophyIcon size={18} />
          <span>
            Rank Up! <strong>{breakdown.previousRank.name}</strong> to <strong>{breakdown.newRank.name}</strong>
          </span>
        </div>
      )}

      {breakdown.newlyUnlockedBadges.length > 0 && (
        <div className="arena-new-badges-row" role="status">
          <span className="meta-label">New Badges Unlocked:</span>
          {breakdown.newlyUnlockedBadges.map((badge) => (
            <span key={badge.id} className="arena-tier-chip is-lime">
              {badge.shortCode} · {badge.label}
            </span>
          ))}
        </div>
      )}

      <div className="arena-xp-chips">
        <span className="arena-xp-chip">Match +{breakdown.baseXp}</span>
        <span className="arena-xp-chip">Accuracy +{breakdown.accuracyXp}</span>
        {breakdown.outcomeXp > 0 && (
          <span className="arena-xp-chip is-lime">Result +{breakdown.outcomeXp}</span>
        )}
        {breakdown.speedXp > 0 && (
          <span className="arena-xp-chip is-lime">Speed +{breakdown.speedXp}</span>
        )}
        {breakdown.streakXp > 0 && (
          <span className="arena-xp-chip is-orange">Streak +{breakdown.streakXp}</span>
        )}
        {breakdown.powerUpXp > 0 && (
          <span className="arena-xp-chip is-orange">Bonus +{breakdown.powerUpXp}</span>
        )}
        {breakdown.dailyChallengeXp > 0 && (
          <span className="arena-xp-chip is-lime">Daily Quest +{breakdown.dailyChallengeXp}</span>
        )}
      </div>

      <div className="arena-xp-footer">
        <div className="arena-xp-progress-wrap">
          <div className="row-between" style={{ fontSize: '0.82rem' }}>
            <strong>{rank.current.name} ({profile.xp} XP)</strong>
            <span className="muted-copy">
              {rank.next ? `${rank.xpToNext} XP to ${rank.next.name}` : 'Max Rank'}
            </span>
          </div>
          <div className="arena-xp-track">
            <div className="arena-xp-fill" style={{ width: `${rank.progressPercent}%` }} />
          </div>
        </div>
        {h2h.total > 0 && (
          <div className="arena-h2h-chip">
            <span className="meta-label">H2H vs {opponentName}</span>
            <strong>
              {h2h.wins}W - {h2h.losses}L - {h2h.ties}T
            </strong>
          </div>
        )}
      </div>
    </section>
  );
}
