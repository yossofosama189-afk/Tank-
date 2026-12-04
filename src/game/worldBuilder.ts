import * as THREE from 'three';
import {
  WORLD_HALF_SIZE,
  getRoadFactor,
  getSurfaceBiome,
  getTerrainHeight,
} from './terrainMath';
import {
  AtmosphereId,
  CheckpointEntity,
  GameModeId,
  ObstacleEntity,
  RewardCrateEntity,
  TargetEntity,
} from './types';

export interface WorldSceneObjects {
  terrainMesh: THREE.Mesh;
  obstacles: ObstacleEntity[];
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
}

/**
 * Generates a tileable grayscale surface micro-relief texture for terrain bump/roughness.
 */
function createTerrainMicroReliefTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = Math.floor(105 + Math.random() * 55);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(48, 48);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Builds the 3D terrain mesh, InstancedMesh forests & rocks, military training compound,
 * abandoned buildings, and directional/hemisphere lighting rig.
 */
export function buildOpenWorldEnvironment(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): WorldSceneObjects {
  const obstacles: ObstacleEntity[] = [];

  // 1. Lighting & Atmosphere Setup (Warm key sun + Cool HemisphereLight fill)
  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x785c3c, 0.85);
  hemiLight.position.set(0, 80, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
  sunLight.position.set(65, 95, 55);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    const d = 85;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 240;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
  }
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Back rim directional light (unshadowed for 3-point separation)
  const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.55);
  rimLight.position.set(-60, 45, -70);
  scene.add(rimLight);

  // 2. Sculpted 3D Terrain Mesh with Vertex Coloring (Sand, Grass, Mountain Rock, Paved Road)
  const size = WORLD_HALF_SIZE * 2;
  const segments = 128;
  const terrainGeo = new THREE.PlaneGeometry(size, size, segments, segments);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);

  const cRoad = new THREE.Color(0x3f3f46);
  const cRoadShoulder = new THREE.Color(0x856d4d);
  const cSand = new THREE.Color(0xd4a96a);
  const cGrass = new THREE.Color(0x557343);
  const cRock = new THREE.Color(0x6b6661);
  const scratchColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTerrainHeight(x, z);
    posAttr.setY(i, y);

    const rf = getRoadFactor(x, z);
    const biome = getSurfaceBiome(x, z);

    if (rf > 0.65) {
      scratchColor.copy(cRoad);
    } else if (rf > 0.15) {
      scratchColor.copy(cSand).lerp(cRoadShoulder, rf);
    } else if (biome === 'rock') {
      scratchColor.copy(cRock);
    } else if (biome === 'grass') {
      scratchColor.copy(cGrass).lerp(cSand, 0.22);
    } else {
      scratchColor.copy(cSand);
    }

    // Subtle elevation shading variation
    const shade = 0.92 + Math.sin(x * 0.08 + z * 0.08) * 0.06;
    colors[i * 3] = Math.min(1, scratchColor.r * shade);
    colors[i * 3 + 1] = Math.min(1, scratchColor.g * shade);
    colors[i * 3 + 2] = Math.min(1, scratchColor.b * shade);
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const microBump = createTerrainMicroReliefTexture(maxAnisotropy);
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: microBump,
    bumpScale: 0.15,
    roughness: 0.88,
    metalness: 0.05,
  });

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 3. InstancedMesh Trees (Composite Trunk + Dual Layered Canopy Cones)
  const treeCoords: Array<{ x: number; z: number; scale: number }> = [];
  for (let i = 0; i < 85; i++) {
    const angle = (i / 85) * Math.PI * 2 + (i % 5) * 0.3;
    const radius = 28 + ((i * 19) % 85);
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;

    // Keep roads and central spawn area clear
    if (getRoadFactor(tx, tz) > 0.15) continue;
    if (Math.hypot(tx, tz - 42) < 16) continue;

    const scale = 0.85 + ((i * 7) % 35) / 100;
    treeCoords.push({ x: tx, z: tz, scale });
    obstacles.push({
      id: `tree-${i}`,
      type: 'tree',
      x: tx,
      y: getTerrainHeight(tx, tz),
      z: tz,
      radius: 1.0 * scale,
      height: 5.5 * scale,
      isHazard: false,
      damage: 0,
    });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 2.2, 8);
  trunkGeo.translate(0, 1.1, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4033,
    roughness: 0.9,
    metalness: 0.05,
  });

  const lowerCanopyGeo = new THREE.ConeGeometry(1.75, 3.2, 9);
  lowerCanopyGeo.translate(0, 3.1, 0);
  const upperCanopyGeo = new THREE.ConeGeometry(1.25, 2.6, 9);
  upperCanopyGeo.translate(0, 4.7, 0);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.8,
    metalness: 0.05,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const lowerCanopyInst = new THREE.InstancedMesh(
    lowerCanopyGeo,
    canopyMat,
    treeCoords.length
  );
  const upperCanopyInst = new THREE.InstancedMesh(
    upperCanopyGeo,
    canopyMat,
    treeCoords.length
  );

  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();

  treeCoords.forEach((t, idx) => {
    const ty = getTerrainHeight(t.x, t.z);
    dummy.position.set(t.x, ty, t.z);
    dummy.rotation.set(0, idx * 1.1, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(idx, dummy.matrix);
    lowerCanopyInst.setMatrixAt(idx, dummy.matrix);
    upperCanopyInst.setMatrixAt(idx, dummy.matrix);

    const gShift = 0.85 + (idx % 5) * 0.06;
    tintColor.setRGB(0.24 * gShift, 0.42 * gShift, 0.2 * gShift);
    lowerCanopyInst.setColorAt(idx, tintColor);
    upperCanopyInst.setColorAt(idx, tintColor.clone().multiplyScalar(1.12));
  });

  trunkInst.instanceMatrix.needsUpdate = true;
  lowerCanopyInst.instanceMatrix.needsUpdate = true;
  upperCanopyInst.instanceMatrix.needsUpdate = true;
  if (lowerCanopyInst.instanceColor) lowerCanopyInst.instanceColor.needsUpdate = true;
  if (upperCanopyInst.instanceColor) upperCanopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  lowerCanopyInst.computeBoundingSphere();
  upperCanopyInst.computeBoundingSphere();
  trunkInst.castShadow = !isSoftwareGl;
  lowerCanopyInst.castShadow = !isSoftwareGl;
  scene.add(trunkInst, lowerCanopyInst, upperCanopyInst);

  // 4. InstancedMesh Boulders & Craggy Rock Outcrops
  const rockCoords: Array<{ x: number; z: number; scale: number }> = [];
  for (let i = 0; i < 55; i++) {
    const angle = (i / 55) * Math.PI * 2 + 0.4;
    const radius = 36 + ((i * 23) % 78);
    const rx = Math.cos(angle) * radius;
    const rz = Math.sin(angle) * radius;
    if (getRoadFactor(rx, rz) > 0.2) continue;
    if (Math.hypot(rx, rz - 42) < 18) continue;

    const scale = 1.1 + (i % 4) * 0.45;
    rockCoords.push({ x: rx, z: rz, scale });
    obstacles.push({
      id: `rock-${i}`,
      type: 'rock',
      x: rx,
      y: getTerrainHeight(rx, rz),
      z: rz,
      radius: 1.45 * scale,
      height: 2.2 * scale,
      isHazard: false,
      damage: 0,
    });
  }

  const rockGeo = new THREE.DodecahedronGeometry(1.5, 0);
  rockGeo.translate(0, 0.9, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.08,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCoords.length);

  rockCoords.forEach((r, idx) => {
    const ry = getTerrainHeight(r.x, r.z);
    dummy.position.set(r.x, ry, r.z);
    dummy.rotation.set((idx % 3) * 0.3, idx * 0.9, (idx % 2) * 0.2);
    dummy.scale.set(r.scale, r.scale * 0.78, r.scale * 1.1);
    dummy.updateMatrix();
    rockInst.setMatrixAt(idx, dummy.matrix);

    const shade = 0.42 + (idx % 4) * 0.07;
    tintColor.setRGB(shade + 0.05, shade + 0.02, shade - 0.02);
    rockInst.setColorAt(idx, tintColor);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  rockInst.castShadow = !isSoftwareGl;
  rockInst.receiveShadow = true;
  scene.add(rockInst);

  // 5. Military Structures, Radar Landmark Tower & Abandoned Buildings (Composite 3D Groups)
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.85,
    metalness: 0.12,
  });
  const bunkerRoofMat = new THREE.MeshStandardMaterial({
    color: 0x57534e,
    roughness: 0.7,
    metalness: 0.3,
  });
  const metalStrutMat = new THREE.MeshStandardMaterial({
    color: 0x3f3f46,
    roughness: 0.4,
    metalness: 0.75,
  });
  const warningStripeMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.45,
    metalness: 0.3,
  });

  // 5a. Tall Communications & Radar Watchtower at (14, 10) — framed in initial spawn camera vista!
  const towerX = 15;
  const towerZ = 6;
  const towerY = getTerrainHeight(towerX, towerZ);
  const towerGroup = new THREE.Group();
  towerGroup.position.set(towerX, towerY, towerZ);

  const baseBunker = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 3.2, 5.2),
    concreteMat
  );
  baseBunker.position.y = 1.6;
  baseBunker.castShadow = !isSoftwareGl;
  baseBunker.receiveShadow = true;
  towerGroup.add(baseBunker);

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 1.3, 11, 8),
    metalStrutMat
  );
  mast.position.y = 8.5;
  mast.castShadow = !isSoftwareGl;
  towerGroup.add(mast);

  const obsDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, 2.1, 1.8, 8),
    bunkerRoofMat
  );
  obsDeck.position.y = 14.2;
  towerGroup.add(obsDeck);

  const radarDish = new THREE.Mesh(
    new THREE.ConeGeometry(1.9, 1.1, 14, 1, true),
    warningStripeMat
  );
  radarDish.rotation.x = Math.PI / 3;
  radarDish.position.set(0, 16.4, 0);
  towerGroup.add(radarDish);

  scene.add(towerGroup);
  obstacles.push({
    id: 'radar-tower',
    type: 'building',
    x: towerX,
    y: towerY,
    z: towerZ,
    radius: 3.2,
    height: 17,
    isHazard: false,
    damage: 0,
  });

  // 5b. Abandoned Military Outpost Buildings & Supply Hangars
  const buildingSites = [
    { x: -24, z: 12, w: 7.5, d: 6.0, h: 4.4, rot: 0.15 },
    { x: -34, z: -26, w: 8.5, d: 6.5, h: 5.0, rot: -0.4 },
    { x: 32, z: -22, w: 7.0, d: 7.0, h: 4.6, rot: 0.3 },
    { x: -16, z: -64, w: 9.0, d: 6.0, h: 4.8, rot: 0.05 },
    { x: 44, z: 24, w: 6.5, d: 5.5, h: 4.2, rot: -0.25 },
  ];

  buildingSites.forEach((b, idx) => {
    const by = getTerrainHeight(b.x, b.z);
    const bGroup = new THREE.Group();
    bGroup.position.set(b.x, by, b.z);
    bGroup.rotation.y = b.rot;

    // Main masonry walls
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(b.w, b.h, b.d),
      concreteMat
    );
    body.position.y = b.h / 2;
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = true;
    bGroup.add(body);

    // Overhanging roof slab + parapet trim
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 0.6, 0.45, b.d + 0.6),
      bunkerRoofMat
    );
    roof.position.y = b.h + 0.22;
    bGroup.add(roof);

    // Framed doorway jambs on front facade
    const leftJamb = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 2.6, 0.45),
      metalStrutMat
    );
    leftJamb.position.set(-1.1, 1.3, b.d / 2 + 0.15);
    const rightJamb = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 2.6, 0.45),
      metalStrutMat
    );
    rightJamb.position.set(1.1, 1.3, b.d / 2 + 0.15);
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.4, 0.5),
      warningStripeMat
    );
    lintel.position.set(0, 2.7, b.d / 2 + 0.15);
    bGroup.add(leftJamb, rightJamb, lintel);

    scene.add(bGroup);
    obstacles.push({
      id: `building-${idx}`,
      type: 'building',
      x: b.x,
      y: by,
      z: b.z,
      radius: Math.max(b.w, b.d) * 0.54,
      height: b.h,
      isHazard: false,
      damage: 0,
    });
  });

  return {
    terrainMesh,
    obstacles,
    sunLight,
    hemiLight,
  };
}

/**
 * Updates sky background, fog, and light colors when the user switches Atmosphere ('day' | 'sunset' | 'night').
 */
export function applyAtmospherePreset(
  scene: THREE.Scene,
  sunLight: THREE.DirectionalLight,
  hemiLight: THREE.HemisphereLight,
  atmosphere: AtmosphereId
) {
  if (atmosphere === 'day') {
    const skyHex = 0x87b8d4;
    scene.background = new THREE.Color(skyHex);
    scene.fog = new THREE.FogExp2(skyHex, 0.0052);
    sunLight.color.setHex(0xfff4d6);
    sunLight.intensity = 2.2;
    sunLight.position.set(65, 95, 55);
    hemiLight.color.setHex(0xbae6fd);
    hemiLight.groundColor.setHex(0x785c3c);
    hemiLight.intensity = 0.9;
  } else if (atmosphere === 'sunset') {
    const skyHex = 0xd97742;
    scene.background = new THREE.Color(skyHex);
    scene.fog = new THREE.FogExp2(skyHex, 0.0062);
    sunLight.color.setHex(0xff9e44);
    sunLight.intensity = 2.4;
    sunLight.position.set(95, 38, 40);
    hemiLight.color.setHex(0xfdba74);
    hemiLight.groundColor.setHex(0x451a03);
    hemiLight.intensity = 0.75;
  } else {
    const skyHex = 0x0f172a;
    scene.background = new THREE.Color(skyHex);
    scene.fog = new THREE.FogExp2(skyHex, 0.0072);
    sunLight.color.setHex(0x93c5fd);
    sunLight.intensity = 1.15;
    sunLight.position.set(-40, 75, -35);
    hemiLight.color.setHex(0x38bdf8);
    hemiLight.groundColor.setHex(0x1e293b);
    hemiLight.intensity = 0.65;
  }
}

/**
 * Generates mode-specific targets, waypoints, supply crates, and anti-tank mines.
 */
export function createMissionEntities(modeId: GameModeId): {
  targets: TargetEntity[];
  checkpoints: CheckpointEntity[];
  crates: RewardCrateEntity[];
  extraObstacles: ObstacleEntity[];
} {
  const targets: TargetEntity[] = [];
  const checkpoints: CheckpointEntity[] = [];
  const crates: RewardCrateEntity[] = [];
  const extraObstacles: ObstacleEntity[] = [];

  const addTarget = (
    id: string,
    type: TargetEntity['type'],
    x: number,
    z: number,
    patrolRadius = 0,
    patrolSpeed = 0
  ) => {
    const y = getTerrainHeight(x, z);
    const maxHealth =
      type === 'static_board'
        ? 45
        : type === 'moving_armor'
          ? 90
          : type === 'hostile_turret'
            ? 110
            : 120;
    targets.push({
      id,
      type,
      x,
      y,
      z,
      baseX: x,
      baseZ: z,
      patrolRadius,
      patrolSpeed,
      patrolPhase: Math.random() * Math.PI * 2,
      radius: type === 'static_board' ? 1.9 : 2.3,
      health: maxHealth,
      maxHealth,
      destroyed: false,
      hitFlashTimer: 0,
      koTimer: 0,
      points:
        type === 'static_board'
          ? 120
          : type === 'moving_armor'
            ? 200
            : 280,
      canShoot: type === 'hostile_turret' || type === 'scout_tank',
      fireCooldown: 2.5 + Math.random() * 2.5,
      windupTimer: 0,
      heading: 0,
    });
  };

  const addCheckpoint = (index: number, x: number, z: number, radius = 4.6) => {
    checkpoints.push({
      id: `cp-${index}`,
      index,
      x,
      y: getTerrainHeight(x, z),
      z,
      radius,
      reached: false,
    });
  };

  const addCrate = (
    id: string,
    x: number,
    z: number,
    type: RewardCrateEntity['type'] = 'ammo_credit',
    credits = 60
  ) => {
    crates.push({
      id,
      x,
      y: getTerrainHeight(x, z),
      z,
      radius: 1.8,
      collected: false,
      credits,
      type,
    });
  };

  if (modeId === 'training') {
    // 4 Guided Waypoints along the central road + 6 Practice Targets
    addCheckpoint(0, 0, 22);
    addCheckpoint(1, -6, -4);
    addCheckpoint(2, 10, -28);
    addCheckpoint(3, 0, -52);

    addTarget('tr-1', 'static_board', -10, 16);
    addTarget('tr-2', 'static_board', 9, 14);
    addTarget('tr-3', 'static_board', -14, -8);
    addTarget('tr-4', 'moving_armor', 14, -14, 8, 0.8);
    addTarget('tr-5', 'static_board', -10, -36);
    addTarget('tr-6', 'moving_armor', 12, -45, 10, 0.9);

    addCrate('cr-1', 4, 8, 'ammo_credit', 75);
    addCrate('cr-2', -8, -18, 'star_medal', 100);
    addCrate('cr-3', 6, -40, 'repair', 80);
  } else if (modeId === 'target_shooting') {
    // 12 Tactical Targets in Firing Valley
    const targetCoords: Array<[number, number, TargetEntity['type'], number, number]> = [
      [-8, 12, 'static_board', 0, 0],
      [6, 10, 'static_board', 0, 0],
      [-22, 4, 'static_board', 0, 0],
      [18, 0, 'moving_armor', 9, 1.0],
      [-12, -12, 'moving_armor', 10, 1.1],
      [4, -18, 'hostile_turret', 0, 0],
      [-28, -22, 'static_board', 0, 0],
      [24, -26, 'moving_armor', 11, 1.15],
      [0, -35, 'scout_tank', 12, 3.8],
      [-18, -42, 'hostile_turret', 0, 0],
      [15, -48, 'moving_armor', 9, 1.2],
      [0, -58, 'scout_tank', 14, 4.2],
    ];
    targetCoords.forEach((tc, i) => {
      addTarget(`ts-${i}`, tc[2], tc[0], tc[1], tc[3], tc[4]);
    });

    addCrate('cr-ts-1', -4, 0, 'repair', 70);
    addCrate('cr-ts-2', 10, -20, 'ammo_credit', 90);
    addCrate('cr-ts-3', -10, -34, 'star_medal', 120);
    addCrate('cr-ts-4', 4, -50, 'repair', 90);
  } else if (modeId === 'obstacle_challenge') {
    // 7 Hazard Checkpoints + Mines + Concrete Barriers
    const wpCoords: Array<[number, number]> = [
      [18, 28],
      [6, 8],
      [-12, -6],
      [-4, -26],
      [16, -40],
      [2, -60],
      [-18, -74],
    ];
    wpCoords.forEach((pt, idx) => addCheckpoint(idx, pt[0], pt[1]));

    // Place anti-tank mines near checkpoints
    const mineCoords: Array<[number, number]> = [
      [22, 36],
      [12, 18],
      [0, 2],
      [-8, -16],
      [6, -32],
      [10, -50],
      [-8, -66],
      [-15, -20],
      [18, -12],
    ];
    mineCoords.forEach((mc, idx) => {
      extraObstacles.push({
        id: `mine-${idx}`,
        type: 'mine',
        x: mc[0],
        y: getTerrainHeight(mc[0], mc[1]),
        z: mc[1],
        radius: 1.35,
        height: 0.3,
        isHazard: true,
        damage: 28,
        triggered: false,
      });
    });

    addTarget('obs-t1', 'hostile_turret', -2, 16);
    addTarget('obs-t2', 'static_board', -18, -12);
    addTarget('obs-t3', 'hostile_turret', 22, -32);
    addTarget('obs-t4', 'scout_tank', -6, -52, 10, 3.5);

    addCrate('cr-ob-1', 12, 20, 'repair', 80);
    addCrate('cr-ob-2', -6, -12, 'ammo_credit', 90);
    addCrate('cr-ob-3', 10, -45, 'repair', 80);
    addCrate('cr-ob-4', -12, -68, 'star_medal', 140);
  } else if (modeId === 'time_trial') {
    // 8 High-Speed Checkpoints forming a grand circuit
    const circuit: Array<[number, number]> = [
      [0, 34],
      [-12, 8],
      [-32, -14],
      [-18, -44],
      [12, -56],
      [38, -32],
      [42, 4],
      [18, 30],
    ];
    circuit.forEach((pt, idx) => addCheckpoint(idx, pt[0], pt[1], 5.5));

    circuit.forEach((pt, idx) => {
      if (idx % 2 === 1) {
        addCrate(`cr-tt-${idx}`, pt[0] + 3, pt[1], 'star_medal', 85);
      }
    });
  } else {
    // Free Roam Sandbox: 15 targets, 6 waypoints, 10 crates across the entire map
    const roamWaypoints: Array<[number, number]> = [
      [0, 18],
      [-28, -8],
      [28, -14],
      [-20, -48],
      [25, -52],
      [0, -78],
    ];
    roamWaypoints.forEach((pt, idx) => addCheckpoint(idx, pt[0], pt[1]));

    for (let i = 0; i < 15; i++) {
      const angle = (i / 15) * Math.PI * 2;
      const dist = 24 + (i % 3) * 24;
      const tx = Math.sin(angle) * dist;
      const tz = Math.cos(angle) * dist - 15;
      const types: TargetEntity['type'][] = [
        'static_board',
        'moving_armor',
        'hostile_turret',
        'scout_tank',
      ];
      const tType = types[i % types.length];
      addTarget(`fr-t-${i}`, tType, tx, tz, 10, tType === 'scout_tank' ? 3.6 : 0.95);
    }

    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2 + 0.3;
      const dist = 18 + (i % 4) * 18;
      const cx = Math.cos(angle) * dist;
      const cz = Math.sin(angle) * dist - 10;
      const cTypes: RewardCrateEntity['type'][] = [
        'ammo_credit',
        'repair',
        'star_medal',
      ];
      addCrate(`fr-cr-${i}`, cx, cz, cTypes[i % 3], 90);
    }
  }

  return { targets, checkpoints, crates, extraObstacles };
}
