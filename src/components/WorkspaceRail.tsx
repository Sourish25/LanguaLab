import { playSound } from '../domain/soundFx';
import type { AppRole } from '../types/domain';
import { ArrowUpIcon, PlusIcon, SoundOffIcon, SoundOnIcon } from './Icons';

export interface WorkspaceRailProps {
  role: AppRole;
  isTesting: boolean;
  soundEnabled: boolean;
  canScrollTop: boolean;
  onToggleSound: () => void;
  onScrollTop: () => void;
  onQuickAction: () => void;
}

export function WorkspaceRail({
  role,
  isTesting,
  soundEnabled,
  canScrollTop,
  onToggleSound,
  onScrollTop,
  onQuickAction,
}: WorkspaceRailProps) {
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

      <button
        type="button"
        className="rail-plus-btn"
        disabled={isTesting}
        aria-label={role === 'student' ? 'Build Custom 3-Section Test' : 'Add New Question'}
        title={role === 'student' ? 'Build Custom 3-Section Test' : 'Add New Question'}
        onClick={() => {
          playSound('click');
          onQuickAction();
        }}
      >
        <PlusIcon size={19} />
      </button>
    </aside>
  );
}
