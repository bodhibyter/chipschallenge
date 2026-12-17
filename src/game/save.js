import { LEVEL_COUNT } from './levels.js';

// Saved runs are deterministic replays: the seed restores the initial RNG state
// and the run-length encoded tick masks replay every move, wait and idle tick up
// to the save point. chipcore advances one tick per simulation step, so replaying
// the exact tick sequence reconstructs the full game state (monsters, traps,
// sliding blocks, timers, keys, boots, clones, everything).

export const SAVE_KEY = 'chipspace.save.v1';
export const SAVE_VERSION = 1;
export const MAX_SAVE_TICKS = 360000; // 100 minutes of simulated ticks at 60 Hz

const UINT32_MAX = 0xffffffff;

function isUint32(value) {
  return Number.isInteger(value) && value >= 0 && value <= UINT32_MAX;
}

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

export function createRunRecorder({ seedHi = 0, seedLo = 0, runs: initialRuns = [] } = {}) {
  const runs = [];
  let ticks = 0;

  for (const entry of initialRuns) {
    if (!Array.isArray(entry) || entry.length !== 2) throw new TypeError('Invalid input run');
    const [count, mask] = entry;
    if (!Number.isInteger(count) || count < 1) throw new TypeError('Invalid input run length');
    if (!Number.isInteger(mask) || mask < 0 || mask > 0xff) throw new TypeError('Invalid input mask');
    runs.push([count, mask]);
    ticks += count;
  }

  return {
    seedHi: seedHi >>> 0,
    seedLo: seedLo >>> 0,
    runs,
    get ticks() {
      return ticks;
    },
    record(mask = 0) {
      const clean = Number(mask) & 0xff;
      ticks += 1;
      const last = runs[runs.length - 1];
      if (last && last[1] === clean) last[0] += 1;
      else runs.push([1, clean]);
    },
    snapshot({ levelIndex, state, now = Date.now() }) {
      return {
        version: SAVE_VERSION,
        levelIndex,
        seedHi: seedHi >>> 0,
        seedLo: seedLo >>> 0,
        ticks,
        runs: runs.map(([count, mask]) => [count, mask]),
        moves: Math.max(0, Math.floor(state.steps)),
        chips: Math.max(0, Math.floor(state.chips)),
        savedAt: now,
      };
    },
  };
}

export function normalizeSave(raw, { levelCount = LEVEL_COUNT } = {}) {
  if (!raw || typeof raw !== 'object' || raw.version !== SAVE_VERSION) return null;

  const { levelIndex, seedHi, seedLo, ticks, moves, chips } = raw;
  if (!Number.isInteger(levelIndex) || levelIndex < 0 || levelIndex >= levelCount) return null;
  if (!isUint32(seedHi) || !isUint32(seedLo)) return null;
  if (!Number.isInteger(ticks) || ticks < 0 || ticks > MAX_SAVE_TICKS) return null;
  if (!Number.isInteger(moves) || moves < 0) return null;
  if (!Number.isInteger(chips) || chips < 0) return null;
  if (!Array.isArray(raw.runs)) return null;

  const runs = [];
  let total = 0;
  for (const entry of raw.runs) {
    if (!Array.isArray(entry) || entry.length !== 2) return null;
    const [count, mask] = entry;
    if (!Number.isInteger(count) || count < 1) return null;
    if (!Number.isInteger(mask) || mask < 0 || mask > 0xff) return null;
    total += count;
    if (total > MAX_SAVE_TICKS) return null;
    runs.push([count, mask]);
  }
  if (total !== ticks) return null;

  const savedAt = Number.isFinite(raw.savedAt) ? Math.floor(raw.savedAt) : 0;
  return { version: SAVE_VERSION, levelIndex, seedHi, seedLo, ticks, runs, moves, chips, savedAt };
}

export function loadSavedRun(storage) {
  const target = resolveStorage(storage);
  if (!target) return null;
  try {
    const raw = target.getItem(SAVE_KEY);
    if (!raw) return null;
    return normalizeSave(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function storeSavedRun(snapshot, storage) {
  const normalized = normalizeSave(snapshot);
  if (!normalized) return false;
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    target.setItem(SAVE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    // Storage quota or privacy-mode failures leave the run alive in memory.
    return false;
  }
}

export function clearSavedRun(storage) {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    target.removeItem(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function expandInputRuns(runs) {
  const total = runs.reduce((sum, [count]) => sum + count, 0);
  const masks = new Uint8Array(total);
  let offset = 0;
  for (const [count, mask] of runs) {
    masks.fill(mask, offset, offset + count);
    offset += count;
  }
  return masks;
}

export function restoreSavedRun(engine, definition, save) {
  const normalized = normalizeSave(save);
  if (!normalized) throw new Error('Invalid save data');

  engine.loadLevel(definition.dto || definition, normalized.seedHi, normalized.seedLo);
  const masks = expandInputRuns(normalized.runs);
  if (masks.length > 0) engine.replayMasks(masks);

  const raw = engine.state;
  if (!raw || raw.timeState !== 'Running') throw new Error('Saved run is no longer running');
  if (raw.time !== normalized.ticks) throw new Error('Saved run tick checksum mismatch');
  if (raw.steps !== normalized.moves) throw new Error('Saved run move checksum mismatch');
  if (raw.chips !== normalized.chips) throw new Error('Saved run chip checksum mismatch');
  return raw;
}
