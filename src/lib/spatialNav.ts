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
const lastFocusMemory = new Map<string, string>();
let keydownBound = false;
let currentConfig: SpatialNavConfig = {};
let lastScrollTime = 0;
let lastKeyNavTime = 0;
let lastMouseX = -1;
let lastMouseY = -1;

function isQuickVisible(el: HTMLElement | null): boolean {
  if (!el || !el.isConnected) return false;
  if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
  const r = el.getBoundingClientRect();
  return r.width > 1 && r.height > 1;
}

function isScopeVisible(el: HTMLElement): boolean {
  if (!el.isConnected || el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const r = el.getBoundingClientRect();
  return r.width > 1 && r.height > 1;
}

export function getActiveScope(): HTMLElement | null {
  const scopes = Array.from(document.querySelectorAll<HTMLElement>(SCOPE_SELECTOR)).filter(
    isScopeVisible
  );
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
  const nodes = root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
  const out: HTMLElement[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    if (!isQuickVisible(el)) continue;
    // Skip elements inside a hidden nested scope
    const innerScope = el.closest<HTMLElement>(SCOPE_SELECTOR);
    if (innerScope && innerScope !== root && root.contains(innerScope)) {
      if (!isScopeVisible(innerScope)) continue;
    }
    out.push(el);
  }
  return out;
}

function isMainZone(el: HTMLElement): boolean {
  const z = el.dataset.tvZone;
  return z === 'main' || z === 'keyboard';
}

/**
 * Single-container, non-conflicting scroll helper for TV rails and vertical pages.
 * Never calls scrollIntoView() + scrollTo() together (which caused fighting/jump-back-up bugs).
 */
function scrollElementIntoViewClean(el: HTMLElement, fast: boolean): void {
  const behavior: ScrollBehavior = fast ? 'auto' : 'smooth';

  // 1. Horizontal rail scroll (RTL-safe: relies strictly on bounding rects)
  const rail = el.closest<HTMLElement>('[data-tv-rail="true"]');
  if (rail) {
    const er = el.getBoundingClientRect();
    const rr = rail.getBoundingClientRect();
    const desiredCenterOffset = er.left + er.width / 2 - (rr.left + rr.width / 2);
    if (Math.abs(desiredCenterOffset) > 12) {
      rail.scrollBy({ left: desiredCenterOffset, behavior });
    }
  }

  // 2. Vertical main scroll container
  const vScroll = el.closest<HTMLElement>('[data-tv-scroll-y="true"]');
  if (vScroll) {
    const er = el.getBoundingClientRect();
    const vr = vScroll.getBoundingClientRect();
    const padTop = 72;
    const padBottom = 88;
    let deltaY = 0;
    if (er.top < vr.top + padTop) {
      deltaY = er.top - (vr.top + padTop);
    } else if (er.bottom > vr.bottom - padBottom) {
      deltaY = er.bottom - (vr.bottom - padBottom);
    }
    if (Math.abs(deltaY) > 6) {
      const targetTop = Math.max(
        0,
        Math.min(vScroll.scrollHeight - vScroll.clientHeight, vScroll.scrollTop + deltaY)
      );
      vScroll.scrollTo({ top: targetTop, behavior });
    }
  }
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

  // Remember focus inside its scope (NEVER overwrite app-shell memory with a sidebar item
  // so reopening screens or closing players never pops open the sidebar!)
  const scope = getActiveScope();
  const tvId = el.dataset.tvId;
  const zone = el.dataset.tvZone;
  if (tvId) {
    if (scope && !(getScopeKey(scope) === 'app-shell' && zone === 'sidebar')) {
      lastFocusMemory.set(`scope:${getScopeKey(scope)}`, tvId);
    }
    if (zone) lastFocusMemory.set(`zone:${zone}`, tvId);
  }

  // Keep DOM focus in sync without letting browser trigger competing auto-scroll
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
    const fast = now - lastScrollTime < 150;
    lastScrollTime = now;
    scrollElementIntoViewClean(el, fast);
  }

  currentConfig.onFocusChange?.(el);
}

export function focusElement(el: HTMLElement | null, scroll = true): boolean {
  if (!isQuickVisible(el)) return false;
  setVisualFocus(el, scroll);
  return true;
}

export function focusById(tvId: string, scroll = true): boolean {
  if (!tvId) return false;
  const scope = getActiveScope();
  const inScope = scope?.querySelector<HTMLElement>(`[data-tv-id="${CSS.escape(tvId)}"]`);
  if (inScope && isQuickVisible(inScope)) {
    setVisualFocus(inScope, scroll);
    return true;
  }
  const anywhere = document.querySelector<HTMLElement>(`[data-tv-id="${CSS.escape(tvId)}"]`);
  if (anywhere && isQuickVisible(anywhere)) {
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
  return activeEl && isQuickVisible(activeEl) ? activeEl : null;
}

export function focusFirstInMain(scroll = false, anchorEl?: HTMLElement | null): boolean {
  const scope = getActiveScope();
  if (!scope) return false;

  const mainCandidates = getFocusableElements(scope).filter(isMainZone);
  if (!mainCandidates.length) return false;

  if (anchorEl && isQuickVisible(anchorEl)) {
    const from = anchorEl.getBoundingClientRect();
    const fcy = from.top + from.height / 2;
    let best = mainCandidates[0];
    let bestScore = Infinity;

    for (let i = 0; i < mainCandidates.length; i++) {
      const el = mainCandidates[i];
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

export function ensureFocus(preferredId?: string, scroll = false): boolean {
  const scope = getActiveScope();
  if (!scope) return false;

  const all = getFocusableElements(scope);
  if (!all.length) return false;

  const mainOnly = all.filter(isMainZone);
  const nonSidebar = mainOnly.length > 0 ? mainOnly : all;

  // 1. Explicit preferred id
  if (preferredId) {
    const target = all.find((el) => el.dataset.tvId === preferredId);
    if (target) {
      setVisualFocus(target, scroll);
      return true;
    }
  }

  // 2. Keep current focus if still valid inside active scope
  if (activeEl && scope.contains(activeEl) && isQuickVisible(activeEl)) {
    return true;
  }

  // 3. Last remembered focus for this scope (skip sidebar if main content exists!)
  const memId = lastFocusMemory.get(`scope:${getScopeKey(scope)}`);
  if (memId) {
    const memEl = nonSidebar.find((el) => el.dataset.tvId === memId);
    if (memEl) {
      setVisualFocus(memEl, scroll);
      return true;
    }
  }

  // 4. Preferred default inside scope (prefer main/modal/player over sidebar!)
  const preferred =
    nonSidebar.find((el) => el.dataset.tvPrefer === 'true') ||
    all.find((el) => el.dataset.tvPrefer === 'true');
  if (preferred) {
    setVisualFocus(preferred, scroll);
    return true;
  }

  // 5. First focusable element (main/keyboard first so sidebar NEVER auto-expands!)
  setVisualFocus(nonSidebar[0] || all[0], scroll);
  return true;
}

function findNextCandidate(
  current: HTMLElement,
  dir: TvDirection,
  candidates: HTMLElement[]
): HTMLElement | null {
  // Explicit override attribute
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
  const currentZone = current.dataset.tvZone;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const el = candidates[i];
    if (el === current) continue;

    const elZone = el.dataset.tvZone;

    // Never jump vertically across sidebar <-> main boundary
    if (
      (dir === 'up' || dir === 'down') &&
      ((currentZone === 'main' && elZone === 'sidebar') ||
        (currentZone === 'sidebar' && elZone === 'main') ||
        (currentZone === 'keyboard' && elZone === 'sidebar') ||
        (currentZone === 'sidebar' && elZone === 'keyboard'))
    ) {
      continue;
    }

    // Never jump horizontally between two sidebar items
    if ((dir === 'left' || dir === 'right') && currentZone === 'sidebar' && elZone === 'sidebar') {
      continue;
    }

    // Never pick sidebar directly from main/keyboard during geometric search;
    // the explicit edge fallback in moveFocus handles entering the sidebar cleanly.
    if (dir === 'right' && (currentZone === 'main' || currentZone === 'keyboard') && elZone === 'sidebar') {
      continue;
    }

    const to = el.getBoundingClientRect();
    const tcx = to.left + to.width / 2;
    const tcy = to.top + to.height / 2;
    const sameGroup = Boolean(currentGroup && el.dataset.tvGroup === currentGroup);
    const vOverlapRaw = Math.min(from.bottom, to.bottom) - Math.max(from.top, to.top);

    // Keep horizontal navigation in main content strictly on the SAME row or SAME group
    // so pressing ArrowRight at a row's right edge enters the sidebar immediately on the FIRST press
    // instead of jumping diagonally upward to a hero button or header!
    if (
      (dir === 'left' || dir === 'right') &&
      currentZone === 'main' &&
      elZone === 'main' &&
      !sameGroup &&
      vOverlapRaw <= 0
    ) {
      continue;
    }

    let mainGap = 0;
    let crossGap = 0;
    let overlap = false;

    if (dir === 'right') {
      const centerDelta = tcx - fcx;
      if (centerDelta <= 4) continue;
      mainGap = Math.max(0, to.left - from.right);
      overlap = vOverlapRaw > 6;
      crossGap = overlap ? 0 : Math.min(Math.abs(to.top - from.bottom), Math.abs(from.top - to.bottom));
      mainGap = mainGap > 0 ? mainGap : centerDelta * 0.45;
    } else if (dir === 'left') {
      const centerDelta = fcx - tcx;
      if (centerDelta <= 4) continue;
      mainGap = Math.max(0, from.left - to.right);
      overlap = vOverlapRaw > 6;
      crossGap = overlap ? 0 : Math.min(Math.abs(to.top - from.bottom), Math.abs(from.top - to.bottom));
      mainGap = mainGap > 0 ? mainGap : centerDelta * 0.45;
    } else if (dir === 'down') {
      const centerDelta = tcy - fcy;
      if (centerDelta <= 8 || to.top < from.top + 8) continue;
      mainGap = Math.max(0, to.top - from.bottom);
      const hOverlap = Math.min(from.right, to.right) - Math.max(from.left, to.left);
      overlap = hOverlap > 6;
      crossGap = overlap ? 0 : Math.min(Math.abs(to.left - from.right), Math.abs(from.left - to.right));
      mainGap = mainGap > 0 ? mainGap : centerDelta * 0.5;
    } else {
      const centerDelta = fcy - tcy;
      if (centerDelta <= 8 || to.bottom > from.bottom - 8) continue;
      mainGap = Math.max(0, from.top - to.bottom);
      const hOverlap = Math.min(from.right, to.right) - Math.max(from.left, to.left);
      overlap = hOverlap > 6;
      crossGap = overlap ? 0 : Math.min(Math.abs(to.left - from.right), Math.abs(from.left - to.right));
      mainGap = mainGap > 0 ? mainGap : centerDelta * 0.5;
    }

    const euclidCenter =
      dir === 'left' || dir === 'right' ? Math.abs(tcy - fcy) : Math.abs(tcx - fcx);

    let score =
      dir === 'up' || dir === 'down'
        ? mainGap * 2.2 + crossGap * 2.8 + euclidCenter * 0.35
        : mainGap * 1.15 + crossGap * 3.8 + euclidCenter * 0.55;

    if (overlap) score *= 0.65;

    // Within a horizontal rail, strongly prefer moving along same rail on left/right
    if (currentGroup && el.dataset.tvGroup === currentGroup && (dir === 'left' || dir === 'right')) {
      score *= 0.25;
    }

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

  if (!activeEl || !scope.contains(activeEl) || !isQuickVisible(activeEl)) {
    return ensureFocus(undefined, true);
  }

  // Deterministic RTL exit: ArrowLeft from sidebar always exits & collapses sidebar into main content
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

  // Only when hitting the rightmost edge of main/keyboard content, ArrowRight enters the sidebar
  if (dir === 'right' && (activeEl.dataset.tvZone === 'main' || activeEl.dataset.tvZone === 'keyboard')) {
    const activeRailEl = scope.querySelector<HTMLElement>(
      '[data-tv-zone="sidebar"][data-tv-active="true"]'
    );
    if (activeRailEl && isQuickVisible(activeRailEl)) {
      setVisualFocus(activeRailEl, false);
      return true;
    }
    const firstSidebar = scope.querySelector<HTMLElement>('[data-tv-zone="sidebar"]');
    if (firstSidebar && isQuickVisible(firstSidebar)) {
      setVisualFocus(firstSidebar, false);
      return true;
    }
  }

  return false;
}

export function activateFocused(): boolean {
  const scope = getActiveScope();
  if (!activeEl || (scope && !scope.contains(activeEl)) || !isQuickVisible(activeEl)) {
    ensureFocus(undefined, false);
    return false;
  }
  const el = activeEl;
  if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'text') {
    el.focus();
    return true;
  }
  el.classList.add('tv-press');
  window.setTimeout(() => el.classList.remove('tv-press'), 110);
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

  // Mark recent remote navigation so stationary mouse cursors never hijack focus
  lastKeyNavTime = performance.now();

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

/**
 * Only allow genuine mouse movement to move focus — NEVER synthetic mouseover events
 * triggered when the page scrolls under a stationary cursor after a remote keypress!
 */
function handlePointerMove(e: MouseEvent): void {
  const dx = Math.abs(e.clientX - lastMouseX);
  const dy = Math.abs(e.clientY - lastMouseY);
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  if (dx < 3 && dy < 3) return;
  if (performance.now() - lastKeyNavTime < 650) return;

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
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    keydownBound = true;
  }
  return () => {};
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
