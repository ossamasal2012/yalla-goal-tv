import { LOCKOUT_TIERS_MS, MAX_FAILED_ATTEMPTS, STORAGE_KEYS } from './constants';
import type {
  AspectMode,
  DisplayMode,
  ExtraAudioProfile,
  IntroMode,
  RecentItem,
} from '../types';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

/* ===== Favorites ===== */
export function loadFavorites(): string[] {
  const arr = readJson<unknown>(STORAGE_KEYS.FAVORITES, []);
  return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
}

export function saveFavorites(favs: string[]): void {
  writeJson(STORAGE_KEYS.FAVORITES, favs);
}

/* ===== Recent Channels ===== */
export function loadRecents(): RecentItem[] {
  const arr = readJson<unknown>(STORAGE_KEYS.RECENT, []);
  return Array.isArray(arr) ? (arr as RecentItem[]).slice(0, 20) : [];
}

export function pushRecent(item: Omit<RecentItem, 'playedAt'>): RecentItem[] {
  const current = loadRecents().filter((r) => r.name !== item.name);
  const next: RecentItem[] = [{ ...item, playedAt: Date.now() }, ...current].slice(0, 20);
  writeJson(STORAGE_KEYS.RECENT, next);
  return next;
}

export function clearRecents(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.RECENT);
  } catch {}
}

/* ===== Display / Intro / Aspect / Volume ===== */
export function loadDisplayMode(): DisplayMode {
  try {
    const v = localStorage.getItem(STORAGE_KEYS.DISPLAY_MODE);
    return v === 'text' ? 'text' : 'icons';
  } catch {
    return 'icons';
  }
}

export function saveDisplayMode(mode: DisplayMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.DISPLAY_MODE, mode);
  } catch {}
}

export function loadIntroMode(): IntroMode {
  try {
    const v = localStorage.getItem(STORAGE_KEYS.INTRO_MODE);
    return v === 'video' ? 'video' : 'classic';
  } catch {
    return 'classic';
  }
}

export function saveIntroMode(mode: IntroMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.INTRO_MODE, mode);
  } catch {}
}

export function loadAspectMode(): AspectMode {
  try {
    const v = localStorage.getItem(STORAGE_KEYS.ASPECT_MODE);
    return v === 'fill' || v === 'zoom' ? v : 'fit';
  } catch {
    return 'fit';
  }
}

export function saveAspectMode(mode: AspectMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.ASPECT_MODE, mode);
  } catch {}
}

/* ===== Resume Playback Positions ===== */
interface PositionEntry {
  pos: number;
  dur: number;
  at: number;
}

export function getResumePosition(key?: string): number {
  if (!key) return 0;
  const map = readJson<Record<string, PositionEntry>>(STORAGE_KEYS.RESUME_POSITIONS, {});
  const entry = map[key];
  if (!entry || entry.pos < 10) return 0;
  if (entry.dur > 0 && entry.pos / entry.dur > 0.94) return 0;
  return entry.pos;
}

export function saveResumePosition(key: string | undefined, pos: number, dur: number): void {
  if (!key || !Number.isFinite(pos) || pos < 5) return;
  const map = readJson<Record<string, PositionEntry>>(STORAGE_KEYS.RESUME_POSITIONS, {});
  if (dur > 0 && pos / dur > 0.95) {
    delete map[key];
  } else {
    map[key] = { pos: Math.floor(pos), dur: Math.floor(dur || 0), at: Date.now() };
  }
  const keys = Object.keys(map);
  if (keys.length > 150) {
    keys
      .sort((a, b) => (map[a].at || 0) - (map[b].at || 0))
      .slice(0, keys.length - 150)
      .forEach((k) => delete map[k]);
  }
  writeJson(STORAGE_KEYS.RESUME_POSITIONS, map);
}

export function clearResumePositions(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.RESUME_POSITIONS);
  } catch {}
}

/* ===== Extra Audio Profiles ===== */
export function loadExtraAudioProfile(key?: string): ExtraAudioProfile | null {
  if (!key) return null;
  const map = readJson<Record<string, ExtraAudioProfile>>(STORAGE_KEYS.EXTRA_AUDIO, {});
  return map[key] || null;
}

export function saveExtraAudioProfile(key: string, profile: ExtraAudioProfile): void {
  if (!key) return;
  const map = readJson<Record<string, ExtraAudioProfile>>(STORAGE_KEYS.EXTRA_AUDIO, {});
  map[key] = { ...profile, updatedAt: Date.now() };
  const keys = Object.keys(map);
  if (keys.length > 100) {
    keys
      .sort((a, b) => (map[a].updatedAt || 0) - (map[b].updatedAt || 0))
      .slice(0, keys.length - 100)
      .forEach((k) => delete map[k]);
  }
  writeJson(STORAGE_KEYS.EXTRA_AUDIO, map);
}

export function deleteExtraAudioProfile(key: string): void {
  if (!key) return;
  const map = readJson<Record<string, ExtraAudioProfile>>(STORAGE_KEYS.EXTRA_AUDIO, {});
  delete map[key];
  writeJson(STORAGE_KEYS.EXTRA_AUDIO, map);
}

/* ===== Auth & Progressive Lockout (mirrors WebAppInterface.java) ===== */
export function isAuthUnlocked(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.AUTH_OK) === '1';
  } catch {
    return false;
  }
}

export function setAuthUnlocked(): void {
  try {
    localStorage.setItem(STORAGE_KEYS.AUTH_OK, '1');
    localStorage.setItem(STORAGE_KEYS.AUTH_FAILED, '0');
    localStorage.setItem(STORAGE_KEYS.AUTH_LOCK_UNTIL, '0');
    localStorage.setItem(STORAGE_KEYS.AUTH_LOCK_LEVEL, '0');
  } catch {}
}

export function getAuthLockRemainingMs(): number {
  try {
    const until = Number(localStorage.getItem(STORAGE_KEYS.AUTH_LOCK_UNTIL) || '0');
    const rem = until - Date.now();
    return rem > 0 ? rem : 0;
  } catch {
    return 0;
  }
}

export function recordFailedPinAttempt(): { remainingMs: number; attemptsLeft: number } {
  try {
    const failed = Number(localStorage.getItem(STORAGE_KEYS.AUTH_FAILED) || '0') + 1;
    if (failed >= MAX_FAILED_ATTEMPTS) {
      const level = Number(localStorage.getItem(STORAGE_KEYS.AUTH_LOCK_LEVEL) || '0');
      const dur = LOCKOUT_TIERS_MS[Math.min(level, LOCKOUT_TIERS_MS.length - 1)];
      const until = Date.now() + dur;
      localStorage.setItem(STORAGE_KEYS.AUTH_FAILED, '0');
      localStorage.setItem(STORAGE_KEYS.AUTH_LOCK_LEVEL, String(level + 1));
      localStorage.setItem(STORAGE_KEYS.AUTH_LOCK_UNTIL, String(until));
      return { remainingMs: dur, attemptsLeft: 0 };
    }
    localStorage.setItem(STORAGE_KEYS.AUTH_FAILED, String(failed));
    return { remainingMs: 0, attemptsLeft: MAX_FAILED_ATTEMPTS - failed };
  } catch {
    return { remainingMs: 0, attemptsLeft: 1 };
  }
}
