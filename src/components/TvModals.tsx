import React, { useEffect } from 'react';
import { Play, Server, Star, X } from 'lucide-react';
import type { ServerChooserState, ServerSource, ToastItem } from '../types';
import { ensureFocus, tvProps } from '../lib/spatialNav';

export const TvServerChooserModal: React.FC<{
  state: ServerChooserState;
  isFav: boolean;
  onToggleFav?: () => void;
  onSelect: (server: ServerSource, index: number) => void;
  onClose: () => void;
}> = ({ state, isFav, onToggleFav, onSelect, onClose }) => {
  useEffect(() => {
    const t = window.setTimeout(() => ensureFocus('chooser-srv-0'), 40);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div
      data-tv-scope="server-chooser"
      data-tv-priority="60"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-md flex items-center justify-center p-6"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="اختر السيرفر"
        className="w-full max-w-2xl rounded-[2rem] bg-[var(--bg-2)] border border-[var(--line-2)] shadow-2xl p-7 flex flex-col gap-5 max-h-[85vh]"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-3xl text-white">اختر السيرفر</h2>
            <p className="text-[0.92rem] text-[var(--text-2)] truncate mt-1">{state.title}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onToggleFav && (
              <button
                type="button"
                onClick={onToggleFav}
                className={`inline-flex items-center gap-2 px-4 h-11 rounded-full font-bold text-[0.84rem] border ${
                  isFav
                    ? 'bg-[var(--gold)]/20 text-[var(--gold)] border-[var(--gold)]/45'
                    : 'bg-[var(--bg-3)] text-white border-[var(--line-2)]'
                }`}
                {...tvProps({ id: 'chooser-fav', zone: 'modal' })}
              >
                <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                <span>{isFav ? 'في المفضلة' : 'إضافة للمفضلة'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="w-11 h-11 rounded-full bg-[var(--bg-3)] grid place-items-center text-white"
              {...tvProps({ id: 'chooser-close', zone: 'modal' })}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 overflow-y-auto no-scrollbar py-1 px-1">
          {state.servers.map((srv, idx) => (
            <button
              key={`${srv.url}-${idx}`}
              type="button"
              onClick={() => onSelect(srv, idx)}
              className="w-full p-4 rounded-2xl bg-[var(--bg-3)] border border-[var(--line)] flex items-center justify-between gap-4 text-right"
              {...tvProps({
                id: `chooser-srv-${idx}`,
                zone: 'modal',
                group: 'chooser-list',
                prefer: idx === 0,
              })}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-xl bg-[var(--accent)]/16 text-[var(--accent)] grid place-items-center shrink-0">
                  <Server className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="font-bold text-white text-[0.98rem] truncate">
                    {srv.label || `سيرفر ${idx + 1}`}
                  </div>
                  <div className="text-[0.75rem] text-[var(--text-3)] mt-0.5">
                    {srv.type === 'i'
                      ? 'مشغّل مدمج (Iframe)'
                      : srv.type === 'a'
                      ? 'رابط متجدد تلقائياً'
                      : 'بث مباشر / فيديو'}
                  </div>
                </div>
              </div>
              <Play className="w-5 h-5 text-[var(--accent)] shrink-0" />
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="h-12 w-full rounded-full bg-[var(--bg-3)] text-white font-bold text-[0.94rem]"
          {...tvProps({ id: 'chooser-cancel', zone: 'modal' })}
        >
          إلغاء
        </button>
      </div>
    </div>
  );
};

export const TvToastHost: React.FC<{ toasts: ToastItem[] }> = ({ toasts }) => (
  <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-[150] flex flex-col items-center gap-2 pointer-events-none">
    {toasts.map((t) => (
      <div
        key={t.id}
        role="status"
        aria-live="polite"
        className={`px-6 py-3 rounded-full text-[0.9rem] font-bold shadow-2xl border backdrop-blur-md ${
          t.tone === 'bad'
            ? 'bg-[var(--bad)]/25 border-[var(--bad)]/60 text-white'
            : t.tone === 'ok'
            ? 'bg-[var(--ok)]/20 border-[var(--ok)]/50 text-white'
            : t.tone === 'warn'
            ? 'bg-[var(--warn)]/20 border-[var(--warn)]/50 text-white'
            : 'bg-[#22222B]/95 border-white/15 text-white'
        }`}
      >
        {t.message}
      </div>
    ))}
  </div>
);
