import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Channel, MediaCatalogItem } from '../types';
import { normalizeArabic } from '../lib/utils';
import { tvProps } from '../lib/spatialNav';
import { TvKeyboard } from './TvKeyboard';
import { TvChannelCard, TvEmptyState, TvPosterCard, TvSectionHeader } from './Cards';

interface TvSearchScreenProps {
  initialQuery?: string;
  channels: Channel[];
  quran: Channel[];
  poems: Channel[];
  radio: Channel[];
  films: MediaCatalogItem[];
  series: MediaCatalogItem[];
  favorites: string[];
  playingName?: string;
  onPlayChannel: (ch: Channel) => void;
  onOpenMedia: (item: MediaCatalogItem) => void;
}

const SUGGESTIONS = ['beIN', 'SSC', 'العربية', 'القرآن', 'الأفلام', 'روتانا', 'MBC', 'راديو'];

export const TvSearchScreen: React.FC<TvSearchScreenProps> = ({
  initialQuery = '',
  channels,
  quran,
  poems,
  radio,
  films,
  series,
  favorites,
  playingName,
  onPlayChannel,
  onOpenMedia,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const normQ = useMemo(() => normalizeArabic(query), [query]);

  const matchedChannels = useMemo(() => {
    if (!normQ) return [];
    return [...channels, ...quran, ...poems, ...radio]
      .filter((c) => normalizeArabic(`${c.name} ${c.category}`).includes(normQ))
      .slice(0, 24);
  }, [normQ, channels, quran, poems, radio]);

  const matchedFilms = useMemo(() => {
    if (!normQ) return [];
    return films
      .filter((f) => normalizeArabic(`${f.name} ${f.genre} ${f.year}`).includes(normQ))
      .slice(0, 18);
  }, [normQ, films]);

  const matchedSeries = useMemo(() => {
    if (!normQ) return [];
    return series
      .filter((s) => normalizeArabic(`${s.name} ${s.genre} ${s.year}`).includes(normQ))
      .slice(0, 18);
  }, [normQ, series]);

  const totalMatches = matchedChannels.length + matchedFilms.length + matchedSeries.length;

  return (
    <div className="flex flex-col gap-6 pb-14 anim-tv-in">
      {/* Top TV Search Layout: Input + Suggestions on right, On-Screen TV Keyboard on left */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 flex flex-col gap-4">
          <h1 className="font-display text-3xl text-white">البحث في يلا گول</h1>

          <div className="flex items-center gap-3 px-4 h-14 rounded-2xl bg-[var(--bg-2)] border-2 border-[var(--line-2)]">
            <Search className="w-5 h-5 text-[var(--accent)] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث عن قناة، فيلم، مسلسل، أو إذاعة…"
              className="flex-1 bg-transparent outline-none text-white text-[1rem] placeholder:text-[var(--text-4)]"
              {...tvProps({ id: 'search-input', zone: 'main', prefer: true })}
            />
            {query && (
              <button
                type="button"
                aria-label="مسح البحث"
                onClick={() => setQuery('')}
                className="w-9 h-9 rounded-full bg-[var(--bg-3)] grid place-items-center text-[var(--text-2)]"
                {...tvProps({ id: 'search-clear', zone: 'main' })}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Quick Search Chips */}
          <div>
            <div className="text-[0.8rem] text-[var(--text-3)] font-bold mb-2">اقتراحات سريعة</div>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setQuery(s)}
                  className="px-4 py-1.5 rounded-full bg-[var(--bg-2)] border border-[var(--line-2)] text-[0.82rem] font-bold text-[var(--text-2)] hover:text-white"
                  {...tvProps({ id: `search-sug-${s}`, zone: 'main', group: 'search-sugs' })}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="text-[0.86rem] text-[var(--text-3)] pt-1">
            {normQ
              ? `عدد النتائج لـ «${query}»: ${totalMatches}`
              : 'استخدم لوحة المفاتيح على الشاشة أو الكيبورد للبحث الفوري'}
          </div>
        </div>

        {/* Full Remote-Operable Arabic / English TV Keyboard */}
        <div className="xl:col-span-7">
          <TvKeyboard
            idPrefix="srch-kb"
            initialMode="ar"
            onInsert={(ch) => setQuery((q) => q + ch)}
            onBackspace={() => setQuery((q) => q.slice(0, -1))}
            onClear={() => setQuery('')}
          />
        </div>
      </div>

      {/* Results Area */}
      {normQ && totalMatches === 0 ? (
        <TvEmptyState
          title="لا توجد نتائج مطابقة"
          description={`لم نجد قنوات أو أعمال تطابق «${query}». جرّب كلمات أقصر أو مختلفة.`}
          icon={<Search className="w-8 h-8" />}
        />
      ) : (
        <div className="flex flex-col gap-8">
          {matchedChannels.length > 0 && (
            <section>
              <TvSectionHeader title={`القنوات والإذاعات (${matchedChannels.length})`} />
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 px-1">
                {matchedChannels.map((ch) => (
                  <TvChannelCard
                    key={ch.id}
                    id={`srch-ch-${ch.id}`}
                    group="srch-channels"
                    channel={ch}
                    wide={false}
                    isFav={favorites.includes(ch.name)}
                    isPlaying={playingName === ch.name}
                    onSelect={() => onPlayChannel(ch)}
                  />
                ))}
              </div>
            </section>
          )}

          {matchedFilms.length > 0 && (
            <section>
              <TvSectionHeader title={`الأفلام (${matchedFilms.length})`} />
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 px-1">
                {matchedFilms.map((item) => (
                  <TvPosterCard
                    key={item.id}
                    id={`srch-film-${item.id}`}
                    group="srch-films"
                    title={item.name}
                    poster={item.poster}
                    year={item.year}
                    rate={item.rate}
                    inRail={false}
                    onSelect={() => onOpenMedia(item)}
                  />
                ))}
              </div>
            </section>
          )}

          {matchedSeries.length > 0 && (
            <section>
              <TvSectionHeader title={`المسلسلات (${matchedSeries.length})`} />
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 px-1">
                {matchedSeries.map((item) => (
                  <TvPosterCard
                    key={item.id}
                    id={`srch-ser-${item.id}`}
                    group="srch-series"
                    title={item.name}
                    poster={item.poster}
                    year={item.year}
                    rate={item.rate}
                    inRail={false}
                    onSelect={() => onOpenMedia(item)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
