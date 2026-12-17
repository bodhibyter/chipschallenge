import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, LEVEL_COUNT, CHALLENGE_TITLE } from '../src/game/levels.js';
import { bootEngine, directionsForPath, press, gameOverEvent, playerOf } from './helpers.js';

test('catalog contains all 149 original Chip\'s Challenge levels', () => {
  assert.equal(CHALLENGE_TITLE, "Chip's Challenge");
  assert.equal(LEVEL_COUNT, 149);
  assert.equal(LEVELS.length, 149);

  const lesson1 = LEVELS[0];
  assert.equal(lesson1.id, '001');
  assert.equal(lesson1.name, 'Lesson 1');
  assert.equal(lesson1.password, 'BDHP');
  assert.equal(lesson1.requiredChips, 11);
  assert.equal(lesson1.timeLimit, 100);
  assert.match(lesson1.hint, /socket/i);

  LEVELS.forEach((level, index) => {
    assert.equal(level.number, index + 1, `level number at index ${index}`);
    assert.equal(level.id, String(index + 1).padStart(3, '0'));
    assert.ok(level.name.length > 0, `${level.id} has a name`);
    assert.equal(level.password.length, 4, `${level.id} has a four-character password`);
    assert.ok(level.requiredChips >= 0, `${level.id} chip target is valid`);
    assert.ok(Number.isInteger(level.timeLimit) && level.timeLimit >= 0, `${level.id} time limit is valid`);
    assert.ok(level.map.width > 0 && level.map.height > 0, `${level.id} has a non-empty map`);
    assert.equal(level.map.data.length, level.map.width * level.map.height, `${level.id} map data length`);
    assert.ok(level.entities.some((entity) => entity.kind === 'Player'), `${level.id} has a player start`);
    const chips = level.entities.filter((entity) => entity.kind === 'Chip').length;
    assert.ok(chips >= level.requiredChips, `${level.id} has enough chips for its target`);
  });
});

test('all 149 original levels load into the simulation core', async () => {
  const engine = await bootEngine();

  for (const level of LEVELS) {
    engine.loadLevel(level.dto, 0, 0);
    const { field, entities, playerId } = engine.state;
    assert.equal(field.name, level.name, `${level.id} field name`);
    assert.equal(field.width, level.map.width, `${level.id} width`);
    assert.equal(field.height, level.map.height, `${level.id} height`);
    assert.equal(field.requiredChips, level.requiredChips, `${level.id} chip target`);
    assert.equal(field.timeLimit, level.timeLimit, `${level.id} time limit`);
    assert.equal(field.terrain.length, level.map.width * level.map.height, `${level.id} terrain size`);
    const player = entities.find((entity) => entity.id === playerId);
    assert.ok(player && player.kind === 'Player', `${level.id} spawned Chip`);
  }
});

test('Lesson 1 is solvable using its original chips, keys, locks, green key reuse and exit', async () => {
  const engine = await bootEngine();
  engine.loadLevel(LEVELS[0].dto, 0, 0);

  // Verified walkthrough of the original Lesson 1 map: collect the hub keys and chips,
  // open both side chambers, collect both yellow keys, visit both bottom chambers for
  // the green key and chips, pass through both green locks, open the socket and exit.
  const path = [
    [8, 7], [9, 7], [10, 7], [10, 6], [10, 5], [11, 5], [12, 5], [13, 5], [13, 6],
    [13, 5], [12, 5], [11, 5], [10, 5], [9, 5], [8, 5], [7, 5], [6, 5], [6, 6], [6, 5],
    [5, 5], [4, 5], [3, 5], [3, 6], [3, 5], [4, 5], [5, 5], [6, 5], [6, 6], [6, 7],
    [6, 8], [6, 9], [7, 9], [8, 9], [9, 9], [10, 9], [10, 8], [10, 9], [11, 9], [12, 9],
    [12, 8], [13, 8], [12, 8], [12, 9], [11, 9], [10, 9], [9, 9], [8, 9], [7, 9],
    [7, 10], [7, 11], [7, 12], [7, 11], [7, 10], [7, 9], [8, 9], [9, 9], [9, 10],
    [9, 11], [9, 12], [9, 13], [9, 12], [9, 11], [9, 10], [9, 9], [8, 9], [7, 9],
    [6, 9], [5, 9], [4, 9], [3, 9], [3, 8], [3, 9], [4, 9], [5, 9], [6, 9], [6, 8],
    [6, 7], [6, 6], [6, 5], [6, 4], [6, 3], [5, 3], [6, 3], [6, 4], [6, 5], [7, 5],
    [8, 5], [9, 5], [10, 5], [10, 4], [10, 3], [11, 3], [10, 3], [10, 4], [10, 5],
    [9, 5], [8, 5], [8, 4], [8, 3],
  ];

  const events = [];
  let state = engine.state;

  const directions = directionsForPath(path);
  for (let i = 0; i < directions.length; i += 1) {
    const step = press(engine, directions[i]);
    state = step.state;
    events.push(...step.events);
    if (i < directions.length - 1) {
      assert.equal(state.timeState, 'Running', `move ${i + 1} (${directions[i]}) should not end the run early`);
    }
  }

  assert.equal(state.chips, 11);
  assert.equal(state.steps, 98);
  assert.equal(state.timeState, 'GameOver');
  assert.equal(gameOverEvent(events).reason, 'LevelComplete');
  assert.ok(state.time < state.field.timeLimit * 60);
  assert.equal(playerOf(state).x, 8);
  assert.equal(playerOf(state).y, 3);
});
