import * as THREE from 'three';
import {
  CheckpointEntity,
  ObstacleEntity,
  ProjectileState,
  RewardCrateEntity,
  TargetEntity,
} from './types';

export interface TargetMeshEntry {
  entityId: string;
  root: THREE.Group;
  turretPart: THREE.Object3D;
  bodyMaterials: THREE.MeshStandardMaterial[];
  telegraphRing: THREE.Mesh;
}

export interface CheckpointMeshEntry {
  entityId: string;
  root: THREE.Group;
  beaconRing: THREE.Mesh;
}

export interface CrateMeshEntry {
  entityId: string;
  root: THREE.Group;
  floatingIcon: THREE.Object3D;
}

export interface MineMeshEntry {
  entityId: string;
  root: THREE.Group;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  scale: number;
  colorHex: number;
}

function createBullseyeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1c1917';
  ctx.fillRect(0, 0, 128, 128);

  const rings = [
    { r: 58, color: '#ef4444' },
    { r: 42, color: '#f5f5f4' },
    { r: 26, color: '#ef4444' },
    { r: 12, color: '#facc15' },
  ];
  for (const ring of rings) {
    ctx.fillStyle = ring.color;
    ctx.beginPath();
    ctx.arc(64, 64, ring.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class MissionEntities3DManager {
  private group = new THREE.Group();
  private targetMeshes: TargetMeshEntry[] = [];
  private checkpointMeshes: CheckpointMeshEntry[] = [];
  private crateMeshes: CrateMeshEntry[] = [];
  private mineMeshes: MineMeshEntry[] = [];

  private projectileMeshes: THREE.Mesh[] = [];
  private particleInst: THREE.InstancedMesh;
  private particles: PooledParticle[] = [];
  private nextParticleIdx = 0;
  private dummy = new THREE.Object3D();
  private scratchColor = new THREE.Color();
  private bullseyeTex: THREE.CanvasTexture;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.bullseyeTex = createBullseyeTexture();

    // Pre-allocate 28 projectile tracer meshes
    const projGeo = new THREE.SphereGeometry(0.24, 8, 8);
    projGeo.scale(1, 1, 2.4);
    const projMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(projGeo, projMat);
      m.visible = false;
      scene.add(m);
      this.projectileMeshes.push(m);
    }

    // Pre-allocate 120 pooled explosion/dust particles in a single InstancedMesh
    const partCount = 120;
    const partGeo = new THREE.DodecahedronGeometry(0.32, 0);
    const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleInst = new THREE.InstancedMesh(partGeo, partMat, partCount);
    this.particleInst.frustumCulled = false;

    for (let i = 0; i < partCount; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.5,
        scale: 0.001,
        colorHex: 0xf59e0b,
      });
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.particleInst.setMatrixAt(i, this.dummy.matrix);
      this.particleInst.setColorAt(i, this.scratchColor.setHex(0xf59e0b));
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) {
      this.particleInst.instanceColor.needsUpdate = true;
    }
    scene.add(this.particleInst);
  }

  public rebuildMissionMeshes(
    targets: TargetEntity[],
    checkpoints: CheckpointEntity[],
    crates: RewardCrateEntity[],
    extraObstacles: ObstacleEntity[]
  ) {
    // Clear existing mission group children
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.targetMeshes = [];
    this.checkpointMeshes = [];
    this.crateMeshes = [];
    this.mineMeshes = [];

    // 1. Build Target 3D Composite Groups
    for (const t of targets) {
      const root = new THREE.Group();
      root.position.set(t.x, t.y, t.z);

      const bodyMaterials: THREE.MeshStandardMaterial[] = [];
      const matPrimary = new THREE.MeshStandardMaterial({
        color:
          t.type === 'static_board'
            ? 0x44403c
            : t.type === 'moving_armor'
              ? 0x991b1b
              : t.type === 'hostile_turret'
                ? 0x3f3f46
                : 0x7c2d12,
        roughness: 0.65,
        metalness: 0.35,
      });
      const matAccent = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        roughness: 0.35,
        metalness: 0.5,
      });
      bodyMaterials.push(matPrimary, matAccent);

      let turretPart: THREE.Object3D = root;

      if (t.type === 'static_board') {
        // Steel frame stand + bullseye disc + top marker bar
        const leftLeg = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 2.4, 0.24),
          matPrimary
        );
        leftLeg.position.set(-1.1, 1.2, 0);
        const rightLeg = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 2.4, 0.24),
          matPrimary
        );
        rightLeg.position.set(1.1, 1.2, 0);
        const crossBar = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 0.25, 0.3),
          matAccent
        );
        crossBar.position.set(0, 2.5, 0);

        const boardMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: this.bullseyeTex,
          roughness: 0.5,
        });
        bodyMaterials.push(boardMat);
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(1.25, 1.25, 0.18, 20),
          boardMat
        );
        disc.rotation.x = Math.PI / 2;
        disc.position.set(0, 1.6, 0);

        root.add(leftLeg, rightLeg, crossBar, disc);
      } else if (t.type === 'moving_armor' || t.type === 'scout_tank') {
        // Armored target vehicle with hull, tracks, turret, and cannon
        const hull = new THREE.Mesh(
          new THREE.BoxGeometry(2.3, 0.85, 3.4),
          matPrimary
        );
        hull.position.y = 0.65;

        const leftTread = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.55, 3.5),
          matAccent
        );
        leftTread.position.set(-1.18, 0.3, 0);
        const rightTread = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.55, 3.5),
          matAccent
        );
        rightTread.position.set(1.18, 0.3, 0);

        const tGroup = new THREE.Group();
        tGroup.position.set(0, 1.1, 0);
        const turretBox = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 0.52, 1.6),
          matPrimary
        );
        turretBox.position.y = 0.26;
        const barrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.12, 2.1, 10),
          matAccent
        );
        barrel.rotation.x = -Math.PI / 2;
        barrel.position.set(0, 0.28, -1.3);
        tGroup.add(turretBox, barrel);
        turretPart = tGroup;

        root.add(hull, leftTread, rightTread, tGroup);
      } else {
        // Hostile area-denial bunker turret
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(1.6, 2.1, 1.3, 10),
          matPrimary
        );
        base.position.y = 0.65;

        const tGroup = new THREE.Group();
        tGroup.position.set(0, 1.3, 0);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(1.1, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2),
          matPrimary
        );
        const gun = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.14, 2.3, 10),
          matAccent
        );
        gun.rotation.x = -Math.PI / 2;
        gun.position.set(0, 0.35, -1.25);
        tGroup.add(dome, gun);
        turretPart = tGroup;

        root.add(base, tGroup);
      }

      // Telegraph danger ring on ground (visible when enemy is winding up a shot)
      const teleGeo = new THREE.RingGeometry(2.3, 2.85, 24);
      teleGeo.rotateX(-Math.PI / 2);
      const teleMat = new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
      });
      const telegraphRing = new THREE.Mesh(teleGeo, teleMat);
      telegraphRing.position.y = 0.06;
      telegraphRing.visible = false;
      root.add(telegraphRing);

      this.group.add(root);
      this.targetMeshes.push({
        entityId: t.id,
        root,
        turretPart,
        bodyMaterials,
        telegraphRing,
      });
    }

    // 2. Build Checkpoint Waypoint Gates
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.4,
      metalness: 0.6,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    });

    for (const cp of checkpoints) {
      const root = new THREE.Group();
      root.position.set(cp.x, cp.y, cp.z);

      const leftPylon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.26, 4.2, 8),
        pylonMat
      );
      leftPylon.position.set(-cp.radius * 0.75, 2.1, 0);

      const rightPylon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.26, 4.2, 8),
        pylonMat
      );
      rightPylon.position.set(cp.radius * 0.75, 2.1, 0);

      const ringGeo = new THREE.RingGeometry(cp.radius * 0.85, cp.radius, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const beaconRing = new THREE.Mesh(ringGeo, ringMat);
      beaconRing.position.y = 0.08;

      root.add(leftPylon, rightPylon, beaconRing);
      this.group.add(root);
      this.checkpointMeshes.push({
        entityId: cp.id,
        root,
        beaconRing,
      });
    }

    // 3. Build Supply & Reward Crates
    const crateBoxMat = new THREE.MeshStandardMaterial({
      color: 0x65a30d,
      roughness: 0.65,
      metalness: 0.25,
    });
    const crateTrimMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.7,
    });

    for (const cr of crates) {
      const root = new THREE.Group();
      root.position.set(cr.x, cr.y, cr.z);

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 1.1, 1.5),
        crateBoxMat
      );
      box.position.y = 0.55;

      const strap = new THREE.Mesh(
        new THREE.BoxGeometry(1.58, 0.24, 1.58),
        crateTrimMat
      );
      strap.position.y = 0.55;

      const floatingIcon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        crateTrimMat
      );
      floatingIcon.position.y = 1.75;

      root.add(box, strap, floatingIcon);
      this.group.add(root);
      this.crateMeshes.push({
        entityId: cr.id,
        root,
        floatingIcon,
      });
    }

    // 4. Build Anti-Tank Mines
    const minePlateMat = new THREE.MeshStandardMaterial({
      color: 0x27272a,
      roughness: 0.7,
      metalness: 0.5,
    });
    const mineBeaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    for (const obs of extraObstacles) {
      if (obs.type !== 'mine') continue;
      const root = new THREE.Group();
      root.position.set(obs.x, obs.y, obs.z);

      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.1, 0.22, 14),
        minePlateMat
      );
      plate.position.y = 0.11;

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.35, 0.32, 12),
        mineBeaconMat
      );
      cap.position.y = 0.18;

      root.add(plate, cap);
      this.group.add(root);
      this.mineMeshes.push({
        entityId: obs.id,
        root,
      });
    }
  }

  public spawnParticleBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speedScale = 1.0
  ) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.nextParticleIdx];
      this.nextParticleIdx = (this.nextParticleIdx + 1) % this.particles.length;

      const angle = Math.random() * Math.PI * 2;
      const horizSpd = (2 + Math.random() * 7) * speedScale;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.6;
      p.y = y + 0.2 + Math.random() * 0.5;
      p.z = z + (Math.random() - 0.5) * 0.6;
      p.vx = Math.cos(angle) * horizSpd;
      p.vy = (3 + Math.random() * 6) * speedScale;
      p.vz = Math.sin(angle) * horizSpd;
      p.age = 0;
      p.maxAge = 0.35 + Math.random() * 0.35;
      p.scale = 0.6 + Math.random() * 0.9;
      p.colorHex = colorHex;
    }
  }

  public updateFrame(
    targets: TargetEntity[],
    checkpoints: CheckpointEntity[],
    crates: RewardCrateEntity[],
    extraObstacles: ObstacleEntity[],
    projectiles: ProjectileState[],
    elapsedSec: number,
    dt: number
  ) {
    // 1. Update Targets
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const meshEntry = this.targetMeshes[i];
      if (!meshEntry) continue;

      if (t.destroyed && t.koTimer <= 0) {
        meshEntry.root.visible = false;
        continue;
      }

      meshEntry.root.visible = true;
      meshEntry.root.position.set(t.x, t.y, t.z);

      if (t.destroyed && t.koTimer > 0) {
        // KO topple transition
        const koProgress = 1 - t.koTimer / 0.45;
        meshEntry.root.rotation.set(koProgress * 1.1, t.heading, koProgress * 0.5);
        meshEntry.root.position.y = t.y - koProgress * 0.8;
      } else {
        meshEntry.root.rotation.set(0, t.heading, 0);
      }

      // Hit flash white emissive pulse
      const isFlashing = t.hitFlashTimer > 0;
      for (const mat of meshEntry.bodyMaterials) {
        mat.emissive.setHex(isFlashing ? 0xffffff : 0x000000);
        mat.emissiveIntensity = isFlashing ? 0.85 : 0;
      }

      // Telegraph danger ring
      meshEntry.telegraphRing.visible = !t.destroyed && t.windupTimer > 0;
      if (meshEntry.telegraphRing.visible) {
        const s = 0.8 + (0.65 - t.windupTimer) * 1.2;
        meshEntry.telegraphRing.scale.set(s, s, 1);
      }
    }

    // 2. Update Checkpoints
    for (let i = 0; i < checkpoints.length; i++) {
      const cp = checkpoints[i];
      const entry = this.checkpointMeshes[i];
      if (!entry) continue;
      entry.root.visible = !cp.reached;
      if (!cp.reached) {
        entry.beaconRing.rotation.z = elapsedSec * 1.5;
      }
    }

    // 3. Update Crates
    for (let i = 0; i < crates.length; i++) {
      const cr = crates[i];
      const entry = this.crateMeshes[i];
      if (!entry) continue;
      entry.root.visible = !cr.collected;
      if (!cr.collected) {
        entry.floatingIcon.rotation.y = elapsedSec * 2.4;
        entry.floatingIcon.position.y = 1.75 + Math.sin(elapsedSec * 3 + i) * 0.18;
      }
    }

    // 4. Update Mines
    let mineIdx = 0;
    for (const obs of extraObstacles) {
      if (obs.type !== 'mine') continue;
      const entry = this.mineMeshes[mineIdx++];
      if (entry) {
        entry.root.visible = !obs.triggered;
      }
    }

    // 5. Update Projectiles
    for (let i = 0; i < this.projectileMeshes.length; i++) {
      const m = this.projectileMeshes[i];
      const p = projectiles[i];
      if (p && p.active) {
        m.visible = true;
        m.position.set(p.x, p.y, p.z);
        m.rotation.y = Math.atan2(-p.vx, -p.vz);
      } else {
        m.visible = false;
      }
    }

    // 6. Update Pooled Particles in-place (Zero GC)
    let anyParticleUpdated = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      anyParticleUpdated = true;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.particleInst.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 12.0 * dt;

      const lifeRatio = 1 - p.age / p.maxAge;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.setScalar(p.scale * lifeRatio);
      this.dummy.rotation.set(p.age * 4, p.age * 3, 0);
      this.dummy.updateMatrix();
      this.particleInst.setMatrixAt(i, this.dummy.matrix);
      this.particleInst.setColorAt(i, this.scratchColor.setHex(p.colorHex));
    }

    if (anyParticleUpdated) {
      this.particleInst.instanceMatrix.needsUpdate = true;
      if (this.particleInst.instanceColor) {
        this.particleInst.instanceColor.needsUpdate = true;
      }
    }
  }
}
