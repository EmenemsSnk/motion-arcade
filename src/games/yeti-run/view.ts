/** Draws Yeti Run. Reads the simulation, never changes it. */
import * as THREE from 'three';
import type { Arm, Motion } from '../../engine/motion';
import type { Stage } from '../../engine/stage';
import { MORNING, backdrop, lights } from '../../engine/outdoors';
import { HALF_WIDTH, Item, ROUTES, Route } from './course';
import { Scarf, Snowfall, Spray, Streaks, Track, pawShadow } from './fx';
import { Rider, cheeseGeometry, softMat, makeArch, makeLog, makeRail, makeRamp, makeRock, makeSheep } from './models';
import { makeTree } from '../../engine/nature';
import type { Sim, SimEvent } from './sim';
import { Yeti, YetiMode } from './yeti';
import { World, place as placeOn, slope as slopeOn } from './world';

/** menu: at the hut. intro: the Yeti finds out (0..1 in `intro`). ride: chase camera. end: camera circles. */
export type Shot = 'menu' | 'intro' | 'ride' | 'end';

const { lerp, clamp, smoothstep, damp } = THREE.MathUtils;
const MAKE = { tree: makeTree, rock: makeRock, log: makeLog, arch: makeArch, ramp: makeRamp, rail: makeRail, sheep: makeSheep };

/** Height of the kicker's surface s metres after its start. */
const kicker = (s: number) => (s <= 0 || s > 5 ? 0 : s < 3 ? (s / 3) * 0.55 : 0.55 + ((s - 3) / 2) * 0.8);

/** The free ride ends with a stop and a cheer. */
export const CHEER = 3.2;
/** How far short of the rider the beaten Yeti gives up, in metres. */
const SHORT = 4.6;
/** When things happen in the last scene, in seconds. Its captions follow the same clock. */
export const ENDING = { finish: { arrive: 2.6, pant: 2.6, share: 4.7, eat: 6.5, end: 8.2 }, caught: { lift: 0.7, hug: 2.1, down: 4.2, share: 4.7, eat: 6.2, end: 7.8 } };
/** How hard the rider brakes after the line. */
const BRAKE = 12;

interface Prop { item: Item; obj: THREE.Object3D; flung: number; /** Where a sheep dropped its rider. */ at?: number; x?: number }

export class YetiView {
  shot: Shot = 'menu';
  intro = 0;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(60, 1, 0.1, 1600);
  private route = ROUTES.forest;
  private worlds = new Map<Route, World>(); // built on first use
  private world = this.worldOf(this.route);
  private rider = new Rider();
  private yeti = new Yeti();
  private day = lights(MORNING, 27);
  private sunlight = this.day.sun;
  private snow = new Snowfall();
  private spray: Spray;
  private streaks = new Streaks();
  private track = new Track();
  private props: Prop[] = [];
  private proto = Object.fromEntries(Object.entries(MAKE).map(([k, f]) => [k, f() as THREE.Mesh])) as unknown as Record<keyof typeof MAKE, THREE.Mesh>;
  private cheeseG = cheeseGeometry();
  private cheeses = new THREE.InstancedMesh(this.cheeseG, softMat, 90);
  private thrown: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = [];

  private mirrorCam = new THREE.PerspectiveCamera(30, 3, 0.5, 1600);
  private mirrorRT = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });
  private mirrorQuad: THREE.Mesh;
  private mirrorScene = new THREE.Scene();
  private flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  private mirrorBox: { x: number; y: number; w: number; h: number } | null = null;

  private t = 0;
  private w = 1; private h = 1;
  private odd = false; private mirrorCold = true;
  private camX = 0; private camAt = new THREE.Vector3(); private camPos = new THREE.Vector3();
  private snap = true;
  private lift = 0;
  private shake = 0;
  /** Switched off for players it makes dizzy. */
  shakes = true;
  /** Where the camera's own ride has got to: it glides on when the rider is stopped dead. */
  private high = 0;
  private camD = 0; private camV = 0; private lastD = 0;
  /** 0..1: the camera has pulled back and the Yeti is in the picture. And the side he is on, sliding from -1 to 1. */
  chaseK = 0; private side = 1;
  private paw = pawShadow();
  private scarf = new Scarf();
  /** The fall being played: what was hit, and the snowball some of them end in. */
  private fell: Item['kind'] = 'log'; private whirl = 0;
  private ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.95, flatShading: true }));
  /** What the Yeti thinks of it all, for a while. */
  private mood: YetiMode = 'run'; private moodT = 0;
  /** Playing a ride back for a clip: no mirror, which belongs to the HUD. */
  replay = false;
  /** A cut to another part of the ride. */
  cue() { this.snap = true; this.track.clear(); this.scarf.clear(); this.rider.reset(); this.moodT = this.roarT = this.shake = 0; this.path = []; }
  /** Footsteps of the Yeti, for the sound. */
  get steps() { return this.yeti.steps; }
  private roarT = 0;
  private coast = 0; private coastV = 0;
  /** Seconds into the last scene, and since the results came up beside it. */
  endT = 0; panel = false; private panelT = 0;
  private path: number[] = [];

  constructor(private stage: Stage, private slot: HTMLElement) {
    this.spray = new Spray(stage.light ? 500 : 1100, stage.light ? 110 : 260);
    const s = this.scene;
    s.background = backdrop(stage.renderer, MORNING);
    s.fog = new THREE.Fog(MORNING.fog, 70, 340);
    s.add(this.world, this.rider, this.yeti, this.snow.points, this.spray.points, this.track.mesh, this.cheeses, this.paw, this.scarf.mesh, this.ball, this.spray.mist, this.streaks.lines);
    this.ball.castShadow = true; this.ball.visible = false;
    s.add(this.day.fill, this.day.front, this.sunlight, this.sunlight.target);
    this.cheeses.frustumCulled = false; this.cheeses.castShadow = true;

    this.mirrorQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: this.mirrorRT.texture, side: THREE.DoubleSide, depthTest: false }));
    this.mirrorQuad.scale.x = -1; // a mirror swaps left and right
    this.mirrorScene.add(this.mirrorQuad);
    this.resize();
  }

  private worldOf(r: Route) { if (!this.worlds.has(r)) this.worlds.set(r, new World(r)); return this.worlds.get(r)!; }
  private place(d: number, x: number, h = 0, out?: THREE.Vector3) { return placeOn(this.route, d, x, h, out); }
  private slope(d: number, x: number) { return slopeOn(this.route, d, x); }

  resize() {
    this.w = this.stage.w; this.h = this.stage.h;
    this.cam.aspect = this.w / this.h;
    const b = this.slot.getBoundingClientRect();
    this.mirrorBox = b.width > 4 && !this.replay ? { x: b.left, y: this.h - b.bottom, w: b.width, h: b.height } : null;
    if (this.mirrorBox) {
      const k = Math.min(this.stage.ratio, 1.5);
      this.mirrorRT.setSize(Math.round(b.width * k), Math.round(b.height * k));
      this.mirrorCam.aspect = b.width / b.height;
    }
  }

  reset(sim: Sim) {
    this.scene.remove(this.world); this.route = sim.route; this.world = this.worldOf(sim.route); this.scene.add(this.world);
    for (const p of this.props) this.scene.remove(p.obj);
    this.props = sim.items.filter((i) => i.kind !== 'cheese').map((item) => {
      const obj = this.proto[item.kind as keyof typeof MAKE].clone();
      this.place(item.d, item.x, 0, obj.position);
      if (item.kind === 'tree') { obj.scale.setScalar(0.95 + item.seed * 0.3); obj.rotation.y = item.seed * 6; }
      else if (item.kind === 'rock') obj.rotation.y = item.seed * 6;
      else obj.rotation.x = this.slope(item.d, item.x);
      obj.visible = false; this.scene.add(obj);
      return { item, obj, flung: 0 };
    });
    for (const c of this.thrown) this.scene.remove(c.m);
    this.thrown = []; this.track.clear(); this.path = [];
    this.lift = this.shake = this.roarT = this.coast = this.endT = this.panelT = 0; this.coastV = 0; this.panel = this.cut = false; this.rider.bib.visible = this.rider.food.visible = this.yeti.jam = false;
    this.camX = 0; this.snap = true; this.chaseK = 0; this.yeti.blow.wind = this.moodT = 0; this.paw.visible = this.ball.visible = false; this.rider.reset(); this.scarf.clear();
  }

  private feel(m: YetiMode, seconds: number) { this.mood = m; this.moodT = seconds; }

  handle(e: SimEvent, sim: Sim) {
    const p = this.rider.position;
    if (e.type === 'dodge') this.feel('miss', 0.75);
    else if (e.type === 'chase-end' && e.clean) this.feel('tumble', 1.6);
    else if (e.type === 'swiped') this.feel('laugh', 0.8);
    else if (e.type === 'crash') { this.feel('laugh', 1.5); this.fell = e.by; this.whirl = 0; }
    else if (e.type === 'fall') this.feel('laugh', 2.4);
    if (e.type === 'rail') this.shake = 0.15;
    else if (e.type === 'trip') { this.shake = 0.35; this.spray.emit(p, new THREE.Vector3(0, 2.6, -5), 2.6, 30); }
    else if (e.type === 'ramp') this.lift = kicker(4.99);
    else if (e.type === 'land') { this.rider.absorb(this.drop); this.spray.emit(p, new THREE.Vector3(0, 2, -sim.speed * 0.5), 3, 50); this.spray.cloud(p, sim.speed * 0.55, Math.min(1, 0.35 + this.drop / 9)); this.shake = Math.max(this.shake, 0.18); }
    else if (e.type === 'crash') { this.spray.settle(); if (e.by === 'tree') this.spray.emit(new THREE.Vector3(p.x, p.y + 5, p.z), new THREE.Vector3(0, -2, -sim.speed * 0.4), 5, 110); this.spray.emit(p, new THREE.Vector3(0, 3.5, -8), 5, 120); this.shake = 0.7; }
    else if (e.type === 'fall') { this.spray.emit(p, new THREE.Vector3(sim.vx, 4, -8), 5, 90); this.shake = 0.5; }
    else if (e.type === 'back') this.snap = true;
    else if (e.type === 'yeti-close' || e.type === 'chase') this.roarT = e.type === 'chase' ? 0.8 : 1.1;
    else if (e.type === 'swiped') { this.spray.emit(p, new THREE.Vector3(-e.side * 6, 3.5, -6), 4, 80); this.shake = 0.45; }
    else if (e.type === 'dodge') this.spray.emit(this.paw.position, new THREE.Vector3(0, 3, -sim.speed * 0.5), 4, 60);
    else if (e.type === 'throw') {
      for (let i = 0; i < 5; i++) {
        const m = new THREE.Mesh(this.cheeseG, this.cheeses.material); m.position.copy(p); m.position.y += 1.9;
        // Lands near the Yeti, wherever he is.
        const time = 0.95, to = this.yeti.position.clone().sub(m.position).multiplyScalar(1 / time);
        this.scene.add(m);
        this.thrown.push({ m, life: 1.7, v: new THREE.Vector3(to.x + (Math.random() - 0.5) * 3, to.y + 5.5, to.z - sim.speed * 0.4 + (Math.random() - 0.5) * 3) });
      }
    } else if (e.type === 'finish' || e.type === 'caught') { this.coastV = e.type === 'finish' ? sim.speed : 5; this.endT = 0; }
  }

  /** @param draw false moves everything on without drawing it */
  render(sim: Sim, motion: Motion, dt: number, draw = true) {
    this.t += dt;
    const over = sim.over !== null;
    if (over) { this.endT += dt; this.coast += this.coastV * dt; this.coastV = Math.max(0, this.coastV - (sim.over === 'finish' ? BRAKE : 7) * dt); if (this.panel) this.panelT += dt; }
    const d = sim.d + this.coast;
    this.moveRider(sim, motion, d, dt);
    const beside = sim.chase && sim.chase.phase !== 'exit' && !over;
    this.chaseK = this.shot === 'ride' ? damp(this.chaseK, beside ? 1 : 0, beside ? 2.6 : 2, dt) : damp(this.chaseK, 0, 3, dt);
    this.moveYeti(sim, d, dt);
    this.moveProps(sim, d, dt);
    this.moveCamera(sim, d, dt);
    this.world.update(d, this.t);
    this.snow.update(this.cam.position, this.t); this.streaks.update(this.cam, this.shot === 'ride' && !over && sim.crashT <= 0 ? sim.speed + (sim.air ? 2 : 0) : 0, this.t);
    this.spray.update(dt);
    for (const c of this.thrown) {
      c.life -= dt; c.v.y -= 11 * dt; c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += 9 * dt; c.m.rotation.z += 6 * dt;
      if (c.life <= 0) this.scene.remove(c.m);
    }
    this.thrown = this.thrown.filter((c) => c.life > 0);

    this.sunlight.target.position.copy(this.rider.position).add(new THREE.Vector3(0, 0, -14));
    this.sunlight.position.copy(this.sunlight.target.position).add(this.day.offset);

    if (!draw) return;
    const r = this.stage.renderer;
    // Shadows and the mirror take turns: nobody sees it, and each frame gets much cheaper.
    this.odd = !this.odd || dt === 0;
    this.sunlight.castShadow = this.stage.shadows;
    r.shadowMap.needsUpdate = this.stage.shadows && (this.odd || this.shot !== 'ride');
    // While he runs beside the rider there is nothing behind to show.
    const free = !!sim.route.shape.free, mirror = this.shot === 'ride' && !over && !sim.chase && !free ? this.mirrorBox : null;
    if (mirror && (!this.odd || dt === 0 || this.mirrorCold)) {
      this.mirrorCold = false;
      this.yeti.visible = true; this.rider.visible = this.scarf.mesh.visible = false; this.track.mesh.visible = true;
      this.aimMirror(sim);
      r.setRenderTarget(this.mirrorRT); r.clear(); r.render(this.scene, this.mirrorCam); r.setRenderTarget(null);
      this.rider.visible = this.scarf.mesh.visible = true;
    }
    if (mirror) {
      // Behind the chase camera there is nothing to see; up close he steps into the picture.
      this.yeti.visible = sim.gap < 4.5 || this.chaseK > 0.05;
    }
    if (free) this.yeti.visible = false;
    // The beam of a gate just ridden under would fill the picture.
    const beams = this.props.filter((p) => p.obj.visible && p.item.kind === 'arch' && Math.abs(this.cam.position.z - 1.6 - p.obj.position.z) < 2.4);
    for (const p of beams) p.obj.visible = false;
    this.stage.draw(this.scene, this.cam);
    for (const p of beams) p.obj.visible = true;
    if (mirror) {
      r.setViewport(mirror.x, mirror.y, mirror.w, mirror.h);
      r.render(this.mirrorScene, this.flatCam);
      r.setViewport(0, 0, this.w, this.h);
    }
    this.yeti.visible = true;
  }

  private moveRider(sim: Sim, m: Motion, d: number, dt: number) {
    const r = this.rider, x = sim.x;
    // The rules treat a kicker as a point, so ride up its surface here.
    if (!sim.air) {
      const ramp = this.props.find((p) => p.item.kind === 'ramp' && d > p.item.d - 5 && d <= p.item.d && Math.abs(x - p.item.x) < 1.9);
      this.lift = ramp ? kicker(d - ramp.item.d + 5) : damp(this.lift, 0, 14, dt);
    } else this.lift = damp(this.lift, 0, 1.6, dt);
    // The rules stop at the end of the run, so bring the rider down here.
    const h = sim.over ? Math.max(0, sim.h - this.endT ** 2 * 6) : sim.h;
    this.place(d, x, h + this.lift, r.position);
    const heading = (this.route.centre(d + 1) - this.route.centre(d - 1)) / 2 + (sim.over ? 0 : sim.vx / Math.max(8, sim.speed));
    r.rotation.set(this.slope(d, x) + (sim.air ? clamp(sim.vh * 0.03, -0.25, 0.25) : 0), -Math.atan(heading), 0, 'YXZ');

    const down = (sim.crashT > 0 || sim.fallT > 0) && !sim.over;
    r.spin.rotation.set(0, 0, 0); r.spin.scale.set(1, 1, 1); r.spin.position.set(0, 0.9, 0);
    if (sim.fallT > 0) r.spin.rotation.set(-this.t * 9, 0, this.t * 6);
    if (sim.trick && !sim.over) {
      const p = smoothstep(sim.trick.p, 0, 1) * Math.PI * 2;
      if (sim.trick.name === 'flip') r.spin.rotation.x = p; else if (sim.trick.name === 'spin') r.spin.rotation.y = -p * sim.trick.dir;
    }
    const k = sim.trick?.name === 'half' && !sim.over ? sim.trick : null;
    r.stance(sim.backwards ? -1 : 1, k ? smoothstep(k.p, 0, 1) : 0, k?.dir ?? 1);
    const grab = sim.trick?.name === 'grab' && !sim.over ? Math.sin(Math.min(1, sim.trick.p * 1.1) * Math.PI) ** 0.5 : 0;
    r.grab = damp(r.grab, grab || 0, 16, dt); r.slide = damp(r.slide, sim.rail ? 1 : 0, 12, dt);
    const tuck = sim.trick?.name === 'flip' ? 0.7 : grab ? 0.9 : sim.rail ? 0.5 : sim.air ? 0.4 : 0;
    // Caught on a log or a branch: the board stops, the body does not.
    this.hitch = sim.stuck ? Math.min(1, this.hitch + dt * 9) : damp(this.hitch, 0, 14, dt);
    if (sim.stuck === 'log') { r.spin.rotation.x -= this.hitch * 0.75; r.spin.position.z -= this.hitch * 0.35; } else if (sim.stuck) r.spin.rotation.x += this.hitch * 0.45;
    // A blow that landed: the rider spins on the spot and flails.
    const stun = sim.over ? 0 : sim.stunT / 0.8;
    if (stun > 0) { r.spin.rotation.z += Math.sin(stun * 14) * 0.5 * stun; r.spin.rotation.y += (1 - smoothstep(1 - stun, 0, 1)) * Math.PI * 2; }
    if (down && sim.fallT <= 0) this.tumble(sim, 1 - sim.crashT / 0.9); else this.ball.visible = false;
    if (sim.vh < 0) this.drop = -sim.vh;
    r.flail = damp(r.flail, sim.fallT > 0 || stun > 0 || sim.stuck ? 1 : down ? (this.fell === 'tree' ? 0.5 : 0.9) : 0, 14, dt);
    r.live(dt, sim.over ? 0 : sim.lean, sim.speed, sim.air, this.t);
    r.pose(sim.over ? 0 : sim.lean, Math.max(sim.crouch, tuck), m.left, m.right, this.t, down ? (this.fell === 'sheep' || this.fell === 'rock' ? 1 : 0.15) : 0);

    if (sim.over) this.riderEnds(sim, d, dt);
    r.updateMatrixWorld(); this.scarf.update(r.neck(new THREE.Vector3()), r.position.y - h - 1, this.t, dt);
    const ride = this.shot === 'ride' || this.shot === 'end';
    if (!ride || dt === 0) return;
    const speed = sim.over ? this.coastV : sim.speed, carve = Math.abs(sim.over ? 0 : sim.lean);
    this.track.add(d, sim.air || sim.rail || this.lift > 0.1 ? 0 : 0.62 + carve * 0.55, (dx) => this.place(d, x + dx, 0.035));
    if (sim.rail) { if (Math.random() < 0.6) this.spray.emit(r.position, new THREE.Vector3(0, 1, -speed * 0.6), 1.4, 1); }
    else if (!sim.air && speed > 3 && (carve > 0.25 || Math.random() < 0.3)) {
      const tail = this.place(d - 0.7, x, 0.05);
      // The edge throws a fan of snow to the outside of the turn, and a cloud hangs where it was.
      const fan = smoothstep(carve, 0.15, 0.7), out = -Math.sign(sim.lean), n = dt * 60;
      this.spray.emit(tail, new THREE.Vector3(out * (1 + fan * 5.5), 1.1 + fan * 3.4, -speed * 0.5), 0.8 + fan * 1.7, Math.ceil((1 + fan * 15) * n));
      if (fan > 0.1) this.spray.puff(tail, new THREE.Vector3(out * fan * 4.6, 1 + fan * 2.2, -speed * 0.62), 0.9, Math.ceil(fan * 2.6 * n), 0.8 + fan * 0.9);
    }
  }

  private moveYeti(sim: Sim, d: number, dt: number) {
    const y = this.yeti;
    this.roarT = Math.max(0, this.roarT - dt); this.moodT = Math.max(0, this.moodT - dt); this.paw.visible = false; y.rotation.x = 0;
    if (this.shot === 'menu' || this.shot === 'intro') {
      // Waiting by the hut door, bib on, fork ready.
      const k = this.shot === 'intro' ? smoothstep(this.intro, 0.62, 1) : 0;
      this.place(lerp(-7, -26, k), lerp(-7.6, 0, k), 0, y.position); y.rotation.y = lerp(-0.35, 0, k);
      y.animate(this.t, this.shot === 'intro' ? (k > 0.3 ? 'run' : this.intro > 0.12 ? 'roar' : 'stand') : 'stand');
      return;
    }
    if (sim.route.shape.free) return;
    if (sim.over) {
      this.yetiEnds(sim, d, dt); return;
    }
    // Follows the rider's own line, one gap behind.
    const i = Math.floor(sim.d / 2);
    for (let k = this.path.length; k <= i; k++) this.path.push(clamp(sim.x, -HALF_WIDTH, HALF_WIDTH));
    const x = this.path[clamp(Math.floor(sim.yetiD / 2), 0, i)] ?? 0;
    if (sim.chase) { this.runBeside(sim, dt); return; }
    y.blow.wind = 0;
    const beside = (1 - smoothstep(sim.gap, 3, 9)) * (sim.x > 0 ? -2.2 : 2.2);
    const at = this.place(sim.yetiD, x + beside), k = this.snap ? 1 : 0.2;
    y.position.set(lerp(y.position.x, at.x, k), at.y, at.z); y.rotation.y = 0;
    if (this.moodT > 0 && this.mood === 'tumble') { this.sprawl(sim); return; }
    y.look = 0; y.animate(this.t, sim.yetiEatT > 0 ? 'eat' : this.roarT > 0 ? 'roar' : this.moodT > 0 ? this.mood : 'run', sim.yetiEatT <= 0 && !(sim.fallT > 0));
  }

  private drop = 0; private hitch = 0;
  /** A different way to end up in the snow for each thing that can be hit. p runs 0..1, and the rider is back on the board at the end. */
  private tumble(sim: Sim, p: number) {
    const r = this.rider, s = r.spin, up = smoothstep(p, 0.82, 1), wob = Math.sin(this.t * 26);
    this.ball.visible = false;
    switch (this.fell) {
      case 'tree': { // flat against the trunk, slides down it, then goes over backwards like a plank
        const stick = 1 - smoothstep(p, 0.3, 0.4), fall = smoothstep(p, 0.34, 0.62) ** 2 * (1 - up);
        s.scale.set(1 + 0.3 * stick, 1 + 0.06 * stick, 1 - 0.6 * stick); s.rotation.x = fall * Math.PI * 0.5; s.rotation.z = stick * wob * 0.05;
        s.position.y = lerp(0.9 + stick * 0.35, 0.3, fall); s.position.z = -stick * 0.3; break;
      }
      case 'arch': { // the branch stops the head, the feet go on: flat on the back, spinning like a beetle
        const over = smoothstep(p, 0, 0.22) * (1 - up);
        s.rotation.x = over * Math.PI * 0.55; s.position.y = lerp(0.9, 0.35, over) + Math.sin(Math.min(1, p / 0.22) * Math.PI) * 0.7;
        r.rotation.y += smoothstep(p, 0.12, 0.9) * Math.PI * 4; break;
      }
      case 'rock': { // rolls up into a snowball with a rider in it
        const size = smoothstep(p, 0.05, 0.55) * (1 - smoothstep(p, 0.86, 0.92));
        s.rotation.x = -p * Math.PI * 6; s.position.y = 0.9 + size * 0.15;
        this.ball.visible = size > 0.08; this.ball.position.copy(r.position); this.ball.position.y += 0.75 + size * 0.2; this.ball.rotation.x = s.rotation.x; this.ball.scale.setScalar(0.35 + size * 0.6);
        if (p > 0.88 && this.whirl < 1) { this.whirl = 1; this.spray.emit(r.position, new THREE.Vector3(0, 4, -5), 6, 90); }
        break;
      }
      case 'sheep': // the sheep gives a lift, facing the wrong way
        s.position.y = 0.9 + 0.75 * (1 - up) + Math.abs(Math.sin(this.t * 13)) * 0.22; r.rotation.y += Math.PI * smoothstep(p, 0, 0.12) * (1 - up); s.rotation.z = wob * 0.12; break;
      default: { // trips, and slides on the belly like a penguin, legs in the air
        const dive = smoothstep(p, 0, 0.2) * (1 - up);
        s.rotation.x = -dive * Math.PI * 0.56; s.position.y = lerp(0.9, 0.34, dive) + Math.sin(Math.min(1, p / 0.3) * Math.PI) * 0.95; s.rotation.z = wob * 0.1 * dive;
        if (p > 0.2 && p < 0.8) this.spray.emit(r.position, new THREE.Vector3(0, 1.8, -sim.speed * 0.3), 2.4, 4);
      }
    }
  }

  /** The chase scene: he runs next to the rider, draws back and strikes. */
  private runBeside(sim: Sim, dt: number) {
    const y = this.yeti, k = sim.chase!, tall = this.tall, warn = k.phase === 'warn', strike = k.phase === 'strike', p = k.t / k.time;
    this.side = k.phase === 'enter' ? k.stand : damp(this.side, k.stand, 7, dt);
    const crossing = 1 - Math.abs(this.side), out = (strike && k.side ? lerp(3.1, 2.3, Math.sin(p * Math.PI)) : 3.1) - tall * 0.9;
    const x = lerp(this.path[clamp(Math.floor(sim.yetiD / 2), 0, this.path.length - 1)] ?? sim.x, sim.x, smoothstep(sim.gap, 14, 4) || 0);
    const at = this.place(sim.yetiD - crossing * 1.6, (sim.gap > 14 ? x : sim.x) + this.side * out);
    y.position.set(damp(y.position.x, at.x, this.snap ? 1e3 : 12, dt || 1), at.y, at.z);
    y.rotation.y = damp(y.rotation.y, this.side * 0.85 * this.chaseK, 8, dt);
    // He stands on the left, so he hits with the right, and the other way round.
    y.blow.arm = k.side ? (-k.side as 1 | -1) : 0;
    y.blow.wind = warn ? smoothstep(p, 0, 0.45) : strike ? 1 : Math.max(0, y.blow.wind - dt * 4);
    y.blow.hit = strike ? smoothstep(p, 0, 0.55) : 0;
    y.look = -this.side * 0.85 * this.chaseK;
    if (k.phase === 'exit' && this.moodT > 0 && this.mood === 'tumble') this.sprawl(sim);
    else y.animate(this.t, sim.yetiEatT > 0 ? 'eat' : warn || strike ? 'run' : this.roarT > 0 ? 'roar' : this.moodT > 0 ? this.mood : 'run', sim.yetiEatT <= 0);
    if (warn || strike) { // the paw's shadow creeps over the spot the rider has to leave
      const s = this.paw, grow = warn ? smoothstep(p, 0, 0.8) : 1;
      this.place(sim.d - 0.2, sim.x + k.side * lerp(2.1, 0.9, grow), 0.06, s.position);
      s.rotation.set(this.slope(sim.d, sim.x), -k.side * 1.1, 0, 'YXZ'); s.scale.setScalar(lerp(1.6, 4, grow));
      (s.material as THREE.MeshBasicMaterial).opacity = strike ? 0.93 * (1 - p) : lerp(0.3, 0.93, grow) * (0.85 + 0.15 * Math.sin(this.t * 20)); s.visible = true;
    }
    if (dt && y.steps !== this.stepped) { // snow from under his feet
      const foot = y.position.clone(); foot.x += (y.steps & 1 ? 0.45 : -0.45);
      this.spray.emit(foot, new THREE.Vector3(0, 2.6, -sim.speed * 0.35), 2.6, 16); this.shake = Math.max(this.shake, 0.07);
    }
    this.stepped = y.steps;
  }
  private stepped = 0;
  /** Missed every time: he trips over his own feet and ploughs on in a cloud of snow. */
  private sprawl(sim: Sim) {
    const y = this.yeti, p = 1 - this.moodT / 1.6, down = smoothstep(p, 0, 0.25) * (1 - smoothstep(p, 0.8, 1));
    y.animate(this.t, p > 0.85 ? 'run' : 'tumble', p > 0.85); y.rotation.x = -down * 1.35; y.position.y += down * 0.5 + Math.sin(Math.min(1, p / 0.25) * Math.PI) * 0.5;
    if (down > 0.5) this.spray.emit(y.position, new THREE.Vector3(0, 3, -sim.speed * 0.4), 4, 5);
  }
  /** 1 on an upright phone. */
  private get tall() { return clamp(1.25 - this.cam.aspect, 0, 0.75) / 0.75; }

  /** Where the two of them meet at the end. */
  private get meet() { return this.sideEnd * 2.15; }
  private sideEnd: 1 | -1 = 1; private cut = false;
  /** He runs up behind, and it turns out he only wanted company for dinner. */
  private yetiEnds(sim: Sim, d: number, dt: number) {
    const y = this.yeti, t = this.endT; y.look = 0; y.blow.wind = 0;
    if (t < 0.05) this.sideEnd = sim.x > 0 ? -1 : 1;
    if (sim.over === 'finish') {
      const E = ENDING.finish, stop = sim.d + sim.speed ** 2 / (2 * BRAKE) - SHORT, p = clamp(t / E.arrive, 0, 1), from = sim.d - Math.min(sim.gap, 34);
      this.place(lerp(from, stop, 1 - (1 - p) ** 1.7), sim.x + this.meet * 1.1 * smoothstep(p, 0.2, 0.9), 0, y.position);
      // The rider has won: he runs out of breath well short, and says so from there.
      y.rotation.y = this.sideEnd * 0.3 * smoothstep(t, E.arrive - 0.3, E.arrive + 0.5);
      y.look = t > E.arrive ? this.sideEnd * 0.3 : 0; y.jam = t > E.share - 0.3;
      y.animate(this.t, t < E.arrive ? 'run' : t < E.share ? 'pant' : t < E.eat ? 'share' : 'eat');
      if (dt && t < E.arrive && y.steps !== this.stepped) { this.spray.emit(y.position, new THREE.Vector3(0, 2.4, -4), 2.6, 16); this.stepped = y.steps; }
      return;
    }
    const E = ENDING.caught, from = sim.d - sim.gap, apart = smoothstep(t, E.down, E.down + 0.5);
    this.place(lerp(from, d - 1.05, smoothstep(t, 0, 0.5)) + apart * 0.9, sim.x + this.meet * 0.9 * apart, 0, y.position);
    y.rotation.y = this.sideEnd * 0.6 * apart; y.look = this.sideEnd * 0.4 * apart;
    y.animate(this.t, t < 0.45 ? 'run' : t < E.hug ? 'grab' : t < E.down ? 'hug' : t < E.eat ? 'share' : 'eat');
    if (t > E.hug && t < E.down) y.rotation.z = Math.sin(this.t * 5) * 0.09; else y.rotation.z = 0;
  }
  private riderEnds(sim: Sim, d: number, dt: number) {
    const r = this.rider, t = this.endT, won = sim.over === 'finish', E = won ? ENDING.finish : ENDING.caught, eat = t > E.eat;
    const arm = (ux: number, uy: number, lx: number, ly: number): [Arm, Arm] => [-1, 1].map((s) => { const a = Math.hypot(ux, uy), b = Math.hypot(lx, ly); return { upper: { x: s * ux / a, y: uy / a }, lower: { x: s * lx / b, y: ly / b } }; }) as [Arm, Arm];
    let arms = arm(0.45, -0.9, 0.35, -0.94), crouch = 0.1, slide = 0;
    if (won) {
      slide = smoothstep(t, 0.15, 0.6); // stops with the board across
      if (this.coastV > 1 && dt) this.spray.emit(this.place(d + 0.4, sim.x, 0.05), new THREE.Vector3(0, 2.6, -this.coastV * 0.5), 3, 9);
      if (t > 0.3 && t < (sim.route.shape.free ? 99 : ENDING.finish.share)) { arms = arm(0.5, 0.85, 0.15, 1); const hop = Math.abs(Math.sin(t * 6)) * smoothstep(t, 1.2, 1.6); r.position.y += hop * 0.22; crouch = 0.25 * (1 - hop); }
    } else {
      const lift = smoothstep(t, ENDING.caught.lift, ENDING.caught.lift + 0.4) * (1 - smoothstep(t, ENDING.caught.down, ENDING.caught.down + 0.45)), hug = t > ENDING.caught.hug && t < ENDING.caught.down;
      r.position.x += this.sideEnd * -0.3 * lift; r.position.y += lift * (0.6 + (hug ? Math.sin(this.t * 5) * 0.06 : 0)); r.spin.rotation.z = lift * Math.sin(this.t * (hug ? 5 : 19)) * (hug ? 0.12 : 0.1);
      if (lift > 0.3) { if (hug) { arms = arm(0.95, 0.1, 0.9, 0.45); r.spin.scale.set(0.84, 1.05, 0.9); } else r.flail = 0.9; crouch = hug ? 0.05 : 0.45; }
      r.bib.visible = t > ENDING.caught.share;
    }
    const dines = !sim.route.shape.free; r.food.visible = dines && t > E.eat - 0.35;
    if (eat && dines) { const bite = Math.sin(this.t * 9); arms = [arms[0], { upper: { x: 0.5, y: -0.87 }, lower: { x: -0.55 - bite * 0.05, y: 0.83 } }]; }
    r.slide = damp(r.slide, slide, 9, dt); r.pose(0, crouch, arms[0], arms[1], this.t, 0);
  }

  private moveProps(sim: Sim, d: number, dt: number) {
    for (const p of this.props) {
      const o = p.item;
      p.obj.visible = o.d > d - 70 && o.d < d + 215 && !(sim.over && o.d > d - 5 && o.d < d + 16);
      if (o.hit && o.kind !== 'sheep' && p.obj.visible && sim.d > o.d) { // knocked over or gone, so it never stands between the camera and the rider
        p.flung += dt; const f = Math.min(1, p.flung / 0.4), side = o.x > sim.x ? 1 : -1;
        if (o.kind === 'tree') { p.obj.rotation.set(-0.3 * f, 0, -side * f * f * 1.5); p.obj.position.y = this.place(o.d, o.x).y + f * 0.3; p.obj.scale.setScalar(Math.max(0.01, 1.1 - Math.max(0, p.flung - 0.2) * 3)); }
        else if (o.kind === 'rock') p.obj.scale.setScalar(Math.max(0.01, 1 - f));
        continue;
      }
      if (!p.obj.visible || o.kind !== 'sheep') continue;
      if (o.hit && sim.crashT > 0 && this.fell === 'sheep' && !p.flung && Math.abs(o.d - sim.d) < 12) { // under the rider
        p.obj.position.copy(this.rider.position); p.obj.position.y += Math.abs(Math.sin(this.t * 13)) * 0.22; p.obj.rotation.set(this.slope(d, sim.x), Math.PI / 2, 0, 'YXZ'); p.at = d; p.x = sim.x; continue;
      }
      if (o.hit) p.flung += dt;
      const f = p.flung, hop = f ? Math.max(0, 7 * f - 6 * f * f) : Math.abs(Math.sin(this.t * 7 + o.seed * 9)) * 0.22;
      this.place(p.at ?? o.d, (p.x ?? o.x) + (p.at ? f * 2.5 : 0), hop, p.obj.position);
      p.obj.rotation.set(this.slope(o.d, o.x), o.v > 0 ? 0 : Math.PI, f && hop > 0 ? f * 9 : 0, 'YXZ');
    }
    let n = 0;
    const q = new THREE.Quaternion(), m = new THREE.Matrix4(), s = new THREE.Vector3(1.15, 1.15, 1.15), pos = new THREE.Vector3();
    for (const o of sim.items) {
      if (o.kind !== 'cheese' || o.hit || o.d < d - 9 || o.d > d + 150 || n >= 90) continue;
      q.setFromEuler(new THREE.Euler(0, this.t * 2.6 + o.d, 0.5));
      this.cheeses.setMatrixAt(n++, m.compose(this.place(o.d, o.x, o.h + 0.95 + Math.sin(this.t * 3 + o.d) * 0.1, pos), q, s));
    }
    this.cheeses.count = n; this.cheeses.instanceMatrix.needsUpdate = true;
  }

  private moveCamera(sim: Sim, d: number, dt: number) {
    const tall = this.tall, K = smoothstep(this.chaseK, 0, 1);
    const pos = new THREE.Vector3(), at = new THREE.Vector3();
    let fov = 58, ease = 1;
    if (this.snap || Math.abs(d - this.camD) > 12) { this.camD = d; this.camV = sim.speed; }
    else if (dt) { this.camV = damp(this.camV, clamp((d - this.lastD) / dt, 0, 40), 9, dt); this.camD = damp(this.camD + this.camV * dt, d, 6, dt); }
    this.lastD = d; const c = this.camD;
    const chase = () => {
      const back = 6.6 + tall * 3.2 + K * (2.7 + tall * 1.2), wide = HALF_WIDTH - 1.5, near = 0.8 + tall * 0.17; // a narrow picture has to keep closer to the rider
      this.camX = this.snap ? sim.x * near : damp(this.camX, clamp(sim.x * near, -wide, wide), 5 + tall * 4, dt);
      this.place(c - back, this.camX + this.side * K * (0.5 + tall * 0.5), 2.5 + tall * 1.3 + K * 1.1, pos);
      pos.y = Math.max(pos.y, this.rider.position.y + 2.6 + tall * 1.4 + K * 1.1) + (sim.h + this.lift) * 0.25;
      this.place(c + 13, this.camX * (0.75 + tall * 0.13) + sim.x * 0.15 + this.side * K * (0.5 + tall * 0.7), 0.9, at);
      at.y += (sim.h + this.lift) * 0.4;
      // A rider who fell over a log lies behind it: look over the top.
      this.high = damp(this.high, this.fell === 'log' && sim.crashT > 0 ? 1 : 0, 9, dt); pos.y += this.high * 2.3; at.lerp(this.rider.position, this.high * 0.55);
      if (sim.fallT > 0) { // swing out over the valley and look back at the tumble
        const r = this.rider.position;
        pos.set(r.x + Math.sign(sim.x) * 3.5, r.y + 4.5, r.z + 7.5); at.copy(r); ease = 1 - Math.exp(-7 * dt);
      }
      fov = lerp(60, 74, tall) + clamp((sim.speed - 18) * 0.9, 0, 9);
    };
    if (this.shot === 'menu') {
      const a = Math.sin(this.t * 0.12) * 0.16;
      this.place(9.5 + tall * 3, 4.6 - tall * 3.5 + a * 9, 1.9, pos); this.place(-6, lerp(1.2, -2.4, tall), 2.3 - tall * 1.2, at); fov = lerp(48, 62, tall);
    } else if (this.shot === 'intro') {
      const k = smoothstep(this.intro, 0.5, 0.95);
      chase();
      const p2 = this.place(1.5, -5.4, 2.1), a2 = this.place(-7, -7.6, 2.4), swing = Math.sin(k * Math.PI);
      const f2 = lerp(42, 58, tall);
      pos.lerpVectors(p2, pos, k); pos.x += swing * 4; pos.y += swing * 1.2;
      at.lerpVectors(a2, at, k); at.x += swing * 7; fov = lerp(f2, fov, k);
    } else if (this.shot === 'end') {
      const won = sim.over === 'finish';
      if (this.endT < (won ? 0.45 : 0.3)) { chase(); ease = 1 - Math.exp(-7 * dt); }
      else { // a cut, not a flight around them: from in front, with him charging up behind
        if (!this.cut) { this.cut = this.snap = true; }
        const stop = won ? sim.d + sim.speed ** 2 / (2 * BRAKE) : sim.d + 1.8, near = smoothstep(this.endT, won ? 1.6 : 0.4, won ? 4.6 : 2.4), R = lerp(8.2, 6.1, near) + tall * 2.9;
        this.place(stop + R, sim.x + this.sideEnd * (1.1 + 1.2 * near) - this.sideEnd * 2.4 * (1 - tall) * Math.sin(this.endT * 0.16), 1, pos); this.place(stop, sim.x + (sim.route.shape.free ? 0 : this.meet * 0.5) * (won ? near : smoothstep(this.endT, 4, 5)), 0, at);
        pos.y = Math.max(pos.y, at.y + 1.3); at.y += 1.6 - tall * 0.25; fov = 46 + tall * 17;
      }
    } else chase();
    if (this.snap) { this.camPos.copy(pos); this.camAt.copy(at); this.snap = false; }
    this.camPos.lerp(pos, ease); this.camAt.lerp(at, ease);
    this.shake = damp(this.shake, 0, 6, dt);
    this.cam.position.copy(this.camPos);
    if (this.shakes) { const s = Math.min(this.shake, 0.4); this.cam.position.y += Math.sin(this.t * 44) * s * 0.22; this.cam.position.x += Math.sin(this.t * 35) * s * 0.14; }
    this.cam.up.set(this.shot === 'ride' && this.shakes ? sim.lean * 0.045 * (1 - K * 0.7) : 0, 1, 0);
    this.cam.lookAt(this.camAt);
    if (Math.abs(this.cam.fov - fov) > 0.01) this.cam.fov = this.shot === 'ride' ? damp(this.cam.fov, fov, 4, dt) : fov;
    // Slides the picture aside so the panel does not cover the characters.
    const aside = this.shot === 'menu' ? 1 : this.shot === 'end' ? smoothstep(this.panelT, 0, 0.8) : 0;
    const upright = this.w < this.h;
    if (aside) this.cam.setViewOffset(this.w, this.h, upright || this.shot === 'menu' ? 0 : -0.2 * aside * this.w, upright ? 0.24 * aside * this.h : 0, this.w, this.h);
    else if (this.cam.view) this.cam.clearViewOffset();
    this.cam.updateProjectionMatrix();
  }

  private aimMirror(sim: Sim) {
    const c = this.mirrorCam, y = this.yeti.position, r = sim.fallT > 0 ? this.place(sim.d, Math.sign(sim.x) * 7) : this.rider.position;
    c.position.set(lerp(r.x, y.x, 0.35), r.y + 3 + (sim.air ? 0 : 0.2), r.z + 0.4);
    c.lookAt(lerp(r.x, y.x, 0.8), y.y + 1.7, y.z);
    // Zooms with distance so he is always readable, and still grows as he closes in.
    const dist = c.position.distanceTo(y);
    c.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(lerp(3.6, 4.1, clamp(dist / 45, 0, 1)) / dist)), 9, 62);
    c.near = clamp(sim.gap * 0.5, 0.5, 7); // a log just passed would fill the mirror
    c.updateProjectionMatrix();
  }
}
