import { Injectable, signal, effect } from '@angular/core';

export const DEFAULT_THEME = {
  // Typography & Motion
  '--ui-font': 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  '--ui-transition': '150ms ease',

  // Geometry
  '--ui-radius': '0.375rem',
  '--ui-radius-sm': '0.25rem',

  // Base Surfaces & Text
  '--ui-bg': '#ffffff',
  '--ui-fg': '#0f172a',
  '--ui-muted': '#64748b',
  '--ui-border': '#e2e8f0',
  '--ui-input-bg': 'transparent',

  // Brand & Actions
  '--ui-primary': '#0f172a',
  '--ui-primary-fg': '#ffffff',
  '--ui-primary-hover': '#1e293b',
  '--ui-secondary': '#f1f5f9',
  '--ui-secondary-fg': '#0f172a',
  '--ui-secondary-hover': '#e2e8f0',
  '--ui-destructive': '#dc2626',
  '--ui-destructive-fg': '#ffffff',
  '--ui-accent': '#f1f5f9',
  '--ui-accent-fg': '#0f172a',

  // Focus & States
  '--ui-disabled-opacity': '0.5',
  '--ui-ring': '0 0 0 3px rgba(15, 23, 42, 0.15)',
  '--ui-focus-bg': '#e0f2fe',
  '--ui-focus-fg': '#0369a1',
  '--ui-focus-ring': '#0284c7',
} as const;

export type ThemeTokenKey = keyof typeof DEFAULT_THEME;
export type ThemeTokens = Record<ThemeTokenKey, string>;

export const THEME_PRESETS: Record<string, Partial<ThemeTokens>> = {
  Light: DEFAULT_THEME,
  Dark: {
    '--ui-bg': '#09090b',
    '--ui-fg': '#fafafa',
    '--ui-muted': '#a1a1aa',
    '--ui-border': '#27272a',
    '--ui-primary': '#fafafa',
    '--ui-primary-fg': '#18181b',
    '--ui-primary-hover': '#e4e4e7',
    '--ui-secondary': '#27272a',
    '--ui-secondary-fg': '#fafafa',
    '--ui-secondary-hover': '#3f3f46',
    '--ui-accent': '#27272a',
    '--ui-accent-fg': '#fafafa',
    '--ui-focus-bg': '#1e3a8a',
    '--ui-focus-fg': '#93c5fd',
    '--ui-ring': '0 0 0 3px rgba(250, 250, 250, 0.15)',
  },
  'Ocean Blue': {
    '--ui-primary': '#0284c7',
    '--ui-primary-fg': '#ffffff',
    '--ui-primary-hover': '#0369a1',
    '--ui-radius': '0.75rem',
    '--ui-radius-sm': '0.5rem',
  },
};

const STORAGE_KEY = 'app-custom-theme-v1';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly tokens = signal<ThemeTokens>(this.loadInitialTokens());

  constructor() {
    effect(() => {
      const current = this.tokens();
      this.applyToRoot(current);
      this.saveToStorage(current);
    });
  }

  setToken(key: ThemeTokenKey, value: string): void {
    this.tokens.update((prev) => ({ ...prev, [key]: value }));
  }

  applyPreset(name: string): void {
    const preset = THEME_PRESETS[name];
    if (preset) {
      this.tokens.set({ ...DEFAULT_THEME, ...preset });
    }
  }

  reset(): void {
    this.tokens.set({ ...DEFAULT_THEME });
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors (e.g., SSR or restricted mode)
    }
  }

  toCssString(): string {
    const entries = Object.entries(this.tokens())
      .map(([key, value]) => `  ${key}: ${value};`)
      .join('\n');
    return `:root {\n${entries}\n}`;
  }

  private applyToRoot(tokens: ThemeTokens): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    for (const [key, value] of Object.entries(tokens)) {
      root.style.setProperty(key, value);
    }
  }

  private loadInitialTokens(): ThemeTokens {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_THEME };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? { ...DEFAULT_THEME, ...JSON.parse(raw) } : { ...DEFAULT_THEME };
    } catch {
      return { ...DEFAULT_THEME };
    }
  }

  private saveToStorage(tokens: ThemeTokens): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
    } catch {
      // Ignore storage quota/access errors
    }
  }
}