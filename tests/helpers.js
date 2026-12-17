import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ChipEngine, INPUT, TERRAIN_NAMES } from '../src/game/chipengine.js';

const WASM_PATH = fileURLToPath(new URL('../public/chipcore.wasm', import.meta.url));
let wasmBytes = null;

export async function bootEngine() {
  wasmBytes ??= fs.readFileSync(WASM_PATH);
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  return ChipEngine.fromInstance(instance);
}

export function makeLevel({
  width,
  height,
  terrain,
  entities = [],
  requiredChips = 0,
  timeLimit = 60,
  connections = [],
}) {
  return {
    name: 'TEST LEVEL',
    hint: '',
    password: 'TEST',
    required_chips: requiredChips,
    time_limit: timeLimit,
    map: { width, height, data: terrain, legend: TERRAIN_NAMES },
    entities,
    connections,
    number: 1,
  };
}

export function directionsForPath(points) {
  const dirs = [];
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (x1 > x0) dirs.push('RIGHT');
    else if (x1 < x0) dirs.push('LEFT');
    else if (y1 > y0) dirs.push('DOWN');
    else if (y1 < y0) dirs.push('UP');
    else throw new Error(`duplicate path point ${x0},${y0}`);
  }
  return dirs;
}

export function press(engine, dir, settleLimit = 20) {
  let result = engine.tick(INPUT[dir]);
  const events = [...result.events];
  for (let i = 0; i < settleLimit && result.state.timeState === 'Running'; i += 1) {
    result = engine.tick(0);
    events.push(...result.events);
  }
  return { state: result.state, events };
}

export function playerOf(state) {
  return state.entities.find((entity) => entity.id === state.playerId);
}

export function gameOverEvent(events) {
  return events.find((event) => event.type === 'GameOver');
}
