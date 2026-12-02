// Cloudflare Worker: 화면 파일 제공 + 작은 서버 (기획안 10장)
//   GET  /api/config    체험 모드 여부, Turnstile 사이트 키
//   POST /api/verify    Turnstile 확인 → 30분짜리 통행증(pass) 발급
//   POST /api/token     Azure 음성 10분 임시 출입증 발급 (비밀 키는 서버에만)
//   POST /api/progress  진행 단계 기록
//   POST /api/result    결과·모든 시도 저장
//   POST /api/survey    선택 설문 저장
//   POST /api/calib     검증 모드 시도 1건 저장 (Azure 분석 JSON 포함, grp: native = 원어민 링크)
//   GET  /api/calib-export  검증 기록 내보내기 (헤더 x-calib-key = 비밀값 CALIB_KEY 일 때만)

import SCHEMA from '../migrations/0001_init.sql';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const ID_RE = /^[0-9a-f-]{16,40}$/i;
const PASS_TTL = 30 * 60 * 1000;
const str = (v, n = 120) => (v == null ? null : String(v).slice(0, n));

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      const route = `${request.method} ${url.pathname}`;
      switch (route) {
        case 'GET /api/config':
          return json({ demo: !env.AZURE_SPEECH_KEY, turnstileSiteKey: env.TURNSTILE_SECRET ? env.TURNSTILE_SITE_KEY || null : null });
        case 'POST /api/verify': return verify(request, env);
        case 'POST /api/token': return token(request, env);
        case 'POST /api/progress': return progress(request, env);
        case 'POST /api/result': return result(request, env);
        case 'POST /api/survey': return survey(request, env);
        case 'POST /api/calib': return calib(request, env);
        case 'GET /api/calib-export': return calibExport(request, env, url);
        default: return json({ error: 'not_found' }, 404);
      }
    } catch (e) {
      if (e instanceof SyntaxError || ['too_large', 'bad_session'].includes(e.message)) return json({ error: 'bad_request' }, 400);
      console.error(e);
      return json({ error: 'server_error' }, 500);
    }
  },
};

// ── 봇 방지 ────────────────────────────────────────
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/[+/=]/g, '');
}

async function passOk(request, env) {
  if (!env.TURNSTILE_SECRET) return true; // 봇 확인을 아직 설정하지 않음
  const pass = request.headers.get('x-pass') || '';
  const [exp, sig] = pass.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return sig === (await hmac(env.TURNSTILE_SECRET, exp));
}

async function verify(request, env) {
  if (!env.TURNSTILE_SECRET) return json({ pass: null });
  const { turnstileToken } = await request.json();
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET);
  form.append('response', String(turnstileToken || ''));
  form.append('remoteip', request.headers.get('cf-connecting-ip') || '');
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  const out = await r.json();
  if (!out.success) return json({ error: 'turnstile_failed' }, 403);
  const exp = String(Date.now() + PASS_TTL);
  return json({ pass: `${exp}.${await hmac(env.TURNSTILE_SECRET, exp)}` });
}

// ── Azure 임시 출입증 ───────────────────────────────
async function token(request, env) {
  if (!env.AZURE_SPEECH_KEY) return json({ error: 'demo_mode' }, 503);
  if (!(await passOk(request, env))) return json({ error: 'forbidden' }, 403);
  const region = env.AZURE_SPEECH_REGION || 'koreacentral';
  const r = await fetch(`https://${region}.api.cognitive.microsoft.com/sts/v1.0/issueToken`, {
    method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': env.AZURE_SPEECH_KEY, 'content-length': '0' },
  });
  if (!r.ok) return json({ error: 'azure_' + r.status }, 502);
  return json({ token: await r.text(), region });
}

// ── 데이터 저장 (D1이 연결돼 있지 않으면 조용히 넘어감) ────
// 표가 없으면 만든다 (CREATE ... IF NOT EXISTS 라서 여러 번 실행해도 안전). Worker 인스턴스마다 한 번만.
let schemaReady = null;
function ensureSchema(db) {
  schemaReady ||= db.batch(
    SCHEMA.replace(/--.*$/gm, '').split(';').map((q) => q.trim()).filter(Boolean).map((q) => db.prepare(q)),
  ).catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

async function body(request) {
  const text = await request.text();
  if (text.length > 200_000) throw new Error('too_large');
  const b = JSON.parse(text || '{}');
  if (!ID_RE.test(b.sessionId || '')) throw new Error('bad_session');
  return b;
}

async function progress(request, env) {
  const b = await body(request);
  if (!env.DB) return json({ ok: true, stored: false });
  await ensureSchema(env.DB);
  const now = Date.now();
  const step = str(b.step, 40);
  const stmts = [env.DB.prepare('INSERT INTO steps (session_id, step, at) VALUES (?, ?, ?)').bind(b.sessionId, step, now)];
  if (step === 'intro') {
    stmts.push(env.DB.prepare(
      `INSERT OR IGNORE INTO sessions (id, created_at, updated_at, last_step, utm_source, utm_medium, utm_campaign, referrer, device, browser, in_app, demo)
       VALUES (?, ?, ?, 'intro', ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(b.sessionId, now, now, str(b.utm?.utm_source), str(b.utm?.utm_medium), str(b.utm?.utm_campaign),
      str(b.referrer, 300), str(b.device, 20), str(b.browser, 20), str(b.inApp, 20), b.demo ? 1 : 0));
  } else if (!step.startsWith('listen') && !step.startsWith('error')) { // 발음 듣기·오류는 기록만 하고 진행 단계는 바꾸지 않음
    let extra = '';
    const args = [step, now];
    if (step === 'consent') { extra = ', consents = ?'; args.push(JSON.stringify(b.consents || {})); }
    if (step === 'class_click') extra = ', class_clicked = 1';
    stmts.push(env.DB.prepare(`UPDATE sessions SET last_step = ?, updated_at = ?${extra} WHERE id = ?`).bind(...args, b.sessionId));
  }
  await env.DB.batch(stmts);
  return json({ ok: true });
}

async function result(request, env) {
  if (!(await passOk(request, env))) return json({ error: 'forbidden' }, 403);
  const b = await body(request);
  if (!env.DB) return json({ ok: true, stored: false });
  await ensureSchema(env.DB);
  const now = Date.now();
  const attempts = Array.isArray(b.attempts) ? b.attempts.slice(0, 200) : [];
  const stmts = [
    env.DB.prepare(
      `INSERT INTO sessions (id, created_at, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING`,
    ).bind(b.sessionId, now, now),
    env.DB.prepare(
      `UPDATE sessions SET completed_at = ?, updated_at = ?, last_step = 'result', total = ?, level = ?, areas = ?, best = ?,
       duration_ms = ?, consents = COALESCE(consents, ?), demo = ? WHERE id = ?`,
    ).bind(now, now, Number(b.total) || 0, Number(b.level) || 0, JSON.stringify(b.areas || {}), JSON.stringify(b.best || {}),
      Number(b.durationMs) || null, JSON.stringify(b.consents || {}), b.demo ? 1 : 0, b.sessionId),
    ...attempts.map((a) => env.DB.prepare(
      `INSERT INTO attempts (session_id, question, try_no, technical_failure, skipped, reason, score, status, heard, slots, duration_ms, azure_status, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(b.sessionId, Number(a.q) || 0, a.try ?? null, a.tech ? 1 : 0, a.skipped ? 1 : 0, str(a.reason, 40),
      a.score ?? null, str(a.status, 10), str(a.heard, 200), a.slots ? JSON.stringify(a.slots).slice(0, 4000) : null,
      a.durationMs ?? null, str(a.azureStatus, 20), a.at ?? now)),
  ];
  await env.DB.batch(stmts);
  return json({ ok: true });
}

const AGE = ['10대', '20대', '30대', '40대', '50대 이상'];
const PURPOSE = ['업무·회의', '여행', '시험·면접', '유학·이민', '취미·자기계발'];

async function survey(request, env) {
  const b = await body(request);
  if (!env.DB) return json({ ok: true, stored: false });
  await ensureSchema(env.DB);
  const age = AGE.includes(b.age_band) ? b.age_band : null;
  const purpose = PURPOSE.includes(b.purpose) ? b.purpose : null;
  await env.DB.prepare(
    'UPDATE sessions SET age_band = COALESCE(?, age_band), purpose = COALESCE(?, purpose), updated_at = ? WHERE id = ?',
  ).bind(age, purpose, Date.now(), b.sessionId).run();
  return json({ ok: true });
}

// ── 검증 모드 (채점 기준 조정용) ──────────────────────
// 이미 만들어진 표에 grp 칸이 없으면 추가한다 (이미 있으면 오류가 나므로 무시). Worker 인스턴스마다 한 번만.
let grpReady = null;
function ensureGrp(db) {
  grpReady ||= db.prepare('ALTER TABLE calib_attempts ADD COLUMN grp TEXT').run().catch(() => {});
  return grpReady;
}
const GROUPS = ['native', 'kor'];

async function calib(request, env) {
  if (!(await passOk(request, env))) return json({ error: 'forbidden' }, 403);
  const b = await body(request);
  if (!env.DB) return json({ ok: true, stored: false });
  await ensureSchema(env.DB);
  await ensureGrp(env.DB);
  await env.DB.prepare(
    `INSERT INTO calib_attempts (session_id, nick, round, question, try_no, tech, reason, heard, status, device, azure, at, grp)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(b.sessionId, str(b.nick, 30), Number(b.round) || 1, Number(b.q) || 0, b.try ?? null, b.tech ? 1 : 0, str(b.reason, 40),
    str(b.heard, 200), str(b.status, 10), str(b.device, 20), b.azure ? JSON.stringify(b.azure).slice(0, 150_000) : null, Date.now(),
    GROUPS.includes(b.grp) ? b.grp : 'kor').run();
  return json({ ok: true });
}

async function calibExport(request, env, url) {
  const key = (request.headers.get('x-calib-key') || '').trim();
  // 값은 절대 돌려주지 않고, 무엇이 문제인지만 알려 준다 (설정 확인용)
  if (!env.CALIB_KEY) return json({ error: 'not_configured' }, 404);
  if (!key) return json({ error: 'no_key' }, 401);
  if (key !== String(env.CALIB_KEY).trim()) return json({ error: 'key_mismatch' }, 401);
  if (!env.DB) return json({ rows: [] });
  await ensureSchema(env.DB);
  await ensureGrp(env.DB);
  const after = Number(url.searchParams.get('after')) || 0;
  const { results } = await env.DB.prepare('SELECT * FROM calib_attempts WHERE id > ? ORDER BY id LIMIT 200').bind(after).all();
  return json({ rows: results });
}
