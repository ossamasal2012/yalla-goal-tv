import React, { useState } from 'react';
import { Delete, Space, Trash2 } from 'lucide-react';
import { tvProps } from '../lib/spatialNav';

export type KeyboardMode = 'ar' | 'en' | 'num';

interface TvKeyboardProps {
  onInsert: (ch: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onSubmit?: () => void;
  submitLabel?: string;
  initialMode?: KeyboardMode;
  mode?: KeyboardMode;
  onModeChange?: (mode: KeyboardMode) => void;
  showModeTabs?: boolean;
  idPrefix?: string;
  preferFirstKey?: boolean;
}

const AR_ROWS: string[][] = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج', 'د'],
  ['ش', 'س', 'ي', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ك', 'ط', 'ذ'],
  ['ئ', 'ء', 'ؤ', 'ر', 'لا', 'ى', 'ة', 'و', 'ز', 'ظ', 'أ', 'إ'],
];

const EN_ROWS: string[][] = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', '-'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', '_', '.', '/'],
];

const NUM_ROWS: string[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['__CLR__', '0', '__BS__'],
];

export const TvKeyboard: React.FC<TvKeyboardProps> = ({
  onInsert,
  onBackspace,
  onClear,
  onSubmit,
  submitLabel = 'بحث',
  initialMode = 'ar',
  mode: controlledMode,
  onModeChange,
  showModeTabs = true,
  idPrefix = 'kb',
  preferFirstKey = false,
}) => {
  const [internalMode, setInternalMode] = useState<KeyboardMode>(initialMode);
  const [enUpper, setEnUpper] = useState(false);

  const mode = controlledMode ?? internalMode;
  const setMode = (next: KeyboardMode) => {
    if (onModeChange) onModeChange(next);
    else setInternalMode(next);
  };

  const rows = mode === 'ar' ? AR_ROWS : mode === 'en' ? EN_ROWS : NUM_ROWS;
  const isNum = mode === 'num';

  return (
    <div className="bg-[#111218] border border-[var(--line-2)] rounded-2xl p-3.5 flex flex-col gap-2.5">
      {/* Clean Mode Tabs — Instant Switch Without Dropping Focus */}
      {showModeTabs && (
        <div dir="rtl" className="grid grid-cols-3 gap-2">
          {(
            [
              ['num', 'أرقام 123'],
              ['en', 'English'],
              ['ar', 'عربي'],
            ] as const
          ).map(([m, label]) => {
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`h-10 rounded-xl text-[0.84rem] font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'bg-[#1D1F28] text-[var(--text-2)] hover:text-white border border-white/8'
                }`}
                {...tvProps({
                  id: `${idPrefix}-mode-${m}`,
                  zone: 'keyboard',
                  group: `${idPrefix}-modes`,
                  active,
                })}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {/* Keys Grid */}
      <div className="flex flex-col gap-1.5" dir="ltr">
        {rows.map((row, ri) => (
          <div
            key={`${mode}-${ri}`}
            dir="ltr"
            className={isNum ? 'grid grid-cols-3 gap-2' : 'flex items-center justify-center gap-1.5'}
          >
            {row.map((rawKey, ki) => {
              const isFirst = ri === 0 && ki === 0;
              if (rawKey === '__CLR__') {
                return (
                  <button
                    key={`${ri}-${ki}`}
                    type="button"
                    onClick={onClear}
                    className="h-12 rounded-xl bg-[#20222C] border border-white/10 text-[var(--bad)] font-bold text-[0.86rem] flex items-center justify-center gap-1.5"
                    {...tvProps({
                      id: `${idPrefix}-clear-num`,
                      zone: 'keyboard',
                      group: `${idPrefix}-r${ri}`,
                    })}
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>مسح</span>
                  </button>
                );
              }
              if (rawKey === '__BS__') {
                return (
                  <button
                    key={`${ri}-${ki}`}
                    type="button"
                    aria-label="حذف"
                    onClick={onBackspace}
                    className="h-12 rounded-xl bg-[#20222C] border border-white/10 text-[var(--text-2)] font-bold text-[0.86rem] flex items-center justify-center gap-1.5"
                    {...tvProps({
                      id: `${idPrefix}-bs-num`,
                      zone: 'keyboard',
                      group: `${idPrefix}-r${ri}`,
                    })}
                  >
                    <Delete className="w-5 h-5 shrink-0" />
                    <span>حذف</span>
                  </button>
                );
              }

              const isAlpha = mode === 'en' && rawKey >= 'a' && rawKey <= 'z';
              const outputChar = isAlpha && enUpper ? rawKey.toUpperCase() : rawKey;
              const label = isAlpha ? (enUpper ? rawKey.toUpperCase() : rawKey) : rawKey;

              return (
                <button
                  key={`${ri}-${ki}`}
                  type="button"
                  onClick={() => onInsert(outputChar)}
                  className={`rounded-xl bg-[#1E2029] border border-white/8 text-white font-bold flex items-center justify-center ${
                    isNum
                      ? 'h-12 text-[1.28rem] tabular-nums'
                      : 'h-11 min-w-[2.1rem] flex-1 text-[0.98rem]'
                  }`}
                  {...tvProps({
                    id: `${idPrefix}-k-${ri}-${ki}`,
                    zone: 'keyboard',
                    group: `${idPrefix}-r${ri}`,
                    prefer: preferFirstKey && isFirst,
                  })}
                >
                  {label}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Bottom Action Bar */}
      <div dir="rtl" className="flex items-center gap-2 pt-0.5">
        {mode === 'en' && (
          <button
            type="button"
            onClick={() => setEnUpper((u) => !u)}
            className={`h-11 px-4 rounded-xl border font-bold text-[0.82rem] flex items-center justify-center shrink-0 whitespace-nowrap ${
              enUpper
                ? 'bg-[var(--accent)]/20 border-[var(--accent)] text-[var(--accent-2)]'
                : 'bg-[#1D1F28] border-white/10 text-[var(--text-2)]'
            }`}
            {...tvProps({ id: `${idPrefix}-shift`, zone: 'keyboard', group: `${idPrefix}-act` })}
          >
            {enUpper ? 'ABC' : 'abc'}
          </button>
        )}

        {!isNum && (
          <>
            <button
              type="button"
              onClick={onClear}
              className="h-11 px-4 rounded-xl bg-[#1D1F28] border border-white/10 text-[var(--bad)] font-bold text-[0.82rem] flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
              {...tvProps({ id: `${idPrefix}-clr`, zone: 'keyboard', group: `${idPrefix}-act` })}
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>مسح</span>
            </button>

            <button
              type="button"
              onClick={() => onInsert(' ')}
              className="h-11 flex-1 rounded-xl bg-[#1D1F28] border border-white/10 text-[var(--text-2)] font-bold text-[0.82rem] flex items-center justify-center gap-1.5 whitespace-nowrap"
              {...tvProps({ id: `${idPrefix}-space`, zone: 'keyboard', group: `${idPrefix}-act` })}
            >
              <Space className="w-4 h-4 shrink-0" />
              <span>مسافة</span>
            </button>

            <button
              type="button"
              onClick={onBackspace}
              className="h-11 px-4 rounded-xl bg-[#1D1F28] border border-white/10 text-[var(--text-2)] font-bold text-[0.82rem] flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
              {...tvProps({ id: `${idPrefix}-bs`, zone: 'keyboard', group: `${idPrefix}-act` })}
            >
              <Delete className="w-4 h-4 shrink-0" />
              <span>حذف</span>
            </button>
          </>
        )}

        {onSubmit && (
          <button
            type="button"
            onClick={onSubmit}
            className={`h-11 px-6 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] font-extrabold text-[0.88rem] flex items-center justify-center whitespace-nowrap ${
              isNum ? 'flex-1' : 'shrink-0'
            }`}
            {...tvProps({ id: `${idPrefix}-submit`, zone: 'keyboard', group: `${idPrefix}-act` })}
          >
            {submitLabel}
          </button>
        )}
      </div>
    </div>
  );
};
