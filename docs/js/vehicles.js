import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// Speeds in m/s, dimensions in metres. off = how much speed and grip it keeps off-road (0 to 1).
export const VEHICLES = [
  { id: 'vipera', name: 'Vipera GT', kind: 'Exotic sports car', top: 88, acc: 17, grip: 28, turn: 13, off: 0.12, mass: 1.3, len: 4.5, wid: 2.0, hgt: 1.15, wr: 0.36, wz: [1.35, -1.3], color: 0xd8180f, engine: 'v12', gadget: 'nitro' },
  { id: 'comet', name: 'Comet Seven', kind: 'Retro jet-age racer', top: 90, acc: 16, grip: 26, turn: 14, off: 0.3, mass: 1.2, len: 5.0, wid: 1.9, hgt: 1.2, wr: 0.38, wz: [1.55, -1.45], color: 0x0c8f8a, engine: 'turbine', gadget: 'glide' },
  { id: 'brawler', name: 'Brawler 440', kind: 'Muscle car', top: 83, acc: 18, grip: 23, turn: 14, off: 0.25, mass: 1.7, len: 5.0, wid: 2.0, hgt: 1.4, wr: 0.38, wz: [1.5, -1.4], color: 0x1b2a6b, engine: 'v8', gadget: 'shock' },
  { id: 'mule', name: 'Old Mule', kind: 'Farm pickup', top: 73, acc: 14, grip: 23, turn: 12, off: 0.7, mass: 2.1, len: 5.2, wid: 2.05, hgt: 1.9, wr: 0.44, wz: [1.65, -1.55], color: 0x3f7d4e, engine: 'v8', gadget: 'bales' },
  { id: 'shuttle', name: 'Soccer Shuttle', kind: 'Minivan', top: 71, acc: 13, grip: 24, turn: 12, off: 0.35, mass: 1.9, len: 4.9, wid: 2.0, hgt: 1.8, wr: 0.36, wz: [1.5, -1.45], color: 0x8a93a3, engine: 'i4', gadget: 'juice' },
  { id: 'tuktuk', name: 'Tuk Tuk Turbo', kind: 'Auto-rickshaw', top: 65, acc: 19, grip: 27, turn: 7, off: 0.45, mass: 0.7, len: 2.9, wid: 1.45, hgt: 1.8, wr: 0.27, wz: [1.05, -0.8], color: 0x1f9e3a, engine: 'putt', gadget: 'horn', tri: true },
  { id: 'crusher', name: 'Bonecrusher', kind: 'Monster truck', top: 70, acc: 17, grip: 22, turn: 11, off: 1.0, mass: 4.2, len: 5.2, wid: 3.0, hgt: 3.4, wr: 0.95, wz: [1.75, -1.75], color: 0x7a1fa8, engine: 'v8', gadget: 'stomp', monster: true },
  { id: 'drips', name: 'Sir Drips-a-Lot', kind: 'Ice cream truck', top: 67, acc: 13, grip: 23, turn: 11, off: 0.3, mass: 2.6, len: 5.2, wid: 2.1, hgt: 2.7, wr: 0.38, wz: [1.65, -1.5], color: 0xf28ab2, engine: 'i4', gadget: 'freeze' },
  { id: 'bean', name: 'Bubble Bean', kind: 'Micro car', top: 72, acc: 16, grip: 30, turn: 7, off: 0.3, mass: 0.7, len: 2.8, wid: 1.6, hgt: 1.55, wr: 0.28, wz: [0.88, -0.88], color: 0xf2b705, engine: 'i4', gadget: 'ghost' },
  { id: 'cheese', name: 'The Big Cheese', kind: 'School bus', top: 66, acc: 12, grip: 22, turn: 13, off: 0.3, mass: 5.0, len: 8.4, wid: 2.5, hgt: 3.0, wr: 0.5, wz: [2.9, -2.4], color: 0xf0a30a, engine: 'diesel', gadget: 'shield' },
];
// Not selectable: police and everyday traffic
export const EXTRAS = [
  { id: 'cop', name: 'Patrol', top: 90, acc: 19, grip: 29, turn: 13, off: 0.4, mass: 1.8, len: 4.9, wid: 1.95, hgt: 1.45, wr: 0.36, wz: [1.45, -1.4], color: 0x11151c, engine: 'v8' },
  { id: 'sedan', name: 'Sedan', top: 50, acc: 8, grip: 22, turn: 12, off: 0.3, mass: 1.4, len: 4.6, wid: 1.85, hgt: 1.45, wr: 0.33, wz: [1.35, -1.3], color: 0x9a2b2b, engine: 'i4' },
];
export const specOf = id => VEHICLES.find(v => v.id === id) || EXTRAS.find(v => v.id === id);

export const GADGETS = {
  nitro: { name: 'Nitro Burst', icon: 'N', desc: 'Three seconds of huge acceleration.', cool: 11 },
  glide: { name: 'Rocket Glide', icon: 'G', desc: 'Launch off the road and sail over trouble.', cool: 12 },
  shock: { name: 'Thunder Rev', icon: 'T', desc: 'An engine shockwave that shoves nearby cars away.', cool: 13 },
  bales: { name: 'Hay Drop', icon: 'H', desc: 'Drop three hay bales behind you.', cool: 10 },
  juice: { name: 'Juice Spill', icon: 'J', desc: 'Leave a slick that spins out whoever follows.', cool: 10 },
  horn: { name: 'Horn of Chaos', icon: 'H', desc: 'Everyone ahead swerves aside and slows down.', cool: 12 },
  stomp: { name: 'Monster Stomp', icon: 'S', desc: 'Leap, then flatten whatever you land near.', cool: 12 },
  freeze: { name: 'Brain Freeze', icon: 'F', desc: 'Freeze the nearest vehicle ahead of you.', cool: 13 },
  ghost: { name: 'Ghost Mode', icon: 'G', desc: 'Pass straight through other cars for five seconds.', cool: 14 },
  shield: { name: 'Bus-ted!', icon: 'B', desc: 'Become an unstoppable ram for five seconds.', cool: 14 },
};
export const PAINTS = [0xd8180f, 0x0c8f8a, 0x1b2a6b, 0xf2b705, 0xf4f4f0, 0x14161a, 0xf28ab2, 0x7a1fa8];
export const GOLD = 0xffc53d;

const DARK = 0x15171a, GLASS = 0x0b1118, CHROME = 0xc9ced6, RUBBER = 0x121212, WHITE = 0xf4f4f0;
const col = new THREE.Color();

export class Kit {
  constructor() { this.parts = { gloss: [], matte: [], glow: [], tail: [], red: [], blue: [] }; }
  add(kind, geo, color) {
    if (geo.index) geo = geo.toNonIndexed();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    const n = geo.attributes.position.count, a = new Float32Array(n * 3); col.set(color);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts[kind].push(geo); return this;
  }
  box(kind, c, w, h, l, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, l); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
    return this.add(kind, g.translate(x, y, z), c);
  }
  pair(kind, c, w, h, l, x, y, z, rx = 0, rz = 0) { return this.box(kind, c, w, h, l, x, y, z, rx, 0, rz).box(kind, c, w, h, l, -x, y, z, rx, 0, -rz); }
  cyl(kind, c, r1, r2, h, x, y, z, axis = 'y', seg = 14) {
    const g = new THREE.CylinderGeometry(r1, r2, h, seg); if (axis === 'z') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateZ(Math.PI / 2);
    return this.add(kind, g.translate(x, y, z), c);
  }
  ball(kind, c, r, x, y, z, sx = 1, sy = 1, sz = 1) { return this.add(kind, new THREE.SphereGeometry(r, r > 0.3 ? 16 : 8, r > 0.3 ? 11 : 6).scale(sx, sy, sz).translate(x, y, z), c); }
  build() { const o = {}; for (const k in this.parts) if (this.parts[k].length) o[k] = mergeGeometries(this.parts[k]); return o; }
}

function rounded(pts) {   // [z, y, cornerRadius]
  const out = [];
  pts.forEach((p, i) => {
    const r = p[2] || 0, a = pts[i - 1], b = pts[i + 1];
    if (!r || !a || !b) return out.push([p[0], p[1]]);
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), ra = Math.min(r, la * 0.48) / la, rb = Math.min(r, lb * 0.48) / lb;
    const A = [p[0] + (a[0] - p[0]) * ra, p[1] + (a[1] - p[1]) * ra], B = [p[0] + (b[0] - p[0]) * rb, p[1] + (b[1] - p[1]) * rb];
    for (let k = 0; k <= 4; k++) { const t = k / 4, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]); }
  });
  return out;
}
// Extrude a side profile (front to back, over the top) across the car's width, with wheel arches cut in.
function profile(top, w, o = {}) {
  const pts = rounded(top), y0 = pts[0][1], bev = o.bevel ?? 0.07;
  if (o.arch) for (const zc of [...o.arch.z].sort((a, b) => a - b)) {
    const R = o.arch.r * 1.16, cy = o.arch.r, ph = Math.asin(Math.max(-1, Math.min(1, (y0 - cy) / R)));
    for (let k = 0; k <= 10; k++) { const t = Math.PI - ph + (2 * ph - Math.PI) * k / 10; pts.push([zc + R * Math.cos(t), cy + R * Math.sin(t)]); }
  }
  const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  let g = new THREE.ExtrudeGeometry(sh, { depth: w - 2 * bev, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 1, steps: 1 });
  g.translate(0, 0, -(w - 2 * bev) / 2).rotateY(-Math.PI / 2); g.deleteAttribute('uv');
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i); const y = P.getY(i), z = P.getZ(i);
    if (o.tumble && y > o.belt) x *= 1 - o.tumble * Math.min(1, (y - o.belt) / (o.roof - o.belt));
    if (o.nose && z > o.nose[0]) { const k = (z - o.nose[0]) / (o.nose[1] - o.nose[0]); x *= 1 - o.nose[2] * k * k; }
    if (o.rear && z < o.rear[0]) { const k = (o.rear[0] - z) / (o.rear[0] - o.rear[1]); x *= 1 - o.rear[2] * k * k; }
    P.setX(i, x);
  }
  g = toCreasedNormals(g, 0.62); return g;
}
// Dark glass volume with painted roof and pillars
function cabin(k, color, pts, w, belt, roof, tumble, pillars, o = {}) {
  const opt = { tumble, belt, roof, bevel: 0.04 };
  k.add('gloss', profile(pts, w, opt), GLASS);
  const ys = pts.filter(p => p[1] > roof - 0.12), zf = Math.max(...ys.map(p => p[0])), zr = Math.min(...ys.map(p => p[0]));
  k.add('gloss', profile([[zf + 0.08, roof - 0.06], [zf - 0.05, roof + 0.025, 0.05], [zr + 0.05, roof + 0.025, 0.05], [zr - 0.1, roof - 0.08]], w + 0.03, { ...opt, bevel: 0.02 }), o.roofColor ?? color);
  for (const p of pillars) k.add('gloss', profile([[p[0], belt - 0.03], [p[1], roof], [p[1] - p[2], roof], [p[0] - p[2], belt - 0.03]], w + 0.03, { ...opt, bevel: 0.01 }), o.pillarColor ?? color);
}

function face(k, zf, zr, y, x, o = {}) {   // lamps
  const w = o.w ?? 0.38, h = o.h ?? 0.13;
  k.pair('glow', 0xfff3d0, w, h, 0.06, x, y, zf); k.pair('tail', 0xff1a10, o.tw ?? w, o.th ?? h, 0.05, o.tx ?? x, o.ty ?? y + 0.08, zr);
}

const BUILD = {
  vipera(k, c, s) {
    k.add('gloss', profile([[2.2, 0.2], [2.25, 0.42, 0.1], [1.35, 0.72, 0.5], [0.75, 0.78, 0.3], [-0.9, 0.86, 0.4], [-1.7, 0.94, 0.3], [-2.2, 0.86, 0.12], [-2.22, 0.3]], s.wid, { arch: { z: s.wz, r: s.wr }, nose: [0.9, 2.25, 0.2], rear: [-1.3, -2.25, 0.08], belt: 0.6, roof: 1, tumble: 0.12 }), c);
    cabin(k, c, [[1.05, 0.7], [0.15, 1.13, 0.3], [-0.55, 1.13, 0.4], [-1.75, 0.88], [-1.7, 0.7]], 1.66, 0.74, 1.13, 0.26, [[-0.35, -0.6, 0.12]]);
    k.box('matte', DARK, 1.5, 0.1, 0.5, 0, 0.2, 2.0).box('matte', DARK, 1.5, 0.18, 0.1, 0, 0.36, -2.2);
    k.pair('matte', DARK, 0.06, 0.2, 0.55, 0.96, 0.6, -0.65, 0, 0.1).box('gloss', c, 1.8, 0.05, 0.32, 0, 1.13, -2.02).pair('gloss', DARK, 0.06, 0.24, 0.2, 0.62, 0.99, -2.0);
    for (let i = 0; i < 3; i++) k.box('matte', DARK, 0.9, 0.03, 0.12, 0, 0.99 - i * 0.045, -1.2 - i * 0.2, -0.2);
    k.pair('gloss', c, 0.2, 0.12, 0.14, 1.0, 0.92, 0.6); face(k, 2.02, -2.21, 0.55, 0.6, { w: 0.34, h: 0.08, tw: 0.46, th: 0.07, ty: 0.72 });
    k.cyl('gloss', CHROME, 0.07, 0.07, 0.12, 0.25, 0.32, -2.25, 'z').cyl('gloss', CHROME, 0.07, 0.07, 0.12, -0.25, 0.32, -2.25, 'z');
  },
  comet(k, c, s) {   // needle nose, side turbine pods, one tall central fin
    k.add('gloss', profile([[2.5, 0.38], [2.5, 0.52, 0.08], [1.0, 0.8, 0.9], [-0.6, 0.92, 0.6], [-2.0, 0.78, 0.4], [-2.45, 0.6, 0.1], [-2.45, 0.34]], 1.0, { bevel: 0.2, nose: [0.2, 2.5, 0.62], rear: [-0.8, -2.45, 0.3] }), c);
    for (const x of [0.68, -0.68]) {
      k.add('gloss', new THREE.CapsuleGeometry(0.27, 3.0, 6, 16).rotateX(Math.PI / 2).translate(x, 0.5, 0.0), 0xf0e6cf);
      k.cyl('gloss', 0xc9743a, 0.24, 0.2, 0.3, x, 0.5, 1.72, 'z').cyl('matte', DARK, 0.19, 0.19, 0.04, x, 0.5, 1.88, 'z').cyl('gloss', 0xc9743a, 0.17, 0.26, 0.4, x, 0.5, -1.85, 'z').cyl('tail', 0xff5a18, 0.15, 0.15, 0.03, x, 0.5, -2.06, 'z');
    }
    k.box('matte', DARK, 1.5, 0.12, 2.6, 0, 0.36, 0);
    k.ball('gloss', GLASS, 0.48, 0, 0.88, -0.1, 0.82, 0.78, 1.5).box('gloss', 0xc9743a, 0.05, 0.05, 1.5, 0, 1.25, -0.1);
    k.add('gloss', profile([[-0.75, 0.8], [-1.7, 1.5, 0.15], [-2.3, 1.55, 0.05], [-2.1, 0.7]], 0.09, { bevel: 0.03 }), 0xc9743a);
    k.pair('gloss', c, 0.9, 0.05, 0.4, 0.75, 0.9, -1.75, 0, -0.25);
    k.cyl('glow', 0xfff3d0, 0.13, 0.13, 0.05, 0, 0.6, 2.28, 'z'); k.pair('glow', 0xfff3d0, 0.1, 0.1, 0.05, 0.68, 0.72, 1.55);
    k.pair('gloss', DARK, 0.5, 0.06, 0.12, 0.75, 0.42, 1.55).pair('gloss', DARK, 0.5, 0.06, 0.12, 0.75, 0.42, -1.45);
  },
  brawler(k, c, s) {
    k.add('gloss', profile([[2.45, 0.3], [2.5, 0.85, 0.08], [2.3, 0.95, 0.1], [0.9, 1.0, 0.2], [-1.5, 1.0, 0.2], [-2.4, 0.98, 0.08], [-2.5, 0.6, 0.1], [-2.42, 0.32]], s.wid, { arch: { z: s.wz, r: s.wr }, nose: [1.8, 2.5, 0.05], rear: [-1.8, -2.5, 0.05], belt: 0.72, roof: 1.1, tumble: 0.08 }), c);
    cabin(k, c, [[0.95, 0.9], [0.2, 1.4, 0.15], [-0.75, 1.4, 0.35], [-2.0, 1.0], [-1.9, 0.9]], 1.68, 0.96, 1.4, 0.22, [[-0.35, -0.55, 0.14], [-0.95, -0.8, 0.3]]);
    for (const x of [0.3, -0.3]) k.box('gloss', WHITE, 0.24, 0.02, 1.35, x, 1.0, 1.6, 0.036).box('gloss', WHITE, 0.24, 0.02, 0.95, x, 1.435, -0.3);
    k.box('matte', DARK, 0.62, 0.17, 0.75, 0, 1.06, 1.5).box('gloss', CHROME, 0.4, 0.08, 0.5, 0, 1.17, 1.5);
    k.box('matte', DARK, 1.75, 0.26, 0.06, 0, 0.72, 2.47).box('gloss', CHROME, 1.9, 0.09, 0.14, 0, 0.45, 2.48).box('gloss', CHROME, 1.9, 0.09, 0.14, 0, 0.48, -2.47);
    k.box('gloss', c, 1.8, 0.05, 0.3, 0, 1.14, -2.35).pair('gloss', c, 0.06, 0.14, 0.25, 0.8, 1.06, -2.33);
    face(k, 2.5, -2.5, 0.72, 0.68, { w: 0.24, h: 0.2, tw: 0.62, th: 0.14, tx: 0.52, ty: 0.75 });
    k.pair('gloss', CHROME, 0.1, 0.1, 1.5, 1.0, 0.27, 0);
  },
  mule(k, c, s) {
    k.add('gloss', profile([[2.55, 0.42], [2.6, 0.95, 0.12], [2.35, 1.15, 0.2], [1.05, 1.22, 0.1], [-0.75, 1.22], [-0.78, 0.8], [-2.55, 0.8], [-2.58, 0.45]], s.wid - 0.05, { arch: { z: s.wz, r: s.wr }, nose: [1.7, 2.6, 0.1] }), c);
    cabin(k, c, [[1.05, 1.15], [0.5, 1.88, 0.12], [-0.6, 1.88, 0.1], [-0.72, 1.15]], 1.72, 1.2, 1.88, 0.14, [[-0.55, -0.45, 0.16], [0.2, 0.2, 0.09]], { roofColor: 0xe8dfc8 });
    k.pair('gloss', c, 0.09, 0.45, 1.85, 0.94, 1.02, -1.66).box('gloss', c, 1.95, 0.45, 0.08, 0, 1.02, -2.55).box('matte', 0x6b4a2c, 1.75, 0.05, 1.75, 0, 0.83, -1.65);
    for (const [x, z] of [[0.42, -1.2], [-0.42, -1.25], [0.05, -2.05]]) k.box('matte', 0xd9b24a, 0.72, 0.42, 0.6, x, 1.07, z).box('matte', 0x8a5a2a, 0.74, 0.44, 0.04, x, 1.07, z);
    k.box('matte', DARK, 1.3, 0.34, 0.06, 0, 0.85, 2.58); for (let i = -3; i < 4; i++) k.box('gloss', CHROME, 0.05, 0.32, 0.08, i * 0.17, 0.85, 2.59);
    k.box('gloss', CHROME, 2.0, 0.14, 0.16, 0, 0.5, 2.62).box('gloss', CHROME, 1.9, 0.14, 0.14, 0, 0.5, -2.62);
    k.cyl('glow', 0xfff3d0, 0.15, 0.15, 0.06, 0.78, 0.9, 2.58, 'z').cyl('glow', 0xfff3d0, 0.15, 0.15, 0.06, -0.78, 0.9, 2.58, 'z').pair('tail', 0xff1a10, 0.12, 0.26, 0.05, 0.9, 1.0, -2.6);
  },
  shuttle(k, c, s) {
    k.add('gloss', profile([[2.35, 0.3], [2.42, 0.7, 0.2], [1.75, 1.0, 0.35], [1.2, 1.06, 0.1], [-2.3, 1.08, 0.08], [-2.42, 0.7, 0.1], [-2.35, 0.32]], s.wid, { arch: { z: s.wz, r: s.wr }, nose: [1.3, 2.42, 0.16], rear: [-1.8, -2.42, 0.06] }), c);
    cabin(k, c, [[1.6, 1.0], [0.55, 1.72, 0.25], [-2.05, 1.74, 0.15], [-2.32, 1.0]], 1.8, 1.05, 1.74, 0.16, [[0.55, 0.35, 0.09], [-0.55, -0.55, 0.12], [-1.55, -1.5, 0.1], [-2.12, -1.95, 0.16]]);
    k.pair('gloss', DARK, 0.05, 0.06, 2.0, 0.68, 1.84, -0.8); k.box('gloss', DARK, 1.36, 0.05, 0.06, 0, 1.84, -0.2).box('gloss', DARK, 1.36, 0.05, 0.06, 0, 1.84, -1.4);
    for (const [x, z] of [[0.3, -0.5], [-0.25, -0.9], [0.15, -1.2]]) k.ball('gloss', WHITE, 0.17, x, 2.0, z).box('matte', DARK, 0.1, 0.1, 0.1, x, 2.13, z);
    k.box('matte', DARK, 1.1, 0.14, 0.06, 0, 0.55, 2.4); face(k, 2.24, -2.4, 0.78, 0.68, { w: 0.4, h: 0.16, tw: 0.16, th: 0.42, tx: 0.86, ty: 0.95 });
    k.pair('gloss', c, 0.18, 0.13, 0.12, 1.02, 1.12, 1.05).box('matte', DARK, 0.04, 0.05, 1.3, 1.0, 0.86, -0.9);
  },
  tuktuk(k, c, s) {
    const Y = 0xf6c21a;
    k.add('gloss', profile([[1.35, 0.4], [1.38, 0.75, 0.2], [1.05, 1.02, 0.12], [0.85, 1.02], [0.8, 0.42], [-0.15, 0.4], [-0.2, 0.85, 0.05], [-1.4, 0.88, 0.1], [-1.42, 0.35]], 1.35, { bevel: 0.08, nose: [0.3, 1.4, 0.5] }), c);
    k.box('gloss', c, 1.3, 0.1, 1.2, 0, 0.36, 0.25).box('matte', 0x7a2020, 1.15, 0.18, 0.5, 0, 0.92, -0.6).box('matte', 0x7a2020, 1.15, 0.55, 0.12, 0, 1.15, -0.88);
    k.add('gloss', profile([[1.05, 1.62], [0.85, 1.8, 0.2], [-1.2, 1.82, 0.25], [-1.42, 0.85], [-1.32, 0.85], [-1.12, 1.68, 0.2], [0.9, 1.66]], 1.42, { bevel: 0.05, nose: [0.2, 1.1, 0.12] }), Y);
    k.add('gloss', profile([[1.12, 1.0], [0.92, 1.68], [0.88, 1.68], [1.08, 1.0]], 0.98, { bevel: 0.01 }), 0x3a5868).pair('gloss', DARK, 0.05, 0.75, 0.05, 0.52, 1.32, 1.0, -0.28).pair('gloss', DARK, 0.05, 0.85, 0.05, 0.64, 1.25, -0.25);
    k.ball('matte', 0x8a5a3c, 0.15, 0, 1.38, 0.2).box('matte', 0xf0f0e8, 0.42, 0.45, 0.25, 0, 1.06, 0.15).box('matte', 0x7a2020, 0.45, 0.12, 0.4, 0, 0.8, 0.1).box('matte', DARK, 0.7, 0.04, 0.05, 0, 1.05, 0.65).ball('matte', 0xe85d1a, 0.16, 0, 1.45, 0.18, 1.05, 0.7, 1.05);
    for (let i = -5; i <= 5; i++) k.ball('matte', i % 2 ? 0xff8a00 : 0xffd21a, 0.06, i * 0.1, 1.58 - 0.08 * Math.cos(i * 0.3), 1.06);
    for (const x of [0.69, -0.69]) { k.box('gloss', Y, 0.03, 0.08, 1.1, x, 0.75, -0.8); for (let i = 0; i < 4; i++) k.ball('gloss', i % 2 ? 0xe8267a : 0xff8a00, 0.07, x, 0.6, -0.4 - i * 0.28, 0.3, 1, 1); }
    k.cyl('glow', 0xfff3d0, 0.13, 0.13, 0.06, 0, 0.78, 1.4, 'z').pair('tail', 0xff1a10, 0.12, 0.12, 0.05, 0.5, 0.65, -1.43);
  },
  crusher(k, c, s) {
    const P = (p) => p.map(a => [a[0], a[1] + 1.05, a[2]]);
    k.add('gloss', profile(P([[2.35, 0.45], [2.4, 0.95, 0.12], [2.2, 1.12, 0.15], [0.95, 1.2, 0.1], [-0.75, 1.2], [-0.8, 1.1], [-2.4, 1.1, 0.05], [-2.42, 0.5]]), 1.95, { nose: [1.4, 2.4, 0.08] }), c);
    cabin(k, c, P([[0.95, 1.12], [0.4, 1.82, 0.12], [-0.6, 1.82, 0.1], [-0.75, 1.12]]), 1.68, 2.22, 2.87, 0.15, [[-0.5, -0.45, 0.16]]);
    k.box('matte', DARK, 0.9, 0.35, 4.2, 0, 1.25, 0).cyl('gloss', CHROME, 0.14, 0.14, 2.3, 0, 0.95, 1.75, 'x').cyl('gloss', CHROME, 0.14, 0.14, 2.3, 0, 0.95, -1.75, 'x');
    for (const z of [1.75, -1.75]) for (const x of [0.6, -0.6]) k.cyl('gloss', 0xf2b705, 0.09, 0.09, 0.8, x, 1.3, z).cyl('gloss', DARK, 0.05, 0.05, 1.0, x * 1.15, 1.3, z * 0.9);
    k.box('gloss', CHROME, 0.75, 0.35, 0.8, 0, 2.35, 1.5).box('gloss', c, 0.5, 0.25, 0.5, 0, 2.62, 1.55).pair('gloss', CHROME, 0.1, 0.55, 0.1, 0.5, 2.3, 1.7, 0, -0.4);
    k.pair('gloss', CHROME, 0.08, 0.95, 0.08, 0.8, 2.6, -1.0).box('gloss', CHROME, 1.68, 0.08, 0.08, 0, 3.08, -1.0); for (const x of [-0.6, -0.2, 0.2, 0.6]) k.cyl('glow', 0xfff3d0, 0.13, 0.13, 0.1, x, 3.2, -0.95, 'z');
    for (const x of [0.99, -0.99]) for (let i = 0; i < 5; i++) k.box('gloss', i % 2 ? 0xffd21a : 0xff6a00, 0.02, 0.32 - i * 0.05, 0.5, x, 1.8 + (i % 2) * 0.1, 1.9 - i * 0.55, 0.5);
    for (let i = -3; i <= 3; i++) k.add('gloss', new THREE.ConeGeometry(0.09, 0.26, 4).rotateX(Math.PI).translate(i * 0.24, 1.68, 2.44), WHITE);
    k.box('matte', DARK, 1.75, 0.34, 0.05, 0, 1.75, 2.4); face(k, 2.4, -2.42, 2.02, 0.72, { w: 0.34, h: 0.14, tw: 0.16, th: 0.34 });
  },
  drips(k, c, s) {
    k.add('gloss', profile([[2.55, 0.35], [2.6, 0.9, 0.15], [2.2, 1.15, 0.2], [1.6, 1.2], [-2.5, 1.2], [-2.55, 0.4]], s.wid, { arch: { z: s.wz, r: s.wr }, nose: [1.7, 2.6, 0.14] }), c);
    cabin(k, WHITE, [[2.0, 1.15], [1.45, 2.05, 0.1], [0.6, 2.05], [0.6, 1.15]], 1.88, 1.2, 2.05, 0.08, [[0.8, 0.8, 0.2]]);
    k.add('gloss', profile([[0.85, 1.15], [0.85, 2.45, 0.15], [-2.5, 2.45, 0.15], [-2.52, 1.15]], 2.1, { bevel: 0.1 }), WHITE);
    k.box('gloss', GLASS, 0.04, 0.6, 1.4, -1.06, 1.85, -0.75).box('gloss', c, 0.45, 0.05, 1.6, -1.25, 2.22, -0.75, 0, 0, 0.35).box('gloss', CHROME, 0.3, 0.05, 1.5, -1.15, 1.5, -0.75);
    for (let i = 0; i < 9; i++) k.box('gloss', i % 2 ? WHITE : c, 0.02, 0.16, 0.36, 1.06, 2.28, 0.6 - i * 0.36);
    for (const [y, z, cc] of [[1.75, -0.3, 0x7ad1c0], [1.75, -1.1, 0xf2b705], [1.75, -1.9, 0xe8267a]]) k.ball('gloss', cc, 0.2, 1.06, y + 0.12, z, 0.15, 1, 1).add('gloss', new THREE.ConeGeometry(0.17, 0.42, 10).rotateX(Math.PI).scale(0.2, 1, 1).translate(1.07, y - 0.2, z), 0xcf8f45);
    k.add('gloss', new THREE.ConeGeometry(0.42, 1.0, 14).rotateX(Math.PI).translate(0, 2.95, -0.6), 0xcf8f45).ball('gloss', 0xf9e3ec, 0.5, 0, 3.6, -0.6).ball('gloss', c, 0.38, 0, 4.0, -0.6).ball('gloss', 0xd8180f, 0.13, 0, 4.42, -0.6);
    k.box('gloss', CHROME, 1.9, 0.12, 0.12, 0, 0.48, 2.62); face(k, 2.5, -2.55, 0.85, 0.7, { w: 0.26, h: 0.24, tw: 0.2, th: 0.2, tx: 0.85, ty: 1.3 });
  },
  bean(k, c, s) {
    k.add('gloss', profile([[1.32, 0.3], [1.4, 0.65, 0.25], [1.0, 0.92, 0.3], [-1.0, 0.95, 0.3], [-1.4, 0.65, 0.25], [-1.32, 0.3]], s.wid, { arch: { z: s.wz, r: s.wr }, bevel: 0.16, nose: [0.3, 1.4, 0.24], rear: [-0.3, -1.4, 0.24] }), c);
    k.ball('gloss', GLASS, 0.74, 0, 0.92, -0.05, 0.9, 0.86, 1.32);
    k.add('gloss', new THREE.SphereGeometry(0.76, 18, 6, 0, Math.PI * 2, 0, 0.62).scale(0.9, 0.86, 1.32).translate(0, 0.925, -0.05), WHITE);
    k.pair('gloss', c, 0.03, 0.6, 0.1, 0.62, 1.15, -0.05, 0, 0.35);
    k.ball('glow', 0xfff3d0, 0.15, 0.42, 0.72, 1.24, 1, 1, 0.5).ball('glow', 0xfff3d0, 0.15, -0.42, 0.72, 1.24, 1, 1, 0.5).ball('tail', 0xff1a10, 0.09, 0.45, 0.72, -1.3, 1, 1, 0.5).ball('tail', 0xff1a10, 0.09, -0.45, 0.72, -1.3, 1, 1, 0.5);
    k.box('gloss', CHROME, 0.9, 0.07, 0.1, 0, 0.42, 1.4).box('gloss', CHROME, 0.9, 0.07, 0.1, 0, 0.42, -1.4);
    k.cyl('gloss', CHROME, 0.07, 0.07, 0.06, 0, 1.0, -1.32, 'z').box('gloss', CHROME, 0.3, 0.05, 0.04, 0, 1.0, -1.37).cyl('gloss', CHROME, 0.03, 0.03, 0.3, 0, 0.92, -1.25, 'z');
  },
  cheese(k, c, s) {
    k.add('gloss', profile([[4.15, 0.5], [4.2, 1.2, 0.15], [3.9, 1.45, 0.2], [2.7, 1.55], [2.65, 1.6], [-4.1, 1.6], [-4.15, 0.55]], 2.35, { arch: { z: s.wz, r: s.wr }, nose: [2.6, 4.2, 0.16] }), c);
    cabin(k, c, [[2.75, 1.5], [2.45, 2.85, 0.2], [-3.95, 2.85, 0.25], [-4.12, 1.5]], 2.35, 1.6, 2.85, 0.07, [2.15, 1.25, 0.35, -0.55, -1.45, -2.35, -3.25, -3.9].map(z => [z, z, 0.12]), {});
    k.pair('matte', DARK, 0.03, 0.08, 6.7, 1.18, 1.3, -0.75).pair('matte', DARK, 0.03, 0.08, 6.7, 1.18, 0.85, -0.75);
    k.box('gloss', DARK, 1.5, 0.22, 0.05, 0, 2.72, 2.62, -0.2).box('matte', DARK, 1.5, 0.5, 0.05, 0, 0.98, 4.2).box('gloss', DARK, 2.3, 0.22, 0.2, 0, 0.55, 4.22).box('gloss', DARK, 2.3, 0.22, 0.2, 0, 0.6, -4.2);
    k.box('gloss', 0xd8180f, 0.04, 0.5, 0.5, 1.25, 1.75, 1.75);
    for (const [x, y, z, r] of [[1.18, 1.1, -1, 0.2], [1.18, 1.08, 0.7, 0.13], [-1.18, 1.1, -0.2, 0.2], [-1.18, 1.05, -2, 0.14], [1.18, 1.12, -3.1, 0.15]]) k.ball('gloss', 0xb87400, r, x, y, z, 0.12, 1, 1);
    k.pair('tail', 0xff9a10, 0.2, 0.2, 0.06, 0.85, 2.7, -4.05); face(k, 4.12, -4.17, 1.1, 0.86, { w: 0.26, h: 0.26, tw: 0.26, th: 0.26, ty: 1.35 });
  },
  sedan(k, c, s) {
    k.add('gloss', profile([[2.25, 0.3], [2.3, 0.68, 0.14], [1.9, 0.86, 0.2], [0.95, 0.94, 0.1], [-1.5, 0.96, 0.1], [-2.2, 0.9, 0.1], [-2.3, 0.6, 0.1], [-2.25, 0.32]], s.wid, { arch: { z: s.wz, r: s.wr }, nose: [1.4, 2.3, 0.12], rear: [-1.6, -2.3, 0.08] }), c);
    cabin(k, c, [[1.05, 0.88], [0.35, 1.42, 0.2], [-0.95, 1.42, 0.25], [-1.7, 0.9]], 1.62, 0.93, 1.42, 0.2, [[0.0, -0.05, 0.1], [-1.0, -0.85, 0.16]]);
    k.box('matte', DARK, 1.0, 0.16, 0.05, 0, 0.55, 2.29); face(k, 2.2, -2.28, 0.68, 0.64, { w: 0.36, h: 0.13, ty: 0.74 });
  },
  cop(k, c, s) {
    BUILD.sedan(k, c, s);
    k.pair('gloss', WHITE, 0.03, 0.42, 1.7, 0.925, 0.68, -0.1).box('gloss', DARK, 1.5, 0.06, 0.32, 0, 1.47, -0.2).box('matte', DARK, 1.1, 0.4, 0.12, 0, 0.55, 2.38);
    k.box('red', 0xff1010, 0.65, 0.13, 0.26, 0.38, 1.56, -0.2).box('blue', 0x1040ff, 0.65, 0.13, 0.26, -0.38, 1.56, -0.2);
  },
};

function wheelGeo(s) {
  const k = new Kit(), r = s.wr, w = s.monster ? 0.85 : r * 0.62;
  k.cyl('gloss', RUBBER, r, r, w, 0, 0, 0, 'x', 16);
  k.cyl('gloss', s.id === 'tuktuk' ? 0xf6c21a : CHROME, r * 0.62, r * 0.62, w + 0.03, 0, 0, 0, 'x', 14).cyl('gloss', DARK, r * 0.5, r * 0.5, w + 0.045, 0, 0, 0, 'x', 14);
  for (let i = 0; i < 5; i++) k.add('gloss', new THREE.BoxGeometry(w + 0.07, r * 1.06, r * 0.15).rotateX(i * Math.PI / 5), CHROME);
  if (s.monster) for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; k.add('gloss', new THREE.BoxGeometry(w + 0.04, 0.12, 0.2).translate(0, r, 0).rotateX(a), RUBBER); }
  return k.build().gloss;
}

const cache = new Map();
export const MAT = {
  gloss: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.28, envMapIntensity: 1.0 }),
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.85 }),
  ghost: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.3, transparent: true, opacity: 0.35, depthWrite: false }),
  ice: new THREE.MeshStandardMaterial({ color: 0x9fe3ff, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.55 }),
};
const blobTex = (() => {
  let t; return () => {
    if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 31);
    r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(0.6, 'rgba(0,0,0,.45)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return (t = new THREE.CanvasTexture(c));
  };
})();

export function makeVehicle(id, color) {
  const s = specOf(id); color ??= s.color;
  const key = id + color;
  if (!cache.has(key)) { const k = new Kit(); BUILD[id](k, color, s); cache.set(key, k.build()); }
  const wk = 'w' + id; if (!cache.has(wk)) cache.set(wk, wheelGeo(s));
  const G = cache.get(key), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const lamp = { glow: new THREE.MeshBasicMaterial({ vertexColors: true }), tail: new THREE.MeshBasicMaterial({ vertexColors: true }), red: new THREE.MeshBasicMaterial({ vertexColors: true }), blue: new THREE.MeshBasicMaterial({ vertexColors: true }) };
  const solid = [];
  for (const p in G) { const m = new THREE.Mesh(G[p], MAT[p] || lamp[p]); m.castShadow = !!MAT[p]; if (MAT[p]) solid.push([m, MAT[p]]); body.add(m); }
  const wheels = [], hx = s.monster ? 1.22 : s.wid / 2 - s.wr * 0.33;
  const spots = s.tri ? [[0, s.wz[0], 1], [hx, s.wz[1], 0], [-hx, s.wz[1], 0]] : [[hx, s.wz[0], 1], [-hx, s.wz[0], 1], [hx, s.wz[1], 0], [-hx, s.wz[1], 0]];
  for (const [x, z, front] of spots) {
    const piv = new THREE.Group(); piv.position.set(x, s.wr, z); piv.rotation.order = 'YXZ';
    const m = new THREE.Mesh(cache.get(wk), MAT.gloss); m.castShadow = true; solid.push([m, MAT.gloss]); piv.add(m); root.add(piv); wheels.push({ piv, m, front });
  }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(s.wid * 1.5, s.len * 1.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  blob.position.y = 0.04; blob.renderOrder = 2; root.add(blob);
  const ice = new THREE.Mesh(new THREE.BoxGeometry(s.wid * 1.15, s.hgt * 1.1, s.len * 1.08).translate(0, s.hgt * 0.55, 0), MAT.ice); ice.visible = false; root.add(ice);
  return {
    root, body, wheels, blob, ice, lamp, spec: s,
    ghost(on) { for (const [m, mat] of solid) m.material = on ? MAT.ghost : mat; },
    dispose() { for (const k in lamp) lamp[k].dispose(); blob.geometry.dispose(); blob.material.dispose(); ice.geometry.dispose(); },
  };
}
