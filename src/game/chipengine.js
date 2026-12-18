// Browser wrapper around the original Chip's Challenge simulation core (chipdx's chipcore),
// compiled to WebAssembly. This keeps movement, timing, monsters, traps, clones and all
// terrain mechanics faithful to the original game.

export const TERRAIN_NAMES = [
  'Blank', 'Floor', 'Wall', 'Socket', 'BlueLock', 'RedLock', 'GreenLock', 'YellowLock',
  'Hint', 'Exit', 'FakeExit', 'Water', 'WaterHazard', 'Fire', 'Dirt', 'DirtBlock',
  'Gravel', 'Ice', 'IceNW', 'IceNE', 'IceSW', 'IceSE', 'ForceN', 'ForceW', 'ForceS',
  'ForceE', 'ForceRandom', 'CloneMachine', 'CloneBlockN', 'CloneBlockW', 'CloneBlockS',
  'CloneBlockE', 'ToggleFloor', 'ToggleWall', 'ThinWallN', 'ThinWallW', 'ThinWallS',
  'ThinWallE', 'ThinWallNW', 'ThinWallNE', 'ThinWallSW', 'ThinWallSE', 'ThinWallH',
  'ThinWallV', 'HiddenWall', 'InvisibleWall', 'RealBlueWall', 'FakeBlueWall',
  'GreenButton', 'RedButton', 'BrownButton', 'BlueButton', 'Teleport', 'BearTrap',
  'RecessedWall', 'LilyPad',
];

// TIME_BONUS borrows chipdx's otherwise unused START input bit to carry a
// +30-second countdown extension in the deterministic tick stream.
export const INPUT = { UP: 1, LEFT: 2, DOWN: 4, RIGHT: 8, TIME_BONUS: 0x40 };

const decoder = new TextDecoder('utf-8');
const encoder = new TextEncoder();

function readResult(exports) {
  const ptr = exports.result_ptr();
  const len = exports.result_len();
  const bytes = new Uint8Array(exports.memory.buffer, ptr, len);
  return JSON.parse(decoder.decode(bytes));
}

export class ChipEngine {
  static async load(url = '/chipcore.wasm') {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load engine wasm (${response.status})`);
    const result = await WebAssembly.instantiate(await response.arrayBuffer(), {});
    return new ChipEngine(result.instance);
  }

  static fromInstance(instance) {
    return new ChipEngine(instance);
  }

  constructor(instance) {
    this.instance = instance;
    const e = instance.exports;
    this.exports = e instanceof WebAssembly.Instance ? e.exports : e;
    this.state = null;
    this.events = [];
  }

  loadLevel(level, seedHi = 0, seedLo = 0) {
    const json = JSON.stringify(level);
    const bytes = encoder.encode(json);
    const ptr = this.exports.alloc(bytes.length);
    new Uint8Array(this.exports.memory.buffer, ptr, bytes.length).set(bytes);
    const status = this.exports.load_level(ptr, bytes.length, seedHi >>> 0, seedLo >>> 0);
    this.exports.dealloc(ptr, bytes.length);
    const result = readResult(this.exports);
    if (status !== 0 || result.error) throw new Error(result.error || 'Could not load level');
    this.state = result.state;
    this.events = result.events || [];
    return result;
  }

  tick(inputBits = 0) {
    const status = this.exports.tick(inputBits & 0xff);
    const result = readResult(this.exports);
    if (status !== 0 || result.error) throw new Error(result.error || 'Simulation error');
    this.state = result.state;
    this.events = result.events || [];
    return result;
  }

  // Replay a packed sequence of tick input masks without serializing every
  // intermediate state. Used when restoring a saved run from its exact input log.
  replayMasks(masks) {
    const bytes = masks instanceof Uint8Array ? masks : Uint8Array.from(masks);
    if (bytes.length === 0) return { state: this.state, events: [] };

    if (typeof this.exports.replay_ticks === 'function') {
      const ptr = this.exports.alloc(bytes.length);
      new Uint8Array(this.exports.memory.buffer, ptr, bytes.length).set(bytes);
      const status = this.exports.replay_ticks(ptr, bytes.length);
      this.exports.dealloc(ptr, bytes.length);
      const result = readResult(this.exports);
      if (status !== 0 || result.error) throw new Error(result.error || 'Replay error');
      this.state = result.state;
      this.events = result.events || [];
      return result;
    }

    // Fallback for older wasm binaries that do not export replay_ticks.
    for (let i = 0; i < bytes.length; i += 1) this.tick(bytes[i]);
    return { state: this.state, events: this.events };
  }

  dispose() {
    this.state = null;
    this.events = [];
  }
}

export function terrainName(code) {
  return TERRAIN_NAMES[code] || 'Blank';
}

export function bootNames(state) {
  const out = [];
  if (state.boots.flippers) out.push('Flippers');
  if (state.boots.fireBoots) out.push('Fire Boots');
  if (state.boots.iceSkates) out.push('Ice Skates');
  if (state.boots.suctionBoots) out.push('Suction Boots');
  return out;
}
