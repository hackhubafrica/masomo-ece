export type AppTheme =
  | 'light'
  | 'catppuccin-latte'
  | 'solarized-light'
  | 'dark'
  | 'catppuccin-mocha'
  | 'dracula'
  | 'monokai'
  | 'nord'
  | 'gruvbox-dark'
  | 'tokyo-night';

export interface ThemeDefinition {
  id: AppTheme;
  label: string;
  shortLabel: string;
  group: 'light' | 'dark';
  isDark: boolean;
  tagline: string;
  swatches: [string, string, string, string];
}

export const APP_THEMES: ThemeDefinition[] = [
  {
    id: 'light',
    label: 'Crisp Light',
    shortLabel: 'Light',
    group: 'light',
    isDark: false,
    tagline: 'Clean bright workspace',
    swatches: ['#f8fafc', '#ffffff', '#0f172a', '#0284c7'],
  },
  {
    id: 'catppuccin-latte',
    label: 'Catppuccin Latte',
    shortLabel: 'Latte',
    group: 'light',
    isDark: false,
    tagline: 'Warm pastel cream',
    swatches: ['#eff1f5', '#ffffff', '#4c4f69', '#1e66f5'],
  },
  {
    id: 'solarized-light',
    label: 'Solarized Light',
    shortLabel: 'Solarized',
    group: 'light',
    isDark: false,
    tagline: 'Precision warm parchment',
    swatches: ['#fdf6e3', '#eee8d5', '#073642', '#268bd2'],
  },
  {
    id: 'dark',
    label: 'Midnight Slate',
    shortLabel: 'Dark',
    group: 'dark',
    isDark: true,
    tagline: 'Deep obsidian slate',
    swatches: ['#020617', '#0f172a', '#f8fafc', '#38bdf8'],
  },
  {
    id: 'catppuccin-mocha',
    label: 'Catppuccin Mocha',
    shortLabel: 'Mocha',
    group: 'dark',
    isDark: true,
    tagline: 'Cozy pastel dark',
    swatches: ['#11111b', '#1e1e2e', '#cdd6f4', '#89b4fa'],
  },
  {
    id: 'dracula',
    label: 'Dracula',
    shortLabel: 'Dracula',
    group: 'dark',
    isDark: true,
    tagline: 'Violet, cyan & charcoal',
    swatches: ['#1e1f29', '#282a36', '#bd93f9', '#8be9fd'],
  },
  {
    id: 'monokai',
    label: 'Monokai',
    shortLabel: 'Monokai',
    group: 'dark',
    isDark: true,
    tagline: 'Classic olive-charcoal',
    swatches: ['#1e1f1c', '#272822', '#a6e22e', '#66d9ef'],
  },
  {
    id: 'nord',
    label: 'Nord',
    shortLabel: 'Nord',
    group: 'dark',
    isDark: true,
    tagline: 'Arctic polar night',
    swatches: ['#242933', '#2e3440', '#eceff4', '#88c0d0'],
  },
  {
    id: 'gruvbox-dark',
    label: 'Gruvbox Dark',
    shortLabel: 'Gruvbox',
    group: 'dark',
    isDark: true,
    tagline: 'Retro warm earth',
    swatches: ['#1d2021', '#282828', '#ebdbb2', '#fabd2f'],
  },
  {
    id: 'tokyo-night',
    label: 'Tokyo Night',
    shortLabel: 'Tokyo',
    group: 'dark',
    isDark: true,
    tagline: 'Crisp neon indigo',
    swatches: ['#16161e', '#1a1b26', '#c0caf5', '#7aa2f7'],
  },
];

export const APP_THEME_MAP: Record<AppTheme, ThemeDefinition> = Object.fromEntries(
  APP_THEMES.map((t) => [t.id, t])
) as Record<AppTheme, ThemeDefinition>;

export function isValidAppTheme(value: string | null | undefined): value is AppTheme {
  if (!value) return false;
  return Object.prototype.hasOwnProperty.call(APP_THEME_MAP, value);
}

export function isDarkTheme(theme: AppTheme): boolean {
  return APP_THEME_MAP[theme]?.isDark ?? false;
}

export function applyDocumentTheme(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const dark = isDarkTheme(theme);
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
}
