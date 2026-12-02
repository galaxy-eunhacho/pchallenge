// 우리 서버(Cloudflare Worker)와 주고받는 부분.
// 서버가 없거나(로컬 화면 개발) Azure 키가 없으면 자동으로 '체험 모드'가 된다.

let config = null;
let tokenCache = null;
let pass = null; // 봇 확인(Turnstile) 통과 후 서버가 주는 30분짜리 통행증

export async function loadConfig() {
  if (config) return config;
  const forceDemo = new URLSearchParams(location.search).has('demo');
  try {
    const r = await fetch('/api/config');
    if (!r.ok) throw new Error(String(r.status));
    config = await r.json();
  } catch {
    config = { demo: true, offline: true, turnstileSiteKey: null };
  }
  if (forceDemo) config.demo = true;
  return config;
}

export async function verifyHuman(turnstileToken) {
  const r = await fetch('/api/verify', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ turnstileToken }),
  });
  if (!r.ok) throw new Error('verify_failed');
  pass = (await r.json()).pass;
}

export async function getSpeechToken(force = false) {
  if (!force && tokenCache && tokenCache.exp > Date.now()) return tokenCache;
  const r = await fetch('/api/token', { method: 'POST', headers: pass ? { 'x-pass': pass } : {} });
  if (!r.ok) throw new Error('token_' + r.status);
  const j = await r.json();
  tokenCache = { token: j.token, region: j.region, exp: Date.now() + 8 * 60 * 1000 };
  return tokenCache;
}

// 저장은 실패해도 화면 진행을 막지 않는다.
function send(path, body) {
  if (config?.offline) return Promise.resolve();
  return fetch(path, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(pass ? { 'x-pass': pass } : {}) },
    body: JSON.stringify(body), keepalive: true,
  }).catch(() => {});
}

export const track = (sessionId, step, extra = {}) => send('/api/progress', { sessionId, step, ...extra });
export const saveResult = (payload) => send('/api/result', payload);
export const saveSurvey = (sessionId, answers) => send('/api/survey', { sessionId, ...answers });
export const saveCalib = (payload) => send('/api/calib', payload);
