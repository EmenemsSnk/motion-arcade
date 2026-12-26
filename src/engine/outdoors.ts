/** Sky, mountains, light and snow shared by the winter games. */
import * as THREE from 'three';
import { snowTextures } from './textures';

export interface Weather { sun: THREE.Vector3; fog: number; zenith: number; horizon: number; glow: number; light: number; power: number; above: number; below: number; fill: number; night: boolean }
export const DAY: Weather = {
  sun: new THREE.Vector3(-0.42, 0.24, -0.9).normalize(), fog: 0xc4d9ee, zenith: 0x0d3f8f, horizon: 0xa9cdec, glow: 0xfff0cf,
  light: 0xfff0da, power: 3.5, above: 0xa9c8ff, below: 0xdfe9fa, fill: 1.35, night: false,
};
/** The sun is about to go down behind the peaks. */
export const DUSK: Weather = {
  sun: new THREE.Vector3(-0.3, 0.13, -0.94).normalize(), fog: 0xc3a3c4, zenith: 0x2b3f94, horizon: 0xf3ab94, glow: 0xffb066,
  light: 0xffd2a8, power: 3.2, above: 0xa6abf2, below: 0xdcd6f0, fill: 1.35, night: false,
};
/** Floodlit: the sun is only a moon, and the light comes from the lamps. */
export const NIGHT: Weather = {
  sun: new THREE.Vector3(-0.5, 0.42, -0.8).normalize(), fog: 0x0d1730, zenith: 0x02040d, horizon: 0x18284d, glow: 0xb9cdf5,
  light: 0xf4f7ff, power: 3.1, above: 0x7f9fe0, below: 0x8fa3cc, fill: 0.95, night: true,
};

const NOISE = `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return noise(p) * .5 + noise(p * 2.1 + 7.) * .27 + noise(p * 4.3 + 3.) * .15 + noise(p * 8.7) * .08; }`;
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

function hash(x: number, y: number) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), e = (t: number) => t * t * (3 - 2 * t), u = e(x - i), v = e(y - j);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
const ridged = (x: number, y: number) => {
  let sum = 0, amp = 0.55, f = 1;
  for (let k = 0; k < 5; k++) { const r = 1 - Math.abs(noise(x * f + k * 17, y * f) * 2 - 1); sum += r * r * amp; amp *= 0.48; f *= 2.07; }
  return sum;
};

/** Rocky peaks under snow, all the way round. Drawn far to near, so they need no depth. */
function mountains(w: Weather) {
  const N = 300, M = 18, pos = new Float32Array(N * M * 3), idx: number[] = [];
  for (let r = 0; r < M; r++) for (let i = 0; i < N; i++) {
    const t = r / (M - 1), a = (i / N) * Math.PI * 2, R = 470 + 400 * t, x = Math.cos(a) * R, z = Math.sin(a) * R;
    const k = ridged(x / 250 + 9, z / 250 + 4);
    pos.set([x, -150 + t * 105 + (30 + 235 * t) * k ** 1.5, z], (r * N + i) * 3);
  }
  for (let r = M - 1; r > 0; r--) for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, a = (r - 1) * N + i, b = (r - 1) * N + j, c = r * N + i, d = r * N + j;
    if ((r + i) & 1) idx.push(a, b, c, b, d, c); else idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(N * 5) < 0) for (let i = 0, n = g.attributes.normal; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: new THREE.Vector3(w.sun.x, 0.62, w.sun.z * 0.35).normalize() }, haze: { value: new THREE.Color(w.fog) }, dim: { value: w.night ? new THREE.Vector3(0.045, 0.075, 0.15) : new THREE.Vector3(1, 1, 1) } },
    vertexShader: 'varying vec3 p, n; void main(){ p = position; n = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 p, n; uniform vec3 sun, haze, dim; ${NOISE}
      void main() {
        vec2 q = vec2(atan(p.z, p.x) * 60., p.y * .1);
        float f = fbm(q * .7), g = fbm(vec2(q.x * 1.9 + p.y * .05, q.y * .9) + 3.);
        vec3 nn = normalize(normalize(n) + vec3(f - .5, 0., g - .5) * .9);
        float steep = 1. - normalize(n).y;
        float rock = smoothstep(.4, .54, steep + (g - .5) * 1.05 + (f - .5) * .6);
        float light = max(dot(nn, sun), 0.);
        vec3 snow = mix(vec3(.30, .43, .68), vec3(1., .97, .92), smoothstep(.12, .75, light));
        vec3 stone = mix(vec3(.045, .055, .09), vec3(.27, .235, .21), light) * (.7 + g * .6);
        vec3 c = mix(snow, stone, rock * .95) * dim;
        float far = length(p.xz);
        c = mix(c, haze, clamp(.06 + (far - 470.) / 400. * .16 + (1. - smoothstep(-125., 15., p.y)) * .7, 0., 1.));
        gl_FragColor = vec4(c, 1.); ${OUT} }`,
  }));
  m.renderOrder = -9; m.frustumCulled = false;
  return m;
}

/** Sky and mountains painted once into a cube texture: looking at them costs next to nothing. */
export function backdrop(renderer: THREE.WebGLRenderer, w: Weather) {
  const size = renderer.capabilities.maxCubemapSize >= 2048 && !matchMedia('(pointer: coarse)').matches ? 2048 : 1024;
  const rt = new THREE.WebGLCubeRenderTarget(size, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: false }), scene = new THREE.Scene(), g = sky(w), auto = renderer.autoClear;
  scene.add(g); renderer.autoClear = true;
  new THREE.CubeCamera(1, 1000, rt).update(renderer, scene);
  renderer.autoClear = auto;
  g.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
  return rt.texture;
}

function sky(w: Weather) {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: w.sun }, up: { value: new THREE.Color(w.zenith) }, low: { value: new THREE.Color(w.horizon) }, mist: { value: new THREE.Color(w.fog) }, glow: { value: new THREE.Color(w.glow) }, night: { value: w.night ? 1 : 0 } },
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 v; uniform vec3 sun, up, low, glow, mist; uniform float night; ${NOISE}
      void main() {
        vec3 n = normalize(v); float h = max(n.y, 0.), s = max(dot(n, sun), 0.);
        vec3 c = mix(low, up, pow(smoothstep(0., .62, h), .55));
        c = mix(c, mist, smoothstep(.02, -.12, n.y)); // the valley: the same mist that swallows the far end of the hill
        vec2 q = n.xz / (n.y + .22);
        float cloud = smoothstep(.52, .8, fbm(q * vec2(1.3, 2.4) + 4.)) * smoothstep(.02, .16, h) * (1. - smoothstep(.45, .9, h));
        c = mix(c, night > .5 ? vec3(.05, .07, .13) : vec3(.97, .98, 1.), cloud * .7);
        vec2 star = floor(n.xz / (n.y + .6) * 170.);
        c += night * step(.9965, hash(star)) * smoothstep(.05, .3, h) * (1. - cloud) * .8;
        c += glow * (pow(s, 10.) * .22 + pow(s, 90.) * .5) * (1. - night * .75);
        c = mix(c, vec3(1.15, 1.12, 1.02), smoothstep(night > .5 ? .9992 : .9982, night > .5 ? .9995 : .9996, s));
        gl_FragColor = vec4(c, 1.); ${OUT} }`,
  }));
  dome.renderOrder = -10; dome.frustumCulled = false;
  g.add(dome, mountains(w));
  return g;
}

/** Key light with shadows and the fill from sky and snow. Low, for long shadows. */
export function lights(w: Weather, reach: number) {
  const sun = new THREE.DirectionalLight(w.light, w.power), c = sun.shadow.camera;
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0009; sun.shadow.normalBias = 0.05;
  c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = 150;
  return { sun, fill: new THREE.HemisphereLight(w.above, w.below, w.fill), offset: w.night ? new THREE.Vector3(-20, 44, -14) : new THREE.Vector3(-36, 32, -30) };
}

/**
 * Snow: loose beside the run, cut up by edges on it, with glitter up close.
 * The `side` attribute is metres from the centre line. At night only `lit` metres around x = 0 are under the lamps.
 */
export function snowMaterial(half: number, lit = 0) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }), { powder, piste } = snowTextures();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.powder = { value: powder }; sh.uniforms.piste = { value: piste };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float side; varying float vSide; varying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSide = side; vAt = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSide; varying vec3 vAt; uniform sampler2D powder, piste; vec3 relief;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float far = length(vViewPosition), on = 1. - smoothstep(${(half - 1.2).toFixed(1)}, ${(half + 0.3).toFixed(1)}, abs(vSide));
        relief = mix(texture2D(powder, vAt.xz / 10.).xyz, texture2D(piste, vec2(vSide / 9., vAt.z / 14.)).xyz, on);
        diffuseColor.rgb *= .86 + .3 * relief.z;
        ${lit ? `diffuseColor.rgb *= mix(.1, 1., 1. - smoothstep(${lit.toFixed(1)}, ${(lit * 2.6).toFixed(1)}, abs(vAt.x)));` : ''}
        vec2 cell = floor(vAt.xz * 11.);
        float spark = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb += step(.988, spark) * .55 * (1. - smoothstep(4., 18., far)) * step(length(fract(vAt.xz * 11.) - .5), .28);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + (viewMatrix * vec4((relief.x - .5) * 2., 0., (relief.y - .5) * 2., 0.)).xyz * mix(1.5, 1.25, on));`);
  };
  return m;
}
/** Smooth normals that match across separately built pieces of ground. */
export function groundNormals(g: THREE.BufferGeometry, height: (x: number, z: number) => number) {
  const p = g.attributes.position, n = new Float32Array(p.count * 3), v = new THREE.Vector3(), e = 0.6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    v.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize().toArray(n, i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
}
