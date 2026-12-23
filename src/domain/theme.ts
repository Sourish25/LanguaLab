export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'langualab:theme:v1';

let memoryFallbackTheme: ThemeMode = 'dark';

export function loadTheme(): ThemeMode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return memoryFallbackTheme;
    }
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'light' ? 'light' : 'dark';
  } catch {
    return memoryFallbackTheme;
  }
}

export function saveTheme(mode: ThemeMode): void {
  memoryFallbackTheme = mode;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage quota or privacy mode errors.
  }
}

export function applyTheme(mode: ThemeMode): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode;
}

export function toggleTheme(mode: ThemeMode): ThemeMode {
  return mode === 'dark' ? 'light' : 'dark';
}
