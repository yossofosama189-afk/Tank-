import React from 'react';
import { GAME_MODES, TANK_SPECS, UI_TEXT } from '../game/i18n';
import {
  AtmosphereId,
  DifficultyId,
  GameModeId,
  GameSettings,
  TankId,
} from '../game/types';

interface TitleScreenModalProps {
  selectedMode: GameModeId;
  onSelectMode: (mode: GameModeId) => void;
  selectedTank: TankId;
  onSelectTank: (tank: TankId) => void;
  unlockedTanks: TankId[];
  credits: number;
  onUnlockTank: (tankId: TankId) => void;
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onStartGame: () => void;
}

export const TitleScreenModal: React.FC<TitleScreenModalProps> = ({
  selectedMode,
  onSelectMode,
  selectedTank,
  onSelectTank,
  unlockedTanks,
  credits,
  onUnlockTank,
  settings,
  onUpdateSettings,
  onStartGame,
}) => {
  const lang = settings.language;
  const t = UI_TEXT[lang];
  const isRtl = lang === 'ar';

  const activeModeSpec =
    GAME_MODES.find((m) => m.id === selectedMode) || GAME_MODES[0];
  const activeTankSpec =
    TANK_SPECS.find((tk) => tk.id === selectedTank) || TANK_SPECS[0];
  const isCurrentTankUnlocked = unlockedTanks.includes(activeTankSpec.id);

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-20 flex flex-col justify-between p-5 md:p-8 pointer-events-none"
      style={{
        background:
          'linear-gradient(90deg, rgba(12,10,9,0.88) 0%, rgba(12,10,9,0.52) 48%, rgba(12,10,9,0.25) 100%)',
      }}
    >
      {/* Top Bar: Custom SVG Emblem Lockup + Bilingual & Credits Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4 pointer-events-auto">
        <div className="flex items-center gap-4">
          {/* Custom Inline SVG Armored Crest Emblem */}
          <svg
            viewBox="0 0 72 72"
            className="w-14 h-14 md:w-16 md:h-16 shrink-0"
            aria-hidden="true"
          >
            <polygon
              points="36,4 66,18 58,56 36,68 14,56 6,18"
              fill="#1c1917"
              stroke="#d97706"
              strokeWidth="2.5"
            />
            <polygon
              points="36,10 59,21 53,52 36,61 19,52 13,21"
              fill="#292524"
              stroke="#78716c"
              strokeWidth="1"
            />
            {/* Tank Silhouette Inside Crest */}
            <rect x="18" y="38" width="36" height="10" rx="3" fill="#a8a29e" />
            <polygon points="23,38 49,38 44,28 26,28" fill="#d97706" />
            <rect x="38" y="30" width="22" height="4" rx="1.5" fill="#f5f5f4" />
            <circle cx="24" cy="43" r="3" fill="#1c1917" />
            <circle cx="36" cy="43" r="3" fill="#1c1917" />
            <circle cx="48" cy="43" r="3" fill="#1c1917" />
          </svg>

          <div>
            <h1 className="font-display text-2xl md:text-4xl font-bold tracking-wider text-stone-100 hud-stroke">
              {t.gameTitle}
            </h1>
            <p className="text-xs md:text-sm text-amber-400/90 font-medium">
              {t.gameSubtitle}
            </p>
          </div>
        </div>

        {/* Right Utility Controls: Credits Readout, Language Toggle, Atmosphere, Audio */}
        <div className="flex items-center gap-2.5 bg-stone-900/95 border border-stone-700/80 px-3.5 py-2 rounded-lg shadow-lg">
          <div className="flex items-center gap-1.5 pe-3 border-e border-stone-700">
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-amber-400" fill="currentColor">
              <polygon points="12,2 15,9 22,9 16.5,14 18.5,21 12,17 5.5,21 7.5,14 2,9 9,9" />
            </svg>
            <span className="text-xs text-stone-400">{t.credits}:</span>
            <span className="font-mono-tabular text-sm font-bold text-amber-400">
              {credits}
            </span>
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ language: lang === 'en' ? 'ar' : 'en' })
            }
            className="px-3 py-1.5 text-xs font-semibold bg-amber-600/20 hover:bg-amber-600/35 text-amber-300 border border-amber-500/40 rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            {lang === 'en' ? 'العربية (AR)' : 'English (EN)'}
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ muted: !settings.muted })
            }
            className="px-2.5 py-1.5 text-xs font-medium bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-600 rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            {settings.muted ? t.soundMuted : t.soundOn}
          </button>
        </div>
      </div>

      {/* Main Content Split: Asymmetric Left Command Panel over Negative Space, Right Side Clear for Live 3D Tank Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 my-auto max-h-[74vh] overflow-y-auto lg:overflow-visible py-2">
        {/* Left Command Panel (6 cols on lg) */}
        <div className="lg:col-span-6 max-w-2xl flex flex-col gap-4 pointer-events-auto bg-stone-950/90 border border-stone-800 p-4 md:p-5 rounded-xl shadow-2xl">
          {/* 1. Mission Mode Selection */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                {t.selectMode}
              </span>
              <span className="text-xs text-amber-400 font-medium">
                {lang === 'ar'
                  ? activeModeSpec.objectiveAr
                  : activeModeSpec.objectiveEn}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {GAME_MODES.map((m) => {
                const active = m.id === selectedMode;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMode(m.id)}
                    className={`p-2.5 rounded-lg text-start border transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-600/25 border-amber-500 text-stone-100'
                        : 'bg-stone-900/90 border-stone-800 text-stone-400 hover:border-stone-600 hover:text-stone-200'
                    }`}
                  >
                    <div className="font-display text-xs md:text-sm font-bold truncate">
                      {lang === 'ar' ? m.titleAr : m.titleEn}
                    </div>
                    <div className="text-[11px] text-stone-400 mt-0.5 font-mono-tabular">
                      {m.timeLimitSec ? `${m.timeLimitSec}s` : t.unlimited}
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-stone-300 mt-2">
              {lang === 'ar' ? activeModeSpec.descAr : activeModeSpec.descEn}
            </p>
          </div>

          {/* 2. Armored Tank Garage Selection & Unlockables */}
          <div className="border-t border-stone-800/90 pt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                {t.selectTank}
              </span>
              <span className="text-xs text-stone-300">
                {lang === 'ar' ? activeTankSpec.roleAr : activeTankSpec.roleEn}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TANK_SPECS.map((tk) => {
                const isSelected = tk.id === selectedTank;
                const isUnlocked = unlockedTanks.includes(tk.id);
                return (
                  <button
                    key={tk.id}
                    type="button"
                    onClick={() => onSelectTank(tk.id)}
                    className={`p-2.5 rounded-lg text-start border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-amber-600/25 border-amber-500 text-stone-100'
                        : 'bg-stone-900/90 border-stone-800 text-stone-400 hover:border-stone-600 hover:text-stone-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 border border-white/20"
                        style={{
                          backgroundColor: `#${tk.primaryColor
                            .toString(16)
                            .padStart(6, '0')}`,
                        }}
                      />
                      <span className="text-[10px] font-mono-tabular text-amber-400">
                        {isUnlocked ? t.unlocked : `${tk.unlockCost} CR`}
                      </span>
                    </div>
                    <div className="font-display text-xs font-bold mt-1.5 truncate">
                      {lang === 'ar' ? tk.nameAr : tk.nameEn}
                    </div>
                    <div className="text-[11px] text-stone-400 mt-0.5 font-mono-tabular">
                      HP {tk.maxHealth} · {Math.round(tk.maxSpeed * 3.2)} km/h
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Difficulty & Atmosphere Row + Primary Start CTA */}
          <div className="border-t border-stone-800/90 pt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {/* Difficulty Selector */}
              <div className="flex items-center gap-1 bg-stone-900 p-1 rounded-lg border border-stone-800">
                {(
                  [
                    ['easy', t.difficultyEasy],
                    ['medium', t.difficultyMedium],
                    ['hard', t.difficultyHard],
                  ] as Array<[DifficultyId, string]>
                ).map(([diffId, label]) => (
                  <button
                    key={diffId}
                    type="button"
                    onClick={() => onUpdateSettings({ difficulty: diffId })}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      settings.difficulty === diffId
                        ? 'bg-amber-600 text-stone-950 font-bold'
                        : 'text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Atmosphere Lighting Selector */}
              <div className="flex items-center gap-1 bg-stone-900 p-1 rounded-lg border border-stone-800">
                {(
                  [
                    ['day', t.atmDay],
                    ['sunset', t.atmSunset],
                    ['night', t.atmNight],
                  ] as Array<[AtmosphereId, string]>
                ).map(([atmId, label]) => (
                  <button
                    key={atmId}
                    type="button"
                    onClick={() => onUpdateSettings({ atmosphere: atmId })}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      settings.atmosphere === atmId
                        ? 'bg-stone-700 text-stone-100 font-semibold'
                        : 'text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Unlock or Deploy Primary CTA */}
            {isCurrentTankUnlocked ? (
              <button
                type="button"
                data-start="true"
                onClick={onStartGame}
                className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-bold text-base md:text-lg rounded-lg shadow-lg transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
              >
                {t.startMission}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={credits < activeTankSpec.unlockCost}
                  onClick={() => onUnlockTank(activeTankSpec.id)}
                  className={`px-4 py-2.5 font-display font-bold text-sm rounded-lg border transition-colors whitespace-nowrap ${
                    credits >= activeTankSpec.unlockCost
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-stone-950 border-emerald-400 cursor-pointer'
                      : 'bg-stone-900 text-stone-500 border-stone-800 cursor-not-allowed'
                  }`}
                >
                  {t.unlockFor} ({activeTankSpec.unlockCost} {t.credits})
                </button>
                <button
                  type="button"
                  data-start="true"
                  onClick={() => {
                    onSelectTank('vanguard');
                    onStartGame();
                  }}
                  className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-bold text-sm rounded-lg cursor-pointer whitespace-nowrap"
                >
                  {t.startMission}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Safe Margin: Single Flat Borderless Control-Hint Line */}
      <div className="text-center md:text-start text-xs text-stone-300/90 font-medium tracking-wide hud-stroke">
        {t.controlsHint}
      </div>
    </div>
  );
};
