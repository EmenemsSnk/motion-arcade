/** Trees, stone and bark from real photographs and scans (Poly Haven, CC0). See `src/assets/README.md`. */
import * as THREE from 'three';
import { BOULDER } from './boulder';

const loader = new THREE.TextureLoader(), cache = new Map<string, THREE.Texture>();
/** One texture for everybody who asks for the same picture. */
function photo(url: string, color = true) {
  let t = cache.get(url);
  if (!t) { t = loader.load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (color) t.colorSpace = THREE.SRGBColorSpace; cache.set(url, t); }
  return t;
}
/** True once every picture asked for so far is here. */
export const photosReady = () => [...cache.values()].every((t) => t.version > 0);
export const SNOW_RELIEF = () => photo(new URL('../assets/snow-n.webp', import.meta.url).href, false);

/** The eight pictures of the sheet: how many metres each is high (it is half as wide). */
const CELLS = [10.08, 9.81, 9.81, 8.49, 8.49, 8.49, 10.72, 9.55], SCALE = 0.84;
/**
 * Every tree is a picture of a real spruce that turns to whoever looks, the camera or the sun, and carries its own normals for the light.
 * Which of the pictures, and whether mirrored, follows from where the tree stands.
 */
const TURN = `
  #ifdef USE_INSTANCING
    mat4 stand = modelMatrix * instanceMatrix;
  #else
    mat4 stand = modelMatrix;
  #endif
  vec3 foot = stand[3].xyz, eye = -transpose(mat3(viewMatrix)) * viewMatrix[3].xyz; float pick = fract(sin(dot(foot.xz, vec2(12.9898, 78.233))) * 43758.5453);
  vec2 to = normalize(eye.xz - foot.xz); float cell = floor(pick * 8.), flip = fract(pick * 64.) < .5 ? -1. : 1.;`;
const PLACE = `
  float sizes[8]; ${CELLS.map((v, i) => `sizes[${i}] = ${(v * SCALE).toFixed(2)};`).join(' ')}
  float tall = sizes[int(cell)];
  vec3 trunk = stand[1].xyz, across = vec3(to.y, 0., -to.x); across = normalize(across - trunk * dot(across, trunk) / max(dot(trunk, trunk), 1e-6));
  vec3 spot = foot + across * position.x * tall * .5 * length(stand[0].xyz) + trunk * position.y * tall;
  vec4 mvPosition = viewMatrix * vec4(spot, 1.); gl_Position = projectionMatrix * mvPosition;`;
const SHEET = 'vec2((cell - 4. * floor(cell / 4.) + .5 + (uv.x - .5) * .995 * flip) / 4., 1. - (floor(cell / 4.) + 1. - uv.y * .998 - .001) / 2.)';
const vertex = (src: string) => src.replace('void main() {', `void main() {${TURN}`).replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = ${SHEET};`).replace('#include <project_vertex>', PLACE);
// Far away the needles blur into nothing, so the trees would go thin.
const KEEP = '#include <map_fragment>\n{ vec2 px = fwidth(vMapUv) * 2048.; diffuseColor.a *= 1. + .28 * max(0., log2(max(px.x, px.y))); }';

export const treeGeometry = () => { const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4.5, 0), 6); return g; };
let trees: { mat: THREE.Material; depth: THREE.Material } | undefined;
function treeMaterials() {
  if (trees) return trees;
  const map = photo(new URL('../assets/spruce.webp', import.meta.url).href), relief = photo(new URL('../assets/spruce-n.webp', import.meta.url).href, false);
  const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
  mat.customProgramCacheKey = () => 'spruce';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.relief = { value: relief };
    sh.vertexShader = vertex(sh.vertexShader).replace('#include <common>', '#include <common>\nvarying vec3 vTo;').replace(PLACE, `${PLACE}\nvTo = vec3(to, flip);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTo; uniform sampler2D relief;').replace('#include <map_fragment>', KEEP)
      .replace('#include <normal_fragment_maps>', `
        vec3 bent = texture2D(relief, vMapUv).xyz * 2. - 1.; bent.x *= vTo.z;
        normal = normalize(mat3(viewMatrix) * (vec3(vTo.y, 0., -vTo.x) * bent.x + vec3(0., bent.y, 0.) + vec3(vTo.x, 0., vTo.y) * bent.z));`)
      .replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
          // Sunlight seeps through needles and snow at the rim.
          outgoingLight += directionalLights[0].color * diffuseColor.rgb * pow(1. - abs(bent.z), 2.) * max(-directionalLights[0].direction.z, 0.) * .16;
        #endif
        #include <opaque_fragment>`);
  };
  const depth = new THREE.MeshDepthMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
  depth.customProgramCacheKey = () => 'spruce shade';
  depth.onBeforeCompile = (sh) => { sh.vertexShader = vertex(sh.vertexShader); };
  return trees = { mat, depth };
}
/** A wood in one draw call. */
export function plant(list: { m: THREE.Matrix4; color: THREE.Color }[]) {
  const { mat, depth } = treeMaterials(), t = new THREE.InstancedMesh(treeGeometry(), mat, list.length);
  list.forEach((s, i) => { t.setMatrixAt(i, s.m); t.setColorAt(i, s.color); });
  t.customDepthMaterial = depth; t.computeBoundingSphere();
  return t;
}
export function makeTree() { const { mat, depth } = treeMaterials(), m = new THREE.Mesh(treeGeometry(), mat); m.customDepthMaterial = depth; m.castShadow = true; return m; }

let stone: { g: THREE.BufferGeometry; m: THREE.Material } | undefined;
/** The scanned boulder, grey as in our mountains, with snow on whatever faces up. */
export function makeBoulder() {
  if (!stone) {
    const { n, lo, hi, data } = BOULDER, raw = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer, v = new Uint16Array(raw, 0, n * 5), s = new Int8Array(raw, n * 10, n * 4), idx = new Uint16Array(raw.slice(n * 14));
    const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), nor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] = lo[k] + (v[i * 5 + k] / 65535) * (hi[k] - lo[k]); nor[i * 3 + k] = s[i * 4 + k] / 127; }
      uv[i * 2] = v[i * 5 + 3] / 65535; uv[i * 2 + 1] = v[i * 5 + 4] / 65535;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const map = photo(new URL('../assets/rock.webp', import.meta.url).href), normalMap = photo(new URL('../assets/rock-n.webp', import.meta.url).href, false); map.flipY = normalMap.flipY = false;
    const m = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.95 });
    m.customProgramCacheKey = () => 'boulder';
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .6, .1))) * vec3(1.25, 1.3, 1.4), diffuseColor.rgb, .22);')
        .replace('#include <lights_physical_fragment>', `
          float top = (vec4(normal, 0.) * viewMatrix).y, lie = smoothstep(.42, .68, top + sin(vSpot.x * 7. + vSpot.z * 4.) * .06 + sin(vSpot.z * 13.) * .04);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92, .95, 1.), lie); normal = normalize(mix(normal, nonPerturbedNormal, lie * .8));
          #include <lights_physical_fragment>`);
    };
    stone = { g, m };
  }
  const o = new THREE.Mesh(stone.g, stone.m); o.castShadow = o.receiveShadow = true;
  return o;
}

let bark: THREE.Material | undefined;
/** Pine bark. Give the geometry uv in metres, two metres to a picture. */
export const barkMaterial = () => bark ??= new THREE.MeshStandardMaterial({ map: photo(new URL('../assets/bark.webp', import.meta.url).href), normalMap: photo(new URL('../assets/bark-n.webp', import.meta.url).href, false), normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.95 });
/** A trunk standing up, centred on the origin. */
export function trunk(a: number, b: number, h: number) {
  const g = new THREE.CylinderGeometry(a, b, h, 14, Math.max(1, Math.round(h / 1.5))), uv = g.attributes.uv, p = g.attributes.position, side = 15 * (Math.max(1, Math.round(h / 1.5)) + 1);
  for (let i = 0; i < side; i++) { uv.setXY(i, uv.getX(i) * 2, (uv.getY(i) * h) / 2); const k = 1 + 0.05 * Math.sin(p.getY(i) * 2.3 + 1) + 0.03 * Math.sin(p.getY(i) * 5.1); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  return g;
}
