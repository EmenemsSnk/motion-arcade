/** The snowboarder from Blender. The numbers are the rest pose of blender/rider.py. */
import * as THREE from 'three';
import file from '../../assets/rider/rider.bin?url';
import color from '../../assets/rider/rider-color.webp';
import normal from '../../assets/rider/rider-normal.webp';
import orm from '../../assets/rider/rider-orm.webp';
import { Wardrobe, stir } from '../../engine/skin';

export const BODY = { hip: 0.95, shoulder: [0.2, 0.51], elbow: 0.31, wrist: 0.29, neck: 0.66, leg: [0.1, -0.04], thigh: 0.46, open: 0.87, spread: 0.16 } as const;
let clothes: Wardrobe | undefined;
/** How hard the wind of the ride pulls at the clothes, and where in its flutter it is. */
export const gust = { uGust: { value: 0 }, uWave: { value: 0 } };
export function wardrobe() {
  if (clothes) return clothes;
  clothes = new Wardrobe(file, color, normal, orm, 1.5);
  // Ripples run down the cloth from front to back; the lower hem and the cuffs of the trousers are the loosest.
  stir(clothes.mat, 'rider', gust, 'float loose = .35 + .65 * smoothstep(1.15, .8, position.y) * smoothstep(.1, .5, position.y); transformed += normalize(objectNormal) * uGust * loose * (sin(position.y * 31. + position.x * 17. + uWave) + sin(position.y * 53. - position.z * 29. + uWave * 1.7)) * .5;');
  return clothes;
}

const spot = (x: number, y: number, turn = 0) => new THREE.Matrix4().makeRotationZ(turn).setPosition(x, y, 0);
/** In the order of the bones in rider.py: torso, left arm, forearm, right arm, forearm, pelvis, left thigh, shin, right thigh, shin. */
export function restPose(): THREE.Matrix4[] {
  const { hip, shoulder: [sx, sy], elbow, leg: [lx, ly], thigh, open, spread } = BODY, arm = (s: number) => [spot(s * sx, hip + sy, s * open), spot(s * (sx + Math.sin(open) * elbow), hip + sy - Math.cos(open) * elbow, s * open)];
  const leg = (s: number) => [spot(s * lx, hip + ly, s * spread), spot(s * (lx + Math.sin(spread) * thigh), hip + ly - Math.cos(spread) * thigh, s * spread)];
  return [spot(0, hip), ...arm(-1), ...arm(1), spot(0, hip), ...leg(-1), ...leg(1)];
}
