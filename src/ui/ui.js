import { LEVELS, LEVEL_COUNT } from '../game/levels.js';
import { sectorNumber } from '../game/progress.js';

const KEY_META = {
  r: { label: 'RED', code: 'R', tone: '#ff5f6d' },
  b: { label: 'BLUE', code: 'B', tone: '#4aa8ff' },
  y: { label: 'YELLOW', code: 'Y', tone: '#ffd34e' },
  g: { label: 'GREEN', code: 'G', tone: '#4bff9e' },
};

const BOOT_META = {
  flippers: { label: 'FLIPPERS', code: 'FLIP', tone: '#4fe8ff' },
  fire: { label: 'FIRE BOOTS', code: 'FIRE', tone: '#ff7a3d' },
  ice: { label: 'ICE SKATES', code: 'ICE', tone: '#b6f1ff' },
  suction: { label: 'SUCTION BOOTS', code: 'SUCT', tone: '#c084ff' },
};

const DEATH_COPY = {
  water: {
    title: 'DROWNED IN LIQUID DATA',
    chip: 'CAUSE // LIQUID DATA',
    message: 'The tide shorted your suit. Find flippers, or sink a block into the water to leave solid floor behind.',
    tone: 'water',
  },
  fire: {
    title: 'BURNED BY THERMAL SURGE',
    chip: 'CAUSE // THERMAL SURGE',
    message: 'Flame fried your circuits. Fire boots turn the blaze into a path — or a block can smother it into floor.',
    tone: 'fire',
  },
  glitch: {
    title: 'RUN TERMINATED',
    chip: 'CAUSE // TILE HAZARD',
    message: 'A hazard ended the run. Study the patrol rhythm, then use Space to wait a beat before crossing.',
    tone: 'glitch',
  },
  Bombed: {
    title: 'CAUGHT IN THE BLAST',
    chip: 'CAUSE // EXPLODING BOMB',
    message: 'The fuse ran out while you were on the tile. Bombs detonate on contact — leave the blast radius before stepping off.',
    tone: 'glitch',
  },
  Collided: {
    title: 'COLLISION WITH A BLOCK',
    chip: 'CAUSE // MOVING BLOCK',
    message: 'A sliding block struck you. Blocks keep moving until they hit a wall or hazard — never stand in their lane.',
    tone: 'glitch',
  },
  Eaten: {
    title: 'CAUGHT BY A CREATURE',
    chip: 'CAUSE // MONSTER CONTACT',
    message: 'A monster crossed your tile. Watch its patrol rhythm; Chip can outrun most creatures if you keep moving.',
    tone: 'glitch',
  },
  TimeOut: {
    title: 'OUT OF TIME',
    chip: 'CAUSE // CLOCK EXPIRED',
    message: 'The level timer reached zero. Plan a shorter route or restart with R to beat the limit.',
    tone: 'glitch',
  },
  NotOkay: {
    title: 'SIGNAL LOST',
    chip: 'CAUSE // PLAYER MISSING',
    message: 'Chip is no longer on the board. Restart the level with R.',
    tone: 'glitch',
  },
};

const passwordLabel = (level) => level.password || '----';
const timeLabel = (level) => (level.timeLimit > 0 ? `${level.timeLimit}s` : 'NONE');

export function formatTime(ms, tenths = false) {
  const safe = Math.max(0, Number.isFinite(ms) ? ms : 0);
  const totalSeconds = safe / 1000;
  if (tenths) {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds - mins * 60;
    const secStr = secs.toFixed(1).padStart(4, '0');
    return `${mins}:${secStr}`;
  }
  const totalWhole = Math.floor(totalSeconds);
  const mins = Math.floor(totalWhole / 60);
  const secs = totalWhole % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function savedStamp(savedAt, prefix = 'SAVED') {
  if (!Number.isFinite(savedAt) || savedAt <= 0) return `${prefix} —`;
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return `${prefix} —`;
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${prefix} ${hours}:${minutes}`;
}

function el(id) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing UI element #${id}`);
  return node;
}

function makeIcon(symbolId) {
  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svgNs, 'use');
  use.setAttribute('href', `#${symbolId}`);
  svg.appendChild(use);
  return svg;
}

function span(className, text = '') {
  const node = document.createElement('span');
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

export class GameUI {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.muted = false;
    this.followEnabled = false;
    this.topEnabled = false;

    this.titleScreen = el('title-screen');
    this.introScreen = el('intro-screen');
    this.deathScreen = el('death-screen');
    this.winScreen = el('win-screen');
    this.pauseScreen = el('pause-screen');
    this.fatalError = el('fatal-error');

    this.hud = el('hud');
    this.controlsHelp = el('controls-help');
    this.actionBar = el('action-bar');
    this.touchPad = el('touch-pad');
    this.chromeNodes = [this.hud, this.controlsHelp, this.actionBar, this.touchPad];

    this.toastContainer = el('toast-container');
    this.sectorList = el('sector-list');
    this.saveList = el('save-list');
    this.saveEmpty = el('save-empty');
    this.saveDeckSub = el('save-deck-sub');
    this.btnResumeLast = el('btn-resume-last');

    this.hudSectorId = el('hud-sector-id');
    this.hudSectorName = el('hud-sector-name');
    this.hudSectorTagline = el('hud-sector-tagline');
    this.hudDiff = el('hud-diff');
    this.hudChips = el('hud-chips');
    this.hudChipPips = el('hud-chip-pips');
    this.hudMoves = el('hud-moves');
    this.hudPar = el('hud-par');

    this.keyPills = {};
    this.bootPills = {};
    this._buildInventory();

    this.titleProgressCount = el('title-progress-count');
    this.titleProgressPips = el('title-progress-pips');
    this.titleProgressHint = el('title-progress-hint');
    this.btnEnterGrid = el('btn-enter-grid');
    this.btnEnterEyebrow = el('btn-enter-eyebrow');
    this.btnEnterSub = el('btn-enter-sub');
    this.btnNewRun = el('btn-new-run');
    this.btnNewRunSub = el('btn-new-run-sub');

    this.introEyebrow = el('intro-eyebrow');
    this.introName = el('intro-name');
    this.introTagline = el('intro-tagline');
    this.introDiff = el('intro-diff');
    this.introPar = el('intro-par');
    this.introChips = el('intro-chips');
    this.introHint = el('intro-hint');
    this.btnGo = el('btn-go');
    this.btnIntroBack = el('btn-intro-back');

    this.deathCauseChip = el('death-cause-chip');
    this.deathTitle = el('death-title');
    this.deathMessage = el('death-message');
    this.deathMoves = el('death-moves');
    this.deathChips = el('death-chips');
    this.deathTime = el('death-time');
    this.btnDeathUndo = el('btn-death-undo');
    this.btnDeathRetry = el('btn-death-retry');
    this.btnDeathMenu = el('btn-death-menu');

    this.winEyebrow = el('win-eyebrow');
    this.winBadge = el('win-badge');
    this.winTitle = el('win-title');
    this.winMessage = el('win-message');
    this.winMoves = el('win-moves');
    this.winPar = el('win-par');
    this.winTime = el('win-time');
    this.winChips = el('win-chips');
    this.winBest = el('win-best');
    this.winBestTime = el('win-best-time');
    this.winUnlock = el('win-unlock');
    this.btnWinNext = el('btn-win-next');
    this.btnWinReplay = el('btn-win-replay');
    this.btnWinDeck = el('btn-win-deck');

    this.pauseSector = el('pause-sector');
    this.pauseMessage = el('pause-message');
    this.btnPauseResume = el('btn-pause-resume');
    this.btnPauseUndo = el('btn-pause-undo');
    this.btnPauseRetry = el('btn-pause-retry');
    this.btnPauseFollow = el('btn-pause-follow');
    this.btnPauseTop = el('btn-pause-top');
    this.btnPauseSound = el('btn-pause-sound');
    this.btnPauseDeck = el('btn-pause-deck');

    this.btnHudRetry = el('btn-retry-hud');
    this.btnHudView = el('btn-view-hud');
    this.btnHudFollow = el('btn-follow-hud');
    this.btnHudTop = el('btn-top-hud');
    this.btnHudSound = el('btn-sound-hud');
    this.btnHudSave = el('btn-save-hud');
    this.btnHudMenu = el('btn-menu-hud');
    this.soundIconUse = el('sound-icon-use');
    this.soundBtnLabel = el('sound-btn-label');

    this.fatalMessage = el('fatal-message');
    this._activeToasts = [];

    this._bindButtons();
    this._bindTouch();
    this.setMuteUI(false);
    this.setFollowUI(false);
    this.setTopUI(false);
  }

  _buildInventory() {
    const keysHost = el('hud-keys');
    const bootsHost = el('hud-boots');
    for (const [key, meta] of Object.entries(KEY_META)) {
      const pill = document.createElement('span');
      pill.className = 'inv-pill inv-pill--key';
      pill.style.setProperty('--tone', meta.tone);
      pill.dataset.key = key;
      pill.append(span('inv-pill__dot'), span('inv-pill__code', meta.code), span('inv-pill__count'));
      pill.title = `${meta.label} key`;
      keysHost.appendChild(pill);
      this.keyPills[key] = pill;
    }
    for (const [boot, meta] of Object.entries(BOOT_META)) {
      const pill = document.createElement('span');
      pill.className = 'inv-pill inv-pill--boot';
      pill.style.setProperty('--tone', meta.tone);
      pill.dataset.boot = boot;
      pill.append(span('inv-pill__dot'), span('inv-pill__code', meta.code));
      pill.title = meta.label;
      bootsHost.appendChild(pill);
      this.bootPills[boot] = pill;
    }
  }

  _sound(kind = 'click') {
    this.callbacks.onUiSound?.(kind);
  }

  _bindButtons() {
    const bind = (node, callback, kind = 'click') => {
      node.addEventListener('click', (event) => {
        event.preventDefault();
        this._sound(kind);
        callback?.();
      });
    };
    bind(this.btnEnterGrid, () => this.callbacks.onEnterGrid?.(), 'select');
    bind(this.btnResumeLast, () => this.callbacks.onResumeLast?.(), 'select');
    bind(this.btnNewRun, () => this.callbacks.onNewRun?.(), 'select');
    bind(this.btnGo, () => this.callbacks.onIntroGo?.(), 'select');
    bind(this.btnIntroBack, () => this.callbacks.onIntroBack?.());
    bind(this.btnDeathUndo, () => this.callbacks.onDeathUndo?.());
    bind(this.btnDeathRetry, () => this.callbacks.onDeathRetry?.(), 'select');
    bind(this.btnDeathMenu, () => this.callbacks.onDeathMenu?.());
    bind(this.btnWinNext, () => this.callbacks.onWinNext?.(), 'select');
    bind(this.btnWinReplay, () => this.callbacks.onWinReplay?.(), 'select');
    bind(this.btnWinDeck, () => this.callbacks.onWinDeck?.());
    bind(this.btnPauseResume, () => this.callbacks.onPauseResume?.(), 'select');
    bind(this.btnPauseUndo, () => this.callbacks.onPauseUndo?.());
    bind(this.btnPauseRetry, () => this.callbacks.onPauseRetry?.(), 'select');
    bind(this.btnPauseFollow, () => this.callbacks.onPauseFollow?.());
    bind(this.btnPauseTop, () => this.callbacks.onPauseTop?.());
    bind(this.btnPauseSound, () => this.callbacks.onPauseSound?.());
    bind(this.btnPauseDeck, () => this.callbacks.onPauseDeck?.());
    bind(this.btnHudRetry, () => this.callbacks.onHudRetry?.(), 'select');
    bind(this.btnHudView, () => this.callbacks.onHudView?.());
    bind(this.btnHudFollow, () => this.callbacks.onHudFollow?.());
    bind(this.btnHudTop, () => this.callbacks.onHudTop?.());
    bind(this.btnHudSound, () => this.callbacks.onHudSound?.());
    bind(this.btnHudSave, () => this.callbacks.onHudSave?.());
    bind(this.btnHudMenu, () => this.callbacks.onHudMenu?.());
  }

  _bindTouch() {
    for (const button of this.touchPad.querySelectorAll('[data-move]')) {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        this._sound('click');
        const move = button.dataset.move;
        if (move === 'wait') this.callbacks.onTouchWait?.();
        else this.callbacks.onTouchMove?.(move);
      });
    }
  }

  /* ------------------------------ Chrome / overlays --------------------- */

  setChromeVisible(visible) {
    for (const node of this.chromeNodes) node.classList.toggle('is-hidden', !visible);
  }

  _hideOverlaysExcept(keep = null) {
    const overlays = [this.titleScreen, this.introScreen, this.deathScreen, this.winScreen, this.pauseScreen];
    for (const overlay of overlays) {
      overlay.hidden = overlay !== keep;
    }
  }

  hideAllOverlays() {
    this._hideOverlaysExcept(null);
  }

  hideIntro() {
    this.introScreen.hidden = true;
  }

  hideResults() {
    this.deathScreen.hidden = true;
    this.winScreen.hidden = true;
  }

  hidePause() {
    this.pauseScreen.hidden = true;
  }

  _focus(node) {
    if (!node) return;
    // Defer until the overlay is painted so focus styles and dialog semantics apply.
    requestAnimationFrame(() => {
      try { node.focus({ preventScroll: true }); } catch { node.focus(); }
    });
  }

  blurFocus() {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  }

  /* --------------------------------- Title ------------------------------- */

  renderTitle(progress, savedRun = null, savedStates = null) {
    const clearedCount = Object.keys(progress.completed).length;
    this.titleProgressCount.textContent = `${clearedCount} / ${LEVEL_COUNT} LEVELS CLEARED`;

    this.titleProgressPips.replaceChildren();
    for (let i = 0; i < LEVEL_COUNT; i++) {
      const pip = document.createElement('span');
      const id = sectorNumber(i);
      pip.className = 'progress-pip';
      if (progress.completed[id]) pip.classList.add('is-filled');
      else if (i <= progress.unlocked) pip.classList.add('is-open');
      this.titleProgressPips.appendChild(pip);
    }

    const frontier = Math.min(progress.unlocked, LEVEL_COUNT - 1);
    const frontierLevel = LEVELS[frontier];

    if (savedRun && savedRun.levelIndex >= 0 && savedRun.levelIndex < LEVEL_COUNT) {
      const savedLevel = LEVELS[savedRun.levelIndex];
      const savedId = sectorNumber(savedRun.levelIndex);
      const savedElapsedMs = savedRun.ticks * 1000 / 60;
      this.btnEnterEyebrow.textContent = `RESUME LAST SAVED · ${formatTime(savedElapsedMs, true)}`;
      this.btnEnterSub.textContent = `LEVEL ${savedId} · ${savedLevel.name} · ${savedRun.moves} MOVES`;
      this.btnEnterGrid.setAttribute(
        'aria-label',
        `Resume last saved state at level ${savedId}, ${savedLevel.name}, ${savedRun.moves} moves, ${formatTime(savedElapsedMs, true)} elapsed.`,
      );
      this.btnNewRun.hidden = false;
      this.btnNewRunSub.textContent = `FRESH ATTEMPT · LEVEL ${sectorNumber(frontier)} · ${frontierLevel.name}`;
      this.btnNewRun.setAttribute(
        'aria-label',
        `Start a fresh attempt at level ${sectorNumber(frontier)}, ${frontierLevel.name}.`,
      );
    } else {
      this.btnEnterEyebrow.textContent = 'ENTER LEVEL';
      this.btnEnterSub.textContent = `LEVEL ${sectorNumber(frontier)} · ${frontierLevel.name} · ${frontierLevel.password}`;
      this.btnEnterGrid.setAttribute('aria-label', `Enter level ${sectorNumber(frontier)}, ${frontierLevel.name}.`);
      this.btnNewRun.hidden = true;
      this.btnNewRunSub.textContent = 'FRESH ATTEMPT';
      this.btnNewRun.removeAttribute('aria-label');
    }

    if (clearedCount >= LEVEL_COUNT) {
      this.titleProgressHint.textContent = 'Every original level cleared. Replay any level below, or run the frontier again for a better time.';
    } else {
      const nextUnlock = Math.min(frontier + 1, LEVEL_COUNT - 1);
      if (progress.unlocked < LEVEL_COUNT - 1) {
        this.titleProgressHint.textContent = `Level ${sectorNumber(frontier)} is open. Level ${sectorNumber(nextUnlock)} unlocks when ${sectorNumber(frontier)} clears.`;
      } else {
        this.titleProgressHint.textContent = `Level ${sectorNumber(frontier)} is open. Clear it to finish all ${LEVEL_COUNT} levels.`;
      }
    }

    this.renderSavedStates(savedStates, savedRun, progress.unlocked);

    this.sectorList.replaceChildren();
    LEVELS.forEach((level, index) => {
      const id = sectorNumber(index);
      const locked = index > progress.unlocked;
      const record = progress.completed[id];
      const cleared = Boolean(record);
      const isFrontier = index === progress.unlocked && !cleared && !locked;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'sector-card';
      card.dataset.index = String(index);
      card.style.setProperty('--accent', level.accent);
      if (locked) card.classList.add('is-locked');
      if (cleared) card.classList.add('is-cleared');
      if (isFrontier) card.classList.add('is-frontier');
      card.disabled = locked;

      const status = locked ? 'LOCKED' : cleared ? 'CLEARED' : isFrontier ? 'NEXT UP' : 'OPEN';
      const meta = locked
        ? `CLEAR ${sectorNumber(index - 1)} TO UNLOCK`
        : cleared
          ? `BEST ${record.bestMoves ?? '—'} MOVES · BEST ${formatTime(record.bestTime ?? 0, true)}`
          : `${level.requiredChips} CHIPS · ${timeLabel(level)} LIMIT · PASS ${passwordLabel(level)}`;

      card.setAttribute(
        'aria-label',
        `Level ${id}, ${level.name}, password ${level.password || 'none'}, ${status.toLowerCase()}. ${meta}`,
      );
      const top = span('sector-card__top');
      const diff = span('sector-card__diff', passwordLabel(level));
      diff.setAttribute('aria-hidden', 'true');
      top.append(span('sector-card__num', id), diff);
      const name = span('sector-card__name', level.name);
      const metaNode = span('sector-card__meta', meta);
      const statusNode = span('sector-card__status');
      if (locked) {
        statusNode.append(makeIcon('i-lock'), document.createTextNode(' '), document.createTextNode(status));
      } else {
        statusNode.textContent = status;
      }
      card.append(top, name, metaNode, statusNode);

      if (!locked) {
        card.addEventListener('click', (event) => {
          event.preventDefault();
          this._sound('select');
          this.callbacks.onCardSelect?.(index);
        });
      }
      this.sectorList.appendChild(card);
    });
  }

  renderSavedStates(savedStates = [], savedRun = null, unlocked = LEVEL_COUNT - 1) {
    let entries = Array.isArray(savedStates) ? savedStates : [];
    if (entries.length === 0 && savedRun) entries = [{ id: null, save: savedRun }];
    entries = entries.filter((entry) => {
      const index = entry?.save?.levelIndex;
      return Number.isInteger(index) && index >= 0 && index < LEVEL_COUNT && index <= unlocked;
    });

    this.saveList.replaceChildren();
    this.saveEmpty.hidden = entries.length > 0;
    this.btnResumeLast.hidden = entries.length === 0;
    this.saveDeckSub.textContent = entries.length > 0
      ? `${entries.length} SAVED STATE${entries.length === 1 ? '' : 'S'} · ENTER RESUMES LAST`
      : 'AUTOSAVED IN-GRID · PRESS K FOR A CHECKPOINT';

    entries.forEach((entry, position) => {
      const save = entry.save;
      const level = LEVELS[save.levelIndex];
      const id = sectorNumber(save.levelIndex);
      const elapsedMs = save.ticks * 1000 / 60;
      const isLatest = position === 0;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'save-card';
      if (isLatest) card.classList.add('is-latest');
      if (entry.auto) card.classList.add('is-auto');
      if (entry.id) card.dataset.saveId = entry.id;
      card.style.setProperty('--accent', level.accent);
      card.setAttribute(
        'aria-label',
        `${isLatest ? 'Latest saved state' : 'Saved state'} at level ${id}, ${level.name}, ${save.chips} of ${level.requiredChips} chips, ${save.moves} moves, ${formatTime(elapsedMs, true)} elapsed. Resume this state.`,
      );

      const top = span('save-card__top');
      top.append(span('save-card__num', `LEVEL ${id}`));
      if (isLatest) top.append(span('save-card__latest', 'LATEST'));

      const name = span('save-card__name', level.name);
      const meta = span('save-card__meta', `${save.chips}/${level.requiredChips} CHIPS · ${save.moves} MOVES · ${formatTime(elapsedMs, true)}`);
      const foot = span('save-card__foot');
      const stamp = span('save-card__time', savedStamp(save.savedAt, entry.auto ? 'AUTO' : 'SAVED'));
      const resumeLabel = span('save-card__resume', 'RESUME');
      resumeLabel.append(makeIcon('i-arrow'));
      foot.append(stamp, resumeLabel);
      card.append(top, name, meta, foot);

      card.addEventListener('click', (event) => {
        event.preventDefault();
        this._sound('select');
        this.callbacks.onSavedSelect?.(entry.id ?? null);
      });
      this.saveList.appendChild(card);
    });
  }

  showTitle(progress, { focus = false, savedRun = null, savedStates = null } = {}) {
    this.setChromeVisible(false);
    this._hideOverlaysExcept(this.titleScreen);
    this.titleScreen.hidden = false;
    this.renderTitle(progress, savedRun, savedStates);
    if (focus) this._focus(this.btnEnterGrid);
  }

  /* --------------------------------- Intro ------------------------------- */

  showIntro(levelIndex, definition, chipsTotal) {
    const id = sectorNumber(levelIndex);
    this.setChromeVisible(false);
    this._hideOverlaysExcept(this.introScreen);
    this.introScreen.hidden = false;
    this.introEyebrow.textContent = `LEVEL ${id} // BRIEFING`;
    this.introName.textContent = definition.name;
    this.introTagline.textContent = `Original Chip's Challenge · Level ${id} of ${LEVEL_COUNT}`;
    this.introDiff.textContent = passwordLabel(definition);
    this.introDiff.setAttribute('aria-label', `Password ${definition.password || 'none'}`);
    this.introPar.textContent = timeLabel(definition);
    this.introChips.textContent = String(chipsTotal);
    this.introHint.textContent = definition.hint || 'No field note was recorded for this level.';
    this._focus(this.btnGo);
  }

  /* ---------------------------------- HUD -------------------------------- */

  showHud(levelIndex, definition, state) {
    this.setChromeVisible(true);
    this.hudSectorId.textContent = sectorNumber(levelIndex);
    this.hudSectorName.textContent = definition.name;
    this.hudSectorTagline.textContent = `ORIGINAL LEVEL ${definition.id} OF ${LEVEL_COUNT} · PASS ${passwordLabel(definition)}`;
    this.hudDiff.textContent = passwordLabel(definition);
    this.hudDiff.setAttribute('aria-label', `Password ${definition.password || 'none'}`);
    this.hudPar.textContent = state.timeLimit > 0 ? `${state.timeLimit}s LIMIT` : 'NO LIMIT';
    this.updateHud(state);
  }

  updateHud(state) {
    this.hudChips.textContent = `${state.chipsCollected} / ${state.chipsTotal}`;
    this.hudChipPips.replaceChildren();
    for (let i = 0; i < state.chipsTotal; i++) {
      const pip = document.createElement('span');
      pip.className = 'chip-pip';
      if (i < state.chipsCollected) pip.classList.add('is-filled');
      this.hudChipPips.appendChild(pip);
    }
    this.hudMoves.textContent = String(state.moves);
    if (state.timeLimit > 0 && state.timeLeftMs != null) {
      this.hudPar.textContent = `${formatTime(state.timeLeftMs)} LEFT`;
    } else {
      this.hudPar.textContent = 'NO LIMIT';
    }

    for (const [key, meta] of Object.entries(KEY_META)) {
      const pill = this.keyPills[key];
      const count = state.keys[key] || 0;
      pill.classList.toggle('is-owned', count > 0);
      pill.querySelector('.inv-pill__count').textContent = count > 1 ? `×${count}` : '';
      pill.setAttribute('aria-label', `${meta.label} key: ${count > 0 ? `${count} held` : 'none'}`);
    }
    for (const [boot, meta] of Object.entries(BOOT_META)) {
      const pill = this.bootPills[boot];
      const owned = Boolean(state.boots[boot]);
      pill.classList.toggle('is-owned', owned);
      pill.setAttribute('aria-label', `${meta.label}: ${owned ? 'equipped' : 'not equipped'}`);
    }
  }

  /* ------------------------------ Result screens ------------------------- */

  showDeath(dead, stats) {
    const copy = DEATH_COPY[dead.reason] || DEATH_COPY[dead.cause] || DEATH_COPY.glitch;
    this._hideOverlaysExcept(this.deathScreen);
    this.deathScreen.hidden = false;
    this.deathScreen.dataset.cause = copy.tone;
    this.deathCauseChip.textContent = copy.chip;
    this.deathTitle.textContent = copy.title;
    this.deathMessage.textContent = copy.message;
    this.deathMoves.textContent = String(stats.moves);
    this.deathChips.textContent = `${stats.chipsCollected} / ${stats.chipsTotal}`;
    this.deathTime.textContent = formatTime(stats.elapsedMs);
    this._focus(this.btnDeathRetry);
  }

  showWin({ levelIndex, definition, state, result, elapsedMs, isFinal }) {
    const id = sectorNumber(levelIndex);
    const { entry, parMet, isNewBestMoves, isNewBestTime, unlockedNewSector } = result;
    const limitSec = state.timeLimit ?? definition.timeLimit;
    const limitMs = limitSec > 0 ? limitSec * 1000 : null;
    const timeLeftMs = limitMs != null ? Math.max(0, limitMs - elapsedMs) : null;
    const overSec = limitMs != null ? Math.max(0, Math.ceil(elapsedMs / 1000) - limitSec) : 0;

    this._hideOverlaysExcept(this.winScreen);
    this.winScreen.hidden = false;

    this.winEyebrow.textContent = isFinal ? 'ALL LEVELS COMPLETE // CHIPS.DAT CLEARED' : `LEVEL ${id} // CLEAR`;
    this.winTitle.textContent = isFinal ? 'ALL LEVELS CLEAR' : `LEVEL ${id} CLEAR`;
    if (limitMs == null) this.winBadge.textContent = 'NO TIME LIMIT';
    else this.winBadge.textContent = parMet ? (timeLeftMs > 0 ? 'UNDER TIME LIMIT' : 'TIME MET') : `OVER LIMIT +${overSec}s`;
    this.winBadge.classList.toggle('is-over', !parMet);

    const bestNote = isNewBestMoves ? ' New personal best move count.' : '';
    if (limitMs == null) {
      this.winMessage.textContent = `Portal accepted. You cleared ${definition.name}.${bestNote}`;
    } else if (parMet) {
      this.winMessage.textContent = `Portal accepted. A clean route through ${definition.name} within the ${limitSec}s limit.${bestNote}`;
    } else {
      this.winMessage.textContent = `Portal accepted. You cleared ${definition.name} ${overSec}s over the ${limitSec}s limit — the route can still be tightened.${bestNote}`;
    }

    this.winMoves.textContent = String(state.moves);
    this.winPar.textContent = limitMs == null ? 'NO LIMIT' : `${limitSec}s LIMIT`;
    this.winTime.textContent = formatTime(elapsedMs, true);
    this.winChips.textContent = `${state.chipsCollected} / ${state.chipsTotal}`;
    this.winBest.textContent = String(entry.bestMoves ?? state.moves);
    this.winBestTime.textContent = `BEST TIME ${formatTime(entry.bestTime ?? elapsedMs, true)}`;

    if (isFinal) {
      this.winUnlock.textContent = `ALL ${LEVEL_COUNT} LEVELS COMPLETE — every original level is open for replay. Best time ${formatTime(entry.bestTime ?? elapsedMs, true)}.`;
    } else if (unlockedNewSector != null) {
      const next = LEVELS[unlockedNewSector];
      this.winUnlock.textContent = `NEW LEVEL UNLOCKED · ${sectorNumber(unlockedNewSector)} ${next.name}`;
    } else if (isNewBestTime) {
      this.winUnlock.textContent = `NEW BEST TIME RECORDED · ${formatTime(entry.bestTime ?? elapsedMs, true)}`;
    } else {
      this.winUnlock.textContent = `BEST RECORD HELD · ${entry.bestMoves ?? state.moves} MOVES · ${formatTime(entry.bestTime ?? elapsedMs, true)}`;
    }
    this.winUnlock.classList.toggle('is-unlock', !isFinal && unlockedNewSector != null);

    this.btnWinNext.hidden = isFinal;
    this.btnWinDeck.classList.toggle('btn--primary', isFinal);
    this.btnWinDeck.classList.toggle('btn--ghost', !isFinal);
    this.btnWinReplay.classList.add('btn--ghost');

    this._focus(isFinal ? this.btnWinDeck : this.btnWinNext);
  }

  showPause(levelIndex, definition, state) {
    const id = sectorNumber(levelIndex);
    this._hideOverlaysExcept(this.pauseScreen);
    this.pauseScreen.hidden = false;
    this.pauseSector.textContent = `LEVEL ${id} · ${definition.name}`;
    this.pauseMessage.textContent = `Move ${state.moves} held safely. Press Z to step back one move, K to save now, or return to levels and resume from the title screen.`;
    this.updateSoundLabels();
    this.updateFollowLabels();
    this.updateTopLabels();
    this._focus(this.btnPauseResume);
  }

  /* ---------------------------------- Misc -------------------------------- */

  updateFollowLabels() {
    const on = this.followEnabled;
    this.btnHudFollow.classList.toggle('is-active', on);
    this.btnHudFollow.setAttribute('aria-pressed', String(on));
    this.btnHudFollow.setAttribute('aria-label', on ? 'Disable auto-follow view' : 'Enable auto-follow view');
    this.btnHudFollow.title = on ? 'Auto-follow view: on (F)' : 'Auto-follow view: off (F)';
    const kbd = document.createElement('kbd');
    kbd.textContent = 'F';
    this.btnPauseFollow.replaceChildren(document.createTextNode(`AUTO VIEW: ${on ? 'ON' : 'OFF'} `), kbd);
    this.btnPauseFollow.classList.toggle('is-active', on);
    this.btnPauseFollow.setAttribute('aria-pressed', String(on));
    this.btnPauseFollow.setAttribute('aria-label', on ? 'Disable auto-follow view' : 'Enable auto-follow view');
  }

  setFollowUI(enabled) {
    this.followEnabled = Boolean(enabled);
    this.updateFollowLabels();
  }

  updateTopLabels() {
    const on = this.topEnabled;
    this.btnHudTop.classList.toggle('is-active', on);
    this.btnHudTop.setAttribute('aria-pressed', String(on));
    this.btnHudTop.setAttribute('aria-label', on ? 'Disable top-down 2D view' : 'Enable top-down 2D view');
    this.btnHudTop.title = on ? 'Top-down 2D view: on (O)' : 'Top-down 2D view: off (O)';
    const kbd = document.createElement('kbd');
    kbd.textContent = 'O';
    this.btnPauseTop.replaceChildren(document.createTextNode(`TOP VIEW: ${on ? 'ON' : 'OFF'} `), kbd);
    this.btnPauseTop.classList.toggle('is-active', on);
    this.btnPauseTop.setAttribute('aria-pressed', String(on));
    this.btnPauseTop.setAttribute('aria-label', on ? 'Disable top-down 2D view' : 'Enable top-down 2D view');
  }

  setTopUI(enabled) {
    this.topEnabled = Boolean(enabled);
    this.updateTopLabels();
  }

  updateSoundLabels() {
    this.soundIconUse.setAttribute('href', this.muted ? '#i-muted' : '#i-sound');
    this.soundBtnLabel.textContent = this.muted ? 'MUTED' : 'SOUND';
    this.btnHudSound.setAttribute('aria-label', this.muted ? 'Unmute sound' : 'Mute sound');
    const kbd = document.createElement('kbd');
    kbd.textContent = 'M';
    this.btnPauseSound.replaceChildren(document.createTextNode(`SOUND: ${this.muted ? 'OFF' : 'ON'} `), kbd);
    this.btnHudSound.classList.toggle('is-muted', this.muted);
    this.btnPauseSound.classList.toggle('is-muted', this.muted);
  }

  setMuteUI(muted) {
    this.muted = Boolean(muted);
    this.updateSoundLabels();
  }

  toast(message, tone = 'info', ttl = 2600) {
    while (this._activeToasts.length >= 3) {
      const old = this._activeToasts.shift();
      old.remove();
    }
    const node = document.createElement('div');
    node.className = `toast toast--${tone}`;
    node.textContent = message;
    this.toastContainer.appendChild(node);
    this._activeToasts.push(node);
    window.setTimeout(() => {
      node.classList.add('is-leaving');
      window.setTimeout(() => {
        node.remove();
        const idx = this._activeToasts.indexOf(node);
        if (idx >= 0) this._activeToasts.splice(idx, 1);
      }, 260);
    }, ttl);
  }

  showFatal(message) {
    this.setChromeVisible(false);
    this.hideAllOverlays();
    this.fatalMessage.textContent = message;
    this.fatalError.hidden = false;
  }
}
