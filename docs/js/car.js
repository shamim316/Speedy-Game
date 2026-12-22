import { clamp, lerp } from './track.js';
import { specOf } from './vehicles.js';

const G = 23, TAU = Math.PI * 2;
export const wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

// Arcade car. Forward is (sin yaw, cos yaw); steer +1 turns right.
export class Car {
  constructor(id, track, env) {
    this.spec = specOf(id); this.id = id; this.T = track; this.env = env;
    this.x = this.y = this.z = this.yaw = 0; this.vx = this.vy = this.vz = 0; this.pitch = this.roll = 0; this.yawRate = 0;
    this.steer = 0; this.in = { thr: 0, brk: 0, steer: 0, hand: false }; this.grounded = true; this.air = 0; this.drift = false; this.slip = 0;
    this.p = {}; this.gs = 0; this.topMul = 1; this.accMul = 1; this.fx = {}; this.events = []; this.prog = 0; this.lap = 0; this.validS = 0; this.stuck = 0; this.wheelSpin = 0; this.on = true;
    this.prev = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }; this.gear = 1; this.rpm = 0.2; this.load = 0;
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get fwd() { return this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw); }
  place(s, lat = 0, speed = 0, dir = 1) {
    const a = this.T.at(s, lat); this.x = a.x; this.z = a.z; this.yaw = dir > 0 ? a.yaw : a.yaw + Math.PI; this.y = this.T.height(a.x, a.z, a.y + 1);
    this.vx = Math.sin(this.yaw) * speed; this.vz = Math.cos(this.yaw) * speed; this.vy = 0; this.yawRate = this.steer = 0; this.drift = false; this.grounded = true; this.stuck = 0;
    this.T.project(this.x, this.z, this.p); this.validS = this.p.s; this.offTrack = false; this.pose(1); this.save();
  }
  save() { const p = this.prev; p.x = this.x; p.y = this.y; p.z = this.z; p.yaw = this.yaw; p.pitch = this.pitch; p.roll = this.roll; }
  emit(type, v, x = this.x, z = this.z) { if (this.events.length < 12) this.events.push({ type, v, x, z, y: this.y }); }
  step(dt) {
    const s = this.spec, T = this.T, I = this.in, fx = this.fx; this.save();
    for (const k in fx) if ((fx[k] -= dt) <= 0) delete fx[k];
    const frozen = fx.frozen || fx.crushed, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let vf = this.vx * sy + this.vz * cy, vr = -this.vx * cy + this.vz * sy;
    const p = this.p, onRoad = Math.abs(p.lat ?? 0) < T.hw + 1.4 && this.y > (p.y ?? 0) - 2; this.onRoad = onRoad;
    const wet = this.y < T.water - 0.4;
    let thr = frozen ? 0 : I.thr, brk = frozen ? 0 : I.brk; const steerIn = frozen ? 0 : fx.spin ? 0 : I.steer;
    this.steer += clamp(steerIn - this.steer, -dt * (Math.abs(steerIn) < Math.abs(this.steer) ? 9 : 5.5), dt * (Math.abs(steerIn) < Math.abs(this.steer) ? 9 : 5.5));
    const nitro = fx.nitro ? 1 : 0; if (nitro) thr = Math.max(thr, 1);
    const grip = s.grip * (this.gripMul || 1) * (onRoad ? this.env.grip : lerp(0.5, 0.95, s.off) * lerp(this.env.grip, 1, 0.5)) * (fx.slick ? 0.25 : 1);
    const top = s.top * this.topMul * (onRoad ? 1 : lerp(0.42, 0.93, s.off)) * (fx.flat ? 0.5 : 1) * (nitro ? 1.28 : 1) * (fx.shield ? 1.12 : 1) * (wet ? 0.15 : 1);
    const slope = this.slope || 0;
    if (this.grounded) {
      const acc = s.acc * this.accMul * (nitro ? 2.1 : 1) * (fx.shield ? 1.4 : 1);
      if (thr > 0 && vf < top) vf += acc * thr * (1 - Math.max(0, vf / top) ** 2) * dt * (vf < 0 ? 2 : 1);
      if (vf > top) vf -= Math.min(vf - top, ((vf - top) * 1.3 + 2) * dt);
      if (brk > 0) { if (vf > 0.6) vf = Math.max(0, vf - 34 * brk * dt * Math.min(1, this.env.grip + 0.1)); else if (thr <= 0) vf = Math.max(-13, vf - 11 * brk * dt); }
      if (thr <= 0 && brk <= 0) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (1.6 + Math.abs(vf) * 0.035) * dt);
      if (frozen) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 9 * dt);
      if (I.hand && !frozen) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 9 * dt);
      vf -= (slope > 0.42 ? 30 * slope * (1.35 - s.off * 0.7) : 8 * slope) * dt;
      if (wet) vf *= Math.exp(-2.2 * dt);
      // Steering
      if (!this.drift && Math.abs(vf) > 13 && Math.abs(this.steer) > 0.25 && (I.hand || (brk > 0.3 && thr > 0.3))) this.drift = true;
      if (this.drift && ((!I.hand && Math.abs(vr) < 2.2) || Math.abs(vf) < 7)) this.drift = false;
      const av = Math.abs(vf), lim = Math.min(av / s.turn, grip * 1.12 / Math.max(av, 1)) * (this.drift ? 1.55 : 1);
      let want = -this.steer * lim * Math.sign(vf); if (fx.spin) want = this.spinDir * 6;
      this.yawRate += (want - this.yawRate) * (1 - Math.exp(-(this.drift ? 5 : 11) * dt));
      const kl = (this.drift ? 1.5 : fx.spin ? 1 : grip * 0.27), keep = Math.exp(-kl * dt); vr *= keep;
      if (this.drift) vf += Math.abs(vr * this.yawRate) * 0.75 * dt * Math.sign(vf);
      this.air = 0;
    } else { this.air += dt; this.yawRate += (-this.steer * 0.7 - this.yawRate) * (1 - Math.exp(-1.5 * dt)); if (fx.glide && thr > 0) vf += 12 * dt * (1 - Math.max(0, vf / (s.top * 1.2)) ** 2); }
    this.slip = Math.abs(vr); this.wheelSpin += vf / s.wr * dt;
    this.vx = sy * vf - cy * vr; this.vz = cy * vf + sy * vr; this.yaw += this.yawRate * dt;
    const oldLat = p.lat ?? 0, oldI = p.i ?? 0, ox = this.x, oz = this.z;
    this.x += this.vx * dt; this.z += this.vz * dt;
    const lim = 1165; for (const a of ['x', 'z']) if (Math.abs(this[a]) > lim) { this[a] = Math.sign(this[a]) * lim; this['v' + a] *= -0.3; }
    T.project(this.x, this.z, p);
    // Guard rails and tunnel walls
    if (Math.abs(p.i - oldI) < 12 || Math.abs(p.i - oldI) > T.N - 12) for (const side of [1, -1]) {
      if (!(side > 0 ? T.railR : T.railL)[p.i]) continue; const edge = T.hw + 1.4 - s.wid * 0.5, l = p.lat * side;
      if (l > edge && oldLat * side < edge + 2.2 && this.y < p.y + (T.tunnel[p.i] ? 9 : 1.5) && this.y > p.y - 2) {
        const nx = -T.tz[p.i] * side, nz = T.tx[p.i] * side, ex = l - edge; this.x -= nx * ex; this.z -= nz * ex;
        const vn = this.vx * nx + this.vz * nz; if (vn > 0) { this.vx -= nx * vn * 1.25; this.vz -= nz * vn * 1.25; const k = 1 - Math.min(0.05, vn * 0.004); this.vx *= k; this.vz *= k; if (vn > 2) this.emit('rail', vn, this.x + nx * s.wid * 0.5, this.z + nz * s.wid * 0.5); }
        const dir = Math.sin(this.yaw) * T.tx[p.i] + Math.cos(this.yaw) * T.tz[p.i] >= 0 ? 1 : -1, err = wrapA(Math.atan2(T.tx[p.i] * dir, T.tz[p.i] * dir) - this.yaw); this.yaw += err * Math.min(1, 5 * dt); p.lat = edge * side;
      }
    }
    this.obstacles();
    // Vertical
    let g = T.height(this.x, this.z, this.y + 0.6);
    if (g > this.y + 0.75 + this.speed * dt * 1.2) { this.x = ox; this.z = oz; const v = this.speed; this.vx *= -0.3; this.vz *= -0.3; if (v > 3) this.emit('crash', v); g = T.height(ox, oz, this.y + 0.6); }
    if (this.grounded) {
      const climb = (g - this.y) / dt; let vy = this.vy - G * dt;
      if (this.y + vy * dt <= g + 0.03) { this.vy = clamp(climb, -40, 30); this.y = g; } else { this.vy = vy; this.y += vy * dt; if (this.y > g + 0.12) this.grounded = false; }
    } else {
      this.vy -= (fx.glide ? 7 : G) * dt; this.y += this.vy * dt;
      if (this.y <= g) { const hit = -this.vy; this.y = g; this.grounded = true; this.vy = 0; if (this.air > 0.25) this.emit('land', hit, this.x, this.z); this.landed = this.air; }
    }
    this.pose(dt); this.track(); this.engine(dt, vf, thr);
    this.stuck = (Math.abs(vf) < 2 && !frozen) || wet ? this.stuck + dt : 0;
  }
  pose(dt) {
    const T = this.T, s = this.spec, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), a = s.len * 0.36, b = s.wid * 0.5, y = this.y + 0.6;
    const f = T.height(this.x + sy * a, this.z + cy * a, y), r = T.height(this.x - sy * a, this.z - cy * a, y), R = T.height(this.x - cy * b, this.z + sy * b, y), L = T.height(this.x + cy * b, this.z - sy * b, y);
    this.slope = this.grounded ? clamp((f - r) / (2 * a), -1.2, 1.2) : 0;
    let tp = -Math.atan(clamp((f - r) / (2 * a), -1, 1)), tr = -Math.atan(clamp((L - R) / (2 * b), -0.8, 0.8)); if (!this.grounded) { tp = clamp(-this.vy * 0.018, -0.35, 0.3); tr = 0; }
    const k = 1 - Math.exp(-(this.grounded ? 14 : 3) * dt); this.pitch += (tp - this.pitch) * k; this.roll += (tr - this.roll) * k;
  }
  track() {   // Lap progress. Big jumps to another part of the circuit do not count.
    const L = this.T.len; let d = this.p.s - this.validS; if (d > L / 2) d -= L; if (d < -L / 2) d += L;
    if (Math.abs(d) < 160) { this.prog += d; this.validS = this.p.s; this.offTrack = Math.abs(this.p.lat) > 220; } else this.offTrack = true;
  }
  engine(dt, vf, thr) {
    const n = this.spec.engine === 'turbine' ? 1 : 5, r = clamp(Math.abs(vf) / (this.spec.top * 1.02), 0, 1.25), edges = [0, 0.16, 0.32, 0.52, 0.75, 1.3];
    if (n === 1) { this.gear = 1; this.rpm += (0.25 + r * 0.75 - this.rpm) * Math.min(1, dt * 3); } else {
      let g = this.gear; if (g < 5 && r > edges[g] + 0.005) { g++; } else if (g > 1 && r < edges[g - 1] - 0.035) g--; if (g !== this.gear) { if (g > this.gear) this.emit('shift', g); this.gear = g; }
      const lo = edges[g - 1], hi = edges[g] > 1 ? 1.05 : edges[g], t = clamp((r - lo) / (hi - lo), 0, 1.1); let want = g === 1 ? 0.18 + t * 0.8 : 0.5 + t * 0.48; if (!this.grounded || this.drift) want = Math.min(1.05, want + 0.2 * thr); this.rpm += (want - this.rpm) * Math.min(1, dt * 12);
    }
    this.load += (thr - this.load) * Math.min(1, dt * 8);
  }
  obstacles() {
    const s = this.spec, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), r = s.wid * 0.52;
    for (const c of this.T.nearColliders(this.x, this.z)) {
      if (c.dead || this.y > c.h || this.y + s.hgt < c.y0) continue;
      const cr = c.r || Math.hypot(c.hx, c.hz), far = cr + s.len; if (Math.abs(c.x - this.x) > far || Math.abs(c.z - this.z) > far) continue;
      for (const o of [s.len * 0.32, -s.len * 0.32]) {
        const px = this.x + sy * o, pz = this.z + cy * o; let nx, nz, pen, dx = px - c.x, dz = pz - c.z;
        if (c.r) { const d = Math.hypot(dx, dz) || 0.01; pen = c.r + r - d; nx = dx / d; nz = dz / d; }
        else {
          const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c, qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
          if (d > 0.001) { pen = r - d; ex /= d; ez /= d; } else { const ax = c.hx - Math.abs(lx), az = c.hz - Math.abs(lz); if (ax < az) { ex = Math.sign(lx) || 1; ez = 0; pen = ax + r; } else { ex = 0; ez = Math.sign(lz) || 1; pen = az + r; } }
          nx = ex * c.c + ez * c.s; nz = -ex * c.s + ez * c.c;
        }
        if (pen <= 0) continue; const vn = this.vx * nx + this.vz * nz;
        if (c.brk || (this.fx.shield && c.r && c.r < 1)) { this.emit('break', -vn, c.x, c.z); this.events.at(-1).col = c; c.dead = true; this.vx *= 0.94; this.vz *= 0.94; break; }
        this.x += nx * pen; this.z += nz * pen;
        if (vn < 0) { this.vx -= nx * vn * 1.35; this.vz -= nz * vn * 1.35; if (vn < -3) { this.emit('crash', -vn, c.r ? c.x + nx * c.r : px, c.r ? c.z + nz * c.r : pz); this.yawRate += (nx * cy - nz * sy) * clamp(-vn * 0.05, 0, 1.2) * Math.sign(o); } }
      }
    }
  }
}

// Vehicle against vehicle: two circles each, impulse shared by mass.
export function collide(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, R = (a.spec.len + b.spec.len) * 0.5 + 0.6; if (dx * dx + dz * dz > R * R || a.fx.ghost || b.fx.ghost) return 0;
  if (a.y > b.y + b.spec.hgt * 0.9 || b.y > a.y + a.spec.hgt * 0.9) return 0;
  const cs = c => { const s = c.spec, h = Math.max(0, s.len / 2 - s.wid / 2), n = s.len > 6 ? 4 : 3, o = []; for (let i = 0; i < n; i++) { const t = -h + 2 * h * i / (n - 1); o.push([c.x + Math.sin(c.yaw) * t, c.z + Math.cos(c.yaw) * t, t]); } return o; };
  let best = 0, nx = 0, nz = 0, px = 0, pz = 0, ta = 0, tb = 0; const rr = (a.spec.wid + b.spec.wid) / 2;
  for (const p of cs(a)) for (const q of cs(b)) { const ex = q[0] - p[0], ez = q[1] - p[1], d = Math.hypot(ex, ez) || 0.01, pen = rr - d; if (pen > best) { best = pen; nx = ex / d; nz = ez / d; px = (p[0] + q[0]) / 2; pz = (p[1] + q[1]) / 2; ta = p[2]; tb = q[2]; } }
  if (!best) return 0;
  const ma = a.spec.mass * (a.fx.shield ? 12 : 1), mb = b.spec.mass * (b.fx.shield ? 12 : 1), wa = mb / (ma + mb), wb = 1 - wa;
  a.x -= nx * best * wa; a.z -= nz * best * wa; b.x += nx * best * wb; b.z += nz * best * wb;
  const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (vn >= 0) return 0.01;
  const j = -vn * 1.3; a.vx -= nx * j * wa; a.vz -= nz * j * wa; b.vx += nx * j * wb; b.vz += nz * j * wb;
  const tq = (c, t, s, w) => { c.yawRate += clamp((Math.cos(c.yaw) * nx - Math.sin(c.yaw) * nz) * t * s * j * w * 0.05, -2.5, 2.5); }; tq(a, ta, -1, wa); tq(b, tb, 1, wb);
  a.hitX = px; a.hitZ = pz; return -vn;
}

// Steers a car toward a point ahead on the road.
export function drive(car, { speed, lat = 0, look = 1, dir = 1 }) {
  const T = car.T, vf = car.fwd, a = T.at(car.p.s + dir * (9 + Math.max(0, vf) * 0.42) * look, clamp(lat, -T.hw + 1.4, T.hw - 1.4), car._a ||= {});
  aim(car, a.x, a.z, speed);
}
export function aim(car, x, z, speed) {
  const vf = car.fwd, err = wrapA(Math.atan2(x - car.x, z - car.z) - car.yaw), I = car.in; I.steer = clamp(-err * 3.2, -1, 1); I.hand = false;
  I.thr = vf < speed ? clamp((speed - vf) * 0.5, 0.2, 1) : 0; I.brk = vf > speed + 2.5 ? clamp((vf - speed) * 0.12, 0, 1) : 0;
  if (Math.abs(err) > 1.4 && vf > 14) { I.brk = 0.6; I.thr = 0; }
  if (car.stuck > 1.2 && car.stuck < 2.6) { I.thr = 0; I.brk = 1; I.steer *= -1; }
}
