import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getRoadFactor,
  getTerrainHeight,
  getTerrainNormal,
} from './terrainMath';
import {
  attemptUnlockTank,
  calculateMissionReward,
  checkPickupsAndWaypoints,
  checkSphereHit,
  createInitialTankState,
  evaluateMissionOutcome,
  stepProjectile,
  stepTankPhysics,
} from './rules';
import { TANK_SPECS } from './i18n';

test('terrain height and road grading return finite values and normalized normals', () => {
  const hSpawn = getTerrainHeight(0, 42);
  assert.equal(Number.isFinite(hSpawn), true);

  const rfCenter = getRoadFactor(getRoadFactor(0, 0) > 0 ? 0 : 8, 0);
  assert.equal(rfCenter >= 0 && rfCenter <= 1, true);

  const n = getTerrainNormal(12, -20);
  const len = Math.hypot(n.nx, n.ny, n.nz);
  assert.ok(Math.abs(len - 1) < 1e-5, 'normal must be unit length');
  assert.ok(n.ny > 0, 'normal Y component must point upward');
});

test('tank driving physics accelerates forward, turns heading, and animates treads', () => {
  const spec = TANK_SPECS[0];
  const state = createInitialTankState(spec, { x: 0, z: 40, heading: 0 });

  for (let i = 0; i < 15; i++) {
    stepTankPhysics(
      state,
      spec,
      {
        forward: true,
        backward: false,
        turnLeft: true,
        turnRight: false,
        targetTurretWorldYaw: 0.5,
        targetCannonPitch: 0.2,
      },
      [],
      0.03
    );
  }

  assert.ok(state.speed > 4, 'tank should accelerate forward');
  assert.ok(state.z < 40, 'tank facing 0 (-Z) should move toward negative Z');
  assert.ok(state.heading > 0.1, 'turning left should increase yaw heading');
  assert.ok(state.wheelAngleRight > state.wheelAngleLeft, 'outer right wheel rotates faster on left turn');
  assert.ok(state.turretYaw > 0.2, 'turret should rotate smoothly toward target yaw');
});

test('projectile ballistics follow gravity and detect sphere target hits and ground impact', () => {
  const proj = {
    id: 1,
    x: 0,
    y: getTerrainHeight(0, 0) + 2.5,
    z: 0,
    vx: 0,
    vy: 2,
    vz: -80,
    damage: 55,
    isPlayer: true,
    age: 0,
    active: true,
  };

  stepProjectile(proj, 0.04);
  assert.equal(proj.active, true);
  assert.ok(proj.z < -3, 'projectile moves forward');

  const hit = checkSphereHit(proj.x, proj.y, proj.z, 0, proj.y, proj.z - 0.5, 1.5);
  assert.equal(hit, true);

  // Advance until it hits ground
  let groundHit = false;
  for (let i = 0; i < 60; i++) {
    const res = stepProjectile(proj, 0.05);
    if (res.hitGround) {
      groundHit = true;
      break;
    }
  }
  assert.equal(groundHit, true);
  assert.equal(proj.active, false);
});

test('mission evaluation and reward unlocking work across modes and credit thresholds', () => {
  const trainingOngoing = evaluateMissionOutcome({
    modeId: 'training',
    tankHealth: 100,
    targetsDestroyed: 3,
    targetGoal: 6,
    checkpointsReached: 4,
    checkpointGoal: 4,
    elapsedSec: 40,
    timeLimitSec: null,
  });
  assert.equal(trainingOngoing.status, 'ongoing');

  const trainingWin = evaluateMissionOutcome({
    modeId: 'training',
    tankHealth: 85,
    targetsDestroyed: 6,
    targetGoal: 6,
    checkpointsReached: 4,
    checkpointGoal: 4,
    elapsedSec: 65,
    timeLimitSec: null,
  });
  assert.equal(trainingWin.status, 'victory');

  const timeExpiredLoss = evaluateMissionOutcome({
    modeId: 'time_trial',
    tankHealth: 100,
    targetsDestroyed: 0,
    targetGoal: 0,
    checkpointsReached: 5,
    checkpointGoal: 8,
    elapsedSec: 95,
    timeLimitSec: 95,
  });
  assert.equal(timeExpiredLoss.status, 'defeat');

  const reward = calculateMissionReward({
    victory: true,
    difficulty: 'hard',
    score: 1200,
    targetsDestroyed: 6,
    checkpointsReached: 4,
    crateCredits: 100,
  });
  assert.ok(reward >= 500);

  const unlockFail = attemptUnlockTank(TANK_SPECS[2], ['vanguard'], 200);
  assert.equal(unlockFail.success, false);

  const unlockPass = attemptUnlockTank(TANK_SPECS[1], ['vanguard'], 300);
  assert.equal(unlockPass.success, true);
  assert.equal(unlockPass.remainingCredits, 50);
  assert.deepEqual(unlockPass.unlockedIds, ['vanguard', 'desert_storm']);
});

test('waypoint and supply crate collection triggers when tank drives within radius', () => {
  const checkpoints = [
    { id: 'cp-1', index: 0, x: 10, y: 0, z: 10, radius: 4, reached: false },
  ];
  const crates = [
    { id: 'cr-1', x: 11, y: 0, z: 10, radius: 2, collected: false, credits: 75, type: 'ammo_credit' as const },
  ];

  const res = checkPickupsAndWaypoints(10.5, 10.2, checkpoints, crates);
  assert.equal(res.newlyReachedCheckpointIds.length, 1);
  assert.equal(res.newlyCollectedCrates.length, 1);
  assert.equal(checkpoints[0].reached, true);
  assert.equal(crates[0].collected, true);
});
