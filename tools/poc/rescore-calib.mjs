// 검증 기록 재채점: calib-export 행(JSON Lines)을 지금 채점 규칙으로 다시 판정해 단어별 ✓△✕와 2회차 놓침/오탐 의심을 출력
// 사용: node tools/poc/rescore-calib.mjs rows.jsonl   (rows.jsonl = export rows를 한 줄에 하나씩)
import fs from 'fs';
import { QUESTIONS, CALIB_WRONG } from '../../src/content.js';
import { evaluateQuestion } from '../../src/scoring.js';
// 분석에서 빼는 기록 (handoff.md '분석 제외 목록'과 같게 유지)
//   _claude_check = 배포 확인용, id 408~410 'T' = 사용자 시연(2026-11-20, 중간에 끝냄)
const EXCLUDE = (r) => r.nick === '_claude_check' || (r.id >= 408 && r.id <= 410);
const rows = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse).filter((r) => !EXCLUDE(r));
// 문항별 마지막 시도만
const last = {};
for (const r of rows) if (!r.tech && r.azure) last[`${r.nick}|${r.round}|${r.question}`] = r;
const M = { good: '✓', near: '△', off: '✕' };
let miss = 0, tot = 0, fp = 0, exp = 0;
for (const nick of [...new Set(rows.map((r) => r.nick))]) for (const round of [1, 2]) {
  const line = [];
  for (const q of QUESTIONS) {
    const r = last[`${nick}|${round}|${q.id}`]; if (!r) { line.push(`Q${q.id} -`); continue; }
    const ev = evaluateQuestion(q, JSON.parse(r.azure));
    const marks = ev.words.map((w) => M[w.mark]).join('');
    let flag = '';
    if (round === 2) { const e = CALIB_WRONG[q.id].expect; ev.words.forEach((w, i) => {
      if (e[i] === 'off') { tot++; if (w.mark === 'good') { miss++; flag += '[놓침]'; } }
      else { exp++; if (w.mark === 'off') { fp++; flag += '[오탐?]'; } } }); }
    line.push(`Q${q.id} ${marks} ${ev.heardWords.join(' ')}${flag}`);
  }
  console.log(`${nick} R${round}: ${line.join(' | ')}`);
}
console.log({ wrongWords: tot, missed: miss, normalWords: exp, markedOff: fp });
