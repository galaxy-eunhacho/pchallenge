import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { QUESTIONS } from '../src/content.js';
import { normalize, evaluateQuestion, summarize, diffParts, demoAzureResult, respellOnset, pickTip } from '../src/scoring.js';

const ph = (Phoneme, acc, nbest) => ({ Phoneme, PronunciationAssessment: { AccuracyScore: acc, NBestPhonemes: nbest.map(([p, s]) => ({ Phoneme: p, Score: s })) } });
const az = (words) => ({ RecognitionStatus: 'Success', NBest: [{ PronunciationAssessment: { CompletenessScore: 100, AccuracyScore: 70 }, Words: words }] });
const w = (Word, Phonemes) => ({ Word, PronunciationAssessment: { AccuracyScore: 80, ErrorType: 'None' }, Phonemes });
const Q = (id) => QUESTIONS.find((q) => q.id === id);

test('IPA와 SAPI 기호를 같은 키로 맞춘다', () => {
  assert.equal(normalize('ʃ'), 'sh');
  assert.equal(normalize('dʒ'), 'jh');
  assert.equal(normalize('ɹ'), 'r');
  assert.equal(normalize('ɝ'), 'er');
  assert.equal(normalize('SH'), 'sh');
});

test('Zip이 ㅈ으로 들리면 Jip으로 표시하고 문항 상태는 off', () => {
  const r = evaluateQuestion(Q(1), az([
    w('sip', [ph('s', 95, [['s', 95], ['sh', 20]]), ph('ɪ', 90, [['ɪ', 90]]), ph('p', 90, [['p', 90]])]),
    w('zip', [ph('z', 35, [['dʒ', 88], ['z', 30]]), ph('ɪ', 90, [['ɪ', 90]]), ph('p', 90, [['p', 90]])]),
  ]));
  assert.equal(r.technicalFailure, false);
  assert.deepEqual(r.heardWords, ['Sip', 'Jip']);
  assert.equal(r.status, 'off');
  assert.equal(r.score, 5);
});

test('1순위가 목표 소리라도 혼동 소리가 바짝 붙고 정확도가 낮으면 near, 0.5점', () => {
  const r = evaluateQuestion(Q(3), az([
    w('light', [ph('l', 92, [['l', 92]])]),
    w('right', [ph('ɹ', 70, [['ɹ', 70], ['l', 65]])]),
  ]));
  assert.equal(r.status, 'near');
  assert.equal(r.score, 7.5);
});

test('끝소리(at: last)를 찾는다 — Appear의 r이 l로', () => {
  const r = evaluateQuestion(Q(6), az([
    w('appeal', [ph('ə', 90, []), ph('p', 90, []), ph('i', 90, []), ph('l', 95, [['l', 95]])]),
    w('appear', [ph('ə', 90, []), ph('p', 90, []), ph('ɪ', 90, []), ph('ɹ', 40, [['l', 80], ['ɹ', 30]])]),
  ]));
  assert.deepEqual(r.heardWords, ['Appeal', 'Appeal']);
});

test('단어를 빼먹으면 대표 오류 형태로 표시', () => {
  const r = evaluateQuestion(Q(5), az([
    w('ear', [ph('ɪ', 90, [['ɪ', 90]]), ph('ɹ', 90, [])]),
    { Word: 'year', PronunciationAssessment: { AccuracyScore: 0, ErrorType: 'Omission' }, Phonemes: [] },
  ]));
  assert.deepEqual(r.heardWords, ['Ear', 'Ear']);
});

test('인식 실패·단어 없음은 기술 실패, 완성도 0은 기술 실패 아님', () => {
  assert.equal(evaluateQuestion(Q(1), { RecognitionStatus: 'NoMatch' }).technicalFailure, true);
  assert.equal(evaluateQuestion(Q(1), az([])).technicalFailure, true);
  const r = az([w('sip', [ph('s', 90, [['s', 90]])]), w('zip', [ph('z', 10, [['dʒ', 90]])])]);
  r.NBest[0].PronunciationAssessment.CompletenessScore = 0;
  assert.equal(evaluateQuestion(Q(1), r).technicalFailure, false);
  r.NBest[0].PronunciationAssessment.AccuracyScore = 8; // 말이 잘린 녹음
  assert.equal(evaluateQuestion(Q(1), r).technicalFailure, true);
});

test('레벨 경계: 만점은 5, 다르게 들린 문항이 있으면 90점이어도 4', () => {
  const all = Object.fromEntries(QUESTIONS.map((q) => [q.id, { score: 10, status: 'good' }]));
  assert.equal(summarize(all).level, 5);
  const one = { ...all, 1: { score: 5, status: 'off' } };
  assert.equal(summarize(one).total, 95);
  assert.equal(summarize(one).level, 4);
  assert.equal(summarize({}).level, 1);
  const mid = Object.fromEntries(QUESTIONS.map((q) => [q.id, { score: 6, status: 'near' }]));
  assert.equal(summarize(mid).level, 3);
  assert.equal(summarize(mid).tipAreas.length, 2);
});

test('다른 글자만 강조', () => {
  assert.deepEqual(diffParts('Zip', 'Jip'), [{ t: 'J', d: true }, { t: 'ip', d: false }]);
  assert.deepEqual(diffParts('Work', 'Walk'), [{ t: 'W', d: false }, { t: 'al', d: true }, { t: 'k', d: false }]);
});

test('체험 모드 결과도 모든 문항에서 정상 채점된다', () => {
  for (const q of QUESTIONS) {
    for (let i = 0; i < 20; i++) {
      const r = evaluateQuestion(q, demoAzureResult(q, 0.5));
      assert.equal(r.technicalFailure, false);
      assert.equal(r.heardWords.length, q.words.length);
    }
  }
});

// ── 실제 Azure 응답으로 회귀 검사 (2026-11-16 PoC: Azure TTS 음성 → 발음 평가 REST 응답) ──
const fx = (name) => JSON.parse(readFileSync(new URL(`./fixtures/azure-poc/${name}.json`, import.meta.url)));
const levelOf = (voice) => summarize(Object.fromEntries(QUESTIONS.map((q) => [q.id, evaluateQuestion(q, fx(`q${q.id}-${voice}`))]))).level;

test('PoC: 원어민 음성 2종은 5단계', () => {
  assert.equal(levelOf('ava'), 5);
  assert.equal(levelOf('andrew'), 5);
});

test('PoC: 한국어 억양 음성은 1~2단계', () => {
  assert.ok(levelOf('ko') <= 2);
});

test('PoC: 일부러 틀리게 읽은 음성의 오류를 들린 대로 잡는다', () => {
  const heard = (id) => evaluateQuestion(Q(id), fx(`q${id}-err`)).heardWords;
  assert.equal(heard(1)[1], 'Jip');
  assert.equal(heard(2)[0], 'Sheet');
  assert.equal(heard(3)[1], 'Light');
  assert.equal(heard(4)[0], 'Best');
  assert.equal(heard(5)[1], 'Ear');
  assert.equal(heard(6)[1], 'Appeal');
  assert.equal(heard(7)[1], 'Mejer');
  assert.equal(heard(8)[1], 'shees');
  assert.equal(heard(9)[0], 'Cujin,');
  assert.equal(heard(10)[1], 'Walk');
});

// ── 세션3: 다른 단어로 읽은 경우 (2026-11-16 Azure TTS로 'Park, Work' 'Talk, Work' 생성 → 발음 평가) ──
test('Walk를 Park/Talk로 읽으면 첫소리를 바꿔 보여 주고 다르게 들림 처리', () => {
  const park = evaluateQuestion(Q(10), fx('q10-park'));
  assert.equal(park.words[0].mark, 'off');
  assert.equal(park.words[0].misread, true);
  assert.equal(park.heardWords[0], 'Palk');
  assert.match(park.words[0].cause, /첫소리가 P/);
  assert.equal(park.words[1].mark, 'good');
  assert.equal(evaluateQuestion(Q(10), fx('q10-talk')).heardWords[0], 'Talk');
  assert.equal(evaluateQuestion(Q(10), fx('q10-park-ko')).words[0].mark, 'off');
});

test('원어민 음성은 첫소리 오류로 잡히지 않는다', () => {
  for (const q of QUESTIONS) for (const v of ['ava', 'andrew']) {
    assert.ok(evaluateQuestion(q, fx(`q${q.id}-${v}`)).words.every((w) => !w.misread), `q${q.id}-${v}`);
  }
});

test('첫소리 철자 바꾸기', () => {
  assert.equal(respellOnset('Walk', 'w', 'p'), 'Palk');
  assert.equal(respellOnset('Sheet', 'sh', 's'), 'Seet');
  assert.equal(respellOnset('cheese.', 'ch', 'jh'), 'jeese.');
  assert.equal(respellOnset('Cousin,', 'k', 't'), 'Tousin,');
});

test('1분 연습은 가장 많이 틀린 소리 짝으로, 내가 틀린 단어를 넣어 고른다', () => {
  const final = {
    1: evaluateQuestion(Q(1), fx('q1-err')),   // Zip → Jip
    9: evaluateQuestion(Q(9), fx('q9-err')),   // Cousin → Cujin
    3: evaluateQuestion(Q(3), fx('q3-ava')),
  };
  const tip = pickTip(final);
  assert.equal(tip.key, 'zj');
  assert.match(tip.steps[2], /Zip/);
  assert.ok(tip.steps.every((s) => !s.includes('{word}')));
  // 다 맞으면 가장 약한 근육 영역의 연습 + 기본 단어
  const none = pickTip({ 3: evaluateQuestion(Q(3), fx('q3-ava')) }, ['D']);
  assert.equal(none.key, 'vb');
  assert.match(none.steps[2], /Vest/);
  // magic(J)을 틀리면 Z 연습(혀를 붙이지 말 것)이 아니라 J 연습(혀를 붙였다 뗄 것)
  const magic = pickTip({ 9: { words: [{ text: 'Cousin,', mark: 'good', tips: ['zj'] }, { text: 'casual,', mark: 'good', tips: ['zh'] }, { text: 'magic', mark: 'off', tips: ['j'] }] } });
  assert.equal(magic.key, 'j');
  assert.match(magic.steps[2], /magic/);
});

test('단어별 결과: 다르게 들린 단어는 이유를, 맞은 단어는 이유 없이', () => {
  const r = evaluateQuestion(Q(1), fx('q1-err'));
  assert.deepEqual(r.words.map((w) => w.mark), ['good', 'off']);
  assert.equal(r.words[0].cause, null);
  assert.ok(r.words[1].cause);
});

// ── 세션4: 실제 사람 휴대폰 녹음 (검증 모드 2회차, Walk를 Park로 읽음) ──
test('실제 녹음: Walk를 Park로 읽으면 뒷소리 정확도가 낮아도 Palk로 잡는다', () => {
  for (const n of [1, 2, 3]) {
    const r = evaluateQuestion(Q(10), fx(`q10-park-real${n}`));
    assert.equal(r.words[0].mark, 'off', `real${n}`);
    assert.equal(r.heardWords[0], 'Palk', `real${n}`);
  }
});

test('S↔Z 동점: 원어민(ElevenLabs) Zip·Sip이 s/z 비슷한 점수면 ✕가 아니라 △, 일부러 바꿔 읽은 Jip은 그대로 ✕', () => {
  const el = (name) => JSON.parse(readFileSync(new URL(`./fixtures/elevenlabs/${name}.json`, import.meta.url)));
  for (const v of ['roger', 'jessica', 'alice']) {   // Zip: s100·z100 / s100·z91
    const ev = evaluateQuestion(Q(1), el(`${v}-q1-ok`));
    assert.equal(ev.words[0].mark, 'good', v);
    assert.equal(ev.words[1].mark, 'near', v);
  }
  assert.equal(evaluateQuestion(Q(1), el('charlie-q1-ok')).words[0].mark, 'near'); // Sip: z100·s95
  const swap = evaluateQuestion(Q(1), el('roger-q1-swap'));                        // "Sip, Jip."
  assert.equal(swap.words[1].mark, 'off');
  assert.equal(plainHeard(swap.words[1].heard), 'Jip');
});
const plainHeard = (h) => String(h).replace(/[^A-Za-z]/g, '');

test('문장 첫 She가 ch(tʃ)처럼 들려도 정답 (실제 원어민 기록: tʃ100·ʃ93), s로 들리면 그대로 See ✕', () => {
  const ev = evaluateQuestion(Q(8), fx('q8-native-she-ch'));
  assert.equal(ev.words[0].mark, 'good');
  const err = evaluateQuestion(Q(8), fx('q8-err'));   // "She shees chees." — She는 바르게, sees가 틀림
  assert.equal(err.words[1].mark, 'off');
});
