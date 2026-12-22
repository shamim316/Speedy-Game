// Track data and geometry maths. No rendering in here, so tools/check-tracks.mjs can test it in Node.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, y, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y, s = 1) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  return lerp(
    lerp(hash2(xi, yi, s), hash2(xi + 1, yi, s), fx),
    lerp(hash2(xi, yi + 1, s), hash2(xi + 1, yi + 1, s), fx), fy);
}
export function fbm(x, y, s = 1, oct = 4) {
  let v = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { v += a * noise(x, y, s + i * 17); n += a; a *= 0.5; x *= 2.03; y *= 2.03; }
  return v / n;
}

// Control points: [x, z, height, flag] in units of 100 m for x and z, metres for height.
// Flags: 'b' = bridge, 't' = tunnel, applied from this point to the next.
export const TRACKS = [
  {
    id: 'coast', name: 'Coral Coast', blurb: 'Palm-lined bays, a long sea bridge and a climb into green hills.',
    seed: 11, hw: 8, water: 0, defaults: { time: 'day', weather: 'clear' }, music: 'coastline',
    pts: [[-8, 3.6, 9], [-6, 4.6, 7], [-3.6, 4.5, 9, 'b'], [-1.6, 5.9, 13, 'b'], [0.8, 5.9, 12], [2.6, 4.6, 10], [4.8, 5.1, 14], [7, 4.5, 22], [8.4, 2.6, 34],
      [7.3, 0.6, 46], [5, 0.9, 54], [3.2, -0.7, 60], [4.6, -2.9, 70, 't'], [7, -4.1, 76], [6.5, -6.7, 74], [3.7, -7.3, 64], [1.4, -5.5, 56],
      [-0.8, -3.9, 48], [-0.4, -1.5, 40], [-2.4, 0.4, 33], [-4.8, -0.7, 30], [-5.3, -3.4, 30], [-7.6, -4.3, 26], [-9, -1.9, 18], [-9.2, 1, 12]],
    natural(x, z) {
      const coast = 470 + 90 * Math.sin(x / 260) + 60 * (noise(x / 180, 3, 5) - 0.5);
      const inland = coast - z;
      const hills = fbm(x / 330, z / 330, 11) * 95 + fbm(x / 90, z / 90, 23, 3) * 16;
      const edge = smooth(950, 1180, Math.max(Math.abs(x), -z)) * 70;
      const h = smooth(-40, 520, inland) * (hills + 8) + edge * smooth(0, 300, inland);
      return inland < 60 ? lerp(-14, h + 1.5, smooth(-60, 60, inland)) : h + 1.5;
    },
  },
  {
    id: 'canyon', name: 'Redrock Run', blurb: 'Desert mesas, a gorge bridge and dust in your mirrors.',
    seed: 29, hw: 8.5, water: -100, defaults: { time: 'sunset', weather: 'clear' }, music: 'gravel',
    pts: [[-8, 6, 20], [-4.5, 7.3, 24], [-1, 6.1, 32], [1.2, 3.9, 40, 'b'], [3.7, 4.2, 42], [5.4, 6.5, 38], [8, 6.3, 34], [9, 3.6, 40], [7.3, 1.5, 50],
      [4.5, 1, 58], [2.7, -1.2, 62], [4.4, -3.3, 56], [7.5, -3.3, 48], [8.9, -5.6, 40], [7, -7.9, 34], [3.4, -7.8, 30, 't'], [0.6, -6.2, 28],
      [-2.2, -7.2, 24], [-5, -8.2, 20], [-7.8, -6.7, 20], [-7.4, -3.9, 28], [-4.5, -2.8, 38], [-2.5, -0.6, 44], [-4, 1.8, 38], [-7, 1.7, 30], [-9, 3.5, 24]],
    natural(x, z) {
      const n = fbm(x / 260, z / 260, 29, 4);
      let t = n * 7; const f = Math.floor(t);
      t = (f + smooth(0.55, 0.95, t - f)) / 7;
      let h = t * 190 - 42 + fbm(x / 45, z / 45, 31, 2) * 7;
      const gx = x - 245 - 60 * Math.sin(z / 210);
      if (z > -100) h = lerp(h, -28, (1 - smooth(22, 62, Math.abs(gx))) * smooth(-60, 200, z) * (1 - smooth(560, 640, z)));
      return h + smooth(980, 1180, Math.max(Math.abs(x), Math.abs(z))) * 90;
    },
  },
  {
    id: 'snow', name: 'Frostpeak Pass', blurb: 'Pine forest switchbacks up to a frozen summit, then a fast descent.',
    seed: 47, hw: 7.5, water: -100, defaults: { time: 'day', weather: 'snow' }, music: 'carbon',
    pts: [[-7, -7, 20], [-3.5, -8, 22], [0, -7.1, 28], [3.5, -8, 36], [7, -7, 48], [8.4, -4.5, 62], [5.6, -3, 76], [2.4, -4, 88], [-0.8, -3.6, 98, 't'],
      [-2.6, -1.7, 108], [0, -0.2, 118], [3.6, -0.5, 128], [7, -0.2, 140], [8.6, 2.1, 148], [6.4, 4, 146], [3.2, 3, 138], [0.5, 3.8, 126, 'b'],
      [0.5, 6.4, 112], [-2.4, 7.9, 98], [-5.4, 6.8, 82], [-5.1, 3.9, 68], [-7.5, 2.2, 56], [-8.4, -0.8, 44], [-6.4, -2.7, 34], [-8.2, -4.8, 26]],
    natural(x, z) {
      const r = 1 - Math.abs(2 * fbm(x / 420, z / 420, 47, 4) - 1);
      return smooth(-900, 300, z * 0.8 + x * 0.45) * 95 + r * r * 90 - 28 + fbm(x / 70, z / 70, 53, 3) * 14
        + smooth(960, 1180, Math.max(Math.abs(x), Math.abs(z))) * 130;
    },
  },
  {
    id: 'city', name: 'Neon Harbor', blurb: 'Downtown blocks, humpback hills and a mile of glowing signs.',
    seed: 71, hw: 9, water: -100, city: true, defaults: { time: 'night', weather: 'clear' }, music: 'lastexit',
    pts: [[-7, -6, 6], [-4.6, -6, 8], [-2, -6, 14], [-0.6, -4.6, 9], [-0.6, -2.7, 8], [0.8, -1.4, 13], [2.5, -1.4, 6], [4, -1.4, 7], [5.3, -2.8, 10], [5.3, -4.9, 6], [6.8, -6.2, 6],
      [8.4, -5, 8], [8.4, -2.4, 18], [8.4, 0, 8], [8.4, 2.4, 12], [7, 3.8, 10], [4.8, 3.8, 6], [3.4, 5, 8], [3.4, 6.5, 14], [2, 7.8, 9, 't'], [-1.4, 7.8, 7],
      [-2.8, 6.4, 8], [-2.8, 3.4, 18], [-4.2, 2, 9], [-6.6, 2, 7], [-8.2, 0.6, 9], [-8.2, -2, 16], [-8.2, -4.7, 8]],
    natural(x, z) {
      return 7 + 5 * noise(x / 300, z / 300, 71) + smooth(1020, 1190, Math.max(Math.abs(x), Math.abs(z))) * 70;
    },
  },
  {
    id: 'bazaar', name: 'Marigold Bazaar', blurb: 'Market streets, lantern strings, tea terraces and a river crossing.',
    seed: 83, hw: 7.5, water: 0, defaults: { time: 'sunset', weather: 'clear' }, music: 'dhol',
    pts: [[-7.5, -3, 12], [-7.8, -6, 18], [-5, -7.4, 28], [-2, -6.4, 36], [-0.6, -3.9, 40], [1.6, -4.6, 48], [3, -7, 58], [6, -7.6, 66], [8.2, -5.4, 68], [7.4, -2.5, 60],
      [4.9, -1, 50], [5.5, 1.6, 40], [8, 3.1, 30], [7.8, 6, 22], [5, 7.3, 16], [2.3, 6, 12, 'b'], [1.3, 3.2, 12, 'b'], [-0.9, 1.3, 14], [-2.7, 3.6, 16], [-2.3, 6.5, 20], [-4.8, 8, 24],
      [-7.6, 6.4, 22], [-7.4, 3.4, 18], [-5.4, 1.2, 14], [-6, -0.9, 12]],
    natural(x, z) {
      let h = fbm(x / 340, z / 340, 83, 4) * 105 - 12 - z * 0.022;
      const f = Math.floor(h / 7); h = lerp(h, (f + smooth(0.35, 0.75, h / 7 - f)) * 7, smooth(-50, -300, z));
      const rx = (z - 330) - 120 * Math.sin(x / 300);
      const wide = smooth(-120, 100, x) * (1 - smooth(330, 520, x));
      h = lerp(h, -9, (1 - smooth(45, 130, Math.hypot(rx, (x - 170) * 0.6))) * Math.max(wide, 0.0));
      return Math.max(h, -9) + smooth(960, 1180, Math.max(Math.abs(x), Math.abs(z))) * 110;
    },
  },
];

export const DS = 4;      // metres between road samples
export const WORLD = 2400, CELL = 8, GN = WORLD / CELL + 1;

export function sampleTrack(def) {
  const P = def.pts.map(p => ({ x: p[0] * 100, z: p[1] * 100, y: p[2], f: p[3] || '' }));
  const n = P.length, raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = P[(i + n - 1) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const d = (a, b) => Math.sqrt(Math.hypot(a.x - b.x, a.z - b.z));
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    for (let k = 0; k < 200; k++) {
      const t = lerp(t1, t2, k / 200), o = { f: p1.f };
      for (const c of ['x', 'z', 'y']) {
        const A1 = lerp(p0[c], p1[c], (t - t0) / (t1 - t0)), A2 = lerp(p1[c], p2[c], (t - t1) / (t2 - t1)), A3 = lerp(p2[c], p3[c], (t - t2) / (t3 - t2));
        const B1 = lerp(A1, A2, (t - t0) / (t2 - t0)), B2 = lerp(A2, A3, (t - t1) / (t3 - t1));
        o[c] = lerp(B1, B2, (t - t1) / (t2 - t1));
      }
      raw.push(o);
    }
  }
  let L = 0; const cum = [0];
  for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length]; L += Math.hypot(a.x - b.x, a.z - b.z); cum.push(L); }
  const N = Math.round(L / DS), step = L / N;
  const F = () => new Float32Array(N);
  const T = { N, step, len: L, hw: def.hw, px: F(), py: F(), pz: F(), tx: F(), tz: F(), curv: F(), vmax: F(), bridge: new Uint8Array(N), tunnel: new Uint8Array(N), railL: new Uint8Array(N), railR: new Uint8Array(N) };
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = i * step; while (cum[j + 1] < s) j++;
    const a = raw[j], b = raw[(j + 1) % raw.length], t = (s - cum[j]) / (cum[j + 1] - cum[j]);
    T.px[i] = lerp(a.x, b.x, t); T.pz[i] = lerp(a.z, b.z, t); T.py[i] = lerp(a.y, b.y, t);
    T.bridge[i] = a.f === 'b' ? 1 : 0; T.tunnel[i] = a.f === 't' ? 1 : 0;
  }
  const blur = (arr, w, passes) => {
    for (let p = 0; p < passes; p++) {
      const c = arr.slice();
      for (let i = 0; i < N; i++) { let v = 0; for (let k = -w; k <= w; k++) v += c[(i + k + N) % N]; arr[i] = v / (2 * w + 1); }
    }
  };
  blur(T.px, 3, 2); blur(T.pz, 3, 2); blur(T.py, 6, 2);
  // Trim tunnels so they never cover a whole control segment's ends
  for (const arr of [T.tunnel]) { const c = arr.slice(); for (let i = 0; i < N; i++) if (c[i] && !(c[(i + 8) % N] && c[(i + N - 8) % N])) arr[i] = 0; }
  for (let i = 0; i < N; i++) {
    const a = (i + N - 1) % N, b = (i + 1) % N, dx = T.px[b] - T.px[a], dz = T.pz[b] - T.pz[a], l = Math.hypot(dx, dz);
    T.tx[i] = dx / l; T.tz[i] = dz / l;
  }
  for (let i = 0; i < N; i++) {
    const a = (i + N - 1) % N, b = (i + 1) % N;
    T.curv[i] = (T.tx[a] * T.tz[b] - T.tz[a] * T.tx[b]) / (2 * step);   // positive bends right
  }
  blur(T.curv, 3, 1);
  for (let i = 0; i < N; i++) T.vmax[i] = Math.min(120, Math.sqrt(27 / Math.max(1e-4, Math.abs(T.curv[i]))));
  for (let k = 0; k < 2; k++) for (let i = N - 1; i >= 0; i--) {   // braking distance, worked out backwards
    const nx = T.vmax[(i + 1) % N]; T.vmax[i] = Math.min(T.vmax[i], Math.sqrt(nx * nx + 2 * 20 * step));
  }
  return T;
}

export class Track {
  constructor(def) {
    Object.assign(this, sampleTrack(def));
    this.def = def; this.water = def.water;
    this.grid = new Map(); this.ramps = []; this.colliders = [];
    this.buildTerrain(); this.buildRails();
  }
  buildTerrain() {
    const { N, px, pz, py, hw, def, bridge } = this;
    const h = this.h = new Float32Array(GN * GN), near = this.near = new Uint16Array(GN * GN), dist = this.dist = new Float32Array(GN * GN);
    const flat = hw + 10, blend = def.city ? 40 : 62;
    for (let gz = 0; gz < GN; gz++) for (let gx = 0; gx < GN; gx++) {
      const x = gx * CELL - WORLD / 2, z = gz * CELL - WORLD / 2;
      let bi = 0, bd = 1e12;
      for (let i = 0; i < N; i += 6) { const dx = px[i] - x, dz = pz[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
      const c = bi; for (let k = -6; k <= 6; k++) { const i = (c + k + N) % N, dx = px[i] - x, dz = pz[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
      const d = Math.sqrt(bd), q = gz * GN + gx, nat = def.natural(x, z);
      near[q] = bi; dist[q] = d;
      if (bridge[bi] && bridge[(bi + 4) % N] && bridge[(bi + N - 4) % N]) h[q] = Math.min(nat, py[bi] - lerp(7, 0, smooth(20, 90, d)));
      else h[q] = lerp(py[bi] - 0.35, nat, smooth(flat, flat + blend, d));
    }
  }
  buildRails() {
    const { N, hw } = this, W = this.def.water;
    for (const [arr, side] of [[this.railR, 1], [this.railL, -1]]) {
      const want = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const o = side * (hw + 26), g = this.terrain(this.px[i] - this.tz[i] * o, this.pz[i] + this.tx[i] * o);
        const drop = this.py[i] - g;
        want[i] = drop > 5 || g < W + 0.5 || this.bridge[i] || this.tunnel[i] ? 1 : 0;
      }
      for (let i = 0; i < N; i++) { let c = 0; for (let k = -7; k <= 7; k++) c += want[(i + k + N) % N]; arr[i] = c >= 6 || this.bridge[i] || this.tunnel[i] ? 1 : 0; }
    }
  }
  // Terrain height, matching the triangles that get drawn
  terrain(x, z) {
    const fx = clamp((x + WORLD / 2) / CELL, 0, GN - 1.001), fz = clamp((z + WORLD / 2) / CELL, 0, GN - 1.001);
    const ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, h = this.h, q = iz * GN + ix;
    const a = h[q], b = h[q + 1], c = h[q + GN], d = h[q + GN + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  // Nearest point on the road: sample index, distance along (s), lateral offset (+ = right), road height
  project(x, z, out = {}) {
    const { N, px, pz, tx, tz, py, step } = this;
    const gx = clamp(Math.round((x + WORLD / 2) / CELL), 0, GN - 1), gz = clamp(Math.round((z + WORLD / 2) / CELL), 0, GN - 1);
    let c = this.near[gz * GN + gx], bi = c, bd = 1e12;
    for (let k = -4; k <= 4; k++) { const i = (c + k + N) % N, dx = px[i] - x, dz = pz[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
    const dx = x - px[bi], dz = z - pz[bi];
    const al = dx * tx[bi] + dz * tz[bi];
    let s = bi * step + al; if (s < 0) s += this.len; if (s >= this.len) s -= this.len;
    const o = al >= 0 ? (bi + 1) % N : (bi + N - 1) % N, t = clamp(Math.abs(al) / step, 0, 1);
    out.i = bi; out.s = s; out.lat = -dx * tz[bi] + dz * tx[bi]; out.y = lerp(py[bi], py[o], t);
    return out;
  }
  at(s, lat = 0, out = {}) {
    s = ((s % this.len) + this.len) % this.len;
    const f = s / this.step, i = Math.floor(f) % this.N, j = (i + 1) % this.N, t = f - Math.floor(f);
    const tx = lerp(this.tx[i], this.tx[j], t), tz = lerp(this.tz[i], this.tz[j], t);
    out.i = i; out.tx = tx; out.tz = tz; out.yaw = Math.atan2(tx, tz);
    out.x = lerp(this.px[i], this.px[j], t) - tz * lat; out.z = lerp(this.pz[i], this.pz[j], t) + tx * lat;
    out.y = lerp(this.py[i], this.py[j], t);
    return out;
  }
  // Ground under a car. y lets us tell a bridge deck from the riverbed below it.
  height(x, z, y = 1e9) {
    const p = this.project(x, z, this._p || (this._p = {})), a = Math.abs(p.lat), hw = this.hw;
    let g;
    if (a < hw + 3 && y > p.y - 2.5) {
      if (a <= hw) g = p.y; else {
        g = this.bridge[p.i] ? (a < hw + 1.6 ? p.y : this.terrain(x, z)) : lerp(p.y, this.terrain(x, z), (a - hw) / 3);
      }
    } else g = this.terrain(x, z);
    for (const r of this.ramps) {
      const dx = x - r.x, dz = z - r.z; if (dx * dx + dz * dz > 120) continue;
      const f = dx * r.sx + dz * r.cz, l = -dx * r.cz + dz * r.sx;
      if (Math.abs(l) < r.w && f > -r.l && f < r.l) { const t = (f + r.l) / (2 * r.l); g = Math.max(g, r.y + r.h * t * t * 0.55 + r.h * t * 0.45); }
    }
    return g;
  }
  addCollider(c) {
    this.colliders.push(c);
    const R = c.r || Math.hypot(c.hx, c.hz);
    for (let gx = Math.floor((c.x - R - 3) / 24); gx <= Math.floor((c.x + R + 3) / 24); gx++)
      for (let gz = Math.floor((c.z - R - 3) / 24); gz <= Math.floor((c.z + R + 3) / 24); gz++) {
        const k = gx * 1000 + gz; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(c);
      }
  }
  nearColliders(x, z) { return this.grid.get(Math.floor(x / 24) * 1000 + Math.floor(z / 24)) || []; }
}
