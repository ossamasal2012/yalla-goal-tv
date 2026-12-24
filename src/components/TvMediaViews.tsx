import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clapperboard,
  Play,
  RotateCw,
  Server,
  Star,
  Tv2,
} from 'lucide-react';
import type {
  DirectEpisode,
  DirectMediaItem,
  MediaCatalogItem,
  ServerSource,
} from '../types';
import { normalizeArabic } from '../lib/utils';
import { tvProps } from '../lib/spatialNav';
import { TvEmptyState, TvPosterCard, TvSkeletonRail } from './Cards';

const PAGE_SIZE = 48;

export const TvMediaListScreen: React.FC<{
  kind: 'films' | 'series';
  items: MediaCatalogItem[];
  loading: boolean;
  failedServers: number;
  onRetryFailed: () => void;
  onOpenMedia: (item: MediaCatalogItem) => void;
}> = ({ kind, items, loading, failedServers, onRetryFailed, onOpenMedia }) => {
  const [filterText, setFilterText] = useState('الكل');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const title = kind === 'films' ? 'الأفلام' : 'المسلسلات';
  const genres = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((it) => {
      const g = (it.genre || '').split(/[,،/|]/)[0].trim();
      if (!g) return;
      map.set(g, (map.get(g) || 0) + 1);
    });
    return ['الكل', ...Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12).map((e) => e[0])];
  }, [items]);

  const filtered = useMemo(() => {
    if (filterText === 'الكل') return items;
    const n = normalizeArabic(filterText);
    return items.filter((it) => normalizeArabic(it.genre || '').includes(n));
  }, [items, filterText]);

  const visible = filtered.slice(0, visibleCount);

  return (
    <div className="flex flex-col gap-5 pb-14 anim-tv-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <span className="w-13 h-13 rounded-2xl bg-[var(--bg-2)] border border-[var(--line-2)] grid place-items-center text-[var(--accent)]">
            {kind === 'films' ? <Clapperboard className="w-7 h-7" /> : <Tv2 className="w-7 h-7" />}
          </span>
          <div>
            <h1 className="font-display text-3xl text-white leading-tight">{title}</h1>
            <p className="text-[0.86rem] text-[var(--text-3)]">
              {loading ? `جارٍ تحميل الكتالوج… (${items.length})` : `${filtered.length} عمل متاح`}
            </p>
          </div>
        </div>
      </div>

      {failedServers > 0 && (
        <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[var(--warn)]/12 border border-[var(--warn)]/35">
          <div className="flex items-center gap-3 text-[0.88rem] text-[var(--warn)] font-bold">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>تعذّر تحميل بيانات {failedServers} سيرفر Xtream</span>
          </div>
          <button
            type="button"
            onClick={onRetryFailed}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--warn)] text-black font-extrabold text-[0.82rem]"
            {...tvProps({ id: `${kind}-retry-servers`, zone: 'main' })}
          >
            <RotateCw className="w-4 h-4" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      )}

      {genres.length > 2 && (
        <div data-tv-rail="true" className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1.5 px-1">
          {genres.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => {
                setFilterText(g);
                setVisibleCount(PAGE_SIZE);
              }}
              className={`shrink-0 px-4 py-2 rounded-full text-[0.84rem] font-bold border ${
                filterText === g
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                  : 'bg-[var(--bg-2)] text-[var(--text-2)] border-[var(--line-2)]'
              }`}
              {...tvProps({ id: `${kind}-genre-${g}`, zone: 'main', group: `${kind}-genres`, active: filterText === g })}
            >
              {g}
            </button>
          ))}
        </div>
      )}

      {loading && items.length === 0 ? (
        <TvSkeletonRail count={6} poster />
      ) : visible.length === 0 ? (
        <TvEmptyState
          title={`لا توجد ${title} متاحة حالياً`}
          description="يمكنك تحديث البيانات من الإعدادات أو المحاولة لاحقاً."
          icon={kind === 'films' ? <Clapperboard className="w-8 h-8" /> : <Tv2 className="w-8 h-8" />}
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 px-1">
          {visible.map((item, idx) => (
            <TvPosterCard
              key={item.id}
              id={`media-${kind}-${item.id}`}
              group={`${kind}-grid`}
              prefer={idx === 0}
              title={item.name}
              poster={item.poster}
              year={item.year}
              rate={item.rate}
              badge={item.source === 'direct' ? 'مباشر' : undefined}
              inRail={false}
              onSelect={() => onOpenMedia(item)}
            />
          ))}
        </div>
      )}

      {filtered.length > visibleCount && (
        <div className="flex justify-center pt-4">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
            className="px-9 py-3 rounded-full bg-[var(--bg-2)] border border-[var(--line-2)] text-white font-bold text-[0.9rem]"
            {...tvProps({ id: `${kind}-load-more`, zone: 'main' })}
          >
            عرض المزيد ({filtered.length - visibleCount} متبقي)
          </button>
        </div>
      )}
    </div>
  );
};

export const TvDirectDetailScreen: React.FC<{
  item: DirectMediaItem;
  onBack: () => void;
  onPlayServers: (title: string, servers: ServerSource[], opts?: { poster?: string; resumeKey?: string }) => void;
}> = ({ item, onBack, onPlayServers }) => {
  const [seasonIdx, setSeasonIdx] = useState(0);
  const activeSeason = item.seasons[seasonIdx];

  const handlePlayEpisode = (ep: DirectEpisode) => {
    onPlayServers(`${item.name} — ${ep.name}`, ep.servers, {
      poster: ep.poster || item.poster,
      resumeKey: ep.rk,
    });
  };

  return (
    <div className="flex flex-col gap-7 pb-14 anim-tv-in">
      <div className="relative rounded-[2rem] overflow-hidden border border-[var(--line-2)] bg-[var(--bg-1)]">
        {item.poster && (
          <img
            src={item.poster}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-l from-[#0A0A0D] via-[#0A0A0D]/88 to-[#0A0A0D]/55 pointer-events-none" />

        <div className="relative z-10 p-8 lg:p-10 flex flex-col md:flex-row gap-8 items-start">
          <div className="w-44 lg:w-52 shrink-0 aspect-[2/3] rounded-2xl overflow-hidden bg-[var(--bg-2)] border border-white/15 shadow-2xl grid place-items-center">
            {item.poster ? (
              <img
                src={item.poster}
                alt={item.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <Clapperboard className="w-12 h-12 text-[var(--text-4)]" />
            )}
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-4 items-start">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 text-[0.82rem] font-bold text-white"
              {...tvProps({ id: 'direct-back', zone: 'main' })}
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع</span>
            </button>

            <h1 className="font-display text-4xl lg:text-5xl text-white leading-tight">{item.name}</h1>

            <div className="flex flex-wrap items-center gap-2.5 text-[0.82rem] font-bold">
              {item.rate > 0 && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--gold)]/20 text-[var(--gold)]">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  {item.rate.toFixed(1)}
                </span>
              )}
              {item.year && (
                <span className="px-3 py-1 rounded-full bg-white/10 text-white">{item.year}</span>
              )}
              {item.genre && (
                <span className="px-3 py-1 rounded-full bg-white/10 text-[var(--text-2)]">{item.genre}</span>
              )}
            </div>

            {item.plot && (
              <p className="text-[0.95rem] text-[var(--text-2)] leading-relaxed max-w-2xl">
                {item.plot}
              </p>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              {item.servers.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onPlayServers(item.name, item.servers, {
                      poster: item.poster,
                      resumeKey: item.rk,
                    })
                  }
                  className="inline-flex items-center gap-2.5 h-13 px-8 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] font-extrabold text-[0.98rem]"
                  {...tvProps({ id: 'direct-play', zone: 'main', prefer: true })}
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>{item.servers.length > 1 ? 'شاهد الآن (اختر السيرفر)' : 'شاهد الآن'}</span>
                </button>
              )}
              {item.servers.length > 1 && (
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--bg-3)] text-[0.8rem] text-[var(--text-2)] font-bold">
                  <Server className="w-4 h-4" />
                  {item.servers.length} سيرفرات
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Seasons & Episodes (for Direct Series) */}
      {item.seasons.length > 0 && (
        <section className="flex flex-col gap-4">
          <div data-tv-rail="true" className="flex gap-2.5 overflow-x-auto no-scrollbar py-1 px-1">
            {item.seasons.map((s, idx) => (
              <button
                key={s.name}
                type="button"
                onClick={() => setSeasonIdx(idx)}
                className={`shrink-0 px-5 py-2.5 rounded-full font-bold text-[0.88rem] border ${
                  seasonIdx === idx
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                    : 'bg-[var(--bg-2)] text-[var(--text-2)] border-[var(--line-2)]'
                }`}
                {...tvProps({
                  id: `direct-season-${idx}`,
                  zone: 'main',
                  group: 'direct-seasons',
                  active: seasonIdx === idx,
                })}
              >
                {s.name} ({s.episodes.length})
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 px-1">
            {activeSeason?.episodes.map((ep, idx) => (
              <button
                key={`${seasonIdx}-${ep.rk}`}
                type="button"
                onClick={() => handlePlayEpisode(ep)}
                className="flex items-center gap-4 p-4 rounded-2xl bg-[var(--bg-2)] border border-[var(--line)] text-right"
                {...tvProps({
                  id: `direct-ep-${seasonIdx}-${idx}`,
                  zone: 'main',
                  group: 'direct-episodes',
                  prefer: item.servers.length === 0 && idx === 0,
                })}
              >
                <span className="w-11 h-11 rounded-xl bg-[var(--accent)]/16 text-[var(--accent)] font-display text-xl grid place-items-center shrink-0">
                  {idx + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-[0.92rem] text-white truncate">{ep.name}</div>
                  <div className="text-[0.74rem] text-[var(--text-3)] mt-0.5">
                    {ep.duration || `${ep.servers.length} سيرفر متاح`}
                  </div>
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
