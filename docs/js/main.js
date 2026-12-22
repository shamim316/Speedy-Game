import * as THREE from 'three';
import { TRACKS, sampleTrack, clamp } from './track.js';
import { VEHICLES, GADGETS, PAINTS, GOLD, makeVehicle } from './vehicles.js';
import { Game, fmt } from './game.js';
import { Audio, SONGS } from './audio.js';
import { Input } from './input.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const input = new Input(), audio = new Audio(), touch = input.touch; document.body.classList.toggle('touch', touch);

// Saved choices and records
const S = { vehicle: 'vipera', color: null, track: 'coast', mode: 'race', time: '', weather: '', laps: 2, rivals: 5, difficulty: 1, traffic: 1, police: false, song: 'auto', music: 70, sfx: 80, quality: touch ? 'low' : 'high', mph: false, autogas: true, best: {}, found: {} };
try { Object.assign(S, JSON.parse(localStorage.getItem('wild-throttle') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('wild-throttle', JSON.stringify(S)); } catch {} };
if (!VEHICLES.some(v => v.id === S.vehicle)) S.vehicle = 'vipera'; if (!TRACKS.some(t => t.id === S.track)) S.track = 'coast';

let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' }); } catch { $('#nogl').hidden = false; throw new Error('WebGL is not available'); }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.type = THREE.PCFShadowMap;
let game = null, scale = 1, slow = 0, fast = 0;
const maxScale = () => Math.min(devicePixelRatio, S.quality === 'low' ? 1.25 : 2);
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(maxScale() * scale); renderer.setSize(w, h); room.cam.aspect = w / h; room.frame(); game?.resize(w, h); }

// Showroom behind the menus
const room = (() => {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 100), turn = new THREE.Group(); scene.background = new THREE.Color(0xe9a213); scene.add(turn); scene.fog = new THREE.Fog(0xe9a213, 14, 34);
  const fl = document.createElement('canvas'); fl.width = fl.height = 1024; const g = fl.getContext('2d'); g.fillStyle = '#d98f0a'; g.fillRect(0, 0, 1024, 1024); g.translate(512, 512); g.fillStyle = '#e9a213'; for (let i = 0; i < 24; i++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 760, i * Math.PI / 12, (i + 0.5) * Math.PI / 12); g.fill(); } g.fillStyle = '#23262c'; g.beginPath(); g.arc(0, 0, 66, 0, 7); g.fill(); g.strokeStyle = '#f4efe4'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 61, 0, 7); g.stroke();
  const ft = new THREE.CanvasTexture(fl); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 8; const floor = new THREE.Mesh(new THREE.CircleGeometry(32, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.75 })); floor.receiveShadow = true; scene.add(floor);
  const key = new THREE.DirectionalLight(0xfff4e0, 3); key.position.set(5, 9, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 }); key.shadow.radius = 5; scene.add(key, new THREE.HemisphereLight(0xffffff, 0xd98f0a, 1.3));
  const es = new THREE.Scene(); es.background = new THREE.Color(0x6a4a18); for (const [x, y, z, w, h, i] of [[0, 8, 0, 9, 5, 9], [-9, 4, 3, 4, 5, 5], [9, 3, -2, 3, 6, 4], [0, 3, 10, 12, 2, 3]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i * 0.95), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); }
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0.03).texture; scene.environmentIntensity = 0.8; pm.dispose();
  let cur = null, spin = 0.6, drop = 0; const api = {
    scene, cam,
    show(id, color) { if (cur) { turn.remove(cur.root); cur.dispose(); } cur = makeVehicle(id, color ?? undefined); cur.blob.visible = false; cur.lamp.tail.color.setScalar(0.6); turn.add(cur.root); drop = 0.5; api.frame(); },
    frame() { const s = cur?.spec; if (!s) return; const a = cam.aspect, big = Math.max(s.len, s.hgt * 1.9, 4), d = big * (a > 1.2 ? 2.35 : 3.6); cam.position.set(0, s.hgt * 0.5 + d * 0.24, d); cam.lookAt(0, s.hgt * 0.42, 0); if (a > 1.2) cam.setViewOffset(1000, 1000 / a, a > 1.9 ? -150 : -140, -14, 1000, 1000 / a); else cam.setViewOffset(1000, 1000 / a, 0, 260 / a, 1000, 1000 / a); cam.updateProjectionMatrix(); },
    render(dt) { spin += dt * 0.45; turn.rotation.y = spin; drop = Math.max(0, drop - dt * 2.4); if (cur) { cur.root.position.y = drop * drop * 3; for (const w of cur.wheels) if (w.front) w.piv.rotation.y = 0.35; } renderer.toneMappingExposure = 1; renderer.shadowMap.enabled = true; renderer.render(scene, cam); },
  }; return api;
})();

// Menu
const maps = Object.fromEntries(TRACKS.map(t => [t.id, sampleTrack(t)]));
function outline(c, id, o = {}) {
  const T = maps[id], g = c.getContext('2d'), w = c.width, h = c.height, m = o.pad ?? 14; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < T.N; i++) { x0 = Math.min(x0, T.px[i]); x1 = Math.max(x1, T.px[i]); z0 = Math.min(z0, T.pz[i]); z1 = Math.max(z1, T.pz[i]); }
  const k = Math.min((w - 2 * m) / (x1 - x0), (h - 2 * m) / (z1 - z0)), ox = w / 2 - k * (x0 + x1) / 2, oz = h / 2 - k * (z0 + z1) / 2, P = (x, z) => [ox + x * k, oz + z * k]; g.clearRect(0, 0, w, h); g.lineJoin = 'round'; const path = () => { g.beginPath(); for (let i = 0; i < T.N; i += 3) g.lineTo(...P(T.px[i], T.pz[i])); g.closePath(); };
  if (o.edge) { path(); g.strokeStyle = o.edge; g.lineWidth = o.lw + 5; g.stroke(); } path(); g.strokeStyle = o.color || '#f4efe4'; g.lineWidth = o.lw || 5; g.stroke(); const a = P(T.px[0], T.pz[0]); g.fillStyle = o.dot || '#d8180f'; g.beginPath(); g.arc(a[0], a[1], (o.lw || 5) * 1.3, 0, 7); g.fill(); return P;
}
const seg = (key, opts, after) => { const b = el('div', 'seg'); b.setAttribute('role', 'group'); for (const [v, l] of opts) { const n = el('button', S[key] === v ? 'sel' : '', l); n.setAttribute('aria-pressed', S[key] === v); n.onclick = () => { S[key] = v; save(); for (const x of b.children) { x.classList.toggle('sel', x === n); x.setAttribute('aria-pressed', x === n); } after?.(); }; b.append(n); } return b; };
const row = (label, ctl, id) => { const r = el('div', 'row'); if (id) r.id = id; r.append(el('span', 'lab', label), ctl); return r; };
const range = (key, after) => { const i = el('input'); i.type = 'range'; i.min = 0; i.max = 100; i.value = S[key]; i.setAttribute('aria-label', key === 'music' ? 'Music volume' : 'Effects volume'); i.oninput = () => { S[key] = +i.value; save(); after(); }; return i; };
const vols = () => { audio.vol.music = S.music / 100; audio.vol.sfx = S.sfx / 100; audio.setVol(); };
const cur = () => VEHICLES.find(v => v.id === S.vehicle), trk = () => TRACKS.find(t => t.id === S.track);

function garage() {
  const v = cur(), i = VEHICLES.indexOf(v), G = GADGETS[v.gadget], bar = (n, x) => `<div class="stat"><span>${n}</span><i><b style="width:${Math.round(clamp(x, 0.06, 1) * 100)}%"></b></i></div>`;
  $('#car').innerHTML = `<p class="kind">${v.kind}</p><h2>${v.name}</h2>${bar('Speed', (v.top - 55) / 35)}${bar('Launch', (v.acc - 9) / 10)}${bar('Grip', (v.grip - 18) / 12)}${bar('Off-road', v.off)}${bar('Weight', v.mass / 5)}<p class="gad"><strong>${G.name}</strong> ${G.desc}</p>`;
  const p = $('#paints'); p.innerHTML = ''; const list = [v.color, ...PAINTS.filter(c => c !== v.color)]; if (Object.values(S.found).some(f => f.length >= 10)) list.push(GOLD); const now = S.color ?? v.color;
  for (const c of list) { const b = el('button', c === now ? 'sel' : ''); b.style.background = '#' + c.toString(16).padStart(6, '0'); b.setAttribute('aria-label', 'Paint ' + b.style.background); b.onclick = () => { S.color = c; save(); garage(); }; p.append(b); }
  $$('#lineup button').forEach((b, j) => { b.classList.toggle('sel', j === i); if (j === i) b.scrollIntoView({ block: 'nearest', inline: 'center' }); }); room.show(v.id, now);
}
const pick = d => { S.vehicle = VEHICLES[(VEHICLES.indexOf(cur()) + d + VEHICLES.length) % VEHICLES.length].id; S.color = null; save(); garage(); };
function buildMenu() {
  VEHICLES.forEach(v => { const b = el('button', '', v.name); b.onclick = () => { S.vehicle = v.id; S.color = null; save(); garage(); }; $('#lineup').append(b); }); $('#prev').onclick = () => pick(-1); $('#next').onclick = () => pick(1);
  for (const t of TRACKS) { const b = el('button', 'track ' + t.id), c = el('canvas'); c.width = 260; c.height = 200; b.append(c, el('strong', '', t.name), el('small', '', t.blurb), el('em')); b.onclick = () => { S.track = t.id; save(); tracks(); }; $('#tracks').append(b); outline(c, t.id, { lw: 7 }); }
  const R = $('#rules'); R.append(
    row('Mode', seg('mode', [['race', 'Race'], ['explore', 'Explore'], ['getaway', 'Getaway']], rules)), el('p', 'hint'),
    row('Laps', seg('laps', [[1, '1'], [2, '2'], [3, '3'], [5, '5']]), 'r-laps'), row('Rivals', seg('rivals', touch ? [[1, '1'], [3, '3'], [5, '5']] : [[1, '1'], [3, '3'], [5, '5'], [7, '7']]), 'r-riv'), row('Skill', seg('difficulty', [[0, 'Easy'], [1, 'Medium'], [2, 'Hard']]), 'r-dif'),
    row('Traffic', seg('traffic', [[0, 'None'], [1, 'Light'], [2, 'Heavy']])), row('Police', seg('police', [[false, 'Off'], [true, 'On']]), 'r-pol'));
  $('#sky').append(row('Time', seg('time', [['', 'Default'], ['day', 'Day'], ['sunset', 'Sunset'], ['night', 'Night']])), row('Weather', seg('weather', [['', 'Default'], ['clear', 'Clear'], ['rain', 'Rain'], ['snow', 'Snow']])));
  const M = $('#songs'); for (const s of [{ id: 'auto', name: 'Match the track', genre: 'Automatic' }, ...SONGS]) { const b = el('button', '', `<strong>${s.name}</strong><small>${s.genre}</small>`); b.dataset.id = s.id; b.onclick = () => { S.song = s.id; save(); songs(); audio.start(); audio.play(songId()); }; M.append(b); }
  $('#sound').append(row('Music', range('music', vols)), row('Effects', range('sfx', vols)), row('Graphics', seg('quality', [['low', 'Fast'], ['high', 'Rich']], () => { scale = 1; resize(); })), row('Units', seg('mph', [[false, 'km/h'], [true, 'mph']]))); if (touch) $('#sound').append(row('Gas', seg('autogas', [[true, 'Automatic'], [false, 'Button']], gas)));
  $$('[data-tab]').forEach(b => b.onclick = () => tab(b.dataset.tab)); $$('.go').forEach(b => b.onclick = start); garage(); tracks(); rules(); songs(); gas();
}
const gas = () => { input.auto = S.autogas; $('[data-hold=gas]').hidden = S.autogas; };
const songId = () => S.song === 'auto' ? trk().music : S.song, songs = () => $$('#songs button').forEach(b => b.classList.toggle('sel', b.dataset.id === S.song));
function tab(n) { $$('[data-tab]').forEach(b => { b.classList.toggle('sel', b.dataset.tab === n); b.setAttribute('aria-selected', b.dataset.tab === n); }); $$('.panel').forEach(p => p.hidden = p.id !== 'p-' + n); }
function tracks() { TRACKS.forEach((t, i) => { const b = $('#tracks').children[i]; b.classList.toggle('sel', t.id === S.track); b.querySelector('em').textContent = (S.best[t.id] ? 'Best lap ' + fmt(S.best[t.id]) : 'No lap set') + ((S.found[t.id] || []).length ? ` · ${S.found[t.id].length}/10 cogs` : ''); }); }
function rules() { const m = S.mode; $('#rules .hint').textContent = { race: 'Start at the back of the grid. First across the line wins.', explore: 'No clock. Drive anywhere and hunt for 10 golden cogs.', getaway: 'Finish your laps while the police hunt you. Three busts and it is over.' }[m]; $('#r-laps').hidden = m === 'explore'; $('#r-riv').hidden = $('#r-dif').hidden = m !== 'race'; $('#r-pol').hidden = m === 'getaway'; }

// HUD
const unit = v => v * (S.mph ? 2.23694 : 3.6); let toastT, P2 = null, mapBg = null;
const ui = {
  toast(t, k = '') { const e = $('#toast'); e.textContent = t; e.className = 'show ' + k; clearTimeout(toastT); toastT = setTimeout(() => e.className = '', 1700); },
  countdown(n) { const e = $('#count'); e.textContent = n || 'GO!'; e.className = ''; void e.offsetWidth; e.className = n ? 'pop' : 'pop zero'; },
  minimap(g) { mapBg = document.createElement('canvas'); mapBg.width = mapBg.height = 300; P2 = outline(mapBg, g.opt.track, { lw: 7, pad: 22, edge: 'rgba(0,0,0,.6)' }); },
  lap(t, s) { if (!S.best[t] || s < S.best[t]) { const had = !!S.best[t]; S.best[t] = s; save(); return had; } return false; },
  token(t, id, n, all) { (S.found[t] ||= []).push(id); save(); ui.toast(n >= all ? 'ALL COGS FOUND! GOLD PAINT UNLOCKED' : `GOLDEN COG ${n}/${all}`, 'good'); },
  hud(g, dt) {
    const p = g.player, o = g.opt; ui.t = (ui.t || 0) + dt; gauge(p); if (ui.t < 0.08) return; ui.t = 0;
    const L = o.mode === 'explore' ? `<b>${g.found}</b><i>/${g.world.tokens.length || 10}</i><span>cogs</span>` : `<b>${clamp(p.lap + 1, 1, o.laps)}</b><i>/${o.laps}</i><span>lap</span>`; let h = ''; const st = g.standings(), pos = st.indexOf(p) + 1; if (o.mode === 'race') h += `<div><b>${pos}</b><i>/${st.length}</i><span>place</span></div>`; h += `<div>${L}</div>`; if (o.mode === 'getaway') h += `<div><b>${g.busts}</b><i>/3</i><span>busts</span></div>`; $('#info').innerHTML = h;
    $('#clock').innerHTML = `<b>${fmt(g.raceTime)}</b>` + (S.best[o.track] ? `<span>best ${fmt(S.best[o.track])}</span>` : '');
    const max = GADGETS[p.spec.gadget].cool, r = 1 - g.cool / max; for (const e of $$('.gadget')) { e.style.setProperty('--f', r); e.classList.toggle('ready', r >= 1); }
    $('#heat').hidden = !g.chase; if (g.chase) $('#heat').innerHTML = '<span>Heat</span>' + [1, 2, 3, 4].map(i => `<i class="${i <= g.heat ? 'on' : ''}"></i>`).join('') + (g.bust > 0.3 ? '<em>MOVE!</em>' : g.evade > 1 ? '<em class="good">Losing them</em>' : '');
    const wrong = g.state === 'run' && (p.offTrack || (p.fwd > 8 && Math.sin(p.yaw) * g.T.tx[p.p.i] + Math.cos(p.yaw) * g.T.tz[p.p.i] < -0.5)) && o.mode !== 'explore'; $('#warn').hidden = !wrong; if (wrong) $('#warn').textContent = p.offTrack ? (touch ? 'Missed the road: tap Reset' : 'Missed the road: press R') : 'Wrong way';
    const c = $('#map'), x = c.getContext('2d'); x.clearRect(0, 0, 300, 300); x.drawImage(mapBg, 0, 0); const dot = (a, col, s) => { const q = P2(a.x, a.z); x.fillStyle = '#14161a'; x.beginPath(); x.arc(q[0], q[1], s + 2.5, 0, 7); x.fill(); x.fillStyle = col; x.beginPath(); x.arc(q[0], q[1], s, 0, 7); x.fill(); };
    for (const t of g.world.tokens) if (!t.got) dot(t, '#ffb000', 4); for (const q of g.cars) if (q.role === 'rival') dot(q, '#5fd0ff', 6); else if (q.role === 'cop' && !q.wait) dot(q, Math.floor(g.time * 5) % 2 ? '#ff3030' : '#4f7bff', 7); dot(p, '#ffb000', 9);
  },
  results(r) {
    $('#res-title').textContent = r.mode === 'race' ? ['', 'You won!', 'Second place', 'Third place'][r.place] || `Finished ${r.place}th` : r.title === 'BUSTED' ? 'Busted' : 'Clean getaway';
    $('#res-list').innerHTML = r.mode === 'race' ? r.list.map((x, i) => `<li class="${x.me ? 'me' : ''}"><b>${i + 1}</b><span>${x.name}<small>${x.car}</small></span><em>${x.est ? '~' : ''}${fmt(x.t)}</em></li>`).join('') : `<li><span>Time</span><em>${fmt(r.time)}</em></li><li><span>Times busted</span><em>${r.busts}</em></li>`; $('#res-best').textContent = r.best ? `Best lap this race: ${fmt(r.best)}` : ''; setTimeout(() => { if (game?.state === 'done') { $('#results').hidden = false; $('#again').focus(); } }, 1500);
  },
};
const gc = $('#gauge'), gx = gc.getContext('2d');
function gauge(p) {
  const w = 320, c = 160, A = 0.75 * Math.PI, B = 2.25 * Math.PI, r = clamp(p.rev ? 0.2 + p.rev * 0.7 : p.rpm, 0, 1.05); gx.clearRect(0, 0, w, w); gx.lineCap = 'butt'; gx.fillStyle = 'rgba(16,18,22,.62)'; gx.beginPath(); gx.arc(c, c, 152, 0, 7); gx.fill();
  gx.lineWidth = 16; gx.strokeStyle = 'rgba(244,239,228,.16)'; gx.beginPath(); gx.arc(c, c, 134, A, B); gx.stroke(); gx.strokeStyle = '#d8180f'; gx.beginPath(); gx.arc(c, c, 134, A + (B - A) * 0.86, B); gx.stroke(); gx.strokeStyle = p.fx.nitro ? '#63d8ff' : '#ffb000'; gx.beginPath(); gx.arc(c, c, 134, A, A + (B - A) * Math.min(1, r)); gx.stroke();
  gx.strokeStyle = 'rgba(244,239,228,.75)'; for (let i = 0; i <= 8; i++) { const a = A + (B - A) * i / 8; gx.lineWidth = 3; gx.beginPath(); gx.moveTo(c + Math.cos(a) * 122, c + Math.sin(a) * 122); gx.lineTo(c + Math.cos(a) * 108, c + Math.sin(a) * 108); gx.stroke(); }
  gx.textAlign = 'center'; gx.fillStyle = '#f4efe4'; gx.font = 'italic 800 104px "Barlow Condensed", sans-serif'; gx.fillText(Math.round(unit(p.speed)), c - 4, c + 34); gx.font = '500 26px "Barlow Condensed", sans-serif'; gx.fillStyle = 'rgba(244,239,228,.7)'; gx.fillText(S.mph ? 'mph' : 'km/h', c, c + 66); gx.font = 'italic 800 46px "Barlow Condensed", sans-serif'; gx.fillStyle = '#ffb000'; gx.fillText(p.fwd < -0.5 ? 'R' : p.gear, c, c + 122);
}

// Starting, pausing, leaving
function screen(n) { document.body.dataset.screen = n; $('#menu').hidden = n !== 'menu'; $('#hud').hidden = n !== 'race'; $('#loading').hidden = n !== 'loading'; }
async function start() {
  audio.start(); if (touch) { try { await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); await window.screen.orientation?.lock?.('landscape'); } catch {} }
  const t = trk(), v = cur(); $('#load-name').textContent = t.name; $('#load-tip').textContent = touch ? 'Steer with your left thumb. Drift through bends to recharge your gadget faster.' : 'Drift through bends to recharge your gadget faster.'; $('#results').hidden = $('#pause').hidden = true; screen('loading'); audio.quiet();
  await new Promise(r => setTimeout(r, 60)); if (game) { game.dispose(); game = null; }
  renderer.shadowMap.enabled = S.quality !== 'low'; scale = 1;
  try { game = new Game(renderer, { track: t.id, time: S.time || t.defaults.time, weather: S.weather || t.defaults.weather, mode: S.mode, vehicle: v.id, color: S.color ?? v.color, laps: S.laps, rivals: S.rivals, difficulty: S.difficulty, traffic: S.traffic, police: S.police, low: S.quality === 'low', found: S.found[t.id], ui, audio }); }
  catch (e) { console.error(e); screen('menu'); $('#oops').hidden = false; return; }
  resize(); renderer.compile(game.scene, game.cam); audio.setEngine(v.engine); audio.suspend(false); audio.play(songId()); for (const e of $$('.gadget b')) e.textContent = GADGETS[v.gadget].name; Object.assign(input, { gadget: false, reset: false }); last = performance.now(); screen('race');
}
let before = 'run';
function pause(v = true) { if (!game || game.state === 'done' || document.body.dataset.screen !== 'race') return; if (v === (game.state === 'paused')) return; if (v) { before = game.state; game.state = 'paused'; } else game.state = before; $('#pause').hidden = !v; audio.suspend(v); if (v) $('#resume').focus(); last = performance.now(); }
function quit() { $('#pause').hidden = $('#results').hidden = true; if (game) { game.dispose(); game = null; } audio.quiet(); audio.suspend(false); screen('menu'); scale = 1; garage(); tracks(); resize(); }
function nextSong() { const i = SONGS.findIndex(s => s.id === audio.song?.id), s = SONGS[(i + 1) % SONGS.length]; audio.play(s.id); ui.toast('♪ ' + s.name); $$('.nowplaying').forEach(e => e.textContent = s.name); }
input.on = { pause: () => pause(game?.state !== 'paused'), camera: () => { if (game) { game.camMode = (game.camMode + 1) % 3; game.snap = true; } }, song: nextSong };
$('#resume').onclick = () => pause(false); $('#restart').onclick = $('#again').onclick = start; $('#quit').onclick = $('#quit2').onclick = quit; $('#skip').onclick = nextSong; $('#b-pause').onclick = () => pause(true); $('#b-cam').onclick = input.on.camera; $('#b-reset').onclick = () => { input.reset = true; };
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); audio.ctx?.suspend(); } else audio.ctx?.resume(); }); addEventListener('resize', resize);
addEventListener('keydown', e => { if (document.body.dataset.screen === 'menu' && !$('#p-garage').hidden && !e.target.matches('input')) { if (e.code === 'ArrowLeft') pick(-1); if (e.code === 'ArrowRight') pick(1); } });
addEventListener('pointerdown', () => audio.start(), { once: true });

// Main loop, with automatic resolution scaling to hold the frame rate
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now; const s = document.body.dataset.screen;
  if (s === 'menu') room.render(dt); else if (s === 'race' && game) { game.update(dt, input.poll()); if (game.state !== 'paused') { if (dt > 0.024) { slow++; fast = 0; } else if (dt < 0.0175) { fast++; slow = Math.max(0, slow - 1); } if (slow > 45 && scale > 0.5) { scale *= 0.85; slow = 0; resize(); } if (fast > 900 && scale < 1) { scale = Math.min(1, scale * 1.1); fast = 0; resize(); } } }
}
vols(); buildMenu(); tab('garage'); resize(); screen('menu'); requestAnimationFrame(loop);
window.WT = { get game() { return game; }, S, start, quit, audio, input, room, renderer };   // handy for testing in the console
