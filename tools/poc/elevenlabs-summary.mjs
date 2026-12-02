// elevenlabs-run.mjs 결과(results.json) 요약: 바르게 읽기 오탐률, 단어 바꿔 읽기 검출률 (단어 칸 단위)
// 사용: node tools/poc/elevenlabs-summary.mjs results.json
import { readFileSync } from 'node:fs';
import { QUESTIONS } from '../../src/content.js';
const R = JSON.parse(readFileSync(process.argv[2]));
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '-');
const tech = R.filter((r) => r.tech);
console.log(`전체 ${R.length}건, 기술 실패 ${tech.length}건`, tech.slice(0, 8).map((r) => `${r.voice} q${r.q} ${r.kind} ${r.cond} ${r.reason}`));
for (const cond of ['clean', 'phone']) {
  console.log(`\n== ${cond === 'clean' ? '깨끗한 소리' : '휴대폰 느낌(잡음·울림)'} ==`);
  let okN = 0, okOff = 0, okNear = 0, swN = 0, swHit = 0;
  const rows = [];
  for (const q of QUESTIONS) q.words.forEach((w, i) => {
    const ok = R.filter((r) => r.cond === cond && r.kind === 'ok' && r.q === q.id && r.marks);
    const off = ok.filter((r) => r.marks[i] === 'off'); const near = ok.filter((r) => r.marks[i] === 'near');
    okN += ok.length; okOff += off.length; okNear += near.length;
    const sw = R.filter((r) => r.cond === cond && r.kind === 'swap' && r.q === q.id && r.marks && r.expect[i] === 'off');
    const hit = sw.filter((r) => r.marks[i] !== 'good');
    swN += sw.length; swHit += hit.length;
    rows.push(`Q${q.id} ${w.replace(/[.,]/g, '').padEnd(9)} 바르게: ✕${off.length} △${near.length} /${ok.length}`
      + (off.length ? ` [✕: ${off.map((r) => `${r.voice}(${r.heard?.split(' ')[i]})`).join(', ')}]` : '')
      + (sw.length ? ` | 바꿔읽기 검출 ${hit.length}/${sw.length}` + (hit.length < sw.length ? ` [놓침: ${sw.filter((r) => r.marks[i] === 'good').map((r) => r.voice).join(', ')}]` : '') : ''));
  });
  rows.forEach((r) => console.log(r));
  console.log(`→ 바르게 읽었는데 ✕(오탐) ${okOff}/${okN} = ${pct(okOff, okN)}, △ ${okNear}/${okN} = ${pct(okNear, okN)} | 바꿔 읽기 검출 ${swHit}/${swN} = ${pct(swHit, swN)}`);
}
