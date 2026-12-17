// Original Chip's Challenge level catalog, extracted byte-for-byte from CHIPS.DAT
// (Windows 3.1 release) via the chipdx `chips-dat` converter. Each entry keeps the
// raw chipdx LevelDto layout the WebAssembly simulation core expects.

import catalog from './data/cc1.json' with { type: 'json' };

export const CHALLENGE_TITLE = catalog.title;
export const CHALLENGE_SUBTITLE = catalog.subtitle;
export const CHALLENGE_ABOUT = catalog.about;
export const LEVEL_COUNT = catalog.levels.length;

const ACCENTS = [
  '#5df6ff', '#ffd25a', '#ff7a5c', '#b68cff', '#54e6a5',
  '#f68fd1', '#7fb6ff', '#f0b35f',
];

function firstLine(text) {
  return String(text || '').split('\n')[0].trim();
}

export const LEVELS = catalog.levels.map((raw, index) => {
  const hint = raw.hint || '';
  return {
    index,
    number: raw.number,
    id: String(raw.number).padStart(3, '0'),
    name: raw.name,
    hint,
    shortHint: firstLine(hint),
    password: raw.password,
    requiredChips: raw.required_chips,
    timeLimit: raw.time_limit,
    accent: ACCENTS[index % ACCENTS.length],
    map: raw.map,
    entities: raw.entities,
    connections: raw.connections,
    // The simulation core consumes this exact chipdx LevelDto shape.
    dto: {
      name: raw.name,
      hint,
      password: raw.password,
      required_chips: raw.required_chips,
      time_limit: raw.time_limit,
      map: raw.map,
      entities: raw.entities,
      connections: raw.connections,
      number: raw.number,
    },
  };
});

export function getLevel(index) {
  return LEVELS[index];
}

export function levelMeta(definition) {
  const chips = definition.requiredChips;
  const time = definition.timeLimit;
  return `${chips} CHIPS · ${time ? `${time}s LIMIT` : 'NO TIME LIMIT'} · PASSWORD ${definition.password}`;
}
