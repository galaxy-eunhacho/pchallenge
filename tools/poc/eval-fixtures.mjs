import { readFileSync } from 'node:fs';
import { QUESTIONS } from '../../src/content.js';
import { evaluateQuestion, summarize } from '../../src/scoring.js';
const M = { good: '●', near: '◐', off: '○' };
for (const v of ['ava', 'andrew', 'ko', 'err']) {
  const best = {};
  const lines = [];
  for (const q of QUESTIONS) {
    const r = evaluateQuestion(q, JSON.parse(readFileSync(`q${q.id}-${v}.json`)));
    if (r.technicalFailure) { lines.push(`Q${q.id} TECH ${r.reason}`); continue; }
    best[q.id] = r;
    lines.push(`Q${q.id} ${r.slots.map((s) => M[s.mark]).join('')} ${r.heardWords.join(' ')}`);
  }
  const sm = summarize(best);
  console.log(`== ${v}: total ${sm.total} → Lv${sm.level}  weakest ${sm.tipAreas[0]}`);
  console.log('   ' + lines.join('\n   '));
}
