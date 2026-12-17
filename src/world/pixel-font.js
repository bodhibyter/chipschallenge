import * as THREE from 'three';

// 5x7 dot-matrix glyphs, kept as compact bitmap rows.
const GLYPHS = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['111', '010', '010', '010', '010', '010', '111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  6: ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00', '00', '00', '00', '00', '00', '11'],
  '!': ['1', '1', '1', '1', '1', '0', '1'],
  '?': ['01110', '10001', '00001', '00010', '00100', '00000', '00100'],
  ':': ['00', '11', '11', '00', '00', '11', '11'],
  '/': ['00001', '00001', '00010', '00100', '01000', '10000', '10000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '>': ['10000', '01000', '00100', '00010', '00100', '01000', '10000'],
  '<': ['00001', '00010', '00100', '01000', '00100', '00010', '00001'],
  '#': ['01010', '01010', '11111', '01010', '11111', '01010', '01010'],
  '*': ['00000', '00100', '10101', '01110', '10101', '00100', '00000'],
};

const FALLBACK = GLYPHS['?'];

export function glyphRows(text) {
  return [...String(text).toUpperCase()].map((ch) => GLYPHS[ch] || (ch === '' ? GLYPHS[' '] : FALLBACK));
}

/**
 * Crisp dot-matrix label rendered into a canvas and wrapped as a Sprite.
 * No external font assets are required, which keeps signage sharp in WebGL.
 */
export class SpriteLabel {
  constructor(text, { color = '#9ff9ff', pixel = 8, glow = null, padding = 8, worldHeight = 0.34 } = {}) {
    this.options = { color, pixel, glow, padding, worldHeight };
    this.sprite = new THREE.Sprite(this._makeMaterial());
    this.sprite.userData.label = this;
    this.sprite.center.set(0.5, 0.5);
    this.set(text);
  }

  _makeCanvas(text) {
    const { color, pixel, glow, padding } = this.options;
    const rows = glyphRows(text);
    // All rows use the same cell width so kerning stays uniform; narrow glyphs
    // get centered in a 5-cell column.
    const cellW = 5;
    const gap = 1;
    const cols = rows.reduce((sum, _row) => sum + cellW + gap, 0) - gap;
    const width = cols * pixel + padding * 2;
    const height = 7 * pixel + padding * 2;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);

    if (glow) {
      ctx.shadowColor = glow;
      ctx.shadowBlur = Math.max(6, pixel * 1.4);
    }
    ctx.fillStyle = color;

    let offset = padding;
    for (const row of rows) {
      const glyphWidth = row[0].length;
      const inset = Math.floor((cellW - glyphWidth) / 2);
      for (let ry = 0; ry < 7; ry++) {
        const line = row[ry];
        for (let rx = 0; rx < glyphWidth; rx++) {
          if (line[rx] !== '1') continue;
          ctx.fillRect(offset + (rx + inset) * pixel, padding + ry * pixel, pixel, pixel);
        }
      }
      offset += (cellW + gap) * pixel;
    }
    return { canvas, width, height };
  }

  _makeMaterial() {
    const material = new THREE.SpriteMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    return material;
  }

  set(text) {
    const previousTexture = this.sprite.material.map;
    const { canvas, width, height } = this._makeCanvas(text);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    this.sprite.material.map = texture;
    this.sprite.material.needsUpdate = true;
    if (previousTexture) previousTexture.dispose();
    this.text = String(text);
    this.canvas = canvas;
    const worldHeight = this.options.worldHeight;
    this.sprite.scale.set((width / height) * worldHeight, worldHeight, 1);
    return this;
  }

  dispose() {
    if (this.sprite.material.map) this.sprite.material.map.dispose();
    this.sprite.material.dispose();
    if (this.sprite.parent) this.sprite.parent.remove(this.sprite);
  }
}
