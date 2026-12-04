export type Language = 'en' | 'ar';

export type GameState = 'title' | 'playing' | 'paused' | 'gameover';

export type GameModeId =
  | 'free_roam'
  | 'training'
  | 'target_shooting'
  | 'obstacle_challenge'
  | 'time_trial';

export type DifficultyId = 'easy' | 'medium' | 'hard';

export type AtmosphereId = 'day' | 'sunset' | 'night';

export type CameraModeId = 'chase' | 'commander' | 'tactical';

export type TankId = 'vanguard' | 'desert_storm' | 'phantom' | 'mammoth';

export interface TankSpec {
  id: TankId;
  nameEn: string;
  nameAr: string;
  roleEn: string;
  roleAr: string;
  unlockCost: number;
  maxSpeed: number; // m/s (displayed as km/h * 3.2)
  acceleration: number;
  turnSpeed: number; // rad/s
  turretTurnSpeed: number; // rad/s
  reloadTime: number; // seconds
  shellSpeed: number; // m/s
  shellDamage: number;
  maxHealth: number;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  barrelCount: 1 | 2;
}

export interface GameModeSpec {
  id: GameModeId;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  objectiveEn: string;
  objectiveAr: string;
  timeLimitSec: number | null; // null = untimed
  targetGoal: number;
  checkpointGoal: number;
  rewardGoal: number;
  spawnPos: { x: number; z: number; heading: number };
}

export interface TankPhysicsState {
  x: number;
  y: number;
  z: number;
  heading: number; // Hull yaw in radians (0 = -Z north)
  pitch: number; // Hull terrain pitch
  roll: number; // Hull terrain roll
  speed: number; // Forward velocity
  angularVelocity: number;
  turretYaw: number; // Relative to hull or world yaw
  cannonPitch: number; // Elevation angle in radians
  trackOffsetLeft: number;
  trackOffsetRight: number;
  wheelAngleLeft: number;
  wheelAngleRight: number;
  recoilOffset: number;
  reloadTimer: number;
  health: number;
  maxHealth: number;
}

export interface ProjectileState {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  isPlayer: boolean;
  age: number;
  active: boolean;
}

export interface TargetEntity {
  id: string;
  type: 'static_board' | 'moving_armor' | 'hostile_turret' | 'scout_tank';
  x: number;
  y: number;
  z: number;
  baseX: number;
  baseZ: number;
  patrolRadius: number;
  patrolSpeed: number;
  patrolPhase: number;
  radius: number;
  health: number;
  maxHealth: number;
  destroyed: boolean;
  hitFlashTimer: number;
  koTimer: number;
  points: number;
  canShoot: boolean;
  fireCooldown: number;
  windupTimer: number;
  heading: number;
}

export interface CheckpointEntity {
  id: string;
  index: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  reached: boolean;
}

export interface RewardCrateEntity {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  collected: boolean;
  credits: number;
  type: 'ammo_credit' | 'repair' | 'star_medal';
}

export interface ObstacleEntity {
  id: string;
  type: 'rock' | 'building' | 'barrier' | 'mine' | 'tree';
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  isHazard: boolean;
  damage: number;
  triggered?: boolean;
}

export interface GameSettings {
  language: Language;
  difficulty: DifficultyId;
  atmosphere: AtmosphereId;
  cameraMode: CameraModeId;
  muted: boolean;
  mouseSensitivity: number;
  showTouchControls: boolean;
}

export interface RunSummary {
  victory: boolean;
  modeId: GameModeId;
  score: number;
  bestScore: number;
  targetsDestroyed: number;
  targetGoal: number;
  checkpointsReached: number;
  checkpointGoal: number;
  rewardsCollected: number;
  elapsedSec: number;
  creditsEarned: number;
  reasonEn: string;
  reasonAr: string;
}
