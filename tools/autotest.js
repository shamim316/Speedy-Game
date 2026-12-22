// Paste into the browser console on the menu page: drives whole races without drawing and reports how they went.
window.autotest = async (over = {}, maxT = 420) => {
  Object.assign(WT.S, { mode: 'race', laps: 1, rivals: 5, difficulty: 1, traffic: 1, police: false, time: '', weather: '', vehicle: 'vipera' }, over);
  await WT.start(); const g = WT.game, { drive } = await import('/js/car.js'), P = g.player, ev = {}, orig = g.event.bind(g);
  g.event = (c, e) => { const k = c.role + ':' + e.type; ev[k] = (ev[k] || 0) + 1; orig(c, e); };
  g.audio.crash = g.audio.thud = g.audio.gadget = g.audio.radio = g.audio.beep = () => {}; const real = g.update; g.update = () => {};
  let maxV = 0, t = 0, nan = false, resets = 0, busts = 0, maxHeat = 0, air = 0, cops = 0; const pl = Car => { }, t0 = performance.now();
  const pstep = P.step.bind(P); P.step = dt => { if (g.state !== 'count' && !P.fx.busted) drive(P, { speed: g.T.vmax[(P.p.i + 3) % g.T.N] * 0.95 * Math.sqrt(g.env.grip), lat: Math.sin(t / 5) * 3 }); pstep(dt); };
  while (g.state !== 'done' && t < maxT) { g.input = { thr: 0, brk: 0, steer: 0, hand: false, gadget: g.cool === 0 && t > 8, reset: P.stuck > 4 && ++resets > 0 }; g.fixed(1 / 60); t += 1 / 60; maxV = Math.max(maxV, P.speed); air = Math.max(air, P.air); maxHeat = Math.max(maxHeat, g.heat); cops = Math.max(cops, g.cars.filter(c => c.role === 'cop').length); if (g.cars.some(c => !isFinite(c.x + c.y + c.z + c.yaw))) { nan = true; break; } }
  const out = { track: WT.S.track, car: WT.S.vehicle, state: g.state, raceTime: +g.raceTime.toFixed(1), kmh: Math.round(maxV * 3.6), air: +air.toFixed(1), nan, resets, busts: g.busts, maxHeat, cops, ms: Math.round(performance.now() - t0), order: g.standings().map(c => `${c.name}/${c.id} ${c.done ? c.done.toFixed(1) : Math.round(c.prog) + 'm'}`), ev };
  g.update = real; return out;
};
