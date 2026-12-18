export interface ParsedYouTubeUrl {
  videoId: string;
  watchUrl: string;
  embedUrl: string;
}

const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export function getYouTubeEmbedUrl(
  videoId: string,
  mode: 'nocookie' | 'standard' = 'nocookie',
): string {
  const host = mode === 'standard' ? 'https://www.youtube.com' : 'https://www.youtube-nocookie.com';
  return `${host}/embed/${videoId}?rel=0`;
}

export function parseYouTubeUrl(rawUrl: string): ParsedYouTubeUrl | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let normalizedInput = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(normalizedInput)) {
    const firstSegment = normalizedInput.split('/')[0]?.toLowerCase() ?? '';
    if (ALLOWED_HOSTS.has(firstSegment)) {
      normalizedInput = `https://${normalizedInput}`;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(normalizedInput);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    return null;
  }

  let candidateId: string | null = null;

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const segments = parsed.pathname.split('/').filter(Boolean);
    candidateId = segments[0] ?? null;
  } else {
    const vParam = parsed.searchParams.get('v');
    if (vParam) {
      candidateId = vParam;
    } else {
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        segments.length >= 2 &&
        (segments[0] === 'embed' ||
          segments[0] === 'shorts' ||
          segments[0] === 'live' ||
          segments[0] === 'v')
      ) {
        candidateId = segments[1];
      }
    }
  }

  if (!candidateId || !YOUTUBE_ID_PATTERN.test(candidateId)) {
    return null;
  }

  return {
    videoId: candidateId,
    watchUrl: `https://www.youtube.com/watch?v=${candidateId}`,
    embedUrl: getYouTubeEmbedUrl(candidateId, 'nocookie'),
  };
}
