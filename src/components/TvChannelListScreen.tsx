import React, { useMemo, useState } from 'react';
import {
  BookOpenText,
  LayoutGrid,
  List,
  Mic2,
  Radio,
  Star,
  Tv,
} from 'lucide-react';
import type { Channel, DisplayMode } from '../types';
import { tvProps } from '../lib/spatialNav';
import {
  TvChannelCard,
  TvChannelRow,
  TvEmptyState,
  TvQuranCard,
} from './Cards';

interface TvChannelListScreenProps {
  title: string;
  subtitle?: string;
  channels: Channel[];
  kind: 'live' | 'quran' | 'poems' | 'radio' | 'favorites';
  initialCategory?: string;
  displayMode: DisplayMode;
  onDisplayModeChange: (m: DisplayMode) => void;
  favorites: string[];
  playingName?: string;
  onPlayChannel: (ch: Channel) => void;
  onToggleFavorite: (name: string) => void;
}

const PAGE_SIZE = 48;

export const TvChannelListScreen: React.FC<TvChannelListScreenProps> = ({
  title,
  subtitle,
  channels,
  kind,
  initialCategory = 'الكل',
  displayMode,
  onDisplayModeChange,
  favorites,
  playingName,
  onPlayChannel,
}) => {
  const [selectedCat, setSelectedCat] = useState(initialCategory);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    channels.forEach((c) => {
      const cat = c.category || 'عام';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    });
    return [{ name: 'الكل', count: channels.length }].concat(
      Array.from(counts.entries()).map(([name, count]) => ({ name, count }))
    );
  }, [channels]);

  const filtered = useMemo(() => {
    if (selectedCat === 'الكل') return channels;
    return channels.filter((c) => (c.category || 'عام') === selectedCat);
  }, [channels, selectedCat]);

  const visibleItems = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const icon =
    kind === 'quran' ? (
      <BookOpenText className="w-7 h-7 text-[#F6D98A]" />
    ) : kind === 'poems' ? (
      <Mic2 className="w-7 h-7 text-[var(--accent)]" />
    ) : kind === 'radio' ? (
      <Radio className="w-7 h-7 text-[var(--accent)]" />
    ) : kind === 'favorites' ? (
      <Star className="w-7 h-7 text-[var(--gold)] fill-current" />
    ) : (
      <Tv className="w-7 h-7 text-[var(--accent)]" />
    );

  return (
    <div className="flex flex-col gap-5 pb-14 anim-tv-in">
      {/* Header / Quran Banner */}
      {kind === 'quran' ? (
        <div className="quran-surface rounded-3xl p-6 flex items-center justify-between gap-6 border border-[#F6D98A]/35">
          <div className="flex items-center gap-4">
            <span className="w-14 h-14 rounded-full bg-black/30 border border-[#F6D98A]/40 grid place-items-center text-[#F6D98A]">
              <BookOpenText className="w-7 h-7" />
            </span>
            <div>
              <h1 className="font-display text-3xl text-[#FFF8E2]">{title}</h1>
              <p className="text-[0.9rem] text-[#F6D98A]/80 mt-0.5">
                {subtitle || `${filtered.length} إذاعة قرآنية مباشرة`}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="w-13 h-13 rounded-2xl bg-[var(--bg-2)] border border-[var(--line-2)] grid place-items-center">
              {icon}
            </span>
            <div>
              <h1 className="font-display text-3xl text-white leading-tight">{title}</h1>
              <p className="text-[0.86rem] text-[var(--text-3)]">
                {subtitle || `${filtered.length} عنصر متاح للمشاهدة`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-[var(--bg-2)] border border-[var(--line)] p-1.5 rounded-full">
            <button
              type="button"
              onClick={() => onDisplayModeChange('icons')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[0.8rem] font-bold ${
                displayMode === 'icons'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--text-2)]'
              }`}
              {...tvProps({ id: `${kind}-mode-icons`, zone: 'main', group: 'list-controls' })}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>شبكة</span>
            </button>
            <button
              type="button"
              onClick={() => onDisplayModeChange('text')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[0.8rem] font-bold ${
                displayMode === 'text'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--text-2)]'
              }`}
              {...tvProps({ id: `${kind}-mode-text`, zone: 'main', group: 'list-controls' })}
            >
              <List className="w-4 h-4" />
              <span>قائمة</span>
            </button>
          </div>
        </div>
      )}

      {/* Category Filter Strip */}
      {categories.length > 2 && (
        <div data-tv-rail="true" className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1.5 px-1">
          {categories.map((cat) => {
            const active = selectedCat === cat.name;
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => {
                  setSelectedCat(cat.name);
                  setVisibleCount(PAGE_SIZE);
                }}
                className={`shrink-0 px-4 py-2 rounded-full text-[0.84rem] font-bold border transition-colors ${
                  active
                    ? kind === 'quran'
                      ? 'bg-[#F6D98A] text-[#083A2C] border-[#F6D98A]'
                      : 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                    : 'bg-[var(--bg-2)] text-[var(--text-2)] border-[var(--line-2)] hover:text-white'
                }`}
                {...tvProps({
                  id: `${kind}-cat-${cat.name}`,
                  zone: 'main',
                  group: `${kind}-cats`,
                  active,
                })}
              >
                <span>{cat.name}</span>
                <span className="mr-1.5 opacity-75 text-[0.75rem]">({cat.count})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Items Grid / List */}
      {visibleItems.length === 0 ? (
        <TvEmptyState
          title={kind === 'favorites' ? 'قائمة المفضلة فارغة' : 'لا توجد قنوات في هذا التصنيف'}
          description={
            kind === 'favorites'
              ? 'يمكنك إضافة أي قناة إلى المفضلة من نافذة اختيار السيرفر أو أثناء المشاهدة.'
              : 'جرّب اختيار تصنيف آخر أو تحديث البيانات من الإعدادات.'
          }
          icon={icon}
        />
      ) : kind === 'quran' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 px-1">
          {visibleItems.map((ch, idx) => (
            <TvQuranCard
              key={ch.id}
              id={`ch-${kind}-${ch.id}`}
              group={`${kind}-grid`}
              prefer={idx === 0}
              channel={ch}
              inRail={false}
              isFav={favorites.includes(ch.name)}
              isPlaying={playingName === ch.name}
              onSelect={() => onPlayChannel(ch)}
            />
          ))}
        </div>
      ) : displayMode === 'text' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 px-1">
          {visibleItems.map((ch, idx) => (
            <TvChannelRow
              key={ch.id}
              id={`ch-${kind}-${ch.id}`}
              group={`${kind}-list`}
              prefer={idx === 0}
              channel={ch}
              isFav={favorites.includes(ch.name)}
              isPlaying={playingName === ch.name}
              onSelect={() => onPlayChannel(ch)}
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 px-1">
          {visibleItems.map((ch, idx) => (
            <TvChannelCard
              key={ch.id}
              id={`ch-${kind}-${ch.id}`}
              group={`${kind}-grid`}
              prefer={idx === 0}
              channel={ch}
              wide={false}
              isFav={favorites.includes(ch.name)}
              isPlaying={playingName === ch.name}
              onSelect={() => onPlayChannel(ch)}
            />
          ))}
        </div>
      )}

      {/* Load More */}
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
