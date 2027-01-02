import * as THREE from 'three';
import * as M from '../src/games/yeti-run/models';
import { COSTUMES, Jumper } from '../src/games/ski-jump/jumper';
import * as K from '../src/games/last-chance-keeper/models';
import { makeTree } from '../src/engine/nature';
import { Yeti, YetiMode } from '../src/games/yeti-run/yeti';
import { idleMotion } from '../src/engine/motion';

const q = new URLSearchParams(location.search);
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight); document.body.append(r.domElement);
r.shadowMap.enabled = true;
const scene = new THREE.Scene(); r.toneMapping = THREE.NeutralToneMapping; scene.background = new THREE.Color(0x9db9d8);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8877aa, 1.6));
const sun = new THREE.DirectionalLight(0xffe0c0, 2.4); sun.position.set(-4, 8, -6); scene.add(sun);
const fill = new THREE.DirectionalLight(0xffffff, 0.8); fill.position.set(4, 6, 8); scene.add(fill);

const idle = idleMotion();
const rider = (lean = 0, crouch = 0, up = false) => {
  const g = new M.Rider(), arm = { upper: { x: 0, y: 1 }, lower: { x: 0, y: 1 } };
  for (let i = 0; i < 40; i++) g.pose(lean, crouch, up ? arm : idle.left, up ? arm : idle.right, 0);
  return g;
};
const jumper = (tuck: number, fly: number, telemark: number, sit = 0, who = -1) => { const g = new Jumper(COSTUMES[who]); for (let i = 0; i < 40; i++) g.jump({ tuck, fly, telemark, tilt: 0, sit, slope: 0 }, idle.left, idle.right, 0); return g; };
const yeti = (mode: YetiMode, blow?: Yeti['blow']) => { const y = new Yeti(); if (blow) y.blow = blow; for (let i = 0; i < 60; i++) y.animate(i / 60 + Number(q.get('t') ?? 0), mode, !!blow || mode === 'run'); return y; };
const cheese = () => new THREE.Mesh(M.cheeseGeometry(), M.softMat);
const all: Record<string, () => THREE.Object3D> = {
  tree: makeTree, rock: M.makeRock, log: M.makeLog, arch: M.makeArch, ramp: M.makeRamp, sheep: M.makeSheep, cheese,
  rider: () => rider(), lean: () => rider(1), crouch: () => rider(0, 1), up: () => rider(0, 0, true),
  rail: M.makeRail, chair: () => new THREE.Mesh(M.chairGeometry(), M.softMat), switch: () => { const g = rider(); g.stance(-1); g.pose(0, 0.2, idle.left, idle.right, 0); return g; },
  grab: () => { const g = rider(0, 1); g.grab = 1; g.pose(0, 1, idle.left, idle.right, 0); return g; }, slide: () => { const g = rider(0, 0.5); g.slide = 1; g.pose(0, 0.5, idle.left, idle.right, 0); return g; },
  jtuck: () => jumper(1, 0, 0), jfly: () => jumper(0, 1, 0), jland: () => jumper(0, 0, 1), jsit: () => jumper(0.1, 0, 0, 1), jfall: () => { const g = new Jumper(); g.shod = false; g.tumble(5, 1, 0); return g; }, ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`j${i}`, () => jumper(0, 0, 0, 0, i)])),
  run: () => yeti('run'), roar: () => yeti('roar'), eat: () => yeti('eat'), stand: () => yeti('stand'),
  ...Object.fromEntries((['laugh', 'miss', 'tumble', 'pant', 'share', 'hug', 'sad'] as const).map((k) => [k, () => yeti(k)])),
  wind: () => yeti('run', { arm: 1, wind: 1, hit: 0 }), hit: () => yeti('run', { arm: 1, wind: 1, hit: 1 }), slam: () => yeti('run', { arm: 0, wind: 1, hit: 0 }), slammed: () => yeti('run', { arm: 0, wind: 1, hit: 1 }),
  keeper: K.makeKeeper, glove: () => K.makeGlove(1), ...Object.fromEntries((['halina', 'robot', 'alien', 'coach'] as const).flatMap((w) => [[w, () => K.makeRival(w)], [w + 'kick', () => { const p = K.makeRival(w); p.set(K.kicking(p, 0.15)); return p; }], [w + 'joy', () => { const p = K.makeRival(w); p.set(K.cheering(p, 0.3)); return p; }]])),
  dive: () => { const p = K.makeKeeper(); p.set(K.diving(p, { x: 1.8, y: 0.8 }, 0, 0)); return p; }, sad: () => { const p = K.makeKeeper(); p.set(K.despair(p, 0.3)); return p; },
  hut: M.makeHut, finish: M.makeFinish,
};
const names = q.get('m')?.split(',') ?? Object.keys(all);
const cols = Math.min(names.length, Math.ceil(Math.sqrt(names.length * 1.6))), rows = Math.ceil(names.length / cols);
const w = innerWidth / cols, h = innerHeight / rows, a = (Number(q.get('a') ?? 30) * Math.PI) / 180;
r.setScissorTest(true);
const shoot = () => names.forEach((n, i) => {
  const o = all[n](); scene.add(o);
  const s = new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere());
  const cam = new THREE.PerspectiveCamera(35, w / h, 0.1, 200);
  cam.position.set(Math.sin(a), 0.3, Math.cos(a)).multiplyScalar(s.radius * 3.4 / Number(q.get('z') ?? 1)); s.center.y += Number(q.get('y') ?? 0); cam.position.add(s.center); cam.lookAt(s.center);
  const x = (i % cols) * w, y = innerHeight - (Math.floor(i / cols) + 1) * h;
  r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.render(scene, cam); scene.remove(o);
});


shoot(); THREE.DefaultLoadingManager.onLoad = () => { shoot(); document.title = 'ok'; }; setTimeout(() => { shoot(); document.title = 'ok'; }, 4000); // photographs arrive a moment later
