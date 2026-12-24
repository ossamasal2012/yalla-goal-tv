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

const AR_ROWS = [
  ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج'],
  ['ش', 'س', 'ي', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ك', 'ط'],
  ['ئ', 'ء', 'ؤ', 'ر', 'لا', 'ى', 'ة', 'و', 'ز', 'ظ', 'د'],
  ['ذ', 'أ', 'إ', 'آ', 'گ', 'چ', 'پ', '1', '2', '3', '0'],
];

const EN_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', '-', '_'],
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
];

const NUM_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['0', 'clear', 'back'],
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
    <div className="bg-[var(--bg-2)] border border-[var(--line-2)] rounded-3xl p-3.5 flex flex-col gap-2">
      {rows.map((row, ri) => (
        <div key={ri} className="flex items-center justify-center gap-1.5">
          {row.map((key, ki) => {
            if (key === 'clear') {
              return (
                <button
                  key={`${ri}-${ki}`}
                  type="button"
                  onClick={onClear}
                  className="h-11 min-w-[4.5rem] px-3 rounded-xl bg-[var(--bg-3)] hover:bg-[var(--bg-4)] text-[var(--text-2)] font-bold text-sm flex items-center justify-center gap-1"
                  {...tvProps({ id: `${idPrefix}-clear-num`, zone: 'keyboard', group: `${idPrefix}-r${ri}` })}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>مسح</span>
                </button>
              );
            }
            if (key === 'back') {
              return (
                <button
                  key={`${ri}-${ki}`}
                  type="button"
                  onClick={onBackspace}
                  className="h-11 min-w-[4.5rem] px-3 rounded-xl bg-[var(--bg-3)] hover:bg-[var(--bg-4)] text-[var(--text-2)] font-bold text-sm flex items-center justify-center gap-1"
                  {...tvProps({ id: `${idPrefix}-back-num`, zone: 'keyboard', group: `${idPrefix}-r${ri}` })}
                >
                  <Delete className="w-4 h-4" />
                </button>
              );
            }
            return (
              <button
                key={`${ri}-${ki}`}
                type="button"
                onClick={() => onInsert(key)}
                className={`h-11 rounded-xl bg-[var(--bg-3)] hover:bg-[var(--bg-4)] text-white font-bold transition-colors flex items-center justify-center ${
                  mode === 'num' ? 'min-w-[4.5rem] text-lg' : 'min-w-[2.65rem] flex-1 text-[0.95rem]'
                }`}
                {...tvProps({
                  id: `${idPrefix}-k-${ri}-${ki}`,
                  zone: 'keyboard',
                  group: `${idPrefix}-r${ri}`,
                })}
              >
                {key}
              </button>
            );
          })}
        </div>
      ))}

      {/* Action Row */}
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => setMode((m) => (m === 'ar' ? 'en' : m === 'en' ? 'num' : 'ar'))}
          className="h-11 px-4 rounded-xl bg-[var(--bg-4)] text-[var(--accent-2)] font-bold text-sm flex items-center justify-center gap-1.5"
          {...tvProps({ id: `${idPrefix}-lang`, zone: 'keyboard', group: `${idPrefix}-act` })}
        >
          <Globe className="w-4 h-4" />
          <span>{mode === 'ar' ? 'EN' : mode === 'en' ? '123' : 'عربي'}</span>
        </button>

        {mode !== 'num' && (
          <>
            <button
              type="button"
              onClick={() => onInsert(' ')}
              className="h-11 flex-1 rounded-xl bg-[var(--bg-3)] text-[var(--text-2)] font-bold text-sm flex items-center justify-center gap-1.5"
              {...tvProps({ id: `${idPrefix}-space`, zone: 'keyboard', group: `${idPrefix}-act` })}
            >
              <Space className="w-4 h-4" />
              <span>مسافة</span>
            </button>
            <button
              type="button"
              onClick={onBackspace}
              className="h-11 px-4 rounded-xl bg-[var(--bg-3)] text-[var(--text-2)] font-bold text-sm flex items-center justify-center gap-1.5"
              {...tvProps({ id: `${idPrefix}-bs`, zone: 'keyboard', group: `${idPrefix}-act` })}
            >
              <Delete className="w-4 h-4" />
              <span>حذف</span>
            </button>
            <button
              type="button"
              onClick={onClear}
              className="h-11 px-4 rounded-xl bg-[var(--bg-3)] text-[var(--bad)] font-bold text-sm flex items-center justify-center gap-1.5"
              {...tvProps({ id: `${idPrefix}-clr`, zone: 'keyboard', group: `${idPrefix}-act` })}
            >
              <Trash2 className="w-4 h-4" />
              <span>مسح</span>
            </button>
          </>
        )}

        {onSubmit && (
          <button
            type="button"
            onClick={onSubmit}
            className="h-11 px-6 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] font-extrabold text-sm flex items-center justify-center"
            {...tvProps({ id: `${idPrefix}-submit`, zone: 'keyboard', group: `${idPrefix}-act` })}
          >
            {submitLabel}
          </button>
        )}
      </div>
    </div>
  );
};
