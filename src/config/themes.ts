import type { JarvisTheme, VisualizationSettings } from '../types/jarvis';

export const BUILT_IN_THEMES: JarvisTheme[] = [
  {
    id: 'classic-blue',
    name: 'Classic Blue',
    primaryColor: '#0EA5E9',
    secondaryColor: '#38BDF8',
    backgroundColor: '#030816',
    accentColor: '#22D3EE',
    coreGlowColor: '#0EA5E9',
    buttonColor: '#0EA5E9',
    borderColor: '#22D3EE',
    textColor: '#E2E8F0',
    panelTransparency: 0.85,
    glowIntensity: 1.0,
  },
  {
    id: 'cyan-holographic',
    name: 'Cyan Holographic',
    primaryColor: '#06B6D4',
    secondaryColor: '#67E8F9',
    backgroundColor: '#020B18',
    accentColor: '#22D3EE',
    coreGlowColor: '#22D3EE',
    buttonColor: '#22D3EE',
    borderColor: '#67E8F9',
    textColor: '#ECFEFF',
    panelTransparency: 0.78,
    glowIntensity: 1.22,
  },
  {
    id: 'purple-neural',
    name: 'Purple Neural',
    primaryColor: '#A855F7',
    secondaryColor: '#C084FC',
    backgroundColor: '#0A0418',
    accentColor: '#E879F9',
    coreGlowColor: '#A855F7',
    buttonColor: '#A855F7',
    borderColor: '#C084FC',
    textColor: '#F3E8FF',
    panelTransparency: 0.84,
    glowIntensity: 1.12,
  },
  {
    id: 'red-command',
    name: 'Red Command',
    primaryColor: '#EF4444',
    secondaryColor: '#F97316',
    backgroundColor: '#120408',
    accentColor: '#FB7185',
    coreGlowColor: '#EF4444',
    buttonColor: '#EF4444',
    borderColor: '#F87171',
    textColor: '#FFF1F2',
    panelTransparency: 0.86,
    glowIntensity: 1.08,
  },
  {
    id: 'green-matrix',
    name: 'Green Matrix',
    primaryColor: '#10B981',
    secondaryColor: '#34D399',
    backgroundColor: '#02120C',
    accentColor: '#2DD4BF',
    coreGlowColor: '#10B981',
    buttonColor: '#10B981',
    borderColor: '#34D399',
    textColor: '#ECFDF5',
    panelTransparency: 0.84,
    glowIntensity: 1.05,
  },
];

export const DEFAULT_THEME_ID = 'classic-blue';

export const DEFAULT_VISUALIZATION_SETTINGS: VisualizationSettings = {
  visualizationMode: 'face',
  animationIntensity: 1.0,
  orbSize: 1.0,
  faceSize: 1.0,
  animationSpeed: 1.0,
  glowIntensity: 1.0,
};

const LEGACY_THEME_MAP: Record<string, string> = {
  'jarvis-blue-classic': 'classic-blue',
  'jarvis-cyan-holographic': 'cyan-holographic',
  'jarvis-purple-intelligence': 'purple-neural',
  'jarvis-red-command': 'red-command',
  'jarvis-emerald-interface': 'green-matrix',
  'jarvis-midnight-blue': 'classic-blue',
  'jarvis-dark-black': 'classic-blue',
};

const CUSTOM_THEMES_STORAGE_KEY = 'jarvis_custom_themes_v1';

export function resolveThemeById(themeId: string | undefined, extra: JarvisTheme[] = []): JarvisTheme {
  const mappedId = (themeId && LEGACY_THEME_MAP[themeId]) || themeId || DEFAULT_THEME_ID;
  const all = [...BUILT_IN_THEMES, ...extra];
  return all.find((t) => t.id === mappedId) || BUILT_IN_THEMES[0];
}

export function loadCustomThemes(): JarvisTheme[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_THEMES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as JarvisTheme[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomThemes(themes: JarvisTheme[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_THEMES_STORAGE_KEY, JSON.stringify(themes));
  } catch {
    // Ignore storage quota errors
  }
}

export function hexToRgbString(hex: string): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return '34, 211, 238';
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `${r}, ${g}, ${b}`;
}

export function applyJarvisTheme(theme: JarvisTheme, glowOverride?: number): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--j-bg', theme.backgroundColor);
  root.style.setProperty('--j-primary', theme.primaryColor);
  root.style.setProperty('--j-primary-rgb', hexToRgbString(theme.primaryColor));
  root.style.setProperty('--j-secondary', theme.secondaryColor);
  root.style.setProperty('--j-secondary-rgb', hexToRgbString(theme.secondaryColor));
  root.style.setProperty('--j-accent', theme.accentColor);
  root.style.setProperty('--j-accent-rgb', hexToRgbString(theme.accentColor));
  root.style.setProperty('--j-core-glow', theme.coreGlowColor);
  root.style.setProperty('--j-core-glow-rgb', hexToRgbString(theme.coreGlowColor));
  root.style.setProperty('--j-button', theme.buttonColor);
  root.style.setProperty('--j-button-rgb', hexToRgbString(theme.buttonColor));
  root.style.setProperty('--j-border-rgb', hexToRgbString(theme.borderColor));
  root.style.setProperty('--j-text', theme.textColor);
  root.style.setProperty('--j-panel-rgb', hexToRgbString(theme.backgroundColor));
  root.style.setProperty('--j-panel-alpha', String(theme.panelTransparency));
  root.style.setProperty('--j-glow-intensity', String(glowOverride ?? theme.glowIntensity));
}
