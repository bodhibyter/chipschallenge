import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SpriteLabel } from './pixel-font.js';
import {
  createNativeMaterials, createNativeGeo, buildNativeTile, buildNativeEntityView,
  buildTrapView, animateTrap,
} from './native-visuals.js';
import { terrainName } from '../game/chipengine.js';

const FLOOR_TOP = 0.13;
const FACING_YAW = { down: 0, right: Math.PI / 2, up: Math.PI, left: -Math.PI / 2 };
const KEY_COLORS = { r: '#ff5f6d', b: '#4aa8ff', y: '#ffd34e', g: '#4bff9e' };
const BOOT_COLORS = { flippers: '#4fe8ff', fire: '#ff7a3d', suction: '#c084ff' };
const FORCE_YAW = { up: 0, down: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };
// Close-up follow framing amplifies specular bloom and key-light glare; tone
// the post-processing and key light down only while auto-follow is active.
const VIEW_EXPOSURE = 1.08;
const FOLLOW_VIEW_EXPOSURE = 0.94;
const VIEW_BLOOM_STRENGTH = 0.36;
const FOLLOW_VIEW_BLOOM_STRENGTH = 0.2;
const KEY_LIGHT_INTENSITY = 2.45;
const FOLLOW_KEY_LIGHT_INTENSITY = 1.8;
// Distance multipliers for close-up follow and orthographic top-down framing.
const FOLLOW_ZOOM_MIN = 0.5;
const FOLLOW_ZOOM_MAX = 2.8;
const TOP_ZOOM_MIN = 0.5;
const TOP_ZOOM_MAX = 2.8;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;

// Engine events serialize grid positions as [x, y] pairs; accept both array
// and object shapes so terrain updates and VFX always resolve to the tile.
function eventPosition(pos) {
  if (Array.isArray(pos)) return { x: pos[0], y: pos[1] };
  return { x: pos?.x ?? 0, y: pos?.y ?? 0 };
}

function itemColors(item) {
  const name = String(item || '');
  if (name.includes('Chip')) return ['#ffc84a', '#35f2e2', '#fff8d8'];
  if (name.includes('Red')) return ['#ff5f6d', '#ffb0a8', '#ff8a98'];
  if (name.includes('Blue')) return ['#4aa8ff', '#9ee2ff', '#2f6dc4'];
  if (name.includes('Green')) return ['#4bff9e', '#a8ffd1', '#1fae6e'];
  if (name.includes('Yellow')) return ['#ffd34e', '#fff0a8', '#e2a838'];
  if (name.includes('Flippers') || name.includes('IceSkates')) return ['#4fe8ff', '#b7f4ff', '#2b93c4'];
  if (name.includes('FireBoots')) return ['#ff7a3d', '#ffd15c', '#ff4f1f'];
  if (name.includes('SuctionBoots')) return ['#c084ff', '#e5c8ff', '#8b55cc'];
  return ['#8cfff4', '#ffffff'];
}

function keyEventColors(key) {
  const name = String(key || '').toLowerCase();
  if (name.includes('red')) return ['#ff5f6d', '#ffb0a8'];
  if (name.includes('blue')) return ['#4aa8ff', '#9ee2ff'];
  if (name.includes('green')) return ['#4bff9e', '#a8ffd1'];
  if (name.includes('yellow')) return ['#ffd34e', '#fff0a8'];
  return ['#8cfff4', '#ffffff'];
}

function terrainEventColor(nextName, prevName) {
  const old = String(prevName || '');
  if (old === 'Water' || old === 'WaterHazard') return '#58dcff';
  if (old === 'Fire') return '#ff8a3d';
  if (old === 'Dirt') return '#7d5a3c';
  if (old === 'ToggleWall' || old === 'ToggleFloor') return '#5de2ff';
  if (old === 'HiddenWall' || old === 'InvisibleWall' || old === 'RealBlueWall' || old === 'FakeBlueWall') return '#6cb8ff';
  const next = String(nextName || '');
  if (next === 'ToggleWall' || next === 'ToggleFloor') return '#5de2ff';
  if (next === 'DirtBlock') return '#7d5a3c';
  if (next === 'Wall' || next === 'HiddenWall' || next === 'InvisibleWall') return '#79d6ff';
  if (next === 'Floor') return null;
  return null;
}
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInCubic = (t) => t * t * t;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

function shortestAngle(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeArrowGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.16, -0.3);
  shape.lineTo(0.16, -0.3);
  shape.lineTo(0.16, 0.02);
  shape.lineTo(0.31, 0.02);
  shape.lineTo(0, 0.35);
  shape.lineTo(-0.31, 0.02);
  shape.lineTo(-0.16, 0.02);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.055, bevelEnabled: false, curveSegments: 1 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export class World {
  constructor(container, { reduceMotion = false } = {}) {
    this.container = container;
    this.reduceMotion = reduceMotion;
    this.cols = 0;
    this.rows = 0;
    this.time = 0;
    this.paused = false;
    this.autoOrbit = false;
    this.zoomed = false;
    this.follow = false;
    this.followZoom = 1;
    this.topDown = false;
    this.topZoom = 1;
    this.topZoomPos = 1;
    this.portalOpen = false;
    this.portal = null;
    this.defaultDist = 12;
    this.attractDist = 14;
    this.visuals = new Map();
    this.monsterViews = new Map();
    this.nativeLevel = null;
    this.entityViews = new Map();
    this.exitPortals = [];
    this.trapViews = new Map();
    this.nativeMats = createNativeMaterials();
    this.nativeGeo = createNativeGeo();
    this.bumpPulse = { dir: null, until: 0 };
    this._soundHook = null;
    this._lastMonsterSound = 0;
    this.tweens = [];
    this.particles = [];
    this.effectMeshes = new Set();
    this.trauma = 0;
    this.lastFrame = null;
    this.dragging = false;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x060d1c, 0.012);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    this.camera.position.set(0, 11, 9);
    // Overhead orthographic camera for the 2D-style top-down view.
    this.topCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.topCamera.position.set(0, 30, 0);
    this.topCamera.up.set(0, 0, -1);
    this.topCamera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = VIEW_EXPOSURE;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.className = 'world-canvas';
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(this.renderer.domElement);

    this.glowTexture = makeGlowTexture();
    this._buildGeometry();
    this._buildMaterials();
    this._buildLights();
    this._buildBackdrop();
    this._buildComposer();
    this._bindInput();

    // Camera spherical rig.
    this.camGoal = { yaw: 0.27, elev: 0.94, dist: this.defaultDist };
    this.camPos = { ...this.camGoal };
    this.camTargetGoal = new THREE.Vector3();
    this.camTarget = new THREE.Vector3();

    this.boardGroup = new THREE.Group();
    this.scene.add(this.boardGroup);
    this.playerRoot = null;
    this.hopGroup = null;
    this.bodyGroup = null;
    this.playerGlow = null;

    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._resizeObserver.observe(container);
    this.resize();

    this._boundTick = (now) => this._tick(now);
    this._raf = requestAnimationFrame(this._boundTick);
  }

  /* ----------------------------- construction ---------------------------- */

  _buildGeometry() {
    this.geo = {
      floor: new RoundedBoxGeometry(0.94, 0.15, 0.94, 2, 0.055),
      floorTop: new RoundedBoxGeometry(0.74, 0.028, 0.74, 2, 0.018),
      wall: new RoundedBoxGeometry(0.92, 1.0, 0.92, 2, 0.08),
      wallFrame: new THREE.EdgesGeometry(new THREE.BoxGeometry(0.96, 1.02, 0.96)),
      wallCap: new RoundedBoxGeometry(0.64, 0.055, 0.64, 2, 0.025),
      wallTrim: new RoundedBoxGeometry(0.8, 0.032, 0.8, 2, 0.018),
      chipOuter: new THREE.CylinderGeometry(0.28, 0.28, 0.075, 6, 1),
      chipInner: new THREE.CylinderGeometry(0.17, 0.17, 0.095, 6, 1),
      chipCore: new THREE.CylinderGeometry(0.055, 0.055, 0.12, 12, 1),
      block: new RoundedBoxGeometry(0.8, 0.8, 0.8, 3, 0.1),
      blockTop: new RoundedBoxGeometry(0.52, 0.035, 0.52, 2, 0.02),
      stud: new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10, 1),
      doorSlab: new RoundedBoxGeometry(0.72, 0.8, 0.28, 2, 0.07),
      doorRail: new RoundedBoxGeometry(0.06, 0.78, 0.04, 2, 0.018),
      portalHoop: new THREE.TorusGeometry(0.35, 0.045, 10, 44),
      portalBaseRing: new THREE.TorusGeometry(0.4, 0.035, 10, 40),
      portalOrbit: new THREE.TorusGeometry(0.47, 0.016, 6, 44),
      portalDisc: new THREE.CircleGeometry(0.33, 56),
      portalBaseDisc: new THREE.CircleGeometry(0.34, 40),
      warpRing: new THREE.TorusGeometry(0.38, 0.035, 10, 36),
      warpArc: new THREE.TorusGeometry(0.22, 0.026, 8, 20, Math.PI * 0.8),
      warpArcOuter: new THREE.TorusGeometry(0.31, 0.022, 8, 20, Math.PI * 0.55),
      warpDisc: new THREE.CircleGeometry(0.3, 36),
      warpBaseDisc: new THREE.CircleGeometry(0.35, 36),
      bootRing: new THREE.TorusGeometry(0.26, 0.03, 8, 30),
      bootDisc: new THREE.CircleGeometry(0.24, 30),
      fin: new THREE.CapsuleGeometry(0.075, 0.3, 4, 8),
      bootShaft: new THREE.CapsuleGeometry(0.075, 0.19, 4, 8),
      bootFoot: new RoundedBoxGeometry(0.15, 0.1, 0.25, 2, 0.04),
      cup: new THREE.CylinderGeometry(0.16, 0.11, 0.1, 16, 1),
      cupStem: new THREE.CylinderGeometry(0.055, 0.055, 0.22, 10, 1),
      cupRing: new THREE.TorusGeometry(0.1, 0.03, 8, 20),
      orb: new THREE.IcosahedronGeometry(0.27, 1),
      orbEdges: null, // filled below
      shard: new THREE.OctahedronGeometry(0.065, 0),
      flame: new THREE.ConeGeometry(0.11, 0.42, 8, 2),
      keyRing: new THREE.TorusGeometry(0.11, 0.045, 8, 22),
      keyShaft: new RoundedBoxGeometry(0.36, 0.075, 0.075, 2, 0.032),
      keyTooth: new RoundedBoxGeometry(0.075, 0.12, 0.075, 2, 0.025),
      arrow: makeArrowGeometry(),
      cone: new THREE.ConeGeometry(0.055, 0.18, 8, 1),
    };
    this.geo.orbEdges = new THREE.EdgesGeometry(this.geo.orb);
  }

  _buildMaterials() {
    this.mats = {
      floorA: new THREE.MeshStandardMaterial({ color: '#162633', roughness: 0.58, metalness: 0.32 }),
      floorB: new THREE.MeshStandardMaterial({ color: '#12202d', roughness: 0.6, metalness: 0.3 }),
      floorTopA: new THREE.MeshStandardMaterial({
        color: '#243b4d', roughness: 0.34, metalness: 0.55, emissive: '#0c3340', emissiveIntensity: 0.34,
      }),
      floorTopB: new THREE.MeshStandardMaterial({
        color: '#1f3446', roughness: 0.36, metalness: 0.52, emissive: '#0a2c38', emissiveIntensity: 0.3,
      }),
      wall: new THREE.MeshStandardMaterial({
        color: '#355d78', roughness: 0.46, metalness: 0.2, emissive: '#0d3d58', emissiveIntensity: 0.55,
      }),
      wallCap: new THREE.MeshStandardMaterial({
        color: '#58c7d9', roughness: 0.28, metalness: 0.35, emissive: '#5ce9ff', emissiveIntensity: 0.8,
      }),
      wallTrim: new THREE.MeshStandardMaterial({
        color: '#2f9eb5', roughness: 0.25, metalness: 0.3, emissive: '#5de8ff', emissiveIntensity: 1.1,
      }),
      wallOutline: new THREE.LineBasicMaterial({
        color: '#a2f4ff', transparent: true, opacity: 0.68, toneMapped: false, depthWrite: false,
      }),
      chipOuter: new THREE.MeshStandardMaterial({
        color: '#0f6472', roughness: 0.25, metalness: 0.55, emissive: '#27c7d9', emissiveIntensity: 0.62,
      }),
      chipInner: new THREE.MeshStandardMaterial({
        color: '#ffc84a', roughness: 0.2, metalness: 0.7, emissive: '#ffb020', emissiveIntensity: 0.85,
      }),
      chipCore: new THREE.MeshStandardMaterial({
        color: '#fff8d8', roughness: 0.15, metalness: 0.3, emissive: '#fff0c4', emissiveIntensity: 1.1,
      }),
      block: new THREE.MeshStandardMaterial({ color: '#384034', roughness: 0.55, metalness: 0.35 }),
      blockTop: new THREE.MeshStandardMaterial({
        color: '#1f5a5c', roughness: 0.3, metalness: 0.45, emissive: '#35c7bf', emissiveIntensity: 0.3,
      }),
      blockStud: new THREE.MeshStandardMaterial({
        color: '#ffb04a', roughness: 0.3, metalness: 0.5, emissive: '#ff9a2e', emissiveIntensity: 0.75,
      }),
      forceArrow: new THREE.MeshStandardMaterial({
        color: '#ffb23e', roughness: 0.28, metalness: 0.4, emissive: '#ff9d2e', emissiveIntensity: 0.85,
      }),
      forceDisc: new THREE.MeshBasicMaterial({ color: '#ff9d2e', transparent: true, opacity: 0.26, toneMapped: false }),
      flameRed: new THREE.MeshStandardMaterial({
        color: '#ff5f1f', roughness: 0.5, metalness: 0.05, emissive: '#ff4a10', emissiveIntensity: 0.9,
      }),
      flameYellow: new THREE.MeshStandardMaterial({
        color: '#ffcf55', roughness: 0.45, metalness: 0.05, emissive: '#ffb733', emissiveIntensity: 1.15,
      }),
      warpArc: new THREE.MeshStandardMaterial({
        color: '#7c6cff', roughness: 0.25, metalness: 0.45, emissive: '#9a7cff', emissiveIntensity: 0.75,
      }),
      warpArcBright: new THREE.MeshStandardMaterial({
        color: '#d6c6ff', roughness: 0.2, metalness: 0.4, emissive: '#c8a8ff', emissiveIntensity: 0.95,
      }),
      warpDiscMat: new THREE.MeshBasicMaterial({ color: '#9a6bff', transparent: true, opacity: 0.32, toneMapped: false }),
      flippers: new THREE.MeshStandardMaterial({
        color: '#3cd1e8', roughness: 0.3, metalness: 0.3, emissive: '#2ad9ff', emissiveIntensity: 0.5,
      }),
      fireBoots: new THREE.MeshStandardMaterial({
        color: '#ff8a45', roughness: 0.35, metalness: 0.25, emissive: '#ff6f24', emissiveIntensity: 0.55,
      }),
      suctionBoots: new THREE.MeshStandardMaterial({
        color: '#b98bff', roughness: 0.32, metalness: 0.35, emissive: '#9a6cff', emissiveIntensity: 0.52,
      }),
      bootSole: new THREE.MeshStandardMaterial({ color: '#1c2431', roughness: 0.6, metalness: 0.3 }),
      glitchCore: new THREE.MeshStandardMaterial({
        color: '#1d0a28', roughness: 0.3, metalness: 0.6, emissive: '#ff2d6f', emissiveIntensity: 0.38,
      }),
      glitchWire: new THREE.LineBasicMaterial({ color: '#ff5ccf', transparent: true, opacity: 0.92, toneMapped: false }),
      glitchShardPink: new THREE.MeshStandardMaterial({
        color: '#ff86c8', roughness: 0.2, metalness: 0.3, emissive: '#ff2f86', emissiveIntensity: 0.9,
      }),
      glitchShardCyan: new THREE.MeshStandardMaterial({
        color: '#7df9ff', roughness: 0.2, metalness: 0.3, emissive: '#3ad7ff', emissiveIntensity: 0.85,
      }),
      playerCream: new THREE.MeshStandardMaterial({ color: '#f0e7d7', roughness: 0.6, metalness: 0.12 }),
      playerDark: new THREE.MeshStandardMaterial({ color: '#1a2740', roughness: 0.5, metalness: 0.35 }),
      playerHelmet: new THREE.MeshStandardMaterial({
        color: '#ff8a4c', roughness: 0.35, metalness: 0.25, emissive: '#c5461a', emissiveIntensity: 0.22,
      }),
      playerVisor: new THREE.MeshStandardMaterial({
        color: '#1a4f63', roughness: 0.15, metalness: 0.5, emissive: '#6df6ff', emissiveIntensity: 0.95,
      }),
      playerAntenna: new THREE.MeshStandardMaterial({
        color: '#a7f8ff', roughness: 0.2, metalness: 0.2, emissive: '#66ebff', emissiveIntensity: 1.05,
      }),
      playerBack: new THREE.MeshStandardMaterial({
        color: '#31547c', roughness: 0.45, metalness: 0.3, emissive: '#183b5a', emissiveIntensity: 0.2,
      }),
      key: {},
      doorBody: {},
      doorGlow: {},
      warpBaseRing: new THREE.MeshStandardMaterial({
        color: '#4c3d84', roughness: 0.3, metalness: 0.5, emissive: '#8f70ff', emissiveIntensity: 0.55,
      }),
      bootBaseRing: {},
    };

    for (const [color, hex] of Object.entries(KEY_COLORS)) {
      const bright = new THREE.Color(hex);
      this.mats.key[color] = new THREE.MeshStandardMaterial({
        color: bright.clone().multiplyScalar(0.62),
        roughness: 0.25,
        metalness: 0.4,
        emissive: hex,
        emissiveIntensity: 0.5,
      });
      this.mats.doorBody[color] = new THREE.MeshStandardMaterial({
        color: bright.clone().multiplyScalar(0.24),
        roughness: 0.38,
        metalness: 0.5,
        emissive: hex,
        emissiveIntensity: 0.16,
      });
      this.mats.doorGlow[color] = new THREE.MeshStandardMaterial({
        color: bright.clone(),
        roughness: 0.25,
        metalness: 0.35,
        emissive: hex,
        emissiveIntensity: 0.8,
      });
    }
    for (const [boot, hex] of Object.entries(BOOT_COLORS)) {
      this.mats.bootBaseRing[boot] = new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex).clone().multiplyScalar(0.45),
        roughness: 0.3,
        metalness: 0.45,
        emissive: hex,
        emissiveIntensity: 0.6,
      });
    }

    // Animated liquid shaders.
    this.waterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying float vWave;
        void main() {
          vUv = uv;
          vec3 p = position;
          float wave = sin(p.x * 9.0 + uTime * 2.3) * 0.5 + cos(p.y * 8.0 - uTime * 1.8) * 0.5;
          p.z += wave * 0.03;
          vWave = wave;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying float vWave;
        void main() {
          float a = uTime * 2.2;
          float ripple = sin(vUv.x * 22.0 + a) * sin(vUv.y * 19.0 - a * 0.8);
          float swell = sin(vUv.x * 7.0 - a * 0.5 + vUv.y * 6.0) * 0.5 + 0.5;
          vec3 deep = vec3(0.025, 0.11, 0.23);
          vec3 cyan = vec3(0.12, 0.56, 0.78);
          vec3 glint = vec3(0.56, 0.92, 1.0);
          vec3 col = mix(deep, cyan, clamp(swell * 0.65 + ripple * 0.22 + vWave * 0.18, 0.0, 1.0));
          col = mix(col, glint, smoothstep(0.6, 0.95, ripple * 0.5 + 0.5) * 0.5);
          float alpha = 0.88 - smoothstep(0.78, 1.0, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5))) * 0.5;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.fireMat = new THREE.ShaderMaterial({
      toneMapped: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          vec2 p = vUv;
          float n = noise(vec2(p.x * 5.0 + uTime * 0.7, p.y * 5.0 - uTime * 0.9));
          float n2 = noise(vec2(p.x * 11.0 - uTime * 0.4, p.y * 11.0 + uTime * 1.1));
          float heat = n * 0.65 + n2 * 0.35;
          vec3 ember = vec3(0.32, 0.045, 0.015);
          vec3 orange = vec3(1.0, 0.34, 0.06);
          vec3 yellow = vec3(1.0, 0.78, 0.25);
          vec3 col = mix(ember, orange, smoothstep(0.2, 0.62, heat));
          col = mix(col, yellow, smoothstep(0.64, 0.9, heat));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const portalShader = {
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    };
    this.portalShader = portalShader;
  }

  _buildLights() {
    this.scene.add(new THREE.HemisphereLight(0xa8e7ff, 0x2b1a3c, 1.0));
    this.scene.add(new THREE.AmbientLight(0x31466b, 0.28));

    const key = new THREE.DirectionalLight(0xffe7cf, KEY_LIGHT_INTENSITY);
    key.position.set(7, 14, 9);
    key.target.position.set(0, 0, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -11;
    key.shadow.camera.right = 11;
    key.shadow.camera.top = 11;
    key.shadow.camera.bottom = -11;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 40;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.025;
    this.keyLight = key;
    this.scene.add(key);
    this.scene.add(key.target);

    const fill = new THREE.DirectionalLight(0x4d8cff, 0.8);
    fill.position.set(-8, 6, -7);
    fill.target.position.set(0, 0, 0);
    this.scene.add(fill);
    this.scene.add(fill.target);
  }

  _buildBackdrop() {
    const skyGeo = new THREE.SphereGeometry(80, 36, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 deep = vec3(0.008, 0.012, 0.03);
          vec3 horizon = vec3(0.035, 0.11, 0.18);
          vec3 zenith = vec3(0.012, 0.025, 0.07);
          vec3 col = mix(deep, horizon, smoothstep(-0.75, -0.05, h));
          col = mix(col, zenith, smoothstep(-0.05, 0.75, h));
          float angle = atan(d.x, d.z);
          float arc = smoothstep(0.92, 1.0, abs(sin(angle * 2.0 + 0.4))) * smoothstep(-0.35, 0.05, h) * smoothstep(0.65, 0.05, h);
          col += vec3(0.05, 0.18, 0.15) * arc * 0.45;
          float glow = exp(-pow(h * 2.3, 2.0)) * 0.05;
          col += vec3(0.12, 0.34, 0.3) * glow;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.frustumCulled = false;
    this.scene.add(sky);

    // Orbital coordinate deck beneath the grid.
    const grid = new THREE.GridHelper(80, 80, 0x1f7a91, 0x103b50);
    grid.position.y = -1.18;
    grid.material.transparent = true;
    grid.material.opacity = 0.26;
    grid.material.depthWrite = false;
    grid.material.toneMapped = false;
    this.scene.add(grid);

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#35b7d6', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(12.4, 0.035, 6, 96), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -1.13;
    this.scene.add(ring);

    const outerRingMat = new THREE.MeshBasicMaterial({
      color: '#a582ff', transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(16.8, 0.05, 6, 120), outerRingMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = -1.14;
    this.scene.add(outerRing);

    // Star dust above the vault.
    const starCount = 140;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 18 + Math.random() * 32;
      starPositions[i * 3] = Math.cos(angle) * radius;
      starPositions[i * 3 + 1] = -2 + Math.random() * 26;
      starPositions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#9de6ff', size: 0.16, transparent: true, opacity: 0.65, depthWrite: false, fog: false, toneMapped: false,
    });
    this.stars = new THREE.Points(starGeo, starMat);
    this.scene.add(this.stars);

    // Drifting motes near the deck.
    const moteCount = 90;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 7 + Math.random() * 16;
      motePositions[i * 3] = Math.cos(angle) * radius;
      motePositions[i * 3 + 1] = -0.6 + Math.random() * 5;
      motePositions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: '#69d9ff', size: 0.12, transparent: true, opacity: 0.42, depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending, toneMapped: false,
    });
    this.motes = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.motes);
  }

  _buildComposer() {
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(800, 600), VIEW_BLOOM_STRENGTH, 0.48, 0.85);
    this.composer.addPass(this.bloomPass);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  _applyViewLighting(followActive, topDownActive = false) {
    const reduceGlare = Boolean(followActive || topDownActive);
    this.renderer.toneMappingExposure = reduceGlare ? FOLLOW_VIEW_EXPOSURE : VIEW_EXPOSURE;
    this.bloomPass.strength = reduceGlare ? FOLLOW_VIEW_BLOOM_STRENGTH : VIEW_BLOOM_STRENGTH;
    if (this.keyLight) this.keyLight.intensity = reduceGlare ? FOLLOW_KEY_LIGHT_INTENSITY : KEY_LIGHT_INTENSITY;
  }

  zoomScale(multiplier) {
    if (!Number.isFinite(multiplier) || multiplier <= 0) return false;
    if (this.topDown && !this.attract) {
      this.topZoom = clamp(this.topZoom * multiplier, TOP_ZOOM_MIN, TOP_ZOOM_MAX);
      return true;
    }
    if (this.follow && !this.attract) {
      this.followZoom = clamp(this.followZoom * multiplier, FOLLOW_ZOOM_MIN, FOLLOW_ZOOM_MAX);
      return true;
    }
    const maxDist = Math.max(24, this.defaultDist * 1.35, this.attractDist * 1.35);
    this.camGoal.dist = clamp(this.camGoal.dist * multiplier, 5.5, maxDist);
    this.zoomed = true;
    return true;
  }

  zoomStatus() {
    if (this.topDown && !this.attract) {
      return { mode: this.follow ? 'follow' : 'top', percent: Math.round(100 / this.topZoom) };
    }
    if (this.follow && !this.attract) {
      return { mode: 'follow', percent: Math.round(100 / this.followZoom) };
    }
    const base = this.defaultDist > 0 ? this.defaultDist : 1;
    return { mode: 'board', percent: Math.round((base / this.camGoal.dist) * 100) };
  }

  _bindInput() {
    const el = this.renderer.domElement;
    const pointers = new Map();
    let pinchDist = 0;
    const getPinchDistance = () => {
      const [a, b] = [...pointers.values()];
      if (!a || !b) return 0;
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const onDown = (event) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) {
        this.dragging = true;
        this.lastPX = event.clientX;
        this.lastPY = event.clientY;
        pinchDist = 0;
      } else {
        this.dragging = false;
        pinchDist = getPinchDistance();
      }
      try { el.setPointerCapture(event.pointerId); } catch { /* noop */ }
    };
    const onMove = (event) => {
      const track = pointers.get(event.pointerId);
      if (!track) return;
      track.x = event.clientX;
      track.y = event.clientY;
      if (pointers.size >= 2) {
        const dist = getPinchDistance();
        if (pinchDist > 0 && dist > 0) this.zoomScale(pinchDist / dist);
        pinchDist = dist;
        return;
      }
      if (!this.dragging) return;
      const dx = event.clientX - this.lastPX;
      const dy = event.clientY - this.lastPY;
      this.lastPX = event.clientX;
      this.lastPY = event.clientY;
      // The 2D overhead view stays grid-aligned; dragging orbits only in 3D.
      if (this.topDown && !this.attract) return;
      this.camGoal.yaw -= dx * 0.006;
      this.camGoal.elev = clamp(this.camGoal.elev - dy * 0.0045, 0.45, 1.28);
    };
    const onUp = (event) => {
      pointers.delete(event.pointerId);
      pinchDist = pointers.size >= 2 ? getPinchDistance() : 0;
      if (pointers.size < 2) this.dragging = false;
    };
    const onWheel = (event) => {
      event.preventDefault();
      this.zoomScale(Math.exp(event.deltaY * 0.0012));
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('contextmenu', (event) => event.preventDefault());
    this._pointerHandlers = { el, onDown, onMove, onUp, onWheel };
  }

  /* ------------------------------ tile visuals --------------------------- */

  _cellCenter(x, y) {
    return { x: x - (this.cols - 1) / 2, y: 0, z: y - (this.rows - 1) / 2 };
  }

  _worldPoint(x, y, height = FLOOR_TOP) {
    const c = this._cellCenter(x, y);
    return new THREE.Vector3(c.x, height, c.z);
  }

  _key(x, y) {
    return `${x},${y}`;
  }

  _glowSprite(color, opacity, scale) {
    const mat = new THREE.SpriteMaterial({
      map: this.glowTexture, color, transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(scale, scale, 1);
    sprite.renderOrder = 4;
    return sprite;
  }

  _ownerPush(visual, material) {
    visual.ownedMaterials.push(material);
    return material;
  }

  _createVisual(char, x, y) {
    const c = this._cellCenter(x, y);
    const group = new THREE.Group();
    group.position.set(c.x, 0, c.z);
    const visual = { char, x, y, group, feature: null, updateFns: [], ownedMaterials: [], animating: false };

    if (char === '#') {
      const body = new THREE.Mesh(this.geo.wall, this.mats.wall);
      body.position.y = 0.47;
      body.castShadow = true;
      body.receiveShadow = true;
      const outline = new THREE.LineSegments(this.geo.wallFrame, this.mats.wallOutline);
      outline.position.y = 0.47;
      const trim = new THREE.Mesh(this.geo.wallTrim, this.mats.wallTrim);
      trim.position.y = 0.958;
      trim.receiveShadow = true;
      const cap = new THREE.Mesh(this.geo.wallCap, this.mats.wallCap);
      cap.position.y = 1.01;
      cap.castShadow = true;
      cap.receiveShadow = true;
      group.add(body, outline, trim, cap);
    } else {
      const light = (x + y) % 2 === 0;
      const base = new THREE.Mesh(this.geo.floor, light ? this.mats.floorA : this.mats.floorB);
      base.position.y = 0.03;
      base.receiveShadow = true;
      const top = new THREE.Mesh(this.geo.floorTop, light ? this.mats.floorTopA : this.mats.floorTopB);
      top.position.y = 0.114;
      top.receiveShadow = true;
      group.add(base, top);

      switch (char) {
        case 'c': visual.feature = this._buildChip(visual, x, y); break;
        case 'X': visual.feature = this._buildPortal(visual, x, y); break;
        case 'O': visual.feature = this._buildBlock(visual, x, y); break;
        case '~': visual.feature = this._buildWater(visual, x, y); break;
        case 'F': visual.feature = this._buildFire(visual, x, y); break;
        case 'T': visual.feature = this._buildWarp(visual, x, y); break;
        case '1': visual.feature = this._buildBoots(visual, 'flippers', x, y); break;
        case '2': visual.feature = this._buildBoots(visual, 'fire', x, y); break;
        case '3': visual.feature = this._buildBoots(visual, 'suction', x, y); break;
        case '^': case 'v': case '<': case '>': visual.feature = this._buildForce(visual, char, x, y); break;
        case 'R': case 'B': case 'Y': case 'G': visual.feature = this._buildKey(visual, char, x, y); break;
        case 'r': case 'b': case 'y': case 'g': visual.feature = this._buildDoor(visual, char, x, y); break;
        default: break;
      }
      if (visual.feature) group.add(visual.feature);
    }

    this.boardGroup.add(group);
    return visual;
  }

  _buildChip(visual, x, y) {
    const g = new THREE.Group();
    g.position.y = 0.48;
    const outer = new THREE.Mesh(this.geo.chipOuter, this.mats.chipOuter);
    outer.rotation.y = Math.PI / 6;
    outer.castShadow = true;
    const inner = new THREE.Mesh(this.geo.chipInner, this.mats.chipInner);
    inner.castShadow = true;
    const core = new THREE.Mesh(this.geo.chipCore, this.mats.chipCore);
    g.add(outer, inner, core);
    const glow = this._glowSprite('#35f2e2', 0.5, 0.95);
    glow.position.y = -0.08;
    g.add(glow);
    this._ownerPush(visual, glow.material);

    const phase = x * 0.8 + y * 0.5;
    visual.updateFns.push((t) => {
      g.position.y = 0.48 + Math.sin(t * 2.4 + phase) * 0.07;
      g.rotation.y = t * 1.1 + x * 0.6;
      glow.material.opacity = 0.4 + 0.16 * Math.sin(t * 3 + phase);
    });
    return g;
  }

  _buildPortal(visual, _x, _y) {
    const g = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#332057', roughness: 0.32, metalness: 0.55, emissive: '#b068ff', emissiveIntensity: 0.55,
    });
    const baseDiscMat = new THREE.MeshBasicMaterial({
      color: '#8d57ff', transparent: true, opacity: 0.28, toneMapped: false, depthWrite: false,
    });
    const orbitMat = new THREE.MeshBasicMaterial({
      color: '#c489ff', transparent: true, opacity: 0.55, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const discMat = new THREE.ShaderMaterial({
      ...this.portalShader,
      uniforms: {
        uTime: { value: 0 },
        uOpen: { value: 0 },
        uLockedColor: { value: new THREE.Color('#9b62ff') },
        uOpenColor: { value: new THREE.Color('#55f4ff') },
        uGold: { value: new THREE.Color('#ffd25a') },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpen;
        uniform vec3 uLockedColor;
        uniform vec3 uOpenColor;
        uniform vec3 uGold;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float a = atan(p.y, p.x);
          float swirl = sin(a * 3.0 + r * 9.0 - uTime * (2.2 + uOpen * 2.2) + sin(r * 7.0 - uTime * 1.3) * 1.6);
          float spiral = smoothstep(-0.35, 0.62, swirl);
          vec3 locked = mix(vec3(0.09, 0.03, 0.2), uLockedColor, spiral);
          vec3 openCol = mix(uOpenColor * 0.42, uGold, clamp(spiral * 0.72 + 0.2 * sin(a * 5.0 + uTime), 0.0, 1.0));
          vec3 col = mix(locked, openCol, uOpen);
          float edge = smoothstep(1.0, 0.72, r);
          float alpha = edge * (0.52 + 0.42 * spiral) * mix(0.72, 1.0, uOpen);
          gl_FragColor = vec4(col * (1.05 + uOpen * 0.42), alpha);
        }
      `,
    });

    const hoop = new THREE.Mesh(this.geo.portalHoop, frameMat);
    hoop.position.set(0, 0.5, 0);
    hoop.castShadow = true;

    const orbitRing = new THREE.Mesh(this.geo.portalOrbit, orbitMat);
    orbitRing.position.set(0, 0.5, 0);

    const disc = new THREE.Mesh(this.geo.portalDisc, discMat);
    disc.position.set(0, 0.5, 0.002);
    disc.renderOrder = 2;

    const baseRing = new THREE.Mesh(this.geo.portalBaseRing, frameMat);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.145;
    baseRing.receiveShadow = true;

    const baseDisc = new THREE.Mesh(this.geo.portalBaseDisc, baseDiscMat);
    baseDisc.rotation.x = -Math.PI / 2;
    baseDisc.position.y = 0.136;

    g.add(baseDisc, baseRing, hoop, orbitRing, disc);

    const glow = this._glowSprite('#c489ff', 0.52, 1.7);
    glow.position.set(0, 0.5, -0.08);
    g.add(glow);

    const label = new SpriteLabel('LOCKED', {
      color: '#ffa6e4', glow: '#ff4f9a', pixel: 8, worldHeight: 0.25,
    });
    label.sprite.position.set(0, 1.12, 0);
    g.add(label.sprite);

    const light = new THREE.PointLight('#b068ff', 1.4, 5.5, 2);
    light.position.set(0, 0.65, 0.05);
    g.add(light);

    this._ownerPush(visual, frameMat);
    this._ownerPush(visual, baseDiscMat);
    this._ownerPush(visual, orbitMat);
    this._ownerPush(visual, discMat);
    this._ownerPush(visual, glow.material);

    this.portal = {
      visual, frameMat, baseDiscMat, orbitMat, discMat, hoop, orbitRing, baseRing, baseDisc, disc,
      glow, label, light, open: false, glowBase: 0.52, glowScale: 1.7,
    };
    visual.portal = this.portal;
    this._applyPortalState(false);

    const portal = this.portal;
    visual.updateFns.push((t) => {
      discMat.uniforms.uTime.value = t;
      glow.material.opacity = portal.glowBase * (0.68 + 0.24 * Math.sin(t * 3.4));
      glow.scale.setScalar(portal.glowScale * (1 + 0.05 * Math.sin(t * 2.2)));
      orbitRing.rotation.y = t * 0.42;
      orbitRing.rotation.x = Math.sin(t * 0.42) * 0.35;
      label.sprite.position.y = 1.12 + Math.sin(t * 1.5) * 0.035;
    });
    return g;
  }

  _applyPortalState(open) {
    const p = this.portal;
    if (!p) return;
    this._applyPortalTo(p, open);
  }

  _applyPortalTo(p, open) {
    p.open = open;
    p.discMat.uniforms.uOpen.value = open ? 1 : 0;
    p.frameMat.color.set(open ? '#14505a' : '#332057');
    p.frameMat.emissive.set(open ? '#5df6ff' : '#b068ff');
    p.frameMat.emissiveIntensity = open ? 0.78 : 0.55;
    p.baseDiscMat.color.set(open ? '#ffd25a' : '#8d57ff');
    p.baseDiscMat.opacity = open ? 0.38 : 0.28;
    p.orbitMat.color.set(open ? '#8cfff4' : '#c489ff');
    p.orbitMat.opacity = open ? 0.68 : 0.55;
    p.glow.material.color.set(open ? '#ffe38c' : '#c489ff');
    p.glowBase = open ? 0.68 : 0.52;
    p.glowScale = open ? 1.95 : 1.7;
    p.light.color.set(open ? '#ffe08a' : '#b068ff');
    p.light.intensity = open ? 2.1 : 1.4;
    p.label.options.color = open ? '#a7ffe6' : '#ffa6e4';
    p.label.options.glow = open ? '#33d8ff' : '#ff4f9a';
    p.label.set(open ? 'OPEN' : 'LOCKED');
    p.label.sprite.visible = !this.attract;
  }

  _buildBlock(visual, x, y) {
    const g = new THREE.Group();
    g.position.y = 0.5;
    const crate = new THREE.Mesh(this.geo.block, this.mats.block);
    crate.castShadow = true;
    crate.receiveShadow = true;
    const top = new THREE.Mesh(this.geo.blockTop, this.mats.blockTop);
    top.position.y = 0.41;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(crate, top);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const stud = new THREE.Mesh(this.geo.stud, this.mats.blockStud);
        stud.position.set(sx * 0.31, 0.415, sz * 0.31);
        stud.castShadow = true;
        g.add(stud);
      }
    }
    const glow = this._glowSprite('#ffb454', 0.1, 0.9);
    glow.position.y = -0.34;
    g.add(glow);
    this._ownerPush(visual, glow.material);

    const phase = x * 0.4 + y * 0.6;
    visual.updateFns.push((t) => {
      glow.material.opacity = 0.08 + 0.04 * Math.sin(t * 2 + phase);
    });
    return g;
  }

  _buildWater(visual, x, y) {
    const g = new THREE.Group();
    const planeGeo = new THREE.PlaneGeometry(0.94, 0.94, 12, 12);
    const water = new THREE.Mesh(planeGeo, this.waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.142;
    water.renderOrder = 2;
    g.add(water);
    const glow = this._glowSprite('#3cd6ff', 0.4, 1.1);
    glow.position.y = 0.22;
    g.add(glow);
    this._ownerPush(visual, glow.material);

    const phase = x * 0.6 + y * 0.4;
    visual.updateFns.push((t) => {
      glow.material.opacity = 0.32 + 0.12 * Math.sin(t * 2.1 + phase);
    });
    return g;
  }

  _buildFire(visual, x, y) {
    const g = new THREE.Group();
    const planeGeo = new THREE.PlaneGeometry(0.94, 0.94, 1, 1);
    const lava = new THREE.Mesh(planeGeo, this.fireMat);
    lava.rotation.x = -Math.PI / 2;
    lava.position.y = 0.139;
    g.add(lava);

    const flames = new THREE.Group();
    const flamesData = [
      { x: -0.2, z: 0.12, h: 0.7, mat: this.mats.flameRed },
      { x: 0.16, z: -0.14, h: 0.95, mat: this.mats.flameYellow },
      { x: 0.04, z: 0.16, h: 1.1, mat: this.mats.flameRed },
      { x: -0.14, z: -0.18, h: 0.82, mat: this.mats.flameYellow },
      { x: 0.2, z: 0.08, h: 0.62, mat: this.mats.flameRed },
    ];
    flamesData.forEach((f, i) => {
      const cone = new THREE.Mesh(this.geo.flame, f.mat);
      cone.position.set(f.x, 0.22 * f.h, f.z);
      cone.userData = { baseY: 0.22 * f.h, scale: f.h, phase: i * 1.3 + x * 0.5 + y * 0.3 };
      flames.add(cone);
    });
    g.add(flames);

    const glow = this._glowSprite('#ff7a30', 0.5, 1.25);
    glow.position.y = 0.3;
    g.add(glow);
    this._ownerPush(visual, glow.material);

    visual.updateFns.push((t) => {
      glow.material.opacity = 0.42 + 0.14 * Math.sin(t * 4 + x + y);
      for (const cone of flames.children) {
        const d = cone.userData;
        const flicker = 0.78 + 0.28 * Math.sin(t * 7.5 + d.phase) + 0.1 * Math.sin(t * 13 + d.phase * 2);
        cone.scale.set(d.scale, d.scale * Math.max(0.4, flicker), d.scale);
        cone.position.y = d.baseY + Math.sin(t * 6.2 + d.phase) * 0.018;
        cone.rotation.z = Math.sin(t * 3.1 + d.phase) * 0.08;
      }
    });
    return g;
  }

  _buildWarp(visual, x, y) {
    const g = new THREE.Group();
    const baseDisc = new THREE.Mesh(this.geo.warpBaseDisc, this.mats.warpDiscMat);
    baseDisc.rotation.x = -Math.PI / 2;
    baseDisc.position.y = 0.137;

    const ring = new THREE.Mesh(this.geo.warpRing, this.mats.warpBaseRing);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.148;

    const arcA = new THREE.Mesh(this.geo.warpArc, this.mats.warpArcBright);
    arcA.rotation.x = -Math.PI / 2;
    arcA.position.y = 0.178;

    const arcB = new THREE.Mesh(this.geo.warpArcOuter, this.mats.warpArc);
    arcB.rotation.x = -Math.PI / 2;
    arcB.position.y = 0.196;

    const arcC = new THREE.Mesh(this.geo.warpArcOuter, this.mats.warpArc);
    arcC.rotation.x = -Math.PI / 2;
    arcC.position.y = 0.174;
    arcC.rotation.z = Math.PI;

    g.add(baseDisc, ring, arcA, arcB, arcC);

    const glow = this._glowSprite('#a277ff', 0.45, 1.2);
    glow.position.y = 0.22;
    g.add(glow);
    this._ownerPush(visual, glow.material);

    const phase = x * 0.5 + y * 0.7;
    visual.updateFns.push((t) => {
      arcA.rotation.z = t * 0.85 + phase;
      arcB.rotation.z = -t * 0.55 + phase * 0.6;
      arcC.rotation.z = Math.PI + t * 0.35;
      glow.material.opacity = 0.36 + 0.14 * Math.sin(t * 2.8 + phase);
    });
    return g;
  }

  _buildForce(visual, char, x, y) {
    const g = new THREE.Group();
    const dir = { '^': 'up', v: 'down', '<': 'left', '>': 'right' }[char];
    const pivot = new THREE.Group();
    pivot.rotation.y = FORCE_YAW[dir];
    const arrow = new THREE.Mesh(this.geo.arrow, this.mats.forceArrow);
    arrow.position.y = 0.146;
    arrow.castShadow = true;
    pivot.add(arrow);

    const disc = new THREE.Mesh(this.geo.warpBaseDisc, this.mats.forceDisc);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.135;

    g.add(disc, pivot);
    const glow = this._glowSprite('#ffa63c', 0.34, 1.0);
    glow.position.y = 0.23;
    g.add(glow);
    this._ownerPush(visual, glow.material);

    const phase = x * 0.7 + y * 0.3;
    visual.updateFns.push((t) => {
      const pulse = 0.92 + 0.1 * Math.sin(t * 3.4 + phase);
      arrow.scale.set(pulse, 1, pulse);
      glow.material.opacity = 0.28 + 0.1 * Math.sin(t * 3.4 + phase);
    });
    return g;
  }

  _buildBoots(visual, boot, x, y) {
    const g = new THREE.Group();
    const accent = BOOT_COLORS[boot];
    const baseDisc = new THREE.Mesh(this.geo.bootDisc, new THREE.MeshBasicMaterial({
      color: accent, transparent: true, opacity: 0.22, toneMapped: false,
    }));
    baseDisc.rotation.x = -Math.PI / 2;
    baseDisc.position.y = 0.136;
    this._ownerPush(visual, baseDisc.material);

    const baseRing = new THREE.Mesh(this.geo.bootRing, this.mats.bootBaseRing[boot]);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.146;

    const item = new THREE.Group();
    item.position.y = 0.5;

    if (boot === 'flippers') {
      for (const sx of [-1, 1]) {
        const fin = new THREE.Mesh(this.geo.fin, this.mats.flippers);
        fin.position.set(sx * 0.09, 0.02, 0);
        fin.rotation.z = sx * 0.5;
        fin.rotation.x = Math.PI / 2;
        fin.scale.z = 0.4;
        fin.castShadow = true;
        item.add(fin);
      }
      const strap = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.07, 0.1, 2, 0.03), this.mats.playerDark);
      strap.position.y = 0.11;
      strap.castShadow = true;
      item.add(strap);
    } else if (boot === 'fire') {
      for (const sx of [-1, 1]) {
        const shaft = new THREE.Mesh(this.geo.bootShaft, this.mats.fireBoots);
        shaft.position.set(sx * 0.11, 0.1, 0);
        shaft.castShadow = true;
        const foot = new THREE.Mesh(this.geo.bootFoot, this.mats.fireBoots);
        foot.position.set(sx * 0.11, -0.06, 0.06);
        foot.castShadow = true;
        const sole = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.035, 0.27, 2, 0.018), this.mats.bootSole);
        sole.position.set(sx * 0.11, -0.117, 0.06);
        item.add(shaft, foot, sole);
      }
    } else {
      for (const sx of [-1, 1]) {
        const cup = new THREE.Mesh(this.geo.cup, this.mats.suctionBoots);
        cup.position.set(sx * 0.12, -0.06, 0.02);
        cup.rotation.z = sx * 0.35;
        cup.castShadow = true;
        const stem = new THREE.Mesh(this.geo.cupStem, this.mats.suctionBoots);
        stem.position.set(sx * 0.12, 0.08, 0.02);
        stem.castShadow = true;
        const collar = new THREE.Mesh(this.geo.cupRing, this.mats.warpArcBright);
        collar.position.set(sx * 0.12, 0.17, 0.02);
        collar.rotation.x = Math.PI / 2;
        item.add(cup, stem, collar);
      }
    }

    g.add(baseDisc, baseRing, item);

    const glow = this._glowSprite(accent, 0.42, 1.05);
    glow.position.y = 0.5;
    g.add(glow);
    this._ownerPush(visual, glow.material);

    const phase = x * 0.6 + y * 0.3;
    visual.updateFns.push((t) => {
      item.position.y = 0.5 + Math.sin(t * 2.6 + phase) * 0.065;
      item.rotation.y = Math.sin(t * 1.7 + phase) * 0.55;
      glow.material.opacity = 0.36 + 0.12 * Math.sin(t * 3.2 + phase);
    });
    return g;
  }

  _buildKey(visual, char, x, y) {
    const color = { R: 'r', B: 'b', Y: 'y', G: 'g' }[char];
    const g = new THREE.Group();
    g.position.y = 0.5;

    const ring = new THREE.Mesh(this.geo.keyRing, this.mats.key[color]);
    ring.position.set(-0.22, 0.09, 0);
    ring.castShadow = true;
    const shaft = new THREE.Mesh(this.geo.keyShaft, this.mats.key[color]);
    shaft.position.set(0.0, 0.02, 0);
    shaft.castShadow = true;
    const tooth1 = new THREE.Mesh(this.geo.keyTooth, this.mats.key[color]);
    tooth1.position.set(0.18, -0.08, 0);
    tooth1.castShadow = true;
    const tooth2 = new THREE.Mesh(this.geo.keyTooth, this.mats.key[color]);
    tooth2.position.set(0.11, -0.07, 0);
    tooth2.scale.y = 0.8;
    tooth2.castShadow = true;

    const root = new THREE.Group();
    root.rotation.z = 0.18;
    root.add(ring, shaft, tooth1, tooth2);
    g.add(root);

    const glow = this._glowSprite(KEY_COLORS[color], 0.4, 0.85);
    glow.position.set(0, 0.02, -0.05);
    g.add(glow);
    this._ownerPush(visual, glow.material);

    const phase = x * 0.6 + y * 0.4;
    visual.updateFns.push((t) => {
      g.position.y = 0.5 + Math.sin(t * 2.5 + phase) * 0.06;
      root.rotation.y = Math.sin(t * 1.4 + phase) * 0.5;
      glow.material.opacity = 0.36 + 0.12 * Math.sin(t * 3 + phase);
    });
    return g;
  }

  _buildDoor(visual, char, x, y) {
    const color = char;
    const g = new THREE.Group();
    const slab = new THREE.Mesh(this.geo.doorSlab, this.mats.doorBody[color]);
    slab.position.set(0, 0.52, 0);
    slab.castShadow = true;
    slab.receiveShadow = true;

    const railL = new THREE.Mesh(this.geo.doorRail, this.mats.doorGlow[color]);
    railL.position.set(-0.22, 0.52, 0.145);
    const railR = new THREE.Mesh(this.geo.doorRail, this.mats.doorGlow[color]);
    railR.position.set(0.22, 0.52, 0.145);

    const lockRing = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.028, 8, 24), this.mats.doorGlow[color]);
    lockRing.position.set(0, 0.58, 0.16);
    const lockStem = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.11, 0.05, 2, 0.015), this.mats.doorGlow[color]);
    lockStem.position.set(0, 0.48, 0.16);

    g.add(slab, railL, railR, lockRing, lockStem);

    const glow = this._glowSprite(KEY_COLORS[color], 0.36, 1.05);
    glow.position.set(0, 0.5, -0.06);
    g.add(glow);
    this._ownerPush(visual, glow.material);

    const phase = x * 0.3 + y * 0.5;
    visual.updateFns.push((t) => {
      glow.material.opacity = 0.3 + 0.1 * Math.sin(t * 2.4 + phase);
      lockRing.rotation.z = Math.sin(t * 0.8 + phase) * 0.12;
    });
    return g;
  }

  _disposeVisual(visual) {
    this.boardGroup.remove(visual.group);
    for (const material of visual.ownedMaterials) material.dispose();
    for (const label of visual.ownedSpriteLabels || []) label.dispose();
    if (visual.portal?.label) visual.portal.label.dispose();
    if (visual.portal?.pointLight) visual.group.remove(visual.portal.pointLight);
  }

  _setTile(x, y, char) {
    const key = this._key(x, y);
    const existing = this.visuals.get(key);
    if (existing) {
      // Resolve the portal reference if this was the exit tile.
      if (existing.portal && this.portal?.visual === existing) this.portal = null;
      this._disposeVisual(existing);
      this.visuals.delete(key);
    }
    if (char !== ' ') {
      const visual = this._createVisual(char, x, y);
      this.visuals.set(key, visual);
    }
  }

  syncBoard(state) {
    for (let y = 0; y < state.rows; y++) {
      for (let x = 0; x < state.cols; x++) {
        const char = state.grid[y][x];
        const existing = this.visuals.get(this._key(x, y));
        if (!existing) {
          if (char !== ' ') this.visuals.set(this._key(x, y), this._createVisual(char, x, y));
        } else if (existing.char !== char) {
          this._setTile(x, y, char);
        }
      }
    }
    const open = state.chipsCollected === state.chipsTotal;
    if (this.portal && this.portal.open !== open) this._applyPortalState(open);
    this.portalOpen = open;
  }

  _setPortalOpen(open) {
    if (this.portal && this.portal.open !== open) this._applyPortalState(open);
    this.portalOpen = open;
  }

  /* ------------------------------ player / glitches ---------------------- */

  _createPlayer() {
    const root = new THREE.Group();
    root.position.y = FLOOR_TOP;
    const hop = new THREE.Group();
    const body = new THREE.Group();
    hop.add(body);
    root.add(hop);

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.23, 6, 14), this.mats.playerCream);
    torso.position.y = 0.36;
    torso.castShadow = true;

    const backpack = new THREE.Mesh(new RoundedBoxGeometry(0.25, 0.25, 0.12, 2, 0.05), this.mats.playerBack);
    backpack.position.set(0, 0.35, -0.21);
    backpack.castShadow = true;

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), this.mats.playerHelmet);
    helmet.position.y = 0.67;
    helmet.castShadow = true;

    const visor = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.085, 0.07, 2, 0.032), this.mats.playerVisor);
    visor.position.set(0, 0.675, 0.105);
    visor.castShadow = true;

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.17, 0.045, 16, 1, false, 0, Math.PI * 2), this.mats.playerHelmet);
    brim.position.set(0, 0.78, 0.015);
    brim.scale.z = 1.08;
    brim.castShadow = true;

    const antennaStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.11, 8), this.mats.playerDark);
    antennaStem.position.set(0.06, 0.88, -0.03);
    const antennaBulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), this.mats.playerAntenna);
    antennaBulb.position.set(0.06, 0.945, -0.03);
    antennaBulb.castShadow = true;

    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.19, 4, 10), this.mats.playerCream);
      arm.position.set(sx * 0.2, 0.38, 0.015);
      arm.rotation.z = sx * 0.32;
      arm.castShadow = true;
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), this.mats.playerDark);
      glove.position.set(sx * 0.25, 0.24, 0.025);
      glove.castShadow = true;

      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.12, 4, 10), this.mats.playerDark);
      leg.position.set(sx * 0.09, 0.14, 0);
      leg.castShadow = true;
      const boot = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.11, 0.18, 2, 0.04), this.mats.playerDark);
      boot.position.set(sx * 0.09, 0.055, 0.03);
      boot.castShadow = true;

      body.add(arm, glove, leg, boot);
    }

    body.add(torso, backpack, helmet, visor, brim, antennaStem, antennaBulb);

    const glow = this._glowSprite('#69ecff', 0.28, 0.62);
    glow.position.set(0, 0.68, 0.08);
    body.add(glow);

    const light = new THREE.PointLight('#7fe8ff', 1.1, 4.2, 2);
    light.position.set(0, 1.15, 0.1);
    root.add(light);

    this.scene.add(root);
    this.playerRoot = root;
    this.hopGroup = hop;
    this.bodyGroup = body;
    this.playerGlow = glow;
    this.playerAntenna = antennaBulb;
  }

  _createMonsterView(m) {
    const root = new THREE.Group();
    const c = this._cellCenter(m.x, m.y);
    root.position.set(c.x, 0, c.z);
    const floatGroup = new THREE.Group();
    floatGroup.position.y = 0.52;
    root.add(floatGroup);

    const core = new THREE.Mesh(this.geo.orb, this.mats.glitchCore);
    core.castShadow = true;
    const wire = new THREE.LineSegments(this.geo.orbEdges, this.mats.glitchWire);
    wire.scale.setScalar(1.015);

    const orbitA = new THREE.Group();
    const orbitB = new THREE.Group();
    const shards = [];
    for (let i = 0; i < 4; i++) {
      const shard = new THREE.Mesh(this.geo.shard, i % 2 === 0 ? this.mats.glitchShardPink : this.mats.glitchShardCyan);
      shard.position.set(Math.cos((i * Math.PI) / 2) * 0.44, Math.sin((i * Math.PI) / 2) * 0.18, Math.sin((i * Math.PI) / 2) * 0.36);
      shard.rotation.set(i * 0.7, i * 1.1, 0);
      shard.castShadow = true;
      orbitA.add(shard);
      shards.push(shard);
      const shard2 = new THREE.Mesh(this.geo.shard, i % 2 === 0 ? this.mats.glitchShardCyan : this.mats.glitchShardPink);
      shard2.position.set(Math.cos((i * Math.PI) / 2 + 0.5) * 0.52, Math.cos((i * Math.PI) / 2) * 0.22, Math.sin((i * Math.PI) / 2 + 0.5) * 0.28);
      shard2.scale.setScalar(0.7);
      orbitB.add(shard2);
      shards.push(shard2);
    }
    floatGroup.add(core, wire, orbitA, orbitB);

    const glow = this._glowSprite('#ff4fca', 0.48, 1.2);
    glow.position.y = -0.12;
    floatGroup.add(glow);

    const phase = m.id * 1.7;
    this.monsterViews.set(m.id, {
      id: m.id, root, floatGroup, core, wire, orbitA, orbitB, glow, phase,
    });
    this.scene.add(root);
  }

  syncMonsters(state) {
    for (const m of state.monsters) {
      let view = this.monsterViews.get(m.id);
      if (!view) {
        this._createMonsterView(m);
        view = this.monsterViews.get(m.id);
      }
      const c = this._cellCenter(m.x, m.y);
      view.root.position.set(c.x, 0, c.z);
    }
  }

  _syncPlayer(state) {
    if (!this.playerRoot) return;
    const c = this._cellCenter(state.player.x, state.player.y);
    this.playerRoot.position.set(c.x, FLOOR_TOP, c.z);
    this.playerRoot.rotation.y = FACING_YAW[state.player.facing] ?? 0;
    this.hopGroup.position.set(0, 0, 0);
    if (state.status === 'won' || state.status === 'dead') {
      this.hopGroup.scale.setScalar(0.001);
    } else {
      this.hopGroup.scale.setScalar(1);
    }
  }

  /* --------------------------- native engine view ------------------------- */

  _dirVec(dir) {
    switch ((dir || '').toLowerCase()) {
      case 'up': return { x: 0, z: -1 };
      case 'left': return { x: -1, z: 0 };
      case 'right': return { x: 1, z: 0 };
      case 'down': return { x: 0, z: 1 };
      default: return { x: 0, z: 0 };
    }
  }

  _teleportPartner(x, y, state) {
    const links = state?.field?.connections || [];
    for (const link of links) {
      if (link.src[0] === x && link.src[1] === y) return { x: link.dest[0], y: link.dest[1] };
      if (link.dest[0] === x && link.dest[1] === y) return { x: link.src[0], y: link.src[1] };
    }
    return null;
  }

  _createNativeTile(code, x, y, state) {
    const c = this._cellCenter(x, y);
    const group = new THREE.Group();
    group.position.set(c.x, 0, c.z);
    const visual = {
      char: `t${code}`, code, native: true, x, y, group, feature: null,
      updateFns: [], ownedMaterials: [], ownedSpriteLabels: [], animating: false, portal: null,
    };
    buildNativeTile(this, visual, terrainName(code), x, y, state);
    this.boardGroup.add(group);
    if (visual.portal) {
      visual.portal.label.sprite.visible = !this.attract;
      this.exitPortals.push(visual.portal);
      if (!this.portal) this.portal = visual.portal;
    }
    return visual;
  }

  _disposeNativeTile(x, y) {
    const key = this._key(x, y);
    const existing = this.visuals.get(key);
    if (!existing) return;
    if (existing.portal) {
      this.exitPortals = this.exitPortals.filter((p) => p !== existing.portal);
      if (this.portal === existing.portal) this.portal = this.exitPortals[0] || null;
    }
    this._disposeVisual(existing);
    this.visuals.delete(key);
  }

  _setNativeTile(x, y, code, state) {
    this._disposeNativeTile(x, y);
    if (!code) return;
    this.visuals.set(this._key(x, y), this._createNativeTile(code, x, y, state));
  }

  _disposeEntityView(view, skipRemove = false) {
    if (view.kind !== 'Player') {
      for (const material of view.ownedMaterials || []) material.dispose();
      for (const label of view.ownedSpriteLabels || []) label.dispose();
      if (!skipRemove) this.scene.remove(view.root);
    }
    if (view.entityId != null) this.entityViews.delete(view.entityId);
  }

  _registerPlayerView(playerId) {
    this.entityViews.set(playerId, {
      entityId: playerId, kind: 'Player', root: this.playerRoot, hopGroup: this.hopGroup,
      updateFns: [], ownedMaterials: [], ownedSpriteLabels: [],
    });
  }

  _createNativeEntityView(entity) {
    const view = buildNativeEntityView(this, entity);
    if (!view) return null;
    const c = this._cellCenter(entity.x, entity.y);
    view.root.position.set(c.x, 0, c.z);
    view.entityId = entity.id;
    view.ownedSpriteLabels = view.ownedSpriteLabels || [];
    this.scene.add(view.root);
    this.entityViews.set(entity.id, view);
    return view;
  }

  _entityDrawPosition(entity, state, alpha, view) {
    const c = this._cellCenter(entity.x, entity.y);
    let x = c.x;
    let z = c.z;
    // Only animate a step when an EntityStep event announced it for this exact step.
    // A blocked move (PlayerBump / unchanged destination) must snap, not slide into a wall.
    if (entity.stepDir && entity.stepSpd > 0 && view && view.stepTime === entity.stepTime) {
      const progress = clamp((state.time + alpha - entity.stepTime) / entity.stepSpd, 0, 1);
      const vec = this._dirVec(entity.stepDir);
      x -= vec.x * (1 - progress);
      z -= vec.z * (1 - progress);
    }
    return { x, z };
  }

  _syncEntityTransform(view, entity, state, alpha) {
    const pos = this._entityDrawPosition(entity, state, alpha, view);
    if (view.kind === 'Player') {
      view.root.position.set(pos.x, FLOOR_TOP, pos.z);
      view.root.rotation.y = FACING_YAW[(entity.faceDir || 'down').toLowerCase()] ?? 0;
      view.hopGroup.position.set(0, 0, 0);
      view.hopGroup.scale.setScalar(state.timeState === 'Running' ? 1 : 0.001);
      view.root.visible = !entity.hidden;
    } else {
      view.root.position.set(pos.x, 0, pos.z);
      view.root.rotation.y = FACING_YAW[(entity.faceDir || 'down').toLowerCase()] ?? 0;
      view.root.visible = !entity.hidden && !entity.remove;
    }
  }

  _syncTraps(state) {
    const traps = state.traps || [];
    const seen = new Set();
    for (const trap of traps) {
      const key = this._key(trap.x, trap.y);
      seen.add(key);
      let view = this.trapViews.get(key);
      if (!view) {
        view = buildTrapView(this);
        const c = this._cellCenter(trap.x, trap.y);
        view.root.position.set(c.x, 0, c.z);
        view.key = key;
        this.scene.add(view.root);
        this.trapViews.set(key, view);
      }
      view.open = Boolean(trap.open);
    }
    for (const [key, view] of [...this.trapViews]) {
      if (seen.has(key)) continue;
      this.scene.remove(view.root);
      for (const material of view.ownedMaterials || []) material.dispose();
      this.trapViews.delete(key);
    }
  }

  loadNativeLevel(state, definition, { attract = false } = {}) {
    this.clearLevel();
    this.nativeLevel = true;
    this.cols = state.field.width;
    this.rows = state.field.height;
    this.zoomed = false;
    this.followZoom = 1;
    this.topZoom = 1;
    this.topZoomPos = 1;
    this.attract = attract;
    this.definition = definition;

    this.visuals = new Map();
    this.exitPortals = [];
    this.boardGroup = new THREE.Group();
    this.boardGroup.position.set(0, 0, 0);
    this.scene.add(this.boardGroup);

    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const code = state.field.terrain[y * this.cols + x];
        if (!code) continue;
        this.visuals.set(this._key(x, y), this._createNativeTile(code, x, y, state));
      }
    }

    this._createPlayer();
    this.hopGroup.scale.setScalar(1);
    this.playerRoot.visible = true;
    this._registerPlayerView(state.playerId);

    for (const entity of state.entities) {
      if (entity.remove) continue;
      if (entity.kind === 'Player' && entity.id === state.playerId) continue;
      this._createNativeEntityView(entity);
    }
    this._syncTraps(state);
    this.syncNative(state, 0);

    this.defaultDist = this._fitCameraDistance();
    this.attractDist = clamp(Math.max(this.cols, this.rows) * 0.7 + 2.8, 12.5, 19);
    const followActive = !attract && this.follow && this.playerRoot;
    const topActive = !attract && this.topDown;
    this._applyViewLighting(followActive, topActive);
    let startDist = this.defaultDist;
    if (attract) startDist = this.attractDist;
    else if (followActive) startDist = this._followDistance();
    this.camGoal = { yaw: 0.27, elev: 0.94, dist: startDist };
    this.camPos = { ...this.camGoal };
    if (followActive) {
      this.camTargetGoal.set(this.playerRoot.position.x, 0.42, this.playerRoot.position.z);
    } else {
      this.camTargetGoal.set(0, 0.25, 0);
    }
    this.camTarget.copy(this.camTargetGoal);
    if (topActive) this._syncTopCamera();

    this.autoOrbit = attract;
    this.trauma = 0;
    this.bumpPulse = { dir: null, until: 0 };
    this.renderer.compile(this.scene, this.camera);
  }

  syncNative(state, alpha = 0) {
    if (!this.nativeLevel || !state) return;
    const present = new Set();
    for (const entity of state.entities) {
      if (entity.remove) continue;
      present.add(entity.id);
      let view = this.entityViews.get(entity.id);
      if (entity.kind === 'Player' && entity.id === state.playerId) {
        if (!view || view.kind !== 'Player') {
          if (view) this._disposeEntityView(view, true);
          this._registerPlayerView(entity.id);
          view = this.entityViews.get(entity.id);
        }
        this._syncEntityTransform(view, entity, state, alpha);
        continue;
      }
      if (view && view.kind !== entity.kind) {
        this._disposeEntityView(view);
        view = null;
      }
      if (!view) view = this._createNativeEntityView(entity);
      if (!view) continue;
      this._syncEntityTransform(view, entity, state, alpha);
    }
    for (const view of [...this.entityViews.values()]) {
      if (view.kind === 'Player') continue;
      if (!present.has(view.entityId)) this._disposeEntityView(view);
    }

    const open = state.chips >= state.field.requiredChips;
    if (open !== this.portalOpen) {
      for (const portal of this.exitPortals) this._applyPortalTo(portal, open);
      this.portalOpen = open;
    }
    for (const portal of this.exitPortals) portal.label.sprite.visible = !this.attract && state.timeState === 'Running';
    this._syncTraps(state);
  }

  handleNativeEvents(events, state) {
    if (!this.nativeLevel || !events || events.length === 0) return;
    const hook = this._soundHook;
    const playerPos = () => {
      const p = state.entities.find((e) => e.id === state.playerId);
      return p || { x: 0, y: 0 };
    };
    for (const ev of events) {
      switch (ev.type) {
        case 'SoundFx':
          hook?.(ev.sound);
          break;
        case 'EntityStep': {
          const stepped = state.entities.find((e) => e.id === ev.entity);
          const view = this.entityViews.get(ev.entity);
          if (view && stepped) view.stepTime = stepped.stepTime;
          if (ev.entity === state.playerId) hook?.('PlayerStep');
          else {
            const now = performance.now();
            if (now - this._lastMonsterSound > 190) {
              this._lastMonsterSound = now;
              hook?.('MonsterStep');
            }
          }
          break;
        }
        case 'PlayerBump': {
          const bumped = state.entities.find((e) => e.id === ev.entity);
          if (bumped) this.bump((bumped.faceDir || '').toLowerCase());
          break;
        }
        case 'ItemPickup': {
          const ent = state.entities.find((e) => e.id === ev.entity) || playerPos();
          const colors = itemColors(ev.item);
          const point = this._worldPoint(ent.x, ent.y, 0.55);
          this.burst(point, colors, 16, { speed: 1.5, size: 0.25, gravity: -1.5 });
          this.ring(point, colors[0], { maxScale: 0.85, duration: 380, y: FLOOR_TOP + 0.04 });
          break;
        }
        case 'SocketFilled': {
          const cell = eventPosition(ev.pos);
          const point = this._worldPoint(cell.x, cell.y, 0.55);
          this.burst(point, ['#ffd15b', '#8cfff4', '#fff4c6'], 24, { speed: 1.7, size: 0.24 });
          this.ring(point, '#ffd15b', { maxScale: 1.25, duration: 440 });
          this.trauma = Math.max(this.trauma, 0.25);
          break;
        }
        case 'BombExplode': {
          const cell = eventPosition(ev.pos);
          const point = this._worldPoint(cell.x, cell.y, 0.5);
          this.burst(point, ['#ff5a1e', '#ffb347', '#ffe6a3', '#d43b1e'], 34, { speed: 2.4, size: 0.28 });
          this.ring(point, '#ff9a4d', { maxScale: 1.8, duration: 520 });
          this.trauma = Math.max(this.trauma, 0.9);
          break;
        }
        case 'WaterSplash': {
          const cell = eventPosition(ev.pos);
          const point = this._worldPoint(cell.x, cell.y, 0.35);
          this.burst(point, ['#58dcff', '#9dfaff', '#2b86d8'], 24, { speed: 1.8, size: 0.24, gravity: -1.8 });
          this.ring(point, '#58dcff', { maxScale: 1.25, duration: 440 });
          break;
        }
        case 'LockOpened': {
          const cell = eventPosition(ev.pos);
          const point = this._worldPoint(cell.x, cell.y, 0.6);
          const colors = keyEventColors(ev.key);
          this.burst(point, colors, 18, { speed: 1.6, size: 0.23 });
          this.ring(point, colors[0], { maxScale: 1.2, duration: 420 });
          break;
        }
        case 'TerrainUpdated': {
          const { x, y } = eventPosition(ev.pos);
          const idx = y * this.cols + x;
          const code = state.field.terrain[idx];
          this._setNativeTile(x, y, code, state);
          const tName = terrainName(code);
          const oldName = typeof ev.old === 'number' ? terrainName(ev.old) : ev.old;
          const point = this._worldPoint(x, y, 0.35);
          const accent = terrainEventColor(tName, oldName);
          if (accent) {
            this.ring(point, accent, { maxScale: 0.9, duration: 350 });
            this.burst(point, [accent], 8, { speed: 1.1, size: 0.18, gravity: -1.4 });
          }
          break;
        }
        case 'EntityTeleport': {
          const sourceCell = eventPosition(ev.source);
          const destinationCell = eventPosition(ev.destination);
          const src = this._worldPoint(sourceCell.x, sourceCell.y, 0.32);
          const dst = this._worldPoint(destinationCell.x, destinationCell.y, 0.4);
          this.ring(src, '#c58cff', { maxScale: 0.95, duration: 380 });
          this.ring(dst, '#8cfff4', { maxScale: 1.25, duration: 460 });
          this.burst(dst, ['#c58cff', '#8cfff4'], 14, { speed: 1.4, size: 0.2 });
          break;
        }
        case 'EntityTrapped': {
          const ent = state.entities.find((e) => e.id === ev.entity);
          if (ent) {
            const point = this._worldPoint(ent.x, ent.y, 0.35);
            this.ring(point, '#7ae8ff', { maxScale: 0.8, duration: 320 });
          }
          break;
        }
        case 'ItemsThief': {
          const p = playerPos();
          const point = this._worldPoint(p.x, p.y, 0.5);
          this.burst(point, ['#ff8a6b', '#ffb347'], 14, { speed: 1.3, size: 0.2 });
          break;
        }
        default:
          break;
      }
    }
  }

  setSoundHook(hook) {
    this._soundHook = hook;
  }

  nativeWinEffect(state) {
    const p = state.entities.find((e) => e.id === state.playerId);
    if (!p) return;
    const point = this._worldPoint(p.x, p.y, 0.65);
    this.burst(point, ['#ffd25a', '#8cfff4', '#fff4c6', '#c489ff'], 38, { speed: 2.1, size: 0.28, gravity: -1.6 });
    this.ring(point, '#ffe38c', { maxScale: 1.9, duration: 620 });
    for (const portal of this.exitPortals) {
      const cp = this._cellCenter(portal.visual.x, portal.visual.y);
      this.burst(new THREE.Vector3(cp.x, 0.6, cp.z), ['#ffe38c', '#8cfff4'], 22, { speed: 1.8, size: 0.22 });
    }
  }

  nativeDeathEffect(state, cause) {
    const p = state.entities.find((e) => e.id === state.playerId);
    if (!p) return;
    const point = this._worldPoint(p.x, p.y, 0.5);
    const palette = cause === 'water' ? ['#58dcff', '#9dfaff', '#2b86d8']
      : cause === 'fire' ? ['#ff8a3d', '#ffd15c', '#ff4f1f']
      : ['#ff5f6d', '#ff86c8', '#7df9ff'];
    this.burst(point, palette, 30, { speed: 2.0, size: 0.25 });
    this.ring(point, palette[0], { maxScale: 1.5, duration: 520 });
    this.trauma = Math.max(this.trauma, 0.8);
  }

  /* -------------------------------- lifecycle ---------------------------- */

  _fitCameraDistance() {
    if (!this.cols || !this.rows) return 12;
    const aspect = Math.max(0.2, this.camera.aspect || 1.6);
    const yaw = 0.27;
    const elev = 0.94;
    const marginX = 0.92;
    const marginY = 0.78;
    const target = new THREE.Vector3(0, 0.25, 0);
    const ce = Math.cos(elev);
    const se = Math.sin(elev);
    const hw = this.cols / 2 + 0.15;
    const hd = this.rows / 2 + 0.15;
    const probe = new THREE.PerspectiveCamera(this.camera.fov, aspect, 0.1, 400);
    const point = new THREE.Vector3();

    const fits = (dist) => {
      probe.position.set(dist * ce * Math.sin(yaw), target.y + dist * se, dist * ce * Math.cos(yaw));
      probe.lookAt(target);
      probe.updateMatrixWorld();
      for (const x of [-hw, hw]) {
        for (const z of [-hd, hd]) {
          for (const y of [-0.2, 1.08]) {
            point.set(x, y, z).project(probe);
            if (Math.abs(point.x) > marginX || Math.abs(point.y) > marginY) return false;
          }
        }
      }
      return true;
    };

    let low = 4;
    let high = 16;
    while (!fits(high) && high < 220) high *= 1.35;
    for (let i = 0; i < 28; i += 1) {
      const mid = (low + high) / 2;
      if (fits(mid)) high = mid;
      else low = mid;
    }
    return high;
  }

  loadLevel(engine, definition, { attract = false } = {}) {
    this.clearLevel();
    const state = engine.state;
    this.cols = state.cols;
    this.rows = state.rows;
    this.zoomed = false;
    this.followZoom = 1;
    this.topZoom = 1;
    this.topZoomPos = 1;
    this.attract = attract;

    this.visuals = new Map();
    this.boardGroup = new THREE.Group();
    this.boardGroup.position.set(0, 0, 0);
    this.scene.add(this.boardGroup);

    for (let y = 0; y < state.rows; y++) {
      for (let x = 0; x < state.cols; x++) {
        const char = state.grid[y][x];
        if (char === ' ') continue;
        this.visuals.set(this._key(x, y), this._createVisual(char, x, y));
      }
    }

    this._createPlayer();
    this.hopGroup.scale.setScalar(1);
    this.playerRoot.visible = true;
    this.syncMonsters(state);
    this._syncPlayer(state);
    // Starting facing should look pleasing even in attract mode.
    if (attract) this.playerRoot.rotation.y = 0.35;

    const open = state.chipsCollected === state.chipsTotal;
    if (this.portal && this.portal.open !== open) this._applyPortalState(open);
    this.portalOpen = open;

    // Gameplay framing fits the whole board around the HUD; attract mode keeps
    // a closer, atmospheric crop for the title backdrop.
    this.defaultDist = this._fitCameraDistance();
    this.attractDist = clamp(this.cols * 0.82 + 2.8, 12.5, 16.5);
    const followActive = !attract && this.follow && this.playerRoot;
    const topActive = !attract && this.topDown;
    this._applyViewLighting(followActive, topActive);
    let startDist = this.defaultDist;
    if (attract) startDist = this.attractDist;
    else if (followActive) startDist = this._followDistance();
    this.camGoal = { yaw: 0.27, elev: 0.94, dist: startDist };
    this.camPos = { ...this.camGoal };

    if (followActive) {
      this.camTargetGoal.set(this.playerRoot.position.x, 0.42, this.playerRoot.position.z);
    } else {
      this.camTargetGoal.set(0, 0.25, 0);
    }
    this.camTarget.copy(this.camTargetGoal);
    if (topActive) this._syncTopCamera();

    this.autoOrbit = attract;
    this.trauma = 0;
    this.definition = definition;
    this.attract = attract;

    // Pre-compile shaders to avoid a hitch on the first move.
    this.renderer.compile(this.scene, this.camera);
  }

  clearLevel() {
    for (const visual of this.visuals.values()) this._disposeVisual(visual);
    this.visuals.clear();
    this.exitPortals = [];
    this.portal = null;
    this.portalOpen = false;
    this.nativeLevel = false;

    for (const view of [...this.entityViews.values()]) {
      if (view.kind === 'Player') continue;
      this._disposeEntityView(view);
    }
    this.entityViews.clear();
    for (const view of this.trapViews.values()) {
      this.scene.remove(view.root);
      for (const material of view.ownedMaterials || []) material.dispose();
    }
    this.trapViews.clear();

    if (this.playerRoot) {
      this.scene.remove(this.playerRoot);
      this.playerRoot = null;
      this.hopGroup = null;
      this.bodyGroup = null;
    }
    for (const view of this.monsterViews.values()) {
      this.scene.remove(view.root);
    }
    this.monsterViews.clear();

    if (this.boardGroup) {
      this.scene.remove(this.boardGroup);
      this.boardGroup = null;
    }
    for (const particle of this.particles) {
      this.scene.remove(particle.sprite);
      particle.sprite.material.dispose();
    }
    this.particles = [];
    for (const mesh of this.effectMeshes) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.effectMeshes.clear();
    this.tweens = [];
    this.trauma = 0;
  }

  setPaused(paused) {
    this.paused = paused;
  }

  _followDistance() {
    if (!this.cols || !this.rows) return this.defaultDist;
    const aspect = Math.max(0.2, this.camera.aspect || 1.6);
    // Portrait screens need extra distance to keep roughly the same tiles in view.
    const aspectBoost = clamp(Math.sqrt(1.6 / aspect), 1, 1.8);
    return Math.min(this.defaultDist, clamp(this.defaultDist * 0.58, 6.2, 8.4) * aspectBoost);
  }

  _syncTopCamera() {
    if (!this.cols || !this.rows) return;
    const aspect = Math.max(0.2, this.camera.aspect || 1.6);
    const followActive = this.follow && !this.attract && this.playerRoot;
    let halfH;
    if (followActive) {
      // A scrolling window of roughly 10x6 tiles, like the original 2D view.
      const aspectBoost = clamp(Math.sqrt(1.6 / aspect), 1, 1.8);
      halfH = 3.1 * aspectBoost;
    } else {
      // Fit the whole board inside the HUD margins using true top-down tiles.
      const boardHalfH = this.rows / 2 + 0.35;
      const boardHalfW = this.cols / 2 + 0.35;
      halfH = Math.max(boardHalfH / 0.78, boardHalfW / (aspect * 0.9));
    }
    halfH *= this.topZoomPos;
    const halfW = halfH * aspect;
    this.topCamera.left = -halfW;
    this.topCamera.right = halfW;
    this.topCamera.top = halfH;
    this.topCamera.bottom = -halfH;
    this.topCamera.updateProjectionMatrix();
    this.topCamera.position.set(this.camTarget.x, 30, this.camTarget.z);
    this.topCamera.up.set(0, 0, -1);
    this.topCamera.lookAt(this.camTarget.x, 0, this.camTarget.z);
    this.topCamera.updateMatrixWorld();
  }

  setFollowMode(enabled) {
    this.follow = Boolean(enabled);
    if (this.follow) this.followZoom = 1;
    this.zoomed = false;
    if (this.attract || !this.cols || !this.rows) {
      this._applyViewLighting(false, false);
      return;
    }
    this._applyViewLighting(this.follow, this.topDown);
    this.camGoal.dist = this.follow ? this._followDistance() : this.defaultDist;
    if (this.follow && this.playerRoot) {
      this.camTargetGoal.set(this.playerRoot.position.x, 0.42, this.playerRoot.position.z);
    } else {
      this.camTargetGoal.set(0, 0.25, 0);
    }
  }

  setTopDown(enabled) {
    this.topDown = Boolean(enabled);
    if (this.topDown) {
      this.topZoom = 1;
      this.topZoomPos = 1;
      this.zoomed = false;
    }
    const topActive = this.topDown && !this.attract && Boolean(this.cols && this.rows);
    const followActive = this.follow && !this.attract && Boolean(this.playerRoot);
    this._applyViewLighting(followActive, topActive);
    if (!topActive) return;
    this.trauma = 0;
    if (followActive && this.playerRoot) {
      this.camTargetGoal.set(this.playerRoot.position.x, 0.42, this.playerRoot.position.z);
    } else {
      this.camTargetGoal.set(0, 0.25, 0);
    }
    this.camTarget.copy(this.camTargetGoal);
    this._syncTopCamera();
  }

  resetView() {
    this.camGoal.yaw = 0.27;
    this.camGoal.elev = 0.94;
    this.zoomed = false;
    this.followZoom = 1;
    this.topZoom = 1;
    this.topZoomPos = 1;
    if (this.cols && this.rows) this.defaultDist = this._fitCameraDistance();
    if (this.attract) {
      this.camGoal.dist = this.attractDist;
      this.camTargetGoal.set(0, 0.25, 0);
    } else if (this.follow) {
      this.camGoal.dist = this._followDistance();
      if (this.playerRoot) {
        this.camTargetGoal.set(this.playerRoot.position.x, 0.42, this.playerRoot.position.z);
      }
    } else {
      this.camGoal.dist = this.defaultDist;
      this.camTargetGoal.set(0, 0.25, 0);
    }
    if (this.topDown && !this.attract) this._syncTopCamera();
  }

  resize() {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.8);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    if (this.topDown && !this.attract && this.cols && this.rows) this._syncTopCamera();
    if (this.cols && this.rows && !this.autoOrbit) {
      this.defaultDist = this._fitCameraDistance();
      if (!this.zoomed && !this.follow) this.camGoal.dist = this.defaultDist;
    }
  }

  /* -------------------------------- tweens / fx -------------------------- */

  schedule(durationMs, update, complete) {
    return new Promise((resolve) => {
      this.tweens.push({
        elapsed: 0,
        duration: Math.max(1, durationMs),
        update,
        complete,
        resolve,
      });
    });
  }

  wait(ms) {
    return this.schedule(ms, () => {}, () => {});
  }

  _updateTweens(dt) {
    if (this.tweens.length === 0) return;
    const ms = dt * 1000;
    const active = [];
    for (const tween of this.tweens) {
      tween.elapsed += ms;
      const t = clamp(tween.elapsed / tween.duration, 0, 1);
      tween.update(t);
      if (t >= 1) {
        if (tween.complete) tween.complete();
        tween.resolve();
      } else {
        active.push(tween);
      }
    }
    this.tweens = active;
  }

  burst(position, colors, count = 18, { speed = 1.8, life = 0.7, size = 0.24, gravity = -2.6, spread = 0.25 } = {}) {
    const palette = Array.isArray(colors) ? colors : [colors];
    const pos = position instanceof THREE.Vector3 ? position : this._worldPoint(position.x, position.y, FLOOR_TOP + 0.3);
    const actual = this.reduceMotion ? Math.ceil(count * 0.5) : count;
    for (let i = 0; i < actual; i++) {
      const color = palette[Math.floor(Math.random() * palette.length)];
      const mat = new THREE.SpriteMaterial({
        map: this.glowTexture, color, transparent: true, opacity: 1,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      });
      const sprite = new THREE.Sprite(mat);
      const s = size * (0.55 + Math.random() * 0.7);
      sprite.scale.set(s, s, 1);
      sprite.position.set(
        pos.x + (Math.random() - 0.5) * spread,
        pos.y + (Math.random() - 0.5) * spread,
        pos.z + (Math.random() - 0.5) * spread,
      );
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const v = speed * (0.35 + Math.random() * 0.9);
      const vx = Math.sin(phi) * Math.cos(theta) * v;
      const vy = Math.abs(Math.cos(phi)) * v + 0.4;
      const vz = Math.sin(phi) * Math.sin(theta) * v;
      const particle = {
        sprite, mat, vx, vy, vz, gravity,
        age: 0, life: life * (0.65 + Math.random() * 0.6), baseSize: s, opacity: 1,
      };
      this.scene.add(sprite);
      this.particles.push(particle);
    }
  }

  ring(position, color, { maxScale = 1.8, duration = 480, thickness = 0.035, y = 0.18 } = {}) {
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(1, thickness, 6, 48), mat);
    mesh.rotation.x = -Math.PI / 2;
    const pos = position instanceof THREE.Vector3 ? position : this._worldPoint(position.x, position.y, y);
    mesh.position.set(pos.x, y, pos.z);
    mesh.scale.setScalar(0.1);
    this.scene.add(mesh);
    this.effectMeshes.add(mesh);
    this.schedule(duration, (t) => {
      const e = easeOutCubic(t);
      mesh.scale.setScalar(0.1 + e * maxScale);
      mat.opacity = 0.8 * (1 - t) * (1 - t);
    }, () => {
      this.effectMeshes.delete(mesh);
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mat.dispose();
    });
  }

  _updateParticles(dt) {
    const alive = [];
    for (const p of this.particles) {
      p.age += dt;
      if (p.age >= p.life) {
        this.scene.remove(p.sprite);
        p.mat.dispose();
        continue;
      }
      p.vy += p.gravity * dt;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const k = 1 - p.age / p.life;
      p.mat.opacity = Math.max(0, k * k);
      const scale = p.baseSize * (0.5 + k * 0.7);
      p.sprite.scale.set(scale, scale, 1);
      alive.push(p);
    }
    this.particles = alive;
  }

  /* ------------------------------- frame animation ----------------------- */

  _pickupColors(event) {
    if (event.type === 'chip') return ['#ffe27a', '#4ff4e2'];
    if (event.type === 'key') return [KEY_COLORS[event.color], '#ffffff'];
    if (event.type === 'boot') return [BOOT_COLORS[event.boot], '#ffffff'];
    return ['#ffffff'];
  }

  _animatePlayerMove(frame, handlers) {
    const mv = frame.playerMove;
    const from = this._cellCenter(mv.from.x, mv.from.y);
    const to = this._cellCenter(mv.to.x, mv.to.y);
    const startYaw = this.playerRoot.rotation.y;
    const targetYaw = FACING_YAW[mv.dir];
    const delta = shortestAngle(startYaw, targetYaw);
    const teleportEvent = frame.events.find((e) => e.type === 'teleport');

    const hopTask = this.schedule(175, (t) => {
      const e = easeInOutCubic(t);
      this.playerRoot.position.x = lerp(from.x, to.x, e);
      this.playerRoot.position.z = lerp(from.z, to.z, e);
      this.hopGroup.position.y = Math.sin(Math.PI * t) * 0.16;
      this.playerRoot.rotation.y = startYaw + delta * easeOutCubic(t);
    }, () => {
      this.playerRoot.position.set(to.x, FLOOR_TOP, to.z);
      this.hopGroup.position.y = 0;
      this.hopGroup.position.x = 0;
      this.hopGroup.position.z = 0;
      this.playerRoot.rotation.y = targetYaw;
    });

    const extra = [];
    if (teleportEvent) {
      const dest = this._cellCenter(teleportEvent.to.x, teleportEvent.to.y);
      extra.push((async () => {
        handlers.onEvent(teleportEvent);
        const srcPoint = this._worldPoint(teleportEvent.from.x, teleportEvent.from.y, 0.58);
        await Promise.all([
          this.schedule(140, (t) => {
            const e = easeInCubic(t);
            this.hopGroup.scale.setScalar(Math.max(0.001, 1 - e));
          }),
          this.wait(40).then(() => {
            this.burst(srcPoint, ['#b78bff', '#6dfffa'], 14, { speed: 1.5, size: 0.2, gravity: -0.7 });
            this.ring(srcPoint, '#b78bff', { maxScale: 1.2, duration: 360, y: 0.22 });
          }),
        ]);
        this.playerRoot.position.set(dest.x, FLOOR_TOP, dest.z);
        this.hopGroup.scale.setScalar(0.001);
        await Promise.all([
          this.schedule(190, (t) => {
            this.hopGroup.scale.setScalar(Math.max(0.001, easeOutBack(t)));
          }),
          this.wait(30).then(() => {
            const dstPoint = this._worldPoint(teleportEvent.to.x, teleportEvent.to.y, 0.58);
            this.burst(dstPoint, ['#b78bff', '#6dfffa'], 16, { speed: 1.5, size: 0.2, gravity: -0.7 });
            this.ring(dstPoint, '#6dfffa', { maxScale: 1.4, duration: 420, y: 0.22 });
          }),
        ]);
        this.hopGroup.scale.setScalar(1);
        handlers.onEvent({ type: 'teleportArrive', ...teleportEvent });
      })());
    }

    return Promise.all([hopTask, ...extra]);
  }

  _animatePush(push, handlers) {
    return (async () => {
      handlers.onPush(push);
      const hit = this.visuals.get(this._key(push.from.x, push.from.y));
      const feature = hit?.feature;
      if (!feature) return;
      hit.animating = true;

      const points = push.path;
      const segments = points.length;
      const slideDuration = Math.max(200, segments * 135);
      const baseY = feature.position.y;
      const slidePos = (progress) => {
        const scaled = clamp(progress, 0, 1) * segments;
        const segIndex = Math.min(segments - 1, Math.floor(scaled));
        const local = scaled - segIndex;
        const a = segIndex === 0 ? push.from : points[segIndex - 1];
        const b = points[segIndex];
        const gx = lerp(a.x, b.x, local);
        const gy = lerp(a.y, b.y, local);
        return { dx: gx - push.from.x, dz: gy - push.from.y };
      };

      await this.schedule(slideDuration, (t) => {
        const e = easeInOutCubic(t);
        const pos = slidePos(e);
        feature.position.x = pos.dx;
        feature.position.z = pos.dz;
        feature.position.y = baseY;
        const ground = Math.sin(e * Math.PI) * 0.035;
        feature.rotation.z = Math.sin(e * Math.PI) * 0.05;
        feature.position.y = baseY + ground;
      }, () => {
        const end = points[points.length - 1];
        feature.position.x = end.x - push.from.x;
        feature.position.z = end.y - push.from.y;
        feature.position.y = baseY;
        feature.rotation.z = 0;
      });

      if (push.removed) {
        const hazardTile = push.hazardCleared.type === 'water' ? '~' : 'F';
        const hazardPoint = this._worldPoint(push.hazardCleared.x, push.hazardCleared.y, 0.45);
        await Promise.all([
          this.schedule(210, (t) => {
            const e = easeInCubic(t);
            feature.position.y = baseY - e * 0.42;
            feature.scale.setScalar(Math.max(0.001, 1 - e * 0.86));
            feature.rotation.z = e * 0.5;
            feature.rotation.y = e * 0.7;
          }),
          this.wait(110).then(() => {
            handlers.onEvent({
              type: 'hazardCleared', hazard: push.hazardCleared.type,
              pos: { x: push.hazardCleared.x, y: push.hazardCleared.y },
            });
            const colors = hazardTile === '~' ? ['#58dcff', '#9dfaff', '#2b86d8'] : ['#ff8a3d', '#ffd15c', '#ff4f1f'];
            this.burst(hazardPoint, colors, 22, { speed: 1.6, size: 0.24, gravity: -1.8 });
            this.ring(hazardPoint, hazardTile === '~' ? '#58dcff' : '#ff8a3d', { maxScale: 1.3, duration: 420 });
          }),
        ]);
        this._setTile(push.from.x, push.from.y, '.');
        this._setTile(push.hazardCleared.x, push.hazardCleared.y, '.');
      } else {
        this._setTile(push.from.x, push.from.y, '.');
        this._setTile(push.to.x, push.to.y, 'O');
      }
    })();
  }

  _animatePickup(pos, event, handlers) {
    return (async () => {
      const visual = this.visuals.get(this._key(pos.x, pos.y));
      const feature = visual?.feature;
      const point = this._worldPoint(pos.x, pos.y, 0.55);
      const colors = this._pickupColors(event);
      if (feature) {
        visual.animating = true;
        const baseY = feature.position.y;
        const baseRot = feature.rotation.y;
        await this.wait(95);
        await Promise.all([
          this.schedule(190, (t) => {
            const e = easeOutCubic(t);
            feature.position.y = baseY + e * 0.36;
            feature.scale.setScalar(Math.max(0.001, 1 - e * 0.9));
            feature.rotation.y = baseRot + e * 1.5;
          }),
          this.wait(50).then(() => {
            handlers.onEvent(event);
            this.burst(point, colors, 16, { speed: 1.5, size: 0.25, gravity: -1.5 });
            this.ring(point, colors[0], { maxScale: 0.85, duration: 380, y: FLOOR_TOP + 0.04 });
          }),
        ]);
      } else {
        handlers.onEvent(event);
      }
      this._setTile(pos.x, pos.y, '.');
    })();
  }

  _animateDoorOpen(pos, event, handlers) {
    return (async () => {
      handlers.onEvent(event);
      const visual = this.visuals.get(this._key(pos.x, pos.y));
      const feature = visual?.feature;
      const point = this._worldPoint(pos.x, pos.y, 0.58);
      const colors = [KEY_COLORS[event.color], '#ffffff'];
      if (feature) {
        visual.animating = true;
        await this.wait(50);
        await Promise.all([
          this.schedule(230, (t) => {
            const e = easeInOutCubic(t);
            feature.scale.setScalar(Math.max(0.001, 1 - e * 0.92));
            feature.rotation.y = e * 1.2;
            feature.position.y = e * 0.32;
          }),
          this.wait(110).then(() => {
            this.burst(point, colors, 18, { speed: 1.4, size: 0.24, gravity: -1.4 });
            this.ring(point, colors[0], { maxScale: 1.15, duration: 420 });
          }),
        ]);
      }
      this._setTile(pos.x, pos.y, '.');
    })();
  }

  _animateHazardTouch(pos, event, handlers) {
    return (async () => {
      await this.wait(105);
      handlers.onEvent(event);
      const point = this._worldPoint(pos.x, pos.y, 0.35);
      if (event.type === 'wade') {
        this.burst(point, ['#58dcff', '#b6fbff'], 10, { speed: 1.1, size: 0.18, gravity: -1.2, spread: 0.15 });
      } else {
        this.burst(point, ['#ff9b45', '#ffd877', '#ff5b1f'], 10, { speed: 1.2, size: 0.18, gravity: -1.0, spread: 0.15 });
      }
    })();
  }

  _animateMonsters(moves) {
    if (!moves.length) return Promise.resolve();
    const tasks = moves.map((move) => {
      const view = this.monsterViews.get(move.id);
      if (!view) return Promise.resolve();
      const from = this._cellCenter(move.from.x, move.from.y);
      const to = this._cellCenter(move.to.x, move.to.y);
      const baseRot = view.root.rotation.y;
      const dirYaw = FACING_YAW[move.dir] ?? baseRot;
      const delta = shortestAngle(baseRot, dirYaw);
      return this.schedule(185, (t) => {
        const e = easeInOutCubic(t);
        view.root.position.x = lerp(from.x, to.x, e);
        view.root.position.z = lerp(from.z, to.z, e);
        view.floatGroup.position.y = 0.52 + Math.sin(Math.PI * t) * 0.1;
        view.root.rotation.y = baseRot + delta * 0.6 * e;
      }, () => {
        view.root.position.set(to.x, 0, to.z);
        view.root.rotation.y = baseRot + delta;
        view.floatGroup.position.y = 0.52;
      });
    });
    return Promise.all(tasks);
  }

  _animateDeath(dead, handlers) {
    return (async () => {
      handlers.onDeath(dead);
      this.trauma = Math.max(this.trauma, this.reduceMotion ? 0.2 : 0.85);
      const point = this._worldPoint(dead.x, dead.y, FLOOR_TOP + 0.4);
      const baseRotZ = this.hopGroup.rotation.z;
      if (dead.cause === 'water') {
        await Promise.all([
          this.schedule(430, (t) => {
            const e = easeInOutCubic(t);
            this.hopGroup.position.y = -e * 0.28;
            this.hopGroup.scale.setScalar(Math.max(0.001, 1 - e * 0.55));
            this.hopGroup.rotation.z = baseRotZ + e * 0.25;
          }),
          this.wait(140).then(() => {
            this.burst(point, ['#49c9ff', '#9dfaff', '#2b86d8'], 26, { speed: 1.8, size: 0.26, gravity: -2.0 });
            this.ring(point, '#49c9ff', { maxScale: 1.5, duration: 520 });
          }),
        ]);
      } else if (dead.cause === 'fire') {
        await Promise.all([
          this.schedule(360, (t) => {
            const e = easeInOutCubic(t);
            this.hopGroup.scale.setScalar(Math.max(0.001, 1 - e * 0.85));
            this.hopGroup.rotation.z = baseRotZ + Math.sin(t * 18) * 0.18;
            this.hopGroup.position.y = Math.sin(Math.PI * t) * 0.08;
          }),
          this.wait(110).then(() => {
            this.burst(point, ['#ff8a3d', '#ffd15c', '#ff4f1f'], 28, { speed: 1.9, size: 0.26, gravity: -1.8 });
            this.ring(point, '#ff8a3d', { maxScale: 1.5, duration: 480 });
          }),
        ]);
      } else {
        await Promise.all([
          this.schedule(380, (t) => {
            const e = easeOutCubic(t);
            this.hopGroup.rotation.z = baseRotZ + Math.sin(t * 22) * 0.25 * (1 - t);
            this.hopGroup.scale.setScalar(Math.max(0.001, 1 - e * 0.88));
            this.hopGroup.position.x = Math.sin(t * 26) * 0.06 * (1 - t);
          }),
          this.wait(90).then(() => {
            this.burst(point, ['#ff4fca', '#ff2f86', '#72f5ff', '#ffffff'], 32, { speed: 2.0, size: 0.27, gravity: -1.4 });
            this.ring(point, '#ff4fca', { maxScale: 1.6, duration: 500 });
          }),
        ]);
      }
      this.hopGroup.rotation.z = baseRotZ;
      this.hopGroup.position.x = 0;
      this.hopGroup.scale.setScalar(0.001);
      handlers.onDeathDone?.(dead);
    })();
  }

  _animateWin(won, handlers) {
    return (async () => {
      handlers.onWin();
      this.handlersWinEvent = true;
      handlers.onEvent({ type: 'win', pos: won });
      const portalWorld = this._worldPoint(won.x, won.y, 0.5);
      this._setPortalOpen(true);
      this.trauma = Math.max(this.trauma, this.reduceMotion ? 0.1 : 0.35);
      const baseRotZ = this.hopGroup.rotation.z;
      await this.wait(30);
      await Promise.all([
        this.schedule(520, (t) => {
          const e = easeInOutCubic(t);
          this.hopGroup.scale.setScalar(Math.max(0.001, 1 - e * 0.8));
          this.hopGroup.position.y = Math.sin(Math.PI * t) * 0.14;
          this.hopGroup.rotation.y = e * 1.2;
          this.hopGroup.rotation.z = baseRotZ + Math.sin(t * 8) * 0.04;
        }),
        this.wait(90).then(() => {
          this.ring(portalWorld, '#ffe27a', { maxScale: 2.2, duration: 620, y: 0.2 });
          this.burst(portalWorld, ['#ffe27a', '#55f4ff', '#ffffff'], 34, { speed: 2.2, size: 0.28, gravity: -1.6 });
        }),
        this.wait(230).then(() => {
          this.ring(portalWorld, '#6ef8ff', { maxScale: 1.7, duration: 540, y: 0.28 });
          this.burst(portalWorld, ['#ffd15c', '#8ff7ff', '#c489ff'], 26, { speed: 1.6, size: 0.25, gravity: -1.2 });
        }),
      ]);
      this.hopGroup.rotation.y = 0;
      this.hopGroup.rotation.z = baseRotZ;
      this.hopGroup.position.y = 0;
      this.hopGroup.scale.setScalar(0.001);
    })();
  }

  async _animateFrame(frame, handlers) {
    const tasks = [];
    if (frame.dir === 'wait') {
      handlers.onFrame(frame);
      tasks.push(this.wait(230));
    } else {
      handlers.onFrame(frame);
      if (frame.playerMove) {
        tasks.push(this._animatePlayerMove(frame, handlers));
      } else {
        tasks.push(this.wait(190));
      }
    }

    if (frame.push) tasks.push(this._animatePush(frame.push, handlers));
    if (frame.monsters && frame.monsters.length) tasks.push(this._animateMonsters(frame.monsters));

    for (const event of frame.events) {
      if (event.type === 'teleport' || event.type === 'win') continue;
      if (event.type === 'hazardCleared') {
        // Push sinking handles its own hazard event + particles.
        if (frame.push) continue;
        tasks.push(this._animateHazardTouch(event.pos, event, handlers));
      } else if (event.type === 'chip' || event.type === 'key' || event.type === 'boot') {
        tasks.push(this._animatePickup(event.pos, event, handlers));
      } else if (event.type === 'door') {
        tasks.push(this._animateDoorOpen(event.pos, event, handlers));
      } else if (event.type === 'wade' || event.type === 'scorch') {
        tasks.push(this._animateHazardTouch(event.pos, event, handlers));
      }
    }

    await Promise.all(tasks);

    if (frame.dead) {
      await this._animateDeath(frame.dead, handlers);
    } else if (frame.won) {
      await this._animateWin(frame.won, handlers);
    }
  }

  async playFrames(frames, handlers = {}, state = null) {
    for (const frame of frames) {
      await this._animateFrame(frame, handlers);
    }
    if (state) {
      this.syncBoard(state);
      this.syncMonsters(state);
      this._syncPlayer(state);
    }
    // Ensure global water/fire uniform time stays current for the next frame.
    this.waterMat.uniforms.uTime.value = this.time;
    this.fireMat.uniforms.uTime.value = this.time;
  }

  async bump(dir) {
    if (!this.playerRoot) return;
    const vec = this._dirVec(dir);
    const start = this.playerRoot.position;
    this.trauma = Math.max(this.trauma, 0.42);
    this.ring(new THREE.Vector3(start.x + vec.x * 0.62, FLOOR_TOP + 0.12, start.z + vec.z * 0.62), '#ff8c9c', {
      maxScale: 0.62, duration: 260, thickness: 0.028, y: FLOOR_TOP + 0.12,
    });
  }

  /* --------------------------------- render ------------------------------ */

  _updateCamera(dt) {
    if (this.autoOrbit) {
      this.camGoal.yaw += dt * (this.reduceMotion ? 0.022 : 0.075);
    }
    const followActive = this.follow && !this.attract && this.playerRoot;
    if (this.topDown && !this.attract) {
      if (followActive) {
        this.camTargetGoal.set(this.playerRoot.position.x, 0.42, this.playerRoot.position.z);
      } else {
        this.camTargetGoal.set(0, 0.25, 0);
      }
      const topK = 1 - Math.exp(-dt * (followActive ? 8.5 : 5.5));
      this.camTarget.lerp(this.camTargetGoal, topK);
      const zoomK = 1 - Math.exp(-dt * 6.5);
      this.topZoomPos = lerp(this.topZoomPos, this.topZoom, zoomK);
      this._syncTopCamera();
      return;
    }
    if (followActive) {
      this.camGoal.dist = this._followDistance() * this.followZoom;
      this.camTargetGoal.set(this.playerRoot.position.x, 0.42, this.playerRoot.position.z);
    } else {
      this.camTargetGoal.set(0, 0.25, 0);
    }

    const k = 1 - Math.exp(-dt * 6.5);
    this.camPos.yaw = lerp(this.camPos.yaw, this.camGoal.yaw, k);
    this.camPos.elev = lerp(this.camPos.elev, this.camGoal.elev, k);
    const zoomK = 1 - Math.exp(-dt * (followActive ? 4.4 : 6.5));
    this.camPos.dist = lerp(this.camPos.dist, this.camGoal.dist, zoomK);

    const kt = 1 - Math.exp(-dt * (followActive ? 8.5 : 5.5));
    this.camTarget.lerp(this.camTargetGoal, kt);

    const { yaw, elev, dist } = this.camPos;
    const cosE = Math.cos(elev);
    this.camera.position.set(
      this.camTarget.x + dist * cosE * Math.sin(yaw),
      this.camTarget.y + dist * Math.sin(elev),
      this.camTarget.z + dist * cosE * Math.cos(yaw),
    );
    this.camera.lookAt(this.camTarget);
    if (this.trauma > 0.001) {
      const s = this.trauma * this.trauma * 0.2;
      this.camera.position.x += (Math.random() * 2 - 1) * s;
      this.camera.position.y += (Math.random() * 2 - 1) * s;
      this.camera.position.z += (Math.random() * 2 - 1) * s;
      this.trauma = Math.max(0, this.trauma - dt * 2.6);
    }
  }

  _updateFeatureAnimations(dt) {
    for (const visual of this.visuals.values()) {
      if (visual.animating) continue;
      for (const fn of visual.updateFns) fn(this.time, dt);
    }
    for (const view of this.entityViews.values()) {
      if (view.kind === 'Player') continue;
      for (const fn of view.updateFns || []) fn(this.time, dt);
    }
    for (const trap of this.trapViews.values()) animateTrap(trap, this.time, dt);
    for (const view of this.monsterViews.values()) {
      const t = this.time;
      const phase = view.phase;
      const glitchPulse = 0.86 + 0.2 * Math.sin(t * 5.3 + phase);
      view.core.rotation.x = t * 0.9 + phase;
      view.core.rotation.y = t * 1.35 + phase * 0.5;
      view.core.scale.setScalar(glitchPulse * (1 + 0.05 * Math.sin(t * 17 + phase)));
      view.wire.rotation.copy(view.core.rotation);
      view.wire.scale.setScalar(1.015 * glitchPulse);
      view.orbitA.rotation.y = t * 1.5 + phase;
      view.orbitA.rotation.x = Math.sin(t * 0.9 + phase) * 0.55;
      view.orbitB.rotation.y = -t * 1.15 + phase * 0.8;
      view.orbitB.rotation.z = Math.cos(t * 0.8 + phase) * 0.55;
      view.floatGroup.position.y = 0.52 + Math.sin(t * 2.5 + phase) * 0.075;
      view.floatGroup.rotation.z = Math.sin(t * 4.1 + phase) * 0.06;
      view.glow.material.opacity = 0.4 + 0.15 * Math.sin(t * 4.2 + phase);
    }
    if (this.playerRoot && this.bodyGroup) {
      const t = this.time;
      this.bodyGroup.position.y = Math.sin(t * 2.1) * 0.012;
      this.bodyGroup.rotation.z = Math.sin(t * 1.3) * 0.018;
      this.playerGlow.material.opacity = 0.22 + 0.08 * Math.sin(t * 2.6);
      this.playerAntenna.scale.setScalar(1 + 0.08 * Math.sin(t * 4.5));
    }
    this.waterMat.uniforms.uTime.value = this.time;
    this.fireMat.uniforms.uTime.value = this.time;
  }

  _tick(now) {
    this._raf = requestAnimationFrame(this._boundTick);
    if (this.lastFrame == null) this.lastFrame = now;
    const dt = clamp((now - this.lastFrame) / 1000, 0, 0.05);
    this.lastFrame = now;

    // Transient rings and particles keep fading and cleaning up even while a
    // pause/win/death screen holds the rest of the world frozen.
    this._updateTweens(dt);
    this._updateParticles(dt);
    if (!this.paused) {
      this.time += dt;
      this._updateFeatureAnimations(dt);
      this._updateCamera(dt);
      if (this.stars) this.stars.rotation.y += dt * 0.004;
      if (this.motes) this.motes.rotation.y += dt * 0.012;
    }

    this.renderPass.camera = (this.topDown && !this.attract) ? this.topCamera : this.camera;
    this.composer.render();
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    this._resizeObserver?.disconnect();
    const h = this._pointerHandlers;
    if (h) {
      h.el.removeEventListener('pointerdown', h.onDown);
      h.el.removeEventListener('pointermove', h.onMove);
      h.el.removeEventListener('pointerup', h.onUp);
      h.el.removeEventListener('pointercancel', h.onUp);
      h.el.removeEventListener('wheel', h.onWheel);
    }
    this.clearLevel();
    this.renderer.dispose();
  }
}
