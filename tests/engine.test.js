import test from 'node:test';
import assert from 'node:assert/strict';
import { INPUT } from '../src/game/chipengine.js';
import { bootEngine, makeLevel, press, playerOf, gameOverEvent } from './helpers.js';

// TERRAIN_NAMES codes used below: 1 Floor, 2 Wall, 9 Exit, 4 BlueLock,
// 6 GreenLock, 11 Water.
const WALL = 2;
const FLOOR = 1;
const EXIT = 9;

test('collecting all required chips opens the exit and completes the level', async () => {
  const engine = await bootEngine();
  engine.loadLevel(
    makeLevel({
      width: 4,
      height: 3,
      terrain: [WALL, WALL, WALL, WALL, WALL, FLOOR, FLOOR, EXIT, WALL, WALL, WALL, WALL],
      entities: [
        { kind: 'Player', pos: [1, 1] },
        { kind: 'Chip', pos: [2, 1] },
      ],
      requiredChips: 1,
      timeLimit: 10,
    }),
  );

  const chipMove = press(engine, 'RIGHT');
  assert.equal(chipMove.state.chips, 1);
  assert.equal(chipMove.state.timeState, 'Running');
  assert.ok(chipMove.events.some((event) => event.type === 'ItemPickup' && event.item === 'Chip'));
  assert.equal(playerOf(chipMove.state).x, 2);

  const exitMove = press(engine, 'RIGHT');
  assert.equal(exitMove.state.timeState, 'GameOver');
  assert.equal(exitMove.state.steps, 2);
  assert.equal(gameOverEvent(exitMove.events).reason, 'LevelComplete');
});

test('chip sockets block the exit route until all required chips are collected', async () => {
  const engine = await bootEngine();
  engine.loadLevel(
    makeLevel({
      width: 4,
      height: 4,
      terrain: [
        WALL, WALL, WALL, WALL,
        WALL, FLOOR, FLOOR, EXIT,
        WALL, FLOOR, FLOOR, WALL,
        WALL, WALL, WALL, WALL,
      ],
      entities: [
        { kind: 'Player', pos: [1, 1] },
        { kind: 'Socket', pos: [2, 1] },
        { kind: 'Chip', pos: [2, 2] },
      ],
      requiredChips: 1,
      timeLimit: 20,
    }),
  );

  const blocked = press(engine, 'RIGHT');
  assert.equal(blocked.state.timeState, 'Running');
  assert.equal(blocked.state.steps, 0);
  assert.deepEqual([playerOf(blocked.state).x, playerOf(blocked.state).y], [1, 1]);

  press(engine, 'DOWN');
  const chipMove = press(engine, 'RIGHT');
  assert.equal(chipMove.state.chips, 1);

  const socketMove = press(engine, 'UP');
  assert.ok(socketMove.events.some((event) => event.type === 'SocketFilled'));
  assert.deepEqual([playerOf(socketMove.state).x, playerOf(socketMove.state).y], [2, 1]);

  const exitMove = press(engine, 'RIGHT');
  assert.equal(exitMove.state.timeState, 'GameOver');
  assert.equal(gameOverEvent(exitMove.events).reason, 'LevelComplete');
});

test('blue keys open one matching lock and are consumed', async () => {
  const engine = await bootEngine();
  engine.loadLevel(
    makeLevel({
      width: 6,
      height: 3,
      terrain: [
        WALL, WALL, WALL, WALL, WALL, WALL,
        WALL, FLOOR, FLOOR, 4, FLOOR, EXIT,
        WALL, WALL, WALL, WALL, WALL, WALL,
      ],
      entities: [
        { kind: 'Player', pos: [1, 1] },
        { kind: 'BlueKey', pos: [2, 1] },
      ],
      timeLimit: 20,
    }),
  );

  const pickup = press(engine, 'RIGHT');
  assert.equal(pickup.state.keys[0], 1);
  assert.equal(pickup.state.timeState, 'Running');

  const unlock = press(engine, 'RIGHT');
  assert.equal(unlock.state.keys[0], 0);
  assert.equal(unlock.state.field.terrain[1 * 6 + 3], FLOOR);
  assert.equal(playerOf(unlock.state).x, 3);

  press(engine, 'RIGHT');
  const finish = press(engine, 'RIGHT');
  assert.equal(finish.state.timeState, 'GameOver');
  assert.equal(gameOverEvent(finish.events).reason, 'LevelComplete');
});

test('the green key can open multiple green locks', async () => {
  const engine = await bootEngine();
  engine.loadLevel(
    makeLevel({
      width: 8,
      height: 3,
      terrain: [
        WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL,
        WALL, FLOOR, FLOOR, 6, FLOOR, 6, FLOOR, EXIT,
        WALL, WALL, WALL, WALL, WALL, WALL, WALL, WALL,
      ],
      entities: [
        { kind: 'Player', pos: [1, 1] },
        { kind: 'GreenKey', pos: [2, 1] },
      ],
      timeLimit: 30,
    }),
  );

  assert.equal(press(engine, 'RIGHT').state.keys[2], 1);
  assert.equal(press(engine, 'RIGHT').state.keys[2], 1);
  press(engine, 'RIGHT');
  assert.equal(press(engine, 'RIGHT').state.keys[2], 1);
  const lastLock = press(engine, 'RIGHT');
  assert.equal(lastLock.state.keys[2], 1);
  const finish = press(engine, 'RIGHT');
  assert.equal(finish.state.timeState, 'GameOver');
  assert.equal(gameOverEvent(finish.events).reason, 'LevelComplete');
});

test('water without flippers drowns Chip', async () => {
  const engine = await bootEngine();
  engine.loadLevel(
    makeLevel({
      width: 4,
      height: 3,
      terrain: [
        WALL, WALL, WALL, WALL,
        WALL, FLOOR, 11, EXIT,
        WALL, WALL, WALL, WALL,
      ],
      entities: [{ kind: 'Player', pos: [1, 1] }],
      timeLimit: 10,
    }),
  );

  const drowned = press(engine, 'RIGHT');
  assert.equal(drowned.state.timeState, 'GameOver');
  assert.ok(drowned.events.some((event) => event.type === 'WaterSplash'));
  assert.equal(gameOverEvent(drowned.events).reason, 'Drowned');
});

test('the timer ends the run when the level time limit expires', async () => {
  const engine = await bootEngine();
  engine.loadLevel(
    makeLevel({
      width: 4,
      height: 3,
      terrain: [
        WALL, WALL, WALL, WALL,
        WALL, FLOOR, FLOOR, EXIT,
        WALL, WALL, WALL, WALL,
      ],
      entities: [{ kind: 'Player', pos: [1, 1] }],
      timeLimit: 1,
    }),
  );

  const events = [];
  let result = null;
  for (let i = 0; i < 70 && engine.state.timeState === 'Running'; i += 1) {
    result = engine.tick(0);
    events.push(...result.events);
  }

  assert.equal(engine.state.timeState, 'GameOver');
  assert.equal(engine.state.time, 60);
  assert.equal(gameOverEvent(events).reason, 'TimeOut');
  assert.ok(result);
});

test('the time bonus input adds 30 seconds to a timed level', async () => {
  const engine = await bootEngine();
  engine.loadLevel(
    makeLevel({
      width: 3,
      height: 3,
      terrain: [WALL, WALL, WALL, WALL, FLOOR, WALL, WALL, WALL, WALL],
      entities: [{ kind: 'Player', pos: [1, 1] }],
      timeLimit: 1,
    }),
  );

  for (let i = 0; i < 30; i += 1) engine.tick(0);
  const extended = engine.tick(INPUT.TIME_BONUS);
  assert.equal(extended.state.timeState, 'Running');
  assert.equal(extended.state.field.timeLimit, 31);

  // Past the original 1s limit: the bonus keeps the run alive.
  for (let i = 0; i < 40; i += 1) engine.tick(0);
  assert.equal(engine.state.time, 71);
  assert.equal(engine.state.timeState, 'Running');
  assert.equal(engine.state.field.timeLimit, 31);
});

test('the time bonus input is ignored on levels with no time limit', async () => {
  const engine = await bootEngine();
  engine.loadLevel(
    makeLevel({
      width: 3,
      height: 3,
      terrain: [WALL, WALL, WALL, WALL, FLOOR, WALL, WALL, WALL, WALL],
      entities: [{ kind: 'Player', pos: [1, 1] }],
      timeLimit: 0,
    }),
  );

  const bonus = engine.tick(INPUT.TIME_BONUS);
  assert.equal(bonus.state.timeState, 'Running');
  assert.equal(bonus.state.field.timeLimit, 0);
});
