import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/game/levels.js';
import { INPUT } from '../src/game/chipengine.js';
import { bootEngine, makeLevel, playerOf } from './helpers.js';
import {
  MAX_SAVE_TICKS,
  MAX_SAVED_STATES,
  SAVE_KEY,
  LEGACY_SAVE_KEY,
  createRunRecorder,
  normalizeSave,
  expandInputRuns,
  loadSavedRun,
  loadSavedStates,
  addSavedState,
  updateSavedState,
  removeSavedState,
  storeSavedRun,
  clearSavedRun,
  restoreSavedRun,
  findLastActionTick,
  truncateInputRuns,
  replayInputRuns,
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

test('last action detection finds rising direction edges in run-length input', () => {
  const runs = [[3, 0], [1, INPUT.RIGHT], [2, 0], [2, INPUT.UP], [3, INPUT.RIGHT]];
  assert.equal(findLastActionTick(runs), 8);

  // Adding a direction while another is held starts a new action at the run boundary.
  assert.equal(findLastActionTick([[4, INPUT.RIGHT], [2, INPUT.RIGHT | INPUT.DOWN]]), 4);
  assert.equal(findLastActionTick([[2, INPUT.UP], [2, INPUT.UP | INPUT.RIGHT]]), 2);
  // Releasing a direction is not an action; pressing it again is.
  assert.equal(findLastActionTick([[3, INPUT.RIGHT], [2, 0], [5, INPUT.RIGHT]]), 5);
  // Time-bonus ticks are not player moves, even when they share a direction tick.
  assert.equal(findLastActionTick([[4, INPUT.RIGHT], [2, INPUT.RIGHT | INPUT.TIME_BONUS], [2, INPUT.RIGHT]]), 0);
  assert.equal(findLastActionTick([[5, 0], [1, INPUT.TIME_BONUS], [4, 0]]), -1);
  assert.equal(findLastActionTick([[10, 0]]), -1);
  assert.equal(findLastActionTick([]), -1);
});

test('truncating input runs returns an exact tick prefix', () => {
  const runs = [[3, 0], [1, INPUT.RIGHT], [2, 0], [2, INPUT.UP], [3, INPUT.RIGHT]];
  assert.equal(runs.reduce((sum, [count]) => sum + count, 0), 11);

  assert.deepEqual(truncateInputRuns(runs, 8), [[3, 0], [1, INPUT.RIGHT], [2, 0], [2, INPUT.UP]]);
  assert.deepEqual(truncateInputRuns(runs, 7), [[3, 0], [1, INPUT.RIGHT], [2, 0], [1, INPUT.UP]]);
  assert.deepEqual(truncateInputRuns(runs, 4), [[3, 0], [1, INPUT.RIGHT]]);
  assert.deepEqual(truncateInputRuns(runs, 0), []);
  assert.deepEqual(truncateInputRuns(runs, 11), runs);
  assert.notEqual(truncateInputRuns(runs, 11), runs);
  assert.throws(() => truncateInputRuns(runs, -1), /range/i);
  assert.throws(() => truncateInputRuns(runs, 12), /range/i);
  assert.throws(() => truncateInputRuns(runs, 1.5), /range/i);
});

test('replaying a truncated input prefix steps back one action and restores the earlier state', async () => {
  const engine = await bootEngine();
  engine.loadLevel(LEVELS[0].dto, 0x13579bdf, 0x2468ace0);
  const recorder = createRunRecorder({ seedHi: 0x13579bdf, seedLo: 0x2468ace0 });
  const masks = [
    INPUT.RIGHT, ...Array(19).fill(0),
    INPUT.RIGHT, ...Array(19).fill(0),
  ];
  for (const mask of masks) {
    recorder.record(mask);
    engine.tick(mask);
  }
  assert.equal(engine.state.steps, 2);
  assert.equal(engine.state.chips, 1);
  assert.equal(engine.state.time, 40);

  const lastAction = findLastActionTick(recorder.runs);
  assert.equal(lastAction, 20);
  const prefixRuns = truncateInputRuns(recorder.runs, lastAction);

  const undoneEngine = await bootEngine();
  const undone = replayInputRuns(undoneEngine, LEVELS[0], {
    seedHi: 0x13579bdf,
    seedLo: 0x2468ace0,
    runs: prefixRuns,
  });
  assert.equal(undone.timeState, 'Running');
  assert.equal(undone.time, 20);
  assert.equal(undone.steps, 1);
  assert.equal(undone.chips, 0);
  assert.equal(playerOf(undone).x, 9);
  assert.equal(playerOf(undone).y, 7);
  assert.equal(findLastActionTick(prefixRuns), 0);

  const resetEngine = await bootEngine();
  const reset = replayInputRuns(resetEngine, LEVELS[0], {
    seedHi: 0x13579bdf,
    seedLo: 0x2468ace0,
    runs: truncateInputRuns(prefixRuns, 0),
  });
  assert.equal(reset.time, 0);
  assert.equal(reset.steps, 0);
  assert.equal(reset.chips, 0);
  assert.equal(playerOf(reset).x, 8);
  assert.equal(playerOf(reset).y, 7);
});

test('a lethal final action can be rewound to the last safe prefix', async () => {
  const level = makeLevel({
    width: 3,
    height: 3,
    terrain: [2, 2, 2, 2, 1, 11, 2, 2, 2],
    entities: [{ kind: 'Player', pos: [1, 1] }],
  });
  const engine = await bootEngine();
  engine.loadLevel(level, 3, 4);
  const recorder = createRunRecorder({ seedHi: 3, seedLo: 4 });
  for (let i = 0; i < 40; i += 1) {
    const mask = i === 0 ? INPUT.RIGHT : 0;
    recorder.record(mask);
    engine.tick(mask);
  }
  assert.equal(engine.state.timeState, 'GameOver');

  const actionTick = findLastActionTick(recorder.runs);
  assert.equal(actionTick, 0);
  const target = await bootEngine();
  const revived = replayInputRuns(target, level, {
    seedHi: 3,
    seedLo: 4,
    runs: truncateInputRuns(recorder.runs, actionTick),
  });
  assert.equal(revived.timeState, 'Running');
  assert.equal(revived.time, 0);
  assert.equal(playerOf(revived).x, 1);
  assert.equal(playerOf(revived).y, 1);
});

test('time bonus ticks survive deterministic saves, replay, and undo', async () => {
  const level = makeLevel({
    width: 4,
    height: 3,
    terrain: [2, 2, 2, 2, 2, 1, 1, 2, 2, 2, 2, 2],
    entities: [{ kind: 'Player', pos: [1, 1] }],
    timeLimit: 1,
  });
  const seedHi = 3;
  const seedLo = 4;
  const original = await bootEngine();
  original.loadLevel(level, seedHi, seedLo);
  const recorder = createRunRecorder({ seedHi, seedLo });
  const masks = [];
  for (let i = 0; i < 50; i += 1) masks.push(0);
  masks.push(INPUT.TIME_BONUS);
  for (let i = 0; i < 20; i += 1) masks.push(0);
  masks.push(INPUT.RIGHT);
  for (let i = 0; i < 15; i += 1) masks.push(0);
  for (const mask of masks) {
    recorder.record(mask);
    original.tick(mask);
  }
  assert.equal(original.state.time, 87);
  assert.equal(original.state.timeState, 'Running');
  assert.equal(original.state.field.timeLimit, 31);
  assert.equal(original.state.steps, 1);

  const snapshot = normalizeSave(recorder.snapshot({ levelIndex: 0, state: original.state }));
  assert.ok(snapshot);
  const restoredEngine = await bootEngine();
  const restored = restoreSavedRun(restoredEngine, level, snapshot);
  assert.deepEqual(restored, original.state);

  const actionTick = findLastActionTick(recorder.runs);
  assert.equal(actionTick, 71);
  const undoneEngine = await bootEngine();
  const undone = replayInputRuns(undoneEngine, level, {
    seedHi,
    seedLo,
    runs: truncateInputRuns(recorder.runs, actionTick),
  });
  assert.equal(undone.timeState, 'Running');
  assert.equal(undone.time, 71);
  assert.equal(undone.field.timeLimit, 31);
  assert.equal(undone.steps, 0);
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

function snapshotAt({ levelIndex = 0, ticks = 1, moves = 1, chips = 0, now = 1700000000000, seedHi = 1, seedLo = 2 } = {}) {
  const recorder = createRunRecorder({ seedHi, seedLo });
  for (let i = 0; i < ticks; i += 1) recorder.record(i === ticks - 1 ? INPUT.RIGHT : 0);
  return recorder.snapshot({ levelIndex, state: { steps: moves, chips }, now });
}

test('saved states list keeps newest first, updates in place, and legacy storeSavedRun appends', () => {
  const storage = fakeStorage();
  const first = snapshotAt({ ticks: 2, moves: 2, now: 1000 });
  const second = snapshotAt({ ticks: 4, moves: 4, now: 2000 });

  const firstEntry = addSavedState(first, storage);
  const secondEntry = addSavedState(second, storage);
  assert.ok(firstEntry.id);
  assert.ok(secondEntry.id);
  assert.notEqual(firstEntry.id, secondEntry.id);

  let list = loadSavedStates(storage);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, secondEntry.id);
  assert.deepEqual(list[0].save, normalizeSave(second));
  assert.equal(list[1].id, firstEntry.id);
  assert.deepEqual(list[1].save, normalizeSave(first));
  assert.deepEqual(loadSavedRun(storage), normalizeSave(second));

  // Autosave-style update keeps the entry identity and moves it back to newest.
  const firstUpdated = snapshotAt({ ticks: 3, moves: 3, now: 3000 });
  const updatedEntry = updateSavedState(firstEntry.id, firstUpdated, storage);
  assert.equal(updatedEntry.id, firstEntry.id);
  assert.deepEqual(updatedEntry.save, normalizeSave(firstUpdated));
  list = loadSavedStates(storage);
  assert.deepEqual(list.map((entry) => entry.id), [firstEntry.id, secondEntry.id]);
  assert.equal(updateSavedState('missing-id', firstUpdated, storage), null);

  // The old single-save API appends a new entry instead of overwriting the list.
  const third = snapshotAt({ ticks: 5, moves: 5, now: 4000 });
  assert.equal(storeSavedRun(third, storage), true);
  assert.equal(loadSavedStates(storage).length, 3);
  assert.deepEqual(loadSavedRun(storage), normalizeSave(third));

  assert.equal(removeSavedState(secondEntry.id, storage), true);
  assert.equal(loadSavedStates(storage).length, 2);
  assert.equal(loadSavedStates(storage).some((entry) => entry.id === secondEntry.id), false);
  assert.equal(removeSavedState(secondEntry.id, storage), false);
});

test('saved states keep checkpoint and rolling-autosave metadata across updates', () => {
  const storage = fakeStorage();
  const checkpoint = addSavedState(snapshotAt({ ticks: 1, moves: 1, now: 1000 }), storage);
  assert.equal(checkpoint.auto, false);

  const auto = addSavedState(
    snapshotAt({ ticks: 2, moves: 2, now: 2000 }),
    storage,
    { auto: true },
  );
  assert.equal(auto.auto, true);
  assert.deepEqual(loadSavedStates(storage).map((entry) => [entry.id, entry.auto]), [
    [auto.id, true],
    [checkpoint.id, false],
  ]);

  // Updating the rolling autosave keeps its identity, ordering and auto flag.
  const refreshed = updateSavedState(auto.id, snapshotAt({ ticks: 3, moves: 3, now: 3000 }), storage);
  assert.equal(refreshed.id, auto.id);
  assert.equal(refreshed.auto, true);
  assert.deepEqual(loadSavedStates(storage).map((entry) => [entry.id, entry.auto]), [
    [auto.id, true],
    [checkpoint.id, false],
  ]);

  // A manual snapshot stays a checkpoint (auto=false) even when updated by id.
  const checkpointUpdated = updateSavedState(
    checkpoint.id,
    snapshotAt({ ticks: 4, moves: 4, now: 4000 }),
    storage,
  );
  assert.equal(checkpointUpdated.auto, false);
});

test('saved states list caps growth and prunes the oldest entries', () => {
  const storage = fakeStorage();
  const ids = [];
  for (let i = 0; i < MAX_SAVED_STATES + 4; i += 1) {
    const entry = addSavedState(
      snapshotAt({ ticks: i + 1, moves: i + 1, now: 1000 + i }),
      storage,
    );
    assert.ok(entry);
    ids.push(entry.id);
  }
  const list = loadSavedStates(storage);
  assert.equal(list.length, MAX_SAVED_STATES);
  assert.equal(list[0].id, ids[ids.length - 1]);
  assert.equal(list[list.length - 1].id, ids[ids.length - MAX_SAVED_STATES]);
  assert.equal(list.some((entry) => entry.id === ids[0]), false);
});

test('legacy single saves migrate into the list and clear removes both stores', () => {
  const storage = fakeStorage();
  const legacy = snapshotAt({ ticks: 6, moves: 6, now: 5000 });
  storage.setItem(LEGACY_SAVE_KEY, JSON.stringify(legacy));

  const migrated = loadSavedStates(storage);
  assert.equal(migrated.length, 1);
  assert.ok(migrated[0].id);
  assert.equal(migrated[0].auto, true);
  assert.deepEqual(migrated[0].save, normalizeSave(legacy));
  assert.deepEqual(loadSavedRun(storage), normalizeSave(legacy));

  const fresh = snapshotAt({ ticks: 7, moves: 7, now: 6000 });
  const added = addSavedState(fresh, storage);
  assert.ok(added);
  assert.equal(storage.getItem(LEGACY_SAVE_KEY), null);
  assert.equal(loadSavedStates(storage).length, 2);
  assert.deepEqual(loadSavedRun(storage), normalizeSave(fresh));

  assert.equal(clearSavedRun(storage), true);
  assert.equal(loadSavedRun(storage), null);
  assert.equal(loadSavedStates(storage).length, 0);

  // A corrupt list falls back to a valid legacy save, and corrupt entries are skipped.
  storage.setItem(SAVE_KEY, '{not json');
  storage.setItem(LEGACY_SAVE_KEY, JSON.stringify(legacy));
  assert.deepEqual(loadSavedRun(storage), normalizeSave(legacy));
  storage.setItem(SAVE_KEY, JSON.stringify({
    version: 2,
    saves: [{ id: 'bad', save: { ...legacy, ticks: legacy.ticks + 1 } }, { id: 'good', save: legacy }],
  }));
  assert.deepEqual(loadSavedStates(storage).map((entry) => entry.id), ['good']);
});
