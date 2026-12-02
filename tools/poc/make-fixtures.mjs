import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync, readFileSync } from 'node:fs';
import { QUESTIONS, referenceText } from '../../src/content.js';
const tok = () => execFileSync('curl', ['-s', '-X', 'POST', '-H', 'Ocp-Apim-Subscription-Key: proxy-injected', '-H', 'Content-Length: 0', 'https://koreacentral.api.cognitive.microsoft.com/sts/v1.0/issueToken']).toString();
const T = tok();
const ERR = { 1: 'Sip, Jip.', 2: 'Sheet, Sheet.', 3: 'Light, Light.', 4: 'Best, Best.', 5: 'Ear, Ear.', 6: 'Appeal, Appeal.', 7: 'Pressure, Mejer.', 8: 'She shees chees.', 9: 'Cujin, cajual, magic.', 10: 'Walk, Walk.' };
const VOICES = { ava: 'en-US-AvaMultilingualNeural', andrew: 'en-US-AndrewMultilingualNeural', ko: 'ko-KR-SunHiNeural' };
function tts(name, voice, text, lang) {
  const f = `${name}.wav`;
  if (existsSync(f)) return f;
  const ssml = `<speak version='1.0' xml:lang='${lang}'><voice name='${voice}'><lang xml:lang='en-US'>${text}</lang></voice></speak>`;
  execFileSync('curl', ['-s', '-o', f, '-X', 'POST', 'https://koreacentral.tts.speech.microsoft.com/cognitiveservices/v1', '-H', `Authorization: Bearer ${T}`, '-H', 'Content-Type: application/ssml+xml', '-H', 'X-Microsoft-OutputFormat: riff-16khz-16bit-mono-pcm', '-H', 'User-Agent: pron-poc', '--data', ssml]);
  return f;
}
function assess(f, ref, name) {
  const out = `${name}.json`;
  if (existsSync(out)) return JSON.parse(readFileSync(out));
  const pa = Buffer.from(JSON.stringify({ ReferenceText: ref, GradingSystem: 'HundredMark', Granularity: 'Phoneme', Dimension: 'Comprehensive', EnableMiscue: false, PhonemeAlphabet: 'IPA', NBestPhonemeCount: 5 })).toString('base64');
  const r = execFileSync('curl', ['-s', '-X', 'POST', 'https://koreacentral.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed', '-H', `Authorization: Bearer ${T}`, '-H', `Pronunciation-Assessment: ${pa}`, '-H', 'Content-Type: audio/wav; codecs=audio/pcm; samplerate=16000', '--data-binary', '@' + f]).toString();
  writeFileSync(out, r);
  return JSON.parse(r);
}
const cases = [];
for (const q of QUESTIONS) {
  const plain = q.words.map((w) => w.replace(/[.,]/g, '')).join(', ') + '.';
  cases.push([`q${q.id}-ava`, VOICES.ava, plain, 'en-US', q]);
  cases.push([`q${q.id}-andrew`, VOICES.andrew, plain, 'en-US', q]);
  cases.push([`q${q.id}-ko`, VOICES.ko, plain, 'ko-KR', q]);
  cases.push([`q${q.id}-err`, VOICES.ava, ERR[q.id], 'en-US', q]);
}
for (const [name, v, text, lang, q] of cases) {
  const f = tts(name, v, text, lang);
  assess(f, referenceText(q), name);
}
console.log('done', cases.length);
