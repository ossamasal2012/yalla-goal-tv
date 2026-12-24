import React from 'react';
import {
  Check,
  Clapperboard,
  History,
  LayoutGrid,
  List,
  RefreshCw,
  Star,
  Trash2,
  Tv,
  Video,
  Zap,
} from 'lucide-react';
import type { DisplayMode, IntroMode } from '../types';
import type { PlayerEngine } from '../lib/nativePlayer';
import { APP_AUTHOR, APP_VERSION } from '../lib/constants';
import { tvProps } from '../lib/spatialNav';

interface TvSettingsScreenProps {
  channelCount: number;
  filmsCount: number;
  seriesCount: number;
  favoritesCount: number;
  displayMode: DisplayMode;
  introMode: IntroMode;
  playerEngine: PlayerEngine;
  nativePlayerAvailable: boolean;
  onDisplayModeChange: (m: DisplayMode) => void;
  onIntroModeChange: (m: IntroMode) => void;
  onPlayerEngineChange: (e: PlayerEngine) => void;
  onRefreshData: () => void;
  onClearRecents: () => void;
  onClearResume: () => void;
}

export const TvSettingsScreen: React.FC<TvSettingsScreenProps> = ({
  channelCount,
  filmsCount,
  seriesCount,
  favoritesCount,
  displayMode,
  introMode,
  playerEngine,
  nativePlayerAvailable,
  onDisplayModeChange,
  onIntroModeChange,
  onPlayerEngineChange,
  onRefreshData,
  onClearRecents,
  onClearResume,
}) => (
  <div className="flex flex-col gap-7 pb-14 max-w-5xl anim-tv-in">
    <div>
      <h1 className="font-display text-4xl text-white">الإعدادات</h1>
      <p className="text-[0.9rem] text-[var(--text-3)] mt-1">
        خصّص تجربة المشاهدة على شاشة التلفاز — جميع الخيارات قابلة للضبط بالريموت
      </p>
    </div>

    {/* Content Summary Stats */}
    <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {[
        { label: 'القنوات المباشرة', value: channelCount, icon: Tv },
        { label: 'الأفلام', value: filmsCount, icon: Clapperboard },
        { label: 'المسلسلات', value: seriesCount, icon: Video },
        { label: 'المفضلة', value: favoritesCount, icon: Star },
      ].map((st) => {
        const Icon = st.icon;
        return (
          <div
            key={st.label}
            className="rounded-3xl bg-[var(--bg-2)] border border-[var(--line)] p-5 flex items-center gap-3.5"
          >
            <span className="w-12 h-12 rounded-2xl bg-[var(--accent)]/14 text-[var(--accent)] grid place-items-center shrink-0">
              <Icon className="w-6 h-6" />
            </span>
            <div>
              <div className="text-2xl font-extrabold text-white tabular-nums">{st.value}</div>
              <div className="text-[0.76rem] text-[var(--text-3)] font-bold">{st.label}</div>
            </div>
          </div>
        );
      })}
    </section>

    {/* Display Mode */}
    <section className="flex flex-col gap-3">
      <h2 className="text-[1.1rem] font-bold text-white flex items-center gap-2">
        <LayoutGrid className="w-5 h-5 text-[var(--accent)]" />
        طريقة عرض القنوات
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 px-1">
        {[
          {
            id: 'icons' as DisplayMode,
            title: 'شبكة الشعارات (موصى به للتلفاز)',
            desc: 'بطاقات 16:9 كبيرة مع ألوان مميّزة وشعار واضح من بعيد.',
            icon: LayoutGrid,
          },
          {
            id: 'text' as DisplayMode,
            title: 'قائمة مضغوطة',
            desc: 'صفوف سريعة لعرض أكبر عدد ممكن من القنوات في الشاشة.',
            icon: List,
          },
        ].map((opt, idx) => {
          const active = displayMode === opt.id;
          const Icon = opt.icon;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onDisplayModeChange(opt.id)}
              className={`p-5 rounded-3xl border text-right flex items-start justify-between gap-4 ${
                active
                  ? 'bg-[var(--accent)]/14 border-[var(--accent)]'
                  : 'bg-[var(--bg-2)] border-[var(--line)]'
              }`}
              {...tvProps({ id: `set-disp-${opt.id}`, zone: 'main', group: 'set-disp', prefer: idx === 0 })}
            >
              <div className="flex items-start gap-3.5">
                <span className="w-11 h-11 rounded-xl bg-black/30 grid place-items-center text-[var(--accent)] shrink-0">
                  <Icon className="w-5 h-5" />
                </span>
                <div>
                  <div className="font-bold text-white text-[0.98rem]">{opt.title}</div>
                  <div className="text-[0.8rem] text-[var(--text-3)] mt-1">{opt.desc}</div>
                </div>
              </div>
              <span
                className={`w-7 h-7 rounded-full grid place-items-center shrink-0 ${
                  active ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'bg-[var(--bg-3)] text-transparent'
                }`}
              >
                <Check className="w-4 h-4 stroke-[3]" />
              </span>
            </button>
          );
        })}
      </div>
    </section>

    {/* Intro Mode */}
    <section className="flex flex-col gap-3">
      <h2 className="text-[1.1rem] font-bold text-white flex items-center gap-2">
        <Video className="w-5 h-5 text-[var(--accent)]" />
        مقدمة التطبيق
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 px-1">
        {[
          {
            id: 'video' as IntroMode,
            title: 'مقدمة الفيديو السينمائية',
            desc: 'عرض فيديو يلا گول الافتتاحي عند بدء التطبيق.',
          },
          {
            id: 'classic' as IntroMode,
            title: 'المقدمة السريعة',
            desc: 'شاشة شعار كلاسيكية خفيفة وسريعة الإقلاع.',
          },
        ].map((opt) => {
          const active = introMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onIntroModeChange(opt.id)}
              className={`p-5 rounded-3xl border text-right flex items-start justify-between gap-4 ${
                active
                  ? 'bg-[var(--accent)]/14 border-[var(--accent)]'
                  : 'bg-[var(--bg-2)] border-[var(--line)]'
              }`}
              {...tvProps({ id: `set-intro-${opt.id}`, zone: 'main', group: 'set-intro' })}
            >
              <div>
                <div className="font-bold text-white text-[0.98rem]">{opt.title}</div>
                <div className="text-[0.8rem] text-[var(--text-3)] mt-1">{opt.desc}</div>
              </div>
              <span
                className={`w-7 h-7 rounded-full grid place-items-center shrink-0 ${
                  active ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'bg-[var(--bg-3)] text-transparent'
                }`}
              >
                <Check className="w-4 h-4 stroke-[3]" />
              </span>
            </button>
          );
        })}
      </div>
    </section>

    {/* Player Engine */}
    <section className="flex flex-col gap-3">
      <h2 className="text-[1.1rem] font-bold text-white flex items-center gap-2">
        <Zap className="w-5 h-5 text-[var(--accent)]" />
        محرك المشغل الداخلي
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 px-1">
        {[
          {
            id: 'exoplayer' as PlayerEngine,
            title: 'ExoPlayer الأصلي (Android TV)',
            desc: nativePlayerAvailable
              ? 'موصى به للتلفاز: فك تشفير بالعتاد، ثبات عالٍ لبثوث IPTV وXtream، وتحكم أصلي بالريموت.'
              : 'مُفعّل تلقائياً داخل تطبيق Android TV APK (غير متاح داخل متصفح الويب).',
          },
          {
            id: 'web' as PlayerEngine,
            title: 'مشغل الويب الداخلي (hls.js)',
            desc: 'يعمل داخل المتصفح والتطبيق ويدعم مازج الصوت الإضافي.',
          },
        ].map((opt) => {
          const active = playerEngine === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onPlayerEngineChange(opt.id)}
              className={`p-5 rounded-3xl border text-right flex items-start justify-between gap-4 ${
                active
                  ? 'bg-[var(--accent)]/14 border-[var(--accent)]'
                  : 'bg-[var(--bg-2)] border-[var(--line)]'
              }`}
              {...tvProps({ id: `set-eng-${opt.id}`, zone: 'main', group: 'set-eng' })}
            >
              <div>
                <div className="font-bold text-white text-[0.98rem]">{opt.title}</div>
                <div className="text-[0.8rem] text-[var(--text-3)] mt-1">{opt.desc}</div>
              </div>
              <span
                className={`w-7 h-7 rounded-full grid place-items-center shrink-0 ${
                  active ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'bg-[var(--bg-3)] text-transparent'
                }`}
              >
                <Check className="w-4 h-4 stroke-[3]" />
              </span>
            </button>
          );
        })}
      </div>
    </section>

    {/* Data Actions */}
    <section className="flex flex-col gap-3">
      <h2 className="text-[1.1rem] font-bold text-white">البيانات والذاكرة</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 px-1">
        <button
          type="button"
          onClick={onRefreshData}
          className="p-5 rounded-3xl bg-[var(--bg-2)] border border-[var(--line-2)] text-right flex items-center gap-3.5"
          {...tvProps({ id: 'set-refresh', zone: 'main', group: 'set-actions' })}
        >
          <span className="w-11 h-11 rounded-xl bg-[var(--accent)]/16 text-[var(--accent)] grid place-items-center shrink-0">
            <RefreshCw className="w-5 h-5" />
          </span>
          <div>
            <div className="font-bold text-white text-[0.94rem]">تحديث القنوات</div>
            <div className="text-[0.74rem] text-[var(--text-3)]">جلب أحدث البيانات من المصدر</div>
          </div>
        </button>

        <button
          type="button"
          onClick={onClearRecents}
          className="p-5 rounded-3xl bg-[var(--bg-2)] border border-[var(--line-2)] text-right flex items-center gap-3.5"
          {...tvProps({ id: 'set-clear-recent', zone: 'main', group: 'set-actions' })}
        >
          <span className="w-11 h-11 rounded-xl bg-[var(--warn)]/16 text-[var(--warn)] grid place-items-center shrink-0">
            <History className="w-5 h-5" />
          </span>
          <div>
            <div className="font-bold text-white text-[0.94rem]">مسح سجل المشاهدة</div>
            <div className="text-[0.74rem] text-[var(--text-3)]">إزالة قائمة «شاهدتها مؤخراً»</div>
          </div>
        </button>

        <button
          type="button"
          onClick={onClearResume}
          className="p-5 rounded-3xl bg-[var(--bg-2)] border border-[var(--line-2)] text-right flex items-center gap-3.5"
          {...tvProps({ id: 'set-clear-resume', zone: 'main', group: 'set-actions' })}
        >
          <span className="w-11 h-11 rounded-xl bg-[var(--bad)]/16 text-[var(--bad)] grid place-items-center shrink-0">
            <Trash2 className="w-5 h-5" />
          </span>
          <div>
            <div className="font-bold text-white text-[0.94rem]">مسح نقاط الاستئناف</div>
            <div className="text-[0.74rem] text-[var(--text-3)]">إعادة تشغيل الأفلام من البداية</div>
          </div>
        </button>
      </div>
    </section>

    {/* Footer Attribution */}
    <footer className="flex items-center gap-4 pt-4 border-t border-[var(--line)]">
      <img
        src="/app-icon.png"
        alt="يلا گول"
        className="w-12 h-12 rounded-2xl object-cover shrink-0 shadow-lg ring-1 ring-white/15 bg-white"
      />
      <div>
        <div className="font-display text-2xl text-white leading-none">يلا گـــول TV</div>
        <div className="text-[0.8rem] text-[var(--text-3)] mt-1">
          تطوير <strong className="text-white">{APP_AUTHOR}</strong> • {APP_VERSION}
        </div>
      </div>
    </footer>
  </div>
);
