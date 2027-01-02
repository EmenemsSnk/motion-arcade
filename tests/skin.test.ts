import { describe, expect, it } from 'vitest';
import riderFile from '../src/assets/rider/rider.bin?inline';
import yetiFile from '../src/assets/yeti/yeti.bin?inline';
import { unpack } from '../src/engine/skin';

const load = (name: 'rider' | 'yeti') => unpack(Uint8Array.from(atob({ rider: riderFile, yeti: yetiFile }[name].split(',')[1]), (c) => c.charCodeAt(0)).buffer);

describe('characters from Blender', () => {
  for (const [name, parts, cloth, joints, tall] of [['rider', ['jacket', 'pants', 'pack', 'head', 'glove', 'boot'], ['jacket', 'pants', 'pack'], 10, 2], ['yeti', ['body', 'head', 'jaw', 'bib', 'fur'], ['body', 'fur'], 17, 3.7]] as const) it(`${name} is whole and hangs on joints that exist`, () => {
    const got = load(name); expect(Object.keys(got).sort()).toEqual([...parts].sort()); let triangles = 0;
    for (const [k, g] of Object.entries(got)) {
      const n = g.attributes.position.count, index = g.index!; triangles += index.count / 3;
      expect(Math.max(...index.array)).toBeLessThan(n); g.computeBoundingBox(); expect(g.boundingBox!.max.y).toBeLessThan(tall); expect(g.boundingBox!.min.y).toBeGreaterThan(-0.5);
      if (!(cloth as readonly string[]).includes(k)) continue;
      const w = g.attributes.skinWeight.array, b = g.attributes.skinIndex.array; let bad = 0;
      for (let i = 0; i < n; i++) { if (w[i * 4] + w[i * 4 + 1] + w[i * 4 + 2] + w[i * 4 + 3] !== 255) bad++; for (let j = 0; j < 4; j++) if (b[i * 4 + j] >= joints) bad++; }
      expect(bad).toBe(0);
    }
    expect(triangles).toBeLessThan(36000); // phones have to draw it twice, with its shadow
  });
});
