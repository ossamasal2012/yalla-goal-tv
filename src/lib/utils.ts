import type { Channel, ServerSource } from '../types';

export function toLatinDigits(str: string): string {
  return String(str || '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
}

export function normalizeArabic(text: string): string {
  if (!text) return '';
  return toLatinDigits(String(text))
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/گ|ك/g, 'ك')
    .replace(/\s+/g, ' ')
    .trim();
}

export function shortHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function kitIndex(name: string): number {
  let h = 0;
  const s = name || '';
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % 8;
}

export function kitClass(name: string): string {
  return `kit-${kitIndex(name)}`;
}

export function nameInitials(name: string): string {
  const clean = (name || '').replace(/[()\[\]\-_|/]/g, ' ').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (!parts.length) return 'YG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function parseRate(val: unknown): number {
  if (val === null || val === undefined) return 0;
  const num = parseFloat(toLatinDigits(String(val)).replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(10, Math.round(num * 10) / 10);
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function formatLockRemaining(ms: number): string {
  const totalMinutes = Math.max(1, Math.ceil(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes} دقيقة`;
  if (minutes === 0) return `${hours} ساعة`;
  return `${hours} ساعة و ${minutes} دقيقة`;
}

export function extractYouTubeId(url: string): string | null {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/live\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = url.match(re);
    if (m && m[1]) return m[1];
  }
  return null;
}

export function isYouTubeUrl(url: string): boolean {
  return Boolean(extractYouTubeId(url));
}

export function toYouTubeEmbedUrl(url: string, proxyBase: string): string {
  const id = extractYouTubeId(url);
  if (!id) return url;
  return `${proxyBase}?id=${encodeURIComponent(id)}`;
}

export function isQuranTitle(title: string): boolean {
  const n = normalizeArabic(title);
  return (
    n.includes('قران') ||
    n.includes('القران') ||
    n.includes('تلاو') ||
    n.includes('قارئ') ||
    n.includes('سوره') ||
    n.includes('ختمه') ||
    n.includes('quran')
  );
}

export function isHlsUrl(url: string): boolean {
  const clean = (url || '').split('?')[0].toLowerCase();
  return clean.endsWith('.m3u8') || clean.includes('.m3u8');
}

export function isAudioUrl(url: string): boolean {
  const clean = (url || '').split('?')[0].toLowerCase();
  return /\.(mp3|aac|ogg|wav|flac|m4a|opus)(\b|$)/.test(clean);
}

export function pickStr(obj: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return '';
}

export function extractYear(raw: string): string {
  const m = toLatinDigits(raw || '').match(/\b(19|20)\d{2}\b/);
  return m ? m[0] : '';
}

export function buildFallbackUrls(rawUrl: string): string[] {
  try {
    const u = new URL(rawUrl);
    const parts = u.pathname.split('/').filter(Boolean);
    let user: string, repo: string, branch: string, filePath: string;
    if (parts[2] === 'refs' && parts[3] === 'heads') {
      user = parts[0];
      repo = parts[1];
      branch = parts[4];
      filePath = parts.slice(5).join('/');
    } else if (u.hostname === 'raw.githubusercontent.com' && parts.length >= 4) {
      user = parts[0];
      repo = parts[1];
      branch = parts[2];
      filePath = parts.slice(3).join('/');
    } else {
      return [];
    }
    if (!user || !repo || !branch || !filePath) return [];
    return [
      `https://cdn.jsdelivr.net/gh/${user}/${repo}@${branch}/${filePath}`,
      `https://raw.githack.com/${user}/${repo}/${branch}/${filePath}`,
    ];
  } catch {
    return [];
  }
}

export async function fetchJsonRobust<T = unknown>(
  url: string,
  opts: { retries?: number; timeoutMs?: number } = {}
): Promise<T> {
  const { retries = 1, timeoutMs = 9000 } = opts;
  const candidates = [url, ...buildFallbackUrls(url)];
  let lastError: unknown = null;

  for (const candidateUrl of candidates) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        const sep = candidateUrl.includes('?') ? '&' : '?';
        const bustedUrl = `${candidateUrl}${sep}_=${Date.now()}`;
        const res = await fetch(bustedUrl, { cache: 'no-store', signal: controller.signal });
        window.clearTimeout(timer);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        return JSON.parse(text) as T;
      } catch (err) {
        window.clearTimeout(timer);
        lastError = err;
        if (attempt < retries) {
          await new Promise((r) => window.setTimeout(r, 450 * (attempt + 1)));
        }
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('تعذر تحميل البيانات من المصدر');
}

/**
 * Resolves expiring token API stream URLs using the same contract as ApiUrlRefresher.java
 */
export async function resolveStreamUrl(apiUrl: string, timeoutMs = 8000): Promise<string> {
  if (!apiUrl || !/^https?:\/\//i.test(apiUrl)) {
    throw new Error('رابط التحديث غير صالح');
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(apiUrl, {
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      cache: 'no-store',
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { ok?: boolean; stream_url?: string; url?: string; error?: string };
    if (json.ok === false) throw new Error(json.error || 'انتهت صلاحية القناة من المصدر');
    const resolved = (json.stream_url || json.url || '').trim();
    if (!/^https?:\/\//i.test(resolved)) {
      throw new Error('لم يرجع المصدر رابط بث صالح');
    }
    return resolved;
  } catch (err) {
    window.clearTimeout(timer);
    throw err instanceof Error ? err : new Error('تعذر تجديد رابط البث');
  }
}

export function normalizeServerList(raw: unknown): ServerSource[] {
  const out: ServerSource[] = [];
  if (!Array.isArray(raw)) return out;
  raw.forEach((s, i) => {
    if (typeof s === 'string') {
      const url = s.trim();
      if (url) out.push({ type: 'v', url, label: `سيرفر ${i + 1}` });
      return;
    }
    if (!s || typeof s !== 'object') return;
    const obj = s as Record<string, unknown>;
    const url = pickStr(obj, ['url', 'u', 'link', 'src']);
    if (!url) return;
    const rawType = pickStr(obj, ['type', 't']).toLowerCase();
    const type: ServerSource['type'] =
      rawType === 'i' || rawType === 'iframe' || rawType === 'embed'
        ? 'i'
        : rawType === 'a' || rawType === 'api'
        ? 'a'
        : 'v';
    const label = pickStr(obj, ['label', 'name', 'n', 'q', 'quality']) || `سيرفر ${i + 1}`;
    out.push({ type, url, label });
  });
  return out;
}

function normalizeServerType(raw: string): ServerSource['type'] {
  const t = (raw || '').trim().toLowerCase();
  if (t === 'i' || t === 'iframe' || t === 'embed') return 'i';
  if (t === 'a' || t === 'api') return 'a';
  return 'v';
}

const SERVER_TYPE_TOKENS = new Set(['v', 'a', 'i', 'iframe', 'embed', 'api']);

export function normalizeChannelsJson(
  raw: unknown,
  kind: Channel['kind'] = 'live',
  defaultCategory = 'عام'
): Channel[] {
  if (!Array.isArray(raw)) return [];
  const result: Channel[] = [];
  raw.forEach((entry, idx) => {
    // Support compact tuple format used by quran.json and peoms.json:
    // [name, url, category, type, logo?] OR [name, url, type]
    if (Array.isArray(entry)) {
      const name = String(entry[0] ?? '').trim();
      const url = String(entry[1] ?? '').trim();
      if (!name || !url) return;

      let category = defaultCategory;
      let type: ServerSource['type'] = 'v';
      let logo = '';

      if (entry.length === 3) {
        const third = String(entry[2] ?? '').trim();
        if (SERVER_TYPE_TOKENS.has(third.toLowerCase())) {
          type = normalizeServerType(third);
        } else if (third) {
          category = third;
        }
      } else {
        const third = String(entry[2] ?? '').trim();
        const fourth = String(entry[3] ?? '').trim();
        if (third) category = third;
        if (fourth) type = normalizeServerType(fourth);
        if (entry.length >= 5) logo = String(entry[4] ?? '').trim();
      }

      const servers: ServerSource[] = [{ type, url, label: 'السيرفر الرئيسي' }];
      const id = `${kind}-${shortHash(`${name}|${category}|${url}|${idx}`)}`;
      result.push({ id, name, logo, category, servers, kind });
      return;
    }

    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Record<string, unknown>;
    const name = pickStr(obj, ['n', 'name', 'title']);
    if (!name) return;
    const logo = pickStr(obj, ['logo', 'icon', 'img', 'image', 'poster']);
    const category = pickStr(obj, ['c', 'category', 'cat', 'group']) || defaultCategory;
    let servers = normalizeServerList(obj.s ?? obj.servers);
    if (!servers.length) {
      const directUrl = pickStr(obj, ['url', 'u', 'link', 'src']);
      if (directUrl) {
        const type = normalizeServerType(pickStr(obj, ['type', 't']));
        servers = [{ type, url: directUrl, label: 'السيرفر الرئيسي' }];
      }
    }
    if (!servers.length) return;
    const id = `${kind}-${shortHash(`${name}|${category}|${servers[0].url}|${idx}`)}`;
    result.push({ id, name, logo, category, servers, kind });
  });
  return result;
}

/**
 * Computes SHA-256 hex digest using Web Crypto API (with graceful fallback error if unavailable)
 */
export async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  throw new Error('متصفح التلفاز لا يدعم التشفير الآمن Web Crypto');
}
