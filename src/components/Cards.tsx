import React, { useState } from 'react';
import { Clapperboard, Play, Radio, Server, Star, Tv, BookOpenText } from 'lucide-react';
import type { Channel } from '../types';
import { kitClass, nameInitials } from '../lib/utils';
import { tvProps } from '../lib/spatialNav';
import { EqualizerBars } from './Icons';

interface TvChannelCardProps {
  channel: Channel;
  id?: string;
  group?: string;
  prefer?: boolean;
  isFav?: boolean;
  isPlaying?: boolean;
  onSelect: () => void;
  onToggleFav?: () => void;
  wide?: boolean;
}

export const TvChannelCard: React.FC<TvChannelCardProps> = React.memo(({
  channel,
  id,
  group,
  prefer,
  isFav,
  isPlaying,
  onSelect,
  wide = true,
}) => {
  const [imgErr, setImgErr] = useState(false);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`tv-card-contain group text-right rounded-2xl overflow-hidden bg-[var(--bg-2)] border border-[var(--line)] flex flex-col shrink-0 ${
        wide ? 'w-[14.5rem]' : 'w-full'
      } ${isPlaying ? 'ring-2 ring-[var(--accent)]' : ''}`}
      {...tvProps({ id, zone: 'main', group, prefer })}
    >
      <div
        className={`relative aspect-video w-full grid place-items-center overflow-hidden ${kitClass(
          channel.name
        )}`}
      >
        <div className="h-[62%] aspect-square rounded-xl bg-white grid place-items-center overflow-hidden p-1.5">
          {channel.logo && !imgErr ? (
            <img
              src={channel.logo}
              alt={channel.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgErr(true)}
              className="w-full h-full object-contain"
            />
          ) : (
            <span className="font-display text-xl text-[#0A1330]">
              {nameInitials(channel.name)}
            </span>
          )}
        </div>

        {/* Live / Playing indicator */}
        <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/82 text-[0.68rem] font-bold text-white">
          {isPlaying ? (
            <>
              <EqualizerBars color="#FF7A1A" />
              <span>يعمل الآن</span>
            </>
          ) : channel.kind === 'radio' ? (
            <>
              <Radio className="w-3 h-3 text-[var(--accent-2)]" />
              <span>راديو</span>
            </>
          ) : (
            <>
              <i className="live-dot !w-[6px] !h-[6px]" />
              <span>مباشر</span>
            </>
          )}
        </span>

        {/* Favorite Star */}
        {isFav && (
          <span
            className="absolute top-2.5 left-2.5 w-7 h-7 rounded-full bg-black/75 grid place-items-center text-[var(--gold)]"
            title="في المفضلة"
          >
            <Star className="w-3.5 h-3.5 fill-current" />
          </span>
        )}

        {/* Server count */}
        {channel.servers.length > 1 && (
          <span className="absolute bottom-2 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 text-[0.65rem] font-bold text-[var(--text-2)]">
            <Server className="w-3 h-3" />
            {channel.servers.length}
          </span>
        )}
      </div>

      <div className="px-3.5 py-2.5 flex flex-col gap-0.5 bg-[var(--bg-2)]">
        <span className="text-[0.88rem] font-bold text-white truncate">{channel.name}</span>
        <span className="text-[0.72rem] text-[var(--text-3)] truncate">{channel.category}</span>
      </div>
    </button>
  );
});

export const TvChannelRow: React.FC<{
  channel: Channel;
  id?: string;
  group?: string;
  prefer?: boolean;
  isFav?: boolean;
  isPlaying?: boolean;
  onSelect: () => void;
}> = React.memo(({ channel, id, group, prefer, isFav, isPlaying, onSelect }) => {
  const [imgErr, setImgErr] = useState(false);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`tv-card-contain w-full flex items-center gap-4 px-4 py-3 rounded-2xl bg-[var(--bg-2)] border border-[var(--line)] text-right ${
        isPlaying ? 'bg-[rgba(255,122,26,0.14)] border-[var(--accent)]' : ''
      }`}
      {...tvProps({ id, zone: 'main', group, prefer })}
    >
      <div
        className={`w-14 h-14 rounded-xl shrink-0 grid place-items-center overflow-hidden p-1 ${
          channel.logo && !imgErr ? 'bg-white' : kitClass(channel.name)
        }`}
      >
        {channel.logo && !imgErr ? (
          <img
            src={channel.logo}
            alt={channel.name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgErr(true)}
            className="w-full h-full object-contain"
          />
        ) : (
          <span className="font-display text-lg text-white">{nameInitials(channel.name)}</span>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-[0.95rem] font-bold text-white truncate">{channel.name}</div>
        <div className="flex items-center gap-2 text-[0.74rem] text-[var(--text-3)] mt-0.5">
          <span className="truncate">{channel.category}</span>
          {channel.servers.length > 1 && <span>• {channel.servers.length} سيرفرات</span>}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isFav && <Star className="w-4 h-4 text-[var(--gold)] fill-current" />}
        {isPlaying ? (
          <EqualizerBars color="#FF7A1A" />
        ) : (
          <span className="w-9 h-9 rounded-full bg-[var(--bg-3)] grid place-items-center text-[var(--text-2)]">
            <Play className="w-4 h-4 fill-current" />
          </span>
        )}
      </div>
    </button>
  );
});

interface TvPosterCardProps {
  title: string;
  poster?: string;
  year?: string;
  rate?: number;
  badge?: string;
  rank?: number;
  id?: string;
  group?: string;
  prefer?: boolean;
  onSelect: () => void;
  inRail?: boolean;
}

export const TvPosterCard: React.FC<TvPosterCardProps> = React.memo(({
  title,
  poster,
  year,
  rate,
  badge,
  rank,
  id,
  group,
  prefer,
  onSelect,
  inRail = true,
}) => {
  const [imgErr, setImgErr] = useState(false);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`tv-card-contain text-right rounded-2xl overflow-hidden bg-[var(--bg-2)] border border-[var(--line)] flex flex-col shrink-0 ${
        inRail ? 'w-[11.2rem]' : 'w-full'
      }`}
      {...tvProps({ id, zone: 'main', group, prefer })}
    >
      <div className="relative aspect-[2/3] w-full bg-[var(--bg-3)] overflow-hidden grid place-items-center">
        {poster && !imgErr ? (
          <img
            src={poster}
            alt={title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgErr(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-3 bg-gradient-to-br from-[#1e1e29] to-[#111118] text-[var(--text-3)]">
            <Clapperboard className="w-9 h-9 opacity-60" />
            <span className="text-[0.72rem] text-center line-clamp-2 font-bold">{title}</span>
          </div>
        )}

        {/* Gradient scrim */}
        <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/85 via-black/30 to-transparent pointer-events-none" />

        {rank !== undefined && (
          <span
            className="absolute bottom-1 right-2 font-display text-[3rem] leading-none text-white [text-shadow:0_4px_12px_rgba(0,0,0,0.9)]"
            style={{ WebkitTextStroke: '1.5px rgba(255,122,26,0.7)' }}
          >
            {rank}
          </span>
        )}

        {rate && rate > 0 ? (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/80 text-[0.7rem] font-bold text-[var(--gold)]">
            <Star className="w-3 h-3 fill-current" />
            {rate.toFixed(1)}
          </span>
        ) : null}

        {badge && (
          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-[var(--accent)] text-[var(--accent-ink)] text-[0.65rem] font-extrabold">
            {badge}
          </span>
        )}
      </div>

      <div className="px-3 py-2.5 flex flex-col gap-0.5 bg-[var(--bg-2)]">
        <span className="text-[0.84rem] font-bold text-white truncate">{title}</span>
        {year ? (
          <span className="text-[0.7rem] text-[var(--text-3)]">{year}</span>
        ) : (
          <span className="text-[0.7rem] text-[var(--text-4)]">متاح للمشاهدة</span>
        )}
      </div>
    </button>
  );
});

export const TvQuranCard: React.FC<{
  channel: Channel;
  id?: string;
  group?: string;
  prefer?: boolean;
  isFav?: boolean;
  isPlaying?: boolean;
  onSelect: () => void;
  inRail?: boolean;
}> = React.memo(({ channel, id, group, prefer, isFav, isPlaying, onSelect, inRail = true }) => (
  <button
    type="button"
    onClick={onSelect}
    className={`tv-card-contain quran-surface tv-focus-gold text-right rounded-2xl p-4 flex flex-col justify-between min-h-[7.6rem] shrink-0 overflow-hidden ${
      inRail ? 'w-[14.2rem]' : 'w-full'
    } ${isPlaying ? 'ring-2 ring-[#F6D98A]' : ''}`}
    {...tvProps({ id, zone: 'main', group, prefer })}
  >
    <div className="flex items-start justify-between w-full">
      <span className="w-10 h-10 rounded-full bg-black/30 border border-[#F6D98A]/40 grid place-items-center text-[#F6D98A]">
        {isPlaying ? <EqualizerBars color="#F6D98A" /> : <BookOpenText className="w-5 h-5" />}
      </span>
      {isFav && <Star className="w-4 h-4 text-[#F6D98A] fill-current" />}
    </div>
    <div className="mt-3">
      <div className="text-[0.9rem] font-bold text-[#FFF8E2] line-clamp-2 leading-snug">
        {channel.name}
      </div>
      <div className="text-[0.7rem] text-[#F6D98A]/75 mt-1">{channel.category || 'تلاوات مباركة'}</div>
    </div>
  </button>
));

export const TvSectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  actionLabel?: string;
  actionId?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}> = ({ title, subtitle, actionLabel, actionId, onAction, icon }) => (
  <div className="flex items-end justify-between gap-4 mb-3.5 px-1">
    <div className="flex items-center gap-2.5 min-w-0">
      {icon && <span className="text-[var(--accent)] shrink-0">{icon}</span>}
      <div className="min-w-0">
        <h2 className="text-[1.22rem] font-bold text-white leading-tight truncate">{title}</h2>
        {subtitle && <p className="text-[0.78rem] text-[var(--text-3)] mt-0.5">{subtitle}</p>}
      </div>
    </div>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="shrink-0 px-4 py-1.5 rounded-full bg-[var(--bg-2)] border border-[var(--line-2)] text-[0.78rem] font-bold text-[var(--text-2)] hover:text-white hover:bg-[var(--bg-3)]"
        {...tvProps({ id: actionId, zone: 'main' })}
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const TvEmptyState: React.FC<{
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}> = ({ title, description, actionLabel, onAction, icon }) => (
  <div className="flex flex-col items-center justify-center text-center py-16 px-6 rounded-3xl bg-[var(--bg-1)] border border-[var(--line)]">
    <div className="w-16 h-16 rounded-full bg-[var(--bg-3)] grid place-items-center text-[var(--text-3)] mb-4">
      {icon || <Tv className="w-8 h-8" />}
    </div>
    <h3 className="text-xl font-bold text-white">{title}</h3>
    {description && <p className="text-[0.9rem] text-[var(--text-3)] mt-2 max-w-md">{description}</p>}
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-5 px-7 py-3 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] font-extrabold text-[0.92rem]"
        {...tvProps({ id: 'empty-action', zone: 'main', prefer: true })}
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const TvSkeletonRail: React.FC<{ count?: number; poster?: boolean }> = ({
  count = 6,
  poster = false,
}) => (
  <div className="flex gap-4 overflow-hidden py-1">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className={`shrink-0 rounded-2xl bg-[var(--bg-2)] border border-[var(--line)] animate-pulse ${
          poster ? 'w-[11.2rem] aspect-[2/3]' : 'w-[14.5rem] h-[11.5rem]'
        }`}
      />
    ))}
  </div>
);
