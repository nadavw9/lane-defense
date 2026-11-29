// BRIDGES were removed on 2026-11-29: the CAR SWAP (src/game/swap.js) replaces them (owner: two cars
// in the same row switch lanes, free, one per turn). This keeps the old rule and its pictures out.
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const SRC = new URL('../src/', import.meta.url);
function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = new URL(e.name + (e.isDirectory() ? '/' : ''), dir);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

describe('no bridges', () => {
  it('the bridge rule, layer and pair geometry are gone', () => {
    for (const f of ['game/bridges.js', 'renderer/BridgeLayer.js', 'renderer3d/pairSpriteGeometry.js']) {
      expect(existsSync(new URL(f, SRC)), f).toBe(false);
    }
  });
  it('no source file links cars into bridges or draws pair sprites', () => {
    const bad = walk(SRC).filter(p => /bridges\.js|eligiblePairs|bridgesEnabled|setPairs|(?<!re)pair-\$\{|PAIR_P\b/.test(readFileSync(p, 'utf8')));
    expect(bad.map(p => p.pathname.split('/src/')[1])).toEqual([]);
  });
  it('the baked pair sprites are not shipped', () => {
    const files = readdirSync(new URL('../public/sprites/designed/', import.meta.url));
    expect(files.filter(f => f.startsWith('pair-'))).toEqual([]);
  });
});
