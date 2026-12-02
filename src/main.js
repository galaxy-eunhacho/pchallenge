import './style.css';
import {
  QUESTIONS, AREAS, LEVELS, SURVEY, CONSENTS, CLASS_URL, CLASS_PENDING, MARK_ICON, CALIB_WRONG, questionText,
} from './content.js';
import { evaluateQuestion, summarize, diffParts, pickTip } from './scoring.js';
import { startRecording, requestMic, micSupported, unlockAudio } from './recorder.js';
import { startAssessment, preloadSdk } from './assess.js';
import { loadConfig, verifyHuman, track, saveResult, saveSurvey, saveCalib } from './api.js';
import { detectInApp, tryOpenExternal, deviceInfo } from './inapp.js';

const MAX_TRIES = 3;          // 정상 시도 최대 횟수 (처음 1 + 다시하기 2)
const TECH_FAIL_SKIP = 3;     // 기술 실패가 이만큼 쌓이면 '건너뛰기'를 보여준다

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const S = {
  sessionId: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2),
  startedAt: Date.now(),
  cfg: null,
  env: detectInApp(),
  consents: { voice: false, stats: false, age14: false },
  openDetail: null,
  human: false,
  qIndex: 0,
  q: null,        // 현재 문항 화면 상태
  attempts: [],   // 모든 시도 (데이터 저장용)
  final: {},      // 문항별 결과 (마지막 시도 기준)
  history: {},    // 문항별 모든 정상 시도 (고친 단어 찾기용)
  summary: null,
  survey: {},
  surveyClosed: false,
  // 검증 모드 (?calib): 채점 기준 조정용. 일반 통계에는 저장하지 않고 calib 기록만 남긴다.
  // 원어민 링크 (?native): 검증 모드와 같은 저장 방식 + 영어 화면, 이름 필수, 1회차(평소대로)만. 기록 grp = native
  calib: /[?&](calib|native)(=|&|$)/.test(location.search),
  native: new URLSearchParams(location.search).has('native'),
  nick: '',
  round: 1,       // 1 = 평소대로, 2 = 일부러 틀리게
};
// 검증 모드에서는 일반 진행 기록을 남기지 않는다
const tk = (...a) => { if (!S.calib) track(...a); };
// 원어민 링크면 영어 문구
const L = (ko, en) => (S.native ? en : ko);
const calibSave = (p) => saveCalib({ ...p, grp: S.native ? 'native' : 'kor' });

// ── 공통 레이아웃 ──────────────────────────────────────
const brand = `<p class="brand">Coach Galaxy's</p>`;
function render(html, top = true) {
  app.innerHTML = html;
  if (top) window.scrollTo(0, 0);
}

// ── ⓪ 인앱 브라우저 안내 ───────────────────────────────
function screenInApp() {
  const ios = S.env.os === 'ios';
  render(`
    <section class="screen">
      ${brand}
      <h1 class="title">${L('외부 브라우저에서 열어 주세요', 'Please open in your browser')}</h1>
      <p class="lead">${L('지금 앱 안에서 열려 있어서 마이크가 잘 동작하지 않을 수 있어요.', 'This page is open inside an app, so the microphone may not work well.')}</p>
      <ol class="lines">
        ${ios
          ? L(`<li>오른쪽 위 <b>···</b> 또는 <b>공유</b> 버튼을 눌러요.</li>
             <li><b>외부 브라우저로 열기</b> 또는 <b>Safari로 열기</b>를 골라요.</li>`,
            `<li>Tap the <b>···</b> or <b>Share</b> button at the top right.</li>
             <li>Choose <b>Open in browser</b> or <b>Open in Safari</b>.</li>`)
          : L(`<li>아래 <b>Chrome으로 열기</b>를 눌러요.</li>
             <li>안 되면 링크를 복사해 Chrome 주소창에 붙여 넣어요.</li>`,
            `<li>Tap <b>Open in Chrome</b> below.</li>
             <li>If that doesn't work, copy the link and paste it into Chrome.</li>`)}
      </ol>
      <div class="actions col">
        ${ios ? '' : `<button class="btn primary" data-act="open-external">${L('Chrome으로 열기', 'Open in Chrome')}</button>`}
        <button class="btn" data-act="copy-link">${L('링크 복사하기', 'Copy link')}</button>
        <button class="link" data-act="stay">${L('여기서 그냥 해볼게요', 'Continue here anyway')}</button>
      </div>
      <p class="toast" id="toast" hidden></p>
    </section>`);
}

// ── ① 인트로 ──────────────────────────────────────────
function screenIntro() {
  if (S.native) return screenIntroNative();
  const all = Object.values(S.consents).every(Boolean);
  const needHuman = !!S.cfg.turnstileSiteKey && !S.human;
  const needNick = S.calib && !S.nick;
  render(`
    <section class="screen intro">
      ${brand}
      <h1 class="title">내 발음 코어<br>진단 테스트</h1>
      <p class="lead">영어 단어 10개를 소리 내어 읽으면,<br>AI가 내 발음 근육의 힘을 진단해 드려요.</p>
      <ul class="lines">
        <li>3분이면 끝나요.</li>
        <li><b>조용한 곳에서 참여해 주세요.</b><br><span class="sub">주변 소리가 섞이면 정확하게 진단하기 어려워요.</span></li>
        <li>${deviceInfo().device === 'desktop' ? '블루투스 이어폰은 빼고, 컴퓨터 마이크 가까이에서 말해 주세요.' : '블루투스 이어폰은 빼고, 휴대폰에 직접 말해 주세요.'}</li>
      </ul>
      <div class="consent">
        <label class="check all"><input type="checkbox" data-act="consent-all" ${all ? 'checked' : ''}><span>전체 동의</span></label>
        ${CONSENTS.map((c) => `
          <div class="consent-row">
            <label class="check"><input type="checkbox" data-act="consent" data-key="${c.key}" ${S.consents[c.key] ? 'checked' : ''}><span>${esc(c.label)}</span></label>
            <button class="link small" data-act="detail" data-key="${c.key}">${S.openDetail === c.key ? '닫기' : '보기'}</button>
          </div>
          ${S.openDetail === c.key ? `<p class="detail">${esc(c.detail)}</p>` : ''}`).join('')}
        <a class="link small" href="/privacy.html" target="_blank" rel="noopener">개인정보 처리방침</a>
      </div>
      ${S.calib ? `
        <div class="calib-box">
          <p><b>검증 참여 모드</b> · 채점이 정확한지 확인하는 테스트예요. 2번(평소대로 → 일부러 틀리게) 읽게 돼요.</p>
          <label class="nick">별명 <input type="text" maxlength="20" data-act="nick" value="${esc(S.nick)}" placeholder="예: 민지 (실명 아니어도 돼요)" autocomplete="off"></label>
        </div>` : ''}
      ${needHuman ? `<div id="turnstile" class="turnstile"></div>` : ''}
      ${S.cfg.demo ? `<p class="demo-note">체험 모드 · 실제 발음 분석 대신 예시 결과가 나와요</p>` : ''}
      <div class="actions">
        <button class="btn primary wide" data-act="start" ${all && !needHuman && !needNick ? '' : 'disabled'}>테스트 시작하기</button>
      </div>
    </section>`);
  if (needHuman) mountTurnstile();
}

// 원어민 링크 인트로 (영어, 이름 필수)
function screenIntroNative() {
  const all = Object.values(S.consents).every(Boolean);
  const needHuman = !!S.cfg.turnstileSiteKey && !S.human;
  render(`
    <section class="screen intro">
      ${brand}
      <h1 class="title en">Pronunciation<br>Check</h1>
      <p class="lead">Thank you for helping us!<br>We're building an AI that spots the English sounds Korean learners often mix up.
        We need native speakers to check that it doesn't mark <b>correct</b> pronunciation as wrong.</p>
      <ul class="lines">
        <li>Read 10 short sets of words aloud. It takes about 3 minutes.</li>
        <li><b>Please find a quiet place.</b><br><span class="sub">Background noise makes the result less accurate.</span></li>
        <li>${deviceInfo().device === 'desktop' ? 'Take out Bluetooth earphones and speak close to your computer\'s microphone.' : 'Take out Bluetooth earphones and speak directly into your phone.'}</li>
        <li>Just read naturally, the way you normally speak.</li>
      </ul>
      <div class="calib-box">
        <label class="nick col"><span>Your name <span class="req">(required)</span></span>
          <input type="text" maxlength="20" data-act="nick" value="${esc(S.nick)}" placeholder="e.g. Sarah" autocomplete="name"></label>
        <p class="sub">So we know whose results these are.</p>
      </div>
      <div class="consent">
        <label class="check all"><input type="checkbox" data-act="consent-all" ${all ? 'checked' : ''}>
          <span>I agree that my voice is analyzed by AI (the recording itself is not saved) and the results are saved with my name for this test.</span></label>
      </div>
      ${needHuman ? `<div id="turnstile" class="turnstile"></div>` : ''}
      ${S.cfg.demo ? `<p class="demo-note">Demo mode · results are examples, not a real analysis</p>` : ''}
      <div class="actions">
        <button class="btn primary wide" data-act="start" ${all && !needHuman && S.nick ? '' : 'disabled'}>Start</button>
      </div>
    </section>`);
  if (needHuman) mountTurnstile();
}

function mountTurnstile() {
  const draw = () => window.turnstile.render('#turnstile', {
    sitekey: S.cfg.turnstileSiteKey, theme: 'dark',
    callback: async (t) => {
      try { await verifyHuman(t); S.human = true; screenIntro(); } catch { /* 위젯이 다시 시도 */ }
    },
  });
  if (window.turnstile) return draw();
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.onload = draw;
  document.head.appendChild(s);
}

// ── ② 마이크 ──────────────────────────────────────────
function screenMic(denied = false) {
  const ios = S.env.os === 'ios';
  render(`
    <section class="screen">
      ${brand}
      <h1 class="title">${denied ? L('마이크가 꺼져 있어요', 'Microphone is blocked') : L('마이크를 켜 주세요', 'Please allow the microphone')}</h1>
      ${denied && S.native ? `
        <p class="lead">Please turn it on like this:</p>
        <ol class="lines">
          ${ios
            ? `<li>Tap the <b>aA</b> button on the left of the address bar.</li><li><b>Website Settings → Microphone → Allow</b>.</li><li>Reload this page.</li>`
            : `<li>Tap the <b>lock (or settings)</b> icon on the left of the address bar.</li><li><b>Permissions → Microphone → Allow</b>.</li><li>Reload this page.</li>`}
        </ol>
        <div class="actions"><button class="btn primary wide" data-act="mic">Try again</button></div>`
      : denied ? `
        <p class="lead">아래 순서대로 켜 주세요.</p>
        <ol class="lines">
          ${ios
            ? `<li>주소창 왼쪽 <b>가가</b> 또는 <b>ⓐ</b> 버튼을 눌러요.</li><li><b>웹 사이트 설정 → 마이크 → 허용</b>을 골라요.</li><li>이 페이지를 새로고침해요.</li>`
            : S.env.os === 'android'
              ? `<li>주소창 왼쪽 <b>자물쇠(또는 설정)</b> 아이콘을 눌러요.</li><li><b>권한 → 마이크 → 허용</b>을 골라요.</li><li>이 페이지를 새로고침해요.</li>`
              : `<li>주소창 왼쪽 <b>자물쇠(또는 설정)</b> 아이콘을 눌러요.</li><li><b>마이크 → 허용</b>으로 바꿔요.</li><li>이 페이지를 새로고침해요.</li>`}
        </ol>
        <div class="actions"><button class="btn primary wide" data-act="mic">다시 시도하기</button></div>`
      : `
        <p class="lead">${L('내 발음을 듣기 위해 마이크가 필요해요.<br>목소리는 분석에만 쓰이고 저장되지 않아요.', 'The AI needs to hear you.<br>Your voice is only analyzed, never saved.')}</p>
        <div class="mic-hero" aria-hidden="true">${micIcon()}</div>
        <div class="actions"><button class="btn primary wide" data-act="mic">${L('마이크 허용하기', 'Allow microphone')}</button></div>`}
    </section>`);
}

function micIcon() {
  return `<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="9" y="3" width="6" height="11" rx="0"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/></svg>`;
}

// ── ③ 질문 ──────────────────────────────────────────
function newQState() {
  return { phase: 'idle', used: 0, techFails: 0, ev: null, notice: '', rec: null, att: null, attP: null, buffer: null, maxMs: 7000 };
}

// 이번에 확인하는 소리 글자에 밑줄 (예: Zip의 Z)
function markTarget(q, i) {
  const text = q.words[i];
  const low = text.toLowerCase();
  const ranges = q.slots.filter((s) => s.word === i && s.hl).map((s) => {
    const h = s.hl.toLowerCase();
    const at = s.at === 'last' ? low.lastIndexOf(h) : low.indexOf(h);
    return at < 0 ? null : [at, at + h.length];
  }).filter(Boolean).sort((a, b) => a[0] - b[0]);
  let out = '';
  let p = 0;
  for (const [a, b] of ranges) {
    if (a < p) continue;
    out += esc(text.slice(p, a)) + `<u class="t">${esc(text.slice(a, b))}</u>`;
    p = b;
  }
  return out + esc(text.slice(p));
}
const diffHtml = (said, heard) => diffParts(said, heard).map((p) => (p.d ? `<mark>${esc(p.t)}</mark>` : esc(p.t))).join('');
const plainWord = (w) => w.replace(/[^A-Za-z']/g, '');
const audioKey = (w) => plainWord(w).toLowerCase();

const BADGE = { good: '정확해요', near: '거의 맞았어요', off: '다르게 들림' };
const MIC_LABEL = {
  idle: '버튼을 누르고 읽어 주세요',
  preparing: '마이크 준비 중…',
  recording: '듣고 있어요 · 다 읽으면 저절로 멈춰요',
  checking: 'AI가 확인하고 있어요…',
};
const MIC_LABEL_EN = {
  idle: 'Tap the button, then read',
  preparing: 'Getting the mic ready…',
  recording: 'Listening · stops by itself when you finish',
  checking: 'The AI is checking…',
};
const guideEn = (q) => (q.words.length === 2 ? 'Read the two words in order.'
  : q.words.at(-1).endsWith('.') ? 'Read the sentence naturally.' : 'Read the three words in order.');

function screenQuestion() {
  const q = QUESTIONS[S.qIndex];
  const st = S.q;
  const left = MAX_TRIES - st.used;
  const ev = st.ev;
  const busy = ['preparing', 'recording', 'checking'].includes(st.phase);
  const shown = ev && !busy; // 결과는 새 녹음 중엔 흐리게
  const micLabel = st.phase === 'heard'
    ? (left > 0 ? L('다시 읽으려면 \'다시하기\'를 눌러요', 'If you misspoke, tap \'Try again\'') : '')
    : (S.native ? MIC_LABEL_EN : MIC_LABEL)[st.phase];
  const badge = BADGE;
  const canRetry = st.phase === 'heard' && left > 0;
  const notes = ev ? ev.words.filter((w) => w.mark !== 'good') : [];

  render(`
    <section class="screen question">
      ${brand}
      <div class="progress">
        <span class="qnum">Q${q.id} <span class="dim">/ ${QUESTIONS.length}</span></span>
        <div class="bar"><i style="width:${(S.qIndex / QUESTIONS.length) * 100}%"></i></div>
      </div>
      ${S.native ? `<p class="calib-tag">Native speaker check · read naturally</p>`
        : S.calib ? `<p class="calib-tag">검증 ${S.round}회차 · ${S.round === 1 ? '평소대로 읽기' : '일부러 틀리게 읽기'}</p>` : ''}
      ${S.native ? `<p class="guide">${guideEn(q)}<br><span class="sub">The underlined sound is what we check.</span></p>`
        : S.calib && S.round === 2
        ? `<p class="calib-say">${esc(CALIB_WRONG[q.id].say)}<br><span class="sub">이렇게 읽어요: <b>${esc(CALIB_WRONG[q.id].read)}</b></span></p>`
        : `<p class="guide">${esc(q.guide)}<br><span class="sub">밑줄 친 소리를 확인해요</span></p>`}

      <div class="compare n${q.words.length} ${ev ? 'has' : ''} ${ev && busy ? 'stale' : ''}">
        ${q.words.map((w, i) => `<p class="said en">${markTarget(q, i)}</p>`).join('')}
        ${S.native ? '' /* 원어민 링크: AI 판정은 보여 주지 않음 (레벨·✕가 참여자를 곤란하게 함, 다시하기로 결과가 흔들림) */ : `
        <p class="cmp-cap">${L('AI에게 이렇게 들렸어요', 'What the AI heard')}</p>
        ${q.words.map((w, i) => {
          const r = ev?.words[i];
          return `<p class="got en ${r ? r.mark : ''}">${r ? diffHtml(w, r.heard) : '·'}</p>`;
        }).join('')}
        ${q.words.map((w, i) => {
          const r = ev?.words[i];
          return `<p class="badge ${r ? r.mark : ''}">${r ? `${MARK_ICON[r.mark]} ${badge[r.mark]}` : ''}</p>`;
        }).join('')}`}
      </div>
      ${shown && S.native ? `<div class="verdict"><p class="good">✓ Got it. Tap Next to continue.</p></div>`
        : shown ? `<div class="verdict">${notes.length
        ? notes.map((w) => `<p class="${w.mark}"><b class="en">${esc(plainWord(w.text))}</b> ${esc(w.cause || '')}</p>`).join('')
        : `<p class="good">✓ 모두 정확하게 들렸어요!</p>`}</div>` : ''}

      <div class="mic-area ${st.phase}">
        <span class="ring" id="ring" aria-hidden="true"></span>
        <button class="mic ${st.phase}" data-act="mic-tap" ${['idle', 'recording'].includes(st.phase) ? '' : 'disabled'}
          aria-label="${st.phase === 'recording' ? L('녹음 멈추기', 'Stop recording') : L('녹음 시작', 'Start recording')}">
          ${st.phase === 'recording' ? stopIcon() : micIcon()}
          ${st.phase === 'idle' ? `<span class="tap">${L('눌러서 시작', 'Tap to start')}</span>` : `<span class="meter" id="meter">${'<i></i>'.repeat(7)}</span>`}
        </button>
        ${st.phase === 'recording' ? `<span class="timer" aria-hidden="true"><i style="animation-duration:${st.maxMs}ms"></i></span>` : ''}
        <p class="mic-label" id="mic-label">${st.phase === 'recording' ? '<span class="rec-dot"></span>' : ''}${esc(micLabel)}</p>
      </div>
      ${st.notice ? `<p class="notice">${esc(st.notice)}</p>` : ''}
      <div class="actions">
        <button class="btn" data-act="retry" ${canRetry ? '' : 'disabled'}>${L('다시하기', 'Try again')}${st.used ? `<span class="left">${L(`${left}번 남음`, `${left} left`)}</span>` : ''}</button>
        <button class="btn primary" data-act="next" ${st.phase === 'heard' ? '' : 'disabled'}>${S.qIndex === QUESTIONS.length - 1 ? L('결과 보기', 'See results') : L('다음으로', 'Next')}</button>
      </div>
      ${st.techFails >= TECH_FAIL_SKIP && st.phase === 'idle' && !st.used ? `<button class="link small center" data-act="skip">${L('이 문제 건너뛰기', 'Skip this question')}</button>` : ''}
    </section>`, false);
  // 버튼을 안 누르고 읽는 경우가 있어서, 잠시 뒤에도 그대로면 한 번 더 알려 준다
  clearTimeout(screenQuestion.nudge);
  if (st.phase === 'idle') {
    screenQuestion.nudge = setTimeout(() => {
      const el = document.getElementById('mic-label');
      if (S.q === st && st.phase === 'idle' && el) { el.textContent = L('가운데 동그란 버튼을 눌러야 녹음이 시작돼요', 'Tap the round button in the middle to start recording'); el.classList.add('nudge'); }
    }, 6000);
  }
}

function stopIcon() {
  return `<svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><rect x="6" y="6" width="12" height="12" fill="currentColor"/></svg>`;
}

function setMeter(level) {
  const m = document.getElementById('meter');
  if (m) {
    [...m.children].forEach((bar, i) => {
      const center = 3 - Math.abs(3 - i);
      bar.style.transform = `scaleY(${0.15 + Math.min(1, level * (1.2 + center * 0.25))})`;
    });
  }
  const ring = document.getElementById('ring');
  if (ring) ring.style.transform = `translate(-50%, -50%) scale(${1.12 + Math.min(1, level * 1.6) * 0.45})`;
}

// 정해진 시간 안에 끝나지 않으면 실패로 본다 (화면이 멈춘 채로 남지 않게)
const withTimeout = (p, ms, reason) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(reason)), ms))]);

function connectionTrouble(st, reason = 'connection', err = null, notice = L('연결이 잠시 불안정해요. 잠시 후 다시 눌러 주세요.', 'The connection was unstable. Please wait a moment and tap again.')) {
  if (S.q !== st || !['preparing', 'recording', 'checking'].includes(st.phase)) return;
  // 원인 기록 (화면이 멈췄던 이유를 나중에 확인하려고)
  const q = QUESTIONS[S.qIndex];
  const detail = `${String(err?.message || err || '').slice(0, 100)} | ${S.env.os}/${deviceInfo().browser}/${S.env.app || '-'}`;
  S.attempts.push({ q: q.id, try: null, tech: true, reason, at: Date.now() });
  if (S.calib) {
    calibSave({ sessionId: S.sessionId, nick: S.nick, round: S.round, q: q.id, try: null, tech: true, reason, heard: detail, status: null, device: deviceInfo().device, azure: null });
  } else tk(S.sessionId, `error_${reason}`, { detail });
  try { st.rec?.stop(); } catch {}
  st.rec = null;
  st.att = null;
  st.phase = st.used ? 'heard' : 'idle';
  st.techFails++;
  st.notice = notice;
  screenQuestion();
}

async function beginRecording() {
  const q = QUESTIONS[S.qIndex];
  const st = S.q;
  st.notice = '';
  st.phase = 'preparing';
  st.maxMs = q.words.length > 2 ? 10000 : 7000;
  screenQuestion();
  // AI 연결(토큰·SDK 준비)을 기다리는 동안에도 소리를 놓치지 않도록, 녹음을 먼저 시작하고 소리를 모아 둔다.
  st.buffer = [];
  st.attP = startAssessment(q, { demo: S.cfg.demo }).then((a) => {
    st.att = a;
    (st.buffer || []).forEach((b) => a.push(b));
    st.buffer = null;
    return a;
  });
  st.attP.catch((e) => { console.error(e); if (st.phase === 'recording') connectionTrouble(st, 'ai_connect', e); });
  try {
    st.rec = await withTimeout(startRecording({
      maxMs: st.maxMs,
      onChunk: (b) => (st.att ? st.att.push(b) : st.buffer?.push(b)),
      onLevel: setMeter,
      onAutoStop: () => { if (S.q === st && st.phase === 'recording') stopRecording(); },
      onNoAudio: () => {
        if (S.q !== st || !['preparing', 'recording'].includes(st.phase)) return;
        st.att?.finish().catch(() => {}); // AI 연결 정리
        connectionTrouble(st, 'no_audio', new Error('no audio frames'),
          L('마이크 소리가 들어오지 않아요. 다른 앱(통화·녹음)이 마이크를 쓰고 있다면 끄고, 화면을 새로고침한 뒤 다시 해 주세요.',
            'No sound is coming from the microphone. If another app (call, recorder) is using it, close it, reload this page and try again.'));
      },
    }), 8000, 'mic_timeout');
  } catch (e) {
    console.error(e);
    return connectionTrouble(st, e?.message === 'mic_timeout' ? 'mic_timeout' : 'mic_error', e);
  }
  if (S.q !== st || st.phase !== 'preparing') return;
  st.phase = 'recording';
  screenQuestion();
}

async function stopRecording() {
  const q = QUESTIONS[S.qIndex];
  const st = S.q;
  if (st.phase !== 'recording' || !st.rec) return;
  const stats = st.rec.stop();
  st.rec = null;
  // 목소리가 거의 없으면 AI 결과를 기다리지 않고 바로 다시 요청 (기다림 없이 안내)
  if (stats.voicedMs < 250) {
    st.attP?.then((a) => a.finish()).catch(() => {});
    const reason = stats.frames ? 'too_quiet' : 'no_audio';
    S.attempts.push({ q: q.id, try: null, tech: true, reason, durationMs: Math.round(stats.durationMs), at: Date.now() });
    if (S.calib) calibSave({ sessionId: S.sessionId, nick: S.nick, round: S.round, q: q.id, try: null, tech: true, reason,
      heard: `frames ${stats.frames}, peak ${stats.peak.toFixed(3)}, ctx ${stats.ctxState} | ${S.env.os}/${deviceInfo().browser}/${S.env.app || '-'}`,
      status: null, device: deviceInfo().device, azure: null });
    st.techFails++;
    st.phase = st.used ? 'heard' : 'idle';
    st.notice = stats.frames
      ? L('소리가 잘 들리지 않았어요. 휴대폰을 입 가까이 대고 조금 더 크게 읽어 주세요.', 'We couldn\'t hear you well. Hold the phone closer and read a little louder.')
      : L('마이크 소리가 들어오지 않아요. 화면을 새로고침한 뒤 다시 해 주세요.', 'No sound is coming from the microphone. Please reload this page and try again.');
    if (st.used) st.notice += L(' (다시하기 횟수는 그대로예요)', ' (This doesn\'t use up a try.)');
    screenQuestion();
    return;
  }
  st.phase = 'checking';
  screenQuestion();
  let azure;
  try {
    const att = await withTimeout(st.attP, 15000, 'ai_connect_timeout');
    azure = await withTimeout(att.finish(), 20000, 'ai_result_timeout');
  } catch (e) {
    console.error(e);
    return connectionTrouble(st, String(e?.message || '').startsWith('ai_') ? e.message : 'ai_connect', e);
  }
  st.att = null;
  window.__lastAzure = azure; // 디버그용 (콘솔에서 확인)
  if (S.q !== st) return;

  const tooQuiet = stats.voicedMs < 250;
  const ev = tooQuiet ? { technicalFailure: true, reason: 'too_quiet' } : evaluateQuestion(q, azure);
  S.attempts.push({
    q: q.id, try: ev.technicalFailure ? null : st.used + 1, tech: ev.technicalFailure, reason: ev.reason || null,
    score: ev.score ?? null, status: ev.status ?? null, heard: ev.heardWords?.join(' ') ?? null,
    slots: ev.slots ?? null, durationMs: Math.round(stats.durationMs), at: Date.now(),
    azureStatus: azure?.RecognitionStatus ?? null,
  });
  if (S.calib) {
    calibSave({
      sessionId: S.sessionId, nick: S.nick, round: S.round, q: q.id, try: ev.technicalFailure ? null : st.used + 1,
      tech: ev.technicalFailure, reason: ev.reason || null, heard: ev.heardWords?.join(' ') ?? null, status: ev.status ?? null,
      device: deviceInfo().device, azure,
    });
  }

  if (ev.technicalFailure) {
    st.techFails++;
    st.phase = st.used ? 'heard' : 'idle';
    st.notice = L('소리가 잘 들리지 않았어요. 조금 더 크게, 또박또박 다시 읽어 주세요.', 'We couldn\'t hear you well. Please read it again a little louder and clearer.');
    if (st.used) st.notice += L(' (다시하기 횟수는 그대로예요)', ' (This doesn\'t use up a try.)');
    screenQuestion();
    return;
  }
  st.used++;
  st.phase = 'heard';
  st.ev = ev;
  // 결과는 '마지막 시도' 기준. 앞선 시도는 '다시 해서 고친 단어'를 찾는 데 쓴다.
  (S.history[q.id] ||= []).push(ev);
  S.final[q.id] = { ...ev, try: st.used };
  if (st.used >= MAX_TRIES) st.notice = L('다시하기를 모두 사용했어요. 다음 문제로 넘어가 볼까요?', 'That was the last try. Let\'s move on to the next one.');
  screenQuestion();
}

function goQuestion(i) {
  S.qIndex = i;
  S.q = newQState();
  tk(S.sessionId, `q${QUESTIONS[i].id}`);
  screenQuestion();
}

// ── ④ 분석 중 → ⑤ 결과 ───────────────────────────────
function screenAnalyzing() {
  render(`
    <section class="screen center-screen">
      ${brand}
      <div class="pulse" aria-hidden="true"></div>
      <p class="lead">${L('내 발음 근육을 살펴보고 있어요…', 'Saving your recordings…')}</p>
    </section>`);
  S.summary = summarize(S.final);
  if (!S.calib) saveResult({
    sessionId: S.sessionId, demo: !!S.cfg.demo, consents: S.consents,
    total: S.summary.total, level: S.summary.level,
    areas: Object.fromEntries(S.summary.areas.map((a) => [a.key, a.status])),
    // 문항별 결과 = 마지막 시도 기준 (basis: 'last')
    best: Object.fromEntries(QUESTIONS.map((q) => [q.id, S.final[q.id] ? { score: S.final[q.id].score, status: S.final[q.id].status, try: S.final[q.id].try, basis: 'last' } : null])),
    attempts: S.attempts, durationMs: Date.now() - S.startedAt,
  });
  setTimeout(screenResult, 1400);
}

function speakerBtn(word) {
  return `<button class="say" data-act="say" data-word="${esc(audioKey(word))}" aria-label="${esc(plainWord(word))} 원어민 발음 듣기">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>
  </button>`;
}

function wordCard(w) {
  const said = plainWord(w.text);
  const heard = plainWord(w.heard);
  return `<li class="wcard ${w.mark}">
    <div class="wline">
      <span class="en said">${esc(said)}</span>
      ${w.mark === 'off' && heard !== said ? `<span class="arrow">→</span><span class="en got">${diffHtml(said, heard)}</span>` : ''}
      ${speakerBtn(w.text)}
    </div>
    ${w.cause ? `<p class="why">${esc(w.cause)}</p>` : ''}
  </li>`;
}

// 10문항 결과 한 줄씩 (마지막 시도 기준)
function allRowsHtml() {
  return QUESTIONS.map((q) => {
    const f = S.final[q.id];
    const words = f
      ? f.words.map((w) => `<span class="mini ${w.mark}">${MARK_ICON[w.mark]} ${w.mark === 'off' && plainWord(w.heard) !== plainWord(w.text) ? `${esc(plainWord(w.text))}→${diffHtml(plainWord(w.text), plainWord(w.heard))}` : esc(plainWord(w.text))}</span>`).join('')
      : `${esc(questionText(q))} <span class="dim">${L('(건너뜀)', '(skipped)')}</span>`;
    return `<li><span class="qn">Q${q.id}</span><span class="en">${words}</span></li>`;
  }).join('');
}

// 원어민 링크 결과: 감사 인사만 (단계·단어별 판정은 보여 주지 않음 — 원어민에게 '4단계'·✕는 곤란, 2026-11-18 사용자 결정)
function screenResultNative() {
  render(`
    <section class="screen result">
      ${brand}
      <div class="calib-box"><p><b>All done. Thank you so much, ${esc(S.nick)}!</b><br>Your recordings have been checked and saved. You can close this window now.</p></div>
      <p class="lead">Your voice helps us make sure the AI treats natural, native English fairly.</p>
    </section>`);
}

function screenResult() {
  if (S.native) return screenResultNative();
  const sm = S.summary;
  const lv = LEVELS[sm.level];
  const areaOrder = [...sm.areas].sort((a, b) => a.avg - b.avg).map((a) => a.key);
  const tip = pickTip(S.final, areaOrder);

  // 문항 결과(마지막 시도)를 단어 단위로 모은다
  const off = []; const near = []; const fixed = [];
  for (const q of QUESTIONS) {
    const f = S.final[q.id];
    if (!f) continue;
    f.words.forEach((w, i) => {
      if (w.mark === 'off') off.push({ ...w, area: q.area });
      else if (w.mark === 'near') near.push(w);
      else if ((S.history[q.id] || []).slice(0, -1).some((h) => h.words[i].mark !== 'good')) fixed.push(w);
    });
  }
  const groups = areaOrder.map((k) => ({ k, items: off.filter((w) => w.area === k) })).filter((g) => g.items.length);
  const skipped = QUESTIONS.filter((q) => !S.final[q.id]);

  const allRows = allRowsHtml();
  const surveyDone = SURVEY.questions.every((sq) => S.survey[sq.key]);

  render(`
    <section class="screen result">
      ${brand}
      ${S.calib ? (S.round === 1
        ? `<div class="calib-box"><p><b>1회차 끝! 고마워요.</b><br>이어서 2회차는 화면이 알려 주는 대로 <b>일부러 틀리게</b> 읽어 주세요. 3분이면 끝나요.</p>
           <button class="btn primary wide" data-act="calib-next">2회차 시작하기</button></div>`
        : `<div class="calib-box"><p><b>모두 끝났어요. 정말 고마워요!</b><br>창을 닫으셔도 돼요.</p></div>`) : ''}
      <p class="cap">내 발음 코어 강도는</p>
      <h1 class="level">${sm.level}단계 · ${esc(lv.ko)}</h1>
      <p class="level-en en">${esc(lv.en)}</p>
      <div class="dots" aria-label="5단계 중 ${sm.level}단계">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= sm.level ? 'on' : ''}"></i>`).join('')}</div>
      <p class="lead">${esc(lv.line)}</p>

      <h2 class="sec">다르게 들린 단어 <span class="count">${off.length}</span></h2>
      ${off.length ? `
        <p class="sub">왼쪽이 읽을 단어, 오른쪽이 AI에게 들린 소리예요. 🔊를 누르면 원어민 발음을 들을 수 있어요.</p>
        ${groups.map((g) => `
          <div class="agroup">
            <p class="aname">${esc(AREAS[g.k].name)} <span class="dim">· ${esc(AREAS[g.k].sounds)}</span></p>
            <p class="awhy">${esc(AREAS[g.k].why)}</p>
            <ul class="cards">${g.items.map(wordCard).join('')}</ul>
          </div>`).join('')}`
      : `<p class="none">✓ 다르게 들린 단어가 없어요.</p>`}

      ${near.length ? `
        <h2 class="sec">아깝게 놓친 단어 <span class="count">${near.length}</span></h2>
        <p class="sub">거의 맞았어요. 밑줄 친 소리만 조금 더 또렷하게 내면 돼요.</p>
        <ul class="cards">${near.map((w) => wordCard({ ...w, cause: null })).join('')}</ul>` : ''}

      ${fixed.length ? `
        <h2 class="sec">다시 해서 고친 단어 <span class="count">${fixed.length}</span></h2>
        <p class="sub">처음엔 다르게 들렸지만 다시 도전해서 고쳤어요. 근육이 반응하고 있다는 뜻이에요.</p>
        <p class="fixed en">${fixed.map((w) => `<span>✓ ${esc(plainWord(w.text))}</span>`).join('')}</p>` : ''}

      ${skipped.length ? `<p class="sub skipped">건너뛴 문항(${skipped.map((q) => `Q${q.id}`).join(', ')})은 결과에 포함되지 않았어요.</p>` : ''}

      <div class="tip">
        <p class="tip-area">오늘 바로 해볼 수 있는 1분 연습</p>
        <p class="tip-title">${esc(tip.title)}</p>
        <ol>${tip.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      </div>

      <div class="cta" ${S.calib ? 'hidden' : ''}>
        <p>이 근육을 제대로 훈련하고 싶다면</p>
        <button class="btn primary wide" data-act="class">발음 수업 알아보기 →</button>
        <p class="toast" id="toast" hidden></p>
      </div>

      <details class="all">
        <summary>10문항 전체 결과 보기</summary>
        <p class="sub">✓ 정확해요 · △ 거의 맞았어요 · ✕ 다르게 들렸어요 (마지막 시도 기준)</p>
        <ul class="plain">${allRows}</ul>
      </details>
      ${S.calib
        // 검증 모드: '다시 테스트하기'를 누르면 1회차부터 다시 시작돼 2회차를 놓친다 → 아래쪽에도 2회차 버튼만 둔다
        ? (S.round === 1 ? `<div class="actions"><button class="btn primary wide" data-act="calib-next">2회차 시작하기</button></div>` : '')
        : `<div class="actions"><button class="btn wide" data-act="retake">다시 테스트하기</button></div>`}
      <p class="disclaimer">AI 음성 분석을 바탕으로 한 자가진단이에요. 녹음 환경에 따라 달라질 수 있어요.${S.cfg.demo ? ' (지금은 체험 모드라 예시 결과예요.)' : ''}</p>

      ${S.surveyClosed || S.calib ? '' : `
      <div class="survey">
        <p class="sub">${esc(SURVEY.lead)}</p>
        ${SURVEY.questions.map((sq) => `
          <p class="sq">${esc(sq.title)}</p>
          <div class="chips">${sq.options.map((o) => `<button class="chip ${S.survey[sq.key] === o ? 'on' : ''}" data-act="survey" data-key="${sq.key}" data-val="${esc(o)}">${esc(o)}</button>`).join('')}</div>`).join('')}
        ${surveyDone ? `<p class="thanks">${esc(SURVEY.thanks)}</p>` : `<button class="link small" data-act="survey-skip">건너뛰기</button>`}
      </div>`}
    </section>`);
}

let player = null;
function playWord(key) {
  try {
    player?.pause();
    player = new Audio(`/audio/${key}.mp3`);
    player.play().catch(() => toast('소리를 재생하지 못했어요'));
  } catch { /* 재생 불가 브라우저 */ }
}

function toast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 2500);
}

// ── 이벤트 ──────────────────────────────────────────
app.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const act = el.dataset.act;
  const key = el.dataset.key;
  switch (act) {
    case 'open-external': tryOpenExternal(S.env); break;
    case 'copy-link':
      try { await navigator.clipboard.writeText(location.href); toast(L('링크를 복사했어요', 'Link copied')); } catch { toast(location.href); }
      break;
    case 'stay': tk(S.sessionId, 'inapp_stay'); screenIntro(); break;
    case 'detail': S.openDetail = S.openDetail === key ? null : key; screenIntro(); break;
    case 'start':
      tk(S.sessionId, 'consent', { consents: S.consents });
      preloadSdk();
      if (!micSupported()) return screenMic(true);
      return (await micAlreadyGranted()) ? grantMic() : screenMic();
    case 'mic': return grantMic();
    case 'mic-tap':
      unlockAudio(); // 아이폰: 누른 순간 바로 오디오를 켠다
      if (S.q.phase === 'idle') beginRecording();
      else if (S.q.phase === 'recording') stopRecording();
      break;
    case 'retry': unlockAudio(); beginRecording(); break;
    case 'skip':
      S.attempts.push({ q: QUESTIONS[S.qIndex].id, skipped: true, at: Date.now() });
      delete S.final[QUESTIONS[S.qIndex].id];
      // fallthrough
    case 'next':
      if (S.qIndex < QUESTIONS.length - 1) goQuestion(S.qIndex + 1);
      else { tk(S.sessionId, 'analyzing'); screenAnalyzing(); }
      break;
    case 'class':
      tk(S.sessionId, 'class_click', { level: S.summary?.level });
      if (CLASS_URL) location.href = CLASS_URL; else toast(CLASS_PENDING);
      break;
    case 'say': tk(S.sessionId, `listen_${el.dataset.word}`); playWord(el.dataset.word); break;
    case 'calib-next':
      S.round = 2; S.final = {}; S.history = {};
      goQuestion(0);
      break;
    case 'retake': tk(S.sessionId, 'retake'); location.href = location.pathname + location.search; break;
    case 'survey':
      S.survey[key] = el.dataset.val;
      saveSurvey(S.sessionId, S.survey);
      screenResultKeepScroll();
      break;
    case 'survey-skip': S.surveyClosed = true; tk(S.sessionId, 'survey_skip'); screenResultKeepScroll(); break;
  }
});

app.addEventListener('input', (e) => {
  if (e.target.dataset.act !== 'nick') return;
  S.nick = e.target.value.trim().slice(0, 20);
  const all = Object.values(S.consents).every(Boolean);
  const btn = app.querySelector('[data-act=start]');
  if (btn) btn.disabled = !(all && S.nick && !(S.cfg.turnstileSiteKey && !S.human));
});

app.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.act === 'consent-all') Object.keys(S.consents).forEach((k) => (S.consents[k] = el.checked));
  else if (el.dataset.act === 'consent') S.consents[el.dataset.key] = el.checked;
  else return;
  screenIntro();
});

function screenResultKeepScroll() {
  const y = window.scrollY;
  screenResult();
  window.scrollTo(0, y);
}

async function micAlreadyGranted() {
  try { return (await navigator.permissions.query({ name: 'microphone' })).state === 'granted'; } catch { return false; }
}

async function grantMic() {
  try {
    await requestMic();
    tk(S.sessionId, 'mic_granted');
    goQuestion(0);
  } catch (err) {
    tk(S.sessionId, 'mic_denied', { error: String(err?.name || err) });
    screenMic(true);
  }
}

// ── 시작 ────────────────────────────────────────────
(async function boot() {
  if (S.native) {
    document.documentElement.lang = 'en';
    document.title = 'Pronunciation Check · Coach Galaxy';
  }
  S.cfg = await loadConfig();
  const params = new URLSearchParams(location.search);
  const utm = Object.fromEntries(['utm_source', 'utm_medium', 'utm_campaign'].map((k) => [k, params.get(k)]).filter(([, v]) => v));
  tk(S.sessionId, 'intro', { utm, ...deviceInfo(), inApp: S.env.app, demo: !!S.cfg.demo, referrer: document.referrer || null });
  if (S.env.inApp) {
    let tried = false;
    try { tried = !!sessionStorage.getItem('triedExternal'); sessionStorage.setItem('triedExternal', '1'); } catch {}
    if (!tried) {
      if (tryOpenExternal(S.env)) setTimeout(screenInApp, 600);
      else screenInApp();
    } else screenInApp();
    return;
  }
  screenIntro();
})();
