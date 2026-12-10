/* checks js/lib/fsrs.js against py-fsrs (run: python3 tests/fsrs_ref.py > /tmp/fsrs_ref.json; node tests/fsrs.test.mjs /tmp/fsrs_ref.json) */
import { readFileSync } from 'node:fs';
import { scheduler, newCard } from '../js/lib/fsrs.js';
const runs = JSON.parse(readFileSync(process.argv[2] || '/tmp/fsrs_ref.json', 'utf8'));
const f = scheduler({ fuzz: false });
let bad = 0, n = 0;
for (const seq of runs) {
  let c = newCard(seq[0].t);
  for (const r of seq) {
    c = f.review(c, r.g, r.t); n++;
    const close = (a, b) => (a == null && b == null) || Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b));
    if (c.state !== r.state || c.step !== r.step || !close(c.s, r.s) || !close(c.d, r.d) || Math.abs(c.due - r.due) > 1) {
      if (bad++ < 5) console.log('MISMATCH', JSON.stringify(r), JSON.stringify(c));
      c = { state: r.state, step: r.step, s: r.s, d: r.d, due: r.due, last: r.t };
    }
  }
}
/* fuzz stays inside py-fsrs's range */
const g = scheduler({ random: () => 0.999999 }), h = scheduler({ random: () => 0 });
const card = { state: 2, step: null, s: 30, d: 5, due: 0, last: 0 };
const hi = (g.review(card, 3, 30 * 864e5).due - 30 * 864e5) / 864e5, lo = (h.review(card, 3, 30 * 864e5).due - 30 * 864e5) / 864e5;
console.log(`${n - bad}/${n} reviews match py-fsrs · fuzz range for this card: ${lo}–${hi} days`);
process.exit(bad ? 1 : 0);
