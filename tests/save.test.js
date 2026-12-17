import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/game/levels.js';
import { INPUT } from '../src/game/chipengine.js';
import { bootEngine, makeLevel } from './helpers.js';
import {
  MAX_SAVE_TICKS,
  SAVE_KEY,
  createRunRecorder,
  normalizeSave,
  expandInputRuns,
  loadSavedRun,
  storeSavedRun,
  clearSavedRun,
  restoreSavedRun,
} from '../src/game/save.js';

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
  };
}

test('input recorder run-length encodes masks and expands back to the exact tick sequence', () => {
  const recorder = createRunRecorder({ seedHi: 0x12345678, seedLo: 0x9abcdef0 });
  const masks = [0, 0, 0, INPUT.RIGHT, 0, 0, INPUT.UP, INPUT.UP, INPUT.RIGHT, INPUT.RIGHT, INPUT.RIGHT];
  for (const mask of masks) recorder.record(mask);

  assert.equal(recorder.ticks, masks.length);
  assert.deepEqual(recorder.runs, [[3, 0], [1, 8], [2, 0], [2, 1], [3, 8]]);
  assert.deepEqual(Array.from(expandInputRuns(recorder.runs)), masks);
});

test('a recorder restored from a snapshot keeps its history and appends new ticks seamlessly', () => {
  const original = createRunRecorder({ seedHi: 11, seedLo: 22 });
  for (const mask of [0, 0, INPUT.RIGHT, INPUT.RIGHT, 0]) original.record(mask);
  const snapshot = original.snapshot({ levelIndex: 1, state: { steps: 2, chips: 0 }, now: 100 });

  const restored = createRunRecorder({ seedHi: snapshot.seedHi, seedLo: snapshot.seedLo, runs: snapshot.runs });
  assert.equal(restored.ticks, snapshot.ticks);
  assert.deepEqual(restored.runs, snapshot.runs);

  for (const mask of [0, INPUT.LEFT, INPUT.LEFT, 0]) {
    original.record(mask);
    restored.record(mask);
  }
  assert.equal(restored.ticks, original.ticks);
  assert.deepEqual(restored.runs, original.runs);
});

test('snapshots round-trip through storage and reject corrupt records', () => {
  const recorder = createRunRecorder({ seedHi: 123, seedLo: 456 });
  recorder.record(0);
  recorder.record(INPUT.RIGHT);
  const snapshot = recorder.snapshot({
    levelIndex: 4,
    state: { steps: 2, chips: 1 },
    now: 1700000000000,
  });
  assert.equal(snapshot.version, 1);
  assert.equal(snapshot.levelIndex, 4);
  assert.equal(snapshot.seedHi, 123);
  assert.equal(snapshot.seedLo, 456);
  assert.equal(snapshot.ticks, 2);
  assert.equal(snapshot.moves, 2);
  assert.equal(snapshot.chips, 1);
  assert.equal(snapshot.savedAt, 1700000000000);

  const normalized = normalizeSave(snapshot);
  assert.deepEqual(normalized, snapshot);

  const storage = fakeStorage();
  assert.equal(storeSavedRun(snapshot, storage), true);
  assert.deepEqual(loadSavedRun(storage), normalized);
  assert.equal(clearSavedRun(storage), true);
  assert.equal(loadSavedRun(storage), null);

  assert.equal(normalizeSave({ ...snapshot, version: 2 }), null);
  assert.equal(normalizeSave({ ...snapshot, levelIndex: 149 }), null);
  assert.equal(normalizeSave({ ...snapshot, ticks: 3 }), null);
  assert.equal(normalizeSave({ ...snapshot, runs: [[2, 256]] }), null);
  assert.equal(normalizeSave({ ...snapshot, runs: [[0, 0], [2, 0]] }), null);
  assert.equal(normalizeSave({ ...snapshot, ticks: MAX_SAVE_TICKS + 1, runs: [[MAX_SAVE_TICKS + 1, 0]] }), null);

  storage.setItem(SAVE_KEY, '{not json');
  assert.equal(loadSavedRun(storage), null);
});

test('restoring replays the exact tick inputs and resumes deterministically', async () => {
  const original = await bootEngine();
  original.loadLevel(LEVELS[0].dto, 0x13579bdf, 0x2468ace0);
  const recorder = createRunRecorder({ seedHi: 0x13579bdf, seedLo: 0x2468ace0 });

  const masks = [];
  for (let i = 0; i < 24; i += 1) masks.push(i === 0 ? INPUT.RIGHT : 0);
  for (let i = 0; i < 12; i += 1) masks.push(i === 0 ? INPUT.DOWN : 0);
  for (let i = 0; i < 5; i += 1) masks.push(0);
  for (const mask of masks) {
    recorder.record(mask);
    const result = original.tick(mask);
    assert.equal(result.state.timeState, 'Running');
  }
  assert.equal(original.state.time, masks.length);

  const snapshot = recorder.snapshot({ levelIndex: 0, state: original.state });
  const save = normalizeSave(snapshot);
  assert.ok(save);

  const restoredEngine = await bootEngine();
  const restored = restoreSavedRun(restoredEngine, LEVELS[0], save);
  assert.deepEqual(restored, original.state);

  // Continuing both simulations with identical inputs must stay byte-for-byte identical.
  for (let i = 0; i < 30; i += 1) {
    const mask = i === 0 ? INPUT.LEFT : 0;
    original.tick(mask);
    restoredEngine.tick(mask);
    assert.deepEqual(restoredEngine.state, original.state);
  }
});

test('restore rejects tampered checksums and runs that ended in game over', async () => {
  const engine = await bootEngine();
  engine.loadLevel(LEVELS[0].dto, 7, 9);
  const recorder = createRunRecorder({ seedHi: 7, seedLo: 9 });
  for (let i = 0; i < 12; i += 1) {
    const mask = i === 0 ? INPUT.RIGHT : 0;
    recorder.record(mask);
    engine.tick(mask);
  }
  const snapshot = recorder.snapshot({ levelIndex: 0, state: engine.state });

  const target = await bootEngine();
  assert.throws(
    () => restoreSavedRun(target, LEVELS[0], normalizeSave({ ...snapshot, moves: snapshot.moves + 1 })),
    /checksum/i,
  );

  const shortLevel = makeLevel({
    width: 3,
    height: 3,
    terrain: [2, 2, 2, 2, 1, 2, 2, 2, 2],
    entities: [{ kind: 'Player', pos: [1, 1] }],
    timeLimit: 1,
  });
  const dyingEngine = await bootEngine();
  dyingEngine.loadLevel(shortLevel, 3, 4);
  const dyingRecorder = createRunRecorder({ seedHi: 3, seedLo: 4 });
  for (let i = 0; i < 61; i += 1) {
    dyingRecorder.record(0);
    dyingEngine.tick(0);
  }
  assert.equal(dyingEngine.state.timeState, 'GameOver');
  const dyingSnapshot = normalizeSave(dyingRecorder.snapshot({ levelIndex: 0, state: dyingEngine.state }));
  assert.ok(dyingSnapshot);

  const reviveTarget = await bootEngine();
  assert.throws(() => restoreSavedRun(reviveTarget, shortLevel, dyingSnapshot), /no longer running/i);
});
