import './styles.css';
import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import '@fontsource/space-grotesk/latin-400.css';
import '@fontsource/space-grotesk/latin-500.css';
import '@fontsource/space-grotesk/latin-600.css';
import '@fontsource/space-grotesk/latin-700.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-600.css';

import { ChipEngine, INPUT } from './game/chipengine.js';
import { LEVELS, LEVEL_COUNT } from './game/levels.js';
import { loadProgress, saveProgress, recordCompletion } from './game/progress.js';
import {
  MAX_SAVE_TICKS,
  createRunRecorder,
  loadSavedStates,
  addSavedState,
  updateSavedState,
  removeSavedState,
  normalizeSave,
  restoreSavedRun,
  findLastActionTick,
  truncateInputRuns,
  replayInputRuns,
} from './game/save.js';
import { World } from './world/world.js';
import { GameAudio } from './game/audio.js';
import { GameUI, formatTime } from './ui/ui.js';

const stageEl = document.getElementById('stage');
const progress = loadProgress();
const audio = new GameAudio({ muted: progress.muted });
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const TICKS_PER_SECOND = 60;
const TICK_MS = 1000 / TICKS_PER_SECOND;
const MAX_TICKS_PER_FRAME = 8;
const WAIT_BEAT_MS = 220;
const AUTOSAVE_INTERVAL_TICKS = 60;
const ZOOM_STEP = 1.14;

let engine = null;
let world = null;
let ui = null;
let mode = 'loading'; // loading | title | intro | playing | paused | death | win | fatal
let levelIndex = 0;
let definition = null;
let accumulator = 0;
let lastFrame = 0;
let waitUntil = 0;
let attemptSeed = [0, 0];
let pendingSave = null; // latest validated snapshot shown on the title screen
let pendingEntry = null; // { id, save } entry backing the quick-resume action
let savedStates = []; // title-screen list of resumable saved states, newest first
let activeSaveId = null; // entry that autosave updates in place during this attempt
let runRecorder = null; // active attempt's exact tick-input log
let lastSavedTick = 0;
let timeBonusPending = 0; // queued +30s countdown extensions for the next ticks

const inputHeld = new Set();
const inputPulse = new Set();
const DIR_KEYS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowRight: 'right',
  KeyD: 'right',
};

const BOOT_KEYS = {
  Flippers: 'flippers',
  FireBoots: 'fire',
  IceSkates: 'ice',
  SuctionBoots: 'suction',
};

const SOUND_ACTIONS = {
  CantMove: 'bump',
  LockOpened: 'door',
  SocketOpened: 'select',
  ButtonPressed: 'select',
  TileEmptied: 'push',
  WallCreated: 'push',
  BlueWallCleared: 'bump',
  TrapEntered: 'bump',
  BombExplosion: 'bomb',
  WaterSplash: 'wade',
  SkatingForward: 'step',
  SkatingTurn: 'step',
  Sliding: 'step',
  SlideWalking: 'step',
  IceWalking: 'step',
  WaterWalking: 'wade',
  FireWalking: 'scorch',
  WallPopup: 'bump',
  Teleporting: 'teleportOut',
  Derezz: 'glitchMove',
  TimeLow: 'uiClick',
  BootsStolen: 'bump',
};

const CAUSE_BY_REASON = {
  Drowned: 'water',
  Burned: 'fire',
  Bombed: 'glitch',
  Collided: 'glitch',
  Eaten: 'glitch',
  TimeOut: 'glitch',
  NotOkay: 'glitch',
};

function unlockAudio() {
  if (audio.ctx) return;
  audio.init();
}

function uiState(raw) {
  const required = definition?.requiredChips ?? raw.field.requiredChips;
  return {
    chipsCollected: Math.min(raw.chips, required),
    chipsTotal: required,
    moves: raw.steps,
    keys: {
      r: raw.keys[1],
      b: raw.keys[0],
      g: raw.keys[2],
      y: raw.keys[3],
    },
    boots: {
      flippers: raw.boots.flippers,
      fire: raw.boots.fireBoots,
      suction: raw.boots.suctionBoots,
      ice: raw.boots.iceSkates,
    },
    time: raw.time,
    timeLimit: raw.field.timeLimit,
    timeLeftMs: raw.field.timeLimit > 0
      ? Math.max(0, raw.field.timeLimit * 1000 - raw.time * 1000 / TICKS_PER_SECOND)
      : null,
  };
}

function elapsedMs() {
  return engine && engine.state ? engine.state.time * 1000 / TICKS_PER_SECOND : 0;
}

function randomSeed() {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const words = new Uint32Array(2);
    crypto.getRandomValues(words);
    return [words[0], words[1]];
  }
  return [Math.floor(Math.random() * 0x100000000), Math.floor(Math.random() * 0x100000000)];
}

function startRunTracking() {
  runRecorder = createRunRecorder({ seedHi: attemptSeed[0], seedLo: attemptSeed[1] });
  lastSavedTick = 0;
  pendingSave = null;
  pendingEntry = null;
  activeSaveId = null;
  // Previous saved states stay in the list; this attempt starts a new entry on its first save.
}

function suspendRunTracking() {
  runRecorder = null;
  lastSavedTick = 0;
  activeSaveId = null;
  pendingEntry = null;
  pendingSave = null;
}

function saveCurrentRun({ announce = false, checkpoint = false } = {}) {
  if (!runRecorder || !engine || !engine.state || !definition) {
    if (announce) ui?.toast('NO ACTIVE RUN TO SAVE', 'warn', 1600);
    return false;
  }
  if (runRecorder.ticks > MAX_SAVE_TICKS) {
    if (announce) ui?.toast('RUN TOO LONG TO SAVE', 'error', 2200);
    return false;
  }
  const snapshot = runRecorder.snapshot({ levelIndex, state: engine.state });
  const normalized = normalizeSave(snapshot);
  if (!normalized) {
    if (announce) ui?.toast('SAVE UNAVAILABLE', 'error', 2200);
    return false;
  }

  // Autosave, pause and page-hide refresh this attempt's rolling entry in place.
  // Manual saves (K / HUD button) append an immutable checkpoint and leave the
  // rolling entry untouched, so earlier moments stay selectable.
  let entry = null;
  if (checkpoint) {
    entry = addSavedState(normalized, undefined, { auto: false });
  } else if (activeSaveId) {
    entry = updateSavedState(activeSaveId, normalized);
    if (!entry) entry = addSavedState(normalized, undefined, { auto: true });
  } else {
    entry = addSavedState(normalized, undefined, { auto: true });
  }

  if (entry) {
    if (!checkpoint) activeSaveId = entry.id;
    pendingEntry = entry;
    pendingSave = entry.save;
  }
  lastSavedTick = runRecorder.ticks;
  if (entry) {
    if (announce) ui?.toast(`RUN SAVED · ${engine.state.steps} MOVES`, 'good', 1800);
    return true;
  }
  if (announce) ui?.toast('SAVE UNAVAILABLE', 'error', 2200);
  return false;
}

function persistActiveRun() {
  if (runRecorder && (mode === 'playing' || mode === 'paused')) saveCurrentRun();
}

function refreshSavedStates() {
  savedStates = loadSavedStates().filter(({ save }) => (
    save.levelIndex >= 0 && save.levelIndex < LEVEL_COUNT && save.levelIndex <= progress.unlocked
  ));
  pendingEntry = savedStates[0] || null;
  pendingSave = pendingEntry ? pendingEntry.save : null;
  return savedStates;
}

function resumeSavedRun(entryId = null) {
  if (mode !== 'title') return;
  const states = refreshSavedStates();
  const entry = entryId ? states.find((item) => item.id === entryId) : pendingEntry;
  if (!entry) {
    if (entryId) {
      ui.showTitle(progress, { focus: false, savedRun: pendingSave, savedStates: states });
      ui.toast('SAVED STATE NOT FOUND', 'warn', 2400);
    }
    return;
  }

  const save = entry.save;
  const index = save.levelIndex;
  if (index < 0 || index >= LEVEL_COUNT || index > progress.unlocked) {
    removeSavedState(entry.id);
    const remaining = refreshSavedStates();
    ui.showTitle(progress, { focus: true, savedRun: pendingSave, savedStates: remaining });
    ui.toast('SAVED STATE LOCKED — START A FRESH RUN', 'warn', 2600);
    return;
  }

  try {
    const def = LEVELS[index];
    const raw = restoreSavedRun(engine, def, save);
    levelIndex = index;
    definition = def;
    attemptSeed = [save.seedHi, save.seedLo];
    runRecorder = createRunRecorder({
      seedHi: save.seedHi,
      seedLo: save.seedLo,
      runs: save.runs,
    });
    lastSavedTick = save.ticks;
    // Resumed autosave entries keep rolling; checkpoints are immutable and get
    // a fresh rolling entry on the next autosave/pause.
    activeSaveId = entry.auto ? entry.id : null;
    pendingEntry = entry;
    pendingSave = save;
    clearInputs();
    waitUntil = 0;
    accumulator = 0;
    lastFrame = performance.now();
    world.setPaused(false);
    world.loadNativeLevel(raw, def, { attract: false });
    mode = 'playing';
    ui.hideAllOverlays();
    ui.setChromeVisible(true);
    ui.showHud(index, def, uiState(raw));
    audio.levelStart();
    ui.toast(`RUN RESUMED · ${raw.steps} MOVES`, 'good', 2000);
  } catch (error) {
    suspendRunTracking();
    clearInputs();
    accumulator = 0;
    mode = 'title';
    world.setPaused(false);
    loadAttractLevel();
    ui.setChromeVisible(false);
    removeSavedState(entry.id);
    const remaining = refreshSavedStates();
    ui.showTitle(progress, { focus: true, savedRun: pendingSave, savedStates: remaining });
    ui.toast(`SAVED STATE UNREADABLE — ${error.message}`, 'error', 3200);
  }
}

function clearInputs() {
  inputHeld.clear();
  inputPulse.clear();
  timeBonusPending = 0;
}

function inputMask() {
  let mask = 0;
  const add = (dir) => {
    if (dir === 'up') mask |= INPUT.UP;
    else if (dir === 'left') mask |= INPUT.LEFT;
    else if (dir === 'down') mask |= INPUT.DOWN;
    else if (dir === 'right') mask |= INPUT.RIGHT;
  };
  for (const dir of inputHeld) add(dir);
  for (const dir of inputPulse) add(dir);
  return mask;
}

function playHookSound(name) {
  if (name === 'PlayerStep') {
    audio.step();
    return;
  }
  if (name === 'MonsterStep') {
    audio.glitchMove();
    return;
  }
  const action = SOUND_ACTIONS[name];
  if (!action) return;
  switch (action) {
    case 'bump': audio.bump(); break;
    case 'door': audio.door(); break;
    case 'select': audio.select(); break;
    case 'push': audio.push(); break;
    case 'bomb': audio.sink('fire'); break;
    case 'wade': audio.wade(); break;
    case 'step': audio.step(); break;
    case 'scorch': audio.scorch(); break;
    case 'teleportOut': audio.teleportOut(); break;
    case 'glitchMove': audio.glitchMove(); break;
    case 'uiClick': audio.uiClick(); break;
    default: break;
  }
}

function pickupSound(item) {
  const name = String(item || '');
  if (name.includes('Chip')) audio.chip();
  else if (name.includes('Key')) audio.key();
  else if (BOOT_KEYS[name]) audio.boot(BOOT_KEYS[name]);
}

function handleAudioAndMetaEvents(events) {
  if (!events || !events.length || !engine) return;
  const playerId = engine.state.playerId;
  for (const event of events) {
    switch (event.type) {
      case 'ItemPickup':
        pickupSound(event.item);
        break;
      case 'EntityTeleport':
        if (event.entity === playerId) audio.teleportArrive();
        break;
      default:
        break;
    }
  }
}

function finishWin() {
  if (mode !== 'playing') return;
  timeBonusPending = 0;
  suspendRunTracking();
  const raw = engine.state;
  const state = uiState(raw);
  const result = recordCompletion(progress, levelIndex, {
    moves: state.moves,
    timeMs: elapsedMs(),
    timeLimitSec: state.timeLimit,
  });
  saveProgress(progress);
  mode = 'win';
  world.setPaused(true);
  audio.win();
  world.nativeWinEffect(raw);
  ui.setChromeVisible(false);
  ui.showWin({
    levelIndex,
    definition,
    state,
    result,
    elapsedMs: elapsedMs(),
    isFinal: levelIndex === LEVEL_COUNT - 1,
  });
}

function finishDeath(reason) {
  if (mode !== 'playing') return;
  // Keep the input recorder alive so the fatal step can be undone from the
  // death screen; failed runs are never autosaved or saved on exit.
  timeBonusPending = 0;
  const raw = engine.state;
  const state = uiState(raw);
  const cause = CAUSE_BY_REASON[reason] || 'glitch';
  mode = 'death';
  world.setPaused(true);
  audio.death(cause);
  world.nativeDeathEffect(raw, cause);
  ui.setChromeVisible(false);
  ui.showDeath({ cause, reason }, {
    moves: state.moves,
    chipsCollected: state.chipsCollected,
    chipsTotal: state.chipsTotal,
    elapsedMs: elapsedMs(),
  });
}

function runTick(mask) {
  const result = engine.tick(mask);
  const raw = result.state;
  const events = result.events || [];
  if (runRecorder) runRecorder.record(mask);
  world.handleNativeEvents(events, raw);
  handleAudioAndMetaEvents(events);

  const gameOver = events.find((event) => event.type === 'GameOver');
  if (gameOver) {
    if (gameOver.reason === 'LevelComplete') finishWin();
    else finishDeath(gameOver.reason);
    return;
  }
  if (mode === 'playing') {
    ui.updateHud(uiState(raw));
    if (runRecorder && runRecorder.ticks - lastSavedTick >= AUTOSAVE_INTERVAL_TICKS) saveCurrentRun();
  }
}

function loadAttempt(index) {
  levelIndex = index;
  definition = LEVELS[index];
  const [seedHi, seedLo] = randomSeed();
  attemptSeed = [seedHi, seedLo];
  engine.loadLevel(definition.dto, seedHi, seedLo);
  clearInputs();
  waitUntil = 0;
  accumulator = 0;
  world.setPaused(false);
  world.loadNativeLevel(engine.state, definition, { attract: false });
}

function enterLevel(index) {
  if (index < 0 || index >= LEVEL_COUNT) return;
  if (index > progress.unlocked) return;
  clearInputs();
  levelIndex = index;
  definition = LEVELS[index];
  const [seedHi, seedLo] = randomSeed();
  attemptSeed = [seedHi, seedLo];
  engine.loadLevel(definition.dto, seedHi, seedLo);
  waitUntil = 0;
  accumulator = 0;
  world.setPaused(false);
  world.loadNativeLevel(engine.state, definition, { attract: false });
  mode = 'intro';
  ui.setChromeVisible(false);
  ui.showIntro(index, definition, definition.requiredChips);
}

function startAttempt() {
  if (mode !== 'intro') return;
  startRunTracking();
  mode = 'playing';
  accumulator = 0;
  lastFrame = performance.now();
  clearInputs();
  waitUntil = 0;
  ui.hideIntro();
  ui.setChromeVisible(true);
  ui.showHud(levelIndex, definition, uiState(engine.state));
  audio.levelStart();
}

function retryAttempt() {
  if (!definition || mode === 'title' || mode === 'loading' || mode === 'fatal') return;
  ui.hideAllOverlays();
  loadAttempt(levelIndex);
  startRunTracking();
  mode = 'playing';
  lastFrame = performance.now();
  ui.setChromeVisible(true);
  ui.showHud(levelIndex, definition, uiState(engine.state));
  audio.levelStart();
}

function pauseGame() {
  if (mode !== 'playing') return;
  mode = 'paused';
  clearInputs();
  accumulator = 0;
  world.setPaused(true);
  audio.pause();
  ui.setChromeVisible(false);
  ui.showPause(levelIndex, definition, uiState(engine.state));
  saveCurrentRun();
}

function resumeGame() {
  if (mode !== 'paused') return;
  mode = 'playing';
  ui.hidePause();
  ui.setChromeVisible(true);
  world.setPaused(false);
  clearInputs();
  accumulator = 0;
  lastFrame = performance.now();
}

function loadAttractLevel() {
  const def = LEVELS[0];
  engine.loadLevel(def.dto, 0x12345678, 0x9abcdef0);
  world.setPaused(false);
  world.loadNativeLevel(engine.state, def, { attract: true });
  accumulator = 0;
}

function backToTitle({ focus = true } = {}) {
  if (runRecorder && (mode === 'playing' || mode === 'paused')) saveCurrentRun();
  suspendRunTracking();
  clearInputs();
  mode = 'title';
  accumulator = 0;
  world.setPaused(false);
  loadAttractLevel();
  const states = refreshSavedStates();
  ui.setChromeVisible(false);
  ui.showTitle(progress, { focus, savedRun: pendingSave, savedStates: states });
}

function nextSector() {
  if (levelIndex < LEVEL_COUNT - 1) enterLevel(levelIndex + 1);
  else backToTitle({ focus: true });
}

function waitBeat() {
  if (mode !== 'playing') return;
  waitUntil = performance.now() + WAIT_BEAT_MS;
  inputPulse.clear();
  audio.wait();
}

function undoStep() {
  if (!engine || !engine.state || !definition || !runRecorder) {
    if (mode === 'playing') ui?.toast('NOTHING TO UNDO', 'info', 1600);
    return false;
  }
  if (mode !== 'playing' && mode !== 'paused' && mode !== 'death') return false;

  const actionTick = findLastActionTick(runRecorder.runs);
  if (actionTick < 0) {
    ui?.toast('NOTHING TO UNDO', 'info', 1600);
    return false;
  }

  try {
    const runs = truncateInputRuns(runRecorder.runs, actionTick);
    const raw = replayInputRuns(engine, definition, {
      seedHi: attemptSeed[0],
      seedLo: attemptSeed[1],
      runs,
    });
    runRecorder = createRunRecorder({ seedHi: attemptSeed[0], seedLo: attemptSeed[1], runs });
    lastSavedTick = Math.min(lastSavedTick, runRecorder.ticks);
    clearInputs();
    waitUntil = 0;
    accumulator = 0;
    lastFrame = performance.now();
    world.setPaused(false);
    world.loadNativeLevel(raw, definition, { attract: false });
    mode = 'playing';
    ui.hideAllOverlays();
    ui.setChromeVisible(true);
    ui.showHud(levelIndex, definition, uiState(raw));
    audio.uiClick();
    ui.toast(`UNDONE · ${raw.steps} MOVES`, 'info', 1600);
    return true;
  } catch (error) {
    ui?.toast(`UNDO FAILED — ${error.message}`, 'error', 2600);
    return false;
  }
}

function addTimeBonus() {
  if (mode !== 'playing' || !engine?.state) return;
  const raw = engine.state;
  const limitSec = raw.field?.timeLimit ?? 0;
  if (!(limitSec > 0)) {
    ui?.toast('NO TIME LIMIT TO EXTEND', 'info', 1600);
    return;
  }
  timeBonusPending += 1;
  const leftMs = Math.max(0, limitSec * 1000 - raw.time * 1000 / TICKS_PER_SECOND);
  ui?.toast(`TIME +30s · ${formatTime(leftMs + timeBonusPending * 30000)} LEFT`, 'good', 1800);
}

function toggleMute() {
  const muted = audio.toggleMuted();
  progress.muted = muted;
  saveProgress(progress);
  ui.setMuteUI(muted);
}

function toggleFollowView() {
  if (!world || !ui) return;
  const enabled = !progress.followView;
  progress.followView = enabled;
  saveProgress(progress);
  world.setFollowMode(enabled);
  ui.setFollowUI(enabled);
  if (mode === 'playing' || mode === 'paused') {
    ui.toast(enabled ? 'AUTO VIEW ON · FOLLOWING CHIP' : 'AUTO VIEW OFF · FULL BOARD', enabled ? 'good' : 'info', 1800);
  } else {
    ui.toast(enabled ? 'AUTO VIEW ON' : 'AUTO VIEW OFF', 'info', 1600);
  }
}

function adjustZoom(direction, { announce = true } = {}) {
  if (!world) return false;
  const factor = direction === 'in' ? 1 / ZOOM_STEP : ZOOM_STEP;
  if (!world.zoomScale(factor)) return false;
  if (announce && ui) {
    const status = world.zoomStatus?.();
    const label = status?.mode === 'follow' ? 'FOLLOW ZOOM' : status?.mode === 'top' ? 'TOP-DOWN ZOOM' : 'CAMERA ZOOM';
    if (status) ui.toast(`${label} ${status.percent}%`, 'info', 1200);
  }
  return true;
}

function toggleTopView() {
  if (!world || !ui) return;
  const enabled = !progress.topView;
  progress.topView = enabled;
  saveProgress(progress);
  world.setTopDown(enabled);
  ui.setTopUI(enabled);
  if (mode === 'playing' || mode === 'paused') {
    ui.toast(enabled ? 'TOP-DOWN VIEW ON · 2D GRID' : 'TOP-DOWN VIEW OFF', enabled ? 'good' : 'info', 1800);
  } else {
    ui.toast(enabled ? 'TOP-DOWN VIEW ON' : 'TOP-DOWN VIEW OFF', 'info', 1600);
  }
}

function gameFrame(now) {
  requestAnimationFrame(gameFrame);
  if (!world || !engine || !engine.state) return;
  const dt = Math.min(Math.max(0, now - lastFrame), 250);
  lastFrame = now;

  if (mode === 'playing') {
    accumulator += dt;
    let ticks = 0;
    while (accumulator >= TICK_MS && ticks < MAX_TICKS_PER_FRAME && mode === 'playing') {
      accumulator -= TICK_MS;
      const suppressed = now < waitUntil;
      let mask = suppressed ? 0 : inputMask();
      if (!suppressed && timeBonusPending > 0) {
        mask |= INPUT.TIME_BONUS;
        timeBonusPending -= 1;
      }
      inputPulse.clear();
      runTick(mask);
      ticks++;
    }
    if (accumulator > TICK_MS * 4) accumulator = 0;
  } else {
    accumulator = 0;
  }

  const alpha = mode === 'playing' ? Math.min(1, accumulator / TICK_MS) : 0;
  world.syncNative(engine.state, alpha);
}

function handleKeyDown(event) {
  const targetTag = event.target?.tagName;
  if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') return;

  const key = event.key;
  const undoKey = key?.toLowerCase() === 'z' || event.code === 'KeyZ';
  const undoMode = mode === 'playing' || mode === 'paused' || mode === 'death';
  if (undoKey && undoMode && !event.altKey && !event.shiftKey && !event.repeat) {
    event.preventDefault();
    unlockAudio();
    undoStep();
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  unlockAudio();
  const dir = DIR_KEYS[event.code] || DIR_KEYS[event.key];
  const space = key === ' ' || event.code === 'Space';
  const enter = key === 'Enter';
  const escape = key === 'Escape' || key === 'Esc';
  const active = document.activeElement;
  const focusedButton = active && (active.tagName === 'BUTTON' || active.tagName === 'A');

  if (mode === 'playing') {
    if (dir) {
      event.preventDefault();
      inputHeld.add(dir);
      if (!event.repeat) inputPulse.add(dir);
      return;
    }
    if (space) {
      event.preventDefault();
      waitBeat();
      return;
    }
    if (key === 't' || key === 'T' || key === '+' || key === '=') {
      event.preventDefault();
      if (!event.repeat) addTimeBonus();
      return;
    }
    if (event.code === 'BracketLeft' || key === '[' || event.code === 'BracketRight' || key === ']') {
      event.preventDefault();
      adjustZoom(key === ']' || event.code === 'BracketRight' ? 'in' : 'out', { announce: !event.repeat });
      return;
    }
    if (escape) {
      event.preventDefault();
      pauseGame();
      return;
    }
    if (key === 'r' || key === 'R') {
      event.preventDefault();
      retryAttempt();
      return;
    }
    if (key === 'v' || key === 'V') {
      event.preventDefault();
      world.resetView();
      ui.toast('CAMERA RECENTERED', 'info', 1600);
      return;
    }
    if (key === 'f' || key === 'F') {
      event.preventDefault();
      toggleFollowView();
      return;
    }
    if (key === 'o' || key === 'O') {
      event.preventDefault();
      toggleTopView();
      return;
    }
    if (key === 'k' || key === 'K') {
      event.preventDefault();
      saveCurrentRun({ announce: true, checkpoint: true });
      return;
    }
    if (key === 'm' || key === 'M') {
      event.preventDefault();
      toggleMute();
      return;
    }
    return;
  }

  if (focusedButton && (enter || space)) return;

  if (mode === 'paused') {
    if (escape || enter || space) {
      event.preventDefault();
      resumeGame();
    } else if (key === 'r' || key === 'R') {
      event.preventDefault();
      retryAttempt();
    } else if (key === 'k' || key === 'K') {
      event.preventDefault();
      saveCurrentRun({ announce: true, checkpoint: true });
    } else if (key === 'f' || key === 'F') {
      event.preventDefault();
      toggleFollowView();
    } else if (key === 'o' || key === 'O') {
      event.preventDefault();
      toggleTopView();
    } else if (event.code === 'BracketLeft' || key === '[' || event.code === 'BracketRight' || key === ']') {
      event.preventDefault();
      adjustZoom(key === ']' || event.code === 'BracketRight' ? 'in' : 'out', { announce: !event.repeat });
    } else if (key === 'm' || key === 'M') {
      event.preventDefault();
      toggleMute();
    }
    return;
  }

  if (mode === 'title') {
    if (enter || space) {
      event.preventDefault();
      if (pendingSave) resumeSavedRun();
      else enterLevel(progress.unlocked);
    } else if (key === 'n' || key === 'N') {
      event.preventDefault();
      enterLevel(progress.unlocked);
    } else if (key === 'f' || key === 'F') {
      event.preventDefault();
      toggleFollowView();
    } else if (key === 'o' || key === 'O') {
      event.preventDefault();
      toggleTopView();
    } else if (key === 'm' || key === 'M') {
      toggleMute();
    }
    return;
  }

  if (mode === 'intro') {
    if (enter || space) {
      event.preventDefault();
      startAttempt();
    } else if (escape) {
      event.preventDefault();
      backToTitle({ focus: true });
    } else if (key === 'f' || key === 'F') {
      event.preventDefault();
      toggleFollowView();
    } else if (key === 'o' || key === 'O') {
      event.preventDefault();
      toggleTopView();
    }
    return;
  }

  if (mode === 'death') {
    if (enter || space) {
      event.preventDefault();
      retryAttempt();
    } else if (escape) {
      event.preventDefault();
      backToTitle({ focus: true });
    }
    return;
  }

  if (mode === 'win') {
    if (enter || space) {
      event.preventDefault();
      nextSector();
    } else if (escape) {
      event.preventDefault();
      backToTitle({ focus: true });
    }
  }
}

function handleKeyUp(event) {
  const dir = DIR_KEYS[event.code] || DIR_KEYS[event.key];
  if (dir) inputHeld.delete(dir);
}

function boot() {
  const callbacks = {
    onUiSound(kind) {
      unlockAudio();
      if (kind === 'select') audio.select();
      else audio.uiClick();
    },
    onEnterGrid() {
      if (pendingEntry) resumeSavedRun(pendingEntry.id);
      else enterLevel(progress.unlocked);
    },
    onResumeLast() {
      if (pendingEntry) resumeSavedRun(pendingEntry.id);
      else enterLevel(progress.unlocked);
    },
    onSavedSelect(id) { resumeSavedRun(id); },
    onNewRun() { enterLevel(progress.unlocked); },
    onCardSelect(index) { enterLevel(index); },
    onIntroGo() { startAttempt(); },
    onIntroBack() { backToTitle({ focus: true }); },
    onHudRetry() { retryAttempt(); },
    onHudView() { world.resetView(); ui.toast('CAMERA RECENTERED', 'info', 1600); },
    onHudFollow() { toggleFollowView(); },
    onHudTop() { toggleTopView(); },
    onHudSound() { toggleMute(); },
    onHudSave() { saveCurrentRun({ announce: true, checkpoint: true }); },
    onHudMenu() { pauseGame(); },
    onDeathUndo() { undoStep(); },
    onDeathRetry() { retryAttempt(); },
    onDeathMenu() { backToTitle({ focus: true }); },
    onWinNext() { nextSector(); },
    onWinReplay() { retryAttempt(); },
    onWinDeck() { backToTitle({ focus: true }); },
    onPauseResume() { resumeGame(); },
    onPauseUndo() { undoStep(); },
    onPauseRetry() { retryAttempt(); },
    onPauseFollow() { toggleFollowView(); },
    onPauseTop() { toggleTopView(); },
    onPauseSound() { toggleMute(); },
    onPauseDeck() { backToTitle({ focus: true }); },
    onTouchMove(dir) {
      if (mode === 'playing') {
        inputPulse.add(dir);
        waitUntil = 0;
      }
    },
    onTouchWait() { waitBeat(); },
  };

  ui = new GameUI(callbacks);
  ui.setMuteUI(audio.muted);

  world = new World(stageEl, { reduceMotion });
  world.setFollowMode(Boolean(progress.followView));
  ui.setFollowUI(Boolean(progress.followView));
  world.setTopDown(Boolean(progress.topView));
  ui.setTopUI(Boolean(progress.topView));
  world.setSoundHook((name) => {
    unlockAudio();
    playHookSound(name);
  });
  if (import.meta.env.DEV) {
    window.__chipspace = {
      get world() { return world; },
      get engine() { return engine; },
      get mode() { return mode; },
      get progress() { return progress; },
    };
  }

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('pagehide', persistActiveRun);
  window.addEventListener('beforeunload', persistActiveRun);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persistActiveRun();
  });

  ChipEngine.load(`${import.meta.env.BASE_URL}chipcore.wasm`)
    .then((loaded) => {
      engine = loaded;
      loadAttractLevel();
      const states = refreshSavedStates();
      mode = 'title';
      lastFrame = performance.now();
      ui.showTitle(progress, { focus: false, savedRun: pendingSave, savedStates: states });
      requestAnimationFrame(gameFrame);
    })
    .catch((error) => {
      mode = 'fatal';
      ui.showFatal(`Could not initialise the simulation core. ${error.message}`);
    });
}

try {
  boot();
} catch (error) {
  const fallback = document.getElementById('fatal-error');
  if (fallback) {
    fallback.hidden = false;
    const message = document.getElementById('fatal-message');
    if (message) message.textContent = `Startup failed. ${error.message}`;
  }
}
