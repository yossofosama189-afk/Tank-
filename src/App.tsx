import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PauseModal, OutcomeModal } from './components/StatusModals';
import { LiveHudSnapshot, TacticalHud } from './components/TacticalHud';
import { TitleScreenModal } from './components/TitleScreenModal';
import { soundEngine } from './game/audio';
import { GAME_MODES, TANK_SPECS, UI_TEXT } from './game/i18n';
import { MissionEntities3DManager } from './game/missionEntities3D';
import {
  attemptUnlockTank,
  calculateMissionReward,
  checkPickupsAndWaypoints,
  checkSphereHit,
  createInitialTankState,
  evaluateMissionOutcome,
  normalizeAngle,
  stepProjectile,
  stepTankPhysics,
  stepTargetsAI,
} from './game/rules';
import {
  TankMeshRig,
  buildCompositeTankMesh,
  syncTankRigToState,
} from './game/tankModel';
import { getTerrainHeight } from './game/terrainMath';
import {
  CameraModeId,
  CheckpointEntity,
  GameModeId,
  GameSettings,
  GameState,
  ObstacleEntity,
  ProjectileState,
  RewardCrateEntity,
  RunSummary,
  TankId,
  TankPhysicsState,
  TargetEntity,
} from './game/types';
import {
  WorldSceneObjects,
  applyAtmospherePreset,
  buildOpenWorldEnvironment,
  createMissionEntities,
} from './game/worldBuilder';

// Pre-allocated scratch math helpers outside the render loop (Zero GC)
const _camTargetPos = new THREE.Vector3();
const _camLookAtPos = new THREE.Vector3();
const _smoothedCamPos = new THREE.Vector3(0, 12, 55);
const _smoothedLookAt = new THREE.Vector3(0, 2, 35);

export default function App() {
  const isAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [gameState, setGameState] = useState<GameState>(
    isAutostart ? 'playing' : 'title'
  );
  const [selectedMode, setSelectedMode] = useState<GameModeId>('training');
  const [selectedTank, setSelectedTank] = useState<TankId>('vanguard');
  const [unlockedTanks, setUnlockedTanks] = useState<TankId[]>(['vanguard']);
  const [credits, setCredits] = useState<number>(300);
  const [bestScore, setBestScore] = useState<number>(0);

  const [settings, setSettings] = useState<GameSettings>(() => ({
    language: 'en',
    difficulty: 'medium',
    atmosphere: 'day',
    cameraMode: 'chase',
    muted: false,
    mouseSensitivity: 1.0,
    showTouchControls:
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || window.innerWidth < 820),
  }));

  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);

  const [hudSnapshot, setHudSnapshot] = useState<LiveHudSnapshot>({
    health: 100,
    maxHealth: 100,
    speedKmh: 0,
    reloadRatio: 1,
    score: 0,
    targetsDestroyed: 0,
    targetGoal: 6,
    checkpointsReached: 0,
    checkpointGoal: 4,
    rewardsCollected: 0,
    elapsedSec: 0,
    timeLimitSec: null,
    tankX: 0,
    tankZ: 45,
    tankHeading: 0,
    turretYaw: 0,
    bannerText: null,
  });

  // Refs for decoupled 60fps simulation
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const gameStateRef = useRef<GameState>(gameState);
  const selectedModeRef = useRef<GameModeId>(selectedMode);
  const selectedTankRef = useRef<TankId>(selectedTank);
  const settingsRef = useRef<GameSettings>(settings);
  const creditsRef = useRef<number>(credits);
  const bestScoreRef = useRef<number>(bestScore);

  const tankStateRef = useRef<TankPhysicsState>(
    createInitialTankState(TANK_SPECS[0], GAME_MODES[0].spawnPos)
  );
  const targetsRef = useRef<TargetEntity[]>([]);
  const checkpointsRef = useRef<CheckpointEntity[]>([]);
  const cratesRef = useRef<RewardCrateEntity[]>([]);
  const extraObstaclesRef = useRef<ObstacleEntity[]>([]);
  const projectilesRef = useRef<ProjectileState[]>(
    Array.from({ length: 28 }, (_, idx) => ({
      id: idx,
      x: 0,
      y: -100,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      damage: 50,
      isPlayer: true,
      age: 0,
      active: false,
    }))
  );

  // Input hub refs
  const keysHeldRef = useRef<Set<string>>(new Set());
  const fireRequestedRef = useRef<boolean>(false);
  const aimYawOffsetRef = useRef<number>(0);
  const aimPitchTargetRef = useRef<number>(0.08);
  const bannerTimerRef = useRef<number>(0);
  const bannerTextRef = useRef<string | null>(null);

  // Run counters
  const scoreRef = useRef<number>(0);
  const targetsDestroyedRef = useRef<number>(0);
  const checkpointsReachedRef = useRef<number>(0);
  const rewardsCollectedRef = useRef<number>(0);
  const crateCreditsEarnedRef = useRef<number>(0);
  const elapsedSecRef = useRef<number>(0);
  const hitstopTimerRef = useRef<number>(0);
  const cameraTraumaRef = useRef<number>(0);
  const muzzleFlashTimerRef = useRef<number>(0);

  // Three.js scene object refs for switching tanks/modes without recreating WebGLRenderer
  const sceneRef = useRef<THREE.Scene | null>(null);
  const worldObjectsRef = useRef<WorldSceneObjects | null>(null);
  const tankRigRef = useRef<TankMeshRig | null>(null);
  const mission3DRef = useRef<MissionEntities3DManager | null>(null);
  const maxAnisotropyRef = useRef<number>(4);

  // Mirror gameState to document.body.dataset.state immediately
  useEffect(() => {
    gameStateRef.current = gameState;
    document.body.dataset.state = gameState;
    if (gameState !== 'playing') {
      soundEngine.stopEngineLoop();
    }
  }, [gameState]);

  useEffect(() => {
    selectedModeRef.current = selectedMode;
  }, [selectedMode]);

  useEffect(() => {
    selectedTankRef.current = selectedTank;
  }, [selectedTank]);

  useEffect(() => {
    settingsRef.current = settings;
    soundEngine.setMuted(settings.muted);
    if (
      sceneRef.current &&
      worldObjectsRef.current
    ) {
      applyAtmospherePreset(
        sceneRef.current,
        worldObjectsRef.current.sunLight,
        worldObjectsRef.current.hemiLight,
        settings.atmosphere
      );
    }
  }, [settings]);

  useEffect(() => {
    creditsRef.current = credits;
  }, [credits]);

  useEffect(() => {
    bestScoreRef.current = bestScore;
  }, [bestScore]);

  // Rebuild player tank 3D rig when selectedTank changes
  const rebuildPlayerTankMesh = useCallback((tankId: TankId) => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (tankRigRef.current) {
      scene.remove(tankRigRef.current.rootGroup);
    }
    const spec =
      TANK_SPECS.find((t) => t.id === tankId) || TANK_SPECS[0];
    const rig = buildCompositeTankMesh(spec, maxAnisotropyRef.current);
    scene.add(rig.rootGroup);
    tankRigRef.current = rig;
    syncTankRigToState(rig, tankStateRef.current, 0);
  }, []);

  // Initialize / Reset a mission run
  const initMissionRun = useCallback(
    (modeId: GameModeId, tankId: TankId) => {
      const modeSpec =
        GAME_MODES.find((m) => m.id === modeId) || GAME_MODES[0];
      const tankSpec =
        TANK_SPECS.find((t) => t.id === tankId) || TANK_SPECS[0];

      tankStateRef.current = createInitialTankState(
        tankSpec,
        modeSpec.spawnPos
      );
      aimYawOffsetRef.current = 0;
      aimPitchTargetRef.current = 0.09;

      const entities = createMissionEntities(modeId);
      targetsRef.current = entities.targets;
      checkpointsRef.current = entities.checkpoints;
      cratesRef.current = entities.crates;
      extraObstaclesRef.current = entities.extraObstacles;

      for (const p of projectilesRef.current) {
        p.active = false;
      }

      scoreRef.current = 0;
      targetsDestroyedRef.current = 0;
      checkpointsReachedRef.current = 0;
      rewardsCollectedRef.current = 0;
      crateCreditsEarnedRef.current = 0;
      elapsedSecRef.current = 0;
      hitstopTimerRef.current = 0;
      cameraTraumaRef.current = 0;
      muzzleFlashTimerRef.current = 0;
      bannerTextRef.current = null;
      bannerTimerRef.current = 0;

      rebuildPlayerTankMesh(tankId);
      if (mission3DRef.current) {
        mission3DRef.current.rebuildMissionMeshes(
          entities.targets,
          entities.checkpoints,
          entities.crates,
          entities.extraObstacles
        );
      }

      setHudSnapshot({
        health: tankSpec.maxHealth,
        maxHealth: tankSpec.maxHealth,
        speedKmh: 0,
        reloadRatio: 1,
        score: 0,
        targetsDestroyed: 0,
        targetGoal: modeSpec.targetGoal,
        checkpointsReached: 0,
        checkpointGoal: modeSpec.checkpointGoal,
        rewardsCollected: 0,
        elapsedSec: 0,
        timeLimitSec: modeSpec.timeLimitSec,
        tankX: modeSpec.spawnPos.x,
        tankZ: modeSpec.spawnPos.z,
        tankHeading: modeSpec.spawnPos.heading,
        turretYaw: modeSpec.spawnPos.heading,
        bannerText: null,
      });
    },
    [rebuildPlayerTankMesh]
  );

  // Trigger Start Game (Title -> Playing)
  const handleStartGame = useCallback(
    (overrideMode?: GameModeId) => {
      const mId = overrideMode || selectedModeRef.current;
      const tId = selectedTankRef.current;
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      keysHeldRef.current.clear();
      fireRequestedRef.current = false;
      initMissionRun(mId, tId);
      document.body.dataset.state = 'playing';
      gameStateRef.current = 'playing';
      setRunSummary(null);
      setGameState('playing');
    },
    [initMissionRun]
  );

  // Complete or End Mission (Victory / Defeat)
  const triggerMissionEnd = useCallback(
    (victory: boolean, reasonEn: string, reasonAr: string) => {
      if (gameStateRef.current === 'gameover') return;
      const modeSpec =
        GAME_MODES.find((m) => m.id === selectedModeRef.current) ||
        GAME_MODES[0];

      const earned = calculateMissionReward({
        victory,
        difficulty: settingsRef.current.difficulty,
        score: scoreRef.current,
        targetsDestroyed: targetsDestroyedRef.current,
        checkpointsReached: checkpointsReachedRef.current,
        crateCredits: crateCreditsEarnedRef.current,
      });

      const finalScore = scoreRef.current + (victory ? 300 : 0);
      const newBest = Math.max(bestScoreRef.current, finalScore);
      setBestScore(newBest);
      setCredits((prev) => prev + earned);

      if (victory) {
        soundEngine.playVictory();
      } else {
        soundEngine.playDefeat();
      }

      const summary: RunSummary = {
        victory,
        modeId: modeSpec.id,
        score: finalScore,
        bestScore: newBest,
        targetsDestroyed: targetsDestroyedRef.current,
        targetGoal: modeSpec.targetGoal,
        checkpointsReached: checkpointsReachedRef.current,
        checkpointGoal: modeSpec.checkpointGoal,
        rewardsCollected: rewardsCollectedRef.current,
        elapsedSec: elapsedSecRef.current,
        creditsEarned: earned,
        reasonEn,
        reasonAr,
      };

      keysHeldRef.current.clear();
      document.body.dataset.state = 'gameover';
      gameStateRef.current = 'gameover';
      setRunSummary(summary);
      setGameState('gameover');
    },
    []
  );

  // Main WebGL initialization & simulation loop (mounted once)
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    // 1. Software-WebGL probe
    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy() || 1;
    maxAnisotropyRef.current = maxAniso;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Studio RoomEnvironment reflection map on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04
    ).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.2,
      360
    );
    camera.position.set(0, 10, 56);

    // Build Open World Terrain, Trees, Rocks, Radar Tower, and Buildings
    const worldObjects = buildOpenWorldEnvironment(
      scene,
      maxAniso,
      isSoftwareGl
    );
    worldObjectsRef.current = worldObjects;
    applyAtmospherePreset(
      scene,
      worldObjects.sunLight,
      worldObjects.hemiLight,
      settingsRef.current.atmosphere
    );

    const mission3D = new MissionEntities3DManager(scene);
    mission3DRef.current = mission3D;

    initMissionRun(selectedModeRef.current, selectedTankRef.current);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Fire player shell helper
    const firePlayerCannon = () => {
      const tState = tankStateRef.current;
      const spec =
        TANK_SPECS.find((t) => t.id === selectedTankRef.current) ||
        TANK_SPECS[0];
      if (tState.reloadTimer > 0) return;

      tState.reloadTimer = spec.reloadTime;
      tState.recoilOffset = 0.55;
      muzzleFlashTimerRef.current = 0.09;
      cameraTraumaRef.current = Math.min(1, cameraTraumaRef.current + 0.36);

      soundEngine.playCannonShot(0.95 + Math.random() * 0.1);

      // Compute muzzle world position and direction
      const forwardX = -Math.sin(tState.turretYaw);
      const forwardZ = -Math.cos(tState.turretYaw);
      const cosPitch = Math.cos(tState.cannonPitch);
      const sinPitch = Math.sin(tState.cannonPitch);

      const muzzleX = tState.x + forwardX * 3.8;
      const muzzleY = tState.y + 1.65 + sinPitch * 2.8;
      const muzzleZ = tState.z + forwardZ * 3.8;

      // Spawn projectile from pool
      const proj = projectilesRef.current.find((p) => !p.active);
      if (proj) {
        proj.active = true;
        proj.isPlayer = true;
        proj.age = 0;
        proj.x = muzzleX;
        proj.y = muzzleY;
        proj.z = muzzleZ;
        proj.vx = forwardX * cosPitch * spec.shellSpeed;
        proj.vy = sinPitch * spec.shellSpeed + 2.5;
        proj.vz = forwardZ * cosPitch * spec.shellSpeed;
        proj.damage = spec.shellDamage;
      }

      mission3D.spawnParticleBurst(muzzleX, muzzleY, muzzleZ, 8, 0xfef08a, 0.8);
    };

    // Simulation & Animation Loop
    const clock = new THREE.Clock();
    let frameId = 0;
    let hudSyncAccumulator = 0;
    let titleOrbitAngle = 0.45;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      const rawDt = clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const state = gameStateRef.current;
      const tState = tankStateRef.current;
      const spec =
        TANK_SPECS.find((t) => t.id === selectedTankRef.current) ||
        TANK_SPECS[0];
      const modeSpec =
        GAME_MODES.find((m) => m.id === selectedModeRef.current) ||
        GAME_MODES[0];

      if (state === 'title') {
        // Live World Camera Tour / Hero Tank Showcase on Title Screen
        titleOrbitAngle += dt * 0.25;
        tState.turretYaw = Math.sin(titleOrbitAngle * 1.4) * 0.55;
        tState.cannonPitch = 0.12 + Math.sin(titleOrbitAngle * 2) * 0.05;

        if (tankRigRef.current) {
          syncTankRigToState(tankRigRef.current, tState, 0);
        }

        // Position camera so the tank is framed cleanly in the unobstructed right half of the screen
        const isRtl = settingsRef.current.language === 'ar';
        const sideOffset = isRtl ? 3.2 : -3.2;
        const camX = tState.x - 4.8 + Math.sin(titleOrbitAngle) * 1.6;
        const camZ = tState.z + 6.4 + Math.cos(titleOrbitAngle) * 1.2;
        const camY = getTerrainHeight(camX, camZ) + 2.6;

        camera.position.set(camX, camY, camZ);
        camera.lookAt(tState.x + sideOffset, tState.y + 1.15, tState.z - 1.5);
      } else if (state === 'playing') {
        // Decrement real-time timers (hitstop, muzzle flash, camera shake, banner)
        if (muzzleFlashTimerRef.current > 0) {
          muzzleFlashTimerRef.current = Math.max(
            0,
            muzzleFlashTimerRef.current - dt
          );
        }
        if (cameraTraumaRef.current > 0) {
          cameraTraumaRef.current = Math.max(
            0,
            cameraTraumaRef.current - dt * 1.4
          );
        }
        if (bannerTimerRef.current > 0) {
          bannerTimerRef.current -= dt;
          if (bannerTimerRef.current <= 0) {
            bannerTextRef.current = null;
          }
        }

        if (hitstopTimerRef.current > 0) {
          hitstopTimerRef.current = Math.max(0, hitstopTimerRef.current - dt);
        } else {
          // Advance gameplay simulation
          elapsedSecRef.current += dt;

          const keys = keysHeldRef.current;
          const forward = keys.has('KeyW') || keys.has('ArrowUp');
          const backward = keys.has('KeyS') || keys.has('ArrowDown');
          const turnLeft = keys.has('KeyA');
          const turnRight = keys.has('KeyD');

          // Keyboard turret fine-aiming with ArrowLeft / ArrowRight / Q / E
          if (keys.has('ArrowLeft') || keys.has('KeyQ')) {
            aimYawOffsetRef.current = normalizeAngle(
              aimYawOffsetRef.current + 1.8 * dt
            );
          }
          if (keys.has('ArrowRight') || keys.has('KeyE')) {
            aimYawOffsetRef.current = normalizeAngle(
              aimYawOffsetRef.current - 1.8 * dt
            );
          }

          const targetTurretWorldYaw = normalizeAngle(
            tState.heading + aimYawOffsetRef.current
          );

          const allObstacles = [
            ...(worldObjectsRef.current?.obstacles || []),
            ...extraObstaclesRef.current,
          ];

          const physRes = stepTankPhysics(
            tState,
            spec,
            {
              forward,
              backward,
              turnLeft,
              turnRight,
              targetTurretWorldYaw,
              targetCannonPitch: aimPitchTargetRef.current,
            },
            allObstacles,
            dt
          );

          soundEngine.updateEngineSound(tState.speed / spec.maxSpeed, true);

          if (physRes.mineTriggeredId) {
            soundEngine.playExplosion();
            hitstopTimerRef.current = 0.06;
            cameraTraumaRef.current = 0.75;
            mission3D.spawnParticleBurst(
              tState.x,
              tState.y + 0.5,
              tState.z,
              24,
              0xef4444,
              1.3
            );
            bannerTextRef.current =
              UI_TEXT[settingsRef.current.language].mineHitBanner;
            bannerTimerRef.current = 2.4;
          }

          if (fireRequestedRef.current || keys.has('Space')) {
            fireRequestedRef.current = false;
            firePlayerCannon();
          }

          // Check Waypoints & Supply Crates
          const pickupRes = checkPickupsAndWaypoints(
            tState.x,
            tState.z,
            checkpointsRef.current,
            cratesRef.current
          );

          if (pickupRes.newlyReachedCheckpointIds.length > 0) {
            checkpointsReachedRef.current +=
              pickupRes.newlyReachedCheckpointIds.length;
            scoreRef.current +=
              pickupRes.newlyReachedCheckpointIds.length * 100;
            soundEngine.playCheckpoint();
            bannerTextRef.current =
              UI_TEXT[settingsRef.current.language].checkpointBanner;
            bannerTimerRef.current = 2.2;
          }

          if (pickupRes.newlyCollectedCrates.length > 0) {
            for (const cr of pickupRes.newlyCollectedCrates) {
              rewardsCollectedRef.current += 1;
              crateCreditsEarnedRef.current += cr.credits;
              scoreRef.current += cr.credits;
              if (cr.type === 'repair') {
                tState.health = Math.min(
                  tState.maxHealth,
                  tState.health + 35
                );
              }
              mission3D.spawnParticleBurst(
                cr.x,
                cr.y + 0.8,
                cr.z,
                14,
                0x4ade80,
                0.9
              );
            }
            soundEngine.playPickup();
            bannerTextRef.current =
              UI_TEXT[settingsRef.current.language].crateBanner;
            bannerTimerRef.current = 2.0;
          }

          // Step Target & Enemy AI
          const aiRes = stepTargetsAI(
            targetsRef.current,
            tState.x,
            tState.z,
            settingsRef.current.difficulty,
            dt
          );

          for (const eShot of aiRes.enemyShots) {
            const proj = projectilesRef.current.find((p) => !p.active);
            if (proj) {
              proj.active = true;
              proj.isPlayer = false;
              proj.age = 0;
              proj.x = eShot.x;
              proj.y = eShot.y;
              proj.z = eShot.z;
              proj.vx = -Math.sin(eShot.heading) * 58;
              proj.vy = 1.6;
              proj.vz = -Math.cos(eShot.heading) * 58;
              proj.damage = eShot.damage;
            }
          }

          // Step Projectiles & Check Impacts
          for (const proj of projectilesRef.current) {
            if (!proj.active) continue;
            const pRes = stepProjectile(proj, dt);

            if (pRes.hitGround) {
              mission3D.spawnParticleBurst(
                proj.x,
                proj.y,
                proj.z,
                10,
                0xd97706,
                0.85
              );
              continue;
            }

            if (proj.isPlayer) {
              // Check hit against all active targets
              for (const tg of targetsRef.current) {
                if (tg.destroyed) continue;
                if (
                  checkSphereHit(
                    proj.x,
                    proj.y,
                    proj.z,
                    tg.x,
                    tg.y + 1.2,
                    tg.z,
                    tg.radius
                  )
                ) {
                  proj.active = false;
                  tg.health -= proj.damage;
                  tg.hitFlashTimer = 0.08;

                  if (tg.health <= 0) {
                    tg.destroyed = true;
                    tg.koTimer = 0.45;
                    targetsDestroyedRef.current += 1;
                    scoreRef.current += tg.points;
                    hitstopTimerRef.current = 0.045;
                    cameraTraumaRef.current = Math.min(
                      1,
                      cameraTraumaRef.current + 0.45
                    );
                    soundEngine.playExplosion();
                    mission3D.spawnParticleBurst(
                      tg.x,
                      tg.y + 1.2,
                      tg.z,
                      24,
                      0xf59e0b,
                      1.25
                    );
                    bannerTextRef.current =
                      UI_TEXT[settingsRef.current.language].targetHitBanner;
                    bannerTimerRef.current = 2.0;
                  } else {
                    soundEngine.playTargetHit();
                    mission3D.spawnParticleBurst(
                      proj.x,
                      proj.y,
                      proj.z,
                      10,
                      0xfef08a,
                      0.9
                    );
                  }
                  break;
                }
              }
            } else {
              // Enemy projectile hitting player tank
              if (
                checkSphereHit(
                  proj.x,
                  proj.y,
                  proj.z,
                  tState.x,
                  tState.y + 1.0,
                  tState.z,
                  2.4
                )
              ) {
                proj.active = false;
                tState.health = Math.max(0, tState.health - proj.damage);
                cameraTraumaRef.current = Math.min(
                  1,
                  cameraTraumaRef.current + 0.45
                );
                soundEngine.playTargetHit();
                mission3D.spawnParticleBurst(
                  proj.x,
                  proj.y,
                  proj.z,
                  14,
                  0xef4444,
                  1.0
                );
              }
            }
          }

          // Check Mission Win / Loss conditions
          const outcome = evaluateMissionOutcome({
            modeId: modeSpec.id,
            tankHealth: tState.health,
            targetsDestroyed: targetsDestroyedRef.current,
            targetGoal: modeSpec.targetGoal,
            checkpointsReached: checkpointsReachedRef.current,
            checkpointGoal: modeSpec.checkpointGoal,
            elapsedSec: elapsedSecRef.current,
            timeLimitSec: modeSpec.timeLimitSec,
          });

          if (outcome.status === 'victory') {
            triggerMissionEnd(true, outcome.reasonEn, outcome.reasonAr);
          } else if (outcome.status === 'defeat') {
            triggerMissionEnd(false, outcome.reasonEn, outcome.reasonAr);
          }
        }

        // Sync 3D Tank Rig & Mission Entities
        if (tankRigRef.current) {
          syncTankRigToState(
            tankRigRef.current,
            tState,
            muzzleFlashTimerRef.current
          );
        }

        mission3D.updateFrame(
          targetsRef.current,
          checkpointsRef.current,
          cratesRef.current,
          extraObstaclesRef.current,
          projectilesRef.current,
          elapsedSecRef.current,
          dt
        );

        // Update Directional Sun shadow frustum center to follow player tank
        if (worldObjectsRef.current) {
          const sun = worldObjectsRef.current.sunLight;
          sun.target.position.set(tState.x, tState.y, tState.z);
          sun.position.set(tState.x + 65, tState.y + 95, tState.z + 55);
        }

        // Smooth Exponentially Damped Camera Rig with Terrain Floor Guard & Trauma Shake
        const camMode = settingsRef.current.cameraMode;
        const aimDirX = -Math.sin(tState.turretYaw);
        const aimDirZ = -Math.cos(tState.turretYaw);

        if (camMode === 'commander') {
          _camTargetPos.set(
            tState.x - aimDirX * 2.2,
            tState.y + 2.45,
            tState.z - aimDirZ * 2.2
          );
          _camLookAtPos.set(
            tState.x + aimDirX * 28,
            tState.y + 2.1 + Math.sin(tState.cannonPitch) * 18,
            tState.z + aimDirZ * 28
          );
        } else if (camMode === 'tactical') {
          _camTargetPos.set(
            tState.x - aimDirX * 16,
            tState.y + 11.5,
            tState.z - aimDirZ * 16
          );
          _camLookAtPos.set(
            tState.x + aimDirX * 14,
            tState.y + 1.2,
            tState.z + aimDirZ * 14
          );
        } else {
          // Default 3rd-person Chase Camera
          _camTargetPos.set(
            tState.x - aimDirX * 9.5,
            tState.y + 4.2,
            tState.z - aimDirZ * 9.5
          );
          _camLookAtPos.set(
            tState.x + aimDirX * 18,
            tState.y + 1.8 + Math.sin(tState.cannonPitch) * 10,
            tState.z + aimDirZ * 18
          );
        }

        // Prevent camera from dipping below terrain height + 1.3m
        const minCamY =
          getTerrainHeight(_camTargetPos.x, _camTargetPos.z) + 1.35;
        if (_camTargetPos.y < minCamY) {
          _camTargetPos.y = minCamY;
        }

        const camLerp = 1 - Math.exp(-9 * dt);
        _smoothedCamPos.lerp(_camTargetPos, camLerp);
        _smoothedLookAt.lerp(_camLookAtPos, camLerp);

        camera.position.copy(_smoothedCamPos);

        // Apply decaying trauma*trauma shake
        if (cameraTraumaRef.current > 0) {
          const shake = cameraTraumaRef.current * cameraTraumaRef.current * 0.42;
          camera.position.x += (Math.random() - 0.5) * shake;
          camera.position.y += (Math.random() - 0.5) * shake;
        }

        camera.lookAt(_smoothedLookAt);

        // Throttled 10Hz React HUD State Synchronization
        hudSyncAccumulator += dt;
        if (hudSyncAccumulator >= 0.1) {
          hudSyncAccumulator = 0;
          setHudSnapshot({
            health: tState.health,
            maxHealth: tState.maxHealth,
            speedKmh: Math.abs(tState.speed) * 3.2,
            reloadRatio:
              spec.reloadTime > 0
                ? Math.max(0, 1 - tState.reloadTimer / spec.reloadTime)
                : 1,
            score: scoreRef.current,
            targetsDestroyed: targetsDestroyedRef.current,
            targetGoal: modeSpec.targetGoal,
            checkpointsReached: checkpointsReachedRef.current,
            checkpointGoal: modeSpec.checkpointGoal,
            rewardsCollected: rewardsCollectedRef.current,
            elapsedSec: elapsedSecRef.current,
            timeLimitSec: modeSpec.timeLimitSec,
            tankX: tState.x,
            tankZ: tState.z,
            tankHeading: tState.heading,
            turretYaw: tState.turretYaw,
            bannerText: bannerTextRef.current,
          });
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    frameId = requestAnimationFrame(tick);

    // Resize listener
    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);

    // Keyboard & Pointer Listeners on window
    const handleKeyDown = (e: KeyboardEvent) => {
      if (gameStateRef.current === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartGame();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (gameStateRef.current === 'playing') {
          setGameState('paused');
        } else if (gameStateRef.current === 'paused') {
          setGameState('playing');
        }
        return;
      }

      if (gameStateRef.current !== 'playing') return;

      keysHeldRef.current.add(e.code);

      if (e.code === 'Space') {
        e.preventDefault();
        fireRequestedRef.current = true;
      } else if (e.code === 'KeyC') {
        setSettings((prev) => {
          const order: CameraModeId[] = ['chase', 'commander', 'tactical'];
          const next =
            order[(order.indexOf(prev.cameraMode) + 1) % order.length];
          return { ...prev, cameraMode: next };
        });
      } else if (e.code === 'KeyM') {
        setSettings((prev) => ({ ...prev, muted: !prev.muted }));
      } else if (e.code === 'KeyR') {
        initMissionRun(selectedModeRef.current, selectedTankRef.current);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (gameStateRef.current !== 'playing') return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      // Map normalized cursor X/Y across canvas to turret yaw offset and cannon pitch
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1; // -1..1
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1; // -1..1

      const sens = settingsRef.current.mouseSensitivity;
      aimYawOffsetRef.current = normalizeAngle(-nx * 1.45 * sens);
      aimPitchTargetRef.current = Math.max(
        -0.06,
        Math.min(0.45, 0.14 - ny * 0.25 * sens)
      );
    };

    const handleCanvasPointerDown = (e: PointerEvent) => {
      if (gameStateRef.current !== 'playing') return;
      if (e.button === 0) {
        fireRequestedRef.current = true;
      }
    };

    const clearHeldInputs = () => {
      keysHeldRef.current.clear();
      fireRequestedRef.current = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('blur', clearHeldInputs);
    document.addEventListener('visibilitychange', clearHeldInputs);
    renderer.domElement.addEventListener('pointerdown', handleCanvasPointerDown);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      soundEngine.stopEngineLoop();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('blur', clearHeldInputs);
      document.removeEventListener('visibilitychange', clearHeldInputs);
      renderer.domElement.removeEventListener(
        'pointerdown',
        handleCanvasPointerDown
      );
      renderer.dispose();
    };
  }, [handleStartGame, initMissionRun, triggerMissionEnd]);

  // Handlers for UI props
  const handleSelectTank = (tankId: TankId) => {
    setSelectedTank(tankId);
    selectedTankRef.current = tankId;
    rebuildPlayerTankMesh(tankId);
  };

  const handleUnlockTank = (tankId: TankId) => {
    const spec = TANK_SPECS.find((t) => t.id === tankId);
    if (!spec) return;
    const res = attemptUnlockTank(spec, unlockedTanks, credits);
    if (res.success) {
      setCredits(res.remainingCredits);
      setUnlockedTanks(res.unlockedIds as TankId[]);
      soundEngine.playPickup();
    }
  };

  const handleSelectMode = (modeId: GameModeId) => {
    setSelectedMode(modeId);
    selectedModeRef.current = modeId;
    initMissionRun(modeId, selectedTankRef.current);
  };

  const handleNextMission = () => {
    const idx = GAME_MODES.findIndex((m) => m.id === selectedMode);
    const nextMode = GAME_MODES[(idx + 1) % GAME_MODES.length].id;
    setSelectedMode(nextMode);
    selectedModeRef.current = nextMode;
    handleStartGame(nextMode);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-stone-950 select-none">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        data-testid="tank-webgl-viewport"
        className="fixed inset-0 w-full h-full"
      />

      {/* Title Screen Modal */}
      {gameState === 'title' && (
        <TitleScreenModal
          selectedMode={selectedMode}
          onSelectMode={handleSelectMode}
          selectedTank={selectedTank}
          onSelectTank={handleSelectTank}
          unlockedTanks={unlockedTanks}
          credits={credits}
          onUnlockTank={handleUnlockTank}
          settings={settings}
          onUpdateSettings={(partial) =>
            setSettings((prev) => ({ ...prev, ...partial }))
          }
          onStartGame={() => handleStartGame()}
        />
      )}

      {/* Active Gameplay Tactical HUD */}
      {gameState === 'playing' && (
        <TacticalHud
          hud={hudSnapshot}
          modeId={selectedMode}
          settings={settings}
          targetsRef={targetsRef}
          checkpointsRef={checkpointsRef}
          cratesRef={cratesRef}
          onToggleLanguage={() =>
            setSettings((prev) => ({
              ...prev,
              language: prev.language === 'en' ? 'ar' : 'en',
            }))
          }
          onCycleCamera={() =>
            setSettings((prev) => {
              const order: CameraModeId[] = ['chase', 'commander', 'tactical'];
              const next =
                order[(order.indexOf(prev.cameraMode) + 1) % order.length];
              return { ...prev, cameraMode: next };
            })
          }
          onToggleMute={() =>
            setSettings((prev) => ({ ...prev, muted: !prev.muted }))
          }
          onPause={() => setGameState('paused')}
          onRestart={() => initMissionRun(selectedMode, selectedTank)}
          onCompleteFreeRoam={() =>
            triggerMissionEnd(
              true,
              'Free Roam reconnaissance complete! Credits banked.',
              'اكتملت جولة الاستطلاع الحر! تم حفظ الرصيد.'
            )
          }
          onTouchInputChange={(key, pressed) => {
            if (pressed) keysHeldRef.current.add(key);
            else keysHeldRef.current.delete(key);
          }}
          onTouchFire={() => {
            fireRequestedRef.current = true;
          }}
        />
      )}

      {/* Pause Modal */}
      {gameState === 'paused' && (
        <PauseModal
          settings={settings}
          onUpdateSettings={(partial) =>
            setSettings((prev) => ({ ...prev, ...partial }))
          }
          onResume={() => setGameState('playing')}
          onRestart={() => {
            initMissionRun(selectedMode, selectedTank);
            setGameState('playing');
          }}
          onReturnToTitle={() => {
            initMissionRun(selectedMode, selectedTank);
            setGameState('title');
          }}
        />
      )}

      {/* Victory / Defeat Outcome Modal */}
      {gameState === 'gameover' && runSummary && (
        <OutcomeModal
          summary={runSummary}
          settings={settings}
          onPlayAgain={() => handleStartGame()}
          onNextMission={handleNextMission}
          onReturnToTitle={() => {
            initMissionRun(selectedMode, selectedTank);
            setGameState('title');
          }}
        />
      )}
    </main>
  );
}
