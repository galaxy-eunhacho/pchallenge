// ElevenLabs 원어민 목소리로 '오탐(맞게 읽었는데 틀림)'과 '단어 바꿔 읽기 검출'을 점검한다.
//   1) 목소리마다 10문항 × 2종 생성: ok(바르게) / swap(단어 바꿔 읽기)  ← 한국인 억양 합성은 하지 않음(사용자 결정)
//   2) 각 음성에 휴대폰 느낌 버전(잡음·대역 제한·약한 울림) 추가
//   3) Azure 발음 평가 REST (사이트와 같은 설정) → src/scoring.js 로 판정 → 요약 출력 + results.json
// 키: ElevenLabs·Azure 모두 클라우드 환경의 네트워크 비밀값 → 헤더에 'proxy-injected'를 넣으면 프록시가 바꿔 준다.
// 사용: 작업 폴더에서 `node <repo>/tools/poc/elevenlabs-run.mjs` (이미 만든 파일은 건너뜀 → 다시 실행해도 크레딧 안 씀)
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { QUESTIONS, referenceText } from '../../src/content.js';
import { evaluateQuestion } from '../../src/scoring.js';

// 미국·영국·호주, 남녀, 나이대 섞어서 12종 (ElevenLabs 기본 제공 목소리)
const VOICES = {
  roger: 'Roger', sarah: 'Sarah', charlie: 'Charlie', george: 'George', river: 'River', alice: 'Alice',
  matilda: 'Matilda', jessica: 'Jessica', brian: 'Brian', daniel: 'Daniel', lily: 'Lily', bill: 'Bill',
};
// 단어 바꿔 읽기: 원어민 목소리가 다른 단어를 또렷하게 말한다 (기대 판정은 content.js CALIB_WRONG.expect 와 같은 칸)
const SWAP = {
  1: ['Sip, Jip.', ['good', 'off']],
  2: ['Sheet, Sheet.', ['off', 'good']],
  3: ['Light, Light.', ['good', 'off']],
  4: ['Best, Best.', ['off', 'good']],
  5: ['Ear, Ear.', ['good', 'off']],
  6: ['Appeal, Appeal.', ['good', 'off']],
  7: ['Pressure, Mejer.', ['good', 'off']],
  8: ['She shees cheese.', ['good', 'off', 'good']],
  9: ['Cujin, casual, magic.', ['off', 'good', 'good']],
  10: ['Park, Work.', ['off', 'good']],
};
const MODEL = 'eleven_multilingual_v2';
const sh = (cmd, args) => execFileSync(cmd, args, { maxBuffer: 50 * 1024 * 1024 });

const allVoices = JSON.parse(sh('curl', ['-s', '-H', 'xi-api-key: proxy-injected', 'https://api.elevenlabs.io/v1/voices']).toString()).voices;
const voiceId = Object.fromEntries(Object.entries(VOICES).map(([k, n]) => {
  const v = allVoices.find((x) => x.name.startsWith(n + ' ') || x.name === n);
  if (!v) throw new Error('voice not found: ' + n);
  return [k, { id: v.voice_id, accent: v.labels?.accent, gender: v.labels?.gender, age: v.labels?.age }];
}));

mkdirSync('audio', { recursive: true });
mkdirSync('azure', { recursive: true });

function tts(name, vid, text) {
  const wav = `audio/${name}.wav`;
  if (existsSync(wav)) return wav;
  const pcm = `audio/${name}.pcm`;
  const code = sh('curl', ['-s', '-o', pcm, '-w', '%{http_code}', '-X', 'POST',
    `https://api.elevenlabs.io/v1/text-to-speech/${vid}?output_format=pcm_16000`,
    '-H', 'xi-api-key: proxy-injected', '-H', 'Content-Type: application/json',
    '--data', JSON.stringify({ text, model_id: MODEL, voice_settings: { stability: 0.5, similarity_boost: 0.75 } })]).toString();
  if (code !== '200') throw new Error(`tts ${name} ${code}: ${readFileSync(pcm).toString().slice(0, 300)}`);
  // 앞에 0.3초 무음을 붙여 실제 녹음처럼
  sh('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', '16000', '-ac', '1', '-i', pcm, '-af', 'adelay=300', wav]);
  return wav;
}
// 휴대폰 느낌: 300~3400Hz 대역 제한 + 약한 울림 + 배경 잡음(분홍 잡음, 약 -30dB)
function phone(wav) {
  const out = wav.replace('.wav', '-phone.wav');
  if (existsSync(out)) return out;
  sh('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.02:sample_rate=16000',
    '-filter_complex', '[0]highpass=f=300,lowpass=f=3400,aecho=0.8:0.6:40:0.25[v];[v][1]amix=inputs=2:duration=first:normalize=0[o]',
    '-map', '[o]', '-ar', '16000', '-ac', '1', out]);
  return out;
}

let token = null; let tokenAt = 0;
const tok = () => {
  if (!token || Date.now() - tokenAt > 8 * 60 * 1000) {
    token = sh('curl', ['-s', '-X', 'POST', '-H', 'Ocp-Apim-Subscription-Key: proxy-injected', '-H', 'Content-Length: 0',
      'https://koreacentral.api.cognitive.microsoft.com/sts/v1.0/issueToken']).toString();
    tokenAt = Date.now();
  }
  return token;
};
function assess(wav, q) {
  const out = 'azure/' + wav.split('/').pop().replace('.wav', '.json');
  if (existsSync(out)) return JSON.parse(readFileSync(out));
  const pa = Buffer.from(JSON.stringify({ ReferenceText: referenceText(q), GradingSystem: 'HundredMark', Granularity: 'Phoneme',
    Dimension: 'Comprehensive', EnableMiscue: false, PhonemeAlphabet: 'IPA', NBestPhonemeCount: 5 })).toString('base64');
  const r = sh('curl', ['-s', '-X', 'POST', 'https://koreacentral.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed',
    '-H', `Authorization: Bearer ${tok()}`, '-H', `Pronunciation-Assessment: ${pa}`,
    '-H', 'Content-Type: audio/wav; codecs=audio/pcm; samplerate=16000', '--data-binary', '@' + wav]).toString();
  const j = JSON.parse(r);
  if (j.RecognitionStatus === 'Success') writeFileSync(out, r);
  return j;
}

const results = [];
for (const [vk, v] of Object.entries(voiceId)) {
  for (const q of QUESTIONS) {
    const okText = q.words.map((w) => w.replace(/[.,]/g, '')).join(', ') + '.';
    for (const [kind, text, expect] of [['ok', okText, q.words.map(() => 'good')], ['swap', SWAP[q.id][0], SWAP[q.id][1]]]) {
      const base = tts(`${vk}-q${q.id}-${kind}`, v.id, text);
      for (const [cond, wav] of [['clean', base], ['phone', phone(base)]]) {
        const az = assess(wav, q);
        const ev = evaluateQuestion(q, az);
        results.push({
          voice: vk, accent: v.accent, gender: v.gender, age: v.age, q: q.id, kind, cond, text, expect,
          tech: !!ev.technicalFailure, reason: ev.reason || null,
          marks: ev.words?.map((w) => w.mark) || null, heard: ev.heardWords?.join(' ') || null,
        });
      }
    }
  }
  console.log('voice done', vk);
}
writeFileSync('results.json', JSON.stringify(results, null, 1));
console.log('total', results.length);
