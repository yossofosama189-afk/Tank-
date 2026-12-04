import {
  PLAYABLE_RADIUS,
  getTerrainHeight,
  getTerrainNormal,
} from './terrainMath';
import {
  CheckpointEntity,
  DifficultyId,
  GameModeId,
  ObstacleEntity,
  ProjectileState,
  RewardCrateEntity,
  TankPhysicsState,
  TankSpec,
  TargetEntity,
} from './types';

export interface TankControlInput {
  forward: boolean;
  backward: boolean;
  turnLeft: boolean;
  turnRight: boolean;
  targetTurretWorldYaw: number;
  targetCannonPitch: number;
}

export function createInitialTankState(
  spec: TankSpec,
  spawn: { x: number; z: number; heading: number }
): TankPhysicsState {
  const y = getTerrainHeight(spawn.x, spawn.z);
  return {
    x: spawn.x,
    y,
    z: spawn.z,
    heading: spawn.heading,
    pitch: 0,
    roll: 0,
    speed: 0,
    angularVelocity: 0,
    turretYaw: spawn.heading,
    cannonPitch: 0.08,
    trackOffsetLeft: 0,
    trackOffsetRight: 0,
    wheelAngleLeft: 0,
    wheelAngleRight: 0,
    recoilOffset: 0,
    reloadTimer: 0,
    health: spec.maxHealth,
    maxHealth: spec.maxHealth,
  };
}

/**
 * Normalizes an angle in radians into [-PI, PI].
 */
export function normalizeAngle(angle: number): number {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Steps tank driving physics, obstacle collisions, terrain slope alignment, and track animations.
 */
export function stepTankPhysics(
  state: TankPhysicsState,
  spec: TankSpec,
  input: TankControlInput,
  obstacles: ObstacleEntity[],
  dt: number
): { collidedWithObstacle: boolean; mineTriggeredId: string | null } {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);

  // 1. Linear acceleration & braking
  let throttle = 0;
  if (input.forward) throttle += 1;
  if (input.backward) throttle -= 1;

  if (throttle !== 0) {
    const maxSpd = throttle > 0 ? spec.maxSpeed : spec.maxSpeed * 0.62;
    state.speed += throttle * spec.acceleration * clampedDt;
    if (state.speed > maxSpd) state.speed = maxSpd;
    if (state.speed < -maxSpd) state.speed = -maxSpd;
  } else {
    // Exponential ground friction damping
    const frictionDecay = Math.exp(-5.5 * clampedDt);
    state.speed *= frictionDecay;
    if (Math.abs(state.speed) < 0.04) state.speed = 0;
  }

  // 2. Hull turning (pivot in place or while driving)
  let turnDir = 0;
  if (input.turnLeft) turnDir += 1;
  if (input.turnRight) turnDir -= 1;

  // Invert turn when reversing slowly for natural vehicle feel, or keep pivot turn
  const effectiveTurn =
    state.speed < -1.5 ? -turnDir * spec.turnSpeed : turnDir * spec.turnSpeed;
  const targetAngVel = effectiveTurn;
  state.angularVelocity +=
    (targetAngVel - state.angularVelocity) * Math.min(1, 12 * clampedDt);
  state.heading = normalizeAngle(
    state.heading + state.angularVelocity * clampedDt
  );

  // 3. Forward vector in Three.js (-sin(heading), -cos(heading)) when heading=0 points toward -Z
  const forwardX = -Math.sin(state.heading);
  const forwardZ = -Math.cos(state.heading);

  let nextX = state.x + forwardX * state.speed * clampedDt;
  let nextZ = state.z + forwardZ * state.speed * clampedDt;

  // 4. Obstacle collision resolution & mine hazard detection
  const tankRadius = 2.35;
  let collidedWithObstacle = false;
  let mineTriggeredId: string | null = null;

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const dx = nextX - obs.x;
    const dz = nextZ - obs.z;
    const dist = Math.hypot(dx, dz);
    const minDist = tankRadius + obs.radius;

    if (obs.type === 'mine') {
      if (!obs.triggered && dist < minDist * 0.85) {
        obs.triggered = true;
        mineTriggeredId = obs.id;
        state.health = Math.max(0, state.health - obs.damage);
        state.speed *= -0.35;
      }
      continue;
    }

    if (dist < minDist && dist > 0.0001) {
      const overlap = minDist - dist;
      const nx = dx / dist;
      const nz = dz / dist;
      nextX += nx * overlap;
      nextZ += nz * overlap;
      state.speed *= 0.45;
      collidedWithObstacle = true;
    }
  }

  // 5. Soft outer mountain perimeter boundary
  const radialDist = Math.hypot(nextX, nextZ);
  if (radialDist > PLAYABLE_RADIUS) {
    const scale = PLAYABLE_RADIUS / radialDist;
    nextX *= scale;
    nextZ *= scale;
    state.speed *= 0.5;
  }

  state.x = nextX;
  state.z = nextZ;
  state.y = getTerrainHeight(state.x, state.z);

  // 6. Align hull pitch and roll smoothly to terrain normal
  const normal = getTerrainNormal(state.x, state.z);
  const targetPitch =
    normal.nx * forwardX + normal.nz * forwardZ;
  const rightX = Math.cos(state.heading);
  const rightZ = -Math.sin(state.heading);
  const targetRoll = -(normal.nx * rightX + normal.nz * rightZ);

  const alignLerp = 1 - Math.exp(-10 * clampedDt);
  state.pitch += (targetPitch - state.pitch) * alignLerp;
  state.roll += (targetRoll - state.roll) * alignLerp;

  // 7. Track & wheel animation offsets from left/right tread velocity
  const treadDiff = state.angularVelocity * 1.45;
  const leftVel = state.speed - treadDiff;
  const rightVel = state.speed + treadDiff;

  state.trackOffsetLeft = (state.trackOffsetLeft + leftVel * clampedDt * 0.5) % 1;
  state.trackOffsetRight = (state.trackOffsetRight + rightVel * clampedDt * 0.5) % 1;
  state.wheelAngleLeft += leftVel * clampedDt * 2.2;
  state.wheelAngleRight += rightVel * clampedDt * 2.2;

  // 8. Turret & cannon aiming with smooth angular rate clamping
  const yawDiff = normalizeAngle(input.targetTurretWorldYaw - state.turretYaw);
  const maxYawStep = spec.turretTurnSpeed * clampedDt;
  if (Math.abs(yawDiff) <= maxYawStep) {
    state.turretYaw = input.targetTurretWorldYaw;
  } else {
    state.turretYaw = normalizeAngle(
      state.turretYaw + Math.sign(yawDiff) * maxYawStep
    );
  }

  const clampedPitchTarget = Math.max(-0.08, Math.min(0.48, input.targetCannonPitch));
  state.cannonPitch +=
    (clampedPitchTarget - state.cannonPitch) * (1 - Math.exp(-12 * clampedDt));

  // 9. Recoil & reload recovery
  if (state.recoilOffset > 0) {
    state.recoilOffset = Math.max(0, state.recoilOffset - clampedDt * 2.4);
  }
  if (state.reloadTimer > 0) {
    state.reloadTimer = Math.max(0, state.reloadTimer - clampedDt);
  }

  return { collidedWithObstacle, mineTriggeredId };
}

/**
 * Steps a projectile along a ballistic arc with gravity and checks ground impact.
 */
export function stepProjectile(
  proj: ProjectileState,
  dt: number
): { hitGround: boolean } {
  if (!proj.active) return { hitGround: false };
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  const gravity = 14.5;

  proj.x += proj.vx * clampedDt;
  proj.y += proj.vy * clampedDt;
  proj.z += proj.vz * clampedDt;
  proj.vy -= gravity * clampedDt;
  proj.age += clampedDt;

  const groundY = getTerrainHeight(proj.x, proj.z);
  if (proj.y <= groundY) {
    proj.y = groundY;
    proj.active = false;
    return { hitGround: true };
  }

  if (proj.age > 4.5) {
    proj.active = false;
  }

  return { hitGround: false };
}

/**
 * Checks 3D spherical intersection between a projectile and a target/vehicle.
 */
export function checkSphereHit(
  px: number,
  py: number,
  pz: number,
  tx: number,
  ty: number,
  tz: number,
  radius: number
): boolean {
  const dx = px - tx;
  const dy = py - ty;
  const dz = pz - tz;
  return dx * dx + dy * dy + dz * dz <= radius * radius;
}

/**
 * Evaluates whether the current mission has reached Victory or Defeat.
 */
export function evaluateMissionOutcome(params: {
  modeId: GameModeId;
  tankHealth: number;
  targetsDestroyed: number;
  targetGoal: number;
  checkpointsReached: number;
  checkpointGoal: number;
  elapsedSec: number;
  timeLimitSec: number | null;
}): { status: 'ongoing' | 'victory' | 'defeat'; reasonEn: string; reasonAr: string } {
  if (params.tankHealth <= 0) {
    return {
      status: 'defeat',
      reasonEn: 'Your tank hull was destroyed under heavy fire.',
      reasonAr: 'تم تدمير هيكل دبابتك تحت النيران المعادية.',
    };
  }

  if (
    params.timeLimitSec !== null &&
    params.elapsedSec >= params.timeLimitSec
  ) {
    return {
      status: 'defeat',
      reasonEn: 'Operation timer expired before all objectives were secured.',
      reasonAr: 'انتهى الوقت المحدد للمهمة قبل إتمام جميع الأهداف.',
    };
  }

  switch (params.modeId) {
    case 'training': {
      if (
        params.targetsDestroyed >= params.targetGoal &&
        params.checkpointsReached >= params.checkpointGoal
      ) {
        return {
          status: 'victory',
          reasonEn: 'All training waypoints and gunnery targets completed!',
          reasonAr: 'تم اجتياز جميع نقاط التدريب وتدمير الأهداف بنجاح!',
        };
      }
      return { status: 'ongoing', reasonEn: '', reasonAr: '' };
    }
    case 'target_shooting': {
      if (params.targetsDestroyed >= params.targetGoal) {
        return {
          status: 'victory',
          reasonEn: 'All tactical firing targets eliminated!',
          reasonAr: 'تم القضاء على جميع أهداف الرماية التكتيكية!',
        };
      }
      return { status: 'ongoing', reasonEn: '', reasonAr: '' };
    }
    case 'obstacle_challenge': {
      if (params.checkpointsReached >= params.checkpointGoal) {
        return {
          status: 'victory',
          reasonEn: 'Hazard course navigated with armor intact!',
          reasonAr: 'تم اجتياز مسار العقبات والألغام بنجاح!',
        };
      }
      return { status: 'ongoing', reasonEn: '', reasonAr: '' };
    }
    case 'time_trial': {
      if (params.checkpointsReached >= params.checkpointGoal) {
        return {
          status: 'victory',
          reasonEn: 'High-speed sprint course cleared ahead of schedule!',
          reasonAr: 'تم إنهاء سباق السرعة في الوقت القياسي!',
        };
      }
      return { status: 'ongoing', reasonEn: '', reasonAr: '' };
    }
    case 'free_roam':
    default:
      return { status: 'ongoing', reasonEn: '', reasonAr: '' };
  }
}

/**
 * Calculates difficulty multiplier and total credits earned for a run.
 */
export function calculateMissionReward(params: {
  victory: boolean;
  difficulty: DifficultyId;
  score: number;
  targetsDestroyed: number;
  checkpointsReached: number;
  crateCredits: number;
}): number {
  const diffMult =
    params.difficulty === 'hard'
      ? 1.5
      : params.difficulty === 'medium'
        ? 1.2
        : 1.0;

  const base =
    params.targetsDestroyed * 25 +
    params.checkpointsReached * 20 +
    params.crateCredits +
    (params.victory ? 150 : 30);

  return Math.round(base * diffMult);
}

/**
 * Pure helper for tank unlocking with accumulated credits.
 */
export function attemptUnlockTank(
  tank: TankSpec,
  unlockedIds: string[],
  currentCredits: number
): { success: boolean; remainingCredits: number; unlockedIds: string[] } {
  if (unlockedIds.includes(tank.id)) {
    return {
      success: true,
      remainingCredits: currentCredits,
      unlockedIds,
    };
  }
  if (currentCredits < tank.unlockCost) {
    return {
      success: false,
      remainingCredits: currentCredits,
      unlockedIds,
    };
  }
  return {
    success: true,
    remainingCredits: currentCredits - tank.unlockCost,
    unlockedIds: [...unlockedIds, tank.id],
  };
}

/**
 * Steps checkpoint and reward crate collection against the player tank position.
 */
export function checkPickupsAndWaypoints(
  tankX: number,
  tankZ: number,
  checkpoints: CheckpointEntity[],
  crates: RewardCrateEntity[]
): { newlyReachedCheckpointIds: string[]; newlyCollectedCrates: RewardCrateEntity[] } {
  const newlyReachedCheckpointIds: string[] = [];
  const newlyCollectedCrates: RewardCrateEntity[] = [];

  for (const cp of checkpoints) {
    if (!cp.reached) {
      const d = Math.hypot(tankX - cp.x, tankZ - cp.z);
      if (d <= cp.radius + 2.2) {
        cp.reached = true;
        newlyReachedCheckpointIds.push(cp.id);
      }
    }
  }

  for (const crate of crates) {
    if (!crate.collected) {
      const d = Math.hypot(tankX - crate.x, tankZ - crate.z);
      if (d <= crate.radius + 2.1) {
        crate.collected = true;
        newlyCollectedCrates.push(crate);
      }
    }
  }

  return { newlyReachedCheckpointIds, newlyCollectedCrates };
}

/**
 * Steps target/enemy movement and AI behavior (3 distinct policies:
 * 1. static_board: stationary range board
 * 2. moving_armor: sinusoidal/circular strafe patrol
 * 3. hostile_turret: stationary area-denial turret with visible/audible windup telegraph
 * 4. scout_tank: flanking orbiter that approaches/circles player and fires with telegraph)
 */
export function stepTargetsAI(
  targets: TargetEntity[],
  playerX: number,
  playerZ: number,
  difficulty: DifficultyId,
  dt: number
): { enemyShots: Array<{ x: number; y: number; z: number; heading: number; damage: number }> } {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  const enemyShots: Array<{ x: number; y: number; z: number; heading: number; damage: number }> = [];
  const aggroMult = difficulty === 'hard' ? 1.3 : difficulty === 'medium' ? 1.0 : 0.72;

  let activeAttackers = 0;
  const maxConcurrentAttackers = 3; // Crowd attack token pool

  for (const t of targets) {
    if (t.hitFlashTimer > 0) {
      t.hitFlashTimer = Math.max(0, t.hitFlashTimer - clampedDt);
    }

    if (t.destroyed) {
      if (t.koTimer > 0) {
        t.koTimer = Math.max(0, t.koTimer - clampedDt);
      }
      continue;
    }

    if (t.type === 'moving_armor') {
      t.patrolPhase += t.patrolSpeed * aggroMult * clampedDt;
      const nx = t.baseX + Math.cos(t.patrolPhase) * t.patrolRadius;
      const nz = t.baseZ + Math.sin(t.patrolPhase) * t.patrolRadius;
      t.heading = Math.atan2(-(nx - t.x), -(nz - t.z));
      t.x = nx;
      t.z = nz;
      t.y = getTerrainHeight(t.x, t.z);
    } else if (t.type === 'scout_tank') {
      // Flanking orbiter policy: maintains ~26m orbit around player
      const dx = playerX - t.x;
      const dz = playerZ - t.z;
      const dist = Math.hypot(dx, dz);
      const angleToPlayer = Math.atan2(-dx, -dz);

      if (dist < 65) {
        const orbitDir = dist > 28 ? angleToPlayer : angleToPlayer + 1.15;
        t.heading = orbitDir;
        const moveSpd = t.patrolSpeed * aggroMult;
        t.x += -Math.sin(t.heading) * moveSpd * clampedDt;
        t.z += -Math.cos(t.heading) * moveSpd * clampedDt;
        t.y = getTerrainHeight(t.x, t.z);
      }
    }

    // Firing telegraph for hostile_turret and scout_tank
    if (t.canShoot) {
      const dx = playerX - t.x;
      const dz = playerZ - t.z;
      const dist = Math.hypot(dx, dz);
      const aimHeading = Math.atan2(-dx, -dz);
      if (t.type === 'hostile_turret') {
        t.heading = aimHeading;
      }

      if (dist < 58 && activeAttackers < maxConcurrentAttackers) {
        activeAttackers++;
        if (t.windupTimer > 0) {
          t.windupTimer -= clampedDt;
          if (t.windupTimer <= 0) {
            t.windupTimer = 0;
            t.fireCooldown = difficulty === 'hard' ? 3.2 : difficulty === 'medium' ? 4.2 : 5.5;
            enemyShots.push({
              x: t.x,
              y: t.y + 1.6,
              z: t.z,
              heading: aimHeading,
              damage: difficulty === 'hard' ? 16 : difficulty === 'medium' ? 12 : 8,
            });
          }
        } else {
          t.fireCooldown -= clampedDt;
          if (t.fireCooldown <= 0) {
            // Start 0.65s visible telegraph windup before firing
            t.windupTimer = 0.65;
          }
        }
      } else {
        t.windupTimer = 0;
      }
    }
  }

  return { enemyShots };
}
