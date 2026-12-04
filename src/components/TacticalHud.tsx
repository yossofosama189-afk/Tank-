import React, { useEffect, useRef } from 'react';
import { GAME_MODES, UI_TEXT } from '../game/i18n';
import {
  CheckpointEntity,
  GameModeId,
  GameSettings,
  RewardCrateEntity,
  TargetEntity,
} from '../game/types';

export interface LiveHudSnapshot {
  health: number;
  maxHealth: number;
  speedKmh: number;
  reloadRatio: number; // 1 = ready, < 1 = reloading
  score: number;
  targetsDestroyed: number;
  targetGoal: number;
  checkpointsReached: number;
  checkpointGoal: number;
  rewardsCollected: number;
  elapsedSec: number;
  timeLimitSec: number | null;
  tankX: number;
  tankZ: number;
  tankHeading: number;
  turretYaw: number;
  bannerText: string | null;
}

interface TacticalHudProps {
  hud: LiveHudSnapshot;
  modeId: GameModeId;
  settings: GameSettings;
  targetsRef: React.MutableRefObject<TargetEntity[]>;
  checkpointsRef: React.MutableRefObject<CheckpointEntity[]>;
  cratesRef: React.MutableRefObject<RewardCrateEntity[]>;
  onToggleLanguage: () => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onCompleteFreeRoam: () => void;
  onTouchInputChange: (key: string, pressed: boolean) => void;
  onTouchFire: () => void;
}

export const TacticalHud: React.FC<TacticalHudProps> = ({
  hud,
  modeId,
  settings,
  targetsRef,
  checkpointsRef,
  cratesRef,
  onToggleLanguage,
  onCycleCamera,
  onToggleMute,
  onPause,
  onRestart,
  onCompleteFreeRoam,
  onTouchInputChange,
  onTouchFire,
}) => {
  const lang = settings.language;
  const t = UI_TEXT[lang];
  const isRtl = lang === 'ar';
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const modeSpec =
    GAME_MODES.find((m) => m.id === modeId) || GAME_MODES[0];

  // Draw live tactical radar minimap
  useEffect(() => {
    const canvas = radarCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 0.65; // meters to pixels

    ctx.clearRect(0, 0, w, h);

    // Radar background disc
    ctx.fillStyle = 'rgba(12, 10, 9, 0.88)';
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Concentric range rings
    ctx.strokeStyle = 'rgba(168, 162, 158, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.stroke();

    const toRadar = (wx: number, wz: number) => {
      const dx = (wx - hud.tankX) * scale;
      const dz = (wz - hud.tankZ) * scale;
      return {
        rx: cx + Math.max(-cx + 6, Math.min(cx - 6, dx)),
        ry: cy + Math.max(-cy + 6, Math.min(cy - 6, dz)),
      };
    };

    // Waypoints (Gold)
    ctx.fillStyle = '#facc15';
    for (const cp of checkpointsRef.current) {
      if (cp.reached) continue;
      const { rx, ry } = toRadar(cp.x, cp.z);
      ctx.beginPath();
      ctx.arc(rx, ry, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Supply Crates (Green)
    ctx.fillStyle = '#4ade80';
    for (const cr of cratesRef.current) {
      if (cr.collected) continue;
      const { rx, ry } = toRadar(cr.x, cr.z);
      ctx.fillRect(rx - 2.5, ry - 2.5, 5, 5);
    }

    // Targets (Red)
    ctx.fillStyle = '#ef4444';
    for (const tg of targetsRef.current) {
      if (tg.destroyed) continue;
      const { rx, ry } = toRadar(tg.x, tg.z);
      ctx.beginPath();
      ctx.arc(rx, ry, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player Tank & Turret sight cone at center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-hud.turretYaw);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-14, -36);
    ctx.lineTo(14, -36);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-hud.tankHeading);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-3.5, -5, 7, 10);
    ctx.restore();
  }, [
    hud.tankX,
    hud.tankZ,
    hud.tankHeading,
    hud.turretYaw,
    hud.targetsDestroyed,
    hud.checkpointsReached,
    hud.rewardsCollected,
    targetsRef,
    checkpointsRef,
    cratesRef,
  ]);

  const hpPercent = Math.max(
    0,
    Math.min(100, Math.round((hud.health / hud.maxHealth) * 100))
  );

  // 5 Discrete Armor Pips (Full, Damaged, Hollow)
  const totalPips = 5;
  const pipRatio = (hud.health / hud.maxHealth) * totalPips;

  const remainingTime =
    hud.timeLimitSec !== null
      ? Math.max(0, Math.ceil(hud.timeLimitSec - hud.elapsedSec))
      : Math.floor(hud.elapsedSec);

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3.5 md:p-5"
    >
      {/* Low HP Peripheral Warning Vignette */}
      {hpPercent <= 30 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 70px rgba(220, 38, 38, 0.55)',
          }}
        />
      )}

      {/* Center (0,0) Gunner Reticle Crosshair & Fast-Depleting Reload Ring */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
        <svg viewBox="0 0 80 80" className="w-16 h-16">
          <circle
            cx="40"
            cy="40"
            r="24"
            fill="none"
            stroke="rgba(12, 10, 9, 0.65)"
            strokeWidth="3.5"
          />
          <circle
            cx="40"
            cy="40"
            r="24"
            fill="none"
            stroke={hud.reloadRatio >= 1 ? '#f59e0b' : '#38bdf8'}
            strokeWidth="2"
            strokeDasharray={150.8}
            strokeDashoffset={150.8 * (1 - hud.reloadRatio)}
            transform="rotate(-90 40 40)"
          />
          {/* Crosshair ticks */}
          <line x1="40" y1="8" x2="40" y2="20" stroke="#f5f5f4" strokeWidth="1.5" />
          <line x1="40" y1="60" x2="40" y2="72" stroke="#f5f5f4" strokeWidth="1.5" />
          <line x1="8" y1="40" x2="20" y2="40" stroke="#f5f5f4" strokeWidth="1.5" />
          <line x1="60" y1="40" x2="72" y2="40" stroke="#f5f5f4" strokeWidth="1.5" />
          <circle
            cx="40"
            cy="40"
            r="2.2"
            fill={hud.reloadRatio >= 1 ? '#f59e0b' : '#94a3b8'}
          />
        </svg>
      </div>

      {/* Top Row: Left Radar + Mission Telemetry Cluster & Right Utility Square Icon Buttons */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left Cluster: Radar Minimap + Mission Counters */}
        <div className="flex items-center gap-3.5 bg-stone-950/90 border border-stone-700/80 p-2.5 rounded-xl shadow-xl">
          <canvas
            ref={radarCanvasRef}
            width={108}
            height={108}
            className="w-20 h-20 md:w-24 md:h-24 rounded-full shrink-0"
          />

          <div className="flex flex-col gap-1.5 pe-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              {lang === 'ar' ? modeSpec.titleAr : modeSpec.titleEn}
            </div>

            <div className="flex items-center gap-4">
              {/* Score Hero Readout */}
              <div>
                <div className="text-[10px] uppercase tracking-wider text-stone-400">
                  {t.score}
                </div>
                <div className="font-mono-tabular font-bold text-xl md:text-2xl text-stone-100 hud-stroke leading-none">
                  {Math.round(hud.score)}
                </div>
              </div>

              {/* Targets Readout */}
              {hud.targetGoal > 0 && (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-stone-400">
                    {t.targets}
                  </div>
                  <div className="font-mono-tabular font-bold text-xl md:text-2xl text-red-400 hud-stroke leading-none">
                    {hud.targetsDestroyed}/{hud.targetGoal}
                  </div>
                </div>
              )}

              {/* Checkpoints Readout */}
              {hud.checkpointGoal > 0 && (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-stone-400">
                    {t.checkpoints}
                  </div>
                  <div className="font-mono-tabular font-bold text-xl md:text-2xl text-amber-400 hud-stroke leading-none">
                    {hud.checkpointsReached}/{hud.checkpointGoal}
                  </div>
                </div>
              )}

              {/* Timer Readout */}
              <div>
                <div className="text-[10px] uppercase tracking-wider text-stone-400">
                  {t.timer}
                </div>
                <div className="font-mono-tabular font-bold text-xl md:text-2xl text-sky-300 hud-stroke leading-none">
                  {remainingTime}s
                </div>
              </div>
            </div>

            <div className="text-xs text-stone-300 truncate max-w-[260px] md:max-w-[360px]">
              {lang === 'ar' ? modeSpec.objectiveAr : modeSpec.objectiveEn}
            </div>
          </div>
        </div>

        {/* Center Notification Banner (Target Hit / Waypoint Secured) */}
        {hud.bannerText && (
          <div className="hidden md:flex items-center px-4 py-2 bg-stone-950/95 border border-amber-500/70 rounded-lg text-amber-300 font-display font-bold text-sm shadow-lg">
            {hud.bannerText}
          </div>
        )}

        {/* Top-Right Utility Controls (tabIndex={-1} & blur on click) */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Switch Language"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleLanguage();
            }}
            className="h-10 px-3 bg-stone-950/90 hover:bg-stone-800 border border-stone-700 rounded-lg text-xs font-bold text-amber-400 transition-colors cursor-pointer"
          >
            {lang === 'en' ? 'AR' : 'EN'}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={`${t.cameraView} [C]`}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            className="h-10 px-3 bg-stone-950/90 hover:bg-stone-800 border border-stone-700 rounded-lg text-xs font-semibold text-stone-200 transition-colors cursor-pointer"
          >
            {t.camBtn} [C]
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Mute Audio [M]"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-10 h-10 flex items-center justify-center bg-stone-950/90 hover:bg-stone-800 border border-stone-700 rounded-lg text-stone-200 transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" />
              {!settings.muted ? (
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
              ) : (
                <line x1="22" y1="9" x2="16" y2="15" stroke="#ef4444" strokeWidth="2.5" />
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={`${t.restart} [R]`}
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="w-10 h-10 flex items-center justify-center bg-stone-950/90 hover:bg-stone-800 border border-stone-700 rounded-lg text-stone-200 transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={`${t.pauseTitle} [P]`}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-10 h-10 flex items-center justify-center bg-stone-950/90 hover:bg-stone-800 border border-stone-700 rounded-lg text-amber-400 transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom Area: Mobile Touch Pads (when active) + Compact Armored Status Dock */}
      <div className="flex flex-col gap-3">
        {/* On-Screen Touch Controls for Mobile / Tablet */}
        {settings.showTouchControls && (
          <div className="flex items-end justify-between px-2 pointer-events-auto">
            {/* Left Drive D-Pad */}
            <div className="grid grid-cols-3 gap-1.5 w-36 h-36">
              <div />
              <button
                type="button"
                aria-label="Drive Forward"
                onPointerDown={() => onTouchInputChange('KeyW', true)}
                onPointerUp={() => onTouchInputChange('KeyW', false)}
                onPointerLeave={() => onTouchInputChange('KeyW', false)}
                className="bg-stone-900/90 active:bg-amber-500 active:text-stone-950 border border-stone-600 rounded-lg font-bold text-sm flex items-center justify-center"
              >
                W
              </button>
              <div />
              <button
                type="button"
                aria-label="Turn Left"
                onPointerDown={() => onTouchInputChange('KeyA', true)}
                onPointerUp={() => onTouchInputChange('KeyA', false)}
                onPointerLeave={() => onTouchInputChange('KeyA', false)}
                className="bg-stone-900/90 active:bg-amber-500 active:text-stone-950 border border-stone-600 rounded-lg font-bold text-sm flex items-center justify-center"
              >
                A
              </button>
              <button
                type="button"
                aria-label="Reverse"
                onPointerDown={() => onTouchInputChange('KeyS', true)}
                onPointerUp={() => onTouchInputChange('KeyS', false)}
                onPointerLeave={() => onTouchInputChange('KeyS', false)}
                className="bg-stone-900/90 active:bg-amber-500 active:text-stone-950 border border-stone-600 rounded-lg font-bold text-sm flex items-center justify-center"
              >
                S
              </button>
              <button
                type="button"
                aria-label="Turn Right"
                onPointerDown={() => onTouchInputChange('KeyD', true)}
                onPointerUp={() => onTouchInputChange('KeyD', false)}
                onPointerLeave={() => onTouchInputChange('KeyD', false)}
                className="bg-stone-900/90 active:bg-amber-500 active:text-stone-950 border border-stone-600 rounded-lg font-bold text-sm flex items-center justify-center"
              >
                D
              </button>
            </div>

            {/* Right Turret Aim & Fire Pad */}
            <div className="flex items-center gap-2.5">
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  aria-label="Turret Left"
                  onPointerDown={() => onTouchInputChange('ArrowLeft', true)}
                  onPointerUp={() => onTouchInputChange('ArrowLeft', false)}
                  onPointerLeave={() => onTouchInputChange('ArrowLeft', false)}
                  className="w-12 h-12 bg-stone-900/90 active:bg-amber-500 border border-stone-600 rounded-lg font-bold text-xs"
                >
                  ◀
                </button>
                <button
                  type="button"
                  aria-label="Turret Right"
                  onPointerDown={() => onTouchInputChange('ArrowRight', true)}
                  onPointerUp={() => onTouchInputChange('ArrowRight', false)}
                  onPointerLeave={() => onTouchInputChange('ArrowRight', false)}
                  className="w-12 h-12 bg-stone-900/90 active:bg-amber-500 border border-stone-600 rounded-lg font-bold text-xs"
                >
                  ▶
                </button>
              </div>

              <button
                type="button"
                aria-label="Fire Cannon"
                onPointerDown={onTouchFire}
                className="w-20 h-20 rounded-full bg-amber-600 active:bg-amber-400 border-2 border-amber-300 text-stone-950 font-display font-bold text-base shadow-xl"
              >
                {t.fireBtn}
              </button>
            </div>
          </div>
        )}

        {/* Bottom-Center Compact Armored Telemetry Strip */}
        <div className="mx-auto flex flex-wrap items-center justify-center gap-5 bg-stone-950/92 border border-stone-700/80 px-5 py-2.5 rounded-xl shadow-2xl pointer-events-auto">
          {/* 1. Discrete Armor HP Pips (Full, Damaged/Cracked, Empty Hollow Socket) */}
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              {t.armor}
            </span>
            <div className="flex items-center gap-1">
              {Array.from({ length: totalPips }).map((_, i) => {
                const isFull = pipRatio >= i + 0.75;
                const isCracked = !isFull && pipRatio > i + 0.15;
                return (
                  <svg
                    key={i}
                    viewBox="0 0 20 20"
                    className="w-5 h-5"
                    aria-hidden="true"
                  >
                    <polygon
                      points="10,2 18,6 16,16 10,19 4,16 2,6"
                      fill={
                        isFull
                          ? '#22c55e'
                          : isCracked
                            ? '#f59e0b'
                            : 'rgba(28, 25, 23, 0.8)'
                      }
                      stroke="#1c1917"
                      strokeWidth="1.5"
                    />
                    {isCracked && (
                      <polyline
                        points="7,5 11,10 8,15"
                        fill="none"
                        stroke="#1c1917"
                        strokeWidth="1.8"
                      />
                    )}
                  </svg>
                );
              })}
            </div>
            <span className="font-mono-tabular font-bold text-sm text-stone-100">
              {Math.round(hud.health)}
            </span>
          </div>

          <div className="h-5 w-px bg-stone-800" />

          {/* 2. Cannon Shell Status */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              {t.reload}
            </span>
            <span
              className={`font-mono-tabular text-xs font-bold px-2 py-0.5 rounded ${
                hud.reloadRatio >= 1
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                  : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
              }`}
            >
              {hud.reloadRatio >= 1 ? t.ready : t.reloading}
            </span>
          </div>

          <div className="h-5 w-px bg-stone-800" />

          {/* 3. Speedometer Readout */}
          <div className="flex items-baseline gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              {t.speed}
            </span>
            <span className="font-mono-tabular font-bold text-lg text-stone-100">
              {Math.round(hud.speedKmh)}
            </span>
            <span className="text-[10px] text-stone-400">km/h</span>
          </div>

          {/* Free Roam Extract Button */}
          {modeId === 'free_roam' && (
            <>
              <div className="h-5 w-px bg-stone-800" />
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCompleteFreeRoam();
                }}
                className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-bold text-xs rounded transition-colors cursor-pointer"
              >
                {t.freeRoamCompleteBtn}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
