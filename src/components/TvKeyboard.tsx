import React, { useState } from 'react';
import { Delete, Globe, Space, Trash2 } from 'lucide-react';
import { tvProps } from '../lib/spatialNav';

interface TvKeyboardProps {
  onInsert: (ch: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onSubmit?: () => void;
  submitLabel?: string;
  initialMode?: 'ar' | 'en' | 'num';
  idPrefix?: string;
}

// الترتيب العربي المطابق تماماً للمواصفات المطلوبة من المستخدم
const AR_ROWS: Array<{ dir: 'ltr' | 'rtl'; keys: string[] }> = [
  { dir: 'ltr', keys: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] },
  { dir: 'ltr', keys: ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج', 'د'] },
  { dir: 'ltr', keys: ['ش', 'س', 'ي', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ك', 'ط', 'ذ'] },
  { dir: 'ltr', keys: ['ئ', 'ء', 'ؤ', 'ر', 'لا', 'ى', 'ة', 'و', 'ز', 'ظ', 'أ', 'إ'] },
];

// الترتيب القياسي الإنجليزي QWERTY (LTR)
const EN_ROWS: Array<{ dir: 'ltr' | 'rtl'; keys: string[] }> = [
  { dir: 'ltr', keys: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] },
  { dir: 'ltr', keys: ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'] },
  { dir: 'ltr', keys: ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', '__BS__'] },
  { dir: 'ltr', keys: ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/'] },
];

const NUM_ROWS: Array<{ dir: 'ltr' | 'rtl'; keys: string[] }> = [
  { dir: 'ltr', keys: ['1', '2', '3'] },
  { dir: 'ltr', keys: ['4', '5', '6'] },
  { dir: 'ltr', keys: ['7', '8', '9'] },
  { dir: 'ltr', keys: ['0', '__CLR__', '__BS__'] },
];

export const TvKeyboard: React.FC<TvKeyboardProps> = ({
  onInsert,
  onBackspace,
  onClear,
  onSubmit,
  submitLabel = 'بحث',
  initialMode = 'ar',
  idPrefix = 'kb',
}) => {
  const [mode, setMode] = useState<'ar' | 'en' | 'num'>(initialMode);
  const rows = mode === 'ar' ? AR_ROWS : mode === 'en' ? EN_ROWS : NUM_ROWS;

  return (
    <div className="bg-[#121319] border border-[var(--line-2)] rounded-3xl p-3.5 flex flex-col gap-2 shadow-xl">
      {/* Keys Grid */}
      <div className="flex flex-col gap-1.5">
        {rows.map((row, ri) => (
          <div key={ri} dir={row.dir} className="flex items-center justify-center gap-1.5">
            {row.keys.map((key, ki) => {
              if (key === '__CLR__') {
                return (
                  <button
                    key={`${ri}-${ki}`}
                    type="button"
                    onClick={onClear}
                    className="h-11 min-w-[4.6rem] px-3 rounded-xl bg-[#22242E] hover:bg-[#2C2F3C] border border-white/10 text-[var(--bad)] font-bold text-sm flex items-center justify-center gap-1"
                    {...tvProps({ id: `${idPrefix}-clear-num`, zone: 'keyboard', group: `${idPrefix}-r${ri}` })}
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>مسح</span>
                  </button>
                );
              }
              if (key === '__BS__') {
                return (
                  <button
                    key={`${ri}-${ki}`}
                    type="button"
                    aria-label="حذف"
                    onClick={onBackspace}
                    className={`h-11 rounded-xl bg-[#22242E] hover:bg-[#2C2F3C] border border-white/10 text-[var(--text-2)] font-bold text-sm flex items-center justify-center ${
                      mode === 'num' ? 'min-w-[4.6rem] px-3' : 'min-w-[2.2rem] flex-1'
                    }`}
                    {...tvProps({ id: `${idPrefix}-bs-${ri}-${ki}`, zone: 'keyboard', group: `${idPrefix}-r${ri}` })}
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                );
              }
              const displayLabel = mode === 'en' ? key.toUpperCase() : key;
              return (
                <button
                  key={`${ri}-${ki}`}
                  type="button"
                  onClick={() => onInsert(key)}
                  className={`h-11 rounded-xl bg-[#22242E] hover:bg-[#2C2F3C] border border-white/8 text-white font-bold transition-colors flex items-center justify-center ${
                    mode === 'num'
                      ? 'min-w-[4.6rem] text-lg'
                      : 'min-w-[2.2rem] flex-1 text-[0.95rem]'
                  }`}
                  {...tvProps({
                    id: `${idPrefix}-k-${ri}-${ki}`,
                    zone: 'keyboard',
                    group: `${idPrefix}-r${ri}`,
                  })}
                >
                  {displayLabel}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Bottom Action Bar */}
      {mode === 'ar' ? (
        // ["clear", "delete", "space", "en_globe"] (LTR)
        <div dir="ltr" className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={onClear}
            className="h-11 px-5 rounded-xl bg-[#22242E] hover:bg-[#2C2F3C] border border-white/10 text-[var(--bad)] font-bold text-sm flex items-center justify-center shrink-0"
            {...tvProps({ id: `${idPrefix}-clr`, zone: 'keyboard', group: `${idPrefix}-act` })}
          >
            <span>مسح</span>
          </button>

          <button
            type="button"
            onClick={onBackspace}
            className="h-11 px-5 rounded-xl bg-[#22242E] hover:bg-[#2C2F3C] border border-white/10 text-[var(--text-2)] font-bold text-sm flex items-center justify-center gap-1.5 shrink-0"
            {...tvProps({ id: `${idPrefix}-bs`, zone: 'keyboard', group: `${idPrefix}-act` })}
          >
            <Delete className="w-4 h-4" />
            <span>حذف</span>
          </button>

          <button
            type="button"
            onClick={() => onInsert(' ')}
            className="h-11 flex-1 rounded-xl bg-[#22242E] hover:bg-[#2C2F3C] border border-white/10 text-[var(--text-2)] font-bold text-sm flex items-center justify-center gap-1.5"
            {...tvProps({ id: `${idPrefix}-space`, zone: 'keyboard', group: `${idPrefix}-act` })}
          >
            <Space className="w-4 h-4" />
            <span>مسافة</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('en')}
            className="h-11 px-4 rounded-xl bg-[#22242E] hover:bg-[#2C2F3C] border border-white/10 text-[var(--accent-2)] font-bold text-sm flex items-center justify-center gap-1.5 shrink-0"
            {...tvProps({ id: `${idPrefix}-lang`, zone: 'keyboard', group: `${idPrefix}-act` })}
          >
            <Globe className="w-4 h-4" />
            <span>EN</span>
          </button>

          {onSubmit && (
            <button
              type="button"
              onClick={onSubmit}
              className="h-11 px-6 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] font-extrabold text-sm flex items-center justify-center shrink-0"
              {...tvProps({ id: `${idPrefix}-submit`, zone: 'keyboard', group: `${idPrefix}-act` })}
            >
              {submitLabel}
            </button>
          )}
        </div>
      ) : (
        <div dir="rtl" className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'en' ? 'num' : 'ar'))}
            className="h-11 px-4 rounded-xl bg-[#22242E] hover:bg-[#2C2F3C] border border-white/10 text-[var(--accent-2)] font-bold text-sm flex items-center justify-center gap-1.5 shrink-0"
            {...tvProps({ id: `${idPrefix}-lang`, zone: 'keyboard', group: `${idPrefix}-act` })}
          >
            <Globe className="w-4 h-4" />
            <span>{mode === 'en' ? '123' : 'عربي'}</span>
          </button>

          {mode !== 'num' && (
            <>
              <button
                type="button"
                onClick={onClear}
                className="h-11 px-5 rounded-xl bg-[#22242E] hover:bg-[#2C2F3C] border border-white/10 text-[var(--bad)] font-bold text-sm flex items-center justify-center shrink-0"
                {...tvProps({ id: `${idPrefix}-clr`, zone: 'keyboard', group: `${idPrefix}-act` })}
              >
                <span>مسح</span>
              </button>

              <button
                type="button"
                onClick={() => onInsert(' ')}
                className="h-11 flex-1 rounded-xl bg-[#22242E] hover:bg-[#2C2F3C] border border-white/10 text-[var(--text-2)] font-bold text-sm flex items-center justify-center gap-1.5"
                {...tvProps({ id: `${idPrefix}-space`, zone: 'keyboard', group: `${idPrefix}-act` })}
              >
                <Space className="w-4 h-4" />
                <span>مسافة</span>
              </button>

              <button
                type="button"
                onClick={onBackspace}
                className="h-11 px-5 rounded-xl bg-[#22242E] hover:bg-[#2C2F3C] border border-white/10 text-[var(--text-2)] font-bold text-sm flex items-center justify-center gap-1.5 shrink-0"
                {...tvProps({ id: `${idPrefix}-bs`, zone: 'keyboard', group: `${idPrefix}-act` })}
              >
                <Delete className="w-4 h-4" />
                <span>حذف</span>
              </button>
            </>
          )}

          {onSubmit && (
            <button
              type="button"
              onClick={onSubmit}
              className="h-11 px-6 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] font-extrabold text-sm flex items-center justify-center shrink-0"
              {...tvProps({ id: `${idPrefix}-submit`, zone: 'keyboard', group: `${idPrefix}-act` })}
            >
              {submitLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
