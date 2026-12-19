import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SpriteLabel } from './pixel-font.js';

const FLOOR_TOP = 0.13;
const FACING_YAW = { down: 0, right: Math.PI / 2, up: Math.PI, left: -Math.PI / 2 };
const KEY_COLORS = { r: '#ff5f6d', b: '#4aa8ff', y: '#ffd34e', g: '#4bff9e' };
const FORCE_CHAR = { ForceN: '^', ForceW: '<', ForceS: 'v', ForceE: '>' };

function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.35, ...opts });
}

export function createNativeMaterials() {
  const mats = {
    dirtBase: std('#33241b', { roughness: 0.78, metalness: 0.05 }),
    dirtTop: std('#6b472c', { roughness: 0.85, metalness: 0.04 }),
    dirtClump: std('#4c321f', { roughness: 0.9, metalness: 0.02 }),
    dirtWallBase: std('#3b291c', { roughness: 0.82, metalness: 0.06 }),
    dirtWallCap: std('#7a5532', { roughness: 0.86, metalness: 0.04, emissive: '#5c3416', emissiveIntensity: 0.15 }),
    gravelBase: std('#343c43', { roughness: 0.76, metalness: 0.16 }),
    gravelTop: std('#77858d', { roughness: 0.62, metalness: 0.28 }),
    gravelStone: std('#59666e', { roughness: 0.72, metalness: 0.2 }),
    iceBase: std('#4a8db8', { roughness: 0.18, metalness: 0.35, emissive: '#185a80', emissiveIntensity: 0.34 }),
    iceTop: std('#a9edff', { roughness: 0.1, metalness: 0.28, emissive: '#3b9ed2', emissiveIntensity: 0.55, transparent: true, opacity: 0.92 }),
    iceRail: std('#d5f9ff', { roughness: 0.12, metalness: 0.25, emissive: '#67d7ff', emissiveIntensity: 0.8 }),
    iceBlock: std('#74c6e8', { roughness: 0.12, metalness: 0.22, emissive: '#2d8fc0', emissiveIntensity: 0.5, transparent: true, opacity: 0.94 }),
    iceBlockTrim: std('#e0fbff', { roughness: 0.1, metalness: 0.2, emissive: '#9ae9ff', emissiveIntensity: 0.85 }),
    toggleFloor: std('#14434f', { roughness: 0.25, metalness: 0.6, emissive: '#1cc8e4', emissiveIntensity: 0.48 }),
    toggleFloorTrim: std('#63e8ff', { roughness: 0.2, metalness: 0.45, emissive: '#4fe2ff', emissiveIntensity: 0.9 }),
    toggleWall: std('#105e73', { roughness: 0.22, metalness: 0.55, emissive: '#23cfe8', emissiveIntensity: 0.72, transparent: true, opacity: 0.94 }),
    toggleWallTrim: std('#a5f8ff', { roughness: 0.18, metalness: 0.4, emissive: '#7fecff', emissiveIntensity: 1.0 }),
    blueWall: std('#123c67', { roughness: 0.2, metalness: 0.58, emissive: '#1d6edb', emissiveIntensity: 0.68 }),
    blueWallTrim: std('#59b8ff', { roughness: 0.18, metalness: 0.45, emissive: '#39a8ff', emissiveIntensity: 0.95 }),
    thinWall: std('#8fa6bd', { roughness: 0.25, metalness: 0.72, emissive: '#2f6f99', emissiveIntensity: 0.36 }),
    thinWallGlow: std('#bde9ff', { roughness: 0.18, metalness: 0.45, emissive: '#63cbff', emissiveIntensity: 0.8 }),
    cloneMachine: std('#303a50', { roughness: 0.3, metalness: 0.65, emissive: '#6b4ce0', emissiveIntensity: 0.32 }),
    cloneMachineTrim: std('#b18cff', { roughness: 0.2, metalness: 0.45, emissive: '#a678ff', emissiveIntensity: 0.85 }),
    cloneBlockN: std('#2c5868', { roughness: 0.28, metalness: 0.48, emissive: '#4bd4f2', emissiveIntensity: 0.6 }),
    cloneBlockW: std('#4b3868', { roughness: 0.28, metalness: 0.48, emissive: '#b078ff', emissiveIntensity: 0.6 }),
    cloneBlockS: std('#64492f', { roughness: 0.28, metalness: 0.48, emissive: '#ffa640', emissiveIntensity: 0.6 }),
    cloneBlockE: std('#2f6040', { roughness: 0.28, metalness: 0.48, emissive: '#55e690', emissiveIntensity: 0.6 }),
    cloneBlockTrim: std('#e7f6ff', { roughness: 0.2, metalness: 0.4, emissive: '#b6e9ff', emissiveIntensity: 0.85 }),
    socketBody: std('#263a47', { roughness: 0.32, metalness: 0.7, emissive: '#143b4d', emissiveIntensity: 0.2 }),
    socketTrim: std('#ffd15b', { roughness: 0.2, metalness: 0.55, emissive: '#ffb529', emissiveIntensity: 0.95 }),
    socketCore: new THREE.MeshBasicMaterial({ color: '#ffd15b', toneMapped: false }),
    socketCoreOpen: new THREE.MeshBasicMaterial({ color: '#54f1ff', toneMapped: false }),
    trapPlate: std('#26343f', { roughness: 0.35, metalness: 0.62 }),
    trapJaw: std('#79c9d2', { roughness: 0.24, metalness: 0.55, emissive: '#2b93a5', emissiveIntensity: 0.52 }),
    trapSpike: std('#ff9a5c', { roughness: 0.26, metalness: 0.42, emissive: '#ff6a24', emissiveIntensity: 0.72 }),
    recessedFrame: std('#2d3b44', { roughness: 0.3, metalness: 0.68 }),
    recessedHole: new THREE.MeshBasicMaterial({ color: '#05090d', toneMapped: false }),
    recessedInner: std('#18232b', { roughness: 0.7, metalness: 0.3 }),
    buttonBase: std('#253545', { roughness: 0.3, metalness: 0.62 }),
    buttonPad: {
      green: std('#1c5f45', { roughness: 0.2, metalness: 0.4, emissive: '#39e58f', emissiveIntensity: 0.68 }),
      red: std('#6b2635', { roughness: 0.2, metalness: 0.4, emissive: '#ff4f64', emissiveIntensity: 0.68 }),
      brown: std('#64452f', { roughness: 0.24, metalness: 0.4, emissive: '#c9884f', emissiveIntensity: 0.5 }),
      blue: std('#25406d', { roughness: 0.2, metalness: 0.4, emissive: '#4aa8ff', emissiveIntensity: 0.68 }),
    },
    buttonCap: {
      green: std('#7dffbf', { roughness: 0.18, metalness: 0.3, emissive: '#5dffa5', emissiveIntensity: 0.95 }),
      red: std('#ff8a98', { roughness: 0.18, metalness: 0.3, emissive: '#ff6b7c', emissiveIntensity: 0.95 }),
      brown: std('#f2b47a', { roughness: 0.2, metalness: 0.3, emissive: '#e59b55', emissiveIntensity: 0.85 }),
      blue: std('#8dcaff', { roughness: 0.18, metalness: 0.3, emissive: '#62b7ff', emissiveIntensity: 0.95 }),
    },
    hintPanel: std('#1c4052', { roughness: 0.22, metalness: 0.55, emissive: '#35c9e4', emissiveIntensity: 0.55 }),
    hintTrim: std('#ffd888', { roughness: 0.2, metalness: 0.35, emissive: '#ffbb52', emissiveIntensity: 0.9 }),
    lilyBase: std('#287f42', { roughness: 0.45, metalness: 0.1, emissive: '#124e28', emissiveIntensity: 0.35 }),
    lilyTrim: std('#5effa0', { roughness: 0.3, metalness: 0.2, emissive: '#38e884', emissiveIntensity: 0.7 }),
    hiddenFloor: std('#143649', { roughness: 0.3, metalness: 0.6, emissive: '#227a99', emissiveIntensity: 0.42 }),
  };

  // Shared monster / item materials.
  Object.assign(mats, {
    bugShell: std('#2d8155', { roughness: 0.35, metalness: 0.28, emissive: '#176d3b', emissiveIntensity: 0.36 }),
    bugBelly: std('#62c66f', { roughness: 0.4, metalness: 0.18, emissive: '#2f9a48', emissiveIntensity: 0.3 }),
    bugEye: std('#ffb347', { roughness: 0.2, metalness: 0.25, emissive: '#ff7f27', emissiveIntensity: 0.85 }),
    bugEyeDark: std('#0b1a12', { roughness: 0.3, metalness: 0.4 }),
    bugLeg: std('#1c4230', { roughness: 0.55, metalness: 0.3 }),
    fireBody: std('#ff7f28', { roughness: 0.32, metalness: 0.12, emissive: '#ff5a18', emissiveIntensity: 1.0 }),
    fireCore: std('#ffe37c', { roughness: 0.25, metalness: 0.1, emissive: '#ffcf5b', emissiveIntensity: 1.15 }),
    pinkBody: std('#ff77c8', { roughness: 0.24, metalness: 0.28, emissive: '#e24299', emissiveIntensity: 0.7 }),
    pinkRing: std('#ffd2f3', { roughness: 0.18, metalness: 0.35, emissive: '#ff9be0', emissiveIntensity: 0.85 }),
    tankBody: std('#4e6f68', { roughness: 0.4, metalness: 0.55, emissive: '#254d4b', emissiveIntensity: 0.2 }),
    tankHull: std('#6f9b91', { roughness: 0.34, metalness: 0.58 }),
    tankTrack: std('#1a232a', { roughness: 0.6, metalness: 0.42 }),
    tankBarrel: std('#a7c7d2', { roughness: 0.22, metalness: 0.66, emissive: '#4b889c', emissiveIntensity: 0.3 }),
    gliderWing: std('#79e5f7', { roughness: 0.25, metalness: 0.3, emissive: '#2f9ac2', emissiveIntensity: 0.5 }),
    gliderBody: std('#284f68', { roughness: 0.3, metalness: 0.45, emissive: '#173e55', emissiveIntensity: 0.3 }),
    gliderTrim: std('#ffd66e', { roughness: 0.25, metalness: 0.4, emissive: '#f7ad3a', emissiveIntensity: 0.8 }),
    teethBody: std('#81f0c9', { roughness: 0.32, metalness: 0.2, emissive: '#39a98b', emissiveIntensity: 0.42 }),
    teethJaw: std('#4c9e83', { roughness: 0.38, metalness: 0.22, emissive: '#236e5e', emissiveIntensity: 0.35 }),
    teethTooth: std('#fff6e0', { roughness: 0.25, metalness: 0.15, emissive: '#f6e6c8', emissiveIntensity: 0.35 }),
    walkerBody: std('#9d7aff', { roughness: 0.32, metalness: 0.32, emissive: '#6a43db', emissiveIntensity: 0.5 }),
    walkerLimb: std('#2a3847', { roughness: 0.42, metalness: 0.55, emissive: '#1b4e6e', emissiveIntensity: 0.25 }),
    walkerEye: std('#ffe27a', { roughness: 0.2, metalness: 0.25, emissive: '#ffc93f', emissiveIntensity: 0.8 }),
    blobBody: std('#7ce9ff', { roughness: 0.16, metalness: 0.2, emissive: '#2f9fc2', emissiveIntensity: 0.58, transparent: true, opacity: 0.92 }),
    blobCore: std('#d7fbff', { roughness: 0.15, metalness: 0.2, emissive: '#9bedff', emissiveIntensity: 0.75 }),
    paraBody: std('#c58cff', { roughness: 0.24, metalness: 0.22, emissive: '#7f44d4', emissiveIntensity: 0.5 }),
    paraCilia: std('#ffd7a1', { roughness: 0.3, metalness: 0.2, emissive: '#ffa85a', emissiveIntensity: 0.62 }),
    bombBody: std('#20252c', { roughness: 0.32, metalness: 0.72, emissive: '#331b1b', emissiveIntensity: 0.3 }),
    bombCap: std('#d7a14f', { roughness: 0.3, metalness: 0.6 }),
    bombFuse: std('#ffb347', { roughness: 0.2, metalness: 0.2, emissive: '#ff8f2c', emissiveIntensity: 1.0 }),
    thiefBody: std('#d85a53', { roughness: 0.34, metalness: 0.28, emissive: '#a22b28', emissiveIntensity: 0.42 }),
    thiefSack: std('#73512f', { roughness: 0.6, metalness: 0.15, emissive: '#38230e', emissiveIntensity: 0.2 }),
    iceSkates: std('#b6f1ff', { roughness: 0.16, metalness: 0.3, emissive: '#62d9ff', emissiveIntensity: 0.65 }),
    iceSkatesBlade: std('#e6ecf2', { roughness: 0.1, metalness: 0.85 }),
  });
  return mats;
}

export function createNativeGeo() {
  return {
    thinPanel: new RoundedBoxGeometry(0.085, 0.42, 0.9, 2, 0.025),
    thinPost: new THREE.CylinderGeometry(0.055, 0.055, 0.48, 10, 1),
    togglePanel: new RoundedBoxGeometry(0.86, 0.78, 0.23, 3, 0.06),
    toggleSlab: new RoundedBoxGeometry(0.86, 0.32, 0.86, 3, 0.07),
    bluePanel: new RoundedBoxGeometry(0.9, 0.94, 0.9, 3, 0.08),
    cloneBlock: new RoundedBoxGeometry(0.82, 0.88, 0.82, 3, 0.09),
    cloneFace: new RoundedBoxGeometry(0.3, 0.22, 0.05, 2, 0.02),
    dirtClump: new RoundedBoxGeometry(0.28, 0.05, 0.34, 2, 0.025),
    gravelStone: new THREE.SphereGeometry(0.085, 8, 6),
    iceRail: new RoundedBoxGeometry(0.82, 0.055, 0.085, 2, 0.02),
    iceCorner: new RoundedBoxGeometry(0.085, 0.055, 0.82, 2, 0.02),
    recessedInner: new RoundedBoxGeometry(0.7, 0.1, 0.7, 2, 0.035),
    buttonPlate: new RoundedBoxGeometry(0.52, 0.15, 0.52, 3, 0.07),
    buttonCap: new THREE.CylinderGeometry(0.2, 0.23, 0.085, 20, 1),
    lilyPad: new THREE.CylinderGeometry(0.34, 0.36, 0.045, 18, 1),
    socketPlate: new RoundedBoxGeometry(0.66, 0.2, 0.66, 3, 0.08),
    socketWell: new THREE.CylinderGeometry(0.19, 0.22, 0.09, 20, 1),
    socketPin: new RoundedBoxGeometry(0.06, 0.17, 0.06, 2, 0.02),
    trapJaw: new THREE.ConeGeometry(0.075, 0.3, 5, 1),
    trapBase: new THREE.CylinderGeometry(0.34, 0.36, 0.06, 20, 1),
    sphere: new THREE.SphereGeometry(0.2, 16, 12),
    smallSphere: new THREE.SphereGeometry(0.07, 10, 8),
    limb: new THREE.CapsuleGeometry(0.035, 0.22, 4, 8),
    leg: new THREE.CapsuleGeometry(0.045, 0.26, 4, 8),
    dome: new THREE.SphereGeometry(0.26, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    jaw: new RoundedBoxGeometry(0.36, 0.12, 0.3, 2, 0.055),
    tooth: new THREE.ConeGeometry(0.055, 0.16, 5, 1),
    wing: new THREE.BoxGeometry(0.46, 0.035, 0.2),
    tankChassis: new RoundedBoxGeometry(0.56, 0.4, 0.68, 3, 0.08),
    tankTurret: new THREE.CylinderGeometry(0.2, 0.23, 0.24, 16, 1),
    tankTrack: new RoundedBoxGeometry(0.16, 0.22, 0.74, 2, 0.05),
    tankBarrel: new THREE.CylinderGeometry(0.055, 0.065, 0.42, 12, 1),
    fuse: new THREE.CapsuleGeometry(0.035, 0.14, 4, 8),
    sack: new THREE.SphereGeometry(0.2, 12, 10),
    blob: new THREE.SphereGeometry(0.33, 20, 14),
    para: new THREE.SphereGeometry(0.3, 18, 12),
    paraCilium: new THREE.CapsuleGeometry(0.022, 0.25, 4, 6),
    skateBoot: new RoundedBoxGeometry(0.2, 0.24, 0.26, 2, 0.05),
    skateBlade: new THREE.BoxGeometry(0.04, 0.035, 0.42),
    hintPlate: new RoundedBoxGeometry(0.72, 0.14, 0.72, 3, 0.06),
    hintScreen: new THREE.PlaneGeometry(0.45, 0.32),
  };
}

function addBaseFloor(host, group, x, y, baseMat, topMat) {
  const light = (x + y) % 2 === 0;
  const base = new THREE.Mesh(host.geo.floor, baseMat || (light ? host.mats.floorA : host.mats.floorB));
  base.position.y = 0.03;
  base.receiveShadow = true;
  const top = new THREE.Mesh(host.geo.floorTop, topMat || (light ? host.mats.floorTopA : host.mats.floorTopB));
  top.position.y = 0.114;
  top.receiveShadow = true;
  group.add(base, top);
  return { base, top };
}

function addWallShape(host, group, bodyMat, trimMat, capMat, opts = {}) {
  const body = new THREE.Mesh(opts.geo || host.geo.wall, bodyMat);
  body.position.y = opts.bodyY ?? 0.47;
  body.castShadow = true;
  body.receiveShadow = true;
  const trim = new THREE.Mesh(opts.trimGeo || host.geo.wallTrim, trimMat);
  trim.position.y = opts.trimY ?? 0.958;
  trim.receiveShadow = true;
  const cap = new THREE.Mesh(opts.capGeo || host.geo.wallCap, capMat);
  cap.position.y = opts.capY ?? 1.01;
  cap.castShadow = true;
  cap.receiveShadow = true;
  group.add(body, trim, cap);
  return { body, trim, cap };
}

function addGlow(host, visual, group, color, opacity, scale, y = 0.2) {
  const glow = host._glowSprite(color, opacity, scale);
  glow.position.y = y;
  group.add(glow);
  host._ownerPush(visual, glow.material);
  return glow;
}

function addAnimation(visual, fn) {
  visual.updateFns.push(fn);
}

/* ------------------------------ terrain tiles --------------------------- */

export function buildNativeTile(host, visual, terrainName, x, y, state) {
  const g = visual.group;
  const mats = host.nativeMats;
  const geo = host.nativeGeo || createNativeGeo();
  const phase = x * 0.63 + y * 0.41;
  const isPortal = terrainName === 'Exit' || terrainName === 'FakeExit';

  if (isPortal) {
    addBaseFloor(host, g, x, y);
    visual.feature = host._buildPortal(visual, x, y);
    g.add(visual.feature);
    const portal = visual.portal;
    portal.label.sprite.visible = !host.attract;
    return;
  }

  switch (terrainName) {
    case 'Wall': {
      addBaseFloor(host, g, x, y);
      addWallShape(host, g, host.mats.wall, host.mats.wallTrim, host.mats.wallCap);
      const outline = new THREE.LineSegments(host.geo.wallFrame, host.mats.wallOutline);
      outline.position.y = 0.47;
      g.add(outline);
      break;
    }
    case 'DirtBlock': {
      addBaseFloor(host, g, x, y);
      addWallShape(host, g, mats.dirtWallBase, mats.dirtWallCap, mats.dirtWallCap);
      // Rough dirt studs on top and sides.
      for (const [sx, sz] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) {
        const clump = new THREE.Mesh(host.geo.stud, mats.dirtClump);
        clump.position.set(sx * 0.28, 1.02, sz * 0.28);
        clump.scale.set(1.8, 1.1, 1.8);
        clump.castShadow = true;
        g.add(clump);
      }
      break;
    }
    case 'CloneMachine': {
      addBaseFloor(host, g, x, y);
      addWallShape(host, g, mats.cloneMachine, mats.cloneMachineTrim, mats.cloneMachineTrim);
      const core = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 8, 28), mats.cloneMachineTrim);
      core.position.set(0, 0.58, 0.47);
      core.rotation.x = Math.PI / 2;
      g.add(core);
      const glow = addGlow(host, visual, g, '#b48cff', 0.42, 1.1, 0.55);
      addAnimation(visual, (t) => {
        glow.material.opacity = 0.34 + 0.14 * Math.sin(t * 2.3 + phase);
        core.rotation.z = t * 0.5 + phase;
      });
      break;
    }
    case 'CloneBlockN':
    case 'CloneBlockW':
    case 'CloneBlockS':
    case 'CloneBlockE': {
      addBaseFloor(host, g, x, y);
      const direction = terrainName.slice(-1);
      const blockMat = {
        N: mats.cloneBlockN, W: mats.cloneBlockW, S: mats.cloneBlockS, E: mats.cloneBlockE,
      }[direction];
      const block = new THREE.Mesh(geo.cloneBlock, blockMat);
      block.position.y = 0.52;
      block.castShadow = true;
      block.receiveShadow = true;
      const faceYaw = { N: Math.PI, S: 0, W: -Math.PI / 2, E: Math.PI / 2 }[direction];
      const face = new THREE.Group();
      face.rotation.y = faceYaw;
      const plate = new THREE.Mesh(geo.cloneFace, mats.cloneBlockTrim);
      plate.position.set(0, 0.56, 0.41);
      const bar = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.06, 0.06, 2, 0.02), mats.cloneBlockTrim);
      bar.position.set(0, 0.68, 0.44);
      face.add(plate, bar);
      g.add(block, face);
      const glow = addGlow(host, visual, g, '#c2ecff', 0.36, 1.05, 0.56);
      addAnimation(visual, (t) => {
        block.position.y = 0.52 + Math.sin(t * 1.6 + phase) * 0.018;
        glow.material.opacity = 0.3 + 0.1 * Math.sin(t * 2.5 + phase);
      });
      break;
    }
    case 'RealBlueWall':
    case 'FakeBlueWall': {
      addBaseFloor(host, g, x, y);
      // Use the panel only for the body; reusing the same sized mesh for the
      // body, trim, and cap caused coplanar faces to z-fight and distort.
      addWallShape(host, g, mats.blueWall, mats.blueWallTrim, mats.blueWallTrim, {
        geo: geo.bluePanel, bodyY: 0.5, trimY: 0.96, capY: 1.01,
      });
      const glow = addGlow(host, visual, g, '#5cb8ff', 0.42, 1.15, 0.6);
      addAnimation(visual, (t) => {
        glow.material.opacity = 0.36 + 0.14 * Math.sin(t * 2.8 + phase);
      });
      break;
    }
    case 'ToggleFloor': {
      addBaseFloor(host, g, x, y);
      const pad = new THREE.Mesh(geo.toggleSlab, mats.toggleFloor);
      pad.position.y = 0.22;
      pad.castShadow = true;
      pad.receiveShadow = true;
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 8, 28), mats.toggleFloorTrim);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = 0.38;
      g.add(pad, trim);
      const glow = addGlow(host, visual, g, '#67e8ff', 0.34, 1.05, 0.35);
      addAnimation(visual, (t) => {
        trim.scale.setScalar(1 + 0.07 * Math.sin(t * 2.5 + phase));
        glow.material.opacity = 0.28 + 0.12 * Math.sin(t * 2.5 + phase);
      });
      break;
    }
    case 'ToggleWall': {
      addBaseFloor(host, g, x, y);
      addWallShape(host, g, mats.toggleWall, mats.toggleWallTrim, mats.toggleWallTrim, {
        geo: geo.togglePanel, trimGeo: geo.togglePanel, capGeo: geo.togglePanel,
        bodyY: 0.5, trimY: 0.94, capY: 1.01,
      });
      const glow = addGlow(host, visual, g, '#3ddbf4', 0.52, 1.2, 0.55);
      addAnimation(visual, (t) => {
        glow.material.opacity = 0.4 + 0.18 * Math.sin(t * 3.2 + phase);
      });
      break;
    }
    case 'ThinWallN':
    case 'ThinWallW':
    case 'ThinWallS':
    case 'ThinWallE':
    case 'ThinWallNW':
    case 'ThinWallNE':
    case 'ThinWallSW':
    case 'ThinWallSE':
    case 'ThinWallH':
    case 'ThinWallV': {
      addBaseFloor(host, g, x, y);
      const edges = {
        ThinWallN: ['N'], ThinWallW: ['W'], ThinWallS: ['S'], ThinWallE: ['E'],
        ThinWallNW: ['N', 'W'], ThinWallNE: ['N', 'E'], ThinWallSW: ['S', 'W'], ThinWallSE: ['S', 'E'],
        ThinWallH: ['N', 'S'], ThinWallV: ['W', 'E'],
      }[terrainName];
      for (const edge of edges) {
        const alongX = edge === 'N' || edge === 'S';
        // The thin wall panel runs along Z in its base geometry; rotate it to run along X for N/S edges.
        const panel = new THREE.Mesh(geo.thinPanel, mats.thinWall);
        panel.position.set(0, 0.42, 0);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.032, 0.036), mats.thinWallGlow);
        if (alongX) {
          panel.rotation.y = Math.PI / 2;
          panel.position.z = edge === 'N' ? -0.46 : 0.46;
          trim.position.set(0, 0.7, edge === 'N' ? -0.47 : 0.47);
        } else {
          panel.position.x = edge === 'W' ? -0.46 : 0.46;
          trim.rotation.y = Math.PI / 2;
          trim.position.set(edge === 'W' ? -0.47 : 0.47, 0.7, 0);
        }
        panel.castShadow = true;
        panel.receiveShadow = true;
        g.add(panel, trim);
      }
      const glow = addGlow(host, visual, g, '#77d9ff', 0.28, 1.0, 0.5);
      addAnimation(visual, (t) => {
        glow.material.opacity = 0.22 + 0.08 * Math.sin(t * 2.2 + phase);
      });
      break;
    }
    case 'HiddenWall':
    case 'InvisibleWall': {
      addBaseFloor(host, g, x, y);
      const shimmer = addGlow(host, visual, g, '#48d6ff', 0.12, 0.7, 0.18);
      const frame = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.3, 4, 1), mats.hiddenFloor);
      frame.rotation.x = -Math.PI / 2;
      frame.rotation.z = Math.PI / 4;
      frame.position.y = 0.146;
      g.add(frame);
      addAnimation(visual, (t) => {
        shimmer.material.opacity = 0.08 + 0.05 * Math.sin(t * 1.7 + phase);
        frame.rotation.z = Math.PI / 4 + 0.1 * Math.sin(t * 0.9 + phase);
      });
      break;
    }
    case 'Socket': {
      addBaseFloor(host, g, x, y, mats.socketBody, host.mats.floorTopA);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 8, 28), mats.socketTrim);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.16;
      g.add(ring);
      break;
    }
    case 'BlueLock':
    case 'RedLock':
    case 'GreenLock':
    case 'YellowLock': {
      addBaseFloor(host, g, x, y);
      const color = terrainName[0].toLowerCase();
      const char = { BlueLock: 'b', RedLock: 'r', GreenLock: 'g', YellowLock: 'y' }[terrainName];
      g.add(host._buildDoor({ ownedMaterials: [], updateFns: [] }, char, x, y));
      const glow = addGlow(host, visual, g, KEY_COLORS[color], 0.3, 1.05, 0.5);
      addAnimation(visual, (t) => {
        glow.material.opacity = 0.24 + 0.08 * Math.sin(t * 2.4 + phase);
      });
      break;
    }
    case 'Hint': {
      addBaseFloor(host, g, x, y, mats.hintPanel, host.mats.floorTopA);
      const plate = new THREE.Mesh(geo.hintPlate, mats.hintTrim);
      plate.position.y = 0.2;
      plate.rotation.x = -Math.PI / 2;
      plate.castShadow = true;
      const screen = new THREE.Mesh(geo.hintScreen, mats.hintPanel);
      screen.rotation.x = -Math.PI / 2;
      screen.position.y = 0.166;
      g.add(plate, screen);
      const label = new SpriteLabel('HINT', {
        color: '#ffe6a8', glow: '#ffb743', pixel: 8, worldHeight: 0.19,
      });
      label.sprite.position.set(0, 0.46, 0);
      g.add(label.sprite);
      visual.ownedSpriteLabels.push(label);
      const glow = addGlow(host, visual, g, '#ffbe5c', 0.32, 1.0, 0.34);
      addAnimation(visual, (t) => {
        label.sprite.position.y = 0.46 + Math.sin(t * 1.8 + phase) * 0.025;
        glow.material.opacity = 0.26 + 0.1 * Math.sin(t * 2.6 + phase);
      });
      break;
    }
    case 'Water':
    case 'WaterHazard': {
      addBaseFloor(host, g, x, y);
      visual.feature = host._buildWater(visual, x, y);
      g.add(visual.feature);
      if (terrainName === 'WaterHazard') {
        const hazard = addGlow(host, visual, g, '#ff5b4d', 0.34, 1.02, 0.26);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.025, 8, 24), mats.buttonPad.red);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.2;
        g.add(ring);
        addAnimation(visual, (t) => {
          hazard.material.opacity = 0.28 + 0.12 * Math.sin(t * 3 + phase);
          ring.scale.setScalar(1 + 0.08 * Math.sin(t * 3 + phase));
        });
      }
      break;
    }
    case 'LilyPad': {
      addBaseFloor(host, g, x, y);
      visual.feature = host._buildWater(visual, x, y);
      g.add(visual.feature);
      const pad = new THREE.Mesh(geo.lilyPad, mats.lilyBase);
      pad.position.y = 0.19;
      pad.castShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.025, 8, 28), mats.lilyTrim);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.215;
      const glow = addGlow(host, visual, g, '#64ffaa', 0.28, 1.0, 0.26);
      g.add(pad, rim);
      addAnimation(visual, (t) => {
        pad.position.y = 0.19 + Math.sin(t * 2.1 + phase) * 0.018;
        glow.material.opacity = 0.22 + 0.09 * Math.sin(t * 2.5 + phase);
      });
      break;
    }
    case 'Fire': {
      addBaseFloor(host, g, x, y);
      visual.feature = host._buildFire(visual, x, y);
      g.add(visual.feature);
      break;
    }
    case 'Dirt': {
      addBaseFloor(host, g, x, y, mats.dirtBase, mats.dirtTop);
      for (const [dx, dz, rot] of [[-0.18, -0.12, 0.3], [0.14, 0.1, -0.4], [0.02, -0.2, 1.1]]) {
        const clump = new THREE.Mesh(geo.dirtClump, mats.dirtClump);
        clump.position.set(dx, 0.146, dz);
        clump.rotation.y = rot;
        clump.castShadow = true;
        g.add(clump);
      }
      break;
    }
    case 'Gravel': {
      addBaseFloor(host, g, x, y, mats.gravelBase, mats.gravelTop);
      const rocks = [[-0.2, 0.16, 0.08], [0.1, -0.16, 0.12], [0.24, 0.14, 0.07], [-0.08, 0.02, 0.1], [0.02, -0.1, 0.08]];
      for (const [dx, dz, s] of rocks) {
        const stone = new THREE.Mesh(geo.gravelStone, mats.gravelStone);
        stone.position.set(dx, 0.15 + s * 0.4, dz);
        stone.scale.set(1.3, 0.65, 1.1);
        stone.rotation.y = dx * 3;
        stone.castShadow = true;
        g.add(stone);
      }
      break;
    }
    case 'Ice': {
      addBaseFloor(host, g, x, y, mats.iceBase, mats.iceTop);
      const sheen = addGlow(host, visual, g, '#b7f3ff', 0.22, 1.0, 0.17);
      addAnimation(visual, (t) => { sheen.material.opacity = 0.16 + 0.08 * Math.sin(t * 1.9 + phase); });
      break;
    }
    case 'IceNW':
    case 'IceNE':
    case 'IceSW':
    case 'IceSE': {
      addBaseFloor(host, g, x, y, mats.iceBase, mats.iceTop);
      const corner = terrainName.slice(3); // NW NE SW SE
      const railN = new THREE.Mesh(geo.iceRail, mats.iceRail);
      const railS = new THREE.Mesh(geo.iceRail, mats.iceRail);
      const railW = new THREE.Mesh(geo.iceCorner, mats.iceRail);
      const railE = new THREE.Mesh(geo.iceCorner, mats.iceRail);
      railN.position.set(0, 0.18, -0.42);
      railS.position.set(0, 0.18, 0.42);
      railW.position.set(-0.42, 0.18, 0);
      railE.position.set(0.42, 0.18, 0);
      railN.visible = corner[0] === 'N';
      railS.visible = corner[0] === 'S';
      railW.visible = corner[1] === 'W';
      railE.visible = corner[1] === 'E';
      const glow = addGlow(host, visual, g, '#c7f7ff', 0.28, 0.95, 0.2);
      g.add(railN, railS, railW, railE);
      addAnimation(visual, (t) => { glow.material.opacity = 0.22 + 0.09 * Math.sin(t * 2.2 + phase); });
      break;
    }
    case 'ForceN':
    case 'ForceW':
    case 'ForceS':
    case 'ForceE': {
      addBaseFloor(host, g, x, y);
      visual.feature = host._buildForce(visual, FORCE_CHAR[terrainName], x, y);
      g.add(visual.feature);
      break;
    }
    case 'ForceRandom': {
      addBaseFloor(host, g, x, y);
      const disc = new THREE.Mesh(host.geo.warpBaseDisc, host.mats.forceDisc);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.135;
      const pivot = new THREE.Group();
      const arrow = new THREE.Mesh(host.geo.arrow, host.mats.forceArrow);
      arrow.position.y = 0.146;
      arrow.castShadow = true;
      pivot.add(arrow);
      g.add(disc, pivot);
      const glow = addGlow(host, visual, g, '#ffa63c', 0.34, 1.05, 0.23);
      addAnimation(visual, (t) => {
        const dirs = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
        pivot.rotation.y = dirs[Math.floor((t * 0.9 + phase) % 4)];
        glow.material.opacity = 0.28 + 0.1 * Math.sin(t * 3.5);
      });
      break;
    }
    case 'BearTrap': {
      addBaseFloor(host, g, x, y);
      const plate = new THREE.Mesh(geo.trapBase, mats.trapPlate);
      plate.position.y = 0.15;
      plate.scale.setScalar(0.72);
      g.add(plate);
      break;
    }
    case 'RecessedWall': {
      addBaseFloor(host, g, x, y, mats.recessedFrame, mats.recessedFrame);
      const hole = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.02, 0.7), mats.recessedHole);
      hole.position.y = 0.155;
      const inner = new THREE.Mesh(geo.recessedInner, mats.recessedInner);
      inner.position.y = 0.05;
      const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.76), mats.recessedFrame);
      const frameR = frameL.clone();
      frameL.position.set(-0.36, 0.2, 0);
      frameR.position.set(0.36, 0.2, 0);
      const frameT = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.13, 0.05), mats.recessedFrame);
      const frameB = frameT.clone();
      frameT.position.set(0, 0.2, -0.36);
      frameB.position.set(0, 0.2, 0.36);
      g.add(hole, inner, frameL, frameR, frameT, frameB);
      break;
    }
    case 'GreenButton':
    case 'RedButton':
    case 'BrownButton':
    case 'BlueButton': {
      addBaseFloor(host, g, x, y);
      const color = { GreenButton: 'green', RedButton: 'red', BrownButton: 'brown', BlueButton: 'blue' }[terrainName];
      const plate = new THREE.Mesh(geo.buttonPlate, mats.buttonBase);
      plate.position.y = 0.166;
      plate.rotation.x = 0;
      plate.castShadow = true;
      const cap = new THREE.Mesh(geo.buttonCap, mats.buttonCap[color]);
      cap.position.y = 0.255;
      cap.castShadow = true;
      g.add(plate, cap);
      const glow = addGlow(host, visual, g, KEY_COLORS[color] || '#e5a762', 0.36, 0.95, 0.32);
      addAnimation(visual, (t) => {
        cap.position.y = 0.255 + Math.sin(t * 2.3 + phase) * 0.012;
        glow.material.opacity = 0.3 + 0.12 * Math.sin(t * 2.7 + phase);
      });
      break;
    }
    case 'Teleport': {
      addBaseFloor(host, g, x, y);
      visual.feature = host._buildWarp(visual, x, y);
      g.add(visual.feature);
      const link = host._teleportPartner(x, y, state);
      if (link && (x < link.x || (x === link.x && y <= link.y))) {
        // subtle arc lights on paired teleporters
      }
      break;
    }
    case 'CloneFloor':
      addBaseFloor(host, g, x, y);
      break;
    default: {
      // Blank / Floor / unknown fall through as plain floor. Hidden/invisible terrain is handled above.
      addBaseFloor(host, g, x, y);
      break;
    }
  }
}

/* ------------------------------ entity views ---------------------------- */

function dummyVisual() {
  return { ownedMaterials: [], updateFns: [], ownedSpriteLabels: [] };
}

function makeEntityView(_host, root, builderVisual, extra = {}) {
  const view = {
    root,
    updateFns: [...builderVisual.updateFns],
    ownedMaterials: [...builderVisual.ownedMaterials],
    ownedSpriteLabels: [...builderVisual.ownedSpriteLabels],
    ...extra,
  };
  return view;
}

function buildChipView(host, entity) {
  const bv = dummyVisual();
  const g = host._buildChip(bv, entity.x, entity.y);
  bv.updateFns.length = 0; // host builder animation depends on tile position; write view-local one
  const phase = entity.id * 1.3;
  bv.updateFns.push((t) => {
    g.position.y = 0.48 + Math.sin(t * 2.4 + phase) * 0.07;
    g.rotation.y = t * 1.1 + phase * 0.4;
  });
  return makeEntityView(host, g, bv, { kind: 'Chip' });
}

function buildSocketView(host, entity) {
  const root = new THREE.Group();
  const geo = host.nativeGeo;
  const mats = host.nativeMats;
  const plate = new THREE.Mesh(geo.socketPlate, mats.socketBody);
  plate.position.y = 0.2;
  plate.castShadow = true;
  plate.receiveShadow = true;
  const well = new THREE.Mesh(geo.socketWell, mats.socketBody);
  well.position.y = 0.25;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.035, 8, 28), mats.socketTrim);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.31;
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.085, 20), mats.socketCore);
  core.position.y = 0.27;
  root.add(plate, well, ring, core);
  for (const [dx, dz] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]]) {
    const pin = new THREE.Mesh(geo.socketPin, mats.socketTrim);
    pin.position.set(dx, 0.32, dz);
    pin.castShadow = true;
    root.add(pin);
  }
  const glow = host._glowSprite('#ffd15b', 0.42, 1.05);
  glow.position.y = 0.34;
  root.add(glow);
  const phase = entity.id * 0.9;
  const updateFns = [(t) => {
    ring.rotation.z = t * 0.7 + phase;
    glow.material.opacity = 0.34 + 0.14 * Math.sin(t * 2.7 + phase);
    ring.scale.setScalar(1 + 0.05 * Math.sin(t * 3.1 + phase));
  }];
  return {
    root, updateFns, ownedMaterials: [glow.material], ownedSpriteLabels: [],
    kind: 'Socket', ring, core, glow,
  };
}

function buildBlockView(host, entity) {
  const bv = dummyVisual();
  const g = host._buildBlock(bv, entity.x, entity.y);
  return makeEntityView(host, g, bv, { kind: 'Block' });
}

function buildIceBlockView(host, entity) {
  const root = new THREE.Group();
  const mats = host.nativeMats;
  const geoBlock = host.geo.block;
  const crate = new THREE.Mesh(geoBlock, mats.iceBlock);
  crate.position.y = 0.5;
  crate.castShadow = true;
  crate.receiveShadow = true;
  const cap = new THREE.Mesh(host.geo.blockTop, mats.iceBlockTrim);
  cap.position.y = 0.905;
  const glow = host._glowSprite('#9cefff', 0.36, 1.0);
  glow.position.y = 0.45;
  root.add(crate, cap, glow);
  const phase = entity.id * 0.7;
  const updateFns = [(t) => {
    glow.material.opacity = 0.3 + 0.12 * Math.sin(t * 2.4 + phase);
  }];
  return { root, updateFns, ownedMaterials: [glow.material], ownedSpriteLabels: [], kind: 'IceBlock' };
}

function buildBombView(host, entity) {
  const root = new THREE.Group();
  const mats = host.nativeMats;
  const geo = host.nativeGeo;
  const body = new THREE.Mesh(geo.sphere, mats.bombBody);
  body.scale.setScalar(1.24);
  body.position.y = 0.42;
  body.castShadow = true;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.12, 12), mats.bombCap);
  cap.position.y = 0.72;
  const fuse = new THREE.Mesh(geo.fuse, mats.bombFuse);
  fuse.position.set(0.06, 0.86, 0.02);
  fuse.rotation.z = -0.4;
  const spark = host._glowSprite('#ffb347', 0.8, 0.6);
  spark.position.set(0.12, 0.99, 0.03);
  root.add(body, cap, fuse, spark);
  const phase = entity.id * 1.1;
  const updateFns = [(t) => {
    const pulse = Math.sin(t * 7.5 + phase);
    spark.material.opacity = 0.55 + 0.4 * Math.max(0, pulse);
    spark.scale.setScalar(0.5 + 0.2 * Math.max(0, pulse));
    body.position.y = 0.42 + Math.sin(t * 3.2 + phase) * 0.02;
  }];
  return { root, updateFns, ownedMaterials: [spark.material], ownedSpriteLabels: [], kind: 'Bomb' };
}

function buildThiefView(host, entity) {
  const root = new THREE.Group();
  const mats = host.nativeMats;
  const geo = host.nativeGeo;
  const body = new THREE.Mesh(geo.sphere, mats.thiefBody);
  body.scale.set(1.15, 0.95, 1.1);
  body.position.y = 0.44;
  body.castShadow = true;
  const hood = new THREE.Mesh(host.geo.orb, mats.thiefBody);
  hood.scale.setScalar(0.82);
  hood.position.set(0, 0.64, -0.06);
  hood.castShadow = true;
  const sack = new THREE.Mesh(geo.sack, mats.thiefSack);
  sack.position.set(0.28, 0.38, -0.2);
  sack.scale.set(0.85, 1.1, 0.9);
  sack.castShadow = true;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), mats.bugEyeDark);
  eye.position.set(0, 0.58, 0.24);
  const glint = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), mats.walkerEye);
  glint.position.set(0.01, 0.59, 0.29);
  const glow = host._glowSprite('#ff8b5c', 0.3, 0.9);
  glow.position.set(0, 0.45, 0.1);
  root.add(body, hood, sack, eye, glint, glow);
  const phase = entity.id * 1.4;
  const updateFns = [(t) => {
    body.position.y = 0.44 + Math.sin(t * 3.4 + phase) * 0.025;
    sack.rotation.z = Math.sin(t * 2.6 + phase) * 0.15;
    glow.material.opacity = 0.25 + 0.1 * Math.sin(t * 2.8 + phase);
  }];
  return { root, updateFns, ownedMaterials: [glow.material], ownedSpriteLabels: [], kind: 'Thief' };
}

function buildBugView(host, entity) {
  const root = new THREE.Group();
  const mats = host.nativeMats;
  const geo = host.nativeGeo;
  const float = new THREE.Group();
  float.position.y = 0.58;

  const shell = new THREE.Mesh(geo.dome, mats.bugShell);
  shell.scale.set(1.05, 0.86, 1.18);
  shell.castShadow = true;
  const belly = new THREE.Mesh(geo.sphere, mats.bugBelly);
  belly.scale.set(0.9, 0.5, 1.05);
  belly.position.set(0, -0.05, 0.02);
  belly.castShadow = true;
  float.add(shell, belly);

  const legs = [];
  for (const [sx, sz] of [[-1, -0.24], [1, -0.24], [-1, 0.1], [1, 0.1], [-1, 0.32], [1, 0.32]]) {
    const leg = new THREE.Mesh(geo.leg, mats.bugLeg);
    leg.position.set(sx * 0.25, -0.18, sz);
    leg.rotation.z = sx * 0.7;
    leg.rotation.x = sz < 0 ? 0.35 : -0.25;
    leg.castShadow = true;
    float.add(leg);
    legs.push(leg);
  }
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(geo.smallSphere, mats.bugEye);
    eye.scale.setScalar(1.25);
    eye.position.set(sx * 0.13, 0.13, 0.37);
    const pupil = new THREE.Mesh(geo.smallSphere, mats.bugEyeDark);
    pupil.scale.setScalar(0.62);
    pupil.position.set(sx * 0.13, 0.13, 0.44);
    float.add(eye, pupil);
  }
  for (const sx of [-1, 1]) {
    const antenna = new THREE.Mesh(geo.limb, mats.bugLeg);
    antenna.position.set(sx * 0.13, 0.38, 0.08);
    antenna.scale.setScalar(0.62);
    antenna.rotation.x = 0.55;
    antenna.rotation.z = sx * 0.35;
    float.add(antenna);
  }
  const glow = host._glowSprite('#7dea93', 0.26, 0.95);
  glow.position.y = -0.08;
  float.add(glow);
  root.add(float);

  const phase = entity.id * 1.5;
  const updateFns = [(t) => {
    float.position.y = 0.58 + Math.sin(t * 3 + phase) * 0.035;
    float.rotation.z = Math.sin(t * 4.8 + phase) * 0.04;
    legs.forEach((leg, i) => {
      leg.rotation.x = (i % 2 === 0 ? 0.3 : -0.25) + Math.sin(t * 10 + i * 1.4 + phase) * 0.22;
    });
    glow.material.opacity = 0.22 + 0.1 * Math.sin(t * 2.8 + phase);
  }];
  return { root, updateFns, ownedMaterials: [glow.material], ownedSpriteLabels: [], kind: 'Bug', float };
}

function buildBallView(host, entity, kind) {
  const root = new THREE.Group();
  const mats = host.nativeMats;
  const geo = host.nativeGeo;
  const isFire = kind === 'FireBall';
  const isPink = kind === 'PinkBall';
  const shellMat = isFire ? mats.fireBody : isPink ? mats.pinkBody : mats.glitchCore;
  const ball = new THREE.Group();
  ball.position.y = 0.56;
  const orb = new THREE.Mesh(host.geo.orb, shellMat);
  orb.scale.setScalar(1.12);
  orb.castShadow = true;
  ball.add(orb);
  if (isFire) {
    const inner = new THREE.Mesh(host.geo.orb, mats.fireCore);
    inner.scale.setScalar(0.72);
    ball.add(inner);
    for (let i = 0; i < 3; i++) {
      const flame = new THREE.Mesh(host.geo.flame, i % 2 === 0 ? host.mats.flameYellow : host.mats.flameRed);
      const a = (i / 3) * Math.PI * 2;
      flame.position.set(Math.cos(a) * 0.16, 0.18, Math.sin(a) * 0.16);
      flame.scale.setScalar(0.8);
      ball.add(flame);
    }
  } else if (isPink) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.045, 8, 30), mats.pinkRing);
    ring.rotation.x = Math.PI / 2.4;
    ball.add(ring);
    const pupil = new THREE.Mesh(geo.smallSphere, mats.pinkBody);
    pupil.scale.setScalar(0.8);
    pupil.position.set(0.16, 0.1, 0.32);
    ball.add(pupil);
  } else {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.04, 8, 28), host.mats.warpArcBright);
    ring.rotation.x = 0.9;
    ball.add(ring);
  }
  const glowColor = isFire ? '#ffb347' : isPink ? '#ff7ac8' : '#a6a1ff';
  const glow = host._glowSprite(glowColor, 0.48, 1.25);
  glow.position.y = 0.02;
  ball.add(glow);
  root.add(ball);

  const phase = entity.id * 2.1;
  const updateFns = [(t) => {
    ball.position.y = 0.56 + Math.sin(t * 2.8 + phase) * 0.04;
    orb.rotation.x = t * (isFire ? 2.1 : 1.2) + phase;
    orb.rotation.y = t * (isFire ? 2.7 : 1.7) + phase * 0.5;
    glow.material.opacity = 0.4 + 0.16 * Math.sin(t * (isFire ? 6 : 3.2) + phase);
    if (!isFire && !isPink) {
      const s = 0.94 + 0.08 * Math.sin(t * 4.5 + phase);
      ball.scale.set(s, s, s);
    }
  }];
  return { root, updateFns, ownedMaterials: [glow.material], ownedSpriteLabels: [], kind, ball };
}

function buildTankView(host, entity) {
  const root = new THREE.Group();
  const mats = host.nativeMats;
  const geo = host.nativeGeo;
  const chassis = new THREE.Mesh(geo.tankChassis, mats.tankBody);
  chassis.position.y = 0.34;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  const hull = new THREE.Mesh(host.geo.blockTop, mats.tankHull);
  hull.position.y = 0.56;
  hull.scale.set(0.95, 0.8, 0.9);
  hull.castShadow = true;
  const turret = new THREE.Mesh(geo.tankTurret, mats.tankHull);
  turret.position.set(0, 0.62, -0.02);
  turret.castShadow = true;
  const barrel = new THREE.Mesh(geo.tankBarrel, mats.tankBarrel);
  barrel.position.set(0, 0.64, 0.26);
  barrel.rotation.x = Math.PI / 2;
  barrel.castShadow = true;
  const tracks = [];
  for (const sx of [-1, 1]) {
    const track = new THREE.Mesh(geo.tankTrack, mats.tankTrack);
    track.position.set(sx * 0.32, 0.2, 0);
    track.castShadow = true;
    tracks.push(track);
    root.add(track);
  }
  const light = new THREE.Mesh(geo.smallSphere, mats.bugEye);
  light.scale.setScalar(0.75);
  light.position.set(0, 0.55, 0.55);
  const glow = host._glowSprite('#ffb347', 0.28, 0.9);
  glow.position.set(0, 0.48, 0.3);
  root.add(chassis, hull, turret, barrel, light, glow);

  const phase = entity.id * 1.8;
  const updateFns = [(t) => {
    chassis.position.y = 0.34 + Math.sin(t * 5 + phase) * 0.012;
    barrel.position.z = 0.26 + Math.sin(t * 1.7 + phase) * 0.02;
    glow.material.opacity = 0.22 + 0.1 * Math.sin(t * 2.6 + phase);
  }];
  return { root, updateFns, ownedMaterials: [glow.material], ownedSpriteLabels: [], kind: 'Tank' };
}

function buildGliderView(host, entity) {
  const root = new THREE.Group();
  const mats = host.nativeMats;
  const geo = host.nativeGeo;
  const bank = new THREE.Group();
  bank.position.y = 0.62;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.5, 4, 8), mats.gliderBody);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  const wingL = new THREE.Mesh(geo.wing, mats.gliderWing);
  wingL.position.set(-0.25, 0.02, -0.04);
  wingL.rotation.z = 0.22;
  wingL.rotation.y = 0.18;
  wingL.castShadow = true;
  const wingR = new THREE.Mesh(geo.wing, mats.gliderWing);
  wingR.position.set(0.25, 0.02, -0.04);
  wingR.rotation.z = -0.22;
  wingR.rotation.y = -0.18;
  wingR.castShadow = true;
  const nose = new THREE.Mesh(host.geo.cone, mats.gliderTrim);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.0, 0.42);
  nose.scale.setScalar(1.5);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.22), mats.gliderTrim);
  tail.position.set(0, 0.05, -0.4);
  bank.add(body, wingL, wingR, nose, tail);
  const glow = host._glowSprite('#6fe8ff', 0.36, 1.1);
  glow.position.y = -0.02;
  bank.add(glow);
  root.add(bank);

  const phase = entity.id * 1.6;
  const updateFns = [(t) => {
    bank.position.y = 0.62 + Math.sin(t * 3.2 + phase) * 0.05;
    bank.rotation.z = Math.sin(t * 2.2 + phase) * 0.16;
    bank.rotation.x = Math.sin(t * 1.7 + phase) * 0.08;
    glow.material.opacity = 0.3 + 0.12 * Math.sin(t * 2.8 + phase);
  }];
  return { root, updateFns, ownedMaterials: [glow.material], ownedSpriteLabels: [], kind: 'Glider', bank };
}

function buildTeethView(host, entity) {
  const root = new THREE.Group();
  const mats = host.nativeMats;
  const geo = host.nativeGeo;
  const float = new THREE.Group();
  float.position.y = 0.6;
  const body = new THREE.Mesh(geo.sphere, mats.teethBody);
  body.scale.set(1.2, 0.86, 1.15);
  body.castShadow = true;
  const jawTop = new THREE.Group();
  const jawBottom = new THREE.Group();
  const jawMeshTop = new THREE.Mesh(geo.jaw, mats.teethJaw);
  jawMeshTop.position.set(0, 0.13, 0.22);
  jawMeshTop.castShadow = true;
  jawTop.add(jawMeshTop);
  const jawMeshBottom = new THREE.Mesh(geo.jaw, mats.teethJaw);
  jawMeshBottom.position.set(0, -0.13, 0.22);
  jawMeshBottom.castShadow = true;
  jawBottom.add(jawMeshBottom);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.065;
    const toothTop = new THREE.Mesh(geo.tooth, mats.teethTooth);
    toothTop.position.set(x, 0.07, 0.36);
    toothTop.rotation.x = Math.PI;
    jawTop.add(toothTop);
    const toothBottom = new THREE.Mesh(geo.tooth, mats.teethTooth);
    toothBottom.position.set(x, -0.07, 0.36);
    jawBottom.add(toothBottom);
  }
  const eyeA = new THREE.Mesh(geo.smallSphere, mats.bugEyeDark);
  eyeA.position.set(-0.13, 0.2, 0.14);
  const eyeB = eyeA.clone();
  eyeB.position.set(0.13, 0.2, 0.14);
  float.add(body, jawTop, jawBottom, eyeA, eyeB);
  const glow = host._glowSprite('#7df7c8', 0.3, 1.05);
  glow.position.y = 0.0;
  float.add(glow);
  root.add(float);

  const phase = entity.id * 1.2;
  const updateFns = [(t) => {
    const chomp = Math.pow(Math.max(0, Math.sin(t * 5.5 + phase)), 2);
    float.position.y = 0.6 + Math.sin(t * 2.6 + phase) * 0.035;
    jawTop.rotation.x = -chomp * 0.55;
    jawBottom.rotation.x = chomp * 0.55;
    glow.material.opacity = 0.24 + 0.12 * Math.sin(t * 3.4 + phase);
  }];
  return { root, updateFns, ownedMaterials: [glow.material], ownedSpriteLabels: [], kind: 'Teeth', float };
}

function buildWalkerView(host, entity) {
  const root = new THREE.Group();
  const mats = host.nativeMats;
  const geo = host.nativeGeo;
  const float = new THREE.Group();
  float.position.y = 0.7;
  const body = new THREE.Mesh(host.geo.orb, mats.walkerBody);
  body.scale.set(0.92, 1.1, 0.9);
  body.castShadow = true;
  const head = new THREE.Mesh(geo.smallSphere, mats.walkerBody);
  head.scale.setScalar(1.5);
  head.position.set(0, 0.22, 0.14);
  const eye = new THREE.Mesh(geo.smallSphere, mats.walkerEye);
  eye.scale.setScalar(0.75);
  eye.position.set(0.01, 0.25, 0.28);
  const legs = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(geo.limb, mats.walkerLimb);
    leg.position.set(sx * 0.14, -0.38, 0.03);
    leg.rotation.z = sx * 0.22;
    leg.castShadow = true;
    legs.push(leg);
    float.add(leg);
    const foot = new THREE.Mesh(geo.skateBlade, mats.walkerLimb);
    foot.scale.set(1.4, 0.8, 0.8);
    foot.position.set(sx * 0.17, -0.66, 0.08);
    float.add(foot);
  }
  float.add(body, head, eye);
  const glow = host._glowSprite('#a07dff', 0.3, 0.95);
  glow.position.y = 0.05;
  float.add(glow);
  root.add(float);

  const phase = entity.id * 1.7;
  const updateFns = [(t) => {
    float.position.y = 0.7 + Math.sin(t * 3.4 + phase) * 0.05;
    float.rotation.z = Math.sin(t * 4.8 + phase) * 0.07;
    legs.forEach((leg, i) => {
      leg.rotation.x = Math.sin(t * 8.5 + i * Math.PI + phase) * 0.3;
    });
    glow.material.opacity = 0.25 + 0.12 * Math.sin(t * 2.9 + phase);
  }];
  return { root, updateFns, ownedMaterials: [glow.material], ownedSpriteLabels: [], kind: 'Walker', float };
}

function buildBlobView(host, entity) {
  const root = new THREE.Group();
  const mats = host.nativeMats;
  const geo = host.nativeGeo;
  const body = new THREE.Mesh(geo.blob, mats.blobBody);
  body.scale.set(1.1, 0.78, 1.1);
  body.position.y = 0.42;
  body.castShadow = true;
  const core = new THREE.Mesh(geo.smallSphere, mats.blobCore);
  core.scale.setScalar(1.8);
  core.position.set(0.08, 0.4, 0.1);
  const core2 = core.clone();
  core2.scale.setScalar(1.2);
  core2.position.set(-0.11, 0.5, -0.05);
  const glow = host._glowSprite('#72e8ff', 0.36, 1.2);
  glow.position.y = 0.3;
  root.add(body, core, core2, glow);

  const phase = entity.id * 1.4;
  const updateFns = [(t) => {
    const wobble = 1 + 0.06 * Math.sin(t * 4.5 + phase);
    body.scale.set(1.1 * wobble, 0.78 / wobble, 1.1 * wobble);
    core.position.x = 0.08 + Math.sin(t * 2.1 + phase) * 0.06;
    body.position.y = 0.42 + Math.sin(t * 2.5 + phase) * 0.02;
    glow.material.opacity = 0.3 + 0.14 * Math.sin(t * 3.1 + phase);
  }];
  return { root, updateFns, ownedMaterials: [glow.material], ownedSpriteLabels: [], kind: 'Blob' };
}

function buildParameciumView(host, entity) {
  const root = new THREE.Group();
  const mats = host.nativeMats;
  const geo = host.nativeGeo;
  const body = new THREE.Mesh(geo.para, mats.paraBody);
  body.scale.set(1.15, 0.5, 0.75);
  body.position.y = 0.36;
  body.castShadow = true;
  const cilia = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const c = new THREE.Mesh(geo.paraCilium, mats.paraCilia);
    c.position.set(Math.cos(a) * 0.33, 0.38, Math.sin(a) * 0.23);
    c.rotation.z = Math.cos(a) * 1.2;
    c.rotation.x = Math.sin(a) * 1.2;
    c.scale.setScalar(0.72);
    c.castShadow = true;
    cilia.push(c);
    root.add(c);
  }
  const nucleus = new THREE.Mesh(geo.smallSphere, mats.blobCore);
  nucleus.scale.setScalar(1.6);
  nucleus.position.set(0.04, 0.42, 0.08);
  root.add(body, nucleus);
  const glow = host._glowSprite('#c58cff', 0.3, 1.1);
  glow.position.y = 0.3;
  root.add(glow);

  const phase = entity.id * 1.3;
  const updateFns = [(t) => {
    body.scale.x = 1.15 + Math.sin(t * 4.1 + phase) * 0.05;
    body.scale.z = 0.75 - Math.sin(t * 4.1 + phase) * 0.04;
    cilia.forEach((c, i) => {
      const a = (i / 14) * Math.PI * 2;
      c.rotation.x = Math.sin(a) * 1.2 + Math.sin(t * 7.5 + i * 0.9 + phase) * 0.2;
    });
    glow.material.opacity = 0.24 + 0.12 * Math.sin(t * 2.8 + phase);
  }];
  return { root, updateFns, ownedMaterials: [glow.material], ownedSpriteLabels: [], kind: 'Paramecium' };
}

function buildIceSkatesView(host, entity) {
  const root = new THREE.Group();
  const mats = host.nativeMats;
  const geo = host.nativeGeo;
  const baseDisc = new THREE.Mesh(host.geo.bootDisc, new THREE.MeshBasicMaterial({
    color: '#b6f1ff', transparent: true, opacity: 0.22, toneMapped: false,
  }));
  baseDisc.rotation.x = -Math.PI / 2;
  baseDisc.position.y = 0.136;
  const item = new THREE.Group();
  item.position.y = 0.5;
  for (const sx of [-1, 1]) {
    const boot = new THREE.Mesh(geo.skateBoot, mats.iceSkates);
    boot.position.set(sx * 0.12, 0.04, 0);
    boot.castShadow = true;
    const blade = new THREE.Mesh(geo.skateBlade, mats.iceSkatesBlade);
    blade.position.set(sx * 0.12, -0.12, 0.03);
    blade.castShadow = true;
    item.add(boot, blade);
  }
  const glow = host._glowSprite('#b6f1ff', 0.42, 1.05);
  glow.position.y = 0.5;
  root.add(baseDisc, item, glow);
  const phase = entity.id * 0.8;
  const updateFns = [(t) => {
    item.position.y = 0.5 + Math.sin(t * 2.6 + phase) * 0.065;
    item.rotation.y = Math.sin(t * 1.7 + phase) * 0.55;
    glow.material.opacity = 0.36 + 0.12 * Math.sin(t * 3.2 + phase);
  }];
  return { root, updateFns, ownedMaterials: [baseDisc.material, glow.material], ownedSpriteLabels: [], kind: 'IceSkates' };
}

export function buildNativeEntityView(host, entity) {
  const kind = entity.kind;
  if (kind === 'Chip') return buildChipView(host, entity);
  if (kind === 'Socket') return buildSocketView(host, entity);
  if (kind === 'Block') return buildBlockView(host, entity);
  if (kind === 'IceBlock') return buildIceBlockView(host, entity);
  if (kind === 'Bomb') return buildBombView(host, entity);
  if (kind === 'Thief') return buildThiefView(host, entity);
  if (kind === 'Bug') return buildBugView(host, entity);
  if (kind === 'FireBall' || kind === 'PinkBall') return buildBallView(host, entity, kind);
  if (kind === 'Tank') return buildTankView(host, entity);
  if (kind === 'Glider') return buildGliderView(host, entity);
  if (kind === 'Teeth') return buildTeethView(host, entity);
  if (kind === 'Walker') return buildWalkerView(host, entity);
  if (kind === 'Blob') return buildBlobView(host, entity);
  if (kind === 'Paramecium') return buildParameciumView(host, entity);
  if (kind === 'IceSkates') return buildIceSkatesView(host, entity);

  const keyChar = { BlueKey: 'B', RedKey: 'R', GreenKey: 'G', YellowKey: 'Y' }[kind];
  if (keyChar) {
    const bv = dummyVisual();
    const g = host._buildKey(bv, keyChar, entity.x, entity.y);
    return makeEntityView(host, g, bv, { kind });
  }
  const bootType = { Flippers: 'flippers', FireBoots: 'fire', SuctionBoots: 'suction' }[kind];
  if (bootType) {
    const bv = dummyVisual();
    const g = host._buildBoots(bv, bootType, entity.x, entity.y);
    return makeEntityView(host, g, bv, { kind });
  }
  return null;
}

/* ------------------------------ traps ------------------------------------ */

export function buildTrapView(host) {
  const root = new THREE.Group();
  const mats = host.nativeMats;
  const geo = host.nativeGeo;
  const plate = new THREE.Mesh(geo.trapBase, mats.trapPlate);
  plate.position.y = 0.15;
  plate.scale.setScalar(0.95);
  plate.receiveShadow = true;
  root.add(plate);

  const jawGroup = new THREE.Group();
  const jaws = [];
  const N = 8;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const jaw = new THREE.Mesh(geo.trapJaw, i % 2 === 0 ? mats.trapJaw : mats.trapSpike);
    jaw.position.set(Math.cos(a) * 0.3, 0.3, Math.sin(a) * 0.3);
    jaw.rotation.z = -Math.cos(a) * 0.62;
    jaw.rotation.x = Math.sin(a) * 0.62;
    jaw.castShadow = true;
    jaws.push({ jaw, a });
    jawGroup.add(jaw);
  }
  root.add(jawGroup);
  const glow = host._glowSprite('#6be6d4', 0.3, 1.0);
  glow.position.y = 0.32;
  root.add(glow);
  return {
    root, plate, jawGroup, jaws, glow, open: false, openMix: 0,
    ownedMaterials: [glow.material],
    updateFns: [],
  };
}

export function animateTrap(view, t, dt) {
  view.openMix += (view.open ? 1 : 0 - view.openMix) * Math.min(1, dt * 10);
  const mix = view.openMix;
  // Closed: jaws bristle upright. Open: jaws fold low into the plate.
  view.jawGroup.position.y = 0.02 - mix * 0.1;
  view.jawGroup.scale.y = 1 - mix * 0.62;
  for (const { jaw, a } of view.jaws) {
    const closedTilt = 0.58;
    const openTilt = 1.32;
    const tilt = closedTilt + (openTilt - closedTilt) * mix + Math.sin(t * 1.8 + a) * 0.04 * (1 - mix);
    jaw.rotation.z = -Math.cos(a) * tilt;
    jaw.rotation.x = Math.sin(a) * tilt;
  }
  view.glow.material.opacity = (0.42 - mix * 0.32) * (0.8 + 0.2 * Math.sin(t * 3.2));
  view.glow.material.color.set(mix > 0.5 ? '#4fe6ff' : '#ff7f72');
}

export const NATIVE_FACING_YAW = FACING_YAW;
export const NATIVE_FLOOR_TOP = FLOOR_TOP;
export const NATIVE_KEY_COLORS = KEY_COLORS;
export const NATIVE_BOOT_META = { Flippers: 'flippers', FireBoots: 'fire', IceSkates: 'ice', SuctionBoots: 'suction' };
