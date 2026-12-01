import {syncAppearanceChrome} from './appearance-chrome';
export const SITE_APPEARANCE_KEY = 'porchday.site-appearance.v1';

// Rotate this curated set with the seasons. Clean remains available year-round.
export const SEASONAL_THEMES = [
  {id: 'christmas', label: 'Christmas', description: 'Evergreen, cranberry and gold'},
  {id: 'hanukkah', label: 'Hanukkah', description: 'Midnight blue, silver and candlelight'},
  {id: 'winter', label: 'Winter', description: 'Snowflakes and frosty blue'},
] as const;
type SeasonalTheme = typeof SEASONAL_THEMES[number]['id'];
const isSeasonalTheme = (value: unknown): value is SeasonalTheme => SEASONAL_THEMES.some(theme => theme.id === value);

export type SiteAppearance = {v: 1; mode: 'clean' | SeasonalTheme};
export type SiteAppearanceSnapshot = {
  preference: SiteAppearance;
  storageAvailable: boolean;
  announcement: string;
};
const original: SiteAppearance = {v: 1, mode: 'clean'};
const initial: SiteAppearanceSnapshot = {
  preference: original,
  storageAvailable: true,
  announcement: '',
};
/** Persist only an allowlisted theme, never SVG or CSS. */
export function parseSiteAppearance(value: string | null): SiteAppearance {
  if (value === null || value.length > 200) return original;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return original;
    const item = parsed as Record<string, unknown>;
    if (item.v !== 1) return original;
    if ((item.mode === 'clean' || isSeasonalTheme(item.mode)) && Object.keys(item).length === 2)
      return {v: 1, mode: item.mode};
  } catch { /* Malformed or old preferences use the Clean theme. */ }
  return original;
}

export function siteAppearanceStyle(preference: SiteAppearance): {color: string; image: string} {
  if (isSeasonalTheme(preference.mode)) return {color: {christmas: '#193c32', hanukkah: '#172d52', winter: '#263e50'}[preference.mode], image: `url("/seasonal-${preference.mode}.svg")`};
  return {color: '#eef1f5', image: 'none'};
}

export interface SiteAppearanceEnvironment {
  read(): string | null;
  write(value: string): void;
  apply(preference: SiteAppearance): void;
  listen(receive: (value: string | null) => void): () => void;
}

/** The store is browser-local and independent of member/profile/vault state. */
export function createSiteAppearanceStore(environment: SiteAppearanceEnvironment) {
  let snapshot = initial, initialized = false, stopListening: (() => void) | undefined;
  const listeners = new Set<() => void>();
  const notify = () => { for (const listener of listeners) listener(); };
  const publish = (preference: SiteAppearance, storageAvailable: boolean, announcement: string) => {
    environment.apply(preference);
    snapshot = {preference, storageAvailable, announcement};
    notify();
  };
  const init = () => {
    if (initialized) return;
    initialized = true;
    let preference = original, available = true;
    try { preference = parseSiteAppearance(environment.read()); } catch { available = false; }
    publish(preference, available, '');
    stopListening = environment.listen(value => {
      publish(parseSiteAppearance(value), true, 'Theme updated in this browser.');
    });
  };
  const choose = (mode: SiteAppearance['mode']) => {
    init();
    const preference: SiteAppearance = {v: 1, mode};
    let available = true;
    try { environment.write(JSON.stringify(preference)); } catch { available = false; }
    const seasonal = SEASONAL_THEMES.find(theme => theme.id === mode);
    const label = `${seasonal?.label ?? 'Clean'} theme.`;
    publish(preference, available, label + (available ? '' : ' This browser could not save the preference.'));
  };
  return {
    init,
    choose,
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initial,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    dispose() { stopListening?.(); stopListening = undefined; initialized = false; listeners.clear(); },
  };
}

export const siteAppearanceStore = createSiteAppearanceStore({
  read: () => window.localStorage.getItem(SITE_APPEARANCE_KEY),
  write: value => window.localStorage.setItem(SITE_APPEARANCE_KEY, value),
  apply(preference) {
    const root = document.documentElement;
    root.dataset.siteBackground = preference.mode;
    root.style.removeProperty('--site-background-color');
    root.style.removeProperty('--site-background-image');
    syncAppearanceChrome();
  },
  listen(receive) {
    const listener = (event: StorageEvent) => {
      if (event.key !== SITE_APPEARANCE_KEY && event.key !== null) return;
      try { if (event.storageArea && event.storageArea !== window.localStorage) return; } catch { return; }
      receive(event.key === null ? null : event.newValue);
    };
    window.addEventListener('storage', listener);
    return () => window.removeEventListener('storage', listener);
  },
});

/** Call synchronously before React's first render; The prepaint script applies
 * the same curated selection before styles load. */
export function initSiteAppearance() { siteAppearanceStore.init(); }
