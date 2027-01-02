/** What hangs over the stadium: a ringed planet, two moons, a nebula, stars and ships passing by. */
import * as THREE from 'three';
import { mulberry } from '../yeti-run/course';

const texture = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
/** Soft noise that repeats after `w` cells sideways. */
function noise(seed: number, w: number, h: number) {
  const rnd = mulberry(seed), g = Float32Array.from({ length: w * (h + 1) }, rnd), s = (k: number) => k * k * (3 - 2 * k);
  return (u: number, v: number) => { const x = ((u % 1) + 1) % 1 * w, y = Math.min(0.9999, Math.max(0, v)) * h, i = Math.floor(x), j = Math.floor(y), a = s(x - i), b = s(y - j), at = (p: number, q: number) => g[(p % w) + q * w];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
}
function picture(w: number, h: number, f: (u: number, v: number) => readonly [number, number, number, number?]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!, d = x.createImageData(w, h);
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i += 4) { const [r, g, b, a = 255] = f(k / w, (j + 0.5) / h); d.data[i] = r; d.data[i + 1] = g; d.data[i + 2] = b; d.data[i + 3] = a; }
  x.putImageData(d, 0, 0); return c;
}

/** The sky itself: dark, with a nebula lying across it. Straight ahead (-z) is a quarter from the left edge. */
export function space() {
  const n1 = noise(3, 7, 4), n2 = noise(5, 16, 9), n3 = noise(9, 38, 20), n4 = noise(12, 84, 44);
  const c = picture(512, 256, (u, v) => {
    const f = n1(u, v) * 0.45 + n2(u, v) * 0.3 + n3(u, v) * 0.16 + n4(u, v) * 0.09, band = Math.exp(-(((v - 0.4 - Math.sin(u * 6.28 + 0.6) * 0.05) / 0.13) ** 2));
    const gas = Math.max(0, f - 0.34) * 2.6 * band, dust = Math.max(0, n2(u + 0.37, v) * 0.6 + n3(u, v) * 0.4 - 0.5) * 2.4 * band, hue = n1(u + 0.5, v);
    const k = Math.max(0, 1 - dust), h = Math.max(0, 1 - Math.abs(v - 0.5) * 4);
    return [6 + h * 8 + gas * (48 + 92 * hue) * k, 9 + h * 10 + gas * (62 + 34 * (1 - hue)) * k, 20 + h * 18 + gas * (112 - 30 * hue) * k];
  });
  const t = texture(c); t.mapping = THREE.EquirectangularReflectionMapping; return t;
}

const SUN = new THREE.Vector3(-0.78, 0.42, 0.46).normalize();
/** Lit by a far sun: a night side, a thin glow of air on the rim; the planet and its ring throw shadows on each other. */
function lit(map: THREE.Texture, o: { ring?: boolean; r: number; axis?: THREE.Vector3; air?: number }) {
  return new THREE.ShaderMaterial({
    transparent: !!o.ring, depthWrite: !o.ring, side: o.ring ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { map: { value: map }, sun: { value: SUN }, r: { value: o.r }, axis: { value: o.axis ?? new THREE.Vector3() }, air: { value: new THREE.Color(o.air ?? 0) } },
    vertexShader: 'varying vec2 vU; varying vec3 vN, vP, vE; void main() { vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz - modelMatrix[3].xyz; vN = normalize(mat3(modelMatrix) * normal); vE = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D map; uniform vec3 sun, axis, air; uniform float r; varying vec2 vU; varying vec3 vN, vP, vE;
      void main() { vec4 c = texture2D(map, vU);
        ${o.ring ? 'float b = dot(vP, sun), d = length(vP - b * sun); c.rgb *= mix(1., mix(.06, 1., smoothstep(r * .97, r * 1.03, d)), step(b, 0.));'
          : `vec3 n = normalize(vN); float l = smoothstep(-.12, .9, dot(n, sun)), rim = pow(1. - max(0., dot(n, vE)), 3.); float s = dot(axis, axis) > 0. ? -dot(vP, axis) / dot(sun, axis) : -1., q = length(vP + sun * s) / r;
        float shade = s > 0. ? smoothstep(1.28, 1.34, q) * (1. - smoothstep(2.2, 2.26, q)) * .55 : 0.; c.rgb = c.rgb * (l * (1. - shade) * 1.25 + .012) + air * rim * smoothstep(-.25, .5, dot(n, sun));`}
        gl_FragColor = c;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export class Galaxy extends THREE.Group {
  private ships: { o: THREE.Group; x: number; v: number }[] = []; private planet: THREE.Mesh; private moons: THREE.Mesh[] = [];
  constructor(glow: THREE.Texture) {
    super(); const rnd = mulberry(17);
    // A gas giant: bands torn by storms.
    const wave = noise(21, 10, 24), fine = noise(22, 60, 70), tint = noise(23, 1, 22), PAL = [[214, 186, 142], [176, 122, 78], [232, 216, 186], [140, 88, 62], [198, 158, 112]];
    const gas = texture(picture(512, 256, (u, v) => { const y = v + (wave(u, v) - 0.5) * 0.035 + (fine(u, v) - 0.5) * 0.012, k = tint(0, y) * 4.99, i = Math.floor(k), f = k - i, a = PAL[i], b = PAL[(i + 1) % 5], l = 0.86 + fine(u * 0.5, y) * 0.28; return [0, 1, 2].map((c) => (a[c] * (1 - f) + b[c] * f) * l) as [number, number, number]; }));
    const R = 15.5, axis = new THREE.Vector3(0.36, 1, 0.3).normalize(), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis), at = new THREE.Vector3(25, 31, -112);
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 40), lit(gas, { r: R, axis, air: 0x8fb4d8 })); this.planet.position.copy(at); this.planet.quaternion.copy(turn);
    const dust = noise(31, 1, 46), dust2 = noise(32, 1, 130);
    const rings = texture(picture(1, 512, (_, v) => { const d = dust(0, v) * 0.55 + dust2(0, v) * 0.45, gap = Math.abs(v - 0.36) < 0.028 ? 0.05 : 1, edge = Math.min(1, v * 9, (1 - v) * 14); return [226, 208, 180, 255 * Math.min(1, (0.25 + d * 0.95)) * gap * edge]; }));
    const g = new THREE.RingGeometry(R * 1.32, R * 2.22, 128, 1).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5, (Math.hypot(p.getX(i), p.getZ(i)) / R - 1.32) / 0.9);
    const ring = new THREE.Mesh(g, lit(rings, { ring: true, r: R })); ring.position.copy(at); ring.quaternion.copy(turn); this.add(this.planet, ring);
    const rock = noise(41, 14, 9), grit = noise(42, 70, 40), moon = texture(picture(256, 128, (u, v) => { const l = 105 + rock(u, v) * 90 + (grit(u, v) - 0.5) * 50; return [l, l * 0.96, l * 0.9]; }));
    for (const [x, y, z, r, air] of [[-36, 33, -112, 4, 0], [-14, 38, -118, 1.5, 0], [-60, 34, 96, 9, 0x54708c]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), lit(moon, { r, air })); m.position.set(x, y, z); this.moons.push(m); this.add(m); }
    const N = 1500, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const a = rnd() * 7, y = rnd() * 0.95 + 0.03, h = Math.sqrt(1 - y * y), b = 0.25 + rnd() ** 4 * 1.5, w = rnd(); pos.set([Math.cos(a) * h * 148, y * 148, Math.sin(a) * h * 148], i * 3); col.set([b * (0.8 + w * 0.2), b * 0.9, b * (1.1 - w * 0.25)], i * 3); }
    const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.BufferAttribute(pos, 3)); s.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.add(new THREE.Points(s, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false })));
    // Ships: a long hull with a bridge, lit windows and engines.
    const hull = new THREE.MeshStandardMaterial({ color: 0x8d949e, roughness: 0.5, metalness: 0.3 }), dark = new THREE.MeshStandardMaterial({ color: 0x3c424c, roughness: 0.6 }), win = new THREE.MeshBasicMaterial({ color: 0xffdf9a });
    for (const [x, y, z, k, v] of [[-50, 24, -84, 1, 2.1], [30, 19, -70, 0.55, -3.4], [70, 34, -100, 1.5, -1.3]]) {
      const o = new THREE.Group(), add = (w: THREE.BufferGeometry, m: THREE.Material, a = 0, b = 0, c = 0) => { const q = new THREE.Mesh(w, m); q.position.set(a, b, c); o.add(q); };
      add(new THREE.CylinderGeometry(0.35, 0.95, 7, 10).rotateZ(-Math.PI / 2).scale(1, 0.62, 1.1), hull, 0.6); add(new THREE.BoxGeometry(2.2, 0.55, 1), hull, -1.6, 0.75); add(new THREE.BoxGeometry(1, 0.35, 3.6), dark, -2.2, 0, 0); add(new THREE.BoxGeometry(5, 0.07, 1.72), win, -0.4, 0.06); add(new THREE.BoxGeometry(1.2, 0.12, 1.04), win, -1.3, 0.82);
      for (const e of [-1.5, 0, 1.5]) { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x8fc4ff, blending: THREE.AdditiveBlending, depthWrite: false })); f.scale.setScalar(e ? 1.5 : 2.3); f.position.set(-3.1, 0, e); o.add(f); }
      o.scale.setScalar(k); o.position.set(x, y, z); if (v < 0) o.rotation.y = Math.PI; this.ships.push({ o, x, v }); this.add(o);
    }
  }
  update(t: number) {
    this.planet.rotateY(0.0001); const W = 95;
    for (const s of this.ships) { s.o.position.x = ((s.x + t * s.v + W) % (2 * W) + 2 * W) % (2 * W) - W; s.o.rotation.x = Math.sin(t * 0.3 + s.x) * 0.06; }
  }
}
