import * as THREE from 'three';
import { TankPhysicsState, TankSpec } from './types';

export interface TankMeshRig {
  rootGroup: THREE.Group;
  hullGroup: THREE.Group;
  turretGroup: THREE.Group;
  cannonPivotGroup: THREE.Group;
  cannonRecoilGroup: THREE.Group;
  muzzleFlashMesh: THREE.Mesh;
  leftWheels: THREE.Object3D[];
  rightWheels: THREE.Object3D[];
  leftTrackTex: THREE.CanvasTexture;
  rightTrackTex: THREE.CanvasTexture;
}

/**
 * Generates a procedural tileable caterpillar tread texture with cleats and metallic ribs.
 */
function createTrackCanvasTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1c1917';
  ctx.fillRect(0, 0, 128, 128);

  // Horizontal tread plates
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = '#292524';
    ctx.fillRect(4, y + 2, 120, 10);
    ctx.fillStyle = '#44403c';
    ctx.fillRect(8, y + 4, 112, 4);
    ctx.fillStyle = '#0c0a09';
    ctx.fillRect(0, y + 13, 128, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a realistic military angular camouflage & brushed armor plate texture.
 */
function createArmorTexture(
  baseHex: number,
  secondaryHex: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const baseColor = new THREE.Color(baseHex);
  const secColor = new THREE.Color(secondaryHex);

  ctx.fillStyle = `#${baseColor.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  // Angular military woodland/desert splinter polygon patches
  ctx.fillStyle = `#${secColor.getHexString()}`;
  ctx.beginPath();
  ctx.moveTo(0, 40);
  ctx.lineTo(110, 15);
  ctx.lineTo(145, 85);
  ctx.lineTo(45, 115);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(130, 140);
  ctx.lineTo(256, 110);
  ctx.lineTo(256, 220);
  ctx.lineTo(155, 245);
  ctx.closePath();
  ctx.fill();

  // Subtle brushed metal grain lines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  for (let y = 0; y < 256; y += 4) {
    ctx.fillRect(0, y, 256, 1);
  }

  // Subtle armor plate bevel border
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 248);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.35, 0.35);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a soft radial alpha-feathered contact shadow texture.
 */
function createSoftShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.32)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  return new THREE.CanvasTexture(canvas);
}

/**
 * Builds a 12-part procedural 3D Tank hierarchy grounded at bottom-center (y = 0).
 */
export function buildCompositeTankMesh(
  spec: TankSpec,
  maxAnisotropy = 4
): TankMeshRig {
  const rootGroup = new THREE.Group();
  const hullGroup = new THREE.Group();
  rootGroup.add(hullGroup);

  const armorTex = createArmorTexture(
    spec.primaryColor,
    spec.secondaryColor,
    maxAnisotropy
  );
  const leftTrackTex = createTrackCanvasTexture(maxAnisotropy);
  const rightTrackTex = createTrackCanvasTexture(maxAnisotropy);

  // Materials with deliberate roughness/metalness contrast (>= 0.25 variance)
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: armorTex,
    roughness: 0.68,
    metalness: 0.28,
  });

  const trimMetalMat = new THREE.MeshStandardMaterial({
    color: spec.secondaryColor,
    roughness: 0.38,
    metalness: 0.75,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    roughness: 0.3,
    metalness: 0.5,
  });

  const opticGlassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.9,
  });

  const leftTrackMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leftTrackTex,
    roughness: 0.85,
    metalness: 0.2,
  });

  const rightTrackMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: rightTrackTex,
    roughness: 0.85,
    metalness: 0.2,
  });

  // 0. Soft radial contact shadow plane attached to hullGroup so it aligns with slope
  const shadowGeo = new THREE.PlaneGeometry(4.2, 5.6);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createSoftShadowTexture(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.03;
  hullGroup.add(shadowMesh);

  // 1. Primary Sloped Armored Hull (ExtrudeGeometry side profile)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.2, 0.35);
  hullShape.lineTo(1.9, 0.35);
  hullShape.lineTo(2.45, 0.72); // Lower glacis plate
  hullShape.lineTo(1.75, 1.12); // Upper glacis slope
  hullShape.lineTo(-1.85, 1.15); // Top deck
  hullShape.lineTo(-2.35, 0.85); // Rear engine slope
  hullShape.closePath();

  const hullExtrude = new THREE.ExtrudeGeometry(hullShape, {
    depth: 2.1,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  // Rotate so X is width, Y is height, -Z is forward
  hullExtrude.rotateY(Math.PI / 2);
  hullExtrude.translate(-1.05, 0, 0);
  const hullMesh = new THREE.Mesh(hullExtrude, hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  hullGroup.add(hullMesh);

  // 2. Reactive Armor Side Skirts & Fender Guards
  const skirtGeo = new THREE.BoxGeometry(0.18, 0.42, 4.4);
  const leftSkirt = new THREE.Mesh(skirtGeo, hullMat);
  leftSkirt.position.set(-1.42, 0.72, 0);
  leftSkirt.castShadow = true;
  hullGroup.add(leftSkirt);

  const rightSkirt = new THREE.Mesh(skirtGeo, hullMat);
  rightSkirt.position.set(1.42, 0.72, 0);
  rightSkirt.castShadow = true;
  hullGroup.add(rightSkirt);

  // Accent stripe on side skirts
  const stripeGeo = new THREE.BoxGeometry(0.2, 0.1, 1.8);
  const leftStripe = new THREE.Mesh(stripeGeo, accentMat);
  leftStripe.position.set(-1.43, 0.78, -0.4);
  hullGroup.add(leftStripe);
  const rightStripe = new THREE.Mesh(stripeGeo, accentMat);
  rightStripe.position.set(1.43, 0.78, -0.4);
  hullGroup.add(rightStripe);

  // 3. Left & Right Caterpillar Track Housings
  const trackGeo = new THREE.BoxGeometry(0.54, 0.64, 4.35);
  const leftTrackMesh = new THREE.Mesh(trackGeo, leftTrackMat);
  leftTrackMesh.position.set(-1.22, 0.34, 0);
  leftTrackMesh.castShadow = true;
  leftTrackMesh.receiveShadow = true;
  hullGroup.add(leftTrackMesh);

  const rightTrackMesh = new THREE.Mesh(trackGeo, rightTrackMat);
  rightTrackMesh.position.set(1.22, 0.34, 0);
  rightTrackMesh.castShadow = true;
  rightTrackMesh.receiveShadow = true;
  hullGroup.add(rightTrackMesh);

  // 4. Twelve Animated Road Wheels & Drive Sprockets (6 per side)
  const leftWheels: THREE.Object3D[] = [];
  const rightWheels: THREE.Object3D[] = [];
  const wheelCylinder = new THREE.CylinderGeometry(0.28, 0.28, 0.58, 14);
  wheelCylinder.rotateZ(Math.PI / 2);
  const wheelHubGeo = new THREE.BoxGeometry(0.62, 0.12, 0.38);

  const wheelZPositions = [-1.75, -1.05, -0.35, 0.35, 1.05, 1.75];
  for (const wz of wheelZPositions) {
    const lwGroup = new THREE.Group();
    lwGroup.position.set(-1.22, 0.3, wz);
    const lwMesh = new THREE.Mesh(wheelCylinder, trimMetalMat);
    const lwHub = new THREE.Mesh(wheelHubGeo, accentMat);
    lwGroup.add(lwMesh, lwHub);
    hullGroup.add(lwGroup);
    leftWheels.push(lwGroup);

    const rwGroup = new THREE.Group();
    rwGroup.position.set(1.22, 0.3, wz);
    const rwMesh = new THREE.Mesh(wheelCylinder, trimMetalMat);
    const rwHub = new THREE.Mesh(wheelHubGeo, accentMat);
    rwGroup.add(rwMesh, rwHub);
    hullGroup.add(rwGroup);
    rightWheels.push(rwGroup);
  }

  // 5. Rear Engine Cooling Grille & Twin Exhaust Mufflers
  const grilleGeo = new THREE.BoxGeometry(1.5, 0.12, 1.1);
  const grilleMesh = new THREE.Mesh(grilleGeo, trimMetalMat);
  grilleMesh.position.set(0, 1.15, 1.35);
  hullGroup.add(grilleMesh);

  const exhaustGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.7, 10);
  exhaustGeo.rotateZ(Math.PI / 2);
  const exhaustMesh = new THREE.Mesh(exhaustGeo, trimMetalMat);
  exhaustMesh.position.set(0, 0.88, 2.28);
  hullGroup.add(exhaustMesh);

  // 6. Front Tactical LED Headlights
  const lampGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.14, 12);
  lampGeo.rotateX(Math.PI / 2);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 0.9,
    roughness: 0.15,
  });
  const leftLamp = new THREE.Mesh(lampGeo, lampMat);
  leftLamp.position.set(-0.85, 0.92, -2.18);
  hullGroup.add(leftLamp);

  const rightLamp = new THREE.Mesh(lampGeo, lampMat);
  rightLamp.position.set(0.85, 0.92, -2.18);
  hullGroup.add(rightLamp);

  // 7. Rotating Beveled Armored Turret Group
  const turretGroup = new THREE.Group();
  turretGroup.position.set(0, 1.18, 0.05);
  hullGroup.add(turretGroup);

  const turretShape = new THREE.Shape();
  turretShape.moveTo(-0.85, -1.1); // Front left wedge
  turretShape.lineTo(0.85, -1.1); // Front right wedge
  turretShape.lineTo(1.08, -0.15);
  turretShape.lineTo(0.92, 1.25); // Rear bustle
  turretShape.lineTo(-0.92, 1.25);
  turretShape.lineTo(-1.08, -0.15);
  turretShape.closePath();

  const turretExtrude = new THREE.ExtrudeGeometry(turretShape, {
    depth: 0.58,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  turretExtrude.rotateX(Math.PI / 2);
  turretExtrude.translate(0, 0.58, 0);
  const turretBodyMesh = new THREE.Mesh(turretExtrude, hullMat);
  turretBodyMesh.castShadow = true;
  turretBodyMesh.receiveShadow = true;
  turretGroup.add(turretBodyMesh);

  // 8. Commander Cupola Hatch, Optical Periscope Visor & Whip Antenna
  const cupolaGeo = new THREE.CylinderGeometry(0.34, 0.38, 0.24, 16);
  const cupolaMesh = new THREE.Mesh(cupolaGeo, trimMetalMat);
  cupolaMesh.position.set(0.42, 0.72, 0.25);
  cupolaMesh.castShadow = true;
  turretGroup.add(cupolaMesh);

  const visorGeo = new THREE.BoxGeometry(0.36, 0.14, 0.22);
  const visorMesh = new THREE.Mesh(visorGeo, opticGlassMat);
  visorMesh.position.set(-0.44, 0.68, -0.62);
  turretGroup.add(visorMesh);

  const antennaGeo = new THREE.CylinderGeometry(0.015, 0.025, 1.65, 8);
  const antennaMesh = new THREE.Mesh(antennaGeo, trimMetalMat);
  antennaMesh.position.set(-0.68, 1.4, 0.95);
  turretGroup.add(antennaMesh);

  // 9. Cannon Pivot Group & Heavy Gun Mantlet
  const cannonPivotGroup = new THREE.Group();
  cannonPivotGroup.position.set(0, 0.34, -1.05);
  turretGroup.add(cannonPivotGroup);

  const mantletGeo = new THREE.BoxGeometry(0.76, 0.42, 0.44);
  const mantletMesh = new THREE.Mesh(mantletGeo, trimMetalMat);
  mantletMesh.castShadow = true;
  cannonPivotGroup.add(mantletMesh);

  // 10. Cannon Recoil Group & LatheGeometry Barrel(s) with Bore Evacuator + Muzzle Brake
  const cannonRecoilGroup = new THREE.Group();
  cannonPivotGroup.add(cannonRecoilGroup);

  const lathePoints = [
    new THREE.Vector2(0.13, 0),
    new THREE.Vector2(0.12, 1.1),
    new THREE.Vector2(0.16, 1.25), // Bore evacuator bulge
    new THREE.Vector2(0.16, 1.75),
    new THREE.Vector2(0.105, 1.85),
    new THREE.Vector2(0.1, 3.1),
    new THREE.Vector2(0.165, 3.2), // Slotted muzzle brake
    new THREE.Vector2(0.165, 3.45),
    new THREE.Vector2(0.06, 3.45),
  ];
  const barrelGeo = new THREE.LatheGeometry(lathePoints, 16);
  barrelGeo.rotateX(-Math.PI / 2); // Point along -Z

  if (spec.barrelCount === 2) {
    const leftBarrel = new THREE.Mesh(barrelGeo, trimMetalMat);
    leftBarrel.position.set(-0.22, 0, -0.1);
    leftBarrel.castShadow = true;
    cannonRecoilGroup.add(leftBarrel);

    const rightBarrel = new THREE.Mesh(barrelGeo, trimMetalMat);
    rightBarrel.position.set(0.22, 0, -0.1);
    rightBarrel.castShadow = true;
    cannonRecoilGroup.add(rightBarrel);
  } else {
    const mainBarrel = new THREE.Mesh(barrelGeo, trimMetalMat);
    mainBarrel.position.set(0, 0, -0.1);
    mainBarrel.castShadow = true;
    cannonRecoilGroup.add(mainBarrel);
  }

  // 11. Muzzle Flash Cone at tip of barrel
  const flashGeo = new THREE.ConeGeometry(0.42, 1.1, 12);
  flashGeo.rotateX(-Math.PI / 2);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.92,
  });
  const muzzleFlashMesh = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlashMesh.position.set(0, 0, -3.75);
  muzzleFlashMesh.visible = false;
  cannonRecoilGroup.add(muzzleFlashMesh);

  return {
    rootGroup,
    hullGroup,
    turretGroup,
    cannonPivotGroup,
    cannonRecoilGroup,
    muzzleFlashMesh,
    leftWheels,
    rightWheels,
    leftTrackTex,
    rightTrackTex,
  };
}

/**
 * Applies TankPhysicsState transforms to the 3D TankMeshRig without GC allocations.
 */
export function syncTankRigToState(
  rig: TankMeshRig,
  state: TankPhysicsState,
  muzzleFlashTimer: number
) {
  rig.rootGroup.position.set(state.x, state.y, state.z);
  rig.rootGroup.rotation.set(0, state.heading, 0);

  // Apply terrain slope pitch and roll to hullGroup
  rig.hullGroup.rotation.set(state.pitch, 0, state.roll);

  // Relative turret yaw inside hullGroup
  const relativeTurretYaw = state.turretYaw - state.heading;
  rig.turretGroup.rotation.set(0, relativeTurretYaw, 0);

  // Cannon elevation pitch
  rig.cannonPivotGroup.rotation.set(state.cannonPitch, 0, 0);

  // Cannon recoil kickback along +Z
  rig.cannonRecoilGroup.position.set(0, 0, state.recoilOffset);

  // Muzzle flash visibility
  rig.muzzleFlashMesh.visible = muzzleFlashTimer > 0;
  if (muzzleFlashTimer > 0) {
    const s = 0.8 + muzzleFlashTimer * 4;
    rig.muzzleFlashMesh.scale.set(s, s, s);
  }

  // Animate road wheels & track UVs
  for (const w of rig.leftWheels) {
    w.rotation.x = -state.wheelAngleLeft;
  }
  for (const w of rig.rightWheels) {
    w.rotation.x = -state.wheelAngleRight;
  }
  rig.leftTrackTex.offset.y = state.trackOffsetLeft;
  rig.rightTrackTex.offset.y = state.trackOffsetRight;
}
