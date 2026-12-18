import { LEVEL_COUNT } from './levels.js';

// Saved runs are deterministic replays: the seed restores the initial RNG state
// and the run-length encoded tick masks replay every move, wait and idle tick up
// to the save point. chipcore advances one tick per simulation step, so replaying
// the exact tick sequence reconstructs the full game state (monsters, traps,
// sliding blocks, timers, keys, boots, clones, everything).

export const SAVE_KEY = 'chipspace.saves.v2';
export const LEGACY_SAVE_KEY = 'chipspace.save.v1';
export const SAVE_VERSION = 1;
export const SAVE_LIST_VERSION = 2;
export const MAX_SAVED_STATES = 8;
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

let idCounter = 0;

function makeSaveId() {
  idCounter += 1;
  const random = Math.random().toString(36).slice(2, 7);
  return `save-${Date.now().toString(36)}-${idCounter.toString(36)}-${random}`;
}

function legacyEntry(save) {
  return { id: `legacy-${save.savedAt}`, save, auto: true };
}

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const save = normalizeSave(raw.save ?? raw);
  if (!save) return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id : makeSaveId();
  return { id, save, auto: Boolean(raw.auto) };
}

function normalizeList(raw) {
  if (Array.isArray(raw)) return raw.map(normalizeEntry).filter(Boolean);
  if (!raw || typeof raw !== 'object' || raw.version !== SAVE_LIST_VERSION || !Array.isArray(raw.saves)) {
    return null;
  }
  return raw.saves.map(normalizeEntry).filter(Boolean);
}

function sortEntries(entries) {
  return [...entries].sort((a, b) => b.save.savedAt - a.save.savedAt);
}

function persistEntries(entries, storage, maxEntries = MAX_SAVED_STATES) {
  const target = resolveStorage(storage);
  if (!target) return null;
  const limit = Math.max(1, Math.floor(maxEntries));
  let list = sortEntries(entries).slice(0, limit);

  if (list.length === 0) {
    try {
      target.removeItem(SAVE_KEY);
      target.removeItem(LEGACY_SAVE_KEY);
      return [];
    } catch {
      return null;
    }
  }

  while (list.length > 0) {
    try {
      target.setItem(
        SAVE_KEY,
        JSON.stringify({
          version: SAVE_LIST_VERSION,
          saves: list.map(({ id, save, auto }) => ({ id, save, auto: Boolean(auto) })),
        }),
      );
      try {
        target.removeItem(LEGACY_SAVE_KEY);
      } catch {
        // Keeping the legacy key is harmless; the list is already saved.
      }
      return list;
    } catch {
      // Quota or privacy-mode failure: keep the newest states that still fit.
      if (list.length <= 1) break;
      list = list.slice(0, -1);
    }
  }
  return null;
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

export function loadSavedStates(storage) {
  const target = resolveStorage(storage);
  if (!target) return [];

  let list = null;
  try {
    const raw = target.getItem(SAVE_KEY);
    if (raw) list = normalizeList(JSON.parse(raw));
  } catch {
    list = null;
  }
  if (list && list.length > 0) return sortEntries(list);

  // Backward compatibility: migrate a v1 single-save record into the list.
  try {
    const legacyRaw = target.getItem(LEGACY_SAVE_KEY);
    if (legacyRaw) {
      const legacy = normalizeSave(JSON.parse(legacyRaw));
      if (legacy) return [legacyEntry(legacy)];
    }
  } catch {
    // Ignore corrupt legacy records.
  }
  return [];
}

export function loadSavedRun(storage) {
  const latest = loadSavedStates(storage)[0];
  return latest ? latest.save : null;
}

export function addSavedState(snapshot, storage, { maxEntries = MAX_SAVED_STATES, id = null, auto = false } = {}) {
  const normalized = normalizeSave(snapshot);
  if (!normalized) return null;

  const entries = loadSavedStates(storage);
  const usedIds = new Set(entries.map((entry) => entry.id));
  let nextId = typeof id === 'string' && id.trim() ? id : makeSaveId();
  while (usedIds.has(nextId)) nextId = makeSaveId();

  const entry = { id: nextId, save: normalized, auto: Boolean(auto) };
  const persisted = persistEntries([entry, ...entries], storage, maxEntries);
  if (!persisted) return null;
  return persisted.find((item) => item.id === nextId) || null;
}

export function updateSavedState(id, snapshot, storage, { maxEntries = MAX_SAVED_STATES } = {}) {
  const normalized = normalizeSave(snapshot);
  if (!normalized) return null;

  const entries = loadSavedStates(storage);
  const existing = entries.find((entry) => entry.id === id);
  if (!existing) return null;

  const updated = { id, save: normalized, auto: existing.auto };
  const remaining = entries.filter((entry) => entry.id !== id);
  const persisted = persistEntries([updated, ...remaining], storage, maxEntries);
  if (!persisted) return null;
  return persisted.find((entry) => entry.id === id) || null;
}

export function removeSavedState(id, storage) {
  const entries = loadSavedStates(storage);
  const remaining = entries.filter((entry) => entry.id !== id);
  if (remaining.length === entries.length) return false;
  return persistEntries(remaining, storage) !== null;
}

export function storeSavedRun(snapshot, storage) {
  return Boolean(addSavedState(snapshot, storage));
}

export function clearSavedRun(storage) {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    target.removeItem(SAVE_KEY);
    target.removeItem(LEGACY_SAVE_KEY);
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

export function findLastActionTick(runs) {
  let tick = 0;
  let previousMask = 0;
  let lastAction = -1;
  for (const [count, mask] of runs) {
    if (!Number.isInteger(count) || count < 1) throw new TypeError('Invalid input run length');
    if (!Number.isInteger(mask) || mask < 0 || mask > 0xff) throw new TypeError('Invalid input mask');
    // Only direction presses are player actions. High input bits carry
    // shortcuts such as TIME_BONUS and must not swallow an undo step.
    if (((mask & ~previousMask) & 0x0f) !== 0) lastAction = tick;
    tick += count;
    previousMask = mask;
  }
  return lastAction;
}

// Slice the tick history immediately before the most recent direction press.
// Replaying this prefix reconstructs the state before that player step.
export function truncateInputRuns(runs, tickCount) {
  if (!Number.isInteger(tickCount) || tickCount < 0) {
    throw new RangeError('Tick count must be a non-negative integer');
  }
  const total = runs.reduce((sum, [count]) => sum + count, 0);
  if (tickCount > total) {
    throw new RangeError('Tick count exceeds recorded history');
  }
  const prefix = [];
  let remaining = tickCount;
  for (const [count, mask] of runs) {
    if (remaining === 0) break;
    const take = Math.min(count, remaining);
    prefix.push([take, mask]);
    remaining -= take;
  }
  return prefix;
}

export function replayInputRuns(engine, definition, { seedHi = 0, seedLo = 0, runs = [] } = {}) {
  engine.loadLevel(definition.dto || definition, seedHi >>> 0, seedLo >>> 0);
  const masks = expandInputRuns(runs);
  if (masks.length > 0) engine.replayMasks(masks);
  const raw = engine.state;
  if (!raw || raw.timeState !== 'Running') {
    throw new Error('Run prefix is no longer running');
  }
  if (raw.time !== masks.length) throw new Error('Replay tick mismatch');
  return raw;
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
