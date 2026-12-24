import { useEffect, useState } from 'react';
import {
  computeAudioExpiryLabel,
  loadSpeakingAudioRecording,
} from '../domain/speakingAudioStore';

export interface SpeakingAudioPlayerProps {
  audioRecordingId?: string;
  audioExpiresAt?: string;
  label?: string;
}

export function SpeakingAudioPlayer({
  audioRecordingId,
  audioExpiresAt,
  label = 'Sent to teacher',
}: SpeakingAudioPlayerProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const expiry = computeAudioExpiryLabel(audioExpiresAt, nowMs);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (!audioRecordingId || expiry.expired) {
      setUrl(null);
      return undefined;
    }
    setLoading(true);
    void loadSpeakingAudioRecording(audioRecordingId).then((rec) => {
      if (!active) return;
      setLoading(false);
      if (rec?.blob && typeof URL.createObjectURL === 'function') {
        objectUrl = URL.createObjectURL(rec.blob);
        setUrl(objectUrl);
      } else {
        setUrl(null);
      }
    });
    return () => {
      active = false;
      if (objectUrl && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [audioRecordingId, expiry.expired]);

  if (!audioRecordingId && !audioExpiresAt) return null;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        padding: '10px 12px',
        borderRadius: 'var(--radius-control)',
        background: 'var(--bg-pill)',
        border: '1px solid var(--border-control)',
      }}
    >
      {!expiry.expired && url && (
        <audio controls preload="none" src={url} style={{ width: '100%', maxWidth: '420px' }} />
      )}
      {!expiry.expired && loading && (
        <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
          Loading saved audio recording...
        </span>
      )}
      {!expiry.expired && !loading && !url && (
        <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
          Audio recording saved locally for 3 months on the device where it was recorded.
        </span>
      )}
      <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
        <span
          className={`status-tag ${expiry.expired ? 'status-tag-blocked' : 'status-tag-passed'}`}
          style={{ fontSize: '0.74rem' }}
        >
          {expiry.expired ? 'Audio Expired' : 'Saved 3 Months'}
        </span>
        <span
          style={{
            fontSize: '0.78rem',
            color: expiry.expired ? 'var(--accent-orange-text)' : 'var(--text-muted)',
            fontFamily: 'var(--font-mono)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {label} · {expiry.label}
        </span>
      </div>
    </div>
  );
}
