// 채점 로직 (화면·네트워크와 무관한 순수 함수 → tests/에서 단독 테스트)
// 기획안 4장: 문항마다 '핵심 소리 칸'만 ● 1 / ◐ 0.5 / ○ 0 으로 판정.
import { QUESTIONS, AREAS, TIPS } from './content.js';

// 기준값 (2026-11-16 Azure PoC로 조정, 베타에서 다시 조정)
// PoC 결론: 정확도 점수는 원어민도 46~61점이 나와 믿기 어렵고, '1순위 후보 소리'가 가장 정확하다.
//   → 1순위 후보로 먼저 판정하고, 정확도는 애매한 경우를 가르는 데만 쓴다.
export const CONFIG = {
  goodAcc: 80,  // 1순위가 목표 소리여도 혼동 소리가 바짝 붙어 있고 정확도가 이보다 낮으면 ◐
  nearGap: 10,  // '바짝 붙어 있다'의 기준 (후보 점수 차)
  minOverall: 20, // 전체 정확도가 이보다 낮으면 소리를 제대로 못 받은 것(말이 잘림·잡음)으로 보고 다시 요청
                  // PoC: 실제 발음 오류는 최저 37점, 말이 잘린 녹음은 3~10점
  // 단어 첫소리 확인 (다른 단어로 읽었는지). 2026-11-16 시험: Park→Walk, Talk→Walk에서 첫소리 정확도 0, 1순위 p/t 100점.
  // 원어민 음성 22개에서는 한 번도 걸리지 않음.
  onsetGap: 30,  // 1순위 후보가 원래 소리보다 이만큼 이상 높고
  onsetAcc: 40,  // 그 소리 정확도가 이보다 낮으면 '다른 소리로 읽음'
  onsetBigGap: 70, // 차이가 이만큼 이상이면(원래 소리가 후보에 거의 없음)
  onsetAccBig: 60, // 정확도 기준을 여기까지 넓힌다
  onsetWordMin: 10, // 단어 정확도가 이보다 낮으면(단어 전체가 뭉개짐) 판단하지 않음 (Park 17, Talk 16, 뭉개진 Cujin 1)
};

// Azure가 IPA 또는 SAPI 기호로 돌려줘도 같은 키로 맞춘다.
const IPA = {
  'ʃ': 'sh', 'ʒ': 'zh', 'tʃ': 'ch', 'dʒ': 'jh', 'ɹ': 'r', 'j': 'y', 'ɪ': 'ih', 'i': 'iy', 'u': 'uw', 'ʊ': 'uh',
  'ɝ': 'er', 'ɚ': 'er', 'ɜ': 'er', 'ɜr': 'er', 'ɔ': 'ao', 'ɑ': 'aa', 'oʊ': 'ow', 'ə': 'ax', 'ɛ': 'eh', 'æ': 'ae',
  'ʌ': 'ah', 'aɪ': 'ay', 'eɪ': 'ey', 'aʊ': 'aw', 'ɔɪ': 'oy', 'θ': 'th', 'ð': 'dh', 'ŋ': 'ng',
  // Azure IPA는 r로 끝나는 모음을 소리 하나로 묶는다 (예: ear = ɪɹ, appear = ə p ɪɹ)
  'ɪɹ': 'ihr', 'ɛɹ': 'ehr', 'ʊɹ': 'uhr', 'ɑɹ': 'aar', 'ɔɹ': 'aor',
};
export function normalize(p) {
  if (!p) return '';
  const s = String(p).trim().replace(/[ˈˌː0-9]/g, '');
  return IPA[s] || s.toLowerCase();
}

// 목표 소리를 단어 안에서 찾을 때 같은 소리로 볼 기호들 (SAPI로 바꿔도 동작하도록)
const FAMILY = { ih: ['ih', 'iy'], iy: ['iy', 'ih'], ao: ['ao', 'aa'], r: ['r', 'er'], ihr: ['ihr', 'ih', 'iy', 'r'] };
const family = (t) => FAMILY[t] || [t];

// REST 응답은 값이 바로 붙어 있고, SDK 응답은 PronunciationAssessment 안에 있다. 둘 다 처리.
const PA = (x) => x?.PronunciationAssessment ?? x ?? {};

function findPhoneme(word, slot) {
  const phs = word?.Phonemes || [];
  const fam = family(slot.target);
  const idx = phs.map((p, i) => (fam.includes(normalize(p.Phoneme)) ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) return null;
  return phs[slot.at === 'last' ? idx[idx.length - 1] : idx[0]];
}

// ── 단어 첫소리 확인: 핵심 소리 칸이 아닌 첫소리가 전혀 다른 소리로 들렸는지 (예: Walk를 Park로 읽음)
const VOWELS = new Set(['ih', 'iy', 'uw', 'uh', 'er', 'ao', 'aa', 'ow', 'ax', 'eh', 'ae', 'ah', 'ay', 'ey', 'aw', 'oy', 'ihr', 'ehr', 'uhr', 'aar', 'aor']);
// 소리 → 철자 (첫 글자 바꿔 쓰기용). 앞에 있을수록 먼저 맞춰 본다.
const SPELL = {
  p: ['p'], b: ['b'], t: ['t'], d: ['d'], k: ['k', 'c'], g: ['g'], f: ['f', 'ph'], v: ['v'], s: ['s', 'c'], z: ['z'],
  sh: ['sh'], zh: ['zh'], ch: ['ch'], jh: ['j', 'g'], m: ['m'], n: ['n'], l: ['l'], r: ['r', 'wr'], w: ['wh', 'w'],
  y: ['y'], hh: ['h'], h: ['h'], th: ['th'], dh: ['th'],
};
const SOUND_NAME = { sh: 'SH', ch: 'CH', jh: 'J', zh: 'ZH', th: 'TH', dh: 'TH', hh: 'H', y: 'Y' };
const soundName = (p) => SOUND_NAME[p] || p.toUpperCase();

function checkOnset(word, usedPhonemes, cfg) {
  const ph = word?.Phonemes?.[0];
  if (!ph || usedPhonemes.includes(ph)) return null;
  const t = normalize(ph.Phoneme);
  if (VOWELS.has(t)) return null;
  const nb = (PA(ph).NBestPhonemes || []).map((n) => ({ p: normalize(n.Phoneme), s: Number(n.Score ?? 0) }));
  const top = nb[0];
  if (!top || family(t).includes(top.p) || VOWELS.has(top.p)) return null;
  const tScore = Math.max(0, ...nb.filter((n) => n.p === t).map((n) => n.s));
  const acc = Number(PA(ph).AccuracyScore ?? 0);
  const gap = top.s - tScore;
  // 원래 소리가 후보에 거의 없을 만큼 차이가 크면(onsetBigGap) 정확도 기준을 onsetAccBig까지 넓힌다 (세션4 실제 녹음: Park의 w 정확도 50)
  if (gap < cfg.onsetGap || acc >= (gap >= cfg.onsetBigGap ? cfg.onsetAccBig : cfg.onsetAcc)) return null;
  // 단어 전체가 뭉개진 경우는 정렬이 어긋났을 수 있어 판단하지 않는다 (PoC: Cujin 녹음).
  // 나머지 소리 중 하나라도 정확도 50 이상이거나, 1순위 후보가 원래 소리와 같으면(=단어 뒷부분은 제대로 들림) 판단한다.
  // (세션4: 실제 사람이 Walk를 Park로 읽음 → ɑ 20·k 34로 낮았지만 k의 1순위는 k 100 → 기존 규칙은 놓쳤음)
  const restOk = word.Phonemes.slice(1).some((p) => {
    if (Number(PA(p).AccuracyScore ?? 0) >= 50) return true;
    const best = (PA(p).NBestPhonemes || [])[0];
    return best && normalize(best.Phoneme) === normalize(p.Phoneme) && Number(best.Score ?? 0) >= 90;
  });
  if (!restOk || Number(PA(word).AccuracyScore ?? 100) < cfg.onsetWordMin) return null;
  return { from: t, to: top.p };
}

// 단어의 첫소리 철자를 들린 소리 철자로 바꾼다 (Walk + w→p = Palk)
export function respellOnset(text, from, to) {
  const lower = text.toLowerCase();
  const pre = (SPELL[from] || []).find((g) => lower.startsWith(g)) ?? text[0].toLowerCase();
  let rep = (SPELL[to] || [to])[0];
  if (text[0] === text[0].toUpperCase()) rep = rep[0].toUpperCase() + rep.slice(1);
  return rep + text.slice(pre.length);
}

// Azure 결과의 단어 목록을 문항 단어 순서에 맞춘다.
function alignWords(q, azWords) {
  const clean = (w) => String(w || '').toLowerCase().replace(/[^a-z']/g, '');
  const ref = q.words.map(clean);
  const list = (azWords || []).filter((w) => PA(w).ErrorType !== 'Insertion');
  if (list.length === ref.length) return list;
  return ref.map((r) => list.find((w) => clean(w.Word) === r) || null);
}

const VOICING_TIE = new Set(['z/s', 's/z']); // 동점이면 ◐로 보는 짝 (목표/1순위)

export function judgeSlot(slot, word, cfg = CONFIG) {
  const omitted = !word || PA(word).ErrorType === 'Omission';
  const ph = omitted ? null : findPhoneme(word, slot);
  if (!ph) return { mark: 'off', acc: 0, top: null, heard: slot.fallback, reason: 'missing' };

  const acc = Number(PA(ph).AccuracyScore ?? 0);
  const nbest = (PA(ph).NBestPhonemes || []).map((n) => ({ p: normalize(n.Phoneme), s: Number(n.Score ?? 0) }));
  const fam = [...family(slot.target), ...(slot.accept || [])];
  const top = nbest[0] ?? null;
  const confusion = (n) => n && slot.confusions[n.p];

  // ① 1순위 후보가 혼동 소리 → ○ (예: Zip의 z가 jh로 들림 → "Jip")
  //    단, S↔Z(목 울림만 다른 짝)는 목표 소리도 거의 같은 점수(차이 ≤ nearGap)이고 정확도가 높으면 ◐.
  //    원어민은 Z를 자연스럽게 S처럼 약하게 내기도 해서, ElevenLabs 원어민 12명 중 Zip 3명·Sip 1명이 s/z 동점(100:100 등)으로 ✕되던 문제 (2026-11-17).
  //    다른 짝(ʒ/dʒ, j/i, dʒ/z)은 실제 한국인 오류도 같은 점수대라 적용하지 않음.
  if (confusion(top)) {
    const tScore = Math.max(0, ...nbest.filter((n) => fam.includes(n.p)).map((n) => n.s));
    const voicingPair = VOICING_TIE.has(`${slot.target}/${top.p}`);
    if (voicingPair && top.s - tScore <= cfg.nearGap && acc >= cfg.goodAcc) return { mark: 'near', acc, top: top.p, heard: null, reason: 'tie' };
    return { mark: 'off', acc, top: top.p, heard: slot.confusions[top.p], reason: 'confused' };
  }
  // ② 1순위 후보가 목표 소리 → ●, 단 혼동 소리가 바짝 붙어 있고 정확도도 낮으면 ◐
  if (!top || fam.includes(top.p)) {
    if (!top && acc < cfg.goodAcc) return { mark: 'near', acc, top: null, heard: null };
    const rival = nbest.slice(1).find(confusion);
    if (rival && top.s - rival.s <= cfg.nearGap && acc < cfg.goodAcc) return { mark: 'near', acc, top: top.p, heard: null };
    return { mark: 'good', acc, top: top?.p ?? null, heard: null };
  }
  // ③ 1순위가 예상 밖의 소리 (예: z가 t로 들림) → 목표 소리가 2순위로 바짝 붙어 있거나 정확도가 높으면 ◐, 아니면 ○
  const targetScore = Math.max(0, ...nbest.filter((n) => fam.includes(n.p)).map((n) => n.s));
  if (top.s - targetScore <= cfg.nearGap / 2 || acc >= cfg.goodAcc) return { mark: 'near', acc, top: top.p, heard: null };
  const c = nbest.find(confusion);
  return { mark: 'off', acc, top: top.p, heard: c ? slot.confusions[c.p] : slot.fallback, reason: 'other' };
}

const MARK_SCORE = { good: 1, near: 0.5, off: 0 };

// Azure JSON 1건 → 문항 판정
export function evaluateQuestion(q, azure, cfg = CONFIG) {
  const best = azure?.NBest?.[0];
  if (!best || azure.RecognitionStatus && azure.RecognitionStatus !== 'Success') {
    return { technicalFailure: true, reason: 'no_speech' };
  }
  // '완성도' 점수는 발음이 틀려도 0이 되므로 기술 실패 판단에 쓰지 않는다 (PoC 확인)
  if (!best.Words?.length || best.Words.every((w) => PA(w).ErrorType === 'Omission')) {
    return { technicalFailure: true, reason: 'no_words' };
  }
  const overall = PA(best).AccuracyScore;
  if (overall != null && overall < cfg.minOverall) return { technicalFailure: true, reason: 'garbled' };
  const words = alignWords(q, best.Words);
  const slots = q.slots.map((s) => ({ word: s.word, target: s.target, ...judgeSlot(s, words[s.word], cfg) }));

  // 핵심 소리 칸이 아닌 첫소리가 다르게 들리면 그 단어는 '다른 단어로 들림' (예: Walk → Palk)
  const onsets = q.words.map((_, i) => {
    const used = q.slots.map((s) => (s.word === i ? findPhoneme(words[i], s) : null)).filter(Boolean);
    return checkOnset(words[i], used, cfg);
  });

  const RANK = { good: 0, near: 1, off: 2 };
  const wordInfo = q.words.map((text, i) => {
    const mine = slots.map((s, k) => ({ s, def: q.slots[k] })).filter((x) => x.s.word === i);
    const worst = mine.reduce((a, b) => (RANK[b.s.mark] > RANK[a.s.mark] ? b : a), mine[0]);
    let heard = worst.s.mark === 'off' ? (worst.s.heard ?? text) : text;
    let mark = worst.s.mark;
    let cause = mark === 'off' ? worst.def.cause : mark === 'near' ? '거의 맞았어요. 밑줄 친 소리를 조금 더 또렷하게 내 보세요.' : null;
    const o = onsets[i];
    if (o) {
      heard = respellOnset(heard, o.from, o.to);
      mark = 'off';
      cause = `첫소리가 ${soundName(o.to)}처럼 들렸어요. 단어를 다시 확인해 보세요.`;
      mine.forEach((x) => { x.s.mark = 'off'; x.s.reason = 'misread'; x.s.heard = heard; });
    }
    return { text, heard, mark, cause, misread: !!o, tips: [...new Set(mine.map((x) => x.def.tip))] };
  });

  const score = Math.round((slots.reduce((a, s) => a + MARK_SCORE[s.mark], 0) / slots.length) * 100) / 10;
  const status = slots.some((s) => s.mark === 'off') ? 'off' : slots.some((s) => s.mark === 'near') ? 'near' : 'good';
  const heardWords = wordInfo.map((w) => w.heard);
  const cause = wordInfo.find((w) => w.mark === 'off')?.cause || null;
  return { technicalFailure: false, slots, score, status, heardWords, cause, words: wordInfo };
}

// 1분 연습 고르기: 다르게 들린 소리(2점)·거의 맞은 소리(1점)가 가장 많은 연습. 단어를 바꿔 읽은 경우는 제외.
export function pickTip(finalByQ, areaOrder = []) {
  const count = {};
  const words = {};
  for (const q of QUESTIONS) {
    const r = finalByQ[q.id];
    if (!r?.words) continue;
    r.words.forEach((w) => {
      if (w.mark === 'good' || w.misread) return;
      w.tips.forEach((t) => {
        count[t] = (count[t] || 0) + (w.mark === 'off' ? 2 : 1);
        (words[t] ||= []).push(w.text.replace(/[.,]/g, ''));
      });
    });
  }
  let key = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
  if (!key) {
    const area = areaOrder[0];
    key = QUESTIONS.find((q) => q.area === area)?.slots[0].tip || 'lr';
  }
  const list = [...new Set(words[key] || [TIPS[key].word])].slice(0, 2);
  const tip = TIPS[key];
  return { key, title: tip.title, steps: tip.steps.map((s) => s.replace('{word}', list.join(', '))) };
}

// 문항별 최고 기록 → 총점·레벨·영역 상태
export function summarize(bestByQ) {
  const total = Math.round(QUESTIONS.reduce((a, q) => a + (bestByQ[q.id]?.score ?? 0), 0));
  const offCount = QUESTIONS.filter((q) => (bestByQ[q.id]?.status ?? 'off') === 'off').length;
  let level = 1;
  if (total >= 90 && offCount === 0) level = 5;
  else if (total >= 75) level = 4;
  else if (total >= 55) level = 3;
  else if (total >= 35) level = 2;

  const areas = Object.keys(AREAS).map((key) => {
    const qs = QUESTIONS.filter((q) => q.area === key);
    const avg = qs.reduce((a, q) => a + (bestByQ[q.id]?.score ?? 0), 0) / qs.length;
    const status = avg >= 8.5 ? 'strong' : avg >= 5 ? 'almost' : 'train';
    return { key, avg: Math.round(avg * 10) / 10, status };
  });
  const weak = [...areas].sort((a, b) => a.avg - b.avg);
  const tipAreas = weak.filter((a) => a.status !== 'strong').slice(0, 2);
  if (!tipAreas.length) tipAreas.push(weak[0]);
  return { total, level, offCount, areas, tipAreas: tipAreas.map((a) => a.key) };
}

// 원래 단어와 들린 단어에서 다른 부분만 찾아 강조용으로 나눈다.
export function diffParts(orig, heard) {
  if (!heard || orig === heard) return [{ t: orig, d: false }];
  let p = 0;
  while (p < orig.length && p < heard.length && orig[p].toLowerCase() === heard[p].toLowerCase()) p++;
  let s = 0;
  while (s < orig.length - p && s < heard.length - p &&
    orig[orig.length - 1 - s].toLowerCase() === heard[heard.length - 1 - s].toLowerCase()) s++;
  return [
    { t: heard.slice(0, p), d: false },
    { t: heard.slice(p, heard.length - s), d: true },
    { t: heard.slice(heard.length - s), d: false },
  ].filter((x) => x.t);
}

// 체험(데모) 모드: Azure 없이 Azure와 같은 모양의 가짜 결과를 만든다.
export function demoAzureResult(q, skill = 0.6, rnd = Math.random) {
  const words = q.words.map((w) => ({
    Word: w.replace(/[^A-Za-z']/g, '').toLowerCase(),
    PronunciationAssessment: { AccuracyScore: 90, ErrorType: 'None' },
    Phonemes: [],
  }));
  q.slots.forEach((s) => {
    const r = rnd();
    const confs = Object.keys(s.confusions);
    let ph;
    if (r < skill) ph = { acc: 85 + rnd() * 15, nb: [s.target, confs[0]] };
    else if (r < skill + 0.15) ph = { acc: 65 + rnd() * 10, nb: [s.target, confs[0]] };
    else ph = { acc: 30 + rnd() * 25, nb: [confs[Math.floor(rnd() * confs.length)], s.target] };
    const phoneme = { Phoneme: s.target, PronunciationAssessment: {
      AccuracyScore: Math.round(ph.acc),
      NBestPhonemes: [{ Phoneme: ph.nb[0], Score: 90 }, { Phoneme: ph.nb[1], Score: 40 }],
    } };
    if (s.at === 'last') words[s.word].Phonemes.push(phoneme);
    else words[s.word].Phonemes.unshift(phoneme);
  });
  return { RecognitionStatus: 'Success', NBest: [{ PronunciationAssessment: { CompletenessScore: 100 }, Words: words }] };
}
