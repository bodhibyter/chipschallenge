import { LEVEL_COUNT } from './levels.js';

const STORAGE_KEY = 'chipspace.progress.v2';

export function defaultProgress() {
  return { unlocked: 0, completed: {}, muted: false, followView: false, topView: false };
}

export function loadProgress() {
  const fallback = defaultProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const unlocked = Number.isInteger(parsed.unlocked)
      ? Math.min(LEVEL_COUNT - 1, Math.max(0, parsed.unlocked))
      : 0;
    const completed = {};
    if (parsed.completed && typeof parsed.completed === 'object') {
      for (const [id, entry] of Object.entries(parsed.completed)) {
        if (!entry || typeof entry !== 'object') continue;
        const bestMoves = Number.isFinite(entry.bestMoves) ? Math.max(0, Math.floor(entry.bestMoves)) : null;
        const bestTime = Number.isFinite(entry.bestTime) ? Math.max(0, Math.floor(entry.bestTime)) : null;
        const clears = Number.isFinite(entry.clears) ? Math.max(1, Math.floor(entry.clears)) : 1;
        completed[id] = {
          bestMoves,
          bestTime,
          clears,
          parMet: Boolean(entry.parMet),
          lastAt: Number.isFinite(entry.lastAt) ? entry.lastAt : null,
        };
      }
    }
    return {
      unlocked, completed, muted: Boolean(parsed.muted),
      followView: Boolean(parsed.followView), topView: Boolean(parsed.topView),
    };
  } catch {
    return fallback;
  }
}

export function saveProgress(progress) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Storage can be unavailable (private mode / blocked cookies); progress
    // simply stays in memory for the session.
  }
}

export function recordCompletion(progress, index, { moves, timeMs, timeLimitSec = 0 }) {
  const definition = { id: String(index + 1).padStart(3, '0') };
  const previous = progress.completed[definition.id];
  const parMet = !timeLimitSec || timeMs <= timeLimitSec * 1000;
  const isNewBestMoves = !previous || previous.bestMoves == null || moves < previous.bestMoves;
  const isNewBestTime = !previous || previous.bestTime == null || timeMs < previous.bestTime;
  const entry = {
    bestMoves: previous?.bestMoves != null ? Math.min(previous.bestMoves, moves) : moves,
    bestTime: previous?.bestTime != null ? Math.min(previous.bestTime, Math.floor(timeMs)) : Math.floor(timeMs),
    clears: (previous?.clears || 0) + 1,
    parMet: Boolean(previous?.parMet || parMet),
    lastAt: Date.now(),
  };
  progress.completed[definition.id] = entry;
  const previousUnlocked = progress.unlocked;
  progress.unlocked = Math.max(progress.unlocked, Math.min(LEVEL_COUNT - 1, index + 1));
  saveProgress(progress);
  return {
    entry,
    previousUnlocked,
    unlockedNewSector: progress.unlocked > previousUnlocked ? progress.unlocked : null,
    parMet,
    isNewBestMoves,
    isNewBestTime,
  };
}

export function sectorNumber(index) {
  return String(index + 1).padStart(3, '0');
}
