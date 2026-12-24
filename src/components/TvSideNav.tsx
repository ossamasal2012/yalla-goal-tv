import React, { useEffect, useState } from 'react';
import {
  BookOpenText,
  Clapperboard,
  Home,
  Mic2,
  Radio,
  SatelliteDish,
  Search,
  Settings,
  Star,
  Tv,
  Tv2,
} from 'lucide-react';
import { tvProps } from '../lib/spatialNav';

export type NavTabId =
  | 'home'
  | 'live'
  | 'films'
  | 'series'
  | 'search'
  | 'favorites'
  | 'xtream'
  | 'quran'
  | 'poems'
  | 'radio'
  | 'settings';

interface TvSideNavProps {
  activeTab: NavTabId;
  onSelect: (tab: NavTabId) => void;
  expanded: boolean;
  favCount: number;
}

const PRIMARY_ITEMS: Array<{
  id: NavTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'الرئيسية', icon: Home },
  { id: 'live', label: 'القنوات المباشرة', icon: Tv },
  { id: 'films', label: 'الأفلام', icon: Clapperboard },
  { id: 'series', label: 'المسلسلات', icon: Tv2 },
  { id: 'search', label: 'البحث', icon: Search },
  { id: 'favorites', label: 'المفضلة', icon: Star },
  { id: 'xtream', label: 'Xtream', icon: SatelliteDish },
  { id: 'quran', label: 'القرآن الكريم', icon: BookOpenText },
  { id: 'poems', label: 'القصائد الحسينية', icon: Mic2 },
  { id: 'radio', label: 'الراديو', icon: Radio },
];

export const TvSideNav: React.FC<TvSideNavProps> = ({
  activeTab,
  onSelect,
  expanded,
  favCount,
}) => {
  const [clock, setClock] = useState('');

  useEffect(() => {
    const update = () => {
      try {
        setClock(
          new Date().toLocaleTimeString('ar-EG', {
            hour: '2-digit',
            minute: '2-digit',
          })
        );
      } catch {
        setClock('');
      }
    };
    update();
    const t = window.setInterval(update, 30000);
    return () => window.clearInterval(t);
  }, []);

  const lastPrimaryId = PRIMARY_ITEMS[PRIMARY_ITEMS.length - 1].id;

  return (
    <aside
      aria-label="التنقل الرئيسي للتلفاز"
      className={`fixed top-0 right-0 bottom-0 z-40 flex flex-col justify-between py-3.5 border-l border-[var(--line)] transition-[width,background-color] duration-140 ease-out ${
        expanded
          ? 'w-[var(--rail-expanded)] bg-[#0E0E14] shadow-[-12px_0_32px_rgba(0,0,0,0.65)]'
          : 'w-[var(--rail-collapsed)] bg-[#0C0C10]'
      }`}
    >
      {/* Top Brand — Original Yalla Goal Icon (icon.png) */}
      <div className={`flex items-center gap-3 px-3.5 mb-2 shrink-0 ${expanded ? 'justify-start' : 'justify-center'}`}>
        <img
          src="/app-icon.png"
          alt="يلا گول"
          className="w-10 h-10 rounded-xl object-cover shrink-0 shadow-lg ring-1 ring-white/15 bg-white"
        />
        {expanded && (
          <div className="min-w-0">
            <div className="font-display text-2xl leading-none text-white truncate">يلا گـــول</div>
            <div className="text-[0.68rem] font-bold text-[var(--accent)] mt-1">نسخة التلفاز TV</div>
          </div>
        )}
      </div>

      {/* Main Nav Links with explicit UP/DOWN remote links down to Settings */}
      <nav className="flex-1 min-h-0 flex flex-col justify-center gap-0.5 px-2.5 overflow-y-auto no-scrollbar py-1">
        {PRIMARY_ITEMS.map((item, idx) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const upId = idx > 0 ? `nav-${PRIMARY_ITEMS[idx - 1].id}` : undefined;
          const downId =
            idx < PRIMARY_ITEMS.length - 1
              ? `nav-${PRIMARY_ITEMS[idx + 1].id}`
              : 'nav-settings';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              title={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 rounded-2xl transition-colors ${
                expanded ? 'px-3.5 py-2 justify-start' : 'py-2 justify-center'
              } ${
                isActive
                  ? 'bg-[var(--accent)]/16 text-[var(--accent-2)] border border-[var(--accent)]/40'
                  : 'text-[var(--text-2)] border border-transparent hover:bg-[var(--bg-3)] hover:text-white'
              }`}
              {...tvProps({
                id: `nav-${item.id}`,
                zone: 'sidebar',
                group: 'sidebar-nav',
                active: isActive,
                up: upId,
                down: downId,
              })}
            >
              <span className="relative shrink-0 grid place-items-center">
                <Icon className="w-5 h-5" />
                {isActive && !expanded && (
                  <span className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-1 h-5 rounded-full bg-[var(--accent)]" />
                )}
              </span>
              {expanded && (
                <span className="flex-1 text-right text-[0.86rem] font-bold truncate">
                  {item.label}
                </span>
              )}
              {expanded && item.id === 'favorites' && favCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--bg-3)] text-[0.68rem] font-bold text-[var(--gold)]">
                  {favCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Settings + Live Clock */}
      <div className="shrink-0 px-2.5 pt-2 border-t border-[var(--line)] flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => onSelect('settings')}
          title="الإعدادات"
          aria-current={activeTab === 'settings' ? 'page' : undefined}
          className={`w-full flex items-center gap-3 rounded-2xl transition-colors ${
            expanded ? 'px-3.5 py-2 justify-start' : 'py-2 justify-center'
          } ${
            activeTab === 'settings'
              ? 'bg-[var(--accent)]/16 text-[var(--accent-2)] border border-[var(--accent)]/40'
              : 'text-[var(--text-2)] border border-transparent hover:bg-[var(--bg-3)] hover:text-white'
          }`}
          {...tvProps({
            id: 'nav-settings',
            zone: 'sidebar',
            group: 'sidebar-nav',
            active: activeTab === 'settings',
            up: `nav-${lastPrimaryId}`,
          })}
        >
          <Settings className="w-5 h-5 shrink-0" />
          {expanded && <span className="text-[0.86rem] font-bold truncate">الإعدادات</span>}
        </button>

        <div
          className={`text-[0.7rem] text-[var(--text-3)] font-bold tabular-nums ${
            expanded ? 'px-3.5 flex items-center justify-between' : 'text-center'
          }`}
        >
          <span>{clock}</span>
          {expanded && <span className="text-[var(--ok)] text-[0.66rem]">● متصل</span>}
        </div>
      </div>
    </aside>
  );
};
