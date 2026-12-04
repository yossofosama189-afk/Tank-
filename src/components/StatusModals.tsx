import React from 'react';
import { UI_TEXT } from '../game/i18n';
import {
  AtmosphereId,
  CameraModeId,
  DifficultyId,
  GameSettings,
  RunSummary,
} from '../game/types';

interface PauseModalProps {
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  settings,
  onUpdateSettings,
  onResume,
  onRestart,
  onReturnToTitle,
}) => {
  const lang = settings.language;
  const t = UI_TEXT[lang];
  const isRtl = lang === 'ar';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(12, 10, 9, 0.82)' }}
    >
      <div className="w-full max-w-md bg-stone-950 border border-stone-700 rounded-xl p-6 shadow-2xl flex flex-col gap-5">
        <div className="flex items-center justify-between border-b border-stone-800 pb-3">
          <h2 className="font-display text-2xl font-bold text-amber-400">
            {t.pauseTitle}
          </h2>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ language: lang === 'en' ? 'ar' : 'en' })
            }
            className="px-2.5 py-1 text-xs font-semibold bg-stone-800 hover:bg-stone-700 text-amber-300 rounded border border-stone-600 cursor-pointer"
          >
            {lang === 'en' ? 'العربية' : 'English'}
          </button>
        </div>

        {/* Field Settings Section */}
        <div className="flex flex-col gap-3 text-xs">
          {/* Camera View Preset */}
          <div className="flex items-center justify-between">
            <span className="text-stone-300 font-medium">{t.cameraView}</span>
            <div className="flex gap-1 bg-stone-900 p-1 rounded border border-stone-800">
              {(
                [
                  ['chase', t.camChase],
                  ['commander', t.camCommander],
                  ['tactical', t.camTactical],
                ] as Array<[CameraModeId, string]>
              ).map(([cId, label]) => (
                <button
                  key={cId}
                  type="button"
                  onClick={() => onUpdateSettings({ cameraMode: cId })}
                  className={`px-2 py-1 rounded cursor-pointer ${
                    settings.cameraMode === cId
                      ? 'bg-amber-500 text-stone-950 font-bold'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Atmosphere Lighting */}
          <div className="flex items-center justify-between">
            <span className="text-stone-300 font-medium">{t.atmosphere}</span>
            <div className="flex gap-1 bg-stone-900 p-1 rounded border border-stone-800">
              {(
                [
                  ['day', t.atmDay],
                  ['sunset', t.atmSunset],
                  ['night', t.atmNight],
                ] as Array<[AtmosphereId, string]>
              ).map(([aId, label]) => (
                <button
                  key={aId}
                  type="button"
                  onClick={() => onUpdateSettings({ atmosphere: aId })}
                  className={`px-2 py-1 rounded cursor-pointer ${
                    settings.atmosphere === aId
                      ? 'bg-amber-500 text-stone-950 font-bold'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty */}
          <div className="flex items-center justify-between">
            <span className="text-stone-300 font-medium">
              {t.selectDifficulty}
            </span>
            <div className="flex gap-1 bg-stone-900 p-1 rounded border border-stone-800">
              {(
                [
                  ['easy', t.difficultyEasy],
                  ['medium', t.difficultyMedium],
                  ['hard', t.difficultyHard],
                ] as Array<[DifficultyId, string]>
              ).map(([dId, label]) => (
                <button
                  key={dId}
                  type="button"
                  onClick={() => onUpdateSettings({ difficulty: dId })}
                  className={`px-2 py-1 rounded cursor-pointer ${
                    settings.difficulty === dId
                      ? 'bg-amber-500 text-stone-950 font-bold'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Touch Controls Toggle */}
          <div className="flex items-center justify-between">
            <span className="text-stone-300 font-medium">
              {t.touchControls}
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  showTouchControls: !settings.showTouchControls,
                })
              }
              className={`px-3 py-1 rounded border font-semibold cursor-pointer ${
                settings.showTouchControls
                  ? 'bg-emerald-600/30 border-emerald-500 text-emerald-300'
                  : 'bg-stone-900 border-stone-700 text-stone-400'
              }`}
            >
              {settings.showTouchControls ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2.5 pt-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-bold text-base rounded-lg cursor-pointer"
          >
            {t.resume}
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="py-2 bg-stone-800 hover:bg-stone-700 text-stone-200 font-medium text-sm rounded-lg border border-stone-700 cursor-pointer"
            >
              {t.restart}
            </button>
            <button
              type="button"
              onClick={onReturnToTitle}
              className="py-2 bg-stone-900 hover:bg-stone-800 text-stone-300 font-medium text-sm rounded-lg border border-stone-800 cursor-pointer"
            >
              {t.mainMenu}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface OutcomeModalProps {
  summary: RunSummary;
  settings: GameSettings;
  onPlayAgain: () => void;
  onNextMission: () => void;
  onReturnToTitle: () => void;
}

export const OutcomeModal: React.FC<OutcomeModalProps> = ({
  summary,
  settings,
  onPlayAgain,
  onNextMission,
  onReturnToTitle,
}) => {
  const lang = settings.language;
  const t = UI_TEXT[lang];
  const isRtl = lang === 'ar';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(12, 10, 9, 0.85)' }}
    >
      <div className="w-full max-w-md bg-stone-950 border border-stone-700 rounded-xl p-6 shadow-2xl flex flex-col gap-5">
        <div>
          <h2
            className={`font-display text-2xl md:text-3xl font-bold ${
              summary.victory ? 'text-amber-400' : 'text-red-500'
            }`}
          >
            {summary.victory ? t.victoryTitle : t.defeatTitle}
          </h2>
          <p className="text-xs md:text-sm text-stone-300 mt-1">
            {lang === 'ar' ? summary.reasonAr : summary.reasonEn}
          </p>
        </div>

        {/* 3 Tabular-Nums Mastery Stat Tiles */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-stone-900/90 border border-stone-800 p-3 rounded-lg">
            <div className="text-[11px] uppercase text-stone-400">
              {t.score}
            </div>
            <div className="font-mono-tabular font-bold text-xl text-stone-100 mt-0.5">
              {Math.round(summary.score)}
            </div>
          </div>

          <div className="bg-stone-900/90 border border-stone-800 p-3 rounded-lg">
            <div className="text-[11px] uppercase text-stone-400">
              {t.targets} / {t.checkpoints}
            </div>
            <div className="font-mono-tabular font-bold text-xl text-amber-400 mt-0.5">
              {summary.targetsDestroyed} · {summary.checkpointsReached}
            </div>
          </div>

          <div className="bg-stone-900/90 border border-stone-800 p-3 rounded-lg">
            <div className="text-[11px] uppercase text-stone-400">
              +{t.credits}
            </div>
            <div className="font-mono-tabular font-bold text-xl text-emerald-400 mt-0.5">
              +{summary.creditsEarned}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={summary.victory ? onNextMission : onPlayAgain}
            className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-bold text-base rounded-lg cursor-pointer"
          >
            {summary.victory ? t.nextMission : t.playAgain}
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onPlayAgain}
              className="py-2 bg-stone-800 hover:bg-stone-700 text-stone-200 font-medium text-sm rounded-lg border border-stone-700 cursor-pointer"
            >
              {t.playAgain}
            </button>
            <button
              type="button"
              onClick={onReturnToTitle}
              className="py-2 bg-stone-900 hover:bg-stone-800 text-stone-300 font-medium text-sm rounded-lg border border-stone-800 cursor-pointer"
            >
              {t.mainMenu}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
