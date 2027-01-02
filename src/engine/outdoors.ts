/** Sky, mountains, light and snow shared by the winter games. */
import * as THREE from 'three';
import { snowTextures } from './textures';
import { SNOW_RELIEF } from './nature';

export interface Weather { sun: THREE.Vector3; fog: number; zenith: number; horizon: number; glow: number; light: number; power: number; above: number; below: number; fill: number; night: boolean; /** The valley ahead lies open, full of cloud. */ sea?: boolean; /** Northern lights and stars. */ aurora?: boolean; /** How much light the peaks get. */ dim?: THREE.Vector3; /** Light from behind the camera, for faces turned away from the sun. */ front?: number; /** Where the key light hangs, if not in the usual place. */ lamp?: THREE.Vector3 }
export const DAY: Weather = {
  sun: new THREE.Vector3(-0.42, 0.24, -0.9).normalize(), fog: 0xc4d9ee, zenith: 0x0d3f8f, horizon: 0xa9cdec, glow: 0xfff0cf,
  light: 0xfff0da, power: 3.5, above: 0xa9c8ff, below: 0xdfe9fa, fill: 1.35, night: false,
};
/** Yeti Run: an hour after sunrise. Low warm sun ahead, blue shadows, and the valley under a sea of clouds. */
export const MORNING: Weather = {
  sun: new THREE.Vector3(-0.27, 0.2, -0.94).normalize(), fog: 0xcddbeb, zenith: 0x2a68b8, horizon: 0xbfd8ec, glow: 0xffe7c8, front: 1.15,
  light: 0xfff0dc, power: 3.2, above: 0x8cbaf5, below: 0xc0d4ec, fill: 1.35, night: false, sea: true, lamp: new THREE.Vector3(-17, 25, -44),
};
/** The sun is about to go down behind the peaks. */
export const DUSK: Weather = {
  sun: new THREE.Vector3(-0.3, 0.13, -0.94).normalize(), fog: 0xc3a3c4, zenith: 0x2b3f94, horizon: 0xf3ab94, glow: 0xffb066,
  light: 0xffd2a8, power: 3.2, above: 0xa6abf2, below: 0xdcd6f0, fill: 1.35, night: false,
};
/** The glacier: the sun has gone, the snow still glows blue and pink, and the northern lights are out. */
export const AURORA: Weather = {
  sun: new THREE.Vector3(-0.34, 0.05, -0.94).normalize(), fog: 0x8296c8, zenith: 0x0b1b4d, horizon: 0x8d9bd0, glow: 0xffb29a, front: 0.7,
  light: 0xd3dcff, power: 2.3, above: 0x7fa6ff, below: 0xa9b4e6, fill: 1.5, night: false, aurora: true, dim: new THREE.Vector3(0.36, 0.44, 0.7), lamp: new THREE.Vector3(-22, 30, -34),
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
  for (let k = 0; k < 7; k++) { const r = 1 - Math.abs(noise(x * f + k * 17, y * f) * 2 - 1); sum += r * r * amp; amp *= 0.48; f *= 2.07; }
  return sum;
};

/** Dark rocky peaks with snow in the gullies, all the way round. Drawn far to near, so they need no depth. */
function mountains(w: Weather) {
  const N = 1200, M = 72, pos = new Float32Array(N * M * 3), idx: number[] = [], ahead = Math.atan2(w.sun.z, w.sun.x);
  for (let r = 0; r < M; r++) for (let i = 0; i < N; i++) {
    const t = r / (M - 1), a = (i / N) * Math.PI * 2, R = 470 + 400 * t, x = Math.cos(a) * R, z = Math.sin(a) * R;
    const bend = noise(x / 90, z / 90) * 0.5, k = ridged(x / 250 + 9 + bend, z / 250 + 4 - bend);
    // The peaks step aside where the valley opens under the sun, and stand higher on its left.
    const off = Math.atan2(Math.sin(a - ahead), Math.cos(a - ahead)), open = w.sea ? 0.12 + 0.98 * THREE.MathUtils.smoothstep(Math.abs(off + 0.1), 0.2, 0.75) + (off < 0 ? 0.22 : 0) * THREE.MathUtils.smoothstep(-off, 0.25, 0.8) : 1;
    pos.set([x, -150 + t * 105 + (30 + 235 * t) * Math.min(k, 0.72 + (k - 0.72) * 0.6) ** 1.35 * open, z], (r * N + i) * 3);
  }
  for (let r = M - 1; r > 0; r--) for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, a = (r - 1) * N + i, b = (r - 1) * N + j, c = r * N + i, d = r * N + j;
    if ((r + i) & 1) idx.push(a, b, c, b, d, c); else idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(N * 5) < 0) for (let i = 0, n = g.attributes.normal; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthWrite: false, fog: false, transparent: true,
    uniforms: {
      sun: { value: new THREE.Vector3(w.sun.x, 0.62, w.sun.z * 0.35).normalize() }, real: { value: w.sun }, haze: { value: new THREE.Color(w.fog) }, glow: { value: new THREE.Color(w.glow) }, sea: { value: w.sea ? 1 : 0 },
      dim: { value: w.dim ? w.dim : w.night ? new THREE.Vector3(0.045, 0.075, 0.15) : new THREE.Vector3(1, 1, 1) },
    },
    vertexShader: 'varying vec3 p, n; void main(){ p = position; n = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 p, n; uniform vec3 sun, real, haze, glow, dim; uniform float sea; ${NOISE}
      void main() {
        float az = atan(p.z, p.x) * 60.;
        vec2 q = vec2(az, p.y * .1);
        float f = fbm(q * .7), g = fbm(vec2(q.x * 1.9 + p.y * .05, q.y * .9) + 3.);
        vec3 nn = normalize(normalize(n) + vec3(f - .5, (g - .5) * .5, g - .5) * 1.1);
        float steep = 1. - normalize(n).y;
        // Gullies run down the face and hold the snow.
        float gully = smoothstep(.56, .66, fbm(vec2(az * .55 + f * 2.2, p.y * .018 + 5.)) + (f - .5) * .25), rib = fbm(vec2(az * 1.5 + g * 2., p.y * .05));
        float rock = smoothstep(.2, .36, steep + (g - .5) * .7 + (f - .5) * .4 + (rib - .5) * .8) * (1. - gully * .92);
        float light = max(dot(nn, sun), 0.);
        vec3 snow = mix(vec3(.25, .39, .66), vec3(1., .95, .86), smoothstep(.2, .85, light));
        vec3 stone = mix(vec3(.008, .012, .024), vec3(.105, .08, .062), light * light) * (.25 + rib * 1.5);
        vec3 c = mix(snow, stone, rock * .97) * dim;
        float far = length(p.xz), s = max(dot(normalize(p), real), 0.);
        vec3 air = mix(haze, glow, pow(s, 7.) * .6 * step(.1, dim.x));
        c = mix(c, air, clamp(.02 + (far - 470.) / 400. * .15 + (1. - smoothstep(-125., -10., p.y)) * .5 + pow(s, 14.) * .3, 0., 1.));
        float mist = smoothstep(-85., -20., p.y + (noise(vec2(az * .16, p.y * .012)) - .5) * 55. + (noise(vec2(az * .5, p.y * .03)) - .5) * 18.);
        gl_FragColor = vec4(c, mix(1., mist, sea)); ${OUT} }`,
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
    uniforms: { sun: { value: w.sun }, up: { value: new THREE.Color(w.zenith) }, low: { value: new THREE.Color(w.horizon) }, mist: { value: new THREE.Color(w.fog) }, glow: { value: new THREE.Color(w.glow) }, night: { value: w.night ? 1 : 0 }, sea: { value: w.sea ? 1 : 0 }, polar: { value: w.aurora ? 1 : 0 } },
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 v; uniform vec3 sun, up, low, glow, mist; uniform float night, sea, polar; ${NOISE}
      float peaks(float a, float f) { float r = 1. - abs(noise(vec2(a * f, f)) * 2. - 1.), q = 1. - abs(noise(vec2(a * f * 2.7 + 5., f)) * 2. - 1.); return r * r * .7 + q * q * .22 + noise(vec2(a * f * 9., 2.)) * .08; }
      void main() {
        vec3 n = normalize(v); float h = max(n.y, 0.), s = max(dot(n, sun), 0.);
        vec3 c = mix(low, up, pow(smoothstep(0., .62, h), .55));
        vec3 air = mix(mist, glow, pow(s, 7.) * .55 * (1. - night));
        c = mix(c, air, smoothstep(.02, -.12, n.y)); // the valley: the same mist that swallows the far end of the hill
        if (sea > .5) {
          c = mix(c, air, exp(-h * 13.) * .65);
          float a = atan(n.z, n.x);
          // Ranges behind ranges, each one paler.
          for (int i = 0; i < 4; i++) {
            float k = float(i), top = (.058 - k * .012) * peaks(a + k * 3.1, 7. + k * 4.) * 1.5 + .012 - k * .006, edge = smoothstep(top + .0025, top - .0015, n.y);
            vec3 hill = mix(vec3(.17, .29, .50), vec3(.62, .74, .88), smoothstep(.4, 1., n.y / max(top, .001) + (noise(vec2(a * 160., n.y * 260.)) - .5) * 1.1) * .55);
            c = mix(c, mix(hill, air, .84 - (3. - k) * -.0 - (k) * .15 + pow(s, 8.) * .1), edge);
          }
          // The sea of clouds: billows lit from the sun's side, packed tighter towards the horizon.
          float y = max(-n.y + .004, .004); vec2 q = n.xz / (y + .02) * .8;
          float fade = smoothstep(.0, .16, y), b = fbm(q * 1.7 + 3.), b2 = fbm(q * 1.7 + 3. + normalize(sun.xz) * .28);
          vec3 cloud = mix(vec3(.27, .42, .70), vec3(1., .965, .90), smoothstep(-.12, .15, b - b2 + (b - .5) * .5));
          c = mix(c, mix(air, cloud, .45 + .55 * fade), smoothstep(.003, -.012, n.y + (b - .5) * .02));
        }
        vec2 q = n.xz / (n.y + .22);
        float cloud = smoothstep(.52, .8, fbm(q * mix(vec2(1.3, 2.4), vec2(1.1, 3.6), sea) + 4.)) * mix(1., .55, sea) * smoothstep(.02, .16, h) * (1. - smoothstep(.45, .9, h));
        c = mix(c, night > .5 ? vec3(.05, .07, .13) : vec3(.97, .98, 1.), cloud * .7);
        vec2 star = floor(n.xz / (n.y + .6) * 170.);
        if (polar > .5) {
          // Curtains of light: folded sheets, sharp below, fading upwards in rays.
          for (int i = 0; i < 3; i++) {
            float k = float(i); vec2 g = n.xz / (n.y + .16) * (.55 + k * .22);
            float wave = g.y + 1.15 + k * .75 + (noise(vec2(g.x * 1.1 + k * 7., 2.)) - .5) * 1.6 + (noise(vec2(g.x * 3.7, k)) - .5) * .5;
            float ray = .55 + .45 * noise(vec2(g.x * 34. + k * 5., 1.)) , sheet = smoothstep(-.015, .05, wave) * exp(-max(wave, 0.) * 1.9);
            c += mix(vec3(.10, .95, .52), vec3(.55, .22, .9), smoothstep(.05, .75, wave + k * .08)) * sheet * ray * (1.15 - k * .25) * smoothstep(.05, .2, h) * (.45 + .75 * noise(g * .8 + k * 3.));
          }
        }
        c += max(night, polar * .8) * step(.9965, hash(star)) * smoothstep(.05, .3, h) * (1. - cloud) * .8;
        c += glow * (pow(s, 10.) * mix(.22, .16, sea) + pow(s, 90.) * mix(.5, .3, sea) + sea * (pow(s, 4.) * .07 + pow(s, 400.) * .5)) * (1. - night * .75);
        if (polar < .5) c = mix(c, vec3(1.15, 1.12, 1.02), smoothstep(night > .5 ? .9992 : .9982, night > .5 ? .9995 : .9996, s));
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
  const front = new THREE.DirectionalLight(0xdfe9ff, w.front ?? 0); front.position.set(6, 9, 20);
  return { sun, front, fill: new THREE.HemisphereLight(w.above, w.below, w.fill), offset: w.lamp ?? (w.night ? new THREE.Vector3(-20, 44, -14) : new THREE.Vector3(-36, 32, -30)) };
}

/**
 * Snow: soft drifts beside the run, ridden flat on it, blue in the shade, and glittering when looked at against the sun.
 * The `side` attribute is metres from the centre line. At night only `lit` metres around x = 0 are under the lamps.
 */
export function snowMaterial(half: number, lit = 0, w: Weather = DAY, ice = false) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }), { powder, piste } = snowTextures(), real = SNOW_RELIEF();
  m.customProgramCacheKey = () => `snow ${half} ${lit} ${ice}`; // the numbers are written into the shader
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { powder: { value: powder }, piste: { value: piste }, real: { value: real }, toSun: { value: w.sun }, sunGlow: { value: new THREE.Color(w.glow).multiplyScalar(w.night ? 0.25 : 1) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float side; varying float vSide; varying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSide = side; vAt = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSide; varying vec3 vAt; uniform sampler2D powder, piste, real; uniform vec3 toSun, sunGlow; vec3 relief; float on, bare = 0.;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float far = length(vViewPosition); on = 1. - smoothstep(${(half - 1.6).toFixed(1)}, ${(half + 0.9).toFixed(1)}, abs(vSide));
        // Two scales turned against each other, so the eye finds no repeat.
        vec3 big = texture2D(powder, mat2(.83, -.56, .56, .83) * vAt.xz / 37.).xyz;
        relief = mix(texture2D(powder, vAt.xz / 10.).xyz * .62 + big * .38, texture2D(piste, vec2(vSide / 13., vAt.z / 17.) + (big.xy - .5) * .05).xyz * .68 + big * .32, on);
        ${ice ? `// The wind has swept the glacier bare in places: blue ice with white cracks.
        float worn = texture2D(powder, vAt.xz / 83.).z * .6 + texture2D(powder, vAt.zx / 31.).z * .4; bare = smoothstep(.515, .56, worn) * (.35 + .65 * on);
        vec2 vein = texture2D(powder, vAt.xz / 5.).xy - .5; float crackle = smoothstep(.035, .0, abs(vein.x)) * .5 + smoothstep(.02, .0, abs(vein.y)) * .35;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.25, .44, .58), vec3(.72, .84, .92), crackle + big.z * .4), bare * .75);` : ''}
        diffuseColor.rgb *= .84 + .32 * relief.z;
        ${lit ? `diffuseColor.rgb *= mix(.1, 1., 1. - smoothstep(${lit.toFixed(1)}, ${(lit * 2.6).toFixed(1)}, abs(vAt.x)));` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + (viewMatrix * vec4((relief.x - .5) * 2., 0., (relief.y - .5) * 2., 0.)).xyz * mix(1.9, 2.3, on) * mix(.62, .4, smoothstep(20., 90., far)));
        // The grain and crust of photographed snow, close by.
        vec3 crust = texture2D(real, vAt.xz / 2.3).xyz * 2. - 1.; float here = step(0., crust.z); // not before the picture has arrived
        vec3 wind = texture2D(real, mat2(.6, -.8, .8, .6) * vAt.xz / 7.1).xyz * 2. - 1.;
        normal = normalize(normal + (viewMatrix * vec4(crust.x * 1.1 + wind.x * 1.3, 0., -crust.y * 1.1 - wind.y * 1.3, 0.)).xyz * here * (1. - smoothstep(14., 60., far) * .8));`)
      .replace('#include <opaque_fragment>', `
        vec3 look = normalize(vAt - cameraPosition); float against = max(dot(look, normalize(toSun * vec3(1., .2, 1.))), 0.);
        // Light comes through the snow towards whoever faces the sun.
        outgoingLight += reflectedLight.directDiffuse * sunGlow * pow(against, 5.) * (.1 + bare * .6);
        // Each crystal flashes only from one spot, so they twinkle as the ride goes on.
        vec2 grain = vAt.xz * 9., cell = floor(grain); float id = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        float flash = smoothstep(.86, 1., sin(id * 90. + dot(cameraPosition.xz, vec2(2.1, 1.7)) + cell.y * .7)), near = 1. - smoothstep(6., 26., far);
        outgoingLight += reflectedLight.directDiffuse * step(.955, id) * flash * near * (.5 + 3.5 * pow(against, 3.)) * smoothstep(.36, .1, length(fract(grain) - .5 + (id - .5) * .3));
        #include <opaque_fragment>`);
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
