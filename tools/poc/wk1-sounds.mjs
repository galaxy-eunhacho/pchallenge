// 사용: 스크래치 폴더에서 `node <repo>/tools/poc/wk1-sounds.mjs` (만든 파일은 건너뜀). R 경로는 저장소 src로 맞출 것. 결과 요약은 handoff 3-1장
// 1주차 미검증 소리(TH, W, close, 가짜 단어, F/P) 시험: ElevenLabs 원어민 목소리 → Azure → scoring.js 판정
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
const R = '/home/user/pchallenge/src/';
const { evaluateQuestion } = await import(R + 'scoring.js');
const sh = (c, a) => execFileSync(c, a, { maxBuffer: 50 << 20 });
const S = (word, target, confusions, extra = {}) => ({ word, target, confusions, fallback: Object.values(confusions)[0], hl: '', tip: 'x', cause: '', ...extra });
const Q = [
  { id: 'th1', words: ['think', 'sink', 'tink'], slots: [S(0, 'th', { s: 'sink', t: 'tink', f: 'fink' }), S(1, 's', { th: 'think', sh: 'shink' }), S(2, 't', { th: 'think' })],
    tests: [['Sink, sink, tink.', ['off', 'good', 'good']], ['Tink, sink, tink.', ['off', 'good', 'good']]] },
  { id: 'th2', words: ['thank', 'tank', 'sank'], slots: [S(0, 'th', { s: 'sank', t: 'tank', f: 'fank' }), S(1, 't', { th: 'thank' }), S(2, 's', { th: 'thank', sh: 'shank' })],
    tests: [['Tank, tank, sank.', ['off', 'good', 'good']], ['Sank, tank, sank.', ['off', 'good', 'good']]] },
  { id: 'th3', words: ['they', 'day'], slots: [S(0, 'dh', { d: 'day', z: 'zay' }), S(1, 'd', { dh: 'they' })], tests: [['Day, day.', ['off', 'good']]] },
  { id: 'th4', words: ['this', 'dis'], slots: [S(0, 'dh', { d: 'dis', z: 'zis' }), S(1, 'd', { dh: 'this' })], tests: [['Dis, dis.', ['off', 'good']]] },
  { id: 'w1', words: ['walk', 'work', 'wood'], slots: [S(0, 'ao', { er: 'work' }), S(1, 'er', { ao: 'walk', aa: 'walk' }), S(2, 'w', { uh: 'ood', uw: 'ood', b: 'bood', v: 'vood' })],
    tests: [['Walk, work, ood.', ['good', 'good', 'off']]] },
  { id: 'w2', words: ['white', 'right'], slots: [S(0, 'w', { r: 'right', l: 'light' }), S(1, 'r', { w: 'white', l: 'light' })], tests: [['Right, right.', ['off', 'good']]] },
  { id: 'd4', words: ['close', 'closure', 'college'], ok: 'Cloze, closure, college.',
    slots: [S(0, 'z', { s: 'close(s)', jh: 'cloje', zh: 'clozhe' }, { at: 'last' }), S(1, 'zh', { jh: 'clojer', sh: 'closher', z: 'clozer' }), S(2, 'jh', { zh: 'collezhe', z: 'colleze' }, { at: 'last' })],
    tests: [['Close, clojer, college.', ['?', 'off', 'good']], ['Clohss, closure, college.', ['off', 'good', 'good']]] },
  { id: 'd1', words: ['suit', 'shoot', 'zoot'], slots: [S(0, 's', { sh: 'shoot', z: 'zoot' }), S(1, 'sh', { s: 'suit' }), S(2, 'z', { s: 'suit', jh: 'joot' })],
    tests: [['Suit, shoot, suit.', ['good', 'good', 'off']], ['Suit, shoot, joot.', ['good', 'good', 'off']]] },
  { id: 'fp', words: ['fan', 'pan'], slots: [S(0, 'f', { p: 'pan', hh: 'han' }), S(1, 'p', { f: 'fan' })], tests: [['Pan, pan.', ['off', 'good']]] },
];
const VOICES = ['Roger', 'Sarah', 'George', 'Alice', 'Charlie', 'Brian'];
const all = JSON.parse(sh('curl', ['-s', '-H', 'xi-api-key: proxy-injected', 'https://api.elevenlabs.io/v1/voices']).toString()).voices;
const vid = Object.fromEntries(VOICES.map((n) => { const v = all.find((x) => x.name === n || x.name.startsWith(n + ' ')); return [n.toLowerCase(), { id: v.voice_id, accent: v.labels?.accent }]; }));
mkdirSync('audio', { recursive: true }); mkdirSync('azure', { recursive: true });
function tts(name, id, text) {
  const wav = `audio/${name}.wav`; if (existsSync(wav)) return wav; const pcm = `audio/${name}.pcm`;
  const code = sh('curl', ['-s', '-o', pcm, '-w', '%{http_code}', '-X', 'POST', `https://api.elevenlabs.io/v1/text-to-speech/${id}?output_format=pcm_16000`,
    '-H', 'xi-api-key: proxy-injected', '-H', 'Content-Type: application/json', '--data', JSON.stringify({ text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.5, similarity_boost: 0.75 } })]).toString();
  if (code !== '200') throw new Error(name + ' ' + code + readFileSync(pcm).toString().slice(0, 200));
  sh('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', '16000', '-ac', '1', '-i', pcm, '-af', 'adelay=300', wav]); return wav;
}
function phone(wav) { const out = wav.replace('.wav', '-phone.wav'); if (existsSync(out)) return out;
  sh('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.02:sample_rate=16000', '-filter_complex', '[0]highpass=f=300,lowpass=f=3400,aecho=0.8:0.6:40:0.25[v];[v][1]amix=inputs=2:duration=first:normalize=0[o]', '-map', '[o]', '-ar', '16000', '-ac', '1', out]); return out; }
let tk; const tok = () => tk ||= sh('curl', ['-s', '-X', 'POST', '-H', 'Ocp-Apim-Subscription-Key: proxy-injected', '-H', 'Content-Length: 0', 'https://koreacentral.api.cognitive.microsoft.com/sts/v1.0/issueToken']).toString();
function assess(wav, q) { const out = 'azure/' + wav.split('/').pop().replace('.wav', '.json'); if (existsSync(out)) return JSON.parse(readFileSync(out));
  const pa = Buffer.from(JSON.stringify({ ReferenceText: q.words.join(', ') + '.', GradingSystem: 'HundredMark', Granularity: 'Phoneme', Dimension: 'Comprehensive', EnableMiscue: false, PhonemeAlphabet: 'IPA', NBestPhonemeCount: 5 })).toString('base64');
  const r = sh('curl', ['-s', '-X', 'POST', 'https://koreacentral.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed', '-H', `Authorization: Bearer ${tok()}`, '-H', `Pronunciation-Assessment: ${pa}`, '-H', 'Content-Type: audio/wav; codecs=audio/pcm; samplerate=16000', '--data-binary', '@' + wav]).toString();
  const j = JSON.parse(r); if (j.RecognitionStatus === 'Success') writeFileSync(out, r); return j; }
const res = [];
for (const [vk, v] of Object.entries(vid)) for (const q of Q) {
  const runs = [['ok', q.ok || q.words.map((w) => w[0].toUpperCase() + w.slice(1)).join(', ') + '.', q.words.map(() => 'good')], ...q.tests.map((t, i) => ['err' + i, ...t])];
  for (const [kind, text, expect] of runs) { const base = tts(`${vk}-${q.id}-${kind}`, v.id, text);
    for (const [cond, wav] of [['clean', base], ['phone', phone(base)]]) { const az = assess(wav, q); const ev = evaluateQuestion({ ...q, id: 99 }, az);
      const words = az.NBest?.[0]?.Words || [];
      res.push({ voice: vk, accent: v.accent, q: q.id, kind, cond, text, expect, tech: !!ev.technicalFailure, reason: ev.reason || null, marks: ev.words?.map((w) => w.mark) || null,
        heard: ev.heardWords?.join(' ') || null, lex: az.NBest?.[0]?.Lexical, phon: words.map((w) => w.Word + ':' + (w.Phonemes || []).map((p) => p.Phoneme).join('')).join(' ') }); } }
  console.log('done', vk);
}
writeFileSync('results.json', JSON.stringify(res, null, 1));
