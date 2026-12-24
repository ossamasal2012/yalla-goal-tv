import type {
  DirectEpisode,
  DirectMediaItem,
  DirectSeason,
  XtreamAccountInfo,
  XtreamCategory,
  XtreamContentKind,
  XtreamEpisode,
  XtreamSeason,
  XtreamSeriesInfo,
  XtreamServer,
  XtreamStreamItem,
  XtreamUnifiedMediaItem,
  XtreamVodInfo,
} from '../types';
import {
  extractYear,
  normalizeServerList,
  parseRate,
  pickStr,
  shortHash,
} from './utils';

const apiCache = new Map<string, { ts: number; data: unknown }>();
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 16;
const MAX_CACHED_ARRAY_LEN = 250;
const MAX_CATALOG_PER_SERVER = 800;

export function clearXtreamApiCache(): void {
  apiCache.clear();
}

function normalizeHost(host: string): string {
  let h = (host || '').trim().replace(/\/+$/, '');
  if (h && !/^https?:\/\//i.test(h)) h = `http://${h}`;
  return h;
}

export function serverDedupKey(host: string, username: string, password: string): string {
  return `${normalizeHost(host).toLowerCase()}|${username.trim()}|${password.trim()}`;
}

export function parseRawXtreamServer(
  raw: Record<string, unknown>,
  source: 'xtream' | 'films' | 'series'
): XtreamServer | null {
  const host = normalizeHost(pickStr(raw, ['host', 'url', 'server', 'dns']));
  const username = pickStr(raw, ['username', 'user', 'u']);
  const password = pickStr(raw, ['password', 'pass', 'p']);
  if (!host || !username || !password) return null;
  const key = serverDedupKey(host, username, password);
  const name =
    pickStr(raw, ['name', 'n', 'title', 'label']) ||
    host.replace(/^https?:\/\//i, '').split('/')[0] ||
    'سيرفر Xtream';
  return {
    id: `xt-${shortHash(key)}`,
    name,
    host,
    username,
    password,
    label: pickStr(raw, ['label', 'note', 'desc']),
    sources: [source],
  };
}

export function mergeXtreamRegistry(
  xtreamRaw: unknown,
  filmsRaw: unknown,
  seriesRaw: unknown
): {
  servers: XtreamServer[];
  filmServerIds: string[];
  seriesServerIds: string[];
  directFilms: DirectMediaItem[];
  directSeries: DirectMediaItem[];
} {
  const byKey = new Map<string, XtreamServer>();
  const filmServerIds: string[] = [];
  const seriesServerIds: string[] = [];
  const directFilms: DirectMediaItem[] = [];
  const directSeries: DirectMediaItem[] = [];

  const registerServer = (
    raw: Record<string, unknown>,
    source: 'xtream' | 'films' | 'series'
  ): XtreamServer | null => {
    const parsed = parseRawXtreamServer(raw, source);
    if (!parsed) return null;
    const key = serverDedupKey(parsed.host, parsed.username, parsed.password);
    const existing = byKey.get(key);
    if (existing) {
      if (!existing.sources.includes(source)) existing.sources.push(source);
      if (source === 'xtream' && parsed.name) existing.name = parsed.name;
      return existing;
    }
    byKey.set(key, parsed);
    return parsed;
  };

  if (Array.isArray(xtreamRaw)) {
    xtreamRaw.forEach((item) => {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        registerServer(item as Record<string, unknown>, 'xtream');
      }
    });
  }

  const processMediaSource = (rawList: unknown, kind: 'films' | 'series') => {
    if (!Array.isArray(rawList)) return;
    rawList.forEach((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
      const obj = entry as Record<string, unknown>;
      if (typeof obj.host === 'string' && obj.host.trim()) {
        const srv = registerServer(obj, kind);
        if (srv) {
          const target = kind === 'films' ? filmServerIds : seriesServerIds;
          if (!target.includes(srv.id)) target.push(srv.id);
        }
        return;
      }
      const direct = normalizeDirectMedia(obj, kind);
      if (direct) {
        if (kind === 'films') directFilms.push(direct);
        else directSeries.push(direct);
      }
    });
  };

  processMediaSource(filmsRaw, 'films');
  processMediaSource(seriesRaw, 'series');

  return {
    servers: Array.from(byKey.values()),
    filmServerIds,
    seriesServerIds,
    directFilms,
    directSeries,
  };
}

function normalizeDirectEpisodes(raw: unknown, prefix: string): DirectEpisode[] {
  if (!Array.isArray(raw)) return [];
  const out: DirectEpisode[] = [];
  raw.forEach((ep, i) => {
    if (!ep || typeof ep !== 'object') return;
    const obj = ep as Record<string, unknown>;
    const name = pickStr(obj, ['name', 'n', 'title']) || `الحلقة ${i + 1}`;
    let servers = normalizeServerList(obj.s ?? obj.servers);
    const directUrl = pickStr(obj, ['url', 'u', 'link', 'src']);
    if (!servers.length && directUrl) {
      servers = [{ type: 'v', url: directUrl, label: 'السيرفر الرئيسي' }];
    }
    if (!servers.length) return;
    out.push({
      name,
      url: servers[0].url,
      servers,
      poster: pickStr(obj, ['icon', 'poster', 'img', 'image']),
      duration: pickStr(obj, ['duration', 'time']),
      rk: shortHash(`${prefix}|${name}|${servers[0].url}`),
    });
  });
  return out;
}

export function normalizeDirectMedia(
  raw: Record<string, unknown>,
  kind: 'films' | 'series'
): DirectMediaItem | null {
  const name = pickStr(raw, ['name', 'n', 'title']);
  if (!name) return null;
  let servers = normalizeServerList(raw.s ?? raw.servers);
  if (!servers.length) {
    const directUrl = pickStr(raw, ['url', 'u', 'link', 'src']);
    if (directUrl) {
      const rawType = pickStr(raw, ['type', 't']).toLowerCase();
      servers = [
        {
          type: rawType === 'i' || rawType === 'iframe' ? 'i' : rawType === 'a' ? 'a' : 'v',
          url: directUrl,
          label: 'السيرفر الرئيسي',
        },
      ];
    }
  }

  const seasons: DirectSeason[] = [];
  if (kind === 'series') {
    if (Array.isArray(raw.seasons)) {
      raw.seasons.forEach((se, idx) => {
        if (!se || typeof se !== 'object') return;
        const sobj = se as Record<string, unknown>;
        const sName = pickStr(sobj, ['name', 'n', 'title']) || `الموسم ${idx + 1}`;
        const eps = normalizeDirectEpisodes(sobj.episodes, `${name}|${sName}`);
        if (eps.length) seasons.push({ name: sName, episodes: eps });
      });
    }
    if (!seasons.length && Array.isArray(raw.episodes)) {
      const eps = normalizeDirectEpisodes(raw.episodes, `${name}|eps`);
      if (eps.length) seasons.push({ name: 'الحلقات', episodes: eps });
    }
  }

  if (!servers.length && !seasons.length) return null;
  const rk = shortHash(`${kind}|${name}|${servers[0]?.url || seasons[0]?.episodes[0]?.url || ''}`);
  return {
    kind,
    source: 'direct',
    id: `dir-${rk}`,
    name,
    poster: pickStr(raw, ['icon', 'logo', 'poster', 'image', 'img', 'cover']),
    plot: pickStr(raw, ['description', 'desc', 'plot', 'about', 'd']),
    genre: Array.isArray(raw.genre)
      ? raw.genre.join('، ')
      : pickStr(raw, ['genre', 'category', 'c']),
    year: extractYear(pickStr(raw, ['year'])),
    rate: parseRate(raw.rate ?? raw.rating),
    servers,
    seasons,
    rk,
  };
}

function buildApiUrl(server: XtreamServer, params: Record<string, string> = {}): string {
  const qs = new URLSearchParams({
    username: server.username,
    password: server.password,
    ...params,
  });
  return `${server.host}/player_api.php?${qs.toString()}`;
}

async function xtreamFetch<T>(
  server: XtreamServer,
  params: Record<string, string> = {},
  timeoutMs = 11000
): Promise<T> {
  const url = buildApiUrl(server, params);
  const cached = apiCache.get(url);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data as T;
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as T;
    // Never retain massive raw catalog arrays (vod/series/live) in RAM cache on TV boxes
    const tooLarge = Array.isArray(json) && json.length > MAX_CACHED_ARRAY_LEN;
    if (!tooLarge) {
      if (apiCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = apiCache.keys().next().value;
        if (oldestKey !== undefined) apiCache.delete(oldestKey);
      }
      apiCache.set(url, { ts: Date.now(), data: json });
    }
    return json;
  } catch (err) {
    window.clearTimeout(timer);
    throw err instanceof Error ? err : new Error('تعذر الاتصال بسيرفر Xtream');
  }
}

export function buildXtreamStreamUrl(
  server: XtreamServer,
  kind: XtreamContentKind,
  streamId: string,
  ext?: string
): string {
  const user = encodeURIComponent(server.username);
  const pass = encodeURIComponent(server.password);
  if (kind === 'live') {
    return `${server.host}/live/${user}/${pass}/${streamId}.m3u8`;
  }
  if (kind === 'movie') {
    return `${server.host}/movie/${user}/${pass}/${streamId}.${ext || 'mp4'}`;
  }
  return `${server.host}/series/${user}/${pass}/${streamId}.${ext || 'mp4'}`;
}

export async function fetchXtreamAccount(server: XtreamServer): Promise<XtreamAccountInfo> {
  const res = await xtreamFetch<{ user_info?: Record<string, unknown> }>(server);
  const ui = res?.user_info || {};
  const expRaw = String(ui.exp_date || '');
  let expDate: string | null = null;
  if (expRaw && expRaw !== 'null' && expRaw !== '0' && /^\d+$/.test(expRaw)) {
    const ms = Number(expRaw) * 1000;
    expDate = new Date(ms).toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }
  return {
    status: String(ui.status || 'Unknown'),
    expDate,
    isTrial: String(ui.is_trial || '0') === '1',
    activeCons: Number(ui.active_cons || 0),
    maxCons: Number(ui.max_connections || 0),
    message: typeof ui.message === 'string' ? ui.message : undefined,
  };
}

export async function fetchXtreamCategories(
  server: XtreamServer,
  kind: XtreamContentKind
): Promise<XtreamCategory[]> {
  const action =
    kind === 'live'
      ? 'get_live_categories'
      : kind === 'movie'
      ? 'get_vod_categories'
      : 'get_series_categories';
  const raw = await xtreamFetch<Array<Record<string, unknown>>>(server, { action });
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c) => ({
      id: String(c.category_id ?? ''),
      name: String(c.category_name ?? '').trim() || 'غير مصنّف',
    }))
    .filter((c) => c.id);
}

export async function fetchXtreamStreams(
  server: XtreamServer,
  kind: XtreamContentKind,
  categoryId?: string
): Promise<XtreamStreamItem[]> {
  const action =
    kind === 'live'
      ? 'get_live_streams'
      : kind === 'movie'
      ? 'get_vod_streams'
      : 'get_series';
  const params: Record<string, string> = { action };
  if (categoryId && categoryId !== 'all') params.category_id = categoryId;
  const raw = await xtreamFetch<Array<Record<string, unknown>>>(server, params, 14000);
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      const id = String(kind === 'series' ? item.series_id ?? '' : item.stream_id ?? '');
      const name = String(item.name ?? '').trim();
      if (!id || !name) return null;
      const ext = pickStr(item, ['container_extension']) || (kind === 'live' ? 'm3u8' : 'mp4');
      return {
        id,
        name,
        icon: pickStr(item, ['stream_icon', 'cover', 'poster']),
        categoryId: String(item.category_id ?? ''),
        extension: ext,
        rating: parseRate(item.rating ?? item.rating_5based),
        year: extractYear(pickStr(item, ['year', 'releaseDate', 'releasedate', 'name'])),
        streamUrl: kind !== 'series' ? buildXtreamStreamUrl(server, kind, id, ext) : undefined,
        kind,
        serverId: server.id,
      } as XtreamStreamItem;
    })
    .filter((x): x is XtreamStreamItem => Boolean(x));
}

export async function fetchXtreamMediaCatalog(
  server: XtreamServer,
  kind: 'films' | 'series'
): Promise<XtreamUnifiedMediaItem[]> {
  const streams = await fetchXtreamStreams(server, kind === 'films' ? 'movie' : 'series');
  const limited =
    streams.length > MAX_CATALOG_PER_SERVER
      ? streams.slice(0, MAX_CATALOG_PER_SERVER)
      : streams;
  return limited.map((st) => ({
    kind,
    source: 'xtream',
    id: `xt-${server.id}-${kind}-${st.id}`,
    name: st.name,
    poster: st.icon,
    genre: '',
    year: st.year || '',
    rate: st.rating || 0,
    serverId: server.id,
    streamId: st.id,
    extension: st.extension || 'mp4',
  }));
}

export async function fetchXtreamVodInfo(
  server: XtreamServer,
  vodId: string
): Promise<XtreamVodInfo> {
  const res = await xtreamFetch<{
    info?: Record<string, unknown>;
    movie_data?: Record<string, unknown>;
  }>(server, { action: 'get_vod_info', vod_id: vodId });
  const info = res?.info || {};
  const md = res?.movie_data || {};
  const backdrops = Array.isArray(info.backdrop_path) ? info.backdrop_path : [];
  return {
    name: pickStr(info, ['name', 'o_name']) || pickStr(md, ['name']),
    poster: pickStr(info, ['movie_image', 'cover_big', 'poster']),
    backdrop: typeof backdrops[0] === 'string' ? backdrops[0] : pickStr(info, ['movie_image']),
    plot: pickStr(info, ['plot', 'description']),
    cast: pickStr(info, ['cast', 'actors']),
    director: pickStr(info, ['director']),
    genre: pickStr(info, ['genre']),
    year: extractYear(pickStr(info, ['releasedate', 'year'])),
    duration: pickStr(info, ['duration']),
    rating: parseRate(info.rating),
    trailer: pickStr(info, ['youtube_trailer']),
    containerExtension: pickStr(md, ['container_extension']) || 'mp4',
  };
}

export async function fetchXtreamSeriesInfo(
  server: XtreamServer,
  seriesId: string
): Promise<XtreamSeriesInfo> {
  const res = await xtreamFetch<{
    info?: Record<string, unknown>;
    episodes?: Record<string, Array<Record<string, unknown>>>;
  }>(server, { action: 'get_series_info', series_id: seriesId });
  const info = res?.info || {};
  const rawEps = res?.episodes || {};
  const backdrops = Array.isArray(info.backdrop_path) ? info.backdrop_path : [];

  const seasons: XtreamSeason[] = Object.keys(rawEps)
    .sort((a, b) => Number(a) - Number(b))
    .map((seasonKey) => {
      const sNum = Number(seasonKey) || 1;
      const list = Array.isArray(rawEps[seasonKey]) ? rawEps[seasonKey] : [];
      const episodes: XtreamEpisode[] = list
        .map((ep, idx): XtreamEpisode | null => {
          const id = String(ep.id ?? '');
          if (!id) return null;
          const ext = pickStr(ep, ['container_extension']) || 'mp4';
          const epNum = Number(ep.episode_num || idx + 1);
          const epInfo = (ep.info && typeof ep.info === 'object'
            ? (ep.info as Record<string, unknown>)
            : {}) as Record<string, unknown>;
          return {
            id,
            title: pickStr(ep, ['title']) || `الحلقة ${epNum}`,
            episodeNum: epNum,
            containerExtension: ext,
            duration: pickStr(epInfo, ['duration']) || undefined,
            plot: pickStr(epInfo, ['plot']) || undefined,
            poster: pickStr(epInfo, ['movie_image']) || undefined,
            url: buildXtreamStreamUrl(server, 'series', id, ext),
            resumeKey: `xt-ep-${server.id}-${seriesId}-${id}`,
          };
        })
        .filter((x): x is XtreamEpisode => x !== null);
      return {
        seasonNumber: sNum,
        name: `الموسم ${sNum}`,
        episodes,
      };
    })
    .filter((s) => s.episodes.length > 0);

  return {
    name: pickStr(info, ['name']),
    poster: pickStr(info, ['cover', 'poster']),
    backdrop: typeof backdrops[0] === 'string' ? backdrops[0] : pickStr(info, ['cover']),
    plot: pickStr(info, ['plot', 'description']),
    cast: pickStr(info, ['cast']),
    director: pickStr(info, ['director']),
    genre: pickStr(info, ['genre']),
    year: extractYear(pickStr(info, ['releaseDate', 'releasedate', 'year'])),
    rating: parseRate(info.rating),
    trailer: pickStr(info, ['youtube_trailer']),
    seasons,
  };
}
