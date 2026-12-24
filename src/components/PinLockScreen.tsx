import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  Keyboard,
  LockKeyhole,
  LogIn,
} from 'lucide-react';
import {
  APP_AUTHOR,
  APP_VERSION,
  KEY_PORTAL_URL,
  LOCKOUT_LABELS,
  PIN_SHA256,
} from '../lib/constants';
import {
  getAuthLockRemainingMs,
  recordFailedPinAttempt,
  setAuthUnlocked,
} from '../lib/storage';
import { formatLockRemaining, sha256Hex } from '../lib/utils';
import { ensureFocus, tvProps } from '../lib/spatialNav';
import { BrandMark } from './Icons';
import { TvKeyboard } from './TvKeyboard';

interface PinLockScreenProps {
  onUnlock: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({ onUnlock }) => {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [shaking, setShaking] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lockMs, setLockMs] = useState(() => getAuthLockRemainingMs());
  const [kbMode, setKbMode] = useState<'num' | 'ar'>('num');

  useEffect(() => {
    ensureFocus('pin-submit');
  }, []);

  useEffect(() => {
    if (lockMs <= 0) return;
    const t = window.setInterval(() => {
      const rem = getAuthLockRemainingMs();
      setLockMs(rem);
      if (rem <= 0) {
        setError('');
      }
    }, 1000);
    return () => window.clearInterval(t);
  }, [lockMs]);

  const handleSubmit = async () => {
    if (checking) return;
    const rem = getAuthLockRemainingMs();
    if (rem > 0) {
      setLockMs(rem);
      setError(`تم قفل الدخول بسبب تجاوز 5 محاولات. حاول مجدداً بعد ${formatLockRemaining(rem)}.`);
      return;
    }

    const val = pin.trim();
    if (!val) {
      setError('يرجى إدخال الرمز السري أولاً');
      setShaking(true);
      window.setTimeout(() => setShaking(false), 500);
      return;
    }

    setChecking(true);
    try {
      const digest = await sha256Hex(val);
      if (digest === PIN_SHA256) {
        setAuthUnlocked();
        onUnlock();
      } else {
        const res = recordFailedPinAttempt();
        setPin('');
        if (res.remainingMs > 0) {
          setLockMs(res.remainingMs);
          setError(
            `تم قفل الدخول بسبب تجاوز 5 محاولات. حاول مجدداً بعد ${formatLockRemaining(res.remainingMs)}.`
          );
        } else {
          setError(`الرمز السري غير صحيح — تبقّت ${res.attemptsLeft} محاولات`);
        }
        setShaking(true);
        window.setTimeout(() => setShaking(false), 500);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر التحقق من الرمز السري');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      data-tv-scope="login"
      data-tv-priority="80"
      className="fixed inset-0 z-[90] bg-[var(--bg)] flex items-center justify-center p-8 overflow-y-auto"
    >
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Brand & Info Side */}
        <div className="lg:col-span-5 flex flex-col gap-5 text-right">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl bg-[var(--bg-2)] border border-[var(--line-2)] grid place-items-center shadow-2xl">
              <BrandMark className="w-12 h-14" />
            </div>
            <div>
              <h1 className="font-display text-4xl text-white leading-tight">يلا گـــول</h1>
              <p className="text-[0.9rem] font-bold text-[var(--accent)]">نسخة التلفاز Android TV</p>
            </div>
          </div>

          <div className="rounded-3xl bg-[var(--bg-2)] border border-[var(--line)] p-5 flex gap-3.5 items-start">
            <span className="w-10 h-10 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] grid place-items-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </span>
            <div className="text-[0.86rem] leading-relaxed text-[var(--text-2)]">
              للدخول ومشاهدة أكثر من <strong className="text-white">250 قناة</strong> عربية وأجنبية، أدخل
              الرمز السري <strong className="text-white">(لأول مرة فقط)</strong>.
              <div className="mt-2">
                <a
                  href={KEY_PORTAL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[var(--accent-2)] font-bold underline underline-offset-4"
                  {...tvProps({ id: 'pin-portal-link', zone: 'modal' })}
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>yallagoal-key.netlify.app</span>
                </a>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[var(--bg-1)] border border-[var(--line)] p-4">
            <div className="flex items-center gap-2 text-[0.82rem] font-bold text-[var(--warn)] mb-2">
              <AlertTriangle className="w-4 h-4" />
              <span>قفل متدرّج بعد 5 محاولات خاطئة</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {LOCKOUT_LABELS.map((l) => (
                <span
                  key={l}
                  className="px-2.5 py-1 rounded-lg bg-[var(--bg-3)] text-[0.72rem] text-[var(--text-2)] font-bold"
                >
                  {l}
                </span>
              ))}
            </div>
          </div>

          <p className="text-[0.78rem] text-[var(--text-3)]">
            تطوير <strong className="text-white">{APP_AUTHOR}</strong> • إصدار {APP_VERSION}
          </p>
        </div>

        {/* PIN Input + Remote Keypad Side */}
        <div className="lg:col-span-7 rounded-3xl bg-[var(--bg-1)] border border-[var(--line-2)] p-6 flex flex-col gap-4 shadow-2xl">
          <div className="flex items-center justify-between">
            <label htmlFor="tv-pin-input" className="text-[1rem] font-bold text-white">
              أدخل الرمز السري بالريموت
            </label>
            <button
              type="button"
              onClick={() => setKbMode((m) => (m === 'num' ? 'ar' : 'num'))}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--bg-3)] text-[0.78rem] font-bold text-[var(--text-2)]"
              {...tvProps({ id: 'pin-kb-toggle', zone: 'modal' })}
            >
              <Keyboard className="w-4 h-4" />
              <span>{kbMode === 'num' ? 'لوحة أحرف' : 'لوحة أرقام'}</span>
            </button>
          </div>

          <div
            className={`flex items-center gap-3 px-4 h-14 rounded-2xl bg-[var(--bg-2)] border-2 ${
              error ? 'border-[var(--bad)]' : 'border-[var(--line-2)]'
            } ${shaking ? 'anim-shake' : ''}`}
          >
            <LockKeyhole className="w-5 h-5 text-[var(--text-3)] shrink-0" />
            <input
              id="tv-pin-input"
              type={showPin ? 'text' : 'password'}
              value={pin}
              maxLength={24}
              disabled={lockMs > 0}
              onChange={(e) => {
                setPin(e.target.value);
                setError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSubmit();
              }}
              placeholder="••••••••"
              className="flex-1 bg-transparent outline-none text-white text-xl tracking-[0.22em] placeholder:text-[var(--text-4)]"
            />
            <button
              type="button"
              onClick={() => setShowPin((s) => !s)}
              aria-label={showPin ? 'إخفاء الرمز' : 'إظهار الرمز'}
              className="w-10 h-10 rounded-xl bg-[var(--bg-3)] grid place-items-center text-[var(--text-2)]"
              {...tvProps({ id: 'pin-eye', zone: 'modal' })}
            >
              {showPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>

          {error && (
            <div role="alert" className="text-[0.84rem] font-bold text-[var(--bad)] px-1">
              {error}
            </div>
          )}

          {lockMs > 0 && !error && (
            <div role="alert" className="text-[0.84rem] font-bold text-[var(--bad)] px-1">
              تم قفل الدخول مؤقتاً. حاول بعد {formatLockRemaining(lockMs)}.
            </div>
          )}

          <TvKeyboard
            key={kbMode}
            initialMode={kbMode === 'num' ? 'num' : 'en'}
            idPrefix="pin-kb"
            onInsert={(ch) => {
              if (lockMs > 0) return;
              setPin((p) => (p.length < 24 ? p + ch : p));
              setError('');
            }}
            onBackspace={() => setPin((p) => p.slice(0, -1))}
            onClear={() => setPin('')}
            onSubmit={handleSubmit}
            submitLabel={checking ? 'جارٍ التحقق…' : 'دخول'}
          />

          <button
            type="button"
            disabled={lockMs > 0 || checking}
            onClick={handleSubmit}
            className="h-13 w-full rounded-full bg-[var(--accent)] text-[var(--accent-ink)] font-extrabold text-[1rem] flex items-center justify-center gap-2 disabled:opacity-45"
            {...tvProps({ id: 'pin-submit', zone: 'modal', prefer: true })}
          >
            <LogIn className="w-5 h-5" />
            <span>{checking ? 'جارٍ التحقق…' : 'دخول إلى يلا گول TV'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
