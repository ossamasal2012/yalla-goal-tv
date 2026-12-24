import React, { useEffect, useRef, useState } from 'react';
import type { IntroMode } from '../types';
import { BrandMark } from './Icons';

interface IntroOverlayProps {
  mode: IntroMode;
  onFinish: () => void;
}

type FrameAwareVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: () => void) => number;
};

const removeBootSplash = () => {
  document.getElementById('yg-boot-splash')?.remove();
};

export const IntroOverlay: React.FC<IntroOverlayProps> = ({ mode, onFinish }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const doneRef = useRef(false);
  const frameRevealScheduledRef = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [videoFrameVisible, setVideoFrameVisible] = useState(false);

  const releaseVideo = () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      v.pause();
      v.removeAttribute('src');
      v.load();
    } catch {
      // ignore
    }
  };

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    removeBootSplash();
    setLeaving(true);
    window.setTimeout(onFinish, 220);
  };

  // Keep the original first frame visible until the WebView has actually presented
  // a decoded video frame. This avoids exposing the empty HTML media surface.
  const revealAfterFirstFrame = () => {
    const video = videoRef.current as FrameAwareVideo | null;
    if (!video || frameRevealScheduledRef.current) return;
    frameRevealScheduledRef.current = true;

    const reveal = () => {
      setVideoFrameVisible(true);
      removeBootSplash();
    };

    if (typeof video.requestVideoFrameCallback === 'function') {
      video.requestVideoFrameCallback(reveal);
    } else {
      // Older Android System WebView versions do not expose requestVideoFrameCallback.
      window.requestAnimationFrame(() => window.requestAnimationFrame(reveal));
    }
  };

  useEffect(() => {
    if (mode !== 'video') {
      removeBootSplash();
    }

    const fallbackTimer = window.setTimeout(finish, mode === 'classic' ? 1500 : 7500);
    const onKey = (e: KeyboardEvent) => {
      if (['Enter', 'Escape', 'Backspace', ' '].includes(e.key)) {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKey);

    if (mode === 'video' && videoRef.current) {
      const v = videoRef.current;
      v.muted = true;
      const p = v.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Keep the poster visible instead of exposing an empty media player surface.
          window.setTimeout(finish, 900);
        });
      }
    }

    return () => {
      window.clearTimeout(fallbackTimer);
      window.removeEventListener('keydown', onKey);
      removeBootSplash();
      releaseVideo();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  return (
    <div
      data-tv-scope="intro"
      data-tv-priority="100"
      onClick={finish}
      className={`fixed inset-0 z-[120] bg-[#0A0A0D] flex flex-col items-center justify-center transition-opacity duration-300 ${
        leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {mode === 'video' ? (
        <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-black">
          <img
            src="/intro_first.jpg"
            alt=""
            aria-hidden="true"
            draggable={false}
            className={`absolute inset-0 w-full h-full object-contain bg-black transition-opacity duration-150 ${
              videoFrameVisible ? 'opacity-0' : 'opacity-100'
            }`}
          />
          <video
            ref={videoRef}
            src="/intro.mp4"
            poster="/intro_first.jpg"
            playsInline
            muted
            autoPlay
            controls={false}
            disablePictureInPicture
            preload="auto"
            onPlaying={revealAfterFirstFrame}
            onEnded={finish}
            onError={finish}
            className={`absolute inset-0 w-full h-full object-contain bg-black transition-opacity duration-150 ${
              videoFrameVisible ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 px-5 py-2 rounded-full bg-black/82 text-[0.8rem] text-white/85 font-bold">
            اضغط OK للتخطي
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-5 px-8 text-center">
          <div className="relative w-36 h-36 rounded-full grid place-items-center bg-white/5 ring-2 ring-[var(--accent)]/40 shadow-[0_0_60px_rgba(255,122,26,0.28)]">
            <BrandMark className="w-24 h-28" />
          </div>
          <div>
            <h1 className="font-display text-5xl text-white">يلا گـــول TV</h1>
            <p className="text-[1.05rem] text-[var(--text-2)] mt-2">
              مباريات وقنوات وأفلام مباشرةً على شاشة التلفاز
            </p>
          </div>
          <div className="w-64 h-1.5 rounded-full bg-[var(--bg-3)] overflow-hidden mt-2">
            <div className="splash-bar-inner w-1/2 h-full rounded-full bg-[var(--accent)]" />
          </div>
        </div>
      )}
    </div>
  );
};
