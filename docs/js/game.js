import * as THREE from 'three';
import { World } from './world.js';
import { clamp, lerp, rng } from './track.js';
import { Car, collide, drive, aim, wrapA } from './car.js';
import { makeVehicle, VEHICLES, GADGETS, PAINTS, specOf } from './vehicles.js';

const STEP = 1 / 60, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const RIVALS = ['Dez', 'Mina', 'Rook', 'Pixie', 'Gus', 'Zahra', 'Tank', 'Lulu'];

class Particles {
  constructor(scene, n, additive) {
    this.n = n; this.i = 0; this.d = Array.from({ length: n }, () => ({ life: 0, max: 1, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, s: 0, g: 0, grow: 0 }));
    const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.siz = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('c', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('s', new THREE.BufferAttribute(this.siz, 1));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { h: { value: 600 } }, vertexShader: 'attribute vec4 c; attribute float s; varying vec4 v; uniform float h; void main(){ v=c; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(s*h/max(-p.z,.5),260.); }', fragmentShader: 'varying vec4 v; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.||v.a<.004) discard; gl_FragColor=vec4(v.rgb,v.a*(1.-r*r)); }' });
    this.o = new THREE.Points(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 4; scene.add(this.o);
  }
  spawn(o) { Object.assign(this.d[this.i], { g: 0, grow: 0, vx: 0, vy: 0, vz: 0, r: 1, gr: 1, b: 1, a: 1 }, o, { max: o.life }); this.i = (this.i + 1) % this.n; }
  update(dt, h) {
    this.m.uniforms.h.value = h; this.d.forEach((p, i) => { if (p.life > 0) { p.life -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += p.grow * dt; } const k = Math.max(0, p.life / p.max); this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z; this.col[i * 4] = p.r; this.col[i * 4 + 1] = p.gr; this.col[i * 4 + 2] = p.b; this.col[i * 4 + 3] = p.a * k; this.siz[i] = p.life > 0 ? p.s : 0; });
    for (const a of ['position', 'c', 's']) this.g.attributes[a].needsUpdate = true;
  }
}
class Skids {
  constructor(scene) { this.n = 700; this.i = 0; const g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(this.n * 12); const ix = []; for (let i = 0; i < this.n; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.frustumCulled = false; m.renderOrder = 1; scene.add(m); }
  seg(a, b, w) { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w, nz = dx / l * w; this.p.set([a.x - nx, a.y, a.z - nz, a.x + nx, a.y, a.z + nz, b.x - nx, b.y, b.z - nz, b.x + nx, b.y, b.z + nz], this.i * 12); this.i = (this.i + 1) % this.n; this.g.attributes.position.needsUpdate = true; }
}

export class Game {
  // opt: track, time, weather, mode, vehicle, color, laps, rivals, traffic (0-2), police, difficulty (0-2), low, ui, audio
  constructor(renderer, opt) {
    this.opt = opt; this.renderer = renderer; this.ui = opt.ui; this.audio = opt.audio;
    this.world = new World(renderer, opt.track, opt); this.T = this.world.track; this.scene = this.world.scene;
    this.cam = new THREE.PerspectiveCamera(62, 1, 0.3, this.world.far); this.camMode = 0; this.camPos = V(); this.camLook = V(); this.camYaw = 0; this.shake = 0;
    this.env = { grip: opt.weather === 'rain' ? 0.8 : opt.weather === 'snow' ? (opt.track === 'snow' ? 0.8 : 0.74) : 1 };
    this.dust = new Particles(this.scene, opt.low ? 180 : 420, false); this.sparks = new Particles(this.scene, 240, true); this.skids = new Skids(this.scene);
    this.cars = []; this.drops = []; this.spikes = []; this.rand = rng(Date.now()); this.time = 0; this.acc = 0; this.state = 'count'; this.count = 3.6; this.raceTime = 0; this.lapStart = 0; this.best = 0; this.heat = 0; this.chase = 0; this.bust = 0; this.busts = 0; this.evade = 0; this.cool = 0; this.found = 0; this.combo = 0; this.lastGadget = 0;
    this.player = this.spawn(opt.vehicle, 'player', opt.color); this.player.name = 'You';
    this.night = opt.time === 'night' || (opt.time === 'sunset' && opt.weather !== 'clear');
    if (this.night || this.T.tunnel.some(Boolean)) { const l = this.head = new THREE.SpotLight(0xfff0cf, 0, 130, 0.5, 0.65, 1.1); l.castShadow = false; this.scene.add(l, l.target); }
    this.setup();
  }
  spawn(id, role, color) {
    const c = new Car(id, this.T, this.env); c.role = role; c.vis = makeVehicle(id, color); this.scene.add(c.vis.root); this.cars.push(c); return c;
  }
  despawn(c) { this.scene.remove(c.vis.root); c.vis.dispose(); this.cars.splice(this.cars.indexOf(c), 1); }
  setup() {
    const o = this.opt, T = this.T, P = this.player, n = o.mode === 'race' ? o.rivals : 0, grid = [];
    for (let i = 0; i <= n; i++) grid.push([-12 - i * 8.5, i % 2 ? -3.4 : 3.4]);
    const mine = o.mode === 'race' ? n : 0; P.place(grid[mine][0], grid[mine][1]); P.prog = grid[mine][0];
    const ids = VEHICLES.map(v => v.id).filter(v => v !== o.vehicle).sort(() => this.rand() - 0.5), names = [...RIVALS].sort(() => this.rand() - 0.5);
    for (let i = 0; i < n; i++) {
      const c = this.spawn(ids[i % ids.length], 'rival', undefined); c.name = names[i]; c.place(...grid[i]); c.prog = grid[i][0]; c.lane = grid[i][1]; c.skill = [0.77, 0.87, 0.97][o.difficulty] + (n > 1 ? (0.5 - i / (n - 1)) * 0.09 : 0);
      c.topMul = lerp(c.spec.top, P.spec.top, 0.8) / c.spec.top * c.skill; c.accMul = lerp(c.spec.acc, P.spec.acc, 0.5) / c.spec.acc; c.gripMul = Math.max(1, lerp(c.spec.grip, 26, 0.7) / c.spec.grip); c.gT = 14 + this.rand() * 16; c.wob = this.rand() * 9;
    }
    // Traffic
    const kinds = { coast: ['sedan', 'bean', 'shuttle', 'mule', 'drips'], canyon: ['mule', 'sedan', 'shuttle', 'cheese'], snow: ['sedan', 'mule', 'shuttle', 'cheese'], city: ['sedan', 'sedan', 'shuttle', 'cheese', 'bean', 'drips'], bazaar: ['tuktuk', 'tuktuk', 'sedan', 'mule', 'cheese', 'bean'] }[o.track];
    const count = [0, 8, 15][o.traffic] * (o.low ? 0.7 : 1) | 0, cols = [...PAINTS, 0x9a2b2b, 0x5c7da0, 0x8a93a3, 0x3f7d4e];
    for (let i = 0; i < count; i++) { const k = kinds[i % kinds.length], c = this.spawn(k, 'traffic', ['cheese', 'tuktuk'].includes(k) ? undefined : cols[(this.rand() * cols.length) | 0]); c.dir = i % 2 ? 1 : -1; this.seedTraffic(c, 150 + i * 90); }
    const tk = this.world.tokens; if (tk.length) { const got = o.found || []; for (const t of tk) if (got.includes(t.id)) { t.got = true; t.m.visible = false; this.found++; } }
    if (o.mode === 'getaway') { this.heat = 1; }
    this.copWait = 0; this.updateVisuals(0, 1); this.resetCam(); this.ui.minimap(this);
  }
  seedTraffic(c, ahead) { c.loose = 0; c.mode = 'rail'; c.s = this.player.p.s + ahead; c.lat = c.dir * this.T.hw * (0.27 + 0.46 * (this.rand() < 0.4)); c.cruise = 15 + this.rand() * 10; c.v = c.cruise; c.fx = {}; this.rail(c, 0); c.save(); }
  rail(c, dt) {
    c.save(); c.s += c.dir * c.v * dt; const a = this.T.at(c.s, c.lat), ox = c.x, oz = c.z; c.x = a.x; c.z = a.z; c.y = a.y; c.yaw = c.dir > 0 ? a.yaw : a.yaw + Math.PI; if (Math.abs(c.yaw - c.prev.yaw) > 3) c.prev.yaw = c.yaw; c.vx = a.tx * c.dir * c.v; c.vz = a.tz * c.dir * c.v; c.vy = 0; c.grounded = true;
    c.pitch = -Math.atan2(this.T.py[(a.i + 1) % this.T.N] - this.T.py[a.i], this.T.step) * c.dir; c.roll = 0; c.wheelSpin += c.v / c.spec.wr * dt; c.p.i = a.i; c.p.s = ((c.s % this.T.len) + this.T.len) % this.T.len; c.p.lat = c.lat; c.p.y = a.y; if (!dt) { c.prev.x = c.x; c.prev.z = c.z; }
  }
  gap(a, b) { let d = b.p.s - a.p.s; const L = this.T.len; if (d > L / 2) d -= L; if (d < -L / 2) d += L; return d; }

  update(dt, input) {
    if (this.state === 'paused') return; dt = Math.min(dt, 0.1); this.time += dt; this.acc += dt; this.input = input;
    while (this.acc >= STEP) { this.fixed(STEP); this.acc -= STEP; }
    this.frame(dt, this.acc / STEP);
  }
  fixed(dt) {
    const P = this.player, I = this.input, o = this.opt, T = this.T;
    if (this.state === 'count') { const a = Math.ceil(this.count - 0.6); this.count -= dt; const b = Math.ceil(this.count - 0.6); if (b !== a && b >= 0) { this.ui.countdown(b); this.audio.beep(b === 0); } if (this.count <= 0.6) { this.state = 'run'; } }
    const live = this.state === 'run', done = this.state === 'done';
    if (live) this.raceTime += dt;
    if (P.fx.busted) Object.assign(P.in, { thr: 0, brk: 1, steer: 0, hand: true });
    else if (done) drive(P, { speed: Math.min(30, T.vmax[P.p.i]), lat: 3 });
    else Object.assign(P.in, { thr: live ? I.thr : 0, brk: live ? I.brk : 0, steer: I.steer, hand: I.hand || !live });
    if (!live && !done) P.rev = I.thr; else P.rev = 0;
    if (live && I.gadget) this.gadget(P); if (I.reset) this.reset(P); I.gadget = I.reset = false;
    this.cool = Math.max(0, this.cool - dt * (P.drift ? 2.5 : 1));
    for (const c of [...this.cars]) {
      if (c.role === 'player') c.step(dt);
      else if (c.role === 'rival') { this.rivalAI(c, dt, live || done); c.step(dt); if (c.stuck > 3.4 || (c.offTrack && c.stuck > 0.5) || Math.abs(c.p.lat) > 60) { const pr = c.prog; c.place(c.validS, 0, 12); c.prog = pr; } }
      else if (c.role === 'traffic') this.trafficAI(c, dt);
      else if (c.role === 'cop') { this.copAI(c, dt); if (this.cars.includes(c)) c.step(dt); }
    }
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) { const a = this.cars[i], b = this.cars[j]; if (a.mode === 'rail' && b.mode === 'rail') continue; const hit = collide(a, b); if (hit) this.contact(a, b, hit); }
    this.dropsUpdate(dt); if (live) { this.police(dt); this.rules(dt); }
    for (const c of this.cars) { if (c.events.length) for (const e of c.events) this.event(c, e); c.events.length = 0; }
  }
  contact(a, b, hit) {
    for (const [c, d] of [[a, b], [b, a]]) {
      if (c.role === 'traffic' && c.mode === 'rail') { c.mode = 'loose'; c.loose = 5; c.in = { thr: 0, brk: 0.25, steer: (this.rand() - 0.5), hand: false }; this.T.project(c.x, c.z, c.p); }
      if (d.spec.monster && !c.spec.monster && !c.fx.crushed && c.role !== 'player' && hit > 3 && c.spec.mass < 4) { c.fx.crushed = 4; d.vy = Math.max(d.vy, 5); d.grounded = false; this.audio.crash(1, this.vol(c)); if (d === this.player) this.ui.toast('CRUSHED!'); }
    }
    if (hit > 2) { const v = this.vol(a.role === 'player' || b.role === 'player' ? this.player : a); this.audio.crash(clamp(hit / 25, 0.1, 1), v); this.spark(a.hitX, a.y + 0.6, a.hitZ, hit); if (a === this.player || b === this.player) this.shake = Math.min(1, this.shake + hit * 0.03); }
  }
  vol(c) { return c === this.player ? 1 : clamp(1 - Math.hypot(c.x - this.player.x, c.z - this.player.z) / 90, 0, 1); }
  spark(x, y, z, v) { for (let i = 0; i < Math.min(16, 3 + v); i++) this.sparks.spawn({ x, y, z, vx: (Math.random() - 0.5) * 12, vy: Math.random() * 6, vz: (Math.random() - 0.5) * 12, g: 16, life: 0.25 + Math.random() * 0.4, s: 0.14, r: 1, gr: 0.75, b: 0.3 }); }
  event(c, e) {
    const me = c === this.player, v = this.vol(c);
    if (e.type === 'rail') { if (v > 0.05) { this.spark(e.x, e.y + 0.6, e.z, e.v); this.audio.crash(clamp(e.v / 30, 0.05, 0.7), v); } if (me) this.shake = Math.min(1, this.shake + e.v * 0.02); }
    if (e.type === 'crash') { if (v > 0.05) { this.audio.crash(clamp(e.v / 25, 0.1, 1), v); this.spark(e.x, e.y + 0.7, e.z, e.v * 0.7); } if (me) this.shake = Math.min(1, this.shake + e.v * 0.035); }
    if (e.type === 'break') { this.world.breakProp(Object.assign(e.col, { dead: false })); this.audio.crash(0.25, v); for (let i = 0; i < 10; i++) this.dust.spawn({ x: e.x, y: e.y + 0.8, z: e.z, vx: c.vx * 0.5 + (Math.random() - 0.5) * 8, vy: 3 + Math.random() * 5, vz: c.vz * 0.5 + (Math.random() - 0.5) * 8, g: 14, life: 0.9, s: 0.35, r: 0.9, gr: 0.45, b: 0.15 }); }
    if (e.type === 'land') { this.audio.thud(clamp(e.v / 18, 0.1, 1), v); for (let i = 0; i < 12; i++) this.puff(c, 1.3); if (me) { this.shake = Math.min(1, this.shake + e.v * 0.025); if (c.landed > 1.1) this.ui.toast(`AIR ${c.landed.toFixed(1)}s`); } if (c.stompReady) { c.stompReady = false; this.shockwave(c, 17, 1, true); } }
    if (e.type === 'shift' && me) this.audio.shift();
  }

  rivalAI(c, dt, go) {
    const T = this.T, P = this.player; if (!go) { c.in.thr = 0; c.in.brk = 1; return; }
    if (this.time > (c.nextLane || 0)) { c.nextLane = this.time + 2.5 + this.rand() * 3; c.want = clamp(-T.curv[(c.p.i + 14) % T.N] * -420, -1, 1) * T.hw * 0.42 + (this.rand() - 0.5) * T.hw * 0.7; }
    let want = c.want || 0, sp = T.vmax[(c.p.i + 3) % T.N] * c.skill * Math.sqrt(this.env.grip) * 0.98;
    for (const d of this.cars) {   // steer around slower cars
      if (d === c) continue; const g = this.gap(c, d); if (g < 2 || g > 14 + c.speed * 0.9) continue; const dv = c.fwd - (d.vx * T.tx[c.p.i] + d.vz * T.tz[c.p.i]); if (dv < 1) continue;
      const clear = (c.spec.wid + d.spec.wid) / 2 + 0.9, dl = d.p.lat - want; if (Math.abs(dl) < clear) { want = d.p.lat + (d.p.lat > 0 ? -1 : 1) * clear * 1.15; if (g < 12 && Math.abs(d.p.lat - c.p.lat) < clear * 0.8) sp = Math.min(sp, Math.max(12, c.fwd - dv * 0.5)); }
    }
    for (const d of this.drops) { const g = this.gap(c, d); if (g > 0 && g < 45 && Math.abs(d.p.lat - want) < 2.6) want = d.p.lat + (d.p.lat > 0 ? -3 : 3); }
    c.lane += clamp(clamp(want, -T.hw + 1.6, T.hw - 1.6) - c.lane, -5 * dt, 5 * dt);
    const lead = c.prog - P.prog; c.rub = clamp(1 - lead / 1100, 0.84, 1.1); if (this.state === 'done') c.rub = 1; if (c.fx.scared) { sp *= 0.6; c.lane = lerp(c.lane, T.hw - 1.6, dt * 3); }
    c.topMul = lerp(c.spec.top, P.spec.top, 0.8) / c.spec.top * c.skill * c.rub; drive(c, { speed: sp * lerp(1, c.rub, 0.5), lat: c.lane });
    c.gT -= dt; if (c.gT < 0 && this.state === 'run' && c.fwd > 20) { c.gT = 18 + this.rand() * 18; const k = c.spec.gadget, near = Math.abs(lead) < 60; if (k === 'nitro' || k === 'ghost' || k === 'shield' || near) this.gadget(c); }
  }
  trafficAI(c, dt) {
    const g = this.gap(this.player, c), far = Math.abs(g) > 620;
    if (c.mode === 'loose') { c.loose -= dt; c.step(dt); if ((c.loose < 0 && Math.abs(g) > 140 && g < 0) || far) this.seedTraffic(c, 480 + this.rand() * 80); return; }
    if (g < -170 || far) return this.seedTraffic(c, 470 + this.rand() * 120);
    let v = Math.min(c.cruise, this.T.vmax[c.p.i] * 0.5);
    for (const d of this.cars) if (d !== c && d.role !== 'cop') { const k = this.gap(c, d) * c.dir; if (k > 0 && k < 22 && Math.abs(d.p.lat - c.lat) < 2.4) v = Math.min(v, Math.max(0, (k - 9) * 1.2)); }
    if (c.fx.scared) { v = 5; c.lat = lerp(c.lat, c.dir * (this.T.hw - 1), dt * 3); } if (c.fx.frozen || c.fx.crushed) v = 0; for (const k in c.fx) if ((c.fx[k] -= dt) <= 0) delete c.fx[k];
    c.v += clamp(v - c.v, -22 * dt, 7 * dt); this.rail(c, dt);
  }

  // Police
  police(dt) {
    const P = this.player, T = this.T, o = this.opt, cops = this.cars.filter(c => c.role === 'cop'); if (!o.police && o.mode !== 'getaway') return;
    if (!this.chase) {
      this.copWait -= dt; const wait = cops.find(c => c.wait);
      if (o.mode === 'getaway' ? this.raceTime > 5 : wait && Math.hypot(wait.x - P.x, wait.z - P.z) < 70 && P.speed > 33) { this.chase = 0.01; this.evade = 0; if (wait) wait.wait = false; else this.addCop(-110); this.ui.toast('PURSUIT!', 'cop'); this.audio.radio(); return; }
      if (wait) { const g = this.gap(P, wait); if (g < -200 || g > 900) this.despawn(wait); } else if (this.copWait <= 0 && o.mode !== 'getaway' && this.raceTime > 8) { this.copWait = 22; const s = P.p.s + 480 + this.rand() * 250, i = Math.floor((s % T.len) / T.step); if (!T.bridge[i] && !T.tunnel[i] && !T.railR[i]) { const c = this.spawn('cop', 'cop'); c.place(s, T.hw + 4.5); c.yaw += 0.6; c.wait = true; c.save(); } }
      return;
    }
    this.chase += dt; const lvl = Math.min(4, 1 + Math.floor(this.chase / 24)); if (lvl > this.heat) { this.heat = lvl; this.ui.toast(['', 'PURSUIT!', 'BACKUP CALLED', 'ROADBLOCKS AHEAD', 'SPIKES OUT'][lvl], 'cop'); this.audio.radio(); }
    const active = cops.filter(c => !c.block && !c.wait); this.copT = (this.copT || 0) - dt;
    if (active.length < Math.min(4, this.heat + 0) && this.copT < 0) { this.copT = 7; this.addCop(-130 - this.rand() * 40); }
    this.blockT = (this.blockT ?? 12) - dt;
    if (this.heat >= 3 && this.blockT < 0 && P.speed > 20) { this.blockT = 24; this.roadblock(); }
    let near = 1e9; for (const c of cops) if (!c.wait) near = Math.min(near, Math.hypot(c.x - P.x, c.z - P.z));
    this.near = near; this.evade = near > 170 ? this.evade + dt : Math.max(0, this.evade - dt * 2);
    if (this.evade > 9 && o.mode !== 'getaway') return this.endChase('ESCAPED!');
    this.bust = P.speed < 5 && near < 13 && !P.fx.busted ? this.bust + dt : Math.max(0, this.bust - dt * 2);
    if (this.bust > 2.4) { this.bust = 0; this.busts++; P.fx.busted = 4; this.audio.radio(); if (o.mode === 'getaway' && this.busts >= 3) return this.finish('BUSTED'); this.ui.toast(o.mode === 'getaway' ? `BUSTED ${this.busts}/3` : 'BUSTED: 4 SECOND STOP', 'cop'); this.endChase(); if (o.mode === 'getaway') { this.chase = 0.01; this.heat = 1; this.copT = 8; } }
  }
  endChase(msg) { this.chase = 0; this.heat = 0; this.evade = 0; this.copWait = 25; for (const c of this.cars.filter(c => c.role === 'cop')) this.despawn(c); for (const s of this.spikes) this.scene.remove(s.m); this.spikes = []; if (msg) this.ui.toast(msg, 'good'); }
  addCop(off) { const c = this.spawn('cop', 'cop'), P = this.player; c.place(P.p.s + off, (this.rand() - 0.5) * 8, Math.max(25, P.speed)); c.side = this.rand() < 0.5 ? -1 : 1; c.topMul = 0; return c; }
  roadblock() {
    const T = this.T, s = this.player.p.s + 380, i = Math.floor((s % T.len) / T.step); if (T.tunnel[i]) return; const open = this.rand() < 0.5 ? 1 : -1;
    for (const l of [-open * T.hw * 0.72, -open * T.hw * 0.05]) { const c = this.spawn('cop', 'cop'); c.place(s, l); c.yaw += Math.PI / 2; c.save(); c.block = 1; }
    if (this.heat >= 4) { const a = T.at(s - 40, open * T.hw * 0.5), m = new THREE.Mesh(new THREE.BoxGeometry(T.hw * 0.85, 0.12, 0.7), new THREE.MeshStandardMaterial({ color: 0xffd21a, metalness: 0.6, roughness: 0.4, emissive: 0x553300 })); m.position.set(a.x, a.y + 0.07, a.z); m.rotation.y = a.yaw; this.scene.add(m); this.spikes.push({ m, p: { s: a.i * T.step, lat: open * T.hw * 0.5 }, w: T.hw * 0.43 }); }
  }
  copAI(c, dt) {
    const P = this.player, T = this.T, I = c.in; c.siren = !c.wait;
    if (c.wait || c.block) { Object.assign(I, { thr: 0, brk: 0, steer: 0, hand: true }); if (c.block && this.gap(P, c) < -60) this.despawn(c); return; }
    const g = this.gap(c, P), d = Math.hypot(P.x - c.x, P.z - c.z); if (Math.abs(g) > 420 || c.stuck > 4) { this.despawn(c); return; }
    c.topMul = clamp(P.spec.top / c.spec.top * 1.03 + clamp(g / 500, -0.12, 0.18), 0.5, 1.15); const cap = T.vmax[(c.p.i + 4) % T.N] * 1.04 * Math.sqrt(this.env.grip);
    if (P.fx.busted) return drive(c, { speed: d < 14 ? 0 : 25, lat: P.p.lat + c.side * 3 });
    if (d < 42 && Math.abs(c.p.lat) < T.hw + 25) { const t = clamp(d / 45, 0.1, 0.7), rx = Math.cos(P.yaw) * c.side * (d > 14 ? 2.6 : 0.6), rz = -Math.sin(P.yaw) * c.side * (d > 14 ? 2.6 : 0.6); aim(c, P.x + P.vx * t + rx, P.z + P.vz * t + rz, Math.max(P.speed + (d > 12 ? 9 : 4), P.speed < 5 ? 6 : 12)); if (P.speed < 6 && d < 9) { I.thr = 0; I.brk = c.fwd > 1 ? 1 : 0; } }
    else drive(c, { speed: Math.max(20, cap), lat: clamp(P.p.lat + c.side * 1.5, -T.hw + 2, T.hw - 2), dir: g >= 0 ? 1 : -1 });
  }

  // Gadgets
  gadget(c) {
    const me = c === this.player, k = c.spec.gadget; if (!k || c.fx.frozen || c.fx.crushed || c.fx.busted) return; if (me) { if (this.cool > 0) return; this.cool = GADGETS[k].cool; this.ui.toast(GADGETS[k].name.toUpperCase(), 'gad'); }
    const v = this.vol(c), T = this.T, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), others = this.cars.filter(d => d !== c); this.audio.gadget(k, v);
    if (k === 'nitro') c.fx.nitro = 3; if (k === 'ghost') c.fx.ghost = 5; if (k === 'shield') c.fx.shield = 5;
    if (k === 'glide') { c.vy = 12.5; c.grounded = false; c.y += 0.2; c.fx.glide = 3; c.vx += sy * 8; c.vz += cy * 8; }
    if (k === 'stomp') { c.vy = 13; c.grounded = false; c.y += 0.2; c.stompReady = true; c.vx += sy * 5; c.vz += cy * 5; }
    if (k === 'shock') this.shockwave(c, 24, 0);
    if (k === 'horn') for (const d of others) { const f = (d.x - c.x) * sy + (d.z - c.z) * cy, l = Math.hypot(d.x - c.x, d.z - c.z); if (d !== this.player && f > 0 && l < 120 && d.role !== 'cop') d.fx.scared = 4.5; else if (d === this.player && f > 0 && l < 60) d.fx.slick = 0.8; }
    if (k === 'freeze') { let best = null, bd = 160; for (const d of others) { const f = (d.x - c.x) * sy + (d.z - c.z) * cy, l = Math.hypot(d.x - c.x, d.z - c.z); if (f > 0 && l < bd && d.role !== 'traffic') { bd = l; best = d; } } if (!best && me) for (const d of others) { const f = (d.x - c.x) * sy + (d.z - c.z) * cy, l = Math.hypot(d.x - c.x, d.z - c.z); if (f > 0 && l < bd) { bd = l; best = d; } } if (best) { best.fx.frozen = best === this.player ? 1.6 : 3.5; for (let i = 0; i < 20; i++) this.dust.spawn({ x: best.x, y: best.y + 1, z: best.z, vx: (Math.random() - 0.5) * 9, vy: Math.random() * 6, vz: (Math.random() - 0.5) * 9, g: 6, life: 0.8, s: 0.5, r: 0.7, gr: 0.92, b: 1 }); if (best === this.player) this.ui.toast('BRAIN FREEZE!', 'cop'); } else if (me) { this.cool = 2; this.ui.toast('NO TARGET'); } }
    if (k === 'bales') for (const l of [-2.2, 0, 2.2]) this.drop(c, 'bale', -5.5, l); if (k === 'juice') this.drop(c, 'slick', -6, 0);
  }
  shockwave(c, R, kind, crush) {
    this.audio.thud(1, this.vol(c)); if (c === this.player) this.shake = 1;
    for (let i = 0; i < 44; i++) { const a = i / 44 * 6.283; this.dust.spawn({ x: c.x + Math.sin(a) * 2, y: c.y + 0.4, z: c.z + Math.cos(a) * 2, vx: c.vx + Math.sin(a) * R * 1.4, vy: 1, vz: c.vz + Math.cos(a) * R * 1.4, life: 0.6, s: 1.2, grow: 3, a: 0.6, r: kind ? 0.8 : 1, gr: kind ? 0.7 : 0.8, b: kind ? 0.55 : 0.35 }); }
    for (const d of this.cars) { if (d === c) continue; const dx = d.x - c.x, dz = d.z - c.z, l = Math.hypot(dx, dz) || 1; if (l > R) continue; const f = (1 - l / R) * 20 + 8; if (d.mode === 'rail') { d.mode = 'loose'; d.loose = 5; d.in = { thr: 0, brk: 0.2, steer: 0, hand: false }; this.T.project(d.x, d.z, d.p); } const m = d === this.player ? 0.5 : 1; d.vx += dx / l * f * m; d.vz += dz / l * f * m; d.vy = 4 * m; d.grounded = false; d.y += 0.1; d.yawRate += (this.rand() - 0.5) * 5 * m; if (crush && d.spec.mass < 4 && d !== this.player && l < R * 0.7) d.fx.crushed = 4; }
  }
  drop(c, type, back, lat) {
    const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), x = c.x + sy * back - cy * lat, z = c.z + cy * back + sy * lat, y = this.T.height(x, z, c.y + 1); let m;
    this.gB ||= new THREE.BoxGeometry(1.5, 0.95, 1.1); this.mB ||= new THREE.MeshStandardMaterial({ color: 0xd9b24a, roughness: 1 }); this.gS ||= new THREE.CircleGeometry(3.4, 22).rotateX(-Math.PI / 2); this.mS ||= new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.05, transparent: true, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, depthWrite: false });
    m = type === 'bale' ? new THREE.Mesh(this.gB, this.mB) : new THREE.Mesh(this.gS, this.mS); m.position.set(x, y + (type === 'bale' ? 0.48 : 0.06), z); m.rotation.y = c.yaw; m.castShadow = type === 'bale'; this.scene.add(m); this.drops.push({ m, x, z, y, type, life: 22, own: c, age: 0, p: this.T.project(x, z, {}), r: type === 'bale' ? 1.1 : 3.2 });
  }
  dropsUpdate(dt) {
    this.drops = this.drops.filter(d => {
      d.life -= dt; d.age += dt; let hit = false;
      for (const c of this.cars) { if ((c === d.own && d.age < 1.5) || c.fx.ghost || c.y > d.y + 1.6) continue; if (Math.hypot(c.x - d.x, c.z - d.z) < d.r + c.spec.wid * 0.5) { if (d.type === 'bale') { hit = true; if (c.mode !== 'rail' && !c.fx.shield) { c.vx *= 0.45; c.vz *= 0.45; } this.audio.crash(0.3, this.vol(c)); for (let i = 0; i < 16; i++) this.dust.spawn({ x: d.x, y: d.y + 0.6, z: d.z, vx: c.vx * 0.4 + (Math.random() - 0.5) * 10, vy: 2 + Math.random() * 5, vz: c.vz * 0.4 + (Math.random() - 0.5) * 10, g: 9, life: 1, s: 0.35, r: 0.86, gr: 0.7, b: 0.3 }); } else if (!c.fx.spin && !c.fx.slick && !c.fx.shield) { c.fx.slick = 1.4; if (c.mode !== 'rail' && c.speed > 12) { c.fx.spin = c === this.player ? 0.55 : 1.0; c.spinDir = this.rand() < 0.5 ? 1 : -1; } } } }
      if (d.life < 0 || hit) { this.scene.remove(d.m); return false; } return true;
    });
    for (const s of this.spikes) for (const c of this.cars) if (c.role !== 'cop' && c.mode !== 'rail' && !c.fx.flat && !c.spec.monster && !c.fx.ghost && Math.abs(this.gap(c, s)) < 1.5 && Math.abs(c.p.lat - s.p.lat) < s.w && c.y < c.p.y + 0.6) { c.fx.flat = 6; if (c === this.player) { this.ui.toast('TYRES SHREDDED', 'cop'); this.audio.thud(0.8, 1); } }
  }
  reset(c) { if (c.fx.busted) return; const pr = c.prog; c.place(c.validS, clamp(c.p.lat || 0, -4, 4), 8); c.prog = pr; this.resetCam(); }

  rules(dt) {
    const P = this.player, o = this.opt, L = this.T.len;
    for (const c of this.cars) if ((c.role === 'player' || c.role === 'rival') && !c.done) {
      const lap = Math.floor(c.prog / L); if (lap > c.lap) {
        c.lap = lap; if (c === P) { const t = this.raceTime - this.lapStart; this.lapStart = this.raceTime; if (lap > 0) { const rec = this.ui.lap(o.track, t); if (!this.best || t < this.best) this.best = t; this.audio.beep(true); if (!(o.mode !== 'explore' && lap >= o.laps)) this.ui.toast((rec ? 'NEW RECORD ' : lap === o.laps - 1 && o.mode !== 'explore' ? 'FINAL LAP ' : 'LAP ') + fmt(t), 'good'); } }
        if (o.mode !== 'explore' && lap >= o.laps) { c.done = this.raceTime; if (c === P) return this.finish(o.mode === 'getaway' ? 'GOT AWAY' : 'FINISH'); }
      }
    }
    if (P.stuck > 4 && P.y < this.T.water) this.reset(P); if (P.y < this.T.water - 2.4) this.reset(P);
    P.under = o.mode !== 'explore' && P.y < P.p.y - 7 && Math.abs(P.p.lat) < 60 ? (P.under || 0) + dt : 0; if (P.under > 2.5) { P.under = 0; this.reset(P); }
    for (const t of this.world.tokens) if (!t.got && Math.hypot(P.x - t.x, P.z - t.z) < 3.2 && Math.abs(P.y - t.y) < 6) { t.got = true; t.m.visible = false; this.found++; this.audio.token(); this.ui.token(o.track, t.id, this.found, this.world.tokens.length); for (let i = 0; i < 24; i++) this.sparks.spawn({ x: t.x, y: t.y, z: t.z, vx: P.vx * 0.5 + (Math.random() - 0.5) * 12, vy: Math.random() * 9, vz: P.vz * 0.5 + (Math.random() - 0.5) * 12, g: 10, life: 0.9, s: 0.3, r: 1, gr: 0.75, b: 0.2 }); }
  }
  standings() { return this.cars.filter(c => c.role === 'player' || c.role === 'rival').sort((a, b) => (a.done || 1e9) - (b.done || 1e9) || b.prog - a.prog); }
  finish(title) { this.state = 'done'; const st = this.standings(), L = this.T.len, laps = this.opt.laps; this.endT = this.time; this.ui.results({ title, time: this.raceTime, best: this.best, busts: this.busts, mode: this.opt.mode, place: st.indexOf(this.player) + 1, list: st.map(c => ({ name: c.name, car: c.spec.name, me: c === this.player, t: c.done || this.raceTime + Math.max(0.1, (laps * L - c.prog) / 52), est: !c.done })) }); this.audio.finish(st[0] === this.player && title !== 'BUSTED'); }

  // Drawing
  puff(c, k = 1) {
    const id = this.opt.track, r = c.onRoad, col = this.opt.weather === 'rain' ? [0.75, 0.8, 0.85] : id === 'snow' || this.opt.weather === 'snow' ? [0.95, 0.97, 1] : r ? [0.8, 0.8, 0.8] : id === 'canyon' ? [0.78, 0.5, 0.32] : [0.66, 0.57, 0.42], n = this.night ? 0.35 : 1, sd = Math.random() < 0.5 ? -1 : 1, b = c.spec.wz[1], s = Math.sin(c.yaw), q = Math.cos(c.yaw), l = sd * c.spec.wid * 0.42;
    this.dust.spawn({ x: c.x + s * b - q * l, y: c.y + 0.25, z: c.z + q * b + s * l, vx: c.vx * 0.25 + (Math.random() - 0.5) * 2, vy: 0.6 + Math.random(), vz: c.vz * 0.25 + (Math.random() - 0.5) * 2, life: 0.55 + Math.random() * 0.5, s: 0.6 * k, grow: 3.2 * k, a: 0.32, r: col[0] * n, gr: col[1] * n, b: col[2] * n });
  }
  updateVisuals(dt, a) {
    const P = this.player, blink = Math.floor(this.time * 7) % 2;
    for (const c of this.cars) {
      const v = c.vis, p = c.prev, s = c.spec, r = v.root; r.position.set(lerp(p.x, c.x, a), lerp(p.y, c.y, a), lerp(p.z, c.z, a)); r.rotation.set(lerp(p.pitch, c.pitch, a), p.yaw + wrapA(c.yaw - p.yaw) * a, lerp(p.roll, c.roll, a), 'YXZ');
      const d = Math.hypot(c.x - P.x, c.z - P.z), vis = d < (this.opt.low ? 420 : 650); r.visible = vis && !(c === P && this.camMode === 2 && this.state !== 'done'); if (!vis) continue;
      const crush = c.fx.crushed ? 0.38 : 1; v.body.scale.y += (crush - v.body.scale.y) * Math.min(1, dt * 14 + (dt ? 0 : 1));
      const lean = clamp(c.yawRate * c.fwd * 0.0035, -0.11, 0.11) * (s.tri || s.hgt > 2 ? 1.5 : 1); c.lean = lerp(c.lean || 0, lean, Math.min(1, dt * 7)); c.squat = lerp(c.squat || 0, c.in.brk > 0.1 && c.fwd > 3 ? 0.035 : -0.022 * (c.in.thr || 0), Math.min(1, dt * 6)); v.body.rotation.set(c.squat, 0, -c.lean); if (c.rev) v.body.position.y = Math.sin(this.time * 70) * 0.008 * c.rev;
      for (const w of v.wheels) { w.m.rotation.x = c.wheelSpin; if (w.front) w.piv.rotation.y = -c.steer * 0.42 / (1 + c.speed * 0.012); }
      const br = (c.in.brk > 0.05 || c.in.hand) && c.mode !== 'rail'; v.lamp.tail.color.setScalar(br ? 1 : this.night ? 0.55 : 0.3); v.lamp.glow.color.setScalar(this.night ? 1 : 0.72);
      v.lamp.red.color.setScalar(c.siren && blink ? 1 : 0.12); v.lamp.blue.color.setScalar(c.siren && !blink ? 1 : 0.12);
      if (!!c.fx.ghost !== !!c.gh) { c.gh = !!c.fx.ghost; v.ghost(c.gh); } v.ice.visible = !!c.fx.frozen; v.blob.visible = c.y - this.T.height(c.x, c.z, c.y) < 0.6; v.blob.material.opacity = this.opt.low ? 1 : 0.75;
      if (dt && d < 160) {
        const sk = c.grounded && c.mode !== 'rail' && (c.drift || (c.fx.spin) || (c.in.brk > 0.7 && c.fwd > 14) || (c.in.hand && c.speed > 6) || (c.in.thr > 0.9 && c.fwd < 9 && c.fwd > 0.5)); c.skid = sk;
        if ((sk && Math.random() < 0.75) || (!c.onRoad && c.grounded && c.speed > 9 && Math.random() < 0.6) || (this.opt.weather === 'rain' && c.speed > 20 && Math.random() < 0.6)) this.puff(c, sk || !c.onRoad ? 1 : 0.7);
        if (c.fx.nitro || (c.fx.glide && !c.grounded)) for (let i = 0; i < 3; i++) { const o = s.id === 'comet' ? 0.68 : 0.25, l = Math.random() < 0.5 ? o : -o, S = Math.sin(c.yaw), Q = Math.cos(c.yaw), b = -s.len / 2 - Math.random() * 0.8; this.sparks.spawn({ x: r.position.x + S * b - Q * l, y: r.position.y + 0.45, z: r.position.z + Q * b + S * l, vx: c.vx * 0.85, vy: 0.4, vz: c.vz * 0.85, life: 0.16, s: 0.55, grow: -2, r: 0.4, gr: 0.6, b: 1 }); }
        if (c.fx.shield && Math.random() < 0.7) this.spark(c.x + (Math.random() - 0.5) * 3, c.y + 1 + Math.random() * 2, c.z + (Math.random() - 0.5) * 6, 0); if (c.fx.flat && Math.random() < 0.6) this.spark(c.x, c.y + 0.1, c.z, 0);
        if (sk && c.onRoad) { const S = Math.sin(c.yaw), Q = Math.cos(c.yaw); c.sk ||= []; [-1, 1].forEach((k, i) => { const l = k * s.wid * 0.4, q = { x: c.x + S * s.wz[1] - Q * l, y: 0, z: c.z + Q * s.wz[1] + S * l }; q.y = this.T.height(q.x, q.z, c.y + 0.5) + 0.035; if (c.sk[i]) { if (Math.hypot(c.sk[i].x - q.x, c.sk[i].z - q.z) > 0.5) { this.skids.seg(c.sk[i], q, s.wr * 0.32); c.sk[i] = q; } } else c.sk[i] = q; }); } else c.sk = null;
      }
    }
  }
  resetCam() { this.camYaw = this.player.yaw; this.snap = true; }
  camera(dt) {
    const P = this.player, r = P.vis.root.position, yaw = P.vis.root.rotation.y, sp = P.speed, I = this.input || {}, s = P.spec, c = this.cam, dir = I.look ? Math.PI : 0; let fov = 60 + sp * 0.2 + (P.fx.nitro ? 9 : 0); this.shake = Math.max(0, this.shake - dt * 2.4); if (c.aspect < 0.8) fov += 14;
    const sh = this.shake * this.shake * 0.5 + (sp > 60 ? (sp - 60) * 0.0006 : 0), jx = (Math.random() - 0.5) * sh, jy = (Math.random() - 0.5) * sh;
    if (this.state === 'done') { const a = this.time * 0.35, d = s.len + 3.5; c.position.set(r.x + Math.sin(a) * d, r.y + 2.2, r.z + Math.cos(a) * d); c.position.y = Math.max(c.position.y, this.T.height(c.position.x, c.position.z, r.y + 1) + 0.8); c.lookAt(r.x, r.y + s.hgt * 0.5, r.z); fov = 50; }
    else if (this.camMode === 2) { const S = Math.sin(yaw), Q = Math.cos(yaw), f = s.len * 0.3; c.position.set(r.x + S * f, r.y + s.hgt * 0.92 + 0.12 + jy * 0.4, r.z + Q * f); c.up.set(0, 1, 0); c.lookAt(c.position.x + Math.sin(yaw + dir) * 10, c.position.y - 0.5 - Math.sin(P.pitch) * 10, c.position.z + Math.cos(yaw + dir) * 10); fov += 6; }
    else {
      const vyaw = sp > 6 && P.fwd > 0 ? yaw + wrapA(Math.atan2(P.vx, P.vz) - yaw) * 0.45 : yaw; this.camYaw += wrapA(vyaw - this.camYaw) * (this.snap ? 1 : 1 - Math.exp(-7 * dt)); const far = this.camMode === 1 ? 1.55 : 1, D = (s.len * 0.62 + 3.3 + sp * 0.012) * far, H = (s.hgt * 0.72 + 1.25) * (far > 1 ? 1.35 : 1), y = this.camYaw + dir;
      const tx = r.x - Math.sin(y) * D, tz = r.z - Math.cos(y) * D; let ty = r.y + H; ty = Math.max(ty, this.T.height(tx, tz, r.y + 1.5) + 0.9); this.cy = this.snap ? ty : lerp(this.cy, ty, 1 - Math.exp(-9 * dt)); this.cy = Math.max(this.cy, ty - 1.6); if (this.T.tunnel[P.p.i]) this.cy = Math.min(this.cy, P.p.y + 6); c.position.set(tx + jx, this.cy + jy, tz); c.lookAt(r.x + Math.sin(y) * 5, r.y + s.hgt * 0.62 + 0.35, r.z + Math.cos(y) * 5); this.snap = false;
    }
    this.fov = lerp(this.fov || fov, fov, Math.min(1, dt * 4)); c.fov = this.fov; c.updateProjectionMatrix();
  }
  frame(dt, a) {
    const P = this.player, h = this.renderer.domElement.height; this.updateVisuals(dt, a); this.camera(dt); const r = P.vis.root.position;
    if (this.head) { const S = Math.sin(P.vis.root.rotation.y), Q = Math.cos(P.vis.root.rotation.y), tun = this.T.tunnel[P.p.i]; this.head.intensity = lerp(this.head.intensity, this.night ? 1100 : tun ? 420 : 0, Math.min(1, dt * 4)); this.head.position.set(r.x + S * P.spec.len * 0.4, r.y + 1.3, r.z + Q * P.spec.len * 0.4); this.head.target.position.set(r.x + S * 34, r.y - 0.6 - Math.sin(P.pitch) * 30, r.z + Q * 34); }
    this.world.update(dt, this.cam, r, this._v ||= V(), h); this._v.set(P.vx, P.vy, P.vz); this.dust.update(dt, h); this.sparks.update(dt, h);
    let siren = 0; for (const c of this.cars) if (c.siren) siren = Math.max(siren, clamp(1 - Math.hypot(c.x - P.x, c.z - P.z) / 190, 0, 1));
    this.audio.car({ rpm: P.rev ? 0.2 + P.rev * 0.7 : P.rpm, load: P.rev || P.load, speed: P.speed, skid: P.skid && P.onRoad ? clamp(P.slip / 9 + 0.3, 0, 1) : 0, off: !P.onRoad && P.grounded ? clamp(P.speed / 40, 0, 1) : 0, siren, tunnel: this.T.tunnel[P.p.i], intensity: this.state === 'run' ? clamp(P.speed / 70 + (this.chase ? 0.35 : 0), 0, 1) : 0.2 });
    this.ui.hud(this, dt); this.renderer.render(this.scene, this.cam);
  }
  resize(w, h) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  dispose() { for (const c of [...this.cars]) this.despawn(c); this.world.dispose(); this.gB?.dispose(); this.gS?.dispose(); }
}
export const fmt = t => { if (!t && t !== 0) return '--:--.--'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
