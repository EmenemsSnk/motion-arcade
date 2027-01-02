import * as THREE from 'three';
import type { Stage } from '../../engine/stage';
import { cast } from '../cast';
import { Spray } from '../yeti-run/fx';
import { Person, Pose, Rival, cheering, despair, diving, guarding, kicking, makeBall, makeGlove, makeKeeper, makeRival, makeToilet, running, standing } from './models';
import { Frame, GOAL, KeeperEvent, KeeperSim, PLANE, RING, SPOT, Who } from './sim';
import { Stadium } from './stadium';

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const RUN = 0.8; // seconds of run-up
/** From when on the ring shows where the ball will arrive, as a part of the flight. */
const RING_AT: Record<Who, number> = { halina: 0.4, robot: 0.3, alien: 0.64, coach: 0.5 };

/** Makes a figure see-through as a whole: first its depth alone, then its colours, so that its own far side does not show. */
class Ghost {
  private parts: { m: THREE.Mesh; solid: THREE.Material; thin: THREE.Material; d: THREE.Mesh }[] = []; private alpha = 1;
  constructor(who: THREE.Object3D) {
    const depth = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }), thin = new Map<THREE.Material, THREE.Material>(), all: THREE.Mesh[] = [];
    who.traverse((o) => { if ((o as THREE.Mesh).isMesh) all.push(o as THREE.Mesh); });
    for (const m of all) {
      const solid = m.material as THREE.Material; let t = thin.get(solid);
      if (!t) { t = solid.clone(); t.onBeforeCompile = solid.onBeforeCompile; t.customProgramCacheKey = solid.customProgramCacheKey; t.transparent = true; t.depthWrite = false; t.forceSinglePass = true; thin.set(solid, t); }
      let d: THREE.Mesh; if (m instanceof THREE.SkinnedMesh) { const k = new THREE.SkinnedMesh(m.geometry, depth); k.bind(m.skeleton, m.bindMatrix); d = k; } else d = new THREE.Mesh(m.geometry, depth);
      d.frustumCulled = false; d.renderOrder = 3; d.visible = false; m.add(d); this.parts.push({ m, solid, thin: t, d });
    }
  }
  set(alpha: number) {
    for (const p of this.parts) p.d.geometry = p.m.geometry; // the files may come late
    if (alpha === this.alpha) return; this.alpha = alpha; const on = alpha < 0.99;
    for (const p of this.parts) { p.d.visible = on; p.m.material = on ? p.thin : p.solid; p.m.renderOrder = on ? 4 : 0; p.thin.opacity = alpha; }
  }
}

/** Draws the match. Only reads the sim. */
export class KeeperView {
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(60, 1, 0.1, 160);
  private stadium = new Stadium();
  private sun = new THREE.DirectionalLight(0xfff4e2, 2.6);
  private balls = [makeBall(), makeBall(), makeBall()];
  private gloves = [makeGlove(-1), makeGlove(1)];
  private keeper = makeKeeper();
  private rivals = new Map<Who, Rival>();
  private toilet = makeToilet();
  private spray = new Spray();
  private ghost = new Ghost(this.keeper);
  private take = 0;
  private ring: THREE.Mesh; private aura: THREE.Mesh;
  private t = 0; private frame = 0; private shake = 0; private phase = ''; private who = ''; private squeeze = 0; private see = 1;
  private pos = new THREE.Vector3(0, 3, -9); private look = new THREE.Vector3(0, 1, 0); private snap = true;

  constructor(private stage: Stage) {
    const s = this.scene; s.background = this.stadium.sky; s.backgroundIntensity = 0.9;
    this.sun.position.set(-7, 24, 9); this.sun.target.position.set(0, 0, -5); this.sun.castShadow = true;
    const c = this.sun.shadow; c.mapSize.set(1024, 1024); c.bias = -0.001; c.normalBias = 0.04; c.camera.left = -11; c.camera.right = 11; c.camera.top = 13; c.camera.bottom = -12; c.camera.far = 60;
    const back = new THREE.DirectionalLight(0xe6ecff, 1.9); back.position.set(9, 13, -24);
    const face = new THREE.DirectionalLight(0xfff1de, 0.9); face.position.set(4, 5, 14); s.add(face); // so that the shooters' faces are not in the dark
    s.add(this.stadium, this.sun, this.sun.target, back, new THREE.HemisphereLight(0xc6d2ff, 0x4f7a55, 1.25), ...this.balls, ...this.gloves, this.keeper, this.toilet, this.spray.points);
    this.toilet.position.set(5.6, 0, 0.9); this.toilet.rotation.y = 0.35;
    this.balls.forEach((b, i) => { if (i) { const m = (b.material as THREE.MeshStandardMaterial).clone(); m.transparent = true; b.material = m; b.castShadow = false; } });
    this.gloves.forEach((g) => g.scale.setScalar(1.3));
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.028, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, depthTest: false })); this.ring.renderOrder = 5;
    this.aura = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 12), new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.add(this.ring, this.aura); this.resized(); for (const who of ['halina', 'robot', 'alien', 'coach'] as const) cast(who); // so that nobody walks in undressed
  }

  resized() { this.cam.aspect = this.stage.w / this.stage.h; this.cam.updateProjectionMatrix(); }

  handle(e: KeeperEvent, sim: KeeperSim) {
    if (e === 'save') { this.stadium.cheer = sim.save === 'parry' ? 0.75 : 1; this.shake = 0.6; this.squeeze = 1; this.spray.emit(new THREE.Vector3(sim.ball.x, sim.ball.y, sim.ball.z), new THREE.Vector3(0, 1, -2), 2.2, 30); }
    else if (e === 'goal') this.stadium.goal(sim.ball);
    else if (e === 'won') this.stadium.cheer = 1;
    else if (e === 'over' && sim.won) this.stadium.cheer = 1;
  }

  private shooter(who: Who) {
    let r = this.rivals.get(who);
    if (!r) { this.rivals.set(who, r = makeRival(who)); r.rotation.y = Math.PI; this.scene.add(r); }
    if (this.who !== who) { this.who = who; this.rivals.forEach((o, k) => { o.visible = k === who; }); }
    return r;
  }

  render(sim: KeeperSim, dt: number) {
    this.t += dt; this.frame++;
    if (sim.phase !== this.phase) {
      const mine = (p: string) => p === 'aim' || p === 'flight' || p === 'after';
      if (!(mine(sim.phase) && mine(this.phase)) && sim.phase !== 'replay') this.snap = true;
      this.phase = sim.phase; this.take = 0;
    }
    if (sim.phase === 'replay' && sim.take !== this.take) { this.take = sim.take; this.snap = true; }
    const own = sim.phase === 'aim' || sim.phase === 'flight' || sim.phase === 'after', replay = sim.phase === 'replay' ? sim.frame() : null;
    if (sim.phase === 'over' || sim.phase === 'verdict' && sim.saved >= 3) this.stadium.cheer = Math.max(this.stadium.cheer, sim.won || sim.phase === 'verdict' ? 0.6 : 0.2);
    this.rival(sim); this.ballsAt(sim, replay, dt);

    // In play you look over your own shoulder: the gloves are solid, the rest of you lets the ball show through.
    this.person(sim, replay); this.see = own ? damp(this.see, sim.phase === 'after' && sim.save ? 1 : 0.42, sim.phase === 'after' ? 5 : 9, dt) : 1; this.ghost.set(this.see > 0.985 ? 1 : this.see); this.keeper.hands.forEach((h) => { h.visible = !own; });
    this.squeeze = damp(this.squeeze, 0, 6, dt);
    [sim.left, sim.right].forEach((g, i) => {
      const m = this.gloves[i], s = i ? 1 : -1; m.visible = own;
      m.position.set(g.x, g.y, PLANE + (sim.save && (sim.by === 'left') === !i ? this.squeeze * 0.18 : 0));
      let turn = this.keeper.hands[i].rotation.z - m.rotation.z; turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI; m.rotation.set(-0.12, s * -0.18, m.rotation.z + turn * Math.min(1, dt * 16 || 1));
    });
    // A caught ball stays between the gloves.
    if (replay && sim.save === 'catch' && sim.moment > 0) { const [l, r] = this.keeper.hands; this.balls[0].position.copy(l.position).lerp(r.position, 0.5).add(this.keeper.position); this.balls[0].position.z -= 0.16; }

    this.toilet.rotation.z = sim.phase === 'opening' ? Math.sin(this.t * 34) * 0.012 * Math.max(0, Math.sin(this.t * 3)) : 0;
    this.stadium.update(this.t, dt, this.frame); this.spray.update(dt);
    this.camera(sim, replay, dt);
    const r = this.stage.renderer; this.sun.castShadow = this.stage.shadows;
    r.shadowMap.needsUpdate = this.stage.shadows && this.frame % 2 === 0; this.stage.draw(this.scene, this.cam);
  }

  private rival(sim: KeeperSim) {
    const who = sim.who.id, r = this.shooter(who), alien = who === 'alien', stand = alien ? SPOT - 1.5 : SPOT - 3.4, spot = SPOT - 0.55; let z = stand, pose: Pose = standing(r, this.t);
    r.visible = sim.phase !== 'opening' && !(sim.phase === 'over' && sim.won);
    if (sim.phase === 'aim') {
      const left = sim.who.aim - sim.t, side = sim.shot!.target.x;
      if (alien) { const k = this.t * 5; pose.hands[0].set(-0.55, 1.35 + Math.sin(k) * 0.12, -0.45); pose.hands[1].set(0.55, 1.35 - Math.sin(k) * 0.12, -0.45); }
      else if (left < 0.13) { z = spot; pose = kicking(r, 0.4 * (1 - left / 0.13)); }
      else if (left < RUN) { const k = 1 - (left - 0.13) / (RUN - 0.13); z = lerp(stand, spot, k); pose = running(r, k * 3.4); }
      if (sim.shot!.feint) { // he looks and points the wrong way
        const f = sim.shot!.feint, k = smoothstep(sim.t, 0.35, 0.75); pose.look = f * 0.85 * k; if (left > RUN) pose.hands[f > 0 ? 0 : 1].lerp(new THREE.Vector3(-f * 0.75, 1.35, -0.3), k);
      }
      r.lamps.forEach((l, i) => { const col = i % 3 - 1, row = Math.floor(i / 3), on = sim.lamp && col === (Math.abs(side) < 1 ? 0 : Math.sign(side)) && row === +(sim.shot!.target.y > 1.2); (l.material as THREE.MeshBasicMaterial).color.set(on ? (Math.sin(this.t * 30) > -0.5 ? 0xffe14a : 0xff7a1a) : 0x2a3140); l.scale.setScalar(on ? 1.3 : 1); });
    } else if (sim.phase === 'flight') { z = alien ? stand : spot; pose = alien ? pose : kicking(r, Math.min(1, 0.4 + sim.t / 0.5 * 0.6)); if (alien) { const k = Math.min(1, sim.t * 6); pose.hands[0].set(-0.3, 1.3, -0.35 - 0.35 * k); pose.hands[1].set(0.3, 1.3, -0.35 - 0.35 * k); } }
    else if (sim.phase === 'after') { z = alien ? stand : spot; if (sim.t > 0.25) pose = sim.save ? despair(r, this.t) : cheering(r, this.t); }
    else if (sim.phase === 'verdict') { z = spot; pose = sim.saved >= 3 ? despair(r, this.t) : cheering(r, this.t); }
    else if (sim.phase === 'over') { z = spot; pose = cheering(r, this.t); }
    else if (sim.phase === 'intro') { z = lerp(stand - 1.6, stand, smoothstep(sim.t, 0, 1.2)); if (sim.t < 1.2) pose = running(r, sim.t * 2.4); else { pose.look = Math.sin(this.t * 1.5) * 0.15; const k = smoothstep(sim.t, 1.3, 1.7) - smoothstep(sim.t, 2.4, 2.8); pose.hands[1].lerp(new THREE.Vector3(0.5, r.look.hip + 0.95, -0.25 + Math.sin(this.t * 11) * 0.02), k); } }
    if (sim.phase !== 'aim') r.lamps.forEach((l, i) => (l.material as THREE.MeshBasicMaterial).color.set(sim.phase === 'intro' && Math.floor(this.t * 9) % 6 === i ? 0xffe14a : 0x2a3140));
    r.position.set(alien ? 0 : 0.2, 0, z); r.set(pose);
  }

  private ballsAt(sim: KeeperSim, replay: Frame | null, dt: number) {
    const [real, ...fake] = this.balls, alien = sim.who.id === 'alien'; real.visible = sim.phase !== 'opening' && sim.phase !== 'over'; fake.forEach((f) => { f.visible = false; });
    this.aura.visible = false; this.ring.visible = false;
    const b = replay ? replay.ball : sim.ball; real.position.set(b.x, b.y, b.z - (sim.save === 'catch' && sim.phase !== 'flight' ? 0.18 : 0));
    if (sim.phase === 'flight') real.rotation.x += dt * 16; else if (sim.phase === 'after' && sim.save !== 'catch') real.rotation.x += dt * 6; else if (replay) real.rotation.x += dt * 5;
    if (sim.phase === 'intro' || sim.phase === 'verdict') real.position.set(0, 0.2, SPOT);
    if (alien && (sim.phase === 'aim' || sim.phase === 'flight')) {
      const at = (slot: number, o: THREE.Object3D) => {
        const w = sim.swap, up = smoothstep(sim.t, 0, 0.5); let x = RING[slot], z = 0, y = 1.2 + Math.sin(this.t * 3 + slot) * 0.05;
        if (w && (slot === w.a || slot === w.b)) { const e = w.k * w.k * (3 - 2 * w.k), to = slot === w.a ? w.b : w.a; x = lerp(RING[slot], RING[to], e); z = Math.sin(Math.PI * e) * (slot === w.a ? 0.7 : -0.7); y += Math.sin(Math.PI * e) * (slot === w.a ? -0.25 : 0.45); }
        o.position.set(x, lerp(0.2, y, up), SPOT + z);
      };
      const mine = sim.slot(), others = [0, 1, 2].filter((i) => i !== mine);
      if (sim.phase === 'aim') {
        at(mine, real); fake.forEach((f, i) => { f.visible = true; (f.material as THREE.MeshStandardMaterial).opacity = 1; at(others[i], f); });
        this.aura.visible = sim.t < 1.15; this.aura.position.copy(real.position); this.aura.scale.setScalar(1.1 + Math.sin(this.t * 14) * 0.12);
      } else fake.forEach((f, i) => { const p = sim.path(sim.progress, sim.shot!.fakes[i], RING[others[i]]); f.visible = sim.fakes; f.position.set(p.x, p.y, p.z); f.rotation.x += dt * 16; (f.material as THREE.MeshStandardMaterial).opacity = Math.max(0, 0.9 - sim.progress * 0.9) * (Math.sin(this.t * 45 + i) > 0 ? 1 : 0.35); });
    }
    const u = sim.progress, from = RING_AT[sim.who.id];
    if (sim.phase === 'flight' && u > from) {
      const k = (u - from) / (1 - from); this.ring.visible = true; this.ring.position.set(sim.shot!.target.x, sim.shot!.target.y, PLANE); this.ring.scale.setScalar(lerp(2.1, 1, Math.min(1, k)));
      (this.ring.material as THREE.MeshBasicMaterial).opacity = Math.min(1, k * 4) * 0.9;
    }
  }

  /** The keeper seen from outside: arms follow the gloves, the body follows the arms. */
  private person(sim: KeeperSim, f: Frame | null) {
    const p: Person = this.keeper; let q = standing(p, this.t);
    p.position.set(0, 0, PLANE + 0.3); p.rotation.y = 0;
    if (f) {
      // The player only reached out; what the camera caught is the save a goalkeeper would have made of it.
      const b = sim.met3, one = sim.save === 'catch' ? 0 : sim.by === 'left' ? -1 : 1; q = diving(p, sim.save === 'body' ? { x: b.x, y: 1.2 } : b, sim.moment, sim.save === 'body' ? 0 : one);
    } else if (sim.phase === 'aim' || sim.phase === 'flight' || sim.phase === 'after') q = guarding(p, sim.left, sim.right, PLANE - p.position.z);
    else if (sim.phase === 'opening') {
      const k = smoothstep(sim.t, 2.4, 3.1); q.look = lerp(-0.9, 0, k); // looks at the toilet, then points at themselves: me?
      q.hands[1].lerp(new THREE.Vector3(0.06, 1.32, -0.24), k); q.hands[0].lerp(new THREE.Vector3(-0.55, 1.15, -0.2), k * 0.8);
    } else if (sim.phase === 'over') q = sim.won ? cheering(p, this.t) : despair(p, this.t);
    p.set(q);
  }

  private camera(sim: KeeperSim, replay: Frame | null, dt: number) {
    const tall = clamp(1.25 - this.cam.aspect, 0, 0.75) / 0.75, pos = new THREE.Vector3(), look = new THREE.Vector3(); let fov = 58, ease = 1 - Math.exp(-6 * dt);
    this.stadium.netOpacity = 0.85;
    if (sim.phase === 'opening') {
      const k = smoothstep(sim.t, 1.9, 2.9); pos.set(lerp(3.4, -0.5, k), lerp(1.7, 1.55, k), lerp(-5.4, -4, k) - tall * 0.8); look.set(lerp(5.1, 0, k), 1.15 - tall * 0.25, -0.5); fov = 48 + tall * 6; ease = 1;
    } else if (sim.phase === 'intro' || sim.phase === 'verdict' || (sim.phase === 'over' && !sim.won)) {
      const s = this.rivals.get(sim.who.id)!, h = (s.look.hip + s.look.neck) * s.look.scale, z = s.position.z, a = Math.sin(this.t * 0.5) * 0.5;
      pos.set(1 + a, h * 0.72, z + 4.6 + tall * 1.8); look.set(0.15, h * (0.66 - tall * 0.14), z); fov = 46 + tall * 6;
      if (sim.phase === 'intro') ease = 1 - Math.exp(-9 * dt);
    } else if (sim.phase === 'over') { const a = Math.sin(this.t * 0.4) * 0.6; pos.set(Math.sin(a) * 4.2, 1.5, PLANE - Math.cos(a) * (4 + tall)); look.set(0, 1.25 - tall * 0.3, PLANE); fov = 50; }
    else if (replay && sim.take) {
      // From the pitch, low and to the side: the whole goal with the keeper flying across it.
      const x = sim.met3.x, s = Math.sign(x) || 1, k = smoothstep(sim.moment, -0.4, 0.5); pos.set(-s * lerp(3.6, 2.5, k), 0.85, PLANE - 6.1 - tall * 4.5); look.set(x * 0.22 * (1 - tall), 1.2, 0); fov = 42 + tall * 36; ease = 1;
    } else {
      // Behind the goal, with both posts and the bar always in the picture. A narrow picture has to stand further back. The replay starts from the same place and comes in lower.
      const b = replay ? replay.ball : sim.ball, u = sim.phase === 'aim' ? 0 : sim.phase === 'flight' ? sim.progress : 1, x = clamp(b.x, -GOAL.half, GOAL.half) * u, back = lerp(5.3, 8.6, tall);
      pos.set(x * 0.16, lerp(1.95, 2.3, tall), back); look.set(x * 0.1, lerp(1.95, 1.7, tall), PLANE); fov = lerp(42, 80, tall); this.stadium.netOpacity = sim.phase === 'after' && !sim.save ? 0.5 : 0.13;
      if (replay) { const k = smoothstep(sim.moment, -0.75, 0); pos.set(x * 0.16 - Math.sign(x) * 1.2 * k, lerp(1.95, 1.1, k), back); look.y = lerp(1.95, 1.45, k); this.stadium.netOpacity = 0.3; }
      ease = 1 - Math.exp(-(sim.phase === 'aim' ? 5 : 9) * dt);
    }
    if (this.snap) { ease = 1; this.snap = false; this.cam.fov = fov; }
    this.pos.lerp(pos, ease); this.look.lerp(look, ease); this.shake = damp(this.shake, 0, 7, dt);
    this.stadium.near.visible = this.pos.z < 5; this.cam.position.copy(this.pos); this.cam.position.y += Math.sin(this.t * 55) * this.shake * 0.05;
    this.cam.lookAt(this.look); this.cam.fov = damp(this.cam.fov, fov, 6, dt || 1); this.cam.updateProjectionMatrix();
  }
}
