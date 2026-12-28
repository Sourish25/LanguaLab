import { playSound } from '../domain/soundFx';
import { InfoIcon, PlannerIcon, SupportIcon } from './Icons';

export interface SiteCornerControlsProps {
  onOpenAbout: () => void;
  onOpenPlanner: () => void;
  onOpenSupport: () => void;
}

export function SiteCornerControls({
  onOpenAbout,
  onOpenPlanner,
  onOpenSupport,
}: SiteCornerControlsProps) {
  return (
    <div className="site-corner-layer" aria-label="Site information and support">
      <div className="site-corner-left-group">
        <button
          type="button"
          className="site-corner-btn site-corner-left"
          onClick={() => {
            playSound('click');
            onOpenAbout();
          }}
        >
          <InfoIcon size={16} />
          <span>About Us</span>
        </button>

        <button
          type="button"
          className="site-corner-btn site-corner-planner"
          onClick={() => {
            playSound('click');
            onOpenPlanner();
          }}
        >
          <PlannerIcon size={16} />
          <span>Course Planner</span>
        </button>
      </div>

      <button
        type="button"
        className="site-corner-btn site-corner-right"
        onClick={() => {
          playSound('click');
          onOpenSupport();
        }}
      >
        <SupportIcon size={16} />
        <span>Contact Us</span>
      </button>
    </div>
  );
}
