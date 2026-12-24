import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FILMS_JSON_URL,
  MAIN_CHANNELS_URL,
  POEMS_JSON_URL,
  QURAN_JSON_URL,
  RADIO_JSON_URL,
  SERIES_JSON_URL,
  XTREAM_SERVERS_URL,
} from './lib/constants';
import {
  clearRecents,
  clearResumePositions,
  isAuthUnlocked,
  loadDisplayMode,
  loadFavorites,
  loadIntroMode,
  loadRecents,
  pushRecent,
  saveDisplayMode,
  saveFavorites,
  saveIntroMode,
} from './lib/storage';
import {
  launchNativeExoPlayer,
} from './lib/nativePlayer';
import {
  fetchJsonRobust,
  isQuranTitle,
  isYouTubeUrl,
  normalizeChannelsJson,
  resolveStreamUrl,
} from './lib/utils';
import { clearXtreamApiCache, fetchXtreamMediaCatalog, mergeXtreamRegistry } from './lib/xtream';
import {
  blurFocus,
  ensureFocus,
  focusFirstInMain,
  getCurrentFocusedElement,
  getRememberedFocus,
  initSpatialNav,
  rememberFocus,
  updateSpatialNavConfig,
} from './lib/spatialNav';
import type {
  Channel,
  DirectMediaItem,
  DisplayMode,
  IframeRequest,
  IntroMode,
  MediaCatalogItem,
  PlayRequest,
  RecentItem,
  ScreenRoute,
  ServerChooserState,
  ServerSource,
  ToastItem,
  XtreamServer,
} from './types';
import { IntroOverlay } from './components/IntroOverlay';
import { PinLockScreen } from './components/PinLockScreen';
import { TvSideNav, type NavTabId } from './components/TvSideNav';
import { TvHomeScreen } from './components/TvHomeScreen';
import { TvChannelListScreen } from './components/TvChannelListScreen';
import { TvSearchScreen } from './components/TvSearchScreen';
import { TvDirectDetailScreen, TvMediaListScreen } from './components/TvMediaViews';
import {
  TvXtreamCategoriesScreen,
  TvXtreamContentScreen,
  TvXtreamListScreen,
  TvXtreamServerScreen,
  TvXtreamSeriesDetailScreen,
  TvXtreamVodDetailScreen,
} from './components/TvXtreamViews';
import { TvSettingsScreen } from './components/TvSettingsScreen';
import { TvServerChooserModal, TvToastHost } from './components/TvModals';
import { TvPlayer } from './components/TvPlayer';
import { TvIframePlayer } from './components/TvIframePlayer';

function routeKey(r: ScreenRoute): string {
  switch (r.screen) {
    case 'live':
      return `live:${r.category || 'all'}`;
    case 'xtream-server':
      return `xt-srv:${r.serverId}`;
    case 'xtream-categories':
      return `xt-cat:${r.serverId}:${r.kind}`;
    case 'xtream-content':
      return `xt-cnt:${r.serverId}:${r.kind}:${r.categoryId}`;
    case 'xtream-vod-detail':
      return `xt-vod:${r.streamId}`;
    case 'xtream-series':
      return `xt-ser:${r.seriesId}`;
    case 'direct-detail':
      return `dir:${r.item.id}`;
    default:
      return r.screen;
  }
}

export function App() {
  // Boot & Auth
  const [introMode, setIntroMode] = useState<IntroMode>(() => loadIntroMode());
  const [showIntro, setShowIntro] = useState(true);
  const [unlocked, setUnlocked] = useState<boolean>(() => isAuthUnlocked());

  // Preferences & User State
  const [displayMode, setDisplayMode] = useState<DisplayMode>(() => loadDisplayMode());
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const [recents, setRecents] = useState<RecentItem[]>(() => loadRecents());

  // Data Sources
  const [channels, setChannels] = useState<Channel[]>([]);
  const [quran, setQuran] = useState<Channel[]>([]);
  const [poems, setPoems] = useState<Channel[]>([]);
  const [radio, setRadio] = useState<Channel[]>([]);
  const [xtreamServers, setXtreamServers] = useState<XtreamServer[]>([]);
  const [filmServerIds, setFilmServerIds] = useState<string[]>([]);
  const [seriesServerIds, setSeriesServerIds] = useState<string[]>([]);
  const [directFilms, setDirectFilms] = useState<DirectMediaItem[]>([]);
  const [directSeries, setDirectSeries] = useState<DirectMediaItem[]>([]);
  const [xtreamFilms, setXtreamFilms] = useState<MediaCatalogItem[]>([]);
  const [xtreamSeries, setXtreamSeries] = useState<MediaCatalogItem[]>([]);
  const [failedFilmServers, setFailedFilmServers] = useState(0);
  const [failedSeriesServers, setFailedSeriesServers] = useState(0);
  const [loadingBase, setLoadingBase] = useState(false);
  const [loadingFilms, setLoadingFilms] = useState(false);
  const [loadingSeries, setLoadingSeries] = useState(false);

  // Navigation & Overlays
  const [navStack, setNavStack] = useState<ScreenRoute[]>([{ screen: 'home' }]);
  const [sidebarFocused, setSidebarFocused] = useState(false);
  const [chooser, setChooser] = useState<ServerChooserState | null>(null);
  const [playerReq, setPlayerReq] = useState<PlayRequest | null>(null);
  const [iframeReq, setIframeReq] = useState<IframeRequest | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toastSeq = useRef(0);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const savedReturnFocusRef = useRef<string | undefined>(undefined);
  const focusMainAfterTabRef = useRef(false);
  const mediaLoadedRef = useRef({ films: false, series: false });

  const currentRoute = navStack[navStack.length - 1];

  const notify = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  // Load Media Catalogs from Xtream servers lazily (1 sequential worker to keep TV box CPU/RAM responsive)
  const loadXtreamCatalog = useCallback(
    async (kind: 'films' | 'series', servers: XtreamServer[], serverIds: string[]) => {
      if (!serverIds.length) {
        if (kind === 'films') setLoadingFilms(false);
        else setLoadingSeries(false);
        return;
      }
      if (kind === 'films') {
        setLoadingFilms(true);
        setFailedFilmServers(0);
      } else {
        setLoadingSeries(true);
        setFailedSeriesServers(0);
      }

      const targets = serverIds
        .map((id) => servers.find((s) => s.id === id))
        .filter((s): s is XtreamServer => Boolean(s));

      const MAX_TOTAL_MERGED = 1500;
      const results: MediaCatalogItem[] = [];
      let failed = 0;

      for (let i = 0; i < targets.length; i++) {
        if (results.length >= MAX_TOTAL_MERGED) break;
        const srv = targets[i];
        try {
          const list = await fetchXtreamMediaCatalog(srv, kind);
          const room = MAX_TOTAL_MERGED - results.length;
          if (room > 0) {
            results.push(...(list.length > room ? list.slice(0, room) : list));
          }
        } catch {
          failed += 1;
        }
        // Yield briefly between servers so D-pad input stays responsive on budget TV boxes
        if (i < targets.length - 1) {
          await new Promise((r) => window.setTimeout(r, 80));
        }
      }

      if (kind === 'films') {
        setXtreamFilms(results);
        setFailedFilmServers(failed);
        setLoadingFilms(false);
      } else {
        setXtreamSeries(results);
        setFailedSeriesServers(failed);
        setLoadingSeries(false);
      }
    },
    []
  );

  // Load All Lightweight Remote JSON Sources (defer heavy Xtream VOD/Series until user opens them)
  const loadAllData = useCallback(async () => {
    setLoadingBase(true);
    clearXtreamApiCache();
    mediaLoadedRef.current = { films: false, series: false };
    setXtreamFilms([]);
    setXtreamSeries([]);
    try {
      const [chRes, qRes, pRes, rRes, xtRes, fRes, sRes] = await Promise.allSettled([
        fetchJsonRobust(MAIN_CHANNELS_URL),
        fetchJsonRobust(QURAN_JSON_URL),
        fetchJsonRobust(POEMS_JSON_URL),
        fetchJsonRobust(RADIO_JSON_URL),
        fetchJsonRobust(XTREAM_SERVERS_URL),
        fetchJsonRobust(FILMS_JSON_URL),
        fetchJsonRobust(SERIES_JSON_URL),
      ]);

      let mainList: Channel[] = [];
      if (chRes.status === 'fulfilled') {
        mainList = normalizeChannelsJson(chRes.value, 'live', 'قنوات مباشرة');
      }
      if (!mainList.length) {
        try {
          const localFallback = await fetch('/channels.json').then((r) => r.json());
          mainList = normalizeChannelsJson(localFallback, 'live', 'قنوات مباشرة');
        } catch {
          // ignore
        }
      }
      setChannels(mainList);

      if (qRes.status === 'fulfilled') {
        setQuran(normalizeChannelsJson(qRes.value, 'quran', 'القرآن الكريم'));
      }
      if (pRes.status === 'fulfilled') {
        setPoems(normalizeChannelsJson(pRes.value, 'poems', 'القصائد الحسينية'));
      }
      if (rRes.status === 'fulfilled') {
        setRadio(normalizeChannelsJson(rRes.value, 'radio', 'الراديو'));
      }

      const merged = mergeXtreamRegistry(
        xtRes.status === 'fulfilled' ? xtRes.value : [],
        fRes.status === 'fulfilled' ? fRes.value : [],
        sRes.status === 'fulfilled' ? sRes.value : []
      );
      setXtreamServers(merged.servers);
      setFilmServerIds(merged.filmServerIds);
      setSeriesServerIds(merged.seriesServerIds);
      setDirectFilms(merged.directFilms);
      setDirectSeries(merged.directSeries);
    } catch {
      notify('تعذر تحميل بعض المصادر — يرجى التحقق من الاتصال', 'bad');
    } finally {
      setLoadingBase(false);
    }
  }, [notify]);

  useEffect(() => {
    if (unlocked) {
      loadAllData();
    }
  }, [unlocked, loadAllData]);

  // Lazy-load heavy Xtream catalogs only when the user actually navigates to Films, Series, or Search
  useEffect(() => {
    if (!unlocked || loadingBase) return;
    const scr = currentRoute.screen;
    if ((scr === 'films' || scr === 'search') && !mediaLoadedRef.current.films && filmServerIds.length > 0) {
      mediaLoadedRef.current.films = true;
      loadXtreamCatalog('films', xtreamServers, filmServerIds);
    }
    if ((scr === 'series' || scr === 'search') && !mediaLoadedRef.current.series && seriesServerIds.length > 0) {
      mediaLoadedRef.current.series = true;
      loadXtreamCatalog('series', xtreamServers, seriesServerIds);
    }
  }, [unlocked, loadingBase, currentRoute.screen, xtreamServers, filmServerIds, seriesServerIds, loadXtreamCatalog]);

  // Merged media catalogs (direct items first!)
  const films = useMemo<MediaCatalogItem[]>(
    () => [...directFilms, ...xtreamFilms],
    [directFilms, xtreamFilms]
  );
  const series = useMemo<MediaCatalogItem[]>(
    () => [...directSeries, ...xtreamSeries],
    [directSeries, xtreamSeries]
  );

  const favChannels = useMemo(
    () => [...channels, ...quran, ...poems, ...radio].filter((c) => favorites.includes(c.name)),
    [channels, quran, poems, radio, favorites]
  );

  const toggleFavorite = useCallback(
    (name: string) => {
      setFavorites((prev) => {
        const exists = prev.includes(name);
        const next = exists ? prev.filter((x) => x !== name) : [name, ...prev];
        saveFavorites(next);
        notify(exists ? `تمت إزالة «${name}» من المفضلة` : `تمت إضافة «${name}» للمفضلة`, 'ok');
        return next;
      });
    },
    [notify]
  );

  // Sync favorite toggles coming back from native ExoPlayer
  useEffect(() => {
    window.__ygToggleFavorite = (channelName: string) => {
      if (!channelName) return;
      toggleFavorite(channelName);
    };
    return () => {
      delete window.__ygToggleFavorite;
    };
  }, [toggleFavorite]);

  // Navigation Helpers with Focus Memory
  const pushRoute = useCallback(
    (next: ScreenRoute) => {
      const curEl = getCurrentFocusedElement();
      if (curEl?.dataset.tvId && !curEl.dataset.tvId.startsWith('nav-')) {
        rememberFocus(`route:${routeKey(currentRoute)}`, curEl.dataset.tvId);
      }
      setSidebarFocused(false);
      focusMainAfterTabRef.current = true;
      setNavStack((prev) => [...prev, next]);
      mainScrollRef.current?.scrollTo({ top: 0 });
    },
    [currentRoute]
  );

  const replaceTopTab = useCallback((tab: NavTabId) => {
    const map: Record<NavTabId, ScreenRoute> = {
      home: { screen: 'home' },
      live: { screen: 'live' },
      films: { screen: 'films' },
      series: { screen: 'series' },
      search: { screen: 'search' },
      favorites: { screen: 'favorites' },
      xtream: { screen: 'xtream-list' },
      quran: { screen: 'quran' },
      poems: { screen: 'poems' },
      radio: { screen: 'radio' },
      settings: { screen: 'settings' },
    };
    setSidebarFocused(false);
    focusMainAfterTabRef.current = true;
    setNavStack([map[tab]]);
    mainScrollRef.current?.scrollTo({ top: 0 });
  }, []);

  const popRoute = useCallback((): boolean => {
    if (navStack.length <= 1) return false;
    const prevRoute = navStack[navStack.length - 2];
    const restoreId = getRememberedFocus(`route:${routeKey(prevRoute)}`);
    const safeRestoreId = restoreId && !restoreId.startsWith('nav-') ? restoreId : undefined;
    setSidebarFocused(false);
    setNavStack((prev) => prev.slice(0, -1));
    window.setTimeout(() => {
      if (!safeRestoreId || !ensureFocus(safeRestoreId, false)) {
        focusFirstInMain(false);
      }
    }, 60);
    return true;
  }, [navStack]);

  // Restore focus when route changes (always into main content, never popping sidebar open)
  useEffect(() => {
    if (showIntro || !unlocked || playerReq || iframeReq || chooser) return;
    if (focusMainAfterTabRef.current) {
      focusMainAfterTabRef.current = false;
      const t = window.setTimeout(() => {
        if (!focusFirstInMain(false)) {
          blurFocus();
          setSidebarFocused(false);
        }
      }, 60);
      return () => window.clearTimeout(t);
    }
    const restoreId = getRememberedFocus(`route:${routeKey(currentRoute)}`);
    const safeRestoreId = restoreId && !restoreId.startsWith('nav-') ? restoreId : undefined;
    const t = window.setTimeout(() => {
      if (!ensureFocus(safeRestoreId, false)) {
        focusFirstInMain(false);
      }
    }, 70);
    return () => window.clearTimeout(t);
  }, [currentRoute, showIntro, unlocked, playerReq, iframeReq, chooser]);

  // Play a specific server source (resolving 'a' refresh APIs and routing 'i' iframes)
  const playServerSource = useCallback(
    async (
      title: string,
      srv: ServerSource,
      allServers: ServerSource[],
      idx: number,
      meta?: {
        subtitle?: string;
        isLive?: boolean;
        isAudio?: boolean;
        isQuran?: boolean;
        poster?: string;
        logo?: string;
        resumeKey?: string;
        channelMeta?: Channel;
      }
    ) => {
      savedReturnFocusRef.current = getCurrentFocusedElement()?.dataset.tvId;
      setChooser(null);

      if (meta?.channelMeta) {
        const nextRecents = pushRecent({
          id: meta.channelMeta.id,
          name: meta.channelMeta.name,
          logo: meta.channelMeta.logo,
          category: meta.channelMeta.category,
          kind: meta.channelMeta.kind || 'live',
          servers: meta.channelMeta.servers,
        });
        setRecents(nextRecents);
      }

      if (srv.type === 'i' || isYouTubeUrl(srv.url)) {
        setPlayerReq(null);
        setIframeReq({
          title,
          url: srv.url,
          servers: allServers,
          serverIndex: idx,
          isYouTube: isYouTubeUrl(srv.url),
        });
        return;
      }

      let finalUrl = srv.url;
      let apiUrl: string | undefined;
      if (srv.type === 'a') {
        apiUrl = srv.url;
        notify('جارٍ تجهيز رابط البث…', 'info');
        try {
          finalUrl = await resolveStreamUrl(srv.url);
        } catch (err) {
          notify(err instanceof Error ? err.message : 'تعذر تجديد رابط البث', 'bad');
          return;
        }
      }

      const reqPayload: PlayRequest = {
        title,
        subtitle: meta?.subtitle,
        url: finalUrl,
        apiUrl,
        servers: allServers,
        serverIndex: idx,
        isLive: meta?.isLive,
        isAudio: meta?.isAudio,
        isQuran: meta?.isQuran,
        poster: meta?.poster,
        logo: meta?.logo,
        resumeKey: meta?.resumeKey,
        channelMeta: meta?.channelMeta,
      };

      // Inside Android TV APK, ALWAYS launch native Media3 / ExoPlayer exclusively
      const chName = meta?.channelMeta?.name || '';
      if (
        launchNativeExoPlayer(reqPayload, {
          isFav: Boolean(chName && favorites.includes(chName)),
          channelName: chName,
          audioCatalog: { radio, quran, poems, live: channels },
        })
      ) {
        return;
      }

      setIframeReq(null);
      setPlayerReq(reqPayload);
    },
    [notify, favorites, radio, quran, poems, channels]
  );

  const handlePlayChannel = useCallback(
    (ch: Channel) => {
      if (!ch.servers.length) {
        notify('لا توجد سيرفرات متاحة لهذه القناة', 'warn');
        return;
      }
      const isAudio = ch.kind === 'quran' || ch.kind === 'radio' || ch.kind === 'poems';
      const isQuran = ch.kind === 'quran' || isQuranTitle(ch.name);
      const firstUrl = ch.servers[0]?.url || '';
      const isFinitePoem =
        ch.kind === 'poems' && /\.(mp3|webm|m4a|ogg|wav|flac)(\?|$)/i.test(firstUrl);
      const isLiveStream = !isFinitePoem;
      if (ch.servers.length > 1) {
        savedReturnFocusRef.current = getCurrentFocusedElement()?.dataset.tvId;
        setChooser({
          title: ch.name,
          subtitle: ch.category,
          servers: ch.servers,
          isLive: isLiveStream,
          isAudio,
          isQuran,
          logo: ch.logo,
          channelMeta: ch,
        });
      } else {
        playServerSource(ch.name, ch.servers[0], ch.servers, 0, {
          subtitle: ch.category,
          isLive: isLiveStream,
          isAudio,
          isQuran,
          logo: ch.logo,
          channelMeta: ch,
        });
      }
    },
    [notify, playServerSource]
  );

  const handlePlayDirectServers = useCallback(
    (title: string, servers: ServerSource[], opts?: { poster?: string; resumeKey?: string }) => {
      if (!servers.length) return;
      if (servers.length > 1) {
        savedReturnFocusRef.current = getCurrentFocusedElement()?.dataset.tvId;
        setChooser({
          title,
          servers,
          isLive: false,
          poster: opts?.poster,
          resumeKey: opts?.resumeKey,
        });
      } else {
        playServerSource(title, servers[0], servers, 0, {
          isLive: false,
          poster: opts?.poster,
          resumeKey: opts?.resumeKey,
        });
      }
    },
    [playServerSource]
  );

  const handleOpenMedia = useCallback(
    (item: MediaCatalogItem) => {
      if (item.source === 'direct') {
        pushRoute({ screen: 'direct-detail', item });
      } else if (item.kind === 'films') {
        pushRoute({
          screen: 'xtream-vod-detail',
          serverId: item.serverId,
          streamId: item.streamId,
          name: item.name,
          icon: item.poster,
          extension: item.extension,
          rate: item.rate,
        });
      } else {
        pushRoute({
          screen: 'xtream-series',
          serverId: item.serverId,
          seriesId: item.streamId,
          name: item.name,
          icon: item.poster,
          rate: item.rate,
        });
      }
    },
    [pushRoute]
  );

  // Close overlays and restore exact card focus (never auto-expanding sidebar)
  const restoreReturnFocus = useCallback(() => {
    setSidebarFocused(false);
    const id = savedReturnFocusRef.current;
    const safeId = id && !id.startsWith('nav-') ? id : undefined;
    window.setTimeout(() => {
      if (!safeId || !ensureFocus(safeId, false)) {
        focusFirstInMain(false);
      }
    }, 60);
  }, []);

  const closePlayer = useCallback(() => {
    setPlayerReq(null);
    restoreReturnFocus();
  }, [restoreReturnFocus]);

  const closeIframe = useCallback(() => {
    setIframeReq(null);
    restoreReturnFocus();
  }, [restoreReturnFocus]);

  const closeChooser = useCallback(() => {
    setChooser(null);
    restoreReturnFocus();
  }, [restoreReturnFocus]);

  // Global Back Button Priority Chain (Android TV BACK / ESC / Backspace)
  const handleBack = useCallback(() => {
    if (showIntro) {
      setShowIntro(false);
      return true;
    }
    if (iframeReq) {
      closeIframe();
      return true;
    }
    if (playerReq) {
      const ev = new CustomEvent('yg-player-back', { cancelable: true });
      window.dispatchEvent(ev);
      if (ev.defaultPrevented) return true;
      closePlayer();
      return true;
    }
    if (chooser) {
      closeChooser();
      return true;
    }
    if (popRoute()) {
      return true;
    }
    if (currentRoute.screen !== 'home') {
      replaceTopTab('home');
      return true;
    }
    // On home root: never exit abruptly — guide user via subtle toast
    notify('أنت في الصفحة الرئيسية', 'info');
    return true;
  }, [showIntro, iframeReq, playerReq, chooser, popRoute, currentRoute.screen, replaceTopTab, closeIframe, closePlayer, closeChooser, notify]);

  const handleMediaKey = useCallback(
    (action: 'playpause' | 'play' | 'pause' | 'rw' | 'ff' | 'mute') => {
      if (!playerReq) return false;
      window.dispatchEvent(new CustomEvent('yg-player-media', { detail: action }));
      return true;
    },
    [playerReq]
  );

  const handleDirectionOverride = useCallback(
    (dir: 'up' | 'down' | 'left' | 'right', current: HTMLElement | null) => {
      if (!playerReq) return false;
      const ev = new CustomEvent('yg-player-dir', {
        cancelable: true,
        detail: { dir, tvId: current?.dataset.tvId },
      });
      window.dispatchEvent(ev);
      return ev.defaultPrevented;
    },
    [playerReq]
  );

  // Wire Spatial Navigation Engine
  useEffect(() => {
    initSpatialNav({
      onBack: handleBack,
      onMediaKey: handleMediaKey,
      onDirectionOverride: handleDirectionOverride,
      onFocusChange: (el) => {
        setSidebarFocused(el?.dataset.tvZone === 'sidebar');
      },
    });
  }, [handleBack, handleMediaKey, handleDirectionOverride]);

  useEffect(() => {
    updateSpatialNavConfig({
      onBack: handleBack,
      onMediaKey: handleMediaKey,
      onDirectionOverride: handleDirectionOverride,
      onFocusChange: (el) => {
        setSidebarFocused(el?.dataset.tvZone === 'sidebar');
      },
    });
  }, [handleBack, handleMediaKey, handleDirectionOverride]);

  // Active Sidebar Tab calculation
  const activeTab = useMemo<NavTabId>(() => {
    switch (currentRoute.screen) {
      case 'live':
        return 'live';
      case 'films':
      case 'direct-detail':
        return currentRoute.screen === 'direct-detail' && currentRoute.item.kind === 'series'
          ? 'series'
          : 'films';
      case 'series':
        return 'series';
      case 'search':
        return 'search';
      case 'favorites':
        return 'favorites';
      case 'quran':
        return 'quran';
      case 'poems':
        return 'poems';
      case 'radio':
        return 'radio';
      case 'settings':
        return 'settings';
      case 'xtream-list':
      case 'xtream-server':
      case 'xtream-categories':
      case 'xtream-content':
      case 'xtream-vod-detail':
      case 'xtream-series':
        return 'xtream';
      default:
        return 'home';
    }
  }, [currentRoute]);

  const findServer = (id: string) => xtreamServers.find((s) => s.id === id);

  const renderScreen = () => {
    switch (currentRoute.screen) {
      case 'home':
        return (
          <TvHomeScreen
            channels={channels}
            quran={quran}
            poems={poems}
            radio={radio}
            films={films}
            series={series}
            xtreamCount={xtreamServers.length}
            recents={recents}
            favorites={favorites}
            loading={loadingBase}
            playingName={playerReq?.title}
            onPlayChannel={handlePlayChannel}
            onOpenMedia={handleOpenMedia}
            onNavigate={(target, cat) => {
              if (target === 'live' && cat) {
                pushRoute({ screen: 'live', category: cat });
              } else {
                replaceTopTab(target);
              }
            }}
          />
        );

      case 'live':
        return (
          <TvChannelListScreen
            title="القنوات المباشرة"
            channels={channels}
            kind="live"
            initialCategory={currentRoute.category || 'الكل'}
            displayMode={displayMode}
            onDisplayModeChange={(m) => {
              setDisplayMode(m);
              saveDisplayMode(m);
            }}
            favorites={favorites}
            playingName={playerReq?.title}
            onPlayChannel={handlePlayChannel}
            onToggleFavorite={toggleFavorite}
          />
        );

      case 'quran':
        return (
          <TvChannelListScreen
            title="القرآن الكريم"
            subtitle="إذاعات وتلاوات قرآنية مباشرة على مدار الساعة"
            channels={quran}
            kind="quran"
            displayMode="icons"
            onDisplayModeChange={() => {}}
            favorites={favorites}
            playingName={playerReq?.title}
            onPlayChannel={handlePlayChannel}
            onToggleFavorite={toggleFavorite}
          />
        );

      case 'poems':
        return (
          <TvChannelListScreen
            title="القصائد الحسينية"
            channels={poems}
            kind="poems"
            displayMode={displayMode}
            onDisplayModeChange={(m) => {
              setDisplayMode(m);
              saveDisplayMode(m);
            }}
            favorites={favorites}
            playingName={playerReq?.title}
            onPlayChannel={handlePlayChannel}
            onToggleFavorite={toggleFavorite}
          />
        );

      case 'radio':
        return (
          <TvChannelListScreen
            title="الراديو"
            channels={radio}
            kind="radio"
            displayMode={displayMode}
            onDisplayModeChange={(m) => {
              setDisplayMode(m);
              saveDisplayMode(m);
            }}
            favorites={favorites}
            playingName={playerReq?.title}
            onPlayChannel={handlePlayChannel}
            onToggleFavorite={toggleFavorite}
          />
        );

      case 'favorites':
        return (
          <TvChannelListScreen
            title="المفضلة"
            channels={favChannels}
            kind="favorites"
            displayMode={displayMode}
            onDisplayModeChange={(m) => {
              setDisplayMode(m);
              saveDisplayMode(m);
            }}
            favorites={favorites}
            playingName={playerReq?.title}
            onPlayChannel={handlePlayChannel}
            onToggleFavorite={toggleFavorite}
          />
        );

      case 'search':
        return (
          <TvSearchScreen
            initialQuery={currentRoute.query}
            channels={channels}
            quran={quran}
            poems={poems}
            radio={radio}
            films={films}
            series={series}
            favorites={favorites}
            playingName={playerReq?.title}
            onPlayChannel={handlePlayChannel}
            onOpenMedia={handleOpenMedia}
          />
        );

      case 'films':
        return (
          <TvMediaListScreen
            kind="films"
            items={films}
            loading={loadingFilms}
            failedServers={failedFilmServers}
            onRetryFailed={() => loadXtreamCatalog('films', xtreamServers, filmServerIds)}
            onOpenMedia={handleOpenMedia}
          />
        );

      case 'series':
        return (
          <TvMediaListScreen
            kind="series"
            items={series}
            loading={loadingSeries}
            failedServers={failedSeriesServers}
            onRetryFailed={() => loadXtreamCatalog('series', xtreamServers, seriesServerIds)}
            onOpenMedia={handleOpenMedia}
          />
        );

      case 'direct-detail':
        return (
          <TvDirectDetailScreen
            item={currentRoute.item}
            onBack={() => popRoute()}
            onPlayServers={handlePlayDirectServers}
          />
        );

      case 'xtream-list':
        return (
          <TvXtreamListScreen
            servers={xtreamServers}
            onSelectServer={(serverId) => pushRoute({ screen: 'xtream-server', serverId })}
          />
        );

      case 'xtream-server': {
        const srvIdx = xtreamServers.findIndex((s) => s.id === currentRoute.serverId);
        const srv = srvIdx >= 0 ? xtreamServers[srvIdx] : undefined;
        if (!srv) return null;
        return (
          <TvXtreamServerScreen
            server={srv}
            serverNumber={srvIdx + 1}
            onBack={() => popRoute()}
            onOpenKind={(kind) =>
              pushRoute({ screen: 'xtream-categories', serverId: srv.id, kind })
            }
          />
        );
      }

      case 'xtream-categories': {
        const srv = findServer(currentRoute.serverId);
        if (!srv) return null;
        return (
          <TvXtreamCategoriesScreen
            server={srv}
            kind={currentRoute.kind}
            onBack={() => popRoute()}
            onSelectCategory={(categoryId, categoryName) =>
              pushRoute({
                screen: 'xtream-content',
                serverId: srv.id,
                kind: currentRoute.kind,
                categoryId,
                categoryName,
              })
            }
          />
        );
      }

      case 'xtream-content': {
        const srv = findServer(currentRoute.serverId);
        if (!srv) return null;
        return (
          <TvXtreamContentScreen
            server={srv}
            kind={currentRoute.kind}
            categoryId={currentRoute.categoryId}
            categoryName={currentRoute.categoryName}
            onBack={() => popRoute()}
            onPlayLive={(item) => {
              if (!item.streamUrl) return;
              playServerSource(item.name, { type: 'v', url: item.streamUrl }, [{ type: 'v', url: item.streamUrl }], 0, {
                subtitle: currentRoute.categoryName,
                isLive: true,
                logo: item.icon,
              });
            }}
            onOpenVod={(item) =>
              pushRoute({
                screen: 'xtream-vod-detail',
                serverId: srv.id,
                streamId: item.id,
                name: item.name,
                icon: item.icon,
                extension: item.extension,
                rate: item.rating,
              })
            }
            onOpenSeries={(item) =>
              pushRoute({
                screen: 'xtream-series',
                serverId: srv.id,
                seriesId: item.id,
                name: item.name,
                icon: item.icon,
                rate: item.rating,
              })
            }
          />
        );
      }

      case 'xtream-vod-detail': {
        const srv = findServer(currentRoute.serverId);
        if (!srv) return null;
        return (
          <TvXtreamVodDetailScreen
            server={srv}
            streamId={currentRoute.streamId}
            name={currentRoute.name}
            icon={currentRoute.icon}
            extension={currentRoute.extension}
            rate={currentRoute.rate}
            onBack={() => popRoute()}
            onPlay={(title, url, opts) =>
              playServerSource(title, { type: 'v', url }, [{ type: 'v', url }], 0, {
                isLive: false,
                poster: opts.poster,
                resumeKey: opts.resumeKey,
              })
            }
            onPlayTrailer={(title, url) => {
              savedReturnFocusRef.current = getCurrentFocusedElement()?.dataset.tvId;
              setIframeReq({ title, url, isYouTube: true });
            }}
          />
        );
      }

      case 'xtream-series': {
        const srv = findServer(currentRoute.serverId);
        if (!srv) return null;
        return (
          <TvXtreamSeriesDetailScreen
            server={srv}
            seriesId={currentRoute.seriesId}
            name={currentRoute.name}
            icon={currentRoute.icon}
            rate={currentRoute.rate}
            onBack={() => popRoute()}
            onPlayEpisode={(title, ep, poster) =>
              playServerSource(title, { type: 'v', url: ep.url }, [{ type: 'v', url: ep.url }], 0, {
                isLive: false,
                poster,
                resumeKey: ep.resumeKey,
              })
            }
          />
        );
      }

      case 'settings':
        return (
          <TvSettingsScreen
            channelCount={channels.length}
            filmsCount={films.length}
            seriesCount={series.length}
            favoritesCount={favorites.length}
            displayMode={displayMode}
            introMode={introMode}
            onDisplayModeChange={(m) => {
              setDisplayMode(m);
              saveDisplayMode(m);
              notify('تم تحديث طريقة عرض القنوات', 'ok');
            }}
            onIntroModeChange={(m) => {
              setIntroMode(m);
              saveIntroMode(m);
              notify('تم تحديث مقدمة التطبيق', 'ok');
            }}
            onCheckForUpdates={() => {
              if (window.YallaTV?.checkForUpdates) {
                window.YallaTV.checkForUpdates();
              } else {
                notify('فحص تحديث APK متاح داخل تطبيق Android TV فقط', 'warn');
              }
            }}
            onRefreshData={() => {
              notify('جارٍ تحديث جميع القنوات والمصادر…', 'info');
              loadAllData();
            }}
            onClearRecents={() => {
              clearRecents();
              setRecents([]);
              notify('تم مسح سجل المشاهدة', 'ok');
            }}
            onClearResume={() => {
              clearResumePositions();
              notify('تم مسح نقاط استئناف المشاهدة', 'ok');
            }}
          />
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen w-full bg-[var(--bg)] text-[var(--text)] relative overflow-hidden">
      {/* Intro Splash */}
      {showIntro && (
        <IntroOverlay mode={introMode} onFinish={() => setShowIntro(false)} />
      )}

      {/* PIN Lock Screen */}
      {!unlocked && (
        <div className={showIntro ? 'invisible pointer-events-none' : ''}>
          <PinLockScreen onUnlock={() => setUnlocked(true)} />
        </div>
      )}

      {/* Main TV Shell (16:9 Side Rail + Spacious Content Stage) */}
      {unlocked && (
        <div className={showIntro ? 'invisible pointer-events-none' : ''}>
          <div
            data-tv-scope="app-shell"
          data-tv-priority="10"
          className="h-screen w-full flex overflow-hidden"
        >
          <TvSideNav
            activeTab={activeTab}
            onSelect={(tab) => replaceTopTab(tab)}
            expanded={sidebarFocused}
            favCount={favorites.length}
          />

          {/* Main Scrollable TV Canvas */}
          <main
            ref={mainScrollRef}
            data-tv-scroll-y="true"
            className="flex-1 h-full overflow-y-auto no-scrollbar pr-[calc(var(--rail-collapsed)+1.8rem)] pl-8 pt-7 pb-16"
          >
            <div className="max-w-[1680px] mx-auto w-full">
              {renderScreen()}
            </div>
          </main>

          {/* Subtle Solid OLED TV Remote Control Legend Bar */}
          <div className="fixed bottom-0 left-0 right-[var(--rail-collapsed)] z-30 pointer-events-none px-8 py-2 bg-[#0A0A0D] border-t border-[var(--line)] flex items-center justify-end gap-5 text-[0.72rem] text-[var(--text-3)] font-bold">
            <span className="inline-flex items-center gap-1.5">
              <kbd className="px-2 py-0.5 rounded bg-[var(--bg-3)] text-white border border-[var(--line-2)]">OK</kbd>
              اختيار
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="px-2 py-0.5 rounded bg-[var(--bg-3)] text-white border border-[var(--line-2)]">▲ ▼ ◀ ▶</kbd>
              تنقّل
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="px-2 py-0.5 rounded bg-[var(--bg-3)] text-white border border-[var(--line-2)]">ESC / Back</kbd>
              رجوع
            </span>
          </div>
          </div>
        </div>
      )}

      {/* Server Chooser Dialog */}
      {chooser && (
        <TvServerChooserModal
          state={chooser}
          isFav={Boolean(chooser.channelMeta && favorites.includes(chooser.channelMeta.name))}
          onToggleFav={
            chooser.channelMeta ? () => toggleFavorite(chooser.channelMeta!.name) : undefined
          }
          onSelect={(srv, idx) =>
            playServerSource(chooser.title, srv, chooser.servers, idx, {
              subtitle: chooser.subtitle,
              isLive: chooser.isLive,
              isAudio: chooser.isAudio,
              isQuran: chooser.isQuran,
              poster: chooser.poster,
              logo: chooser.logo,
              resumeKey: chooser.resumeKey,
              channelMeta: chooser.channelMeta,
            })
          }
          onClose={closeChooser}
        />
      )}

      {/* Full-Screen Remote-Controlled TV Video/Audio Player */}
      {playerReq && (
        <TvPlayer
          request={playerReq}
          isFav={Boolean(playerReq.channelMeta && favorites.includes(playerReq.channelMeta.name))}
          onToggleFav={
            playerReq.channelMeta ? () => toggleFavorite(playerReq.channelMeta!.name) : undefined
          }
          audioCatalog={{ radio, quran, poems, live: channels }}
          onClose={closePlayer}
          onSwitchToIframe={(title, url, srvs, idx) => {
            setPlayerReq(null);
            setIframeReq({ title, url, servers: srvs, serverIndex: idx });
          }}
          onNotify={notify}
        />
      )}

      {/* Full-Screen Sandboxed TV Iframe Player */}
      {iframeReq && (
        <TvIframePlayer
          request={iframeReq}
          onClose={closeIframe}
          onSwitchToVideo={(srv, idx) => {
            setIframeReq(null);
            playServerSource(iframeReq.title, srv, iframeReq.servers || [srv], idx, { isLive: true });
          }}
        />
      )}

      {/* Toasts */}
      <TvToastHost toasts={toasts} />
    </div>
  );
}

export default App;
