/** Everybody made by blender/cast.py: who there is, and how to dress joints in them. Each file is fetched when its character is first needed. */
import * as THREE from 'three';
import { Wardrobe } from '../engine/skin';

const files = import.meta.glob<string>('../assets/{jumper,keeper,coach,halina,alien,robot,dolores}/*', { eager: true, query: '?url', import: 'default' });
export type Name = 'jumper' | 'keeper' | 'coach' | 'halina' | 'alien' | 'robot' | 'dolores';
const made = new Map<Name, Wardrobe>();
export function cast(name: Name): Wardrobe {
  let w = made.get(name); const at = (end: string) => files[`../assets/${name}/${name}${end}`];
  if (!w) made.set(name, w = new Wardrobe(at('.bin'), at('-color.webp'), at('-normal.webp'), at('-orm.webp'), 1.5)); return w;
}
/** Height of the hips and of the neck above them in the rest pose: heads are modelled where they sit on the shoulders. */
export const HIP = 0.95, NECK = 0.66;
/** A head whose neck joint is at the origin. */
export function headOf(name: Name) { const m = cast(name).piece('head'); m.position.y = name === 'robot' ? -0.075 : -HIP - NECK - (name === 'keeper' || name === 'coach' || name === 'halina' ? 0.03 : 0); return m; }

/** The suit in somebody's own two colours; where they go is in the blue of the third picture. */
export function tinted(w: Wardrobe, first: number, second: number) {
  const m = w.mat.clone(), a = { value: new THREE.Color(first).multiplyScalar(1.35) }, b = { value: new THREE.Color(second).multiplyScalar(1.35) };
  m.customProgramCacheKey = () => 'tinted';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tintA: a, tintB: b });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 tintA, tintB;').replace('#include <map_fragment>', '#include <map_fragment>\n{ float k = texture2D(roughnessMap, vMapUv).b; diffuseColor.rgb *= k < .5 ? mix(vec3(1.), tintA, smoothstep(.1, .4, k)) : mix(tintA, tintB, smoothstep(.6, .9, k)); }');
  };
  return m;
}
