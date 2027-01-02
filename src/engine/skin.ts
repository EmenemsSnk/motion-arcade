/** Characters made in Blender (see blender/README.md): a small file of meshes and three pictures for each. They hang on the joints the game already moves. */
import * as THREE from 'three';

type Spec = Record<string, { n: number; lo: number[]; hi: number[]; at: [number, number][] }>;

/** Reads what `export` in blender/lib.py wrote. */
export function unpack(file: ArrayBuffer): Record<string, THREE.BufferGeometry> {
  const head = new DataView(file).getUint32(0, true), spec = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, head))) as Spec, base = 4 + head, out: Record<string, THREE.BufferGeometry> = {};
  for (const [name, { n, lo, hi, at }] of Object.entries(spec)) {
    const g = new THREE.BufferGeometry(), part = <T>(i: number, A: new (b: ArrayBuffer, o: number, l: number) => T) => new A(file, base + at[i][0], at[i][1]);
    const q = part(0, Uint16Array), p = new Float32Array(n * 3); for (let i = 0; i < p.length; i++) p[i] = lo[i % 3] + q[i] / 65535 * (hi[i % 3] - lo[i % 3]);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(part(1, Uint16Array), 2, true)); g.setAttribute('normal', new THREE.BufferAttribute(part(2, Int8Array), 3, true));
    if (at.length > 4) { g.setAttribute('skinIndex', new THREE.BufferAttribute(part(3, Uint8Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(part(4, Uint8Array), 4, true)); }
    g.setIndex(new THREE.BufferAttribute(part(at.length - 1, Uint16Array), 1)); out[name] = g;
  }
  return out;
}

/** Lets skinned cloth or hair stir after it has been bent: `glsl` changes `transformed`. The shadow does not notice. */
export function stir<M extends THREE.MeshStandardMaterial>(mat: M, key: string, uniforms: Record<string, THREE.IUniform>, glsl: string): M {
  const before = mat.onBeforeCompile.bind(mat);
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (sh, r) => {
    before(sh, r); Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${Object.entries(uniforms).map(([k, u]) => `uniform ${typeof u.value === 'number' ? 'float' : 'vec3'} ${k};`).join('\n')}`)
      .replace('#include <project_vertex>', `#ifdef USE_SKINNING\n${glsl}\n#endif\n#include <project_vertex>`);
  };
  return mat;
}

/** Nothing yet, but fit to be measured and drawn. */
function empty() {
  const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['skinIndex', 4], ['skinWeight', 4]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(0), n)); return g;
}

let coming = 0;
/** Every character asked for so far has arrived. */
export const dressed = () => !coming;

/** One character's wardrobe. Meshes made from it are empty until the file has come. */
export class Wardrobe {
  readonly mat: THREE.MeshStandardMaterial;
  private waiting: [THREE.Mesh, string][] = []; private parts: Record<string, THREE.BufferGeometry> | null = null;
  constructor(file: string, color: string, normal: string, orm: string, bright = 1) {
    const still = typeof document === 'undefined'; // in the tests there is nothing to draw on
    const pic = (url: string, srgb = false) => { if (still) return new THREE.Texture(); coming++; const t = new THREE.TextureLoader().load(url, () => coming--, undefined, () => coming--); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }, shade = pic(orm);
    this.mat = new THREE.MeshStandardMaterial({ map: pic(color, true), normalMap: pic(normal), color: new THREE.Color().setScalar(bright), aoMap: shade, roughnessMap: shade, roughness: 1, metalness: 0, side: THREE.DoubleSide });
    if (still) return; coming++;
    new THREE.FileLoader().setResponseType('arraybuffer').load(file, (b) => { coming--; this.parts = unpack(b as ArrayBuffer); this.waiting.splice(0).forEach(([m, k]) => this.fit(m, k)); }, undefined, () => coming--);
  }
  private cuts = new Map<THREE.Mesh, readonly number[]>();
  private fit(m: THREE.Mesh, k: string) {
    m.geometry = this.parts![k]; const only = this.cuts.get(m);
    if (only) {
      const from = m.geometry, b = from.attributes.skinIndex.array, w = from.attributes.skinWeight.array, old = from.index!.array, keep: number[] = [], on = (i: number) => { let n = 0; for (let j = 0; j < 4; j++) if (only.includes(b[i * 4 + j])) n += w[i * 4 + j]; return n > 128; };
      for (let i = 0; i < old.length; i += 3) if (on(old[i]) && on(old[i + 1]) && on(old[i + 2])) keep.push(old[i], old[i + 1], old[i + 2]);
      const g = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv']) g.setAttribute(n, from.attributes[n]); g.setIndex(keep); m.geometry = g;
    }
    if (m instanceof THREE.SkinnedMesh) { m.boundingBox = null; m.boundingSphere = null; }
  }
  private add<T extends THREE.Mesh>(m: T, k: string): T { m.castShadow = m.receiveShadow = true; if (this.parts) this.fit(m, k); else this.waiting.push([m, k]); return m; }
  /** A stiff piece. */
  piece(name: string) { return this.add(new THREE.Mesh(empty(), this.mat), name); }
  /** Only what hangs on some of the joints of a cloth, stiff. */
  cutout(name: string, joints: readonly number[], mat: THREE.Material = this.mat) {
    const m = this.add(new THREE.Mesh(empty(), mat), name); this.cuts.set(m, joints); if (this.parts) this.fit(m, name); return m;
  }
  /** Cloth that bends with `joints`, whose places in the rest pose are `rest`. */
  cloth(name: string, joints: THREE.Object3D[], rest: THREE.Matrix4[], mat: THREE.Material = this.mat) {
    const m = this.add(new THREE.SkinnedMesh(empty(), mat), name); m.frustumCulled = false;
    m.bind(new THREE.Skeleton(joints as THREE.Bone[], rest.map((r) => r.clone().invert())), new THREE.Matrix4()); return m;
  }
}
