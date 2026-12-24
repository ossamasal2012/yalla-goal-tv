export const MAIN_CHANNELS_URL =
  'https://raw.githubusercontent.com/ossamasal2012/yalla-data/refs/heads/main/channels.json';
export const QURAN_JSON_URL =
  'https://raw.githubusercontent.com/ossamasal2012/quran/refs/heads/main/quran.json';
export const POEMS_JSON_URL =
  'https://raw.githubusercontent.com/ossamasal2012/quran/refs/heads/main/peoms.json';
export const XTREAM_SERVERS_URL =
  'https://raw.githubusercontent.com/ossamasal2012/yalla-data/refs/heads/main/xtream.json';
export const RADIO_JSON_URL =
  'https://raw.githubusercontent.com/ossamasal2012/yalla-data/refs/heads/main/radio.json';
export const FILMS_JSON_URL =
  'https://raw.githubusercontent.com/ossamasal2012/yalla-data/refs/heads/main/films.json';
export const SERIES_JSON_URL =
  'https://raw.githubusercontent.com/ossamasal2012/yalla-data/refs/heads/main/Series.json';

export const YT_EMBED_PROXY =
  'https://yallagoal-active-users.ossamasal2012.workers.dev/yt-embed';

export const KEY_PORTAL_URL = 'https://yallagoal-key.netlify.app/';

// SHA-256 hash of the original app PIN from WebAppInterface.java
export const PIN_SHA256 =
  '5c66dbe863f48e55859f06cbb8becb9dd433af344ed1b5f04608dc50359f56ae';

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_TIERS_MS = [
  5 * 60 * 1000, // 5 min
  30 * 60 * 1000, // 30 min
  2 * 60 * 60 * 1000, // 2 hours
  12 * 60 * 60 * 1000, // 12 hours
  24 * 60 * 60 * 1000, // 24 hours
];

export const LOCKOUT_LABELS = ['5 دقائق', '30 دقيقة', 'ساعتان', '12 ساعة', '24 ساعة'];

export const STORAGE_KEYS = {
  FAVORITES: 'yalla_favs',
  RECENT: 'yalla_recent_channels',
  DISPLAY_MODE: 'yalla_channel_display_mode',
  // Versioned so older installs using the previous classic intro default use the video intro.
  INTRO_MODE: 'yalla_intro_mode_v2',
  RESUME_POSITIONS: 'yalla_playback_positions',
  EXTRA_AUDIO: 'yalla_extra_audio_profiles',
  AUTH_OK: 'yg_auth_authenticated',
  AUTH_FAILED: 'yg_auth_failed_attempts',
  AUTH_LOCK_UNTIL: 'yg_auth_lock_until',
  AUTH_LOCK_LEVEL: 'yg_auth_lockout_level',
  ASPECT_MODE: 'yalla_tv_aspect_mode',
  VOLUME: 'yalla_tv_volume',
  LAST_SERVER: 'yalla_tv_last_xtream_server',
} as const;

// Generated from app/build.gradle by vite.config.ts. Do not edit manually.
export const APP_VERSION = __APP_VERSION__;
export const APP_AUTHOR = 'أُسامه';
