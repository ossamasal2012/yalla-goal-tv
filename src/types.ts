export interface ServerSource {
  /** 'v' = direct video/audio/HLS URL, 'i' = iframe embed, 'a' = JSON refresh API URL */
  type: 'v' | 'i' | 'a';
  url: string;
  label?: string;
}

export interface Channel {
  id: string;
  name: string;
  logo: string;
  category: string;
  servers: ServerSource[];
  kind?: 'live' | 'quran' | 'poems' | 'radio';
  /** Optional raw refresh URL if server type is 'a' */
  apiUrl?: string;
}

export interface XtreamServer {
  id: string;
  name: string;
  host: string;
  username: string;
  password: string;
  /** Optional flags from xtream.json / films.json / Series.json */
  label?: string;
  onlyLive?: boolean;
  onlyVod?: boolean;
  onlySeries?: boolean;
  sources: Array<'xtream' | 'films' | 'series'>;
}

export interface XtreamAccountInfo {
  status: string;
  expDate: string | null;
  isTrial: boolean;
  activeCons: number;
  maxCons: number;
  message?: string;
}

export interface XtreamCategory {
  id: string;
  name: string;
}

export type XtreamContentKind = 'live' | 'movie' | 'series';

export interface XtreamStreamItem {
  id: string;
  name: string;
  icon: string;
  categoryId: string;
  extension?: string;
  rating?: number;
  year?: string;
  streamUrl?: string;
  kind: XtreamContentKind;
  serverId: string;
}

export interface XtreamVodInfo {
  name: string;
  poster: string;
  backdrop: string;
  plot: string;
  cast: string;
  director: string;
  genre: string;
  year: string;
  duration: string;
  rating: number;
  trailer: string;
  containerExtension: string;
}

export interface XtreamEpisode {
  id: string;
  title: string;
  episodeNum: number;
  containerExtension: string;
  duration?: string;
  plot?: string;
  poster?: string;
  url: string;
  resumeKey: string;
}

export interface XtreamSeason {
  seasonNumber: number;
  name: string;
  episodes: XtreamEpisode[];
}

export interface XtreamSeriesInfo {
  name: string;
  poster: string;
  backdrop: string;
  plot: string;
  cast: string;
  director: string;
  genre: string;
  year: string;
  rating: number;
  trailer: string;
  seasons: XtreamSeason[];
}

export interface DirectEpisode {
  name: string;
  url?: string;
  servers: ServerSource[];
  poster?: string;
  duration?: string;
  rk: string;
}

export interface DirectSeason {
  name: string;
  episodes: DirectEpisode[];
}

export interface DirectMediaItem {
  kind: 'films' | 'series';
  source: 'direct';
  id: string;
  name: string;
  poster: string;
  plot: string;
  genre: string;
  year: string;
  rate: number;
  servers: ServerSource[];
  seasons: DirectSeason[];
  rk: string;
}

export interface XtreamUnifiedMediaItem {
  kind: 'films' | 'series';
  source: 'xtream';
  id: string;
  name: string;
  poster: string;
  genre: string;
  year: string;
  rate: number;
  serverId: string;
  streamId: string;
  extension: string;
}

export type MediaCatalogItem = DirectMediaItem | XtreamUnifiedMediaItem;

export type ScreenRoute =
  | { screen: 'home' }
  | { screen: 'live'; category?: string }
  | { screen: 'films' }
  | { screen: 'series' }
  | { screen: 'search'; query?: string }
  | { screen: 'favorites' }
  | { screen: 'quran' }
  | { screen: 'poems' }
  | { screen: 'radio' }
  | { screen: 'xtream-list' }
  | { screen: 'xtream-server'; serverId: string }
  | { screen: 'xtream-categories'; serverId: string; kind: XtreamContentKind }
  | { screen: 'xtream-content'; serverId: string; kind: XtreamContentKind; categoryId: string; categoryName: string }
  | { screen: 'xtream-vod-detail'; serverId: string; streamId: string; name: string; icon?: string; extension?: string; rate?: number }
  | { screen: 'xtream-series'; serverId: string; seriesId: string; name: string; icon?: string; rate?: number }
  | { screen: 'direct-detail'; item: DirectMediaItem }
  | { screen: 'settings' };

export type DisplayMode = 'icons' | 'text';
export type IntroMode = 'video' | 'classic';
export type AspectMode = 'fit' | 'fill' | 'zoom';

export interface PlayRequest {
  title: string;
  subtitle?: string;
  url: string;
  apiUrl?: string;
  servers?: ServerSource[];
  serverIndex?: number;
  isLive?: boolean;
  isAudio?: boolean;
  isQuran?: boolean;
  poster?: string;
  logo?: string;
  resumeKey?: string;
  favId?: string;
  channelMeta?: Channel;
}

export interface IframeRequest {
  title: string;
  url: string;
  servers?: ServerSource[];
  serverIndex?: number;
  isYouTube?: boolean;
}

export interface ExtraAudioProfile {
  type: 'u' | 'f';
  source: string;
  name: string;
  originalVolumePct: number;
  extraVolumePct: number;
  originalMuted: boolean;
  extraMuted: boolean;
  updatedAt: number;
}

export interface ServerChooserState {
  title: string;
  subtitle?: string;
  servers: ServerSource[];
  isLive?: boolean;
  isAudio?: boolean;
  isQuran?: boolean;
  poster?: string;
  logo?: string;
  resumeKey?: string;
  channelMeta?: Channel;
}

export interface ToastItem {
  id: number;
  message: string;
  tone?: 'info' | 'ok' | 'warn' | 'bad';
}

export interface RecentItem {
  id: string;
  name: string;
  logo: string;
  category: string;
  kind: 'live' | 'quran' | 'poems' | 'radio';
  servers: ServerSource[];
  playedAt: number;
}
