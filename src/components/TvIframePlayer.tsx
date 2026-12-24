import React, { useEffect, useState } from 'react';
import { Server, X } from 'lucide-react';
import type { IframeRequest, ServerSource } from '../types';
import { YT_EMBED_PROXY } from '../lib/constants';
import { isYouTubeUrl, toYouTubeEmbedUrl } from '../lib/utils';
import { ensureFocus, tvProps } from '../lib/spatialNav';

interface TvIframePlayerProps {
  request: IframeRequest;
  onClose: () => void;
  onSwitchToVideo?: (srv: ServerSource, idx: number) => void;
}

export const TvIframePlayer: React.FC<TvIframePlayerProps> = ({
  request,
  onClose,
  onSwitchToVideo,
}) => {
  const [idx, setIdx] = useState(request.serverIndex || 0);
  const rawUrl = request.servers?.[idx]?.url || request.url;
  const embedUrl = isYouTubeUrl(rawUrl)
    ? toYouTubeEmbedUrl(rawUrl, YT_EMBED_PROXY)
    : rawUrl;

  useEffect(() => {
    const t = window.setTimeout(() => ensureFocus('iframe-close-btn'), 60);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div
      data-tv-scope="iframe-player"
      data-tv-priority="95"
      className="fixed inset-0 z-[105] bg-black flex flex-col"
    >
      {/* Floating TV-accessible Top Bar */}
      <div className="absolute top-5 right-5 left-5 z-20 flex items-center justify-between gap-4 pointer-events-none">
        <div className="px-5 py-2.5 rounded-full bg-black/75 backdrop-blur-md border border-white/15 text-white font-bold text-[0.92rem] truncate max-w-md pointer-events-auto">
          {request.title}
        </div>

        <div className="flex items-center gap-2.5 pointer-events-auto">
          {request.servers && request.servers.length > 1 && (
            <div className="flex items-center gap-1.5 bg-black/75 backdrop-blur-md border border-white/15 rounded-full p-1">
              {request.servers.slice(0, 4).map((srv, sIdx) => (
                <button
                  key={`${srv.url}-${sIdx}`}
                  type="button"
                  onClick={() => {
                    if (srv.type !== 'i' && onSwitchToVideo) {
                      onSwitchToVideo(srv, sIdx);
                    } else {
                      setIdx(sIdx);
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[0.76rem] font-bold ${
                    sIdx === idx ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'text-white'
                  }`}
                  {...tvProps({ id: `iframe-srv-${sIdx}`, zone: 'player' })}
                >
                  <Server className="w-3.5 h-3.5" />
                  <span>{sIdx + 1}</span>
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 h-12 px-6 rounded-full bg-[var(--live-solid)] text-white font-extrabold text-[0.9rem] shadow-2xl border border-white/25"
            {...tvProps({ id: 'iframe-close-btn', zone: 'player', prefer: true })}
          >
            <X className="w-5 h-5" />
            <span>إغلاق</span>
          </button>
        </div>
      </div>

      <iframe
        src={embedUrl}
        title={request.title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-presentation"
        referrerPolicy="no-referrer"
        className="w-full h-full border-0 bg-black"
      />
    </div>
  );
};
