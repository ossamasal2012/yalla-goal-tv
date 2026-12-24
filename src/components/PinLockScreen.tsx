import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  ExternalLink,
  LockKeyhole,
  LogIn,
} from 'lucide-react';
import {
  APP_AUTHOR,
  APP_VERSION,
  KEY_PORTAL_URL,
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
import { TvKeyboard, type KeyboardMode } from './TvKeyboard';

interface PinLockScreenProps {
  onUnlock: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({ onUnlock }) => {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(true);
  const [error, setError] = useState('');
  const [shaking, setShaking] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lockMs, setLockMs] = useState(() => getAuthLockRemainingMs());
  const [kbMode, setKbMode] = useState<KeyboardMode>('en');

  useEffect(() => {
    const t = window.setTimeout(() => {
      ensureFocus('pin-kb-k-0-0', false);
    }, 60);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (lockMs <= 0) return;
    const t = window.setInterval(() => {
      const rem = getAuthLockRemainingMs();
      setLockMs(rem);
      if (rem <= 0) setError('');
    }, 1000);
    return () => window.clearInterval(t);
  }, [lockMs]);

  const handleSubmit = async () => {
    if (checking) return;
    const rem = getAuthLockRemainingMs();
    if (rem > 0) {
      setLockMs(rem);
      setError(`تم قفل الدخول مؤقتاً. حاول بعد ${formatLockRemaining(rem)}.`);
      return;
    }

    const val = pin.trim();
    if (!val) {
      setError('يرجى إدخال رمز الدخول أولاً');
      setShaking(true);
      window.setTimeout(() => setShaking(false), 480);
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
          setError(`تم قفل الدخول بعد 5 محاولات خاطئة. حاول بعد ${formatLockRemaining(res.remainingMs)}.`);
        } else {
          setError(`الرمز غير صحيح — تبقّت ${res.attemptsLeft} محاولات`);
        }
        setShaking(true);
        window.setTimeout(() => setShaking(false), 480);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر التحقق من الرمز');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      data-tv-scope="login"
      data-tv-priority="80"
      className="fixed inset-0 z-[90] bg-[var(--bg)] flex items-center justify-center p-6 lg:p-10 overflow-hidden"
    >
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Right Side (RTL): Clean Brand & Guidance */}
        <div className="lg:col-span-4 flex flex-col items-start gap-6 text-right">
          <div className="flex items-center gap-4">
            <div className="w-18 h-18 rounded-2xl bg-[var(--bg-2)] border border-[var(--line-2)] grid place-items-center shrink-0">
              <BrandMark className="w-11 h-12" />
            </div>
            <div>
              <h1 className="font-display text-4xl text-white leading-none">يلا گـــول</h1>
              <p className="text-[0.9rem] font-bold text-[var(--accent)] mt-1">نسخة التلفاز</p>
            </div>
          </div>

          <div className="flex flex-col gap-2 text-[0.92rem] leading-relaxed text-[var(--text-2)]">
            <p>
              أدخل رمز التفعيل <strong className="text-white">لمرة واحدة فقط</strong> للوصول إلى جميع القنوات والأفلام والمسلسلات والراديو.
            </p>
            <div className="text-[0.82rem] text-[var(--text-3)] flex items-center gap-2 pt-1">
              <AlertTriangle className="w-4 h-4 text-[var(--warn)] shrink-0" />
              <span>يُقفل الدخول مؤقتاً بعد 5 محاولات خاطئة متتالية.</span>
            </div>
          </div>

          <a
            href={KEY_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[var(--bg-2)] border border-[var(--line-2)] text-[var(--accent-2)] font-bold text-[0.84rem] whitespace-nowrap"
            {...tvProps({ id: 'pin-portal-link', zone: 'main' })}
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>الحصول على الرمز · yallagoal-key.netlify.app</span>
          </a>

          <p className="text-[0.78rem] text-[var(--text-3)] pt-2 border-t border-[var(--line)] w-full">
            تطوير <strong className="text-white">{APP_AUTHOR}</strong> · {APP_VERSION}
          </p>
        </div>

        {/* Left Side (RTL): Organized Code Entry + Full Remote Keyboard */}
        <div className="lg:col-span-8 rounded-3xl bg-[var(--bg-1)] border border-[var(--line-2)] p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="tv-pin-input" className="text-[1.05rem] font-bold text-white">
              رمز الدخول
            </label>
            <span className="text-[0.78rem] text-[var(--text-3)]">
              يدعم الأرقام والأحرف العربية والإنجليزية
            </span>
          </div>

          {/* Code Input Field */}
          <div
            className={`flex items-center gap-3 px-4 h-15 rounded-2xl bg-[#0D0E13] border-2 ${
              error ? 'border-[var(--bad)]' : 'border-[var(--line-2)]'
            } ${shaking ? 'anim-shake' : ''}`}
          >
            <LockKeyhole className="w-5 h-5 text-[var(--accent)] shrink-0" />
            <input
              id="tv-pin-input"
              dir="ltr"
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
              placeholder="اكتب الرمز باستخدام الريموت…"
              className="flex-1 bg-transparent outline-none text-white text-center text-2xl font-bold tracking-[0.18em] tabular-nums placeholder:text-[var(--text-4)] placeholder:tracking-normal placeholder:text-[0.95rem] placeholder:font-medium"
            />
            <button
              type="button"
              onClick={() => setShowPin((s) => !s)}
              aria-label={showPin ? 'إخفاء الرمز' : 'إظهار الرمز'}
              className="w-10 h-10 rounded-xl bg-[var(--bg-3)] grid place-items-center text-[var(--text-2)] shrink-0"
              {...tvProps({ id: 'pin-eye', zone: 'keyboard' })}
            >
              {showPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>

          {/* Feedback Line */}
          {(error || lockMs > 0) && (
            <div
              role="alert"
              className="text-[0.84rem] font-bold text-[var(--bad)] bg-[var(--bad)]/10 border border-[var(--bad)]/30 rounded-xl px-4 py-2"
            >
              {error || `تم قفل الدخول مؤقتاً. حاول بعد ${formatLockRemaining(lockMs)}.`}
            </div>
          )}

          {/* Always-mounted Full TV Keyboard (123 / English / عربي) */}
          <TvKeyboard
            mode={kbMode}
            onModeChange={(m) => {
              setKbMode(m);
              window.requestAnimationFrame(() => ensureFocus(`pin-kb-mode-${m}`, false));
            }}
            idPrefix="pin-kb"
            preferFirstKey
            onInsert={(ch) => {
              if (lockMs > 0) return;
              setPin((p) => (p.length < 24 ? p + ch : p));
              setError('');
            }}
            onBackspace={() => {
              setPin((p) => p.slice(0, -1));
              setError('');
            }}
            onClear={() => {
              setPin('');
              setError('');
            }}
            onSubmit={handleSubmit}
            submitLabel={checking ? 'جارٍ التحقق…' : 'دخول'}
          />

          {/* Primary Confirm Button */}
          <button
            type="button"
            disabled={lockMs > 0 || checking}
            onClick={handleSubmit}
            className="h-13 w-full rounded-2xl bg-[var(--accent)] text-[var(--accent-ink)] font-extrabold text-[1rem] flex items-center justify-center gap-2 disabled:opacity-45"
            {...tvProps({ id: 'pin-submit', zone: 'keyboard' })}
          >
            <LogIn className="w-5 h-5 shrink-0" />
            <span>{checking ? 'جارٍ التحقق…' : 'دخول إلى يلا گول TV'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
