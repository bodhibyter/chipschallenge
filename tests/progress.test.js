import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultProgress, loadProgress, saveProgress } from '../src/game/progress.js';

const STORAGE_KEY = 'chipspace.progress.v2';

function installStorage(initial = {}) {
  const stored = new Map(Object.entries(initial));
  globalThis.window = {
    localStorage: {
      getItem: (key) => (stored.has(key) ? stored.get(key) : null),
      setItem: (key, value) => stored.set(key, String(value)),
    },
  };
  return stored;
}

test('auto-follow view preference defaults off and persists across sessions', () => {
  const initial = defaultProgress();
  assert.equal(initial.followView, false);

  const stored = installStorage();
  try {
    assert.equal(loadProgress().followView, false);

    const progress = loadProgress();
    progress.followView = true;
    saveProgress(progress);
    assert.equal(JSON.parse(stored.get(STORAGE_KEY)).followView, true);
    assert.equal(loadProgress().followView, true);

    stored.set(STORAGE_KEY, JSON.stringify({ unlocked: 3, completed: {}, muted: false, followView: false }));
    assert.equal(loadProgress().followView, false);

    stored.set(STORAGE_KEY, JSON.stringify({ unlocked: 3, completed: {}, muted: false }));
    assert.equal(loadProgress().followView, false);
  } finally {
    delete globalThis.window;
  }
});

test('top-down view preference defaults off and persists across sessions', () => {
  const initial = defaultProgress();
  assert.equal(initial.topView, false);

  const stored = installStorage();
  try {
    assert.equal(loadProgress().topView, false);

    const progress = loadProgress();
    progress.topView = true;
    saveProgress(progress);
    assert.equal(JSON.parse(stored.get(STORAGE_KEY)).topView, true);
    assert.equal(loadProgress().topView, true);

    stored.set(STORAGE_KEY, JSON.stringify({ unlocked: 3, completed: {}, muted: false, topView: false }));
    assert.equal(loadProgress().topView, false);

    stored.set(STORAGE_KEY, JSON.stringify({ unlocked: 3, completed: {}, muted: false }));
    assert.equal(loadProgress().topView, false);
  } finally {
    delete globalThis.window;
  }
});
