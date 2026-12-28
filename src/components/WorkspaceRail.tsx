import { playSound } from '../domain/soundFx';
import type { ThemeMode } from '../domain/theme';
import type { AppRole } from '../types/domain';
import {
  ArrowUpIcon,
  BellIcon,
  DictionaryIcon,
  MoonIcon,
  PlannerIcon,
  SoundOffIcon,
  SoundOnIcon,
  SunIcon,
} from './Icons';

export interface WorkspaceRailProps {
  role: AppRole;
  isTesting: boolean;
  soundEnabled: boolean;
  theme: ThemeMode;
  canScrollTop: boolean;
  onToggleSound: () => void;
  onToggleTheme: (origin?: { x: number; y: number }) => void;
  onOpenPlanner?: () => void;
  onScrollTop: () => void;
  onOpenDictionary: (origin?: { x: number; y: number }) => void;
  onQuickAction: () => void;
}

export function WorkspaceRail({
  role,
  isTesting,
  soundEnabled,
  theme,
  canScrollTop,
  onToggleSound,
  onToggleTheme,
  onOpenPlanner,
  onScrollTop,
  onOpenDictionary,
  onQuickAction,
}: WorkspaceRailProps) {
  const isLight = theme === 'light';

  return (
    <aside className="workspace-rail" aria-label="Workspace tools">
      <div className="rail-stack">
        <button
          type="button"
          className={`rail-icon-btn ${soundEnabled ? 'is-active' : ''}`}
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? 'Mute interface sound effects' : 'Enable interface sound effects'}
          title={soundEnabled ? 'Sound FX: On' : 'Sound FX: Muted'}
          onClick={onToggleSound}
        >
          {soundEnabled ? <SoundOnIcon size={18} /> : <SoundOffIcon size={18} />}
        </button>

        <button
          type="button"
          className={`rail-icon-btn rail-theme-btn${isLight ? ' is-light' : ''}`}
          aria-pressed={isLight}
          aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
          title={isLight ? 'Theme: Light (switch to dark)' : 'Theme: Dark (switch to light)'}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            playSound('select');
            onToggleTheme({
              x: rect.left + rect.width / 2,
              y: rect.top + rect.height / 2,
            });
          }}
        >
          <span className="theme-icon-stack" aria-hidden="true">
            <span className="theme-icon-layer theme-icon-sun">
              <SunIcon size={18} />
            </span>
            <span className="theme-icon-layer theme-icon-moon">
              <MoonIcon size={18} />
            </span>
          </span>
        </button>

        {onOpenPlanner && (
          <button
            type="button"
            className="rail-icon-btn"
            aria-label="Course Planner"
            title="Course Planner (Only for Reference)"
            onClick={() => {
              playSound('click');
              onOpenPlanner();
            }}
          >
            <PlannerIcon size={18} />
          </button>
        )}

        <button
          type="button"
          className="rail-icon-btn rail-dict-btn"
          disabled={isTesting}
          aria-label="Open The Lexicon dictionary"
          title={isTesting ? 'Dictionary unavailable during assessments' : 'The Lexicon (Dictionary)'}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            playSound('select');
            onOpenDictionary({
              x: rect.left + rect.width / 2,
              y: rect.top + rect.height / 2,
            });
          }}
        >
          <DictionaryIcon size={18} />
        </button>

        <button
          type="button"
          className="rail-icon-btn"
          disabled={!canScrollTop}
          aria-label="Scroll workspace to top"
          title="Back to top"
          onClick={() => {
            playSound('click');
            onScrollTop();
          }}
        >
          <ArrowUpIcon size={18} />
        </button>
      </div>

      {role === 'teacher' && (
        <button
          type="button"
          className="rail-plus-btn"
          disabled={isTesting}
          aria-label="Broadcast Announcement"
          title="Broadcast Announcement"
          onClick={() => {
            playSound('click');
            onQuickAction();
          }}
        >
          <BellIcon size={18} />
        </button>
      )}
    </aside>
  );
}
