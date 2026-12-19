import { playSound } from '../domain/soundFx';
import { InfoIcon, SupportIcon } from './Icons';

export interface SiteCornerControlsProps {
  onOpenAbout: () => void;
  onOpenSupport: () => void;
}

export function SiteCornerControls({
  onOpenAbout,
  onOpenSupport,
}: SiteCornerControlsProps) {
  return (
    <div className="site-corner-layer" aria-label="Site information and support">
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
        className="site-corner-btn site-corner-right"
        onClick={() => {
          playSound('click');
          onOpenSupport();
        }}
      >
        <SupportIcon size={16} />
        <span>Contact Support</span>
      </button>
    </div>
  );
}
