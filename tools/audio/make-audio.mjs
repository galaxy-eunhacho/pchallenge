// 결과 화면 '원어민 발음 듣기(🔊)'용 음성 파일을 Azure TTS로 미리 만든다 (한 번만 실행, 사용자 요청마다 만들지 않음 → 추가 비용 없음).
// 실행: node tools/audio/make-audio.mjs  (클라우드 세션에서는 프록시가 Azure 키를 넣어 준다)
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { QUESTIONS } from '../../src/content.js';

const OUT = new URL('../../public/audio/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const T = execFileSync('curl', ['-s', '-X', 'POST', '-H', 'Ocp-Apim-Subscription-Key: proxy-injected', '-H', 'Content-Length: 0',
  'https://koreacentral.api.cognitive.microsoft.com/sts/v1.0/issueToken']).toString();
const words = [...new Set(QUESTIONS.flatMap((q) => q.words.map((w) => w.replace(/[^A-Za-z']/g, '').toLowerCase())))];
for (const w of words) {
  const ssml = `<speak version='1.0' xml:lang='en-US'><voice name='en-US-AvaMultilingualNeural'><prosody rate='-10%'>${w}.</prosody></voice></speak>`;
  execFileSync('curl', ['-s', '-f', '-o', `${OUT}${w}.mp3`, '-X', 'POST', 'https://koreacentral.tts.speech.microsoft.com/cognitiveservices/v1',
    '-H', `Authorization: Bearer ${T}`, '-H', 'Content-Type: application/ssml+xml',
    '-H', 'X-Microsoft-OutputFormat: audio-24khz-48kbitrate-mono-mp3', '-H', 'User-Agent: pron-challenge-audio', '--data', ssml]);
  console.log('ok', w);
}
