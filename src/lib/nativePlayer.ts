import type { PlayRequest } from '../types';

interface YallaTvBridgeInterface {
  isNativePlayerAvailable?: () => boolean;
  getAppVersion?: () => string;
  playNative?: (jsonPayload: string) => void;
}

declare global {
  interface Window {
    YallaTV?: YallaTvBridgeInterface;
  }
}

export type PlayerEngine = 'exoplayer' | 'web';

const ENGINE_KEY = 'yalla_tv_player_engine';

export function isNativeExoPlayerAvailable(): boolean {
  try {
    return Boolean(window.YallaTV && typeof window.YallaTV.playNative === 'function');
  } catch {
    return false;
  }
}

export function loadPlayerEngine(): PlayerEngine {
  try {
    const saved = localStorage.getItem(ENGINE_KEY);
    if (saved === 'web' || saved === 'exoplayer') return saved;
  } catch {
    // ignore
  }
  return 'exoplayer';
}

export function savePlayerEngine(engine: PlayerEngine): void {
  try {
    localStorage.setItem(ENGINE_KEY, engine);
  } catch {
    // ignore
  }
}

export function launchNativeExoPlayer(req: PlayRequest): boolean {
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
      resumeKey: req.resumeKey || '',
    });
    window.YallaTV.playNative(payload);
    return true;
  } catch {
    return false;
  }
}
