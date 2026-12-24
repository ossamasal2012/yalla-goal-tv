export type TvDirection = 'up' | 'down' | 'left' | 'right';

export interface SpatialNavConfig {
  onBack?: () => boolean | void;
  onMediaKey?: (action: 'playpause' | 'play' | 'pause' | 'rw' | 'ff' | 'mute') => boolean | void;
  onDirectionOverride?: (dir: TvDirection, current: HTMLElement | null) => boolean | void;
  onOkOverride?: (current: HTMLElement | null) => boolean | void;
  onFocusChange?: (el: HTMLElement | null) => void;
}

const FOCUSABLE_SELECTOR = '[data-tv-focusable="true"]:not([disabled]):not([aria-disabled="true"])';
const SCOPE_SELECTOR = '[data-tv-scope]';

let activeEl: HTMLElement | null = null;
let lastFocusMemory = new Map<string, string>();
let keydownBound = false;
let currentConfig: SpatialNavConfig = {};
let lastScrollTime = 0;

function isVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 1 && rect.height > 1;
}

export function getActiveScope(): HTMLElement | null {
  const scopes = Array.from(document.querySelectorAll<HTMLElement>(SCOPE_SELECTOR)).filter(isVisible);
  if (!scopes.length) return document.body;
  // Pick highest data-tv-priority; on ties pick last in DOM (topmost overlay)
  let best = scopes[0];
  let bestPrio = Number(best.dataset.tvPriority || '0');
  for (let i = 1; i < scopes.length; i++) {
    const prio = Number(scopes[i].dataset.tvPriority || '0');
    if (prio >= bestPrio) {
      best = scopes[i];
      bestPrio = prio;
    }
  }
  return best;
}

export function getScopeKey(scope: HTMLElement | null): string {
  if (!scope) return 'root';
  return scope.dataset.tvScope || 'root';
}

function getFocusableElements(scope: HTMLElement | null): HTMLElement[] {
  const root = scope || document.body;
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (!isVisible(el)) return false;
    // Skip elements inside a hidden nested scope
    const innerScope = el.closest<HTMLElement>(SCOPE_SELECTOR);
    if (innerScope && innerScope !== root && root.contains(innerScope)) {
      return isVisible(innerScope);
    }
    return true;
  });
}

function setVisualFocus(el: HTMLElement | null, scroll = true): void {
  if (activeEl && activeEl !== el) {
    activeEl.removeAttribute('data-tv-focused');
    activeEl.classList.remove('tv-focus');
  }
  activeEl = el;
  if (!el) {
    currentConfig.onFocusChange?.(null);
    return;
  }

  el.setAttribute('data-tv-focused', 'true');
  el.classList.add('tv-focus');

  // Remember focus inside its scope & optional zone key
  const scope = getActiveScope();
  const tvId = el.dataset.tvId;
  if (tvId) {
    if (scope) lastFocusMemory.set(`scope:${getScopeKey(scope)}`, tvId);
    const zone = el.dataset.tvZone;
    if (zone) lastFocusMemory.set(`zone:${zone}`, tvId);
  }

  // Keep DOM focus in sync for accessibility & native Enter/Space when safe
  const isTextInput = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA';
  if (!isTextInput && document.activeElement !== el) {
    try {
      el.focus({ preventScroll: true });
    } catch {
      // ignore
    }
  }

  if (scroll) {
    const now = performance.now();
    const fast = now - lastScrollTime < 140;
    lastScrollTime = now;
    const behavior: ScrollBehavior = fast ? 'auto' : 'smooth';

    // Scroll horizontal rail nicely without jumping the page sideways
    const rail = el.closest<HTMLElement>('[data-tv-rail="true"]');
    if (rail) {
      el.scrollIntoView({ behavior, block: 'nearest', inline: 'center' });
    } else {
      el.scrollIntoView({ behavior, block: 'nearest', inline: 'nearest' });
    }

    // If inside a vertical scroller and near top/bottom, give comfortable TV breathing room
    const vScroll = el.closest<HTMLElement>('[data-tv-scroll-y="true"]');
    if (vScroll) {
      const er = el.getBoundingClientRect();
      const vr = vScroll.getBoundingClientRect();
      const pad = 64;
      if (er.top < vr.top + pad) {
        vScroll.scrollTo({ top: Math.max(0, vScroll.scrollTop - (vr.top + pad - er.top)), behavior });
      } else if (er.bottom > vr.bottom - pad) {
        vScroll.scrollTo({ top: vScroll.scrollTop + (er.bottom - (vr.bottom - pad)), behavior });
      }
    }
  }

  currentConfig.onFocusChange?.(el);
}

export function focusElement(el: HTMLElement | null, scroll = true): boolean {
  if (!el || !isVisible(el)) return false;
  setVisualFocus(el, scroll);
  return true;
}

export function focusById(tvId: string, scroll = true): boolean {
  if (!tvId) return false;
  const scope = getActiveScope();
  const inScope = scope?.querySelector<HTMLElement>(`[data-tv-id="${CSS.escape(tvId)}"]`);
  if (inScope && isVisible(inScope)) {
    setVisualFocus(inScope, scroll);
    return true;
  }
  const anywhere = document.querySelector<HTMLElement>(`[data-tv-id="${CSS.escape(tvId)}"]`);
  if (anywhere && isVisible(anywhere)) {
    setVisualFocus(anywhere, scroll);
    return true;
  }
  return false;
}

export function rememberFocus(memoryKey: string, tvId?: string): void {
  const id = tvId || activeEl?.dataset.tvId;
  if (id) lastFocusMemory.set(memoryKey, id);
}

export function getRememberedFocus(memoryKey: string): string | undefined {
  return lastFocusMemory.get(memoryKey);
}

export function getCurrentFocusedElement(): HTMLElement | null {
  return activeEl && isVisible(activeEl) ? activeEl : null;
}

export function ensureFocus(preferredId?: string, scroll = false): boolean {
  const scope = getActiveScope();
  if (!scope) return false;

  // 1. Explicit preferred id
  if (preferredId) {
    const target = scope.querySelector<HTMLElement>(`[data-tv-id="${CSS.escape(preferredId)}"]`);
    if (target && isVisible(target)) {
      setVisualFocus(target, scroll);
      return true;
    }
  }

  // 2. Keep current focus if still valid inside active scope
  if (activeEl && scope.contains(activeEl) && isVisible(activeEl)) {
    return true;
  }

  // 3. Last remembered focus for this scope
  const memId = lastFocusMemory.get(`scope:${getScopeKey(scope)}`);
  if (memId) {
    const memEl = scope.querySelector<HTMLElement>(`[data-tv-id="${CSS.escape(memId)}"]`);
    if (memEl && isVisible(memEl)) {
      setVisualFocus(memEl, scroll);
      return true;
    }
  }

  // 4. Preferred default inside scope
  const preferred = scope.querySelector<HTMLElement>('[data-tv-prefer="true"]');
  if (preferred && isVisible(preferred)) {
    setVisualFocus(preferred, scroll);
    return true;
  }

  // 5. First focusable element
  const all = getFocusableElements(scope);
  if (all.length > 0) {
    setVisualFocus(all[0], scroll);
    return true;
  }

  return false;
}

export function focusFirstInMain(scroll = false, anchorEl?: HTMLElement | null): boolean {
  const scope = getActiveScope();
  if (!scope) return false;

  const mainCandidates = getFocusableElements(scope).filter(
    (el) => el.dataset.tvZone === 'main' || el.dataset.tvZone === 'keyboard'
  );
  if (!mainCandidates.length) return false;

  if (anchorEl && isVisible(anchorEl)) {
    const from = anchorEl.getBoundingClientRect();
    const fcy = from.top + from.height / 2;
    let best = mainCandidates[0];
    let bestScore = Infinity;

    for (const el of mainCandidates) {
      const to = el.getBoundingClientRect();
      const tcy = to.top + to.height / 2;
      const vOverlap = Math.min(from.bottom, to.bottom) - Math.max(from.top, to.top);
      const dy = vOverlap > 6 ? 0 : Math.abs(tcy - fcy);
      // In RTL, content closest to the sidebar sits on the right edge
      const dx = Math.max(0, from.left - to.right);
      const score = dy * 2.5 + dx * 0.6;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }

    setVisualFocus(best, scroll);
    return true;
  }

  const preferred = mainCandidates.find(
    (el) => el.dataset.tvZone === 'main' && el.dataset.tvPrefer === 'true'
  );
  if (preferred) {
    setVisualFocus(preferred, scroll);
    return true;
  }

  const firstMain = mainCandidates.find((el) => el.dataset.tvZone === 'main');
  setVisualFocus(firstMain || mainCandidates[0], scroll);
  return true;
}

export function blurFocus(): void {
  setVisualFocus(null, false);
}

function findNextCandidate(
  current: HTMLElement,
  dir: TvDirection,
  candidates: HTMLElement[]
): HTMLElement | null {
  // Check explicit override attribute
  const explicitTarget = current.dataset[
    dir === 'up' ? 'tvUp' : dir === 'down' ? 'tvDown' : dir === 'left' ? 'tvLeft' : 'tvRight'
  ];
  if (explicitTarget) {
    const found = candidates.find((c) => c.dataset.tvId === explicitTarget);
    if (found) return found;
  }

  const from = current.getBoundingClientRect();
  const fcx = from.left + from.width / 2;
  const fcy = from.top + from.height / 2;
  const currentGroup = current.dataset.tvGroup;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of candidates) {
    if (el === current) continue;
    const to = el.getBoundingClientRect();
    const tcx = to.left + to.width / 2;
    const tcy = to.top + to.height / 2;

    let mainGap = 0;
    let crossGap = 0;
    let overlap = false;

    if (dir === 'right') {
      if (tcx <= fcx + 4) continue;
      mainGap = Math.max(0, to.left - from.right);
      const centerDelta = tcx - fcx;
      if (centerDelta <= 4) continue;
      const vOverlap = Math.min(from.bottom, to.bottom) - Math.max(from.top, to.top);
      overlap = vOverlap > 6;
      crossGap = overlap ? 0 : Math.min(Math.abs(to.top - from.bottom), Math.abs(from.top - to.bottom));
      mainGap = mainGap > 0 ? mainGap : centerDelta * 0.45;
    } else if (dir === 'left') {
      if (tcx >= fcx - 4) continue;
      mainGap = Math.max(0, from.left - to.right);
      const centerDelta = fcx - tcx;
      if (centerDelta <= 4) continue;
      const vOverlap = Math.min(from.bottom, to.bottom) - Math.max(from.top, to.top);
      overlap = vOverlap > 6;
      crossGap = overlap ? 0 : Math.min(Math.abs(to.top - from.bottom), Math.abs(from.top - to.bottom));
      mainGap = mainGap > 0 ? mainGap : centerDelta * 0.45;
    } else if (dir === 'down') {
      if (tcy <= fcy + 4) continue;
      mainGap = Math.max(0, to.top - from.bottom);
      const centerDelta = tcy - fcy;
      if (centerDelta <= 4) continue;
      const hOverlap = Math.min(from.right, to.right) - Math.max(from.left, to.left);
      overlap = hOverlap > 6;
      crossGap = overlap ? 0 : Math.min(Math.abs(to.left - from.right), Math.abs(from.left - to.right));
      mainGap = mainGap > 0 ? mainGap : centerDelta * 0.45;
    } else {
      if (tcy >= fcy - 4) continue;
      mainGap = Math.max(0, from.top - to.bottom);
      const centerDelta = fcy - tcy;
      if (centerDelta <= 4) continue;
      const hOverlap = Math.min(from.right, to.right) - Math.max(from.left, to.left);
      overlap = hOverlap > 6;
      crossGap = overlap ? 0 : Math.min(Math.abs(to.left - from.right), Math.abs(from.left - to.right));
      mainGap = mainGap > 0 ? mainGap : centerDelta * 0.45;
    }

    const euclidCenter =
      dir === 'left' || dir === 'right' ? Math.abs(tcy - fcy) : Math.abs(tcx - fcx);

    let score = mainGap * 1.1 + crossGap * 3.8 + euclidCenter * 0.55;

    // Strongly reward aligned overlaps in grids & rails
    if (overlap) score *= 0.62;

    // Within a horizontal rail, strongly prefer moving along same rail on left/right
    if (currentGroup && el.dataset.tvGroup === currentGroup && (dir === 'left' || dir === 'right')) {
      score *= 0.25;
    }

    // Prefer moving directly between adjacent sections when pressing up/down
    if (
      currentGroup &&
      el.dataset.tvGroup &&
      el.dataset.tvGroup !== currentGroup &&
      (dir === 'up' || dir === 'down') &&
      overlap
    ) {
      score *= 0.85;
    }

    // Keep vertical navigation strictly inside the sidebar when inside sidebar, and strictly inside main when inside main
    if (
      (dir === 'up' || dir === 'down') &&
      ((current.dataset.tvZone === 'main' && el.dataset.tvZone === 'sidebar') ||
        (current.dataset.tvZone === 'sidebar' && el.dataset.tvZone === 'main'))
    ) {
      continue;
    }

    // Never jump horizontally from one sidebar item to another sidebar item
    if (
      (dir === 'left' || dir === 'right') &&
      current.dataset.tvZone === 'sidebar' &&
      el.dataset.tvZone === 'sidebar'
    ) {
      continue;
    }

    // When moving RIGHT from main content towards sidebar (in RTL sidebar is on right), allow it nicely
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  return best;
}

export function moveFocus(dir: TvDirection): boolean {
  const scope = getActiveScope();
  if (!scope) return false;
  const candidates = getFocusableElements(scope);
  if (!candidates.length) return false;

  if (!activeEl || !scope.contains(activeEl) || !isVisible(activeEl)) {
    return ensureFocus(undefined, true);
  }

  // Deterministic RTL exit: ArrowLeft from the sidebar always leaves & collapses the sidebar into main content
  if (dir === 'left' && activeEl.dataset.tvZone === 'sidebar') {
    if (focusFirstInMain(true, activeEl)) {
      return true;
    }
    setVisualFocus(null, false);
    return true;
  }

  const next = findNextCandidate(activeEl, dir, candidates);
  if (next) {
    setVisualFocus(next, true);
    return true;
  }

  // If moving horizontally within a rail hits the edge, don't trap unexpectedly:
  // allow moving Right from the rightmost main item to the sidebar
  if (dir === 'right' && activeEl.dataset.tvZone === 'main') {
    const activeRailEl = scope.querySelector<HTMLElement>(
      '[data-tv-zone="sidebar"][data-tv-active="true"]'
    );
    if (activeRailEl && isVisible(activeRailEl)) {
      setVisualFocus(activeRailEl, false);
      return true;
    }
    const firstSidebar = scope.querySelector<HTMLElement>('[data-tv-zone="sidebar"]');
    if (firstSidebar && isVisible(firstSidebar)) {
      setVisualFocus(firstSidebar, false);
      return true;
    }
  }

  return false;
}

export function activateFocused(): boolean {
  const scope = getActiveScope();
  if (!activeEl || (scope && !scope.contains(activeEl)) || !isVisible(activeEl)) {
    ensureFocus(undefined, true);
    return false;
  }
  const el = activeEl;
  if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'text') {
    el.focus();
    return true;
  }
  el.classList.add('tv-press');
  window.setTimeout(() => el.classList.remove('tv-press'), 140);
  el.click();
  return true;
}

function handleKeyDown(e: KeyboardEvent): void {
  const key = e.key;
  const target = e.target as HTMLElement | null;
  const isEditingText =
    target &&
    (target.tagName === 'TEXTAREA' ||
      (target.tagName === 'INPUT' &&
        ['text', 'search', 'password', 'url', 'email'].includes((target as HTMLInputElement).type)));

  // Android TV / Keyboard Back button
  if (key === 'Escape' || key === 'BrowserBack' || key === 'GoBack' || key === 'XF86Back') {
    e.preventDefault();
    e.stopPropagation();
    currentConfig.onBack?.();
    return;
  }
  if (key === 'Backspace' && !isEditingText) {
    e.preventDefault();
    e.stopPropagation();
    currentConfig.onBack?.();
    return;
  }

  // Media keys (Android TV remote hardware keys)
  if (key === 'MediaPlayPause') {
    if (currentConfig.onMediaKey?.('playpause')) {
      e.preventDefault();
      return;
    }
  } else if (key === 'MediaPlay') {
    if (currentConfig.onMediaKey?.('play')) {
      e.preventDefault();
      return;
    }
  } else if (key === 'MediaPause') {
    if (currentConfig.onMediaKey?.('pause')) {
      e.preventDefault();
      return;
    }
  } else if (key === 'MediaRewind') {
    if (currentConfig.onMediaKey?.('rw')) {
      e.preventDefault();
      return;
    }
  } else if (key === 'MediaFastForward') {
    if (currentConfig.onMediaKey?.('ff')) {
      e.preventDefault();
      return;
    }
  } else if (key === 'AudioVolumeMute') {
    if (currentConfig.onMediaKey?.('mute')) {
      e.preventDefault();
      return;
    }
  }

  // Directional navigation
  let dir: TvDirection | null = null;
  if (key === 'ArrowUp') dir = 'up';
  else if (key === 'ArrowDown') dir = 'down';
  else if (key === 'ArrowLeft') dir = 'left';
  else if (key === 'ArrowRight') dir = 'right';

  if (dir) {
    // Allow horizontal cursor movement inside focused text input if actively typing
    if (isEditingText && (dir === 'left' || dir === 'right')) {
      return;
    }
    e.preventDefault();
    if (currentConfig.onDirectionOverride?.(dir, getCurrentFocusedElement())) {
      return;
    }
    moveFocus(dir);
    return;
  }

  // OK / Enter / Space
  if (key === 'Enter' || key === 'NumpadEnter' || (key === ' ' && !isEditingText)) {
    if (isEditingText && key === ' ') return;
    if (currentConfig.onOkOverride?.(getCurrentFocusedElement())) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    if (isEditingText && target && activeEl !== target) {
      setVisualFocus(target, false);
    }
    activateFocused();
  }
}

function handlePointerOver(e: MouseEvent): void {
  const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(FOCUSABLE_SELECTOR);
  if (!target) return;
  const scope = getActiveScope();
  if (scope && !scope.contains(target)) return;
  if (target !== activeEl) {
    setVisualFocus(target, false);
  }
}

export function initSpatialNav(config: SpatialNavConfig): () => void {
  currentConfig = config;
  if (!keydownBound) {
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('mouseover', handlePointerOver, { passive: true });
    keydownBound = true;
  }
  return () => {
    // Keep listener bound globally if remounted by React StrictMode, just update config on mount
  };
}

export function updateSpatialNavConfig(config: SpatialNavConfig): void {
  currentConfig = config;
}

export function tvProps(opts: {
  id?: string;
  zone?: 'sidebar' | 'main' | 'modal' | 'player' | 'keyboard';
  group?: string;
  prefer?: boolean;
  active?: boolean;
  up?: string;
  down?: string;
  left?: string;
  right?: string;
}) {
  return {
    'data-tv-focusable': 'true',
    'data-tv-id': opts.id,
    'data-tv-zone': opts.zone || 'main',
    'data-tv-group': opts.group,
    'data-tv-prefer': opts.prefer ? 'true' : undefined,
    'data-tv-active': opts.active ? 'true' : undefined,
    'data-tv-up': opts.up,
    'data-tv-down': opts.down,
    'data-tv-left': opts.left,
    'data-tv-right': opts.right,
    tabIndex: -1,
  };
}
