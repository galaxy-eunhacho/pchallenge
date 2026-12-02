// 한 번의 녹음 시도를 발음 평가 결과(JSON)로 바꾼다.
// - 실제 모드: Azure 발음 평가 (브라우저 → Azure 직접 연결, 음성은 저장 안 함)
// - 체험 모드: Azure 없이 가짜 결과 (화면 확인용)
import { getSpeechToken } from './api.js';
import { demoAzureResult } from './scoring.js';
import { referenceText } from './content.js';

// PoC에서 확인할 값: 'IPA' 또는 'SAPI' (scoring.js가 둘 다 이해함)
const PHONEME_ALPHABET = 'IPA';

let sdkPromise = null;
const loadSdk = () => (sdkPromise ||= import('microsoft-cognitiveservices-speech-sdk'));

export function preloadSdk() { loadSdk().catch(() => {}); }

export async function startAssessment(q, { demo }) {
  if (demo) return demoAttempt(q);
  const sdk = await loadSdk();
  const { token, region } = await getSpeechToken();

  const fmt = sdk.AudioStreamFormat.getWaveFormatPCM(16000, 16, 1);
  const push = sdk.AudioInputStream.createPushStream(fmt);
  const speechConfig = sdk.SpeechConfig.fromAuthorizationToken(token, region);
  speechConfig.speechRecognitionLanguage = 'en-US';
  // 단어 사이에 잠깐 쉬어도 한 문장으로 받도록 (Q8·Q9 대비)
  speechConfig.setProperty(sdk.PropertyId.Speech_SegmentationSilenceTimeoutMs, '1500');

  const pa = new sdk.PronunciationAssessmentConfig(
    referenceText(q),
    sdk.PronunciationAssessmentGradingSystem.HundredMark,
    sdk.PronunciationAssessmentGranularity.Phoneme,
    false,
  );
  pa.phonemeAlphabet = PHONEME_ALPHABET;
  pa.nbestPhonemeCount = 5;

  const recognizer = new sdk.SpeechRecognizer(speechConfig, sdk.AudioConfig.fromStreamInput(push));
  pa.applyTo(recognizer);

  const done = new Promise((resolve) => {
    recognizer.recognizeOnceAsync(
      (r) => {
        let json = null;
        try { json = JSON.parse(r.properties.getProperty(sdk.PropertyId.SpeechServiceResponse_JsonResult) || 'null'); } catch {}
        if (r.reason === sdk.ResultReason.Canceled) {
          const c = sdk.CancellationDetails.fromResult(r);
          resolve({ RecognitionStatus: 'Canceled', error: c.errorDetails });
        } else if (!json || r.reason === sdk.ResultReason.NoMatch) {
          resolve({ RecognitionStatus: 'NoMatch' });
        } else resolve(json);
        recognizer.close();
      },
      (err) => { resolve({ RecognitionStatus: 'Error', error: String(err) }); recognizer.close(); },
    );
  });

  return {
    push: (buf) => push.write(buf),
    finish: () => { push.close(); return done; },
  };
}

function demoAttempt(q) {
  return {
    push() {},
    finish: () => new Promise((r) => setTimeout(() => r(demoAzureResult(q, 0.6)), 700)),
  };
}
