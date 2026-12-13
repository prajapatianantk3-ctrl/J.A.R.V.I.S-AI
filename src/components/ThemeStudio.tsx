import { Check, Cpu, Palette, RotateCcw, Save, Sliders, Sparkles, Trash2, User } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  applyJarvisTheme,
  BUILT_IN_THEMES,
  DEFAULT_THEME_ID,
  DEFAULT_VISUALIZATION_SETTINGS,
  loadCustomThemes,
  saveCustomThemes,
} from '../config/themes';
import type { JarvisTheme, VisualizationMode, VisualizationSettings } from '../types/jarvis';

interface ThemeStudioProps {
  activeThemeId: string;
  visualization: VisualizationSettings;
  onSelectTheme: (theme: JarvisTheme) => void;
  onChangeVisualization: (next: VisualizationSettings) => void;
  onSaveThemeConfig?: (theme: JarvisTheme, visualization: VisualizationSettings) => Promise<void>;
}

const COLOR_FIELDS: Array<{ key: keyof JarvisTheme; label: string }> = [
  { key: 'primaryColor', label: 'Primary Color' },
  { key: 'secondaryColor', label: 'Secondary Color' },
  { key: 'backgroundColor', label: 'Background Color' },
  { key: 'accentColor', label: 'Accent Color' },
  { key: 'coreGlowColor', label: 'AI Core Glow' },
  { key: 'buttonColor', label: 'Button Color' },
  { key: 'borderColor', label: 'Border Color' },
  { key: 'textColor', label: 'Text Color' },
];

export const ThemeStudio: React.FC<ThemeStudioProps> = ({
  activeThemeId,
  visualization,
  onSelectTheme,
  onChangeVisualization,
  onSaveThemeConfig,
}) => {
  const [customThemes, setCustomThemes] = useState<JarvisTheme[]>(() => loadCustomThemes());
  const [vizDraft, setVizDraft] = useState<VisualizationSettings>({
    ...DEFAULT_VISUALIZATION_SETTINGS,
    ...visualization,
  });
  const [savingTheme, setSavingTheme] = useState(false);

  useEffect(() => {
    setVizDraft({ ...DEFAULT_VISUALIZATION_SETTINGS, ...visualization });
  }, [visualization]);

  const currentTheme = useMemo(
    () =>
      [...BUILT_IN_THEMES, ...customThemes].find((t) => t.id === activeThemeId) ||
      BUILT_IN_THEMES[0],
    [activeThemeId, customThemes],
  );

  const [draftName, setDraftName] = useState('Custom Command HUD');
  const [draft, setDraft] = useState<JarvisTheme>(() => ({
    ...currentTheme,
    id: `custom-${Date.now()}`,
    name: 'Custom Command HUD',
    isCustom: true,
  }));

  const updateViz = (patch: Partial<VisualizationSettings>) => {
    const next = { ...vizDraft, ...patch };
    setVizDraft(next);
    if (patch.glowIntensity !== undefined) {
      applyJarvisTheme(currentTheme, patch.glowIntensity);
    }
    onChangeVisualization(next);
  };

  const updateDraftColor = (key: keyof JarvisTheme, val: string) => {
    setDraft((prev) => {
      const next = { ...prev, [key]: val };
      applyJarvisTheme(next, vizDraft.glowIntensity);
      return next;
    });
  };

  const handleSaveTheme = async () => {
    setSavingTheme(true);
    try {
      const themeToSave =
        currentTheme.isCustom || draft.id === activeThemeId
          ? {
              ...draft,
              id: draft.id.startsWith('custom-') ? draft.id : `custom-${Date.now()}`,
              name: draftName.trim() || 'Custom Command HUD',
              isCustom: true,
            }
          : currentTheme;

      if (onSaveThemeConfig) {
        await onSaveThemeConfig(themeToSave, vizDraft);
      } else {
        onSelectTheme(themeToSave);
        onChangeVisualization(vizDraft);
      }
    } finally {
      setSavingTheme(false);
    }
  };

  const handleSaveCustomTheme = () => {
    const id = `custom-${Date.now()}`;
    const newTheme: JarvisTheme = {
      ...draft,
      id,
      name: draftName.trim() || `Custom Theme ${customThemes.length + 1}`,
      isCustom: true,
    };
    const nextList = [...customThemes, newTheme];
    setCustomThemes(nextList);
    saveCustomThemes(nextList);
    setDraft(newTheme);
    onSelectTheme(newTheme);
  };

  const handleDeleteCustom = (id: string) => {
    const nextList = customThemes.filter((t) => t.id !== id);
    setCustomThemes(nextList);
    saveCustomThemes(nextList);
    if (activeThemeId === id) {
      onSelectTheme(BUILT_IN_THEMES[0]);
    }
  };

  const handleResetTheme = () => {
    const def = BUILT_IN_THEMES.find((t) => t.id === DEFAULT_THEME_ID) || BUILT_IN_THEMES[0];
    const defViz = { ...DEFAULT_VISUALIZATION_SETTINGS };
    setVizDraft(defViz);
    setDraft({
      ...def,
      id: `custom-${Date.now()}`,
      name: 'Custom Command HUD',
      isCustom: true,
    });
    applyJarvisTheme(def, defViz.glowIntensity);
    onSelectTheme(def);
    onChangeVisualization(defViz);
  };

  return (
    <div className="space-y-6">
      {/* Visualization Mode Switcher: AI Face vs Particle Orb */}
      <div className="p-4 rounded-2xl bg-[#050E24] border hud-border-subtle space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 hud-text-accent" />
            <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
              3D AI VISUALIZATION MODE
            </h3>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Active: {vizDraft.visualizationMode === 'face' ? 'Mode A · AI Face' : 'Mode B · Particle Orb'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              {
                mode: 'face' as VisualizationMode,
                title: 'AI Face Hologram (Mode A)',
                desc: '3D wireframe skull & face with blinking eyes, speech-synced mouth movement, and subtle head motion.',
                icon: User,
              },
              {
                mode: 'orb' as VisualizationMode,
                title: 'AI Particle Orb (Mode B)',
                desc: 'Fluid 3D glowing particle sphere in purple, magenta, electric blue, and synced theme hues.',
                icon: Sparkles,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = vizDraft.visualizationMode === item.mode;
            return (
              <button
                key={item.mode}
                type="button"
                onClick={() => updateViz({ visualizationMode: item.mode })}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  active
                    ? 'bg-white/10 border-cyan-400 shadow-[0_0_20px_-6px_rgba(34,211,238,0.65)]'
                    : 'bg-[#030816] hud-border-subtle hover:border-cyan-400/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
                    <Icon className="h-4 w-4 hud-text-accent" />
                    {item.title}
                  </span>
                  {active && (
                    <span className="px-2 py-0.5 rounded-md hud-btn-primary text-[10px] font-mono font-bold">
                      ACTIVE
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">{item.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5 Preset Themes */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 hud-text-accent" />
            <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
              JARVIS PRESET THEMES ({BUILT_IN_THEMES.length} PRESETS)
            </h3>
          </div>
          <button
            type="button"
            onClick={handleResetTheme}
            className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-300 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Theme</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {BUILT_IN_THEMES.map((theme) => {
            const active = activeThemeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => {
                  onSelectTheme(theme);
                  setDraft({
                    ...theme,
                    id: `custom-${Date.now()}`,
                    name: `${theme.name} Remix`,
                    isCustom: true,
                  });
                }}
                className="text-left p-3.5 rounded-xl border transition-all cursor-pointer relative overflow-hidden"
                style={{
                  backgroundColor: theme.backgroundColor,
                  borderColor: active ? theme.accentColor : `${theme.borderColor}44`,
                  boxShadow: active ? `0 0 22px -4px ${theme.coreGlowColor}77` : 'none',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-xs font-semibold truncate"
                    style={{ color: theme.textColor }}
                  >
                    {theme.name}
                  </span>
                  {active && (
                    <span
                      className="h-5 w-5 rounded-full flex items-center justify-center shrink-0"
                      style={{ backgroundColor: theme.accentColor, color: '#030816' }}
                    >
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex items-center gap-1.5">
                  {[
                    theme.primaryColor,
                    theme.secondaryColor,
                    theme.accentColor,
                    theme.coreGlowColor,
                    theme.buttonColor,
                  ].map((hex, i) => (
                    <span
                      key={i}
                      className="h-3.5 w-6 rounded-sm border border-white/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Animation Controls */}
      <div className="p-4 rounded-2xl bg-[#050E24] border hud-border-subtle space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 hud-text-accent" />
            <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
              3D CORE & ANIMATION CONTROLS
            </h3>
          </div>
          <span className="text-[11px] font-mono text-slate-400">Live Real-Time Preview</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div className="p-2.5 rounded-xl bg-[#030816] border hud-border-subtle space-y-1">
            <div className="flex justify-between font-mono text-slate-300">
              <span>Animation Intensity</span>
              <span className="hud-text-accent">{Math.round(vizDraft.animationIntensity * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.3"
              max="1.75"
              step="0.05"
              value={vizDraft.animationIntensity}
              onChange={(e) => updateViz({ animationIntensity: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div className="p-2.5 rounded-xl bg-[#030816] border hud-border-subtle space-y-1">
            <div className="flex justify-between font-mono text-slate-300">
              <span>Orb Size</span>
              <span className="hud-text-accent">{Math.round(vizDraft.orbSize * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.7"
              max="1.4"
              step="0.05"
              value={vizDraft.orbSize}
              onChange={(e) => updateViz({ orbSize: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div className="p-2.5 rounded-xl bg-[#030816] border hud-border-subtle space-y-1">
            <div className="flex justify-between font-mono text-slate-300">
              <span>Face Size</span>
              <span className="hud-text-accent">{Math.round(vizDraft.faceSize * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.7"
              max="1.4"
              step="0.05"
              value={vizDraft.faceSize}
              onChange={(e) => updateViz({ faceSize: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div className="p-2.5 rounded-xl bg-[#030816] border hud-border-subtle space-y-1">
            <div className="flex justify-between font-mono text-slate-300">
              <span>Animation Speed</span>
              <span className="hud-text-accent">{vizDraft.animationSpeed.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min="0.4"
              max="1.8"
              step="0.05"
              value={vizDraft.animationSpeed}
              onChange={(e) => updateViz({ animationSpeed: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div className="p-2.5 rounded-xl bg-[#030816] border hud-border-subtle space-y-1 sm:col-span-2">
            <div className="flex justify-between font-mono text-slate-300">
              <span>Glow Intensity</span>
              <span className="hud-text-accent">{Math.round(vizDraft.glowIntensity * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.25"
              max="1.5"
              step="0.05"
              value={vizDraft.glowIntensity}
              onChange={(e) => updateViz({ glowIntensity: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>
        </div>
      </div>

      {/* Saved Custom Themes */}
      {customThemes.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="text-xs font-mono font-semibold tracking-widest text-slate-300">
            SAVED CUSTOM THEMES ({customThemes.length})
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {customThemes.map((ct) => {
              const active = activeThemeId === ct.id;
              return (
                <div
                  key={ct.id}
                  className="p-3 rounded-xl border flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: ct.backgroundColor,
                    borderColor: active ? ct.accentColor : `${ct.borderColor}44`,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(ct);
                      setDraftName(ct.name);
                      onSelectTheme(ct);
                    }}
                    className="flex-1 text-left cursor-pointer min-w-0"
                  >
                    <div className="text-xs font-semibold truncate" style={{ color: ct.textColor }}>
                      {ct.name}
                    </div>
                    <div className="flex items-center gap-1 mt-1.5">
                      <span className="h-2.5 w-5 rounded-sm" style={{ backgroundColor: ct.primaryColor }} />
                      <span className="h-2.5 w-5 rounded-sm" style={{ backgroundColor: ct.accentColor }} />
                      <span className="h-2.5 w-5 rounded-sm" style={{ backgroundColor: ct.coreGlowColor }} />
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCustom(ct.id)}
                    aria-label={`Delete ${ct.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Custom Color Picker Builder */}
      <div className="p-4 rounded-2xl bg-[#050E24] border hud-border-subtle space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 hud-text-accent" />
            <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
              CUSTOM COLOR PICKER
            </h3>
          </div>
          <input
            type="text"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            placeholder="Custom Theme Name"
            aria-label="Custom theme name"
            className="px-3 py-1.5 rounded-lg bg-[#030816] border hud-border-subtle text-xs text-white focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {COLOR_FIELDS.map(({ key, label }) => {
            const value = String(draft[key] ?? '#22d3ee');
            return (
              <label
                key={key}
                className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#030816] border hud-border-subtle cursor-pointer"
              >
                <span className="text-[11px] text-slate-300 truncate">{label}</span>
                <input
                  type="color"
                  value={value}
                  onChange={(e) => updateDraftColor(key, e.target.value)}
                  className="h-6 w-8 rounded bg-transparent border-0 cursor-pointer shrink-0"
                />
              </label>
            );
          })}
        </div>

        <div className="p-2.5 rounded-lg bg-[#030816] border hud-border-subtle space-y-1">
          <div className="flex justify-between text-[11px] font-mono text-slate-300">
            <span>Panel Glass Transparency</span>
            <span>{Math.round(draft.panelTransparency * 100)}%</span>
          </div>
          <input
            type="range"
            min="0.5"
            max="0.96"
            step="0.02"
            value={draft.panelTransparency}
            onChange={(e) => {
              const val = Number(e.target.value);
              setDraft((prev) => {
                const next = { ...prev, panelTransparency: val };
                applyJarvisTheme(next, vizDraft.glowIntensity);
                return next;
              });
            }}
            className="w-full accent-cyan-400"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleResetTheme}
            className="px-3.5 py-2 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white cursor-pointer"
          >
            Reset Theme
          </button>
          <button
            type="button"
            onClick={handleSaveCustomTheme}
            className="px-3.5 py-2 rounded-lg border hud-border-subtle text-xs hud-text-accent hover:bg-white/5 cursor-pointer"
          >
            Save as Custom Preset
          </button>
          <button
            type="button"
            onClick={() => void handleSaveTheme()}
            disabled={savingTheme}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg hud-btn-primary text-xs font-semibold cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{savingTheme ? 'Saving...' : 'Save Theme'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
