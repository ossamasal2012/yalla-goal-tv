import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Flame,
  History,
  Mic2,
  Play,
  Radio,
  SatelliteDish,
  Star,
  Tv,
  Tv2,
} from 'lucide-react';
import type {
  Channel,
  MediaCatalogItem,
  RecentItem,
} from '../types';
import { kitClass, nameInitials } from '../lib/utils';
import { tvProps } from '../lib/spatialNav';
import {
  TvChannelCard,
  TvPosterCard,
  TvQuranCard,
  TvSectionHeader,
  TvSkeletonRail,
} from './Cards';

interface TvHomeScreenProps {
  channels: Channel[];
  quran: Channel[];
  poems: Channel[];
  radio: Channel[];
  films: MediaCatalogItem[];
  series: MediaCatalogItem[];
  xtreamCount: number;
  recents: RecentItem[];
  favorites: string[];
  loading: boolean;
  playingName?: string;
  onPlayChannel: (ch: Channel) => void;
  onOpenMedia: (item: MediaCatalogItem) => void;
  onNavigate: (
    target: 'live' | 'films' | 'series' | 'quran' | 'poems' | 'radio' | 'xtream' | 'favorites',
    category?: string
  ) => void;
}

interface HeroSlide {
  id: string;
  badge: string;
  badgeTone: 'live' | 'accent' | 'gold' | 'ok';
  title: string;
  subtitle: string;
  image?: string;
  fallbackName: string;
  isPoster?: boolean;
  onPrimary: () => void;
  primaryLabel: string;
}

export const TvHomeScreen: React.FC<TvHomeScreenProps> = ({
  channels,
  quran,
  poems,
  radio,
  films,
  series,
  xtreamCount,
  recents,
  favorites,
  loading,
  playingName,
  onPlayChannel,
  onOpenMedia,
  onNavigate,
}) => {
  const [heroIdx, setHeroIdx] = useState(0);
  const [heroFocused, setHeroFocused] = useState(false);

  const favChannels = useMemo(
    () =>
      [...channels, ...quran, ...poems, ...radio].filter((c) => favorites.includes(c.name)),
    [channels, quran, poems, radio, favorites]
  );

  const topFilms = useMemo(
    () => [...films].filter((f) => f.rate > 0).sort((a, b) => b.rate - a.rate).slice(0, 10),
    [films]
  );

  const topSeries = useMemo(
    () => [...series].filter((s) => s.rate > 0).sort((a, b) => b.rate - a.rate).slice(0, 10),
    [series]
  );

  const heroSlides = useMemo<HeroSlide[]>(() => {
    const slides: HeroSlide[] = [];
    if (recents.length > 0) {
      const r = recents[0];
      const ch: Channel = {
        id: r.id,
        name: r.name,
        logo: r.logo,
        category: r.category,
        kind: r.kind,
        servers: r.servers,
      };
      slides.push({
        id: `rec-${r.id}`,
        badge: 'استأنف المشاهدة',
        badgeTone: 'live',
        title: r.name,
        subtitle: `آخر قناة شاهدتها • ${r.category || 'بث مباشر'}`,
        image: r.logo,
        fallbackName: r.name,
        onPrimary: () => onPlayChannel(ch),
        primaryLabel: 'شاهد الآن',
      });
    }
    if (films[0]) {
      slides.push({
        id: `film-${films[0].id}`,
        badge: films[0].rate > 0 ? `فيلم مميّز • ★ ${films[0].rate.toFixed(1)}` : 'فيلم مميّز',
        badgeTone: 'gold',
        title: films[0].name,
        subtitle: [films[0].year, films[0].genre].filter(Boolean).join(' • ') || 'متاح الآن بجودة عالية على التلفاز',
        image: films[0].poster,
        fallbackName: films[0].name,
        isPoster: true,
        onPrimary: () => onOpenMedia(films[0]),
        primaryLabel: 'عرض التفاصيل',
      });
    }
    if (series[0]) {
      slides.push({
        id: `ser-${series[0].id}`,
        badge: series[0].rate > 0 ? `مسلسل • ★ ${series[0].rate.toFixed(1)}` : 'مسلسل مميّز',
        badgeTone: 'accent',
        title: series[0].name,
        subtitle: [series[0].year, series[0].genre].filter(Boolean).join(' • ') || 'شاهد جميع المواسم والحلقات',
        image: series[0].poster,
        fallbackName: series[0].name,
        isPoster: true,
        onPrimary: () => onOpenMedia(series[0]),
        primaryLabel: 'عرض الحلقات',
      });
    }
    channels.slice(0, 3).forEach((ch) => {
      slides.push({
        id: `ch-${ch.id}`,
        badge: 'بث مباشر',
        badgeTone: 'live',
        title: ch.name,
        subtitle: `${ch.category} • ${ch.servers.length > 1 ? `${ch.servers.length} سيرفرات متاحة` : 'جاهز للبث الفوري'}`,
        image: ch.logo,
        fallbackName: ch.name,
        onPrimary: () => onPlayChannel(ch),
        primaryLabel: 'تشغيل القناة',
      });
    });
    return slides.slice(0, 6);
  }, [recents, films, series, channels, onPlayChannel, onOpenMedia]);

  useEffect(() => {
    if (heroSlides.length <= 1 || heroFocused) return;
    const t = window.setInterval(() => {
      setHeroIdx((i) => (i + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(t);
  }, [heroSlides.length, heroFocused]);

  const activeSlide = heroSlides[heroIdx % Math.max(1, heroSlides.length)];

  const quickSections: Array<{
    id: 'live' | 'films' | 'series' | 'xtream' | 'quran' | 'poems' | 'radio';
    title: string;
    count: string;
    icon: React.ReactNode;
    gradient: string;
    gold?: boolean;
  }> = [
    {
      id: 'live',
      title: 'القنوات المباشرة',
      count: `${channels.length} قناة`,
      icon: <Tv className="w-6 h-6" />,
      gradient: 'from-[#FF7A1A]/28 to-[#18181F]',
    },
    {
      id: 'films',
      title: 'الأفلام',
      count: films.length ? `${films.length} فيلم` : 'تصفح الآن',
      icon: <Clapperboard className="w-6 h-6" />,
      gradient: 'from-[#D93C52]/28 to-[#18181F]',
    },
    {
      id: 'series',
      title: 'المسلسلات',
      count: series.length ? `${series.length} مسلسل` : 'تصفح الآن',
      icon: <Tv2 className="w-6 h-6" />,
      gradient: 'from-[#8A5CF0]/28 to-[#18181F]',
    },
    {
      id: 'xtream',
      title: 'Xtream',
      count: `${xtreamCount} سيرفر`,
      icon: <SatelliteDish className="w-6 h-6" />,
      gradient: 'from-[#2D6BF0]/28 to-[#18181F]',
    },
    {
      id: 'quran',
      title: 'القرآن الكريم',
      count: `${quran.length} إذاعة`,
      icon: <BookOpenText className="w-6 h-6 text-[#F6D98A]" />,
      gradient: 'from-[#0F5C45] to-[#083A2C]',
      gold: true,
    },
    {
      id: 'poems',
      title: 'القصائد الحسينية',
      count: `${poems.length} مقطع`,
      icon: <Mic2 className="w-6 h-6" />,
      gradient: 'from-[#C8449E]/24 to-[#18181F]',
    },
    {
      id: 'radio',
      title: 'الراديو',
      count: `${radio.length} محطة`,
      icon: <Radio className="w-6 h-6" />,
      gradient: 'from-[#0FA3B7]/26 to-[#18181F]',
    },
  ];

  const categoriesPreview = useMemo(() => {
    const map = new Map<string, Channel[]>();
    channels.forEach((c) => {
      const cat = c.category || 'عام';
      const arr = map.get(cat) || [];
      if (arr.length < 14) arr.push(c);
      map.set(cat, arr);
    });
    return Array.from(map.entries()).slice(0, 3);
  }, [channels]);

  return (
    <div className="flex flex-col gap-9 pb-14 anim-tv-in">
      {/* ===== Widescreen 16:9 TV Hero Showcase ===== */}
      {activeSlide ? (
        <section
          onFocusCapture={() => setHeroFocused(true)}
          onBlurCapture={() => setHeroFocused(false)}
          className="relative w-full min-h-[22rem] lg:min-h-[25rem] rounded-[2rem] overflow-hidden border border-[var(--line-2)] bg-[var(--bg-1)] flex items-end"
        >
          {/* Ambient Blurred Backdrop */}
          {activeSlide.image && (
            <img
              src={activeSlide.image}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-28 scale-110 blur-2xl pointer-events-none"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-l from-[#0A0A0D] via-[#0A0A0D]/82 to-transparent pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0D] via-transparent to-[#0A0A0D]/30 pointer-events-none" />

          {/* Content Layout */}
          <div className="relative z-10 w-full p-8 lg:p-11 flex items-center justify-between gap-10">
            <div className="flex-1 min-w-0 max-w-2xl flex flex-col items-start gap-4">
              <span
                className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[0.76rem] font-extrabold ${
                  activeSlide.badgeTone === 'live'
                    ? 'bg-[var(--live-solid)] text-white'
                    : activeSlide.badgeTone === 'gold'
                    ? 'bg-[var(--gold)]/20 text-[var(--gold)] border border-[var(--gold)]/40'
                    : 'bg-[var(--accent)]/20 text-[var(--accent-2)] border border-[var(--accent)]/40'
                }`}
              >
                {activeSlide.badgeTone === 'live' && <i className="live-dot !w-2 !h-2" />}
                {activeSlide.badge}
              </span>

              <h1 className="font-display text-[2.6rem] lg:text-[3.4rem] leading-[1.08] text-white line-clamp-2 drop-shadow-lg">
                {activeSlide.title}
              </h1>

              <p className="text-[1rem] text-[var(--text-2)] line-clamp-2 max-w-xl">
                {activeSlide.subtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={activeSlide.onPrimary}
                  className="inline-flex items-center gap-2.5 h-13 px-8 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] font-extrabold text-[0.98rem] shadow-lg"
                  {...tvProps({ id: 'hero-primary', zone: 'main', group: 'hero-actions', prefer: true })}
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>{activeSlide.primaryLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('live')}
                  className="inline-flex items-center gap-2 h-13 px-7 rounded-full bg-white/10 hover:bg-white/16 border border-white/20 text-white font-bold text-[0.94rem]"
                  {...tvProps({ id: 'hero-channels', zone: 'main', group: 'hero-actions' })}
                >
                  <Tv className="w-5 h-5" />
                  <span>تصفح القنوات</span>
                </button>

                {heroSlides.length > 1 && (
                  <div className="flex items-center gap-2 mr-2">
                    <button
                      type="button"
                      aria-label="الشريحة السابقة"
                      onClick={() =>
                        setHeroIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length)
                      }
                      className="w-11 h-11 rounded-full bg-black/45 border border-white/20 grid place-items-center text-white"
                      {...tvProps({ id: 'hero-prev', zone: 'main', group: 'hero-actions' })}
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="الشريحة التالية"
                      onClick={() => setHeroIdx((i) => (i + 1) % heroSlides.length)}
                      className="w-11 h-11 rounded-full bg-black/45 border border-white/20 grid place-items-center text-white"
                      {...tvProps({ id: 'hero-next', zone: 'main', group: 'hero-actions' })}
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                  </div>
                )}
              </div>

              {heroSlides.length > 1 && (
                <div className="flex items-center gap-2 pt-1">
                  {heroSlides.map((sl, i) => (
                    <span
                      key={sl.id}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        i === heroIdx ? 'w-8 bg-[var(--accent)]' : 'w-2 bg-white/30'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Right Artwork Preview (visible on left side in RTL) */}
            <div className="hidden md:flex shrink-0 items-center justify-center">
              {activeSlide.isPoster && activeSlide.image ? (
                <div className="w-[12.5rem] lg:w-[14rem] aspect-[2/3] rounded-2xl overflow-hidden shadow-[0_24px_50px_rgba(0,0,0,0.85)] border border-white/15 bg-[var(--bg-2)]">
                  <img
                    src={activeSlide.image}
                    alt={activeSlide.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div
                  className={`w-[17rem] lg:w-[20rem] aspect-video rounded-3xl grid place-items-center shadow-[0_24px_50px_rgba(0,0,0,0.85)] border border-white/15 ${kitClass(
                    activeSlide.fallbackName
                  )}`}
                >
                  <div className="w-28 h-28 rounded-2xl bg-white p-2.5 grid place-items-center shadow-2xl">
                    {activeSlide.image ? (
                      <img
                        src={activeSlide.image}
                        alt={activeSlide.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="font-display text-4xl text-[#0A1330]">
                        {nameInitials(activeSlide.fallbackName)}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : loading ? (
        <div className="w-full h-[22rem] rounded-[2rem] bg-[var(--bg-2)] border border-[var(--line)] animate-pulse" />
      ) : null}

      {/* ===== Quick Section Tiles ===== */}
      <section>
        <TvSectionHeader title="أقسام يلا گول" subtitle="تنقّل سريع بين جميع المحتويات بالريموت" />
        <div
          data-tv-rail="true"
          className="flex gap-3.5 overflow-x-auto no-scrollbar py-2 px-1"
        >
          {quickSections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => onNavigate(sec.id)}
              className={`shrink-0 w-[12.2rem] rounded-2xl p-4 bg-gradient-to-br ${sec.gradient} border ${
                sec.gold ? 'border-[#F6D98A]/35 tv-focus-gold' : 'border-[var(--line-2)]'
              } text-right flex flex-col gap-3`}
              {...tvProps({ id: `sec-${sec.id}`, zone: 'main', group: 'home-sections' })}
            >
              <span className="w-11 h-11 rounded-xl bg-black/30 grid place-items-center text-white">
                {sec.icon}
              </span>
              <div>
                <div className={`text-[0.94rem] font-bold ${sec.gold ? 'text-[#FFF7DE]' : 'text-white'}`}>
                  {sec.title}
                </div>
                <div className={`text-[0.72rem] mt-0.5 ${sec.gold ? 'text-[#F6D98A]/80' : 'text-[var(--text-3)]'}`}>
                  {sec.count}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* ===== Recent Channels Rail ===== */}
      {recents.length > 0 && (
        <section>
          <TvSectionHeader
            title="شاهدتها مؤخراً"
            icon={<History className="w-5 h-5" />}
          />
          <div data-tv-rail="true" className="flex gap-4 overflow-x-auto no-scrollbar py-2 px-1">
            {recents.slice(0, 12).map((r) => {
              const ch: Channel = {
                id: r.id,
                name: r.name,
                logo: r.logo,
                category: r.category,
                kind: r.kind,
                servers: r.servers,
              };
              return (
                <TvChannelCard
                  key={`rec-${r.id}`}
                  id={`home-rec-${r.id}`}
                  group="rail-recent"
                  channel={ch}
                  isFav={favorites.includes(ch.name)}
                  isPlaying={playingName === ch.name}
                  onSelect={() => onPlayChannel(ch)}
                />
              );
            })}
          </div>
        </section>
      )}

      {/* ===== Favorites Rail ===== */}
      {favChannels.length > 0 && (
        <section>
          <TvSectionHeader
            title="المفضلة"
            icon={<Star className="w-5 h-5 text-[var(--gold)] fill-current" />}
            actionLabel="عرض الكل"
            actionId="home-more-favs"
            onAction={() => onNavigate('favorites')}
          />
          <div data-tv-rail="true" className="flex gap-4 overflow-x-auto no-scrollbar py-2 px-1">
            {favChannels.slice(0, 14).map((ch) => (
              <TvChannelCard
                key={`fav-${ch.id}`}
                id={`home-fav-${ch.id}`}
                group="rail-favs"
                channel={ch}
                isFav
                isPlaying={playingName === ch.name}
                onSelect={() => onPlayChannel(ch)}
              />
            ))}
          </div>
        </section>
      )}

      {/* ===== Live Category Rails ===== */}
      {loading && channels.length === 0 ? (
        <section>
          <TvSectionHeader title="القنوات المباشرة" icon={<Tv className="w-5 h-5" />} />
          <TvSkeletonRail />
        </section>
      ) : (
        categoriesPreview.map(([catName, items], idx) => (
          <section key={catName}>
            <TvSectionHeader
              title={catName}
              icon={<Tv className="w-5 h-5" />}
              actionLabel="عرض القسم"
              actionId={`home-cat-btn-${idx}`}
              onAction={() => onNavigate('live', catName)}
            />
            <div data-tv-rail="true" className="flex gap-4 overflow-x-auto no-scrollbar py-2 px-1">
              {items.map((ch) => (
                <TvChannelCard
                  key={ch.id}
                  id={`home-ch-${idx}-${ch.id}`}
                  group={`rail-cat-${idx}`}
                  channel={ch}
                  isFav={favorites.includes(ch.name)}
                  isPlaying={playingName === ch.name}
                  onSelect={() => onPlayChannel(ch)}
                />
              ))}
            </div>
          </section>
        ))
      )}

      {/* ===== Top Rated Films (1-10) ===== */}
      {topFilms.length > 0 && (
        <section>
          <TvSectionHeader
            title="الأفلام الأعلى تقييماً"
            icon={<Flame className="w-5 h-5 text-[var(--gold)]" />}
            actionLabel="كل الأفلام"
            actionId="home-all-films"
            onAction={() => onNavigate('films')}
          />
          <div data-tv-rail="true" className="flex gap-4 overflow-x-auto no-scrollbar py-2 px-1">
            {topFilms.map((item, i) => (
              <TvPosterCard
                key={item.id}
                id={`home-topfilm-${item.id}`}
                group="rail-top-films"
                title={item.name}
                poster={item.poster}
                year={item.year}
                rate={item.rate}
                rank={i + 1}
                onSelect={() => onOpenMedia(item)}
              />
            ))}
          </div>
        </section>
      )}

      {/* ===== Latest Films ===== */}
      {films.length > 0 && (
        <section>
          <TvSectionHeader
            title="مختارات الأفلام"
            icon={<Clapperboard className="w-5 h-5" />}
            actionLabel="عرض الكل"
            actionId="home-films-btn"
            onAction={() => onNavigate('films')}
          />
          <div data-tv-rail="true" className="flex gap-4 overflow-x-auto no-scrollbar py-2 px-1">
            {films.slice(0, 14).map((item) => (
              <TvPosterCard
                key={`lat-${item.id}`}
                id={`home-film-${item.id}`}
                group="rail-films"
                title={item.name}
                poster={item.poster}
                year={item.year}
                rate={item.rate}
                onSelect={() => onOpenMedia(item)}
              />
            ))}
          </div>
        </section>
      )}

      {/* ===== Top Rated Series ===== */}
      {topSeries.length > 0 && (
        <section>
          <TvSectionHeader
            title="المسلسلات الأعلى تقييماً"
            icon={<Tv2 className="w-5 h-5" />}
            actionLabel="كل المسلسلات"
            actionId="home-all-series"
            onAction={() => onNavigate('series')}
          />
          <div data-tv-rail="true" className="flex gap-4 overflow-x-auto no-scrollbar py-2 px-1">
            {topSeries.map((item, i) => (
              <TvPosterCard
                key={item.id}
                id={`home-topser-${item.id}`}
                group="rail-top-series"
                title={item.name}
                poster={item.poster}
                year={item.year}
                rate={item.rate}
                rank={i + 1}
                onSelect={() => onOpenMedia(item)}
              />
            ))}
          </div>
        </section>
      )}

      {/* ===== Emerald-Gold Quran Showcase Band ===== */}
      {quran.length > 0 && (
        <section className="rounded-[2rem] p-6 quran-surface border border-[#F6D98A]/30">
          <TvSectionHeader
            title="إذاعات القرآن الكريم"
            subtitle="تلاوات مباشرة على مدار الساعة"
            icon={<BookOpenText className="w-6 h-6 text-[#F6D98A]" />}
            actionLabel="عرض الكل"
            actionId="home-all-quran"
            onAction={() => onNavigate('quran')}
          />
          <div data-tv-rail="true" className="flex gap-4 overflow-x-auto no-scrollbar py-2 px-1">
            {quran.slice(0, 12).map((ch) => (
              <TvQuranCard
                key={ch.id}
                id={`home-quran-${ch.id}`}
                group="rail-quran"
                channel={ch}
                isFav={favorites.includes(ch.name)}
                isPlaying={playingName === ch.name}
                onSelect={() => onPlayChannel(ch)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
