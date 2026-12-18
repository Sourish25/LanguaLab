import { describe, expect, it } from 'vitest';
import { getYouTubeEmbedUrl, parseYouTubeUrl } from '../domain/youtube';

describe('parseYouTubeUrl', () => {
  it('parses standard watch, short share, embed, mobile, shorts, /v/, and scheme-less YouTube URLs', () => {
    const watch = parseYouTubeUrl('https://www.youtube.com/watch?v=XakoA2D0Okw&t=12s');
    expect(watch).toEqual({
      videoId: 'XakoA2D0Okw',
      watchUrl: 'https://www.youtube.com/watch?v=XakoA2D0Okw',
      embedUrl: 'https://www.youtube-nocookie.com/embed/XakoA2D0Okw?rel=0',
    });

    const shortLink = parseYouTubeUrl('https://youtu.be/54prMaPn5Ls?si=abc');
    expect(shortLink?.videoId).toBe('54prMaPn5Ls');

    const shorts = parseYouTubeUrl('https://www.youtube.com/shorts/65I_1sgTMLE');
    expect(shorts?.videoId).toBe('65I_1sgTMLE');

    const mobile = parseYouTubeUrl('https://m.youtube.com/watch?v=yHNOHXFbP78');
    expect(mobile?.videoId).toBe('yHNOHXFbP78');

    const legacyV = parseYouTubeUrl('https://www.youtube.com/v/XakoA2D0Okw');
    expect(legacyV?.videoId).toBe('XakoA2D0Okw');

    const schemelessShort = parseYouTubeUrl('youtu.be/XakoA2D0Okw?si=xyz');
    expect(schemelessShort?.videoId).toBe('XakoA2D0Okw');
    expect(schemelessShort?.embedUrl).toBe('https://www.youtube-nocookie.com/embed/XakoA2D0Okw?rel=0');

    const schemelessWatch = parseYouTubeUrl('www.youtube.com/watch?v=54prMaPn5Ls');
    expect(schemelessWatch?.videoId).toBe('54prMaPn5Ls');

    const schemelessShorts = parseYouTubeUrl('youtube.com/shorts/65I_1sgTMLE');
    expect(schemelessShorts?.videoId).toBe('65I_1sgTMLE');
  });

  it('builds nocookie and standard embed URLs and rejects invalid inputs', () => {
    expect(getYouTubeEmbedUrl('XakoA2D0Okw')).toBe('https://www.youtube-nocookie.com/embed/XakoA2D0Okw?rel=0');
    expect(getYouTubeEmbedUrl('XakoA2D0Okw', 'nocookie')).toBe(
      'https://www.youtube-nocookie.com/embed/XakoA2D0Okw?rel=0',
    );
    expect(getYouTubeEmbedUrl('XakoA2D0Okw', 'standard')).toBe(
      'https://www.youtube.com/embed/XakoA2D0Okw?rel=0',
    );

    expect(parseYouTubeUrl('')).toBeNull();
    expect(parseYouTubeUrl('javascript:alert(1)')).toBeNull();
    expect(parseYouTubeUrl('https://vimeo.com/123456789')).toBeNull();
    expect(parseYouTubeUrl('https://evil-youtube.com/watch?v=XakoA2D0Okw')).toBeNull();
    expect(parseYouTubeUrl('evil-youtube.com/watch?v=XakoA2D0Okw')).toBeNull();
    expect(parseYouTubeUrl('https://www.youtube.com/watch?v=too_short')).toBeNull();
  });
});
