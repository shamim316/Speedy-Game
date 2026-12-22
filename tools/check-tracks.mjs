// Run: node tools/check-tracks.mjs   Checks every track for sharp bends, steep grades and road legs that sit too close.
import { TRACKS, Track } from '../docs/js/track.js';
let bad = 0;
for (const def of TRACKS) {
  const t0 = performance.now(), T = new Track(def), ms = performance.now() - t0;
  let minR = 1e9, at = 0, grade = 0, sep = 1e9, sepAt = '', poke = 0, rails = 0, wet = 0;
  for (let i = 0; i < T.N; i++) {
    const r = 1 / Math.max(1e-6, Math.abs(T.curv[i])); if (r < minR) { minR = r; at = i; }
    grade = Math.max(grade, Math.abs(T.py[(i + 1) % T.N] - T.py[i]) / T.step);
    rails += T.railL[i] + T.railR[i];
    for (let j = i + 60; j < T.N - (i < 60 ? 60 - i : 0); j += 2) {
      const d = Math.hypot(T.px[i] - T.px[j], T.pz[i] - T.pz[j]); if (d < sep) { sep = d; sepAt = `${i}/${j}`; }
    }
    for (const l of [-def.hw, 0, def.hw]) {
      const x = T.px[i] - T.tz[i] * l, z = T.pz[i] + T.tx[i] * l, g = T.terrain(x, z);
      if (g > T.py[i] - 0.02) poke++; if (T.bridge[i] && g < def.water) wet++;
    }
  }
  const ok = minR > 28 && grade < 0.16 && sep > 90 && poke === 0; if (!ok) bad++;
  console.log(`${ok ? 'ok ' : 'BAD'} ${def.id.padEnd(7)} len ${(T.len / 1000).toFixed(2)}km  minR ${minR.toFixed(0)}m @${at} (${(T.px[at]/100).toFixed(1)},${(T.pz[at]/100).toFixed(1)})  grade ${(grade * 100).toFixed(1)}%  sep ${sep.toFixed(0)}m ${sepAt}  poke ${poke}  rails ${(rails / T.N / 2 * 100) | 0}%  overwater ${wet}  build ${ms | 0}ms`);
}
process.exit(bad ? 1 : 0);
