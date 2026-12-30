export interface ParsedBranchVideo {
  type: 'iframe' | 'mp4' | 'external';
  src: string;
}

export function parseVideoEmbed(url: string | null | undefined): ParsedBranchVideo | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const watchId = parsed.searchParams.get('v');
      if (watchId && /^[a-zA-Z0-9_-]{6,20}$/.test(watchId)) {
        return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${watchId}` };
      }
      const shortsMatch = parsed.pathname.match(/^\/(shorts|embed)\/([a-zA-Z0-9_-]{6,20})/);
      if (shortsMatch?.[2]) {
        return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${shortsMatch[2]}` };
      }
    }
    if (host === 'youtu.be') {
      const shortId = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (shortId && /^[a-zA-Z0-9_-]{6,20}$/.test(shortId)) {
        return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${shortId}` };
      }
    }
    if (host === 'vimeo.com') {
      const vimeoId = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (vimeoId && /^\d+$/.test(vimeoId)) {
        return { type: 'iframe', src: `https://player.vimeo.com/video/${vimeoId}` };
      }
    }
    if (/\.(mp4|webm)(\?.*)?$/i.test(parsed.pathname)) {
      return { type: 'mp4', src: trimmed };
    }
    return { type: 'external', src: trimmed };
  } catch {
    return null;
  }
}
