import type { Channel, PlayRequest } from '../types';

export interface NativeAudioEntry {
  name: string;
  url: string;
}

export interface NativeAudioCatalog {
  radio: NativeAudioEntry[];
  quran: NativeAudioEntry[];
  poems: NativeAudioEntry[];
  live: NativeAudioEntry[];
}

interface YallaTvBridgeInterface {
  isNativePlayerAvailable?: () => boolean;
  getAppVersion?: () => string;
  checkForUpdates?: () => void;
  playNative?: (jsonPayload: string) => void;
}

declare global {
  interface Window {
    YallaTV?: YallaTvBridgeInterface;
    __ygToggleFavorite?: (channelName: string) => void;
  }
}

export function isNativeExoPlayerAvailable(): boolean {
  try {
    return Boolean(window.YallaTV && typeof window.YallaTV.playNative === 'function');
  } catch {
    return false;
  }
}

function packCatalog(list: Channel[], limit = 40): NativeAudioEntry[] {
  const out: NativeAudioEntry[] = [];
  for (let i = 0; i < list.length && out.length < limit; i++) {
    const ch = list[i];
    const direct = ch.servers.find((s) => s.type === 'v' && s.url);
    if (direct) {
      out.push({ name: ch.name, url: direct.url });
    }
  }
  return out;
}

export function launchNativeExoPlayer(
  req: PlayRequest,
  opts?: {
    isFav?: boolean;
    channelName?: string;
    audioCatalog?: {
      radio: Channel[];
      quran: Channel[];
      poems: Channel[];
      live: Channel[];
    };
  }
): boolean {
  if (!isNativeExoPlayerAvailable() || !window.YallaTV?.playNative) return false;
  try {
    const payload = JSON.stringify({
      title: req.title,
      subtitle: req.subtitle || '',
      url: req.url,
      apiUrl: req.apiUrl || '',
      servers: req.servers || [],
      serverIndex: req.serverIndex || 0,
      isLive: Boolean(req.isLive),
      isAudio: Boolean(req.isAudio),
      isQuran: Boolean(req.isQuran),
      isFav: Boolean(opts?.isFav),
      channelName: opts?.channelName || req.channelMeta?.name || '',
      resumeKey: req.resumeKey || '',
      audioCatalog: opts?.audioCatalog
        ? {
            radio: packCatalog(opts.audioCatalog.radio, 40),
            quran: packCatalog(opts.audioCatalog.quran, 50),
            poems: packCatalog(opts.audioCatalog.poems, 40),
            live: packCatalog(opts.audioCatalog.live, 40),
          }
        : undefined,
    });
    window.YallaTV.playNative(payload);
    return true;
  } catch {
    return false;
  }
}
