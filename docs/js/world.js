import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Track, TRACKS, CELL, GN, WORLD, clamp, lerp, smooth, noise, fbm, rng } from './track.js';
import { Kit } from './vehicles.js';

const C = (h) => new THREE.Color(h);
const TIMES = {
  day: { sun: [0.45, 0.62, 0.4], sunCol: 0xfff1d6, sunI: 3.1, hemiI: 1.25, env: 0.75, stars: 0, exposure: 1.0 },
  sunset: { sun: [-0.75, 0.2, 0.42], sunCol: 0xffbe86, sunI: 2.7, hemiI: 1.2, env: 0.7, stars: 0.12, exposure: 1.05 },
  night: { sun: [0.3, 0.6, -0.5], sunCol: 0x9db8ff, sunI: 0.95, hemiI: 1.25, env: 0.75, stars: 1, exposure: 1.15 },
};
const SKIES = {
  coast: { day: [0x1c6fc4, 0xbfe3ee], sunset: [0x3a3f86, 0xffa873], night: [0x050a1c, 0x1c2f52] },
  canyon: { day: [0x2f78c0, 0xf0dcc0], sunset: [0x47407e, 0xff8f56], night: [0x070818, 0x2c2440] },
  snow: { day: [0x5f8fc0, 0xe2ecf4], sunset: [0x4c5a94, 0xffc0a8], night: [0x060c1e, 0x2a3c5e] },
  city: { day: [0x4585c4, 0xd3dfe6], sunset: [0x382f70, 0xff8a7a], night: [0x0a0820, 0x47265f] },
  bazaar: { day: [0x3a86c8, 0xf3e6c4], sunset: [0x5a3a7c, 0xffb05e], night: [0x0b0a20, 0x40284a] },
};
const canvas = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
function tex(c, o = {}) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (o.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = o.aniso || 4; return t;
}

const SIGNS = [['VOLTA', 'COLA', '#d8180f', '#ffe9b0'], ['NOODLE', 'NINE', '#14161a', '#ffcf1a'], ['MOTEL', 'ZZZ', '#0c8f8a', '#fff'], ['GRIPPO', 'TYRES', '#ffb000', '#14161a'],
  ['RADIO', '88.8', '#7a1fa8', '#8ff5ff'], ['CHAI', 'STOP', '#1f7a3a', '#ffe9b0'], ['TURBO', 'SOAP', '#f28ab2', '#1b2a6b'], ['MOON', 'BURGER', '#1b2a6b', '#ffb000']];
const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';

export class World {
  constructor(renderer, id, opt) {
    this.def = TRACKS.find(t => t.id === id); this.opt = opt; this.renderer = renderer;
    this.track = new Track(this.def); this.scene = new THREE.Scene(); this.rand = rng(this.def.seed * 101);
    this.time = opt.time; this.weather = opt.weather; this.low = opt.low; this.night = this.time === 'night'; this.spinners = []; this.lod = []; this.lodT = 0; this.tick = 0;
    this.snowy = id === 'snow';
    this.sky(); this.terrain(); this.road(); this.water(); this.props(); this.precip();
  }
  add(o) { this.scene.add(o); return o; }
  sky() {
    const T = TIMES[this.time], [top, hor] = SKIES[this.def.id][this.time].map(C), wet = this.weather !== 'clear', grey = C(this.night ? 0x141a28 : this.time === 'sunset' ? 0x9a8588 : 0xaab4be);
    if (wet) { top.lerp(grey, 0.6); hor.lerp(grey, 0.55); }
    const dir = this.sunDir = new THREE.Vector3(...T.sun).normalize();
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: top }, hor: { value: hor }, sunCol: { value: C(T.sunCol) }, dir: { value: dir }, stars: { value: wet ? 0 : T.stars }, night: { value: this.night ? 1 : 0 }, cloud: { value: wet ? 0.85 : this.def.id === 'canyon' ? 0.3 : 0.5 }, t: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 d; uniform vec3 top,hor,sunCol,dir; uniform float stars,night,cloud,t;
        float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec3 v=normalize(d); float y=max(v.y,0.);
          vec3 c=mix(hor,top,pow(y,.55)); float s=max(dot(v,dir),0.);
          c+=sunCol*(pow(s,8.)*.22*(1.-night)+pow(s,60.)*.35*(1.-night*.7)+smoothstep(.9988,.9993,s)*(1.4-night*.4))*(1.-cloud*.45);
          if(stars>0.&&v.y>0.){ vec2 q=v.xz/(v.y+.35)*90.; float r=h(floor(q)); c+=stars*step(.988,r)*smoothstep(.5,.1,length(fract(q)-.5))*y*1.6; }
          if(v.y>.01){ vec2 q=v.xz/(v.y+.12)*1.5+t*.004; float f=n(q)*.5+n(q*2.1)*.27+n(q*4.3)*.15+n(q*8.7)*.08;
            float k=smoothstep(1.-cloud*.78,1.05-cloud*.35,f+.18)*smoothstep(.01,.16,v.y); vec3 cc=mix(mix(hor,vec3(1.),.55*(1.-night)),sunCol,.25*(1.-night)+pow(s,3.)*.3); c=mix(c,cc*mix(1.,.8,cloud*f),k*.8); }
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    const dome = this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), mat); dome.frustumCulled = false; dome.renderOrder = -10; this.add(dome);
    const fogFar = this.weather === 'clear' ? (this.low ? 1150 : 1700) : this.weather === 'snow' ? 620 : 800;
    this.fogCol = hor.clone(); this.scene.fog = new THREE.Fog(hor.clone(), this.weather === 'clear' ? 140 : 40, fogFar); this.far = fogFar + 60;
    const es = new THREE.Scene(); es.add(new THREE.Mesh(dome.geometry, mat)); const gr = new THREE.Mesh(new THREE.CircleGeometry(9, 20).rotateX(-Math.PI / 2).translate(0, -1, 0), new THREE.MeshBasicMaterial({ color: hor.clone().multiplyScalar(0.3) })); es.add(gr);
    const pm = new THREE.PMREMGenerator(this.renderer); this.env = pm.fromScene(es, 0.02, 0.1, 50); pm.dispose(); this.scene.environment = this.env.texture; this.scene.environmentIntensity = T.env;
    this.add(this.hemi = new THREE.HemisphereLight(top.clone().lerp(C(0xffffff), 0.45), C(this.snowy ? 0x9fb2c6 : this.def.id === 'canyon' ? 0x9a5a38 : 0x55603c), T.hemiI * (wet ? 1.3 : 1.15)));
    const sun = this.sun = new THREE.DirectionalLight(T.sunCol, T.sunI * (wet ? 0.45 : 1));
    if (!this.low) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = c.bottom = -70; c.right = c.top = 70; c.near = 10; c.far = 420; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; }
    this.add(sun); this.add(sun.target);
    this.renderer.toneMappingExposure = T.exposure;
  }
  groundColor(x, z, h, slope, d, out) {
    const n = noise(x / 23, z / 23, 7), m = fbm(x / 120, z / 120, 9, 3), id = this.def.id;
    const mix = (a, b, t) => out.set(a).lerp(this._c2.set(b), clamp(t, 0, 1));
    this._c2 ||= new THREE.Color();
    if (id === 'coast') { mix(0x5f9440, 0x86a84a, m * 1.6 - 0.3); out.lerp(this._c2.set(0x7a6a50), smooth(0.45, 0.8, slope)); out.lerp(this._c2.set(0xecd9a4), 1 - smooth(2.2, 6, h + n * 2)); }
    else if (id === 'canyon') { const b = 0.5 + 0.5 * Math.sin(h * 0.55 + n * 1.5); mix(0xc9803f, 0xd99a58, n); if (slope > 0.3) { this._c3 ||= new THREE.Color(); this._c3.set(0x9c4426).lerp(this._c2.set(0xc96f3c), b); out.lerp(this._c3, smooth(0.3, 0.6, slope)); } }
    else if (id === 'snow') { mix(0xe9f0f7, 0xd2dfec, m * 1.4 - 0.2); out.lerp(this._c2.set(0x5c6470), smooth(0.6, 0.95, slope + n * 0.15)); }
    else if (id === 'city') { mix(0x8a8c90, 0x64785a, smooth(0.5, 0.66, m)); }
    else { mix(0x6d9a3a, 0x4f8a36, m * 1.8 - 0.4); if (h > 24 && slope < 0.75) out.lerp(this._c2.set(0x2f7434), 0.35 + 0.35 * Math.sin(h * 1.8)); out.lerp(this._c2.set(0xa5693c), smooth(0.4, 0.75, slope)); out.lerp(this._c2.set(0xb98d58), 1 - smooth(1.5, 4, h + n)); }
    if (d < 26 && id !== 'snow' && id !== 'city') out.lerp(this._c2.set(id === 'canyon' ? 0xc08a55 : 0x9a865c), 0.45 * (1 - smooth(this.track.hw + 2, 24, d + n * 8)));
    if (this.weather === 'snow' && id !== 'snow') out.lerp(this._c2.set(0xe8eff5), 0.72 * (1 - smooth(0.5, 0.9, slope)));
    if (this.weather === 'rain') out.multiplyScalar(0.78);
    return out;
  }
  terrain() {
    const T = this.track, h = T.h, norm = new Float32Array(GN * GN * 3), cols = new Float32Array(GN * GN * 3), c = new THREE.Color();
    for (let z = 0; z < GN; z++) for (let x = 0; x < GN; x++) {
      const q = z * GN + x, l = h[z * GN + Math.max(0, x - 1)], r = h[z * GN + Math.min(GN - 1, x + 1)], u = h[Math.max(0, z - 1) * GN + x], d = h[Math.min(GN - 1, z + 1) * GN + x];
      const nx = (l - r) / (2 * CELL), nz = (u - d) / (2 * CELL), k = 1 / Math.hypot(nx, 1, nz);
      norm[q * 3] = nx * k; norm[q * 3 + 1] = k; norm[q * 3 + 2] = nz * k;
      this.groundColor(x * CELL - WORLD / 2, z * CELL - WORLD / 2, h[q], Math.hypot(nx, nz), T.dist[q], c); cols[q * 3] = c.r; cols[q * 3 + 1] = c.g; cols[q * 3 + 2] = c.b;
    }
    const detail = tex(canvas(256, 256, (g, w) => {
      const im = g.createImageData(w, w); for (let i = 0; i < w * w; i++) { const x = i % w, y = (i / w) | 0, t = 0.5 + 0.5 * Math.cos(x / w * Math.PI * 2); const v = 205 + 34 * (Math.random() - 0.5) + 60 * (lerp(noise(x / 16, y / 16, 3), noise(x / 5, y / 5, 4), 0.5) - 0.5) * (1 - 0.5 * t); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0);
    }));
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: detail });
    const S = 30;
    for (let cz = 0; cz < GN - 1; cz += S) for (let cx = 0; cx < GN - 1; cx += S) {
      const n = S + 1, pos = new Float32Array(n * n * 3), no = new Float32Array(n * n * 3), co = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), idx = [];
      for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
        const i = z * n + x, q = (cz + z) * GN + cx + x; pos[i * 3] = (cx + x) * CELL - WORLD / 2; pos[i * 3 + 1] = h[q]; pos[i * 3 + 2] = (cz + z) * CELL - WORLD / 2;
        for (let k = 0; k < 3; k++) { no[i * 3 + k] = norm[q * 3 + k]; co[i * 3 + k] = cols[q * 3 + k]; } uv[i * 2] = (cx + x) * CELL / 14; uv[i * 2 + 1] = (cz + z) * CELL / 14;
        if (x < S && z < S) idx.push(i, i + n, i + 1, i + 1, i + n, i + n + 1);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 3)); g.setAttribute('color', new THREE.BufferAttribute(co, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.add(m);
    }
  }
  // Ribbon along the track. fn(i) returns [[lateral, height above road, u], ...] or null to leave a gap.
  ribbon(fn, mat, o = {}) {
    const T = this.track, CH = 50, vs = o.vScale || 1 / 16;
    for (let a = 0; a < T.N; a += CH) {
      const pos = [], uv = [], idx = []; let prev = -1;
      for (let k = a; k <= Math.min(a + CH, T.N); k++) {
        const i = k % T.N, row = fn(i); if (!row) { prev = -1; continue; }
        const base = pos.length / 3;
        for (const [l, y, u, abs] of row) { pos.push(T.px[i] - T.tz[i] * l, (abs ? 0 : T.py[i]) + y, T.pz[i] + T.tx[i] * l); uv.push(u, k * T.step * vs); }
        if (prev >= 0) for (let j = 0; j < row.length - 1; j++) idx.push(prev + j, prev + j + 1, base + j, prev + j + 1, base + j + 1, base + j);
        prev = base;
      }
      if (!idx.length) continue;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = !!o.cast; this.add(m);
    }
  }
  road() {
    const T = this.track, hw = T.hw, W = hw + 3, id = this.def.id, wet = this.weather === 'rain', snow = this.snowy || this.weather === 'snow';
    const base = { coast: [86, 88, 92], canyon: [104, 92, 84], snow: [98, 104, 112], city: [58, 60, 66], bazaar: [100, 90, 80] }[id];
    const sh = { coast: '#a89468', canyon: '#b9824f', snow: '#dfe8f0', city: '#85888c', bazaar: '#a57a4c' }[id];
    const rt = tex(canvas(512, 512, (g, w, h) => {
      const X = l => (l + W) / (2 * W) * w; g.fillStyle = snow ? '#dfe8f0' : sh; g.fillRect(0, 0, w, h);
      g.fillStyle = `rgb(${base})`; g.fillRect(X(-hw), 0, X(hw) - X(-hw), h);
      for (let i = 0; i < 9000; i++) { const v = Math.random() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.1})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 3); }
      for (const l of [-hw * 0.72, -hw * 0.28, hw * 0.28, hw * 0.72]) { const gr = g.createLinearGradient(X(l - 0.9), 0, X(l + 0.9), 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(X(l - 0.9), 0, X(l + 0.9) - X(l - 0.9), h); }
      g.fillStyle = id === 'bazaar' ? '#e9e2cf' : '#eac23a'; g.fillRect(X(-0.26), 0, X(0.14) - X(0), h); g.fillRect(X(0.12), 0, X(0.14) - X(0), h);
      g.fillStyle = 'rgba(240,240,235,.92)'; g.fillRect(X(-hw + 0.35), 0, X(0.18) - X(0), h); g.fillRect(X(hw - 0.53), 0, X(0.18) - X(0), h);
      for (const l of [-hw / 2, hw / 2]) { g.fillRect(X(l - 0.08), 0, X(0.16) - X(0), h * 0.22); g.fillRect(X(l - 0.08), h * 0.5, X(0.16) - X(0), h * 0.22); }
      if (snow) for (let i = 0; i < 700; i++) { const s = Math.random() < 0.5 ? -1 : 1, l = s * (hw - Math.random() ** 2 * 2.4); g.fillStyle = 'rgba(232,240,247,.35)'; g.beginPath(); g.arc(X(l), Math.random() * h, 3 + Math.random() * 9, 0, 7); g.fill(); }
      if (id === 'city') { g.fillStyle = '#c9ccd0'; g.fillRect(X(-hw - 0.4), 0, X(0.4) - X(0), h); g.fillRect(X(hw), 0, X(0.4) - X(0), h); }
    }), { aniso: 8 });
    const mat = this.roadMat = new THREE.MeshStandardMaterial({ map: rt, roughness: wet ? 0.16 : this.night && id === 'city' ? 0.42 : 0.85, metalness: wet ? 0.25 : 0, color: wet ? 0x9a9ca2 : 0xffffff, envMapIntensity: wet ? 1.4 : 0.5 });
    const br = i => T.bridge[i] || T.bridge[(i + 1) % T.N] || T.bridge[(i + T.N - 1) % T.N];
    const u = l => (l + W) / (2 * W);
    this.ribbon(i => br(i) ? [[-hw - 1.6, 0, u(-hw - 1.6)], [-hw, 0, u(-hw)], [hw, 0, u(hw)], [hw + 1.6, 0, u(hw + 1.6)]] : [[-W, -0.55, 0], [-hw, 0, u(-hw)], [hw, 0, u(hw)], [W, -0.55, 1]], mat);
    // Guard rails
    const rail = tex(canvas(128, 64, (g, w, h) => {
      if (id === 'bazaar' || id === 'city') { g.fillStyle = id === 'city' ? '#a9adb3' : '#e8dcc4'; g.fillRect(0, 8, w, 56); g.fillStyle = id === 'city' ? '#d8180f' : '#c8482c'; g.fillRect(0, 8, w / 2, 12); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 54, w, 10); }
      else { g.fillStyle = '#6b6f75'; g.fillRect(8, 14, 10, 50); g.fillRect(72, 14, 10, 50); const gr = g.createLinearGradient(0, 6, 0, 36); gr.addColorStop(0, '#e6e9ec'); gr.addColorStop(0.45, '#8b9198'); gr.addColorStop(0.55, '#d4d8dc'); gr.addColorStop(1, '#7b8188'); g.fillStyle = gr; g.fillRect(0, 6, w, 30); }
    }));
    const rm = new THREE.MeshStandardMaterial({ map: rail, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.2 }); rail.center.set(0.5, 0.5); rail.rotation = Math.PI / 2;
    for (const [arr, s] of [[T.railR, 1], [T.railL, -1]]) this.ribbon(i => arr[i] ? [[s * (hw + 1.4), -0.1, 0], [s * (hw + 1.4), 0.95, 1]] : null, rm, { vScale: 1 / 8 });
    // Bridge deck and piers
    const conc = new THREE.MeshStandardMaterial({ color: this.def.id === 'bazaar' ? 0xc9ab86 : 0xa2a5a8, roughness: 0.9, side: THREE.DoubleSide });
    this.ribbon(i => br(i) ? [[-hw - 1.7, 0.02, 0], [-hw - 1.7, -1.6, 0], [hw + 1.7, -1.6, 1], [hw + 1.7, 0.02, 1]] : null, conc);
    const piers = [];
    for (let i = 0; i < T.N; i += 10) if (T.bridge[i] && T.bridge[(i + 5) % T.N]) {
      const top = T.py[i] - 1.5, yaw = Math.atan2(T.tx[i], T.tz[i]);
      for (const l of [-hw * 0.7, hw * 0.7]) piers.push(new THREE.BoxGeometry(1.8, 40, 2.2).translate(0, top - 20, 0).rotateY(yaw).translate(T.px[i] - T.tz[i] * l, 0, T.pz[i] + T.tx[i] * l));
      if (i % 20 === 0) for (const s of [-1, 1]) piers.push(new THREE.BoxGeometry(0.8, 16, 0.8).translate(0, top + 7, 0).rotateY(yaw).translate(T.px[i] - T.tz[i] * s * (hw + 2.3), 0, T.pz[i] + T.tx[i] * s * (hw + 2.3)));
      if (i % 20 === 0) piers.push(new THREE.BoxGeometry(2 * hw + 5.4, 0.8, 0.8).translate(0, top + 14, 0).rotateY(yaw).translate(T.px[i], 0, T.pz[i]));
    }
    if (piers.length) { const m = new THREE.Mesh(mergeGeometries(piers), conc); m.castShadow = true; this.add(m); }
    // Tunnels
    const R = hw + 2.6, arc = []; for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12; arc.push([-Math.cos(a) * R, -0.6 + Math.sin(a) * 8.6, k / 12]); }
    const tcol = { coast: 0x7d8377, canyon: 0xa85c38, snow: 0x8a93a0, city: 0x6a6d74, bazaar: 0xb98a5c }[id];
    this.ribbon(i => T.tunnel[i] ? arc : null, new THREE.MeshStandardMaterial({ color: tcol, roughness: 0.9, side: THREE.DoubleSide, emissive: tcol, emissiveIntensity: 0.12 }), { cast: true });
    this.ribbon(i => T.tunnel[i] && i % 6 < 3 ? [[-0.5, 7.85, 0], [0.5, 7.85, 1]] : null, new THREE.MeshBasicMaterial({ color: 0xffdf9e, side: THREE.DoubleSide }));
  }
  water() {
    if (this.def.water < -50) return;
    const nm = tex(canvas(256, 256, (g, w) => {
      const H = (x, y) => { let v = 0; for (const [a, b, p] of [[1, 2, 0], [3, 1, 2], [-2, 4, 1], [5, -3, 4], [7, 6, 3], [-9, 4, 5]]) v += Math.sin((x * a + y * b) / w * Math.PI * 2 + p) / Math.hypot(a, b); return v * 4; };
      const im = g.createImageData(w, w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, a = H(x, y); im.data[i] = 128 + (a - H(x + 1, y)) * 220; im.data[i + 1] = 128 + (a - H(x, y + 1)) * 220; im.data[i + 2] = 255; im.data[i + 3] = 255; } g.putImageData(im, 0, 0);
    }), { data: true }); nm.repeat.set(160, 160); this.waterN = nm;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: this.def.id === 'coast' ? 0x0f7f96 : 0x4d7a62, normalMap: nm, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.12, metalness: 0.15, envMapIntensity: 1.3 }));
    m.position.y = this.def.water; m.receiveShadow = true; this.add(m);
  }
  scatter(geo, list, o = {}) {
    if (!list.length) return; const cells = new Map(), d = new THREE.Object3D(); d.rotation.order = 'YXZ';
    for (const p of list) { const k = Math.floor(p.x / 200) * 100 + Math.floor(p.z / 200); (cells.get(k) || cells.set(k, []).get(k)).push(p); }
    for (const L of cells.values()) for (const [far, kind] of [...Object.keys(geo).filter(k => k !== 'far').map(k => [false, k]), ...(geo.far ? [[true, 'matte']] : [])]) {
      const mat = o.mat?.[kind] || this.propMat[kind], m = new THREE.InstancedMesh(far ? geo.far : geo[kind], mat, L.length);
      L.forEach((p, i) => { d.position.set(p.x, p.y, p.z); d.rotation.set(p.rx || 0, p.ry || 0, 0); const s = p.s || 1; d.scale.set(s * (p.sx || 1), s * (p.sy || 1), s * (p.sx || 1)); d.updateMatrix(); m.setMatrixAt(i, d.matrix); if (p.c && kind === 'matte') m.setColorAt(i, p.c); if (p.col) (p.col.inst ||= []).push([m, i]); });
      m.castShadow = kind === 'matte' && !o.flat && !far; m.receiveShadow = kind === 'matte' && !far; if (o.order) m.renderOrder = o.order; this.add(m);
      let cx = 0, cz = 0; for (const p of L) { cx += p.x / L.length; cz += p.z / L.length; } this.lod.push({ m, x: cx, z: cz, far, has: !!geo.far, small: o.small });
    }
  }
  prop(list, x, z, o) {
    const p = { x, z, y: this.track.terrain(x, z) - 0.15, ry: this.rand() * 7, ...o };
    if (o.r) { p.col = { x, z, r: o.r * (p.s || 1), h: p.y + (o.h || 5), brk: o.brk, y0: p.y }; this.track.addCollider(p.col); }
    list.push(p); return p;
  }
  // Put something beside the road: s in samples, lateral offset
  side(list, i, lat, o) { const T = this.track; i = ((i % T.N) + T.N) % T.N; return this.prop(list, T.px[i] - T.tz[i] * lat, T.pz[i] + T.tx[i] * lat, { ry: Math.atan2(T.tx[i], T.tz[i]), ...o }); }

  props() {
    const T = this.track, id = this.def.id, R = this.rand, hw = T.hw, W = this.def.water;
    this.propMat = { matte: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.2 }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }) };
    const snow = this.snowy || this.weather === 'snow', G = this.propGeo(snow);
    const cityish = i => id === 'city' || (id === 'bazaar' && (i < T.N * 0.1 || i > T.N * 0.86 || (i > T.N * 0.6 && i < T.N * 0.7)));
    this.cityish = cityish;
    if (id === 'city') this.city(); if (id === 'bazaar') this.shops();
    // Trees and rocks
    const kinds = { coast: [['palm', 0.5, 0.5], ['tree', 0.35, 0.7], ['bush', 0.15, 0]], canyon: [['cactus', 0.4, 0.4], ['rock', 0.35, 1.3], ['bush', 0.25, 0]], snow: [['pine', 0.85, 0.6], ['rock', 0.15, 1.3]], city: [['tree', 0.8, 0.6], ['bush', 0.2, 0]], bazaar: [['tree', 0.45, 0.7], ['palm', 0.3, 0.5], ['bush', 0.25, 0]] }[id];
    const lists = {}, want = (id === 'canyon' ? 1500 : id === 'city' ? 700 : 3000) * (this.low ? 0.5 : 1); let made = 0;
    for (let k = 0; k < want * 7 && made < want; k++) {
      const x = (R() - 0.5) * (WORLD - 120), z = (R() - 0.5) * (WORLD - 120), p = T.project(x, z), y = T.terrain(x, z), d = Math.hypot(x - T.px[p.i], z - T.pz[p.i]);
      if (d < hw + 9 || y < W + 1.6 || R() > (d < 60 ? 1 : d < 160 ? 0.55 : 0.16) || (cityish(p.i) && d < 75)) continue;
      const sl = Math.abs(T.terrain(x + 4, z) - y) + Math.abs(T.terrain(x, z + 4) - y); if (sl > 5) continue;
      let q = R(), t = kinds[0]; for (const c of kinds) { if (q < c[1]) { t = c; break; } q -= c[1]; }
      if (id === 'coast' && t[0] === 'tree' && y < 12) t = kinds[0];
      const s = t[0] === 'rock' ? 0.6 + R() * R() * 3 : 0.75 + R() * 0.6, c = new THREE.Color().setHSL(0, 0, 0.8 + R() * 0.2); c.r *= 0.92 + R() * 0.16;
      this.prop(lists[t[0]] ||= [], x, z, { s, r: t[2], h: 7, brk: t[0] === 'cactus', c, sy: 0.9 + R() * 0.3 }); made++;
    }
    for (const k in lists) this.scatter(G[k], lists[k], { small: k === 'bush' || k === 'rock' });
    // Lamps with pools of light
    const lamps = [], pools = [], every = id === 'city' ? 11 : id === 'bazaar' ? 13 : 0, sign = [], bill = [], barrels = [];
    for (let i = 0; i < T.N; i++) {
      const lit = every ? every : T.bridge[i] ? 14 : 0;
      if (lit && i % lit === 0 && !T.tunnel[i] && (id === 'city' || T.bridge[i] || cityish(i))) {
        const s = (i / lit) % 2 ? 1 : -1, deck = T.bridge[i];
        const p = this.side(lamps, i, s * (hw + (deck ? 1.9 : 3)), { r: deck ? 0 : 0.25, h: 8 }); p.y = deck ? T.py[i] : p.y; if (s > 0) p.ry += Math.PI;
        if (this.time !== 'day') pools.push({ x: T.px[i] - T.tz[i] * s * (hw - 1.5), z: T.pz[i] + T.tx[i] * s * (hw - 1.5), y: T.py[i] + 0.07, ry: Math.atan2(T.tx[i], T.tz[i]), rx: -Math.atan2(T.py[(i + 1) % T.N] - T.py[i], T.step), s: 1 });
      }
      if (Math.abs(T.curv[i]) > 1 / 135 && i % 5 === 0 && !T.tunnel[i] && !T.bridge[i]) { const s = T.curv[i] > 0 ? -1 : 1; this.side(sign, i, s * (hw + 3.4), { r: 0.5, h: 2, brk: true, sx: s < 0 ? -1 : 1 }); }
      if (i % 97 === 40 && !T.tunnel[i] && !T.bridge[i] && !cityish(i)) this.side(bill, i, (R() < 0.5 ? -1 : 1) * (hw + 13), { r: 1.2, h: 9, n: bill.length });
      if (i % 61 === 30 && !T.tunnel[i] && !T.bridge[i]) for (let k = 0; k < 3; k++) this.side(barrels, i + k, (i % 2 ? -1 : 1) * (hw + 2.6), { r: 0.5, h: 1.5, brk: true });
    }
    this.scatter(G.lamp, lamps); this.scatter(G.barrel, barrels, { small: true });
    if (pools.length) {
      const pt = tex(canvas(64, 64, g => { const r = g.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, 'rgba(255,225,170,.8)'); r.addColorStop(0.5, 'rgba(255,205,140,.28)'); r.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }), { repeat: false });
      this.scatter({ glow: new THREE.PlaneGeometry(19, 30).rotateX(-Math.PI / 2) }, pools, { flat: true, order: 1, mat: { glow: new THREE.MeshBasicMaterial({ map: pt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: this.night ? 0.75 : 0.2, fog: false, color: new THREE.Color(1.5, 1.35, 1.15) }) } });
    }
    const chev = tex(canvas(128, 64, (g) => { g.fillStyle = '#d8180f'; g.fillRect(0, 0, 128, 64); g.strokeStyle = '#fff'; g.lineWidth = 13; for (const x of [18, 58, 98]) { g.beginPath(); g.moveTo(x - 8, 6); g.lineTo(x + 14, 32); g.lineTo(x - 8, 58); g.stroke(); } }));
    this.scatter({ sgn: new THREE.PlaneGeometry(2.2, 1.1).translate(0, 1.5, 0), matte: G.post.matte }, sign, { small: true, mat: { sgn: new THREE.MeshStandardMaterial({ map: chev, side: THREE.DoubleSide, roughness: 0.6, emissive: 0xffffff, emissiveMap: chev, emissiveIntensity: this.night ? 0.5 : 0.08 }) } });
    for (const b of bill) { const n = b.n % SIGNS.length; this.scatter(G.billboard, [{ ...b, ry: b.ry + (b.n % 2 ? 0.35 : -0.35) }]); const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), this.signMat(n)); m.position.set(b.x, b.y + 7, b.z); m.rotation.y = b.ry + (b.n % 2 ? 0.35 : -0.35) + Math.PI; m.translateZ(0.25); this.add(m); }
    this.landmarks(G); this.gantry(); this.placeRamps(); this.placeTokens();
  }
  signMat(n) {
    this._sm ||= []; if (this._sm[n]) return this._sm[n]; const [a, b, bg, fg] = SIGNS[n];
    const t = tex(canvas(512, 256, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 800 118px ${FONT}`; g.fillText(a, w / 2, 86, 440); g.font = `800 92px ${FONT}`; g.fillText(b, w / 2, 184, 440); }), { repeat: false });
    return (this._sm[n] = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: this.night ? 0.95 : this.time === 'sunset' ? 0.35 : 0.1, roughness: 0.6 }));
  }
  propGeo(snow) {
    const o = {}, mk = fn => { const k = new Kit(); fn(k); return k.build(); }, jitter = (g, a, s) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + (noise(x * 2 + 9, y * 2 + z * 3 + 9, s) - 0.5) * a; p.setXYZ(i, x * n, y * n, z * n); } g.computeVertexNormals(); return g; };
    const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d), W = 0xe9f1f8;
    o.pine = mk(k => { k.cyl('matte', 0x4a3524, 0.16, 0.26, 1.6, 0, 0.8, 0, 'y', 6); for (const [y, r, h] of [[2.1, 1.9, 2.4], [3.6, 1.5, 2.2], [5.0, 1.05, 2.0], [6.2, 0.6, 1.5]]) { k.add('matte', new THREE.ConeGeometry(r, h, 8).translate(0, y, 0), 0x24513a); if (snow) k.add('matte', new THREE.ConeGeometry(r * 0.78, h * 0.72, 8).translate(0, y + h * 0.17, 0), W); } });
    o.tree = mk(k => { k.cyl('matte', 0x5a4029, 0.2, 0.32, 2.6, 0, 1.3, 0, 'y', 6); const c = snow ? W : 0x4c8a35; k.add('matte', jitter(ico(1.9), 0.5, 3).translate(0, 4.1, 0), c).add('matte', jitter(ico(1.35), 0.5, 5).translate(1.2, 3.3, 0.4), snow ? 0xcfdce8 : 0x3d7630).add('matte', jitter(ico(1.3), 0.5, 7).translate(-0.9, 3.5, -0.8), snow ? 0xdce7f0 : 0x5d9a3c); });
    o.palm = mk(k => {
      for (let i = 0; i < 5; i++) k.add('matte', new THREE.CylinderGeometry(0.17 - i * 0.012, 0.2 - i * 0.012, 1.55, 6).rotateZ(-0.05 * i).translate(0.04 * i * i * 1.4, 0.75 + i * 1.45, 0), i % 2 ? 0x8a6b48 : 0x7b5e3e);
      for (let i = 0; i < 9; i++) { const g = new THREE.PlaneGeometry(0.8, 3.4, 2, 3), p = g.attributes.position; for (let v = 0; v < p.count; v++) { const t = p.getY(v) / 3.4 + 0.5, x = p.getX(v) * Math.sin(Math.PI * Math.min(1, t + 0.12)) * 1.1; p.setXYZ(v, x, 0.75 * Math.sin(t * 2.6) - t * t * 1.7 - Math.abs(x) * 0.45, t * 3.2); } g.computeVertexNormals(); k.add('matte', g.rotateY(i * 0.698 + (i % 2) * 0.2).translate(0.9, 7.35, 0), snow ? 0xcfdce8 : i % 2 ? 0x4e9a3c : 0x3c8234); }
      for (let i = 0; i < 3; i++) k.ball('matte', 0x6b4a26, 0.17, 0.9 + Math.cos(i * 2.1) * 0.25, 7.15, Math.sin(i * 2.1) * 0.25);
    });
    o.cactus = mk(k => { const c = 0x4d7d43; k.add('matte', new THREE.CapsuleGeometry(0.32, 2.8, 3, 8).translate(0, 1.6, 0), c); for (const [s, y, h] of [[1, 1.5, 1.1], [-1, 2.0, 0.8]]) k.add('matte', new THREE.CapsuleGeometry(0.18, 0.55, 3, 7).rotateZ(Math.PI / 2).translate(s * 0.55, y, 0), c).add('matte', new THREE.CapsuleGeometry(0.19, h, 3, 7).translate(s * 0.85, y + h / 2, 0), c); });
    const rc = { canyon: 0xa8573a, snow: 0x7b8592 }[this.def.id] || 0x85807a;
    o.rock = mk(k => { k.add('matte', jitter(ico(1.3), 0.9, 8).scale(1, 0.75, 1).translate(0, 0.45, 0), rc); if (snow) k.add('matte', jitter(ico(1.0), 0.9, 8).scale(1, 0.45, 1).translate(0, 1.05, 0), W); });
    o.bush = mk(k => { k.add('matte', jitter(ico(0.8), 0.9, 6).scale(1.2, 0.7, 1).translate(0, 0.35, 0), snow ? 0xd8e4ee : this.def.id === 'canyon' ? 0x8b8a4a : 0x4c8238); });
    const far = fn => mk(fn).matte;
    o.pine.far = far(k => { k.add('matte', new THREE.ConeGeometry(1.6, 6, 5, 1, true).translate(0, 4, 0), snow ? 0x8fa8a4 : 0x24513a); });
    o.tree.far = far(k => { k.add('matte', new THREE.OctahedronGeometry(2.2).translate(0, 3.8, 0), snow ? W : 0x4c8a35).add('matte', new THREE.CylinderGeometry(0.25, 0.3, 2.4, 3, 1, true).translate(0, 1.2, 0), 0x5a4029); });
    o.palm.far = far(k => { k.add('matte', new THREE.CylinderGeometry(0.15, 0.2, 7.2, 3, 1, true).rotateZ(-0.1).translate(0.45, 3.6, 0), 0x7b5e3e); for (let i = 0; i < 4; i++) k.add('matte', new THREE.PlaneGeometry(6, 0.8).rotateX(-0.9).rotateY(i * Math.PI / 4).translate(0.9, 7.2, 0), snow ? 0xcfdce8 : 0x3c8234); });
    const on = this.time !== 'day';
    o.lamp = mk(k => { k.cyl('matte', 0x3a3f46, 0.09, 0.13, 7.5, 0, 3.75, 0, 'y', 6).box('matte', 0x3a3f46, 2.4, 0.1, 0.1, -1.1, 7.45, 0); k.box(on ? 'glow' : 'matte', on ? 0xffe2a8 : 0xd8d8d0, 0.8, 0.12, 0.3, -2.1, 7.36, 0); });
    o.barrel = mk(k => { k.cyl('matte', 0xf06a1a, 0.4, 0.42, 1.1, 0, 0.6, 0, 'y', 10).cyl('matte', 0xf4f4f0, 0.425, 0.425, 0.2, 0, 0.8, 0, 'y', 10).cyl('matte', 0xf4f4f0, 0.43, 0.43, 0.2, 0, 0.4, 0, 'y', 10); });
    o.post = mk(k => k.box('matte', 0x55585c, 0.1, 1.2, 0.1, 0, 0.6, -0.08));
    o.billboard = mk(k => k.box('matte', 0x4a4d52, 0.35, 5, 0.35, 3.2, 2.4, 0).box('matte', 0x4a4d52, 0.35, 5, 0.35, -3.2, 2.4, 0).box('matte', 0x33363a, 10.5, 5.5, 0.35, 0, 7, 0));
    o.cabin = mk(k => { k.box('matte', 0x6f4a2f, 7, 3.6, 8, 0, 1.5, 0); for (const s of [1, -1]) k.box('matte', snow ? W : 0x8c3b2a, 5.2, 0.35, 9.2, s * 2.1, 4.5, 0, 0, 0, -s * 0.72); k.add('matte', new THREE.CylinderGeometry(0.1, 3.7, 2.9, 4, 1).rotateY(Math.PI / 4).scale(1.32, 1, 1.45).translate(0, 4.5, 0), 0x5d3d27); k.box('matte', 0x77706a, 0.9, 3, 0.9, 1.8, 5.6, -2); for (const s of [1, -1]) for (const z of [-2, 2]) k.box(on ? 'glow' : 'gloss', on ? 0xffc870 : 0x26323c, 0.1, 1.1, 1.3, s * 3.52, 1.8, z); k.box('matte', 0x3b2718, 1.3, 2.3, 0.1, 0, 1.1, 4.02); });
    o.hut = mk(k => { k.box('matte', 0xf3ead8, 6, 3.4, 6, 0, 1.4, 0).add('matte', new THREE.ConeGeometry(5.6, 2.6, 4).rotateY(Math.PI / 4).translate(0, 4.3, 0), 0xd0683c); for (const s of [1, -1]) k.box(on ? 'glow' : 'matte', on ? 0xffc870 : 0x2f8fa0, 0.1, 1.2, 1.4, s * 3.02, 1.7, 0); k.box('matte', 0x2f8fa0, 1.2, 2.2, 0.1, 0, 0.9, 3.02); });
    return o;
  }
  facade(kind) {
    const lit = this.time !== 'day', paint = (g, w, h, em) => {
      g.fillStyle = em ? '#000' : kind ? '#fff' : '#d4d4d4'; g.fillRect(0, 0, w, h); const r = rng(5), nx = 8, ny = 16;
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const on = r() < 0.42, wm = r(), X = x * w / nx, Y = y * h / ny, cw = w / nx, ch = h / ny;
        if (em) { if (on) { g.fillStyle = wm < 0.6 ? '#ffd48a' : wm < 0.85 ? '#cfe4ff' : '#ff9ad0'; g.globalAlpha = 0.55 + r() * 0.45; g.fillRect(X + cw * 0.18, Y + ch * 0.2, cw * 0.64, ch * 0.56); g.globalAlpha = 1; } else r(); }
        else { r(); if (kind) { g.fillStyle = '#6d4a33'; g.fillRect(X + cw * 0.14, Y + ch * 0.14, cw * 0.72, ch * 0.7); } g.fillStyle = '#26323e'; g.fillRect(X + cw * 0.18, Y + ch * 0.2, cw * 0.64, ch * 0.56); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(X, Y + ch * 0.94, cw, ch * 0.06); }
      }
    };
    const m = new THREE.MeshStandardMaterial({ map: tex(canvas(256, 512, (g, w, h) => paint(g, w, h, false))), vertexColors: true, roughness: kind ? 0.85 : 0.45, metalness: kind ? 0 : 0.25 });
    if (lit) { m.emissive = C(0xffffff); m.emissiveMap = tex(canvas(256, 512, (g, w, h) => paint(g, w, h, true))); m.emissiveIntensity = this.night ? 0.95 : 0.5; } return m;
  }
  block(store, x, z, w, d, h, ry, color, o = {}) {   // textured building box with a collider
    const T = this.track, c = Math.cos(ry), s = Math.sin(ry); let y0 = 1e9;
    for (const a of [-1, 1]) for (const b of [-1, 1]) y0 = Math.min(y0, T.terrain(x + a * w / 2 * c + b * d / 2 * s, z - a * w / 2 * s + b * d / 2 * c)); y0 -= 1;
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal, cols = new Float32Array(uv.count * 3), cc = C(color), u0 = Math.floor(this.rand() * 8) / 8, v0 = Math.floor(this.rand() * 16) / 16;
    for (let i = 0; i < uv.count; i++) { const wd = Math.abs(n.getX(i)) > 0.5 ? d : w, roof = Math.abs(n.getY(i)) > 0.5; uv.setXY(i, roof ? 0.01 : u0 + uv.getX(i) * Math.round(wd / 3.4) / 8, roof ? 0.002 : v0 + uv.getY(i) * Math.round(h / 3.6) / 16); const k = roof ? 0.5 : 1; cols[i * 3] = cc.r * k; cols[i * 3 + 1] = cc.g * k; cols[i * 3 + 2] = cc.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); g.rotateY(ry).translate(x, y0 + h / 2, z);
    const key = Math.floor(x / 400) * 100 + Math.floor(z / 400); (store.get(key) || store.set(key, []).get(key)).push(g);
    T.addCollider({ x, z, hx: w / 2, hz: d / 2, c, s, h: y0 + h, y0 }); return y0;
  }
  flush(store, mat) { for (const L of store.values()) { const m = new THREE.Mesh(mergeGeometries(L), mat); m.castShadow = m.receiveShadow = true; this.add(m); } }
  clear(x, z, r, placed) { const T = this.track, q = T.project(x, z), d = Math.hypot(x - T.px[q.i], z - T.pz[q.i]); return d > T.hw + 5 + r && !placed.some(p => Math.hypot(p[0] - x, p[1] - z) < p[2] + r) && Math.abs(x) < 1130 && Math.abs(z) < 1130; }
  city() {
    const T = this.track, R = this.rand, store = new Map(), placed = [], pal = [0xb8bec8, 0x8f7d6c, 0x6c7a8c, 0xc4b196, 0x9a5c4c, 0x56606e, 0xd0d4d8], neon = new Kit(), cols = [0xff2d78, 0x22e0ff, 0xffb000, 0x8a4dff, 0x3dff9a];
    for (const [row, gap, hmin, hvar] of [[0, 9, 14, 38], [1, 46, 30, 110], [2, 92, 20, 70]]) for (const s of [1, -1]) for (let i = 0; i < T.N;) {
      const w = 15 + R() * 15, d = 14 + R() * 14, lat = s * (T.hw + gap + d / 2), x = T.px[i] - T.tz[i] * lat, z = T.pz[i] + T.tx[i] * lat, ry = Math.atan2(T.tx[i], T.tz[i]) + Math.PI / 2, h = hmin + R() * R() * hvar;
      const rad = Math.hypot(w, d) / 2;
      if (R() < 0.9 && this.clear(x, z, row ? rad - 3 : d / 2 + 1.5, []) && !placed.some(p => Math.hypot(p[0] - x, p[1] - z) < (p[2] + rad) * 0.82)) {
        const y0 = this.block(store, x, z, w, d, h, ry, pal[(R() * pal.length) | 0]); placed.push([x, z, rad]);
        if (row === 0 && R() < 0.62) {
          const c = cols[(R() * 5) | 0], tl = -s * (d / 2 + 0.3), bx = (k, wd, hh, dp, lx, ly, lz) => k.add('glow', new THREE.BoxGeometry(wd, hh, dp).translate(lx, ly, lz).rotateY(ry).translate(x, y0, z), c);
          // local +z faces along the road normal; pick the side that faces the street
          const q = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry), face = Math.sign(q.x * (T.px[i] - x) + q.z * (T.pz[i] - z)) || 1;
          if (R() < 0.5) bx(neon, w * 0.9, 0.3, 0.25, 0, 5.2, face * (d / 2 + 0.2)); else for (let k = 0; k < 3; k++) bx(neon, 0.25, h * 0.7, 0.25, -w / 2 + 0.6 + k * 0.7, h * 0.5, face * (d / 2 + 0.2));
          if (R() < 0.45) { const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), this.signMat((R() * 8) | 0)); m.position.set(x + q.x * face * (d / 2 + 0.35), y0 + 9, z + q.z * face * (d / 2 + 0.35)); m.rotation.y = ry + (face < 0 ? Math.PI : 0); this.add(m); }
        }
      }
      i += Math.ceil((w + 4 + row * 14) / T.step);
    }
    this.flush(store, this.facade(0)); const g = neon.build(); if (g.glow) this.add(new THREE.Mesh(g.glow, this.propMat.glow));
  }
  shops() {
    const T = this.track, R = this.rand, store = new Map(), pal = [0xf0a848, 0xe06a52, 0x58b0a8, 0xf2d8a0, 0xd880a0, 0x7a98d0, 0xe8e0d0], kits = new Map(), kit = i => kits.get(i / 50 | 0) || kits.set(i / 50 | 0, new Kit()).get(i / 50 | 0), aw = [0xd8180f, 0xf6c21a, 0x1f9e3a, 0xe8267a, 0xff8a00], placed = [];
    for (const s of [1, -1]) for (let i = 0; i < T.N;) {
      const w = 8 + R() * 6, d = 9 + R() * 4;
      if (this.cityish(i) && !T.bridge[i]) {
        const lat = s * (T.hw + 7 + d / 2), x = T.px[i] - T.tz[i] * lat, z = T.pz[i] + T.tx[i] * lat, ry = Math.atan2(T.tx[i], T.tz[i]) + Math.PI / 2, h = 7 + ((R() * 3) | 0) * 3.6;
        if (T.terrain(x, z) > 2 && this.clear(x, z, d / 2, placed)) {
          const y0 = this.block(store, x, z, w, d, h, ry, pal[(R() * 7) | 0]), k = kit(i), f = s, at = (g, c, kind = 'matte') => k.add(kind, g.rotateY(ry).translate(x, y0, z), c); placed.push([x, z, d / 2 - 2]);
          at(new THREE.BoxGeometry(w * 0.92, 0.12, 2.6).rotateX(f * 0.3).translate(0, 4.2, f * (d / 2 + 1.1)), aw[(R() * 5) | 0]);
          at(new THREE.BoxGeometry(w * 0.8, 1.1, 1.2).translate(0, 1.5, f * (d / 2 + 1)), 0x8a5a34); for (let j = 0; j < 5; j++) at(new THREE.OctahedronGeometry(0.42).translate((j - 2) * w * 0.16, 2.15, f * (d / 2 + 1)), aw[(j + i) % 5]);
          at(new THREE.BoxGeometry(w + 0.5, 0.5, d + 0.5).translate(0, h, 0), 0xf3e6cc); if (R() < 0.3) at(new THREE.SphereGeometry(1.8, 10, 6, 0, 7, 0, 1.6).translate(0, h, 0), 0xf6c21a);
        }
      }
      i += Math.ceil((w + 1.5) / T.step);
    }
    // Lantern strings across the street
    for (let i = 6; i < T.N; i += 9) if (this.cityish(i) && !T.bridge[i] && !T.tunnel[i]) for (let j = -6; j <= 6; j++) {
      const l = j / 6 * (T.hw + 5), y = T.py[i] + 8.4 - 1.6 * (1 - (j / 6) ** 2); kit(i).add(this.time === 'day' ? 'matte' : 'glow', new THREE.OctahedronGeometry(0.32).translate(T.px[i] - T.tz[i] * l, y, T.pz[i] + T.tx[i] * l), [0xffb000, 0xff5a3c, 0xffe08a, 0xe8267a][(j + 20) % 4]);
    }
    this.flush(store, this.facade(1)); for (const k of kits.values()) { const g = k.build(); for (const kind in g) { const m = new THREE.Mesh(g[kind], this.propMat[kind]); m.castShadow = kind === 'matte'; this.add(m); } }
  }
  landmarks(G) {
    const T = this.track, id = this.def.id, k = new Kit(), put = (f, lat) => { const p = T.at(f * T.len, lat); p.g = T.terrain(p.x, p.z); return p; }, on = this.time !== 'day';
    const homes = []; if (id === 'snow' || id === 'coast') for (let n = 0; n < 26; n++) { const i = (n * 71 + 25) % T.N, s = n % 2 ? 1 : -1; if (!T.bridge[i] && !T.tunnel[i]) { const p = T.at(i * T.step, s * (T.hw + 16)); if (T.terrain(p.x, p.z) > 3) this.side(homes, i, s * (T.hw + 16), { r: 4.4, h: 7, ry: p.yaw - s * Math.PI / 2 }); } }
    this.scatter(id === 'snow' ? G.cabin : G.hut, homes);
    if (id === 'coast') { const p = put(0.19, -52); p.g = Math.max(p.g, 0.5); for (let i = 0; i < 5; i++) k.cyl('matte', i % 2 ? 0xd8180f : 0xf4f4f0, 3 - i * 0.3, 3.3 - i * 0.3, 6, p.x, p.g + 2 + i * 6, p.z, 'y', 18); k.cyl('glow', 0xffe9a8, 1.6, 1.6, 2.4, p.x, p.g + 30, p.z).add('matte', new THREE.ConeGeometry(2.4, 2, 16).translate(p.x, p.g + 32.2, p.z), 0xd8180f); T.addCollider({ x: p.x, z: p.z, r: 3.4, h: p.g + 30, y0: p.g }); }
    if (id === 'canyon') for (const f of [0.06, 0.38, 0.78]) { let i = (f * T.N) | 0; const p = T.at(i * T.step), g = new THREE.TorusGeometry(21, 4.6, 9, 22, Math.PI), P = g.attributes.position; for (let v = 0; v < P.count; v++) { const n = 1 + (noise(P.getX(v) / 4 + 50, P.getY(v) / 4 + P.getZ(v) + 50, 3) - 0.5) * 0.28; P.setXYZ(v, P.getX(v) * n, P.getY(v) * n, P.getZ(v) * n * 1.3); } g.computeVertexNormals(); k.add('matte', g.rotateY(p.yaw).translate(p.x, p.y - 2, p.z), 0xb05a34); for (const s of [21, -21]) { const q = T.at(i * T.step, s); T.addCollider({ x: q.x, z: q.z, r: 5, h: q.y + 14, y0: q.y - 3 }); } }
    if (id === 'bazaar') { const p = put(0.5, 105), y = p.g - 1; k.box('matte', 0xf5ead6, 44, 14, 44, p.x, y + 6, p.z); T.addCollider({ x: p.x, z: p.z, hx: 22, hz: 22, c: 1, s: 0, h: y + 13, y0: y }); const dome = (x, yy, z, r) => k.cyl('matte', 0xf5ead6, r, r, r, x, yy + r / 2, z, 'y', 20).ball('gloss', 0xe0a030, r * 1.12, x, yy + r * 1.35, z, 1, 1.05, 1).add('gloss', new THREE.ConeGeometry(r * 0.14, r * 0.9, 8).translate(x, yy + r * 2.85, z), 0xe0a030); dome(p.x, y + 13, p.z, 9); for (const a of [-1, 1]) for (const b of [-1, 1]) { k.cyl('matte', 0xf5ead6, 1.8, 2.2, 30, p.x + a * 24, y + 14, p.z + b * 24, 'y', 12); dome(p.x + a * 24, y + 28, p.z + b * 24, 2.2); } for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) k.box(on ? 'glow' : 'matte', on ? 0xffc060 : 0x7a4a30, 4, 7, 0.4, p.x + i * 8, y + 5, p.z + s * 22.1).box(on ? 'glow' : 'matte', on ? 0xffc060 : 0x7a4a30, 0.4, 7, 4, p.x + s * 22.1, y + 5, p.z + i * 8); }
    if (id === 'city') { const p = put(0.9, 130), w = new Kit(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; w.add('matte', new THREE.BoxGeometry(0.4, 60, 0.4).rotateZ(a), 0x99a0ac).ball('glow', [0xff2d78, 0x22e0ff, 0xffb000, 0x3dff9a][i % 4], 1.7, Math.cos(a) * 31, Math.sin(a) * 31, 0); } w.add('glow', new THREE.TorusGeometry(31, 0.35, 6, 60), 0xff5ad0); const G2 = w.build(), grp = new THREE.Group(); for (const kk in G2) grp.add(new THREE.Mesh(G2[kk], this.propMat[kk])); grp.position.set(p.x, p.g + 36, p.z); this.add(grp); this.spinners.push([grp, 0.12]); for (const s of [-1, 1]) k.box('matte', 0x99a0ac, 1.4, 42, 1.4, p.x + s * 8, p.g + 17, p.z, 0, 0, s * 0.42); }
    const b = k.build(); for (const kk in b) { const m = new THREE.Mesh(b[kk], this.propMat[kk]); m.castShadow = m.receiveShadow = kk !== 'glow'; this.add(m); }
  }
  gantry() {
    const T = this.track, p = T.at(0), g = new THREE.Group(), w = T.hw + 3, k = new Kit(); g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw;
    k.pair('matte', 0x2a2d33, 0.6, 9, 0.6, w, 4, 0).box('matte', 0x2a2d33, 2 * w + 0.6, 2.4, 0.5, 0, 8, 0); const b = k.build(); g.add(new THREE.Mesh(b.matte, this.propMat.matte));
    const ck = (nx, ny, txt) => tex(canvas(nx * 32, ny * 32, (c, cw, ch) => { for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) { c.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f0'; c.fillRect(x * 32, y * 32, 32, 32); } if (txt) { c.fillStyle = '#ffb000'; c.fillRect(cw * 0.24, 0, cw * 0.52, ch); c.fillStyle = '#14161a'; c.font = `italic 800 ${ch * 0.82}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, cw / 2, ch * 0.54, cw * 0.5); } }), { aniso: 8 });
    const bt = ck(40, 4, 'WILD THROTTLE'), bm = new THREE.MeshStandardMaterial({ map: bt, emissive: 0xffffff, emissiveMap: bt, emissiveIntensity: this.night ? 0.7 : 0.1 });
    for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * w, 2.2), bm); m.position.set(0, 8, s * 0.27); if (s < 0) m.rotation.y = Math.PI; g.add(m); }
    const l = new THREE.Mesh(new THREE.PlaneGeometry(2 * T.hw, 2.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ck(24, 3), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); l.position.y = 0.03; g.add(l); this.add(g);
    for (const s of [w, -w]) { const q = T.at(0, s); T.addCollider({ x: q.x, z: q.z, r: 0.5, h: q.y + 8, y0: q.y - 1 }); }
  }
  placeRamps() {
    const T = this.track, sh = new THREE.Shape(), l = 5.5, h = 1.9, w = 2.3; sh.moveTo(-l, -0.8); for (let k = 0; k <= 8; k++) { const t = k / 8; sh.lineTo(-l + 2 * l * t, h * t * t * 0.55 + h * t * 0.45); } sh.lineTo(l, -0.8);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 2 * w, bevelEnabled: false }).translate(0, 0, -w).rotateY(-Math.PI / 2);
    const st = tex(canvas(128, 128, c => { c.fillStyle = '#ffb000'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#14161a'; c.lineWidth = 20; for (let i = -1; i < 3; i++) { c.beginPath(); c.moveTo(i * 64 - 10, 138); c.lineTo(i * 64 + 138, -10); c.stroke(); } })); st.repeat.set(0.25, 0.25);
    const mat = new THREE.MeshStandardMaterial({ map: st, roughness: 0.7 }); let made = 0;
    for (let i = 90, guard = 0; made < 8 && guard < T.N; i += 7, guard += 7) {
      const q = i % T.N; let ok = q > 60 && q < T.N - 40; for (let k = -6; k < 34 && ok; k++) { const j = (q + k + T.N) % T.N; if (Math.abs(T.curv[j]) > 1 / 420 || T.bridge[j] || T.tunnel[j]) ok = false; } if (!ok) continue;
      const lat = (made % 2 ? -1 : 1) * (made % 3 === 2 ? T.hw + 7 : T.hw - 2.6), p = T.at(q * T.step, lat), off = Math.abs(lat) > T.hw;
      T.ramps.push({ x: p.x, z: p.z, y: (off ? T.terrain(p.x, p.z) : p.y) - 0.05, sx: Math.sin(p.yaw), cz: Math.cos(p.yaw), l, w, h });
      const m = new THREE.Mesh(g, mat); m.position.set(p.x, T.ramps.at(-1).y, p.z); m.rotation.y = p.yaw; m.castShadow = m.receiveShadow = true; this.add(m); made++; i += Math.floor(T.N / 9);
    }
  }
  placeTokens() {
    this.tokens = []; if (this.opt.mode !== 'explore') return; const T = this.track, R = rng(this.def.seed * 7 + 3);
    const k = new Kit(); k.cyl('gloss', 0xffc53d, 1.0, 1.0, 0.3, 0, 0, 0, 'z', 20).cyl('gloss', 0x8a5a00, 0.45, 0.45, 0.34, 0, 0, 0, 'z', 14); for (let i = 0; i < 8; i++) k.add('gloss', new THREE.BoxGeometry(0.42, 0.42, 0.28).translate(0, 1.12, 0).rotateZ(i * Math.PI / 4), 0xffc53d);
    const g = k.build().gloss, mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.25, emissive: 0xffa000, emissiveIntensity: 0.45 }), beam = new THREE.MeshBasicMaterial({ color: 0xffc53d, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    for (let n = 0, t = 0; n < 10 && t < 4000; t++) {
      const s = (n + R() * 0.8) / 10 * T.len, lat = (R() < 0.5 ? -1 : 1) * (T.hw + 16 + R() * 90), p = T.at(s, lat), y = T.terrain(p.x, p.z);
      if (y < this.def.water + 2.5 || Math.abs(p.x) > 1080 || Math.abs(p.z) > 1080) continue; const sl = Math.hypot(T.terrain(p.x + 8, p.z) - y, T.terrain(p.x, p.z + 8) - y); if (sl > 3.2) continue;
      if (T.nearColliders(p.x, p.z).some(c => Math.hypot(c.x - p.x, c.z - p.z) < (c.r || Math.hypot(c.hx, c.hz)) + 4)) continue;
      const m = new THREE.Mesh(g, mat); m.position.set(p.x, y + 1.7, p.z); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 40, 10, 1, true).translate(0, 20, 0), beam); m.add(b); this.add(m); this.tokens.push({ m, x: p.x, z: p.z, y: y + 1.7, id: n, got: false }); n++;
    }
  }
  precip() {
    if (this.weather === 'clear') return; const rain = this.weather === 'rain', n = (rain ? 2600 : 3200) * (this.low ? 0.45 : 1) | 0, pos = [], end = [];
    for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()]; pos.push(...a); end.push(0); if (rain) { pos.push(...a); end.push(1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(end, 1));
    const m = this.pmat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, cam: { value: new THREE.Vector3() }, vel: { value: new THREE.Vector3() }, px: { value: 260 } },
      vertexShader: `attribute float e; uniform float t,px; uniform vec3 cam,vel; varying float a; void main(){ vec3 B=vec3(50.,26.,50.); vec3 p=position*B; ${rain ? 'p.y-=t*30.; p.x+=t*3.;' : 'p.y-=t*3.2; p.x+=sin(t*.9+position.z*40.)*1.2; p.z+=cos(t*.7+position.x*40.)*1.2;'} p=mod(p-cam,B)-B*.5+cam; ${rain ? 'p+=e*(vec3(.06,-.9,0.)*.9-vel*.012);' : ''} vec4 v=viewMatrix*vec4(p,1.); float d=-v.z; a=smoothstep(25.,12.,d)*smoothstep(.6,3.,d); gl_Position=projectionMatrix*v; gl_PointSize=px*.085/max(d,.5)*2.; }`,
      fragmentShader: `varying float a; void main(){ ${rain ? 'gl_FragColor=vec4(.78,.85,.95,a*.38);' : 'float r=length(gl_PointCoord-.5); if(r>.5) discard; gl_FragColor=vec4(1.,1.,1.,a*.9*smoothstep(.5,.2,r));'} }` });
    const o = rain ? new THREE.LineSegments(g, m) : new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; this.add(o);
  }
  breakProp(col) { if (col.dead) return; col.dead = true; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (const [m, i] of col.inst || []) { m.setMatrixAt(i, z); m.instanceMatrix.needsUpdate = true; } }
  update(dt, cam, focus, vel, h) {
    this.tick += dt; this.dome.position.copy(cam.position); this.dome.material.uniforms.t.value = this.tick;
    const s = this.sun; s.target.position.copy(focus); s.position.copy(focus).addScaledVector(this.sunDir, 200);
    if (this.waterN) { this.waterN.offset.x = this.tick * 0.02; this.waterN.offset.y = this.tick * 0.013; }
    if (this.pmat) { const u = this.pmat.uniforms; u.t.value = this.tick; u.cam.value.copy(cam.position); u.vel.value.copy(vel); u.px.value = h; }
    if ((this.lodT -= dt) <= 0) { this.lodT = 0.2; const near = this.low ? 110 : 190, end = this.low ? 620 : 1000, sm = this.low ? 260 : 420; for (const l of this.lod) { const d = Math.hypot(l.x - cam.position.x, l.z - cam.position.z) - 70; l.m.visible = l.has ? (l.far ? d >= near && d < end : d < near) : d < (l.small ? sm : end); } }
    for (const [o, v] of this.spinners) o.rotation.z += v * dt;
    for (const t of this.tokens) if (!t.got) { t.m.rotation.y = this.tick * 2; t.m.position.y = t.y + Math.sin(this.tick * 2 + t.id) * 0.25; }
  }
  dispose() {
    const seen = new Set(); this.scene.traverse(o => { if (o.userData.keep) return; if (o.isInstancedMesh) o.dispose(); if (o.geometry) seen.add(o.geometry); for (const m of [].concat(o.material || [])) { seen.add(m); for (const k in m) if (m[k]?.isTexture) seen.add(m[k]); } }); seen.forEach(x => x.dispose()); this.env.dispose(); this.sun.shadow?.map?.dispose();
  }
}
