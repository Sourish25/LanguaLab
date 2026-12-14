import { describe, expect, it } from 'vitest';
import { parseYouTubeUrl } from '../domain/youtube';

describe('parseYouTubeUrl', () => {
  it('parses standard watch, short share, embed, mobile, and shorts YouTube URLs', () => {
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
  });

  it('rejects non-YouTube domains, javascript URIs, and malformed IDs', () => {
    expect(parseYouTubeUrl('')).toBeNull();
    expect(parseYouTubeUrl('javascript:alert(1)')).toBeNull();
    expect(parseYouTubeUrl('https://vimeo.com/123456789')).toBeNull();
    expect(parseYouTubeUrl('https://evil-youtube.com/watch?v=XakoA2D0Okw')).toBeNull();
    expect(parseYouTubeUrl('https://www.youtube.com/watch?v=too_short')).toBeNull();
  });
});
