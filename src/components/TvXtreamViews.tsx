import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  ExternalLink,
  Folder,
  Play,
  SatelliteDish,
  Star,
  Tv,
  Tv2,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  XtreamAccountInfo,
  XtreamCategory,
  XtreamContentKind,
  XtreamEpisode,
  XtreamSeriesInfo,
  XtreamServer,
  XtreamStreamItem,
  XtreamVodInfo,
} from '../types';
import {
  buildXtreamStreamUrl,
  fetchXtreamAccount,
  fetchXtreamCategories,
  fetchXtreamSeriesInfo,
  fetchXtreamStreams,
  fetchXtreamVodInfo,
} from '../lib/xtream';
import { isYouTubeUrl, toYouTubeEmbedUrl } from '../lib/utils';
import { YT_EMBED_PROXY } from '../lib/constants';
import { tvProps } from '../lib/spatialNav';
import { TvChannelCard, TvEmptyState, TvPosterCard, TvSkeletonRail } from './Cards';

const PAGE_SIZE = 48;

/* ===== 1. Xtream Servers List ===== */
export const TvXtreamListScreen: React.FC<{
  servers: XtreamServer[];
  onSelectServer: (serverId: string) => void;
}> = ({ servers, onSelectServer }) => (
  <div className="flex flex-col gap-6 pb-14 anim-tv-in">
    <div className="flex items-center gap-3.5">
      <span className="w-13 h-13 rounded-2xl bg-[var(--bg-2)] border border-[var(--line-2)] grid place-items-center text-[var(--shield)]">
        <SatelliteDish className="w-7 h-7" />
      </span>
      <div>
        <h1 className="font-display text-3xl text-white">سيرفرات Xtream</h1>
        <p className="text-[0.86rem] text-[var(--text-3)]">
          اختر سيرفراً لتصفح البث المباشر والأفلام والمسلسلات
        </p>
      </div>
    </div>

    {servers.length === 0 ? (
      <TvEmptyState
        title="لا توجد سيرفرات Xtream مضافة"
        description="تأكد من توفر ملف xtream.json أو حاول تحديث البيانات من الإعدادات."
        icon={<SatelliteDish className="w-8 h-8" />}
      />
    ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 px-1">
        {servers.map((srv, idx) => (
          <button
            key={srv.id}
            type="button"
            onClick={() => onSelectServer(srv.id)}
            className="p-5 rounded-3xl bg-[var(--bg-2)] border border-[var(--line-2)] text-right flex flex-col gap-3"
            {...tvProps({ id: `xt-srv-${srv.id}`, zone: 'main', group: 'xt-servers', prefer: idx === 0 })}
          >
            <div className="flex items-center justify-between w-full">
              <span className="w-12 h-12 rounded-2xl bg-[var(--shield)]/18 text-[var(--shield)] grid place-items-center">
                <SatelliteDish className="w-6 h-6" />
              </span>
              <span className="px-3 py-1 rounded-full bg-[var(--bg-3)] text-[0.72rem] font-bold text-[var(--text-2)]">
                Xtream #{idx + 1}
              </span>
            </div>
            <div>
              <div className="text-[1.1rem] font-bold text-white truncate">{srv.name}</div>
              <div className="text-[0.78rem] text-[var(--text-3)] truncate mt-0.5">{srv.host}</div>
            </div>
          </button>
        ))}
      </div>
    )}
  </div>
);

/* ===== 2. Xtream Server Home ===== */
export const TvXtreamServerScreen: React.FC<{
  server: XtreamServer;
  onBack: () => void;
  onOpenKind: (kind: XtreamContentKind) => void;
}> = ({ server, onBack, onOpenKind }) => {
  const [account, setAccount] = useState<XtreamAccountInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    fetchXtreamAccount(server)
      .then((info) => {
        if (alive) setAccount(info);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : 'تعذر الاتصال بالسيرفر');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [server]);

  const isActive = account?.status.toLowerCase() === 'active';

  const tiles: Array<{ kind: XtreamContentKind; title: string; desc: string; icon: React.ReactNode; color: string }> = [
    {
      kind: 'live',
      title: 'القنوات المباشرة',
      desc: 'تصفح جميع باقات البث المباشر',
      icon: <Tv className="w-8 h-8" />,
      color: 'from-[#FF7A1A]/30 to-[#18181F]',
    },
    {
      kind: 'movie',
      title: 'الأفلام (VOD)',
      desc: 'أحدث الأفلام العربية والأجنبية',
      icon: <Clapperboard className="w-8 h-8" />,
      color: 'from-[#D93C52]/30 to-[#18181F]',
    },
    {
      kind: 'series',
      title: 'المسلسلات',
      desc: 'مواسم وحلقات مرتّبة وجاهزة للمشاهدة',
      icon: <Tv2 className="w-8 h-8" />,
      color: 'from-[#8A5CF0]/30 to-[#18181F]',
    },
  ];

  return (
    <div className="flex flex-col gap-6 pb-14 anim-tv-in">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onBack}
          className="w-12 h-12 rounded-2xl bg-[var(--bg-2)] border border-[var(--line-2)] grid place-items-center text-white"
          {...tvProps({ id: 'xt-srv-back', zone: 'main' })}
        >
          <ArrowRight className="w-5 h-5" />
        </button>
        <div>
          <h1 className="font-display text-3xl text-white">{server.name}</h1>
          <p className="text-[0.82rem] text-[var(--text-3)]">{server.host}</p>
        </div>
      </div>

      {/* Account Status Banner */}
      <div
        className={`rounded-3xl p-5 border flex flex-wrap items-center justify-between gap-4 ${
          error
            ? 'bg-[var(--bad)]/12 border-[var(--bad)]/40'
            : isActive
            ? 'bg-[var(--ok)]/10 border-[var(--ok)]/35'
            : 'bg-[var(--bg-2)] border-[var(--line-2)]'
        }`}
      >
        {loading ? (
          <div className="text-[0.9rem] text-[var(--text-2)] font-bold">جارٍ التحقق من حالة السيرفر…</div>
        ) : error ? (
          <div className="flex items-center gap-3 text-[var(--bad)] font-bold">
            <XCircle className="w-6 h-6" />
            <span>{error}</span>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3">
              {isActive ? (
                <CheckCircle2 className="w-6 h-6 text-[var(--ok)]" />
              ) : (
                <XCircle className="w-6 h-6 text-[var(--warn)]" />
              )}
              <div>
                <div className="font-bold text-white text-[1rem]">
                  الحالة: {isActive ? 'نشط' : account?.status}{' '}
                  {account?.isTrial && <span className="text-[var(--warn)]">(تجريبي)</span>}
                </div>
                <div className="text-[0.8rem] text-[var(--text-2)]">
                  {account?.expDate ? `ينتهي في: ${account.expDate}` : 'صلاحية مفتوحة / غير محددة'}
                </div>
              </div>
            </div>
            {account && account.maxCons > 0 && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-black/30 text-[0.84rem] font-bold text-white">
                <Users className="w-4 h-4 text-[var(--accent)]" />
                <span>
                  المتصلون: {account.activeCons} / {account.maxCons}
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* 3 Big TV Content Folders */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 px-1">
        {tiles.map((t, idx) => (
          <button
            key={t.kind}
            type="button"
            onClick={() => onOpenKind(t.kind)}
            className={`rounded-3xl p-7 bg-gradient-to-br ${t.color} border border-[var(--line-2)] text-right flex flex-col gap-5 min-h-[12rem] justify-between`}
            {...tvProps({ id: `xt-tile-${t.kind}`, zone: 'main', group: 'xt-tiles', prefer: idx === 0 })}
          >
            <span className="w-15 h-15 rounded-2xl bg-black/30 grid place-items-center text-white">
              {t.icon}
            </span>
            <div>
              <div className="font-display text-2xl text-white">{t.title}</div>
              <div className="text-[0.84rem] text-[var(--text-2)] mt-1">{t.desc}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

/* ===== 3. Xtream Categories ===== */
export const TvXtreamCategoriesScreen: React.FC<{
  server: XtreamServer;
  kind: XtreamContentKind;
  onBack: () => void;
  onSelectCategory: (catId: string, catName: string) => void;
}> = ({ server, kind, onBack, onSelectCategory }) => {
  const [cats, setCats] = useState<XtreamCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    fetchXtreamCategories(server, kind)
      .then((list) => {
        if (alive) setCats([{ id: 'all', name: 'الكل' }, ...list]);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : 'تعذر جلب التصنيفات');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [server, kind]);

  const label = kind === 'live' ? 'القنوات المباشرة' : kind === 'movie' ? 'الأفلام' : 'المسلسلات';

  return (
    <div className="flex flex-col gap-5 pb-14 anim-tv-in">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onBack}
          className="w-12 h-12 rounded-2xl bg-[var(--bg-2)] border border-[var(--line-2)] grid place-items-center text-white"
          {...tvProps({ id: 'xt-cats-back', zone: 'main' })}
        >
          <ArrowRight className="w-5 h-5" />
        </button>
        <div>
          <h1 className="font-display text-3xl text-white">{label}</h1>
          <p className="text-[0.84rem] text-[var(--text-3)]">{server.name}</p>
        </div>
      </div>

      {loading ? (
        <TvSkeletonRail />
      ) : error ? (
        <TvEmptyState title="تعذر تحميل التصنيفات" description={error} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 px-1">
          {cats.map((cat, idx) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id, cat.name)}
              className={`p-4 rounded-2xl border text-right flex items-center gap-3.5 ${
                cat.id === 'all'
                  ? 'bg-[var(--accent)]/15 border-[var(--accent)]/45 text-white'
                  : 'bg-[var(--bg-2)] border-[var(--line)] text-white'
              }`}
              {...tvProps({ id: `xt-cat-${cat.id}`, zone: 'main', group: 'xt-cats', prefer: idx === 0 })}
            >
              <Folder className={`w-5 h-5 shrink-0 ${cat.id === 'all' ? 'text-[var(--accent)]' : 'text-[var(--text-3)]'}`} />
              <span className="font-bold text-[0.94rem] truncate">{cat.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/* ===== 4. Xtream Content Grid ===== */
export const TvXtreamContentScreen: React.FC<{
  server: XtreamServer;
  kind: XtreamContentKind;
  categoryId: string;
  categoryName: string;
  onBack: () => void;
  onPlayLive: (item: XtreamStreamItem) => void;
  onOpenVod: (item: XtreamStreamItem) => void;
  onOpenSeries: (item: XtreamStreamItem) => void;
}> = ({
  server,
  kind,
  categoryId,
  categoryName,
  onBack,
  onPlayLive,
  onOpenVod,
  onOpenSeries,
}) => {
  const [items, setItems] = useState<XtreamStreamItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    setVisibleCount(PAGE_SIZE);
    fetchXtreamStreams(server, kind, categoryId)
      .then((list) => {
        if (alive) setItems(list);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : 'تعذر تحميل المحتوى');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [server, kind, categoryId]);

  const visible = items.slice(0, visibleCount);

  return (
    <div className="flex flex-col gap-5 pb-14 anim-tv-in">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onBack}
          className="w-12 h-12 rounded-2xl bg-[var(--bg-2)] border border-[var(--line-2)] grid place-items-center text-white"
          {...tvProps({ id: 'xt-content-back', zone: 'main' })}
        >
          <ArrowRight className="w-5 h-5" />
        </button>
        <div>
          <h1 className="font-display text-3xl text-white">{categoryName}</h1>
          <p className="text-[0.84rem] text-[var(--text-3)]">
            {server.name} • {items.length} عنصر
          </p>
        </div>
      </div>

      {loading ? (
        <TvSkeletonRail poster={kind !== 'live'} />
      ) : error ? (
        <TvEmptyState title="تعذر تحميل القائمة" description={error} />
      ) : visible.length === 0 ? (
        <TvEmptyState title="لا توجد عناصر في هذا التصنيف" />
      ) : kind === 'live' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 px-1">
          {visible.map((it, idx) => (
            <TvChannelCard
              key={it.id}
              id={`xt-item-${it.id}`}
              group="xt-items"
              prefer={idx === 0}
              wide={false}
              channel={{
                id: it.id,
                name: it.name,
                logo: it.icon,
                category: categoryName,
                servers: it.streamUrl ? [{ type: 'v', url: it.streamUrl }] : [],
                kind: 'live',
              }}
              onSelect={() => onPlayLive(it)}
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 px-1">
          {visible.map((it, idx) => (
            <TvPosterCard
              key={it.id}
              id={`xt-item-${it.id}`}
              group="xt-items"
              prefer={idx === 0}
              title={it.name}
              poster={it.icon}
              year={it.year}
              rate={it.rating}
              inRail={false}
              onSelect={() => (kind === 'movie' ? onOpenVod(it) : onOpenSeries(it))}
            />
          ))}
        </div>
      )}

      {items.length > visibleCount && (
        <div className="flex justify-center pt-4">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
            className="px-9 py-3 rounded-full bg-[var(--bg-2)] border border-[var(--line-2)] text-white font-bold"
            {...tvProps({ id: 'xt-load-more', zone: 'main' })}
          >
            عرض المزيد ({items.length - visibleCount} متبقي)
          </button>
        </div>
      )}
    </div>
  );
};

/* ===== 5. Xtream VOD Detail ===== */
export const TvXtreamVodDetailScreen: React.FC<{
  server: XtreamServer;
  streamId: string;
  name: string;
  icon?: string;
  extension?: string;
  rate?: number;
  onBack: () => void;
  onPlay: (title: string, url: string, opts: { poster?: string; resumeKey: string }) => void;
  onPlayTrailer: (title: string, url: string) => void;
}> = ({ server, streamId, name, icon, extension, rate, onBack, onPlay, onPlayTrailer }) => {
  const [info, setInfo] = useState<XtreamVodInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchXtreamVodInfo(server, streamId)
      .then((res) => {
        if (alive) setInfo(res);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [server, streamId]);

  const title = info?.name || name;
  const poster = info?.poster || icon;
  const backdrop = info?.backdrop || poster;
  const ext = info?.containerExtension || extension || 'mp4';
  const streamUrl = buildXtreamStreamUrl(server, 'movie', streamId, ext);
  const rating = info?.rating || rate || 0;
  const trailerUrl = info?.trailer
    ? info.trailer.startsWith('http')
      ? info.trailer
      : `https://www.youtube.com/watch?v=${info.trailer}`
    : '';

  return (
    <div className="flex flex-col gap-6 pb-14 anim-tv-in">
      <div className="relative rounded-[2rem] overflow-hidden border border-[var(--line-2)] bg-[var(--bg-1)]">
        {backdrop && (
          <img
            src={backdrop}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-22 pointer-events-none"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-l from-[#0A0A0D] via-[#0A0A0D]/88 to-[#0A0A0D]/52 pointer-events-none" />

        <div className="relative z-10 p-8 lg:p-10 flex flex-col md:flex-row gap-8 items-start">
          <div className="w-44 lg:w-56 shrink-0 aspect-[2/3] rounded-2xl overflow-hidden bg-[var(--bg-2)] border border-white/15 shadow-2xl grid place-items-center">
            {poster ? (
              <img src={poster} alt={title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            ) : (
              <Clapperboard className="w-12 h-12 text-[var(--text-4)]" />
            )}
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-4 items-start">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 text-[0.82rem] font-bold text-white"
              {...tvProps({ id: 'vod-back', zone: 'main' })}
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع</span>
            </button>

            <h1 className="font-display text-4xl lg:text-5xl text-white leading-tight">{title}</h1>

            <div className="flex flex-wrap items-center gap-2.5 text-[0.82rem] font-bold">
              {rating > 0 && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--gold)]/20 text-[var(--gold)]">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  {rating.toFixed(1)}
                </span>
              )}
              {info?.year && <span className="px-3 py-1 rounded-full bg-white/10 text-white">{info.year}</span>}
              {info?.duration && <span className="px-3 py-1 rounded-full bg-white/10 text-white">{info.duration}</span>}
              {info?.genre && <span className="px-3 py-1 rounded-full bg-white/10 text-[var(--text-2)]">{info.genre}</span>}
            </div>

            {loading ? (
              <div className="h-16 w-full max-w-xl rounded-xl bg-white/5 animate-pulse" />
            ) : info?.plot ? (
              <p className="text-[0.96rem] text-[var(--text-2)] leading-relaxed max-w-2xl">
                {info.plot}
              </p>
            ) : null}

            {(info?.cast || info?.director) && (
              <div className="text-[0.84rem] text-[var(--text-3)] space-y-1">
                {info.director && <div><strong className="text-[var(--text-2)]">الإخراج:</strong> {info.director}</div>}
                {info.cast && <div className="line-clamp-2"><strong className="text-[var(--text-2)]">البطولة:</strong> {info.cast}</div>}
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  onPlay(title, streamUrl, {
                    poster,
                    resumeKey: `xt-vod-${server.id}-${streamId}`,
                  })
                }
                className="inline-flex items-center gap-2.5 h-13 px-9 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] font-extrabold text-[1rem]"
                {...tvProps({ id: 'vod-play', zone: 'main', prefer: true })}
              >
                <Play className="w-5 h-5 fill-current" />
                <span>شاهد الآن</span>
              </button>

              {trailerUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onPlayTrailer(
                      `إعلان: ${title}`,
                      isYouTubeUrl(trailerUrl) ? toYouTubeEmbedUrl(trailerUrl, YT_EMBED_PROXY) : trailerUrl
                    )
                  }
                  className="inline-flex items-center gap-2 h-13 px-7 rounded-full bg-white/10 border border-white/20 text-white font-bold"
                  {...tvProps({ id: 'vod-trailer', zone: 'main' })}
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>الإعلان التشويقي</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ===== 6. Xtream Series Detail ===== */
export const TvXtreamSeriesDetailScreen: React.FC<{
  server: XtreamServer;
  seriesId: string;
  name: string;
  icon?: string;
  rate?: number;
  onBack: () => void;
  onPlayEpisode: (title: string, ep: XtreamEpisode, poster?: string) => void;
}> = ({ server, seriesId, name, icon, rate, onBack, onPlayEpisode }) => {
  const [info, setInfo] = useState<XtreamSeriesInfo | null>(null);
  const [seasonIdx, setSeasonIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    setSeasonIdx(0);
    fetchXtreamSeriesInfo(server, seriesId)
      .then((res) => {
        if (alive) setInfo(res);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : 'تعذر جلب الحلقات');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [server, seriesId]);

  const title = info?.name || name;
  const poster = info?.poster || icon;
  const backdrop = info?.backdrop || poster;
  const rating = info?.rating || rate || 0;
  const activeSeason = info?.seasons[seasonIdx];

  return (
    <div className="flex flex-col gap-6 pb-14 anim-tv-in">
      <div className="relative rounded-[2rem] overflow-hidden border border-[var(--line-2)] bg-[var(--bg-1)]">
        {backdrop && (
          <img
            src={backdrop}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-22 pointer-events-none"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-l from-[#0A0A0D] via-[#0A0A0D]/88 to-[#0A0A0D]/52 pointer-events-none" />

        <div className="relative z-10 p-8 lg:p-10 flex flex-col md:flex-row gap-8 items-start">
          <div className="w-40 lg:w-52 shrink-0 aspect-[2/3] rounded-2xl overflow-hidden bg-[var(--bg-2)] border border-white/15 shadow-2xl grid place-items-center">
            {poster ? (
              <img src={poster} alt={title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            ) : (
              <Tv2 className="w-12 h-12 text-[var(--text-4)]" />
            )}
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-3.5 items-start">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 text-[0.82rem] font-bold text-white"
              {...tvProps({ id: 'ser-back', zone: 'main' })}
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع</span>
            </button>

            <h1 className="font-display text-4xl lg:text-5xl text-white leading-tight">{title}</h1>

            <div className="flex flex-wrap items-center gap-2.5 text-[0.82rem] font-bold">
              {rating > 0 && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--gold)]/20 text-[var(--gold)]">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  {rating.toFixed(1)}
                </span>
              )}
              {info?.year && <span className="px-3 py-1 rounded-full bg-white/10 text-white">{info.year}</span>}
              {info?.genre && <span className="px-3 py-1 rounded-full bg-white/10 text-[var(--text-2)]">{info.genre}</span>}
            </div>

            {info?.plot && (
              <p className="text-[0.95rem] text-[var(--text-2)] leading-relaxed max-w-2xl line-clamp-4">
                {info.plot}
              </p>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <TvSkeletonRail />
      ) : error ? (
        <TvEmptyState title="تعذر تحميل المواسم" description={error} />
      ) : !info?.seasons.length ? (
        <TvEmptyState title="لا توجد حلقات متاحة لهذا المسلسل" />
      ) : (
        <section className="flex flex-col gap-4">
          {/* Season Tabs */}
          <div data-tv-rail="true" className="flex gap-2.5 overflow-x-auto no-scrollbar py-1 px-1">
            {info.seasons.map((s, idx) => (
              <button
                key={s.seasonNumber}
                type="button"
                onClick={() => setSeasonIdx(idx)}
                className={`shrink-0 px-5 py-2.5 rounded-full font-bold text-[0.9rem] border ${
                  seasonIdx === idx
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                    : 'bg-[var(--bg-2)] text-[var(--text-2)] border-[var(--line-2)]'
                }`}
                {...tvProps({
                  id: `ser-season-${s.seasonNumber}`,
                  zone: 'main',
                  group: 'ser-seasons',
                  active: seasonIdx === idx,
                  prefer: idx === 0,
                })}
              >
                {s.name} ({s.episodes.length})
              </button>
            ))}
          </div>

          {/* Episodes Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 px-1">
            {activeSeason?.episodes.map((ep) => (
              <button
                key={ep.id}
                type="button"
                onClick={() => onPlayEpisode(`${title} — ${ep.title}`, ep, ep.poster || poster)}
                className="flex items-center gap-4 p-4 rounded-2xl bg-[var(--bg-2)] border border-[var(--line)] text-right"
                {...tvProps({ id: `ser-ep-${ep.id}`, zone: 'main', group: 'ser-episodes' })}
              >
                <span className="w-11 h-11 rounded-xl bg-[var(--accent)]/16 text-[var(--accent)] font-display text-xl grid place-items-center shrink-0">
                  {ep.episodeNum}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-[0.92rem] text-white truncate">{ep.title}</div>
                  {ep.duration && (
                    <div className="text-[0.74rem] text-[var(--text-3)] mt-0.5">{ep.duration}</div>
                  )}
                </div>
                <Play className="w-5 h-5 text-[var(--accent)] shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
