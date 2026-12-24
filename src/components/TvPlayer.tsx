import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ArrowRight,
  BookOpenText,
  Gauge,
  Headphones,
  Maximize,
  Minimize,
  Minimize2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  RotateCw,
  Server,
  Star,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AspectMode,
  Channel,
  ExtraAudioProfile,
  PlayRequest,
  ServerSource,
} from '../types';
import {
  deleteExtraAudioProfile,
  getResumePosition,
  loadAspectMode,
  loadExtraAudioProfile,
  saveAspectMode,
  saveExtraAudioProfile,
  saveResumePosition,
} from '../lib/storage';
import {
  formatTime,
  isAudioUrl,
  isHlsUrl,
  isQuranTitle,
  resolveStreamUrl,
} from '../lib/utils';
import { ensureFocus, focusById, getCurrentFocusedElement, tvProps } from '../lib/spatialNav';
import { EqualizerBars } from './Icons';

interface TvPlayerProps {
  request: PlayRequest;
  isFav: boolean;
  onToggleFav?: () => void;
  audioCatalog: { radio: Channel[]; quran: Channel[]; poems: Channel[]; live: Channel[] };
  onClose: () => void;
  onSwitchToIframe?: (title: string, url: string, servers?: ServerSource[], idx?: number) => void;
  onNotify: (msg: string, tone?: 'info' | 'ok' | 'warn' | 'bad') => void;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const ASPECTS: AspectMode[] = ['fit', 'fill', 'zoom'];
const ASPECT_LABELS: Record<AspectMode, string> = {
  fit: 'ملاءمة',
  fill: 'ملء',
  zoom: 'تكبير',
};

export const TvPlayer: React.FC<TvPlayerProps> = ({
  request,
  isFav,
  onToggleFav,
  audioCatalog,
  onClose,
  onSwitchToIframe,
  onNotify,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const extraAudioRef = useRef<HTMLAudioElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const extraHlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const refreshAttemptsRef = useRef(0);

  const [servers] = useState<ServerSource[]>(() =>
    request.servers?.length
      ? request.servers
      : [{ type: request.apiUrl ? 'a' : 'v', url: request.apiUrl || request.url, label: 'السيرفر الرئيسي' }]
  );
  const [serverIdx, setServerIdx] = useState(request.serverIndex || 0);
  const [activeUrl, setActiveUrl] = useState(request.url);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [aspect, setAspect] = useState<AspectMode>(() => loadAspectMode());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [panel, setPanel] = useState<'none' | 'servers' | 'mixer'>('none');

  // Extra Audio Mixer State
  const profileKey = useMemo(
    () => request.resumeKey || request.title,
    [request.resumeKey, request.title]
  );
  const [extraSource, setExtraSource] = useState<{ name: string; url: string; type: 'u' | 'f' } | null>(null);
  const [extraVol, setExtraVol] = useState(1);
  const [extraMuted, setExtraMuted] = useState(false);
  const [mixerTab, setMixerTab] = useState<'radio' | 'quran' | 'poems' | 'live'>('radio');

  const isQuran = Boolean(request.isQuran || isQuranTitle(request.title));
  const isAudioOnly = Boolean(request.isAudio || isQuran || isAudioUrl(activeUrl));
  const isLive = Boolean(request.isLive || duration === Infinity || (duration === 0 && !request.resumeKey));

  // Controls visibility helper (never auto-hide while paused!)
  const showControls = useCallback(
    (autoHide = true) => {
      setControlsVisible(true);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      const isPaused = Boolean(videoRef.current?.paused);
      if (autoHide && !isPaused && panel === 'none' && !errorMsg && !isAudioOnly) {
        hideTimerRef.current = window.setTimeout(() => {
          if (!videoRef.current?.paused) {
            setControlsVisible(false);
          }
        }, 5500);
      }
    },
    [panel, errorMsg, isAudioOnly]
  );

  // Focus Play/Pause immediately when controls open (never jump to Exit/Back button!)
  useEffect(() => {
    let cancelled = false;
    const raf = window.requestAnimationFrame(() => {
      if (cancelled) return;
      if (errorMsg) {
        focusById('player-retry', false) || ensureFocus('player-retry', false);
      } else if (panel === 'servers') {
        focusById(`player-srv-${serverIdx}`, false) || ensureFocus(`player-srv-${serverIdx}`, false);
      } else if (panel === 'mixer') {
        focusById('mixer-close', false) || ensureFocus('mixer-close', false);
      } else if (controlsVisible) {
        focusById('player-playpause', false) || ensureFocus('player-playpause', false);
      }
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [errorMsg, panel, controlsVisible, serverIdx]);

  // Load saved extra audio profile
  useEffect(() => {
    const saved = loadExtraAudioProfile(profileKey);
    if (saved) {
      setVolume(Math.max(0, Math.min(1, saved.originalVolumePct / 100)));
      setMuted(saved.originalMuted);
      setExtraVol(Math.max(0, Math.min(1, saved.extraVolumePct / 100)));
      setExtraMuted(saved.extraMuted);
      if (saved.type === 'u' && saved.source) {
        setExtraSource({ name: saved.name || 'صوت إضافي', url: saved.source, type: 'u' });
      }
    }
  }, [profileKey]);

  // Initialize & attach main video/HLS source
  const attachSource = useCallback(
    (url: string) => {
      const video = videoRef.current;
      if (!video) return;

      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }

      setErrorMsg('');
      setIsBuffering(true);
      video.pause();

      const useHls = isHlsUrl(url) && Hls.isSupported();
      const resumeAt = !request.isLive ? getResumePosition(request.resumeKey) : 0;

      if (useHls) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: Boolean(request.isLive),
          maxBufferLength: 30,
        });
        hlsRef.current = hls;
        hls.loadSource(url);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (resumeAt > 10 && Number.isFinite(resumeAt)) {
            try {
              video.currentTime = resumeAt;
            } catch {}
          }
          video.play().catch(() => {
            setIsBuffering(false);
            setIsPlaying(false);
          });
        });
        hls.on(Hls.Events.ERROR, async (_, data) => {
          if (!data.fatal) return;
          const activeSrv = servers[serverIdx];
          if (
            (activeSrv?.type === 'a' || request.apiUrl) &&
            refreshAttemptsRef.current < 2
          ) {
            refreshAttemptsRef.current += 1;
            try {
              const fresh = await resolveStreamUrl(activeSrv?.type === 'a' ? activeSrv.url : request.apiUrl!);
              setActiveUrl(fresh);
              return;
            } catch {
              // fall through to error state
            }
          }
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
            window.setTimeout(() => {
              if (video.readyState < 2) {
                setIsBuffering(false);
                setErrorMsg('تعذر تحميل البث المباشر — قد يكون السيرفر متوقفاً أو محجوباً (CORS)');
              }
            }, 3500);
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            setIsBuffering(false);
            setErrorMsg('تعذر تشغيل هذا المصدر — جرّب سيرفراً آخر');
          }
        });
      } else {
        video.src = url;
        video.load();
        const onLoaded = () => {
          if (resumeAt > 10 && Number.isFinite(resumeAt) && video.duration > resumeAt + 10) {
            try {
              video.currentTime = resumeAt;
            } catch {}
          }
          video.play().catch(() => {
            setIsBuffering(false);
            setIsPlaying(false);
          });
        };
        video.addEventListener('loadedmetadata', onLoaded, { once: true });
      }
    },
    [request.isLive, request.resumeKey, request.apiUrl, servers, serverIdx]
  );

  useEffect(() => {
    refreshAttemptsRef.current = 0;
    attachSource(activeUrl);
    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeUrl, attachSource]);

  // Sync volume, mute, speed
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = volume;
      videoRef.current.muted = muted;
      videoRef.current.playbackRate = speed;
    }
  }, [volume, muted, speed]);

  // Extra Audio Playback
  useEffect(() => {
    const audio = extraAudioRef.current;
    if (!audio) return;
    if (extraHlsRef.current) {
      extraHlsRef.current.destroy();
      extraHlsRef.current = null;
    }
    if (!extraSource) {
      audio.pause();
      audio.removeAttribute('src');
      return;
    }
    audio.volume = extraVol;
    audio.muted = extraMuted;
    if (isHlsUrl(extraSource.url) && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      extraHlsRef.current = hls;
      hls.loadSource(extraSource.url);
      hls.attachMedia(audio);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        audio.play().catch(() => {});
      });
    } else {
      audio.src = extraSource.url;
      audio.play().catch(() => {});
    }
    return () => {
      if (extraHlsRef.current) {
        extraHlsRef.current.destroy();
        extraHlsRef.current = null;
      }
    };
  }, [extraSource]);

  useEffect(() => {
    if (extraAudioRef.current) {
      extraAudioRef.current.volume = extraVol;
      extraAudioRef.current.muted = extraMuted;
    }
  }, [extraVol, extraMuted]);

  // Fullscreen listener
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Periodic resume save
  useEffect(() => {
    if (!request.resumeKey || request.isLive) return;
    const t = window.setInterval(() => {
      if (videoRef.current && videoRef.current.currentTime > 5) {
        saveResumePosition(
          request.resumeKey,
          videoRef.current.currentTime,
          videoRef.current.duration || 0
        );
      }
    }, 5000);
    return () => window.clearInterval(t);
  }, [request.resumeKey, request.isLive]);

  // Player actions
  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      showControls(true);
    } else {
      v.pause();
      showControls(false);
    }
    window.requestAnimationFrame(() => focusById('player-playpause', false));
  }, [showControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v || isLive) return;
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
      const maxPos = dur > 0 ? Math.max(0, dur - 0.25) : Infinity;
      const target = Math.max(0, Math.min(maxPos, v.currentTime + delta));
      try {
        v.currentTime = target;
      } catch {
        // ignore if metadata not yet seekable
      }
      setCurrentTime(target);
      showControls(true);
    },
    [isLive, showControls]
  );

  const seekToFraction = useCallback(
    (fraction: number) => {
      const v = videoRef.current;
      if (!v || isLive) return;
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : duration;
      if (!Number.isFinite(dur) || dur <= 0) return;
      const pct = Math.max(0, Math.min(1, fraction));
      const target = Math.max(0, Math.min(dur - 0.25, pct * dur));
      try {
        v.currentTime = target;
      } catch {
        // ignore if not seekable
      }
      setCurrentTime(target);
      showControls(true);
    },
    [isLive, duration, showControls]
  );

  const cycleAspect = () => {
    const next = ASPECTS[(ASPECTS.indexOf(aspect) + 1) % ASPECTS.length];
    setAspect(next);
    saveAspectMode(next);
    onNotify(`نسبة العرض: ${ASPECT_LABELS[next]}`, 'info');
    showControls(true);
  };

  const cycleSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    onNotify(`سرعة التشغيل: ${next}x`, 'info');
    showControls(true);
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
    showControls(true);
  };

  const switchServer = async (srv: ServerSource, idx: number) => {
    setPanel('none');
    if (srv.type === 'i' && onSwitchToIframe) {
      onSwitchToIframe(request.title, srv.url, servers, idx);
      return;
    }
    setServerIdx(idx);
    setErrorMsg('');
    setIsBuffering(true);
    try {
      const targetUrl = srv.type === 'a' ? await resolveStreamUrl(srv.url) : srv.url;
      setActiveUrl(targetUrl);
      onNotify(`تم التبديل إلى ${srv.label || `سيرفر ${idx + 1}`}`, 'ok');
    } catch (err) {
      setIsBuffering(false);
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تجديد رابط السيرفر');
    }
  };

  const handleRetry = async () => {
    const srv = servers[serverIdx];
    setErrorMsg('');
    setIsBuffering(true);
    if (srv?.type === 'a') {
      try {
        const fresh = await resolveStreamUrl(srv.url);
        setActiveUrl(fresh);
      } catch (err) {
        setIsBuffering(false);
        setErrorMsg(err instanceof Error ? err.message : 'تعذر تجديد رابط البث');
      }
    } else {
      attachSource(activeUrl);
    }
  };

  const handleSaveMixerProfile = () => {
    if (!extraSource) return;
    const profile: ExtraAudioProfile = {
      type: extraSource.type,
      source: extraSource.url,
      name: extraSource.name,
      originalVolumePct: Math.round(volume * 100),
      extraVolumePct: Math.round(extraVol * 100),
      originalMuted: muted,
      extraMuted,
      updatedAt: Date.now(),
    };
    saveExtraAudioProfile(profileKey, profile);
    onNotify('تم حفظ إعداد الصوت الإضافي لهذا المحتوى', 'ok');
  };

  const handleClearExtraAudio = () => {
    setExtraSource(null);
    deleteExtraAudioProfile(profileKey);
    onNotify('تم إزالة الصوت الإضافي', 'info');
  };

  // Player-local key handling for Enter/Space wake & toggle on the seekbar
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (!controlsVisible && panel === 'none' && !errorMsg) {
        e.preventDefault();
        e.stopPropagation();
        togglePlay();
        return;
      }
      const focusedEl = getCurrentFocusedElement();
      if (focusedEl?.dataset.tvId === 'player-seekbar' && panel === 'none' && !errorMsg) {
        e.preventDefault();
        e.stopPropagation();
        togglePlay();
        return;
      }
      showControls(true);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [controlsVisible, panel, errorMsg, showControls, togglePlay]);

  // Handle spatialNav direction override for seekbar scrubbing (runs before moveFocus)
  useEffect(() => {
    const onDir = (ev: Event) => {
      const ce = ev as CustomEvent<{ dir: string; tvId?: string }>;
      if (!controlsVisible && panel === 'none' && !errorMsg) {
        ce.preventDefault();
        if (ce.detail.dir === 'left' && !isLive) {
          seekBy(-10);
        } else if (ce.detail.dir === 'right' && !isLive) {
          seekBy(10);
        } else {
          showControls(true);
        }
        return;
      }
      if (ce.detail.tvId === 'player-seekbar' && !isLive && panel === 'none' && !errorMsg) {
        if (ce.detail.dir === 'left') {
          ce.preventDefault();
          seekBy(-10);
        } else if (ce.detail.dir === 'right') {
          ce.preventDefault();
          seekBy(10);
        }
      }
    };
    window.addEventListener('yg-player-dir', onDir);
    return () => window.removeEventListener('yg-player-dir', onDir);
  }, [controlsVisible, panel, errorMsg, isLive, seekBy, showControls]);

  // Handle hardware TV remote media keys dispatched by App
  useEffect(() => {
    const onMedia = (ev: Event) => {
      const action = (ev as CustomEvent<string>).detail;
      const v = videoRef.current;
      if (action === 'playpause') {
        togglePlay();
      } else if (action === 'play' && v) {
        v.play().catch(() => {});
        showControls(true);
        window.requestAnimationFrame(() => focusById('player-playpause', false));
      } else if (action === 'pause' && v) {
        v.pause();
        showControls(false);
        window.requestAnimationFrame(() => focusById('player-playpause', false));
      } else if (action === 'rw') {
        seekBy(-10);
      } else if (action === 'ff') {
        seekBy(10);
      } else if (action === 'mute') {
        setMuted((m) => !m);
        showControls(true);
      }
    };
    window.addEventListener('yg-player-media', onMedia);
    return () => window.removeEventListener('yg-player-media', onMedia);
  }, [togglePlay, seekBy, showControls]);

  // Expose internal back handler via DOM custom event dispatched from App
  useEffect(() => {
    const onPlayerBack = (ev: Event) => {
      if (panel !== 'none') {
        ev.preventDefault();
        setPanel('none');
        showControls(true);
        window.requestAnimationFrame(() => focusById('player-playpause', false));
        return;
      }
    };
    window.addEventListener('yg-player-back', onPlayerBack);
    return () => window.removeEventListener('yg-player-back', onPlayerBack);
  }, [panel, showControls]);

  const videoObjectClass =
    aspect === 'fill' ? 'object-fill' : aspect === 'zoom' ? 'object-cover scale-105' : 'object-contain';

  const progressPct = !isLive && duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      data-tv-scope="player"
      data-tv-priority="90"
      onMouseMove={() => showControls(true)}
      className="fixed inset-0 z-[100] bg-black overflow-hidden select-none"
    >
      {/* Hidden Extra Audio Track */}
      <audio ref={extraAudioRef} crossOrigin="anonymous" />

      {/* Main Video / Audio Element */}
      <video
        ref={videoRef}
        playsInline
        onPlay={() => {
          setIsPlaying(true);
          setIsBuffering(false);
        }}
        onPause={() => {
          setIsPlaying(false);
          if (!errorMsg) {
            showControls(false);
          }
        }}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => {
          setIsBuffering(false);
          setIsPlaying(true);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration)}
        onError={() => {
          if (!hlsRef.current) {
            setIsBuffering(false);
            setErrorMsg('تعذر تشغيل هذا الرابط — جرّب سيرفراً آخر أو تحقق من الشبكة');
          }
        }}
        onClick={() => {
          if (controlsVisible) togglePlay();
          else showControls(true);
        }}
        className={`w-full h-full ${videoObjectClass} ${isAudioOnly ? 'opacity-0' : 'opacity-100'}`}
      />

      {/* ===== Audio-Only TV Stage (Quran Emerald-Gold / Radio Orange) ===== */}
      {isAudioOnly && (
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-6 px-8 text-center ${
            isQuran
              ? 'bg-gradient-to-br from-[#0F5C45] via-[#083A2C] to-[#041D16]'
              : 'bg-gradient-to-br from-[#1B1512] via-[#0E0E14] to-[#0A0A0D]'
          }`}
        >
          <div
            className={`w-36 h-36 rounded-full grid place-items-center shadow-2xl border-2 ${
              isQuran
                ? 'bg-black/30 border-[#F6D98A]/60 text-[#F6D98A]'
                : 'bg-[var(--accent)]/15 border-[var(--accent)]/50 text-[var(--accent)]'
            }`}
          >
            {isQuran ? <BookOpenText className="w-16 h-16" /> : <Radio className="w-16 h-16" />}
          </div>
          <div>
            <h1 className="font-display text-4xl lg:text-5xl text-white">{request.title}</h1>
            <p className={`text-[1rem] mt-2 font-bold ${isQuran ? 'text-[#F6D98A]' : 'text-[var(--accent-2)]'}`}>
              {isQuran ? 'بث مباشر للقرآن الكريم' : request.subtitle || 'بث صوتي مباشر'}
            </p>
          </div>
          <div className="scale-150 pt-2">
            {isPlaying ? <EqualizerBars color={isQuran ? '#F6D98A' : '#FF7A1A'} /> : null}
          </div>
        </div>
      )}

      {/* ===== Buffering Spinner ===== */}
      {isBuffering && !errorMsg && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/30">
          <div className="w-14 h-14 rounded-full border-4 border-white/20 border-t-[var(--accent)] animate-spin" />
          <span className="text-[1rem] font-bold text-white drop-shadow">جارٍ التحميل…</span>
        </div>
      )}

      {/* ===== Error Overlay ===== */}
      {errorMsg && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-5 bg-black/88 p-8 text-center">
          <h2 className="font-display text-3xl text-white">تعذّر تشغيل البث</h2>
          <p className="text-[1rem] text-[var(--text-2)] max-w-xl">{errorMsg}</p>
          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-2 h-12 px-7 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] font-extrabold"
              {...tvProps({ id: 'player-retry', zone: 'player', prefer: true })}
            >
              <RotateCw className="w-5 h-5" />
              <span>إعادة المحاولة</span>
            </button>
            {servers.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setPanel('servers');
                }}
                className="inline-flex items-center gap-2 h-12 px-7 rounded-full bg-[var(--bg-3)] text-white font-bold"
                {...tvProps({ id: 'player-err-servers', zone: 'player' })}
              >
                <Server className="w-5 h-5" />
                <span>تبديل السيرفر</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 h-12 px-7 rounded-full bg-white/10 text-white font-bold"
              {...tvProps({ id: 'player-err-close', zone: 'player' })}
            >
              <ArrowRight className="w-5 h-5" />
              <span>عودة</span>
            </button>
          </div>
        </div>
      )}

      {/* ===== Top & Bottom Remote Controls Overlay ===== */}
      {(controlsVisible || isAudioOnly) && !errorMsg && (
        <>
          {/* Top Bar */}
          <div className="absolute inset-x-0 top-0 z-20 p-6 lg:p-8 bg-gradient-to-b from-black/88 via-black/45 to-transparent flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="رجوع"
                className="w-12 h-12 rounded-full bg-black/55 border border-white/20 grid place-items-center text-white shrink-0"
                {...tvProps({ id: 'player-back', zone: 'player', group: 'p-top' })}
              >
                <ArrowRight className="w-6 h-6" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-3">
                  <h2 className="text-xl lg:text-2xl font-bold text-white truncate">{request.title}</h2>
                  {isLive && (
                    <span className="shrink-0 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[var(--live-solid)] text-white text-[0.75rem] font-extrabold">
                      <i className="live-dot !w-2 !h-2" />
                      مباشر
                    </span>
                  )}
                </div>
                {request.subtitle && (
                  <p className="text-[0.82rem] text-white/70 truncate mt-0.5">{request.subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {extraSource && (
                <span className="px-3.5 py-1.5 rounded-full bg-[var(--accent)]/25 border border-[var(--accent)]/50 text-[var(--accent-2)] text-[0.78rem] font-bold">
                  صوت إضافي: {extraSource.name}
                </span>
              )}
              {onToggleFav && (
                <button
                  type="button"
                  onClick={onToggleFav}
                  aria-label="المفضلة"
                  className={`w-12 h-12 rounded-full border grid place-items-center ${
                    isFav
                      ? 'bg-[var(--gold)]/20 border-[var(--gold)] text-[var(--gold)]'
                      : 'bg-black/55 border-white/20 text-white'
                  }`}
                  {...tvProps({ id: 'player-fav', zone: 'player', group: 'p-top' })}
                >
                  <Star className={`w-5 h-5 ${isFav ? 'fill-current' : ''}`} />
                </button>
              )}
              {servers.length > 1 && (
                <button
                  type="button"
                  onClick={() => setPanel((p) => (p === 'servers' ? 'none' : 'servers'))}
                  className="h-12 px-4 rounded-full bg-black/55 border border-white/20 inline-flex items-center gap-2 text-white font-bold text-[0.86rem]"
                  {...tvProps({ id: 'player-servers-btn', zone: 'player', group: 'p-top' })}
                >
                  <Server className="w-5 h-5" />
                  <span>سيرفر {serverIdx + 1}/{servers.length}</span>
                </button>
              )}
            </div>
          </div>

          {/* Bottom Controls Bar */}
          <div className="absolute inset-x-0 bottom-0 z-20 p-6 lg:p-8 bg-gradient-to-t from-black/92 via-black/60 to-transparent flex flex-col gap-4">
            {/* Seek Bar (VOD) — always LTR so fill, thumb, timestamps, and click/drag match */}
            {!isLive && Number.isFinite(duration) && duration > 0 && (
              <div dir="ltr" className="flex items-center gap-4">
                <span className="text-[0.85rem] font-bold text-white tabular-nums w-16 text-center shrink-0">
                  {formatTime(currentTime)}
                </span>
                <div
                  role="slider"
                  aria-label="شريط التقدم"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(duration)}
                  aria-valuenow={Math.round(currentTime)}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (rect.width > 0) seekToFraction((e.clientX - rect.left) / rect.width);
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons !== 1) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (rect.width > 0) seekToFraction((e.clientX - rect.left) / rect.width);
                  }}
                  className="relative flex-1 py-4 cursor-pointer tv-seek-focus flex items-center"
                  {...tvProps({
                    id: 'player-seekbar',
                    zone: 'player',
                    group: 'p-seek',
                    down: 'player-playpause',
                    up: 'player-back',
                  })}
                >
                  <div className="relative w-full flex items-center">
                    <div className="tv-seek-track relative w-full h-1.5 rounded-full bg-white/25 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent)]"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <span
                      className="tv-seek-thumb absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[var(--accent)] border-2 border-white shadow-lg pointer-events-none"
                      style={{ left: `${progressPct}%` }}
                    />
                  </div>
                </div>
                <span className="text-[0.85rem] font-bold text-white/75 tabular-nums w-16 text-center shrink-0">
                  {formatTime(duration)}
                </span>
              </div>
            )}

            {/* Transport + Settings Row */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                  className="w-14 h-14 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] grid place-items-center shadow-xl"
                  {...tvProps({
                    id: 'player-playpause',
                    zone: 'player',
                    group: 'p-bot',
                    prefer: true,
                    up: !isLive && Number.isFinite(duration) && duration > 0 ? 'player-seekbar' : 'player-back',
                  })}
                >
                  {isPlaying ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 fill-current" />}
                </button>

                {!isLive && (
                  <>
                    <button
                      type="button"
                      onClick={() => seekBy(-10)}
                      className="h-12 px-4 rounded-full bg-white/12 border border-white/15 inline-flex items-center gap-1.5 text-white font-bold text-[0.84rem]"
                      {...tvProps({ id: 'player-rw', zone: 'player', group: 'p-bot' })}
                    >
                      <RotateCcw className="w-5 h-5" />
                      <span>-10ث</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => seekBy(10)}
                      className="h-12 px-4 rounded-full bg-white/12 border border-white/15 inline-flex items-center gap-1.5 text-white font-bold text-[0.84rem]"
                      {...tvProps({ id: 'player-ff', zone: 'player', group: 'p-bot' })}
                    >
                      <span>+10ث</span>
                      <RotateCw className="w-5 h-5" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? 'إلغاء الكتم' : 'كتم الصوت'}
                  className="w-12 h-12 rounded-full bg-white/12 border border-white/15 grid place-items-center text-white"
                  {...tvProps({ id: 'player-mute', zone: 'player', group: 'p-bot' })}
                >
                  {muted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {!isLive && (
                  <button
                    type="button"
                    onClick={cycleSpeed}
                    className="h-11 px-4 rounded-full bg-white/12 border border-white/15 inline-flex items-center gap-1.5 text-white font-bold text-[0.82rem]"
                    {...tvProps({ id: 'player-speed', zone: 'player', group: 'p-bot' })}
                  >
                    <Gauge className="w-4 h-4" />
                    <span>{speed}x</span>
                  </button>
                )}

                {!isAudioOnly && (
                  <button
                    type="button"
                    onClick={cycleAspect}
                    className="h-11 px-4 rounded-full bg-white/12 border border-white/15 inline-flex items-center gap-1.5 text-white font-bold text-[0.82rem]"
                    {...tvProps({ id: 'player-aspect', zone: 'player', group: 'p-bot' })}
                  >
                    <Maximize className="w-4 h-4" />
                    <span>{ASPECT_LABELS[aspect]}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setPanel((p) => (p === 'mixer' ? 'none' : 'mixer'))}
                  className={`h-11 px-4 rounded-full border inline-flex items-center gap-1.5 font-bold text-[0.82rem] ${
                    extraSource
                      ? 'bg-[var(--accent)]/25 border-[var(--accent)] text-[var(--accent-2)]'
                      : 'bg-white/12 border-white/15 text-white'
                  }`}
                  {...tvProps({ id: 'player-mixer-btn', zone: 'player', group: 'p-bot' })}
                >
                  <Headphones className="w-4 h-4" />
                  <span>صوت إضافي</span>
                </button>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="h-11 px-4 rounded-full bg-white/12 border border-white/15 inline-flex items-center gap-1.5 text-white font-bold text-[0.82rem]"
                  {...tvProps({ id: 'player-fs', zone: 'player', group: 'p-bot' })}
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Minimize className="w-4 h-4" />}
                  <span>{isFullscreen ? 'إنهاء الملء' : 'ملء الشاشة'}</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ===== Server Switcher Side Drawer ===== */}
      {panel === 'servers' && (
        <div
          data-tv-scope="player-panel"
          data-tv-priority="95"
          className="absolute inset-y-0 left-0 z-40 w-full max-w-md bg-[#111118]/98 border-r border-[var(--line-2)] shadow-2xl p-6 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-2xl text-white">تبديل السيرفر</h3>
            <button
              type="button"
              onClick={() => setPanel('none')}
              className="w-10 h-10 rounded-full bg-[var(--bg-3)] grid place-items-center text-white"
              {...tvProps({ id: 'player-srv-close', zone: 'modal' })}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto no-scrollbar flex flex-col gap-2.5">
            {servers.map((srv, idx) => (
              <button
                key={`${srv.url}-${idx}`}
                type="button"
                onClick={() => switchServer(srv, idx)}
                className={`p-4 rounded-2xl border text-right flex items-center justify-between ${
                  idx === serverIdx
                    ? 'bg-[var(--accent)]/16 border-[var(--accent)] text-white'
                    : 'bg-[var(--bg-2)] border-[var(--line)] text-[var(--text-2)]'
                }`}
                {...tvProps({ id: `player-srv-${idx}`, zone: 'modal', prefer: idx === serverIdx })}
              >
                <span className="font-bold">{srv.label || `سيرفر ${idx + 1}`}</span>
                <span className="text-[0.75rem] opacity-75">
                  {idx === serverIdx ? 'يعمل الآن' : srv.type === 'i' ? 'Iframe' : 'بث مباشر'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ===== Extra Audio Mixer Side Drawer ===== */}
      {panel === 'mixer' && (
        <div
          data-tv-scope="player-panel"
          data-tv-priority="95"
          className="absolute inset-y-0 left-0 z-40 w-full max-w-lg bg-[#111118]/98 border-r border-[var(--line-2)] shadow-2xl p-6 flex flex-col gap-4 overflow-hidden"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-2xl text-white">مازج الصوت الإضافي</h3>
              <p className="text-[0.76rem] text-[var(--text-3)]">شغّل تعليقاً أو إذاعة بالتوازي مع الفيديو</p>
            </div>
            <button
              type="button"
              onClick={() => setPanel('none')}
              className="w-10 h-10 rounded-full bg-[var(--bg-3)] grid place-items-center text-white"
              {...tvProps({ id: 'mixer-close', zone: 'modal', prefer: true })}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Dual Volume Controls (100% D-Pad operable buttons) */}
          <div className="rounded-2xl bg-[var(--bg-2)] border border-[var(--line)] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.84rem] font-bold text-white">الصوت الأصلي</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVolume((v) => Math.max(0, +(v - 0.1).toFixed(1)))}
                  className="w-9 h-9 rounded-lg bg-[var(--bg-3)] font-bold text-white"
                  {...tvProps({ id: 'mix-orig-down', zone: 'modal' })}
                >
                  −
                </button>
                <span className="w-12 text-center text-[0.84rem] font-bold tabular-nums text-[var(--accent-2)]">
                  {muted ? 'كتم' : `${Math.round(volume * 100)}%`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMuted(false);
                    setVolume((v) => Math.min(1, +(v + 0.1).toFixed(1)));
                  }}
                  className="w-9 h-9 rounded-lg bg-[var(--bg-3)] font-bold text-white"
                  {...tvProps({ id: 'mix-orig-up', zone: 'modal' })}
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className="w-9 h-9 rounded-lg bg-[var(--bg-3)] grid place-items-center text-white"
                  {...tvProps({ id: 'mix-orig-mute', zone: 'modal' })}
                >
                  {muted ? <VolumeX className="w-4 h-4 text-[var(--bad)]" /> : <Volume2 className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {extraSource && (
              <>
                <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
                  <span className="text-[0.84rem] font-bold text-[var(--accent-2)] truncate max-w-[10rem]">
                    {extraSource.name}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExtraVol((v) => Math.max(0, +(v - 0.1).toFixed(1)))}
                      className="w-9 h-9 rounded-lg bg-[var(--bg-3)] font-bold text-white"
                      {...tvProps({ id: 'mix-ext-down', zone: 'modal' })}
                    >
                      −
                    </button>
                    <span className="w-12 text-center text-[0.84rem] font-bold tabular-nums text-[var(--accent-2)]">
                      {extraMuted ? 'كتم' : `${Math.round(extraVol * 100)}%`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setExtraMuted(false);
                        setExtraVol((v) => Math.min(1, +(v + 0.1).toFixed(1)));
                      }}
                      className="w-9 h-9 rounded-lg bg-[var(--bg-3)] font-bold text-white"
                      {...tvProps({ id: 'mix-ext-up', zone: 'modal' })}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => setExtraMuted((m) => !m)}
                      className="w-9 h-9 rounded-lg bg-[var(--bg-3)] grid place-items-center text-white"
                      {...tvProps({ id: 'mix-ext-mute', zone: 'modal' })}
                    >
                      {extraMuted ? <VolumeX className="w-4 h-4 text-[var(--bad)]" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSaveMixerProfile}
                    className="flex-1 h-10 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] font-bold text-[0.82rem]"
                    {...tvProps({ id: 'mix-save', zone: 'modal' })}
                  >
                    حفظ لهذا المحتوى
                  </button>
                  <button
                    type="button"
                    onClick={handleClearExtraAudio}
                    className="h-10 px-4 rounded-xl bg-[var(--bg-3)] text-[var(--bad)] font-bold text-[0.82rem] inline-flex items-center gap-1"
                    {...tvProps({ id: 'mix-clear', zone: 'modal' })}
                  >
                    <Trash2 className="w-4 h-4" />
                    إزالة
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Source Category Tabs */}
          <div className="flex gap-2">
            {(
              [
                ['radio', 'راديو'],
                ['quran', 'قرآن'],
                ['poems', 'قصائد'],
                ['live', 'قنوات'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setMixerTab(k)}
                className={`flex-1 py-2 rounded-xl text-[0.8rem] font-bold border ${
                  mixerTab === k
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                    : 'bg-[var(--bg-2)] text-[var(--text-2)] border-[var(--line)]'
                }`}
                {...tvProps({ id: `mix-tab-${k}`, zone: 'modal' })}
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* Audio Sources List */}
          <div className="flex-1 overflow-y-auto no-scrollbar flex flex-col gap-2">
            {audioCatalog[mixerTab].slice(0, 40).map((ch) => {
              const sUrl = ch.servers.find((s) => s.type === 'v')?.url;
              if (!sUrl) return null;
              const selected = extraSource?.url === sUrl;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setExtraSource({ name: ch.name, url: sUrl, type: 'u' });
                    onNotify(`تم تفعيل الصوت الإضافي: ${ch.name}`, 'ok');
                  }}
                  className={`p-3 rounded-xl border text-right flex items-center justify-between ${
                    selected
                      ? 'bg-[var(--accent)]/18 border-[var(--accent)] text-white'
                      : 'bg-[var(--bg-2)] border-[var(--line)] text-[var(--text-2)]'
                  }`}
                  {...tvProps({ id: `mix-src-${ch.id}`, zone: 'modal' })}
                >
                  <span className="truncate font-bold text-[0.86rem]">{ch.name}</span>
                  {selected && <EqualizerBars color="#FF7A1A" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
