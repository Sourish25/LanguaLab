import { useId } from 'react';
import type { AllSkill } from '../types/domain';

interface IconProps {
  size?: number;
}

interface BrandSealProps extends IconProps {
  variant?: 'tile' | 'disc';
}

export function BrandSealIcon({ size = 44 }: BrandSealProps) {
  const uid = useId().replace(/:/g, '');
  const headMaskId = `clsl-head-mask-${uid}`;
  const brainMaskId = `clsl-brain-mask-${uid}`;
  const brainClipId = `clsl-brain-clip-${uid}`;
  const skullCavity =
    'M 13.1 16.4 C 13.1 11.2 17.2 7.5 22.8 7.5 C 27.6 7.5 31.2 10.6 31.4 15.2 C 31.5 19.0 29.1 22.3 25.5 23.6 C 23.6 24.3 21.5 24.5 19.6 24.1 C 15.6 23.3 13.1 20.3 13.1 16.4 Z';
  const brainOuter =
    'M 16.4 19.6 C 14.3 19.2 13.0 17.4 13.2 15.3 C 12.6 13.7 13.4 11.8 15.0 11.1 C 15.7 9.4 17.7 8.4 19.7 8.9 C 21.2 7.6 23.6 7.6 25.1 9.0 C 27.1 8.9 28.9 10.2 29.4 12.1 C 30.8 13.2 31.1 15.2 30.2 16.8 C 30.0 18.6 28.5 20.0 26.6 20.1 C 24.7 20.2 23.2 20.6 21.4 20.6 C 19.6 20.6 18.0 20.1 16.4 19.6 Z';

  return (
    <svg
      width={size}
      height={size}
      viewBox="4.1 3.2 41.2 41.2"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <mask id={headMaskId}>
          <rect width="48" height="48" fill="#FFFFFF" />
          <path fill="#000000" d={skullCavity} />
        </mask>
        <mask id={brainMaskId}>
          <rect width="48" height="48" fill="#FFFFFF" />
          <path
            d="M 14.3 16.2 C 16.9 15.0 19.8 15.5 22.2 16.8 C 23.7 17.6 25.3 17.5 26.8 16.7"
            stroke="#000000"
            strokeWidth="1.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 20.7 8.4 C 20.0 10.6 20.4 12.6 21.9 14.0"
            stroke="#000000"
            strokeWidth="1.45"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 16.0 11.8 C 16.7 12.9 17.1 13.9 17.0 15.0"
            stroke="#000000"
            strokeWidth="1.35"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 18.2 18.1 C 19.2 18.9 20.4 19.2 21.6 19.1"
            stroke="#000000"
            strokeWidth="1.3"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 26.0 8.9 C 24.3 11.3 24.4 14.4 26.0 16.8 L 28.0 19.6"
            stroke="#000000"
            strokeWidth="1.55"
            strokeLinecap="round"
            fill="none"
          />
        </mask>
        <clipPath id={brainClipId}>
          <path d={brainOuter} />
        </clipPath>
      </defs>
      <g transform="translate(-0.7 0)">
        <path fill="var(--logo-cutout, transparent)" d={skullCavity} />
        <path
          fill="var(--logo-ink, #FFFFFF)"
          mask={`url(#${headMaskId})`}
          d="M 6.8 42.3 C 7.4 37.9 10.9 35.6 16.4 34.7 C 17.2 34.5 17.7 33.9 17.7 33.0 L 17.6 30.1 C 17.6 29.3 17.1 28.6 16.4 28.2 C 13.1 26.2 10.8 22.8 10.3 18.6 C 9.9 15.2 10.7 11.6 12.8 8.9 C 15.4 5.7 19.5 4.0 23.8 4.2 C 28.5 4.4 32.3 7.0 33.9 11.2 C 34.5 12.6 34.6 13.9 34.6 15.2 C 34.6 16.1 34.8 16.9 35.3 17.7 L 37.2 20.9 C 37.6 21.5 37.3 22.3 36.5 22.5 L 35.1 22.8 C 34.7 22.9 34.5 23.3 34.6 23.7 C 34.7 24.0 35.1 24.2 35.1 24.6 C 35.1 24.9 34.8 25.1 34.5 25.3 C 34.8 25.6 35.0 25.9 34.9 26.3 C 34.8 26.7 34.4 26.9 34.0 27.0 C 34.4 27.8 34.5 28.7 34.2 29.6 C 33.8 30.9 32.6 31.7 31.1 31.8 L 27.5 32.0 C 26.7 32.0 26.2 32.7 26.3 33.5 L 26.4 34.1 C 26.5 34.8 27.0 35.3 27.7 35.4 C 33.2 36.3 36.8 38.5 37.2 42.3 C 37.2 42.9 36.7 43.4 36.1 43.4 L 7.9 43.4 C 7.3 43.4 6.8 42.9 6.8 42.3 Z"
        />
        <g transform="translate(2.5 1.2) scale(0.89)">
          <g mask={`url(#${brainMaskId})`}>
            <path fill="var(--logo-lime, #B8F25A)" d={brainOuter} />
            <path
              fill="var(--logo-orange, #FF8A1E)"
              clipPath={`url(#${brainClipId})`}
              d="M 26.0 8.0 L 32.0 8.0 L 32.0 21.0 L 28.0 20.5 L 24.8 14.6 L 24.8 11.2 Z"
            />
          </g>
          <path
            fill="var(--logo-lime, #B8F25A)"
            d="M 16.8 21.1 C 16.7 22.4 17.6 23.3 19.0 23.3 C 20.6 23.3 22.0 22.6 22.4 21.5 C 20.6 21.7 18.6 21.5 16.8 21.1 Z"
          />
        </g>
        <path
          d="M 38.4 22.1 C 39.9 23.5 39.9 25.9 38.4 27.3"
          stroke="var(--logo-orange, #FF8A1E)"
          strokeWidth="1.95"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M 41.2 19.9 C 43.7 22.6 43.7 26.8 41.2 29.5"
          stroke="var(--logo-lime, #B8F25A)"
          strokeWidth="1.95"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  );
}

export const LanguaLabLogo = BrandSealIcon;

export function HomeIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 10.5L12 4L20 10.5V20H14.5V14H9.5V20H4V10.5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function AssessmentsIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="2" stroke="currentColor" strokeWidth="1.9" />
      <path d="M8 9H16M8 13H16M8 17H13" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function SearchIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.2" stroke="currentColor" strokeWidth="2" />
      <path d="M15.5 15.5L20 20" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
    </svg>
  );
}

export function PlusIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 5V19M5 12H19" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" />
    </svg>
  );
}

export function DistributeIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="4" rx="1" stroke="currentColor" strokeWidth="1.9" />
      <rect x="3.5" y="10.2" width="12" height="4" rx="1" stroke="currentColor" strokeWidth="1.9" />
      <rect x="3.5" y="15.9" width="15" height="4" rx="1" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

export function EditIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 20H8.2L19.2 9L15 4.8L4 15.8V20Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
      <path d="M12.8 7L17 11.2" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

export function UploadIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 15V4.5M12 4.5L8 8.5M12 4.5L16 8.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
      <path d="M4 15V19.5H20V15" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function BankIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="4.5" width="16" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.9" />
      <rect x="4" y="10" width="16" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.9" />
      <rect x="4" y="15.5" width="16" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

export function SignOutIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M10.5 4.5H4.5V19.5H10.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
      <path d="M14.5 8L19 12L14.5 16M9.5 12H18.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function ResetFiltersIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 7H14M19 7H20M4 12H7.5M12.5 12H20M4 17H15.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
      <rect x="14.5" y="5" width="4" height="4" stroke="currentColor" strokeWidth="1.8" />
      <rect x="8" y="10" width="4" height="4" stroke="currentColor" strokeWidth="1.8" />
      <rect x="16" y="15" width="4" height="4" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export function WritingIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 20H20" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
      <path
        d="M5 16.5L15.8 5.7L19.3 9.2L8.5 20H5V16.5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
      <path d="M13.6 7.9L17.1 11.4" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export function SpeakingIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="9" y="3.5" width="6" height="10.5" rx="3" stroke="currentColor" strokeWidth="1.9" />
      <path d="M5.5 11.5C5.5 15.1 8.4 17.8 12 17.8C15.6 17.8 18.5 15.1 18.5 11.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
      <path d="M12 17.8V21M8.5 21H15.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function StopIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" />
    </svg>
  );
}

export function LifeSkillsIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth="1.9" />
      <path d="M15.8 8.2L13.5 13.5L8.2 15.8L10.5 10.5L15.8 8.2Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="miter" />
    </svg>
  );
}

export function LifeSkillCategoryIcon({
  category,
  size = 18,
}: {
  category: 'thinking' | 'feeling' | 'collaboration';
  size?: number;
}) {
  if (category === 'thinking') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M9 18H15M10 21H14M12 3C8.7 3 6 5.7 6 9C6 11.4 7.4 13.4 9.4 14.4V16H14.6V14.4C16.6 13.4 18 11.4 18 9C18 5.7 15.3 3 12 3Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="square"
        />
      </svg>
    );
  }
  if (category === 'feeling') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 20L5.2 13.4C3.6 11.8 3.6 9.1 5.2 7.5C6.8 5.9 9.4 5.9 11 7.5L12 8.5L13 7.5C14.6 5.9 17.2 5.9 18.8 7.5C20.4 9.1 20.4 11.8 18.8 13.4L12 20Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="miter"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="8" cy="8.5" r="2.8" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="16" cy="8.5" r="2.8" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M3.5 19C3.5 16 5.5 14 8 14C10.5 14 12 15.5 12 18.5C12 15.5 13.5 14 16 14C18.5 14 20.5 16 20.5 19"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function StudyIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 5.5C6.5 4.8 9.2 5.2 12 6.8C14.8 5.2 17.5 4.8 20 5.5V18.5C17.5 17.8 14.8 18.2 12 19.8C9.2 18.2 6.5 17.8 4 18.5V5.5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
      <path d="M12 6.8V19.8" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export function SkillIcon({ skill, size = 18 }: { skill: AllSkill; size?: number }) {
  switch (skill) {
    case 'grammar':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M7 5L3.5 12L7 19M17 5L20.5 12L17 19M13.5 6L10.5 18" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
        </svg>
      );
    case 'vocabulary':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="5" width="16" height="14" rx="1.5" stroke="currentColor" strokeWidth="1.9" />
          <path d="M8 10H16M8 14H13" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
        </svg>
      );
    case 'listening':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4.5 13C4.5 8.9 7.9 5.5 12 5.5C16.1 5.5 19.5 8.9 19.5 13" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
          <rect x="3.5" y="13" width="4" height="6" rx="1" stroke="currentColor" strokeWidth="1.9" />
          <rect x="16.5" y="13" width="4" height="6" rx="1" stroke="currentColor" strokeWidth="1.9" />
        </svg>
      );
    case 'reading':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 6H20M4 10H20M4 14H15M4 18H12" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
        </svg>
      );
    case 'writing':
      return <WritingIcon size={size} />;
    case 'speaking':
      return <SpeakingIcon size={size} />;
  }
}

export function MistakeIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 4L3.5 19.5H20.5L12 4Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="miter" />
      <path d="M12 10V14" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      <rect x="11" y="16" width="2" height="2" fill="currentColor" />
    </svg>
  );
}

export function BellIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6.5 10C6.5 7 9 4.5 12 4.5C15 4.5 17.5 7 17.5 10C17.5 14.5 19.5 16 19.5 16H4.5C4.5 16 6.5 14.5 6.5 10Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
      <path d="M10 19C10.5 20 11.2 20.5 12 20.5C12.8 20.5 13.5 20 14 19" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function ShieldIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.2L19 6.2V11.5C19 16 16 19.2 12 20.8C8 19.2 5 16 5 11.5V6.2L12 3.2Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
      <path d="M9.5 12.2L11.4 14.1L15 10" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function ClassroomIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="4" width="18" height="12" rx="1.5" stroke="currentColor" strokeWidth="1.9" />
      <path d="M7 20H17M12 16V20" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function StudentsIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="9" cy="8.5" r="3" stroke="currentColor" strokeWidth="1.9" />
      <path d="M3.5 19C3.5 16 6 14 9 14C12 14 14.5 16 14.5 19" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
      <circle cx="16.5" cy="9.5" r="2.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M16 14.2C18.4 14.6 20.5 16.2 20.5 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
    </svg>
  );
}

export function TimerIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="13" r="7.8" stroke="currentColor" strokeWidth="1.9" />
      <path d="M12 9V13L15 15M9.5 3.2H14.5M12 3.2V5.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function SoundOnIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4.5 9.5H8.5L13.5 5.5V18.5L8.5 14.5H4.5V9.5Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="miter" />
      <path d="M16.5 9.2C17.6 10.7 17.6 13.3 16.5 14.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
      <path d="M19.2 6.8C21.2 9.8 21.2 14.2 19.2 17.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function SoundOffIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4.5 9.5H8.5L13.5 5.5V18.5L8.5 14.5H4.5V9.5Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="miter" />
      <path d="M16.5 9.5L21 14M21 9.5L16.5 14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function SunIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="3.9" stroke="currentColor" strokeWidth="2.1" />
      <path
        d="M12 3.2V5.3M12 18.7V20.8M3.2 12H5.3M18.7 12H20.8M5.8 5.8L7.3 7.3M16.7 16.7L18.2 18.2M18.2 5.8L16.7 7.3M7.3 16.7L5.8 18.2"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MoonIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M19.8 14.5A7.8 7.8 0 0 1 9.5 4.2A8 8 0 1 0 19.8 14.5Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ArrowUpIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 19V5.5M12 5.5L6.5 11M12 5.5L17.5 11" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function ArrowLeftIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M19 12H5.5M5.5 12L11 6.5M5.5 12L11 17.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function EyeIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2.5 12C4.8 7.8 8.1 5.8 12 5.8C15.9 5.8 19.2 7.8 21.5 12C19.2 16.2 15.9 18.2 12 18.2C8.1 18.2 4.8 16.2 2.5 12Z"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

export function EyeOffIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3.5 3.5L20.5 20.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
      <path
        d="M9.8 6.1C10.5 5.9 11.2 5.8 12 5.8C15.9 5.8 19.2 7.8 21.5 12C20.5 13.8 19.2 15.3 17.7 16.3M14.4 17.8C13.6 18.1 12.8 18.2 12 18.2C8.1 18.2 4.8 16.2 2.5 12C3.8 9.6 5.5 7.9 7.5 6.9"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function KeyIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="8.5" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.9" />
      <path d="M12.7 12H20.5M17.5 12V15.5M20.5 12V14.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function PracticeAgainIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4.5 12A7.5 7.5 0 1 1 7.2 17.7"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
      <path
        d="M4.5 7V12H9.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function CloseIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 6L18 18M18 6L6 18" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

export function InfoIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.9" />
      <path d="M12 10.5V16.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
      <circle cx="12" cy="7.6" r="1.1" fill="currentColor" />
    </svg>
  );
}

export function PlannerIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" stroke="currentColor" strokeWidth="1.9" />
      <path d="M8 3V6.8M16 3V6.8M3.5 9.8H20.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
      <path d="M7.5 14H10.5M13.5 14H16.5M7.5 17.2H12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
    </svg>
  );
}

export function SupportIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 13V11.5C5 7.6 8.1 4.5 12 4.5C15.9 4.5 19 7.6 19 11.5V13"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
      <rect x="4" y="12.5" width="3.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.9" />
      <rect x="16.8" y="12.5" width="3.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.9" />
      <path d="M16.8 17.7C16.8 19.3 14.9 20 12.6 20H11.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function FlameIcon({ size = 17 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12.2 3.2C12.7 6.3 15.8 8.2 17.2 11.1C18.2 13.1 18.1 15.8 16.4 17.9C15.2 19.4 13.6 20.2 12 20.2C9.1 20.2 6.8 18 6.8 14.9C6.8 12.5 8 10.6 9.3 9.2C9.4 10.8 10.1 11.8 11 12.2C10.5 9.1 10.8 6.2 12.2 3.2Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TrophyIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M7 4.5H17V9.5C17 12.5 14.8 15 12 15C9.2 15 7 12.5 7 9.5V4.5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
      <path d="M7 6.5H4.2V8.5C4.2 10.4 5.4 11.6 7 11.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
      <path d="M17 6.5H19.8V8.5C19.8 10.4 18.6 11.6 17 11.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
      <path d="M12 15V19M8.2 19.5H15.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function BattleIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4.5 19.5L19.5 4.5M14.5 4.5H19.5V9.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
      <path
        d="M19.5 19.5L4.5 4.5M9.5 4.5H4.5V9.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
      <path d="M6.5 14.5L9.5 17.5M17.5 14.5L14.5 17.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
    </svg>
  );
}

export function CopyIcon({ size = 15 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="8.5" y="8.5" width="11" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M5.5 15.5H4.8C4.1 15.5 3.5 14.9 3.5 14.2V4.8C3.5 4.1 4.1 3.5 4.8 3.5H14.2C14.9 3.5 15.5 4.1 15.5 4.8V5.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function InboxIcon({ size = 15 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 13.5L6.5 5.5H17.5L20 13.5V19H4V13.5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
      <path
        d="M4 13.5H8.5L10 15.8H14L15.5 13.5H20"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function ChevronDownIcon({ size = 15 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6.5 9.5L12 15L17.5 9.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function ChevronLeftIcon({ size = 15 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M14.5 6.5L9 12L14.5 17.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function ChevronRightIcon({ size = 15 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M9.5 6.5L15 12L9.5 17.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function DictionaryIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 3.5H19V18.5H6.5C5.67 18.5 5 19.17 5 20V3.5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
      <path
        d="M5 20C5 20.83 5.67 21.5 6.5 21.5H19"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
      <path d="M8.5 3.5V18.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12.5 3.5V10.5L14.5 9L16.5 10.5V3.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function HeartIcon({ size = 16, filled = false }: IconProps & { filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 20L4.8 12.8C2.9 10.9 2.9 7.8 4.8 5.9C6.6 4.1 9.5 4.2 11.2 6.1L12 7L12.8 6.1C14.5 4.2 17.4 4.1 19.2 5.9C21.1 7.8 21.1 10.9 19.2 12.8L12 20Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function CommentIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 5H20V16.5H10L5.5 20V16.5H4V5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function ShareIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 15V4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
      <path
        d="M7.5 8.5L12 4L16.5 8.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
      <path
        d="M5 13V19.5H19V13"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function TrashIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4.5 7H19.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
      <path d="M9 7V4.5H15V7" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="miter" />
      <path
        d="M6.5 7L7.5 19.5H16.5L17.5 7"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
      <path d="M10.5 11V16M13.5 11V16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" />
    </svg>
  );
}

export function CheckIcon({ size = 15 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12.5L9.8 17.3L19 7"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function SpinIcon({ size = 15 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M19 12A7 7 0 1 1 16.95 7.05"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
      />
      <path
        d="M17 3.5V7.5H13"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="miter"
      />
    </svg>
  );
}
