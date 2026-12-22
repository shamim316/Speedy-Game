import { clamp } from './track.js';
export class Input {
  constructor() {
    this.k = {}; this.t = {}; this.thr = this.brk = this.steer = 0; this.hand = this.look = this.gadget = this.reset = false; this.auto = true; this.touch = matchMedia('(pointer: coarse)').matches; this.on = {}; this.pad = {};
    addEventListener('keydown', e => {
      if (e.target.matches?.('input,select')) return; const racing = document.body.dataset.screen === 'race'; if (racing && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.k[e.code] = true; if (racing) this.press(e.code);
    });
    addEventListener('keyup', e => { this.k[e.code] = false; }); addEventListener('blur', () => { this.k = {}; this.t = {}; });
    document.querySelectorAll('[data-hold]').forEach(b => {
      const n = b.dataset.hold, set = v => { this.t[n] = v; b.classList.toggle('on', v); if (v && n === 'gadget') this.gadget = true; };
      b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} set(true); }); for (const x of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(x, () => set(false)); b.addEventListener('contextmenu', e => e.preventDefault());
    });
  }
  press(c) { const f = { KeyX: 'gadget', ShiftLeft: 'gadget', ShiftRight: 'gadget', KeyR: 'reset' }[c]; if (f) this[f] = true; const a = { KeyC: 'camera', Escape: 'pause', KeyP: 'pause', KeyN: 'song' }[c]; if (a) this.on[a]?.(); }
  poll() {
    const k = this.k, t = this.t; let thr = k.ArrowUp || k.KeyW ? 1 : 0, brk = k.ArrowDown || k.KeyS || t.brake ? 1 : 0, st = (k.ArrowRight || k.KeyD || t.right ? 1 : 0) - (k.ArrowLeft || k.KeyA || t.left ? 1 : 0), hand = !!(k.Space || t.drift), look = !!k.KeyB;
    if (this.touch && (this.auto ? !brk : t.gas)) thr = 1;
    for (const g of navigator.getGamepads?.() || []) {
      if (!g || g.mapping !== 'standard') continue; const b = i => g.buttons[i]?.value || 0, ax = g.axes[0] || 0; if (Math.abs(ax) > 0.12) st = clamp(Math.sign(ax) * (Math.abs(ax) - 0.12) / 0.8, -1, 1); if (b(14)) st = -1; if (b(15)) st = 1; thr = Math.max(thr, b(7)); brk = Math.max(brk, b(6)); if (b(0) || b(5)) hand = true; if (b(4)) look = true;
      for (const [i, n] of [[2, 'gadget'], [1, 'gadget'], [3, 'camera'], [8, 'reset'], [9, 'pause']]) { if (b(i) && !this.pad[i]) { if (n === 'gadget' || n === 'reset') this[n] = true; else this.on[n]?.(); } this.pad[i] = !!b(i); }
    }
    this.thr = thr; this.brk = brk; this.steer = st; this.hand = hand; this.look = look; return this;
  }
}
