const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const wav = process.argv[2];
(async () => {
  const browser = await chromium.launch({
    proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' },
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`],
  });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'], ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  // 로컬 서버엔 Azure 키 변수가 없으므로, 프록시가 키를 넣어 주는 curl로 받은 실제 출입증을 넘겨준다
  await page.route('**/api/config', (r) => r.fulfill({ json: { demo: false, turnstileSiteKey: null } }));
  await page.route('**/api/token', (r) => {
    const token = execFileSync('curl', ['-s', '-X', 'POST', '-H', 'Ocp-Apim-Subscription-Key: proxy-injected', '-H', 'Content-Length: 0', 'https://koreacentral.api.cognitive.microsoft.com/sts/v1.0/issueToken']).toString();
    r.fulfill({ json: { token, region: 'koreacentral' } });
  });
  await page.goto('http://localhost:8787/');
  await page.click('[data-act=consent-all]');
  await page.click('[data-act=start]');
  await page.waitForSelector('.question');
  await page.waitForTimeout(500);
  await page.click('[data-act=mic-tap]');
  const t0 = Date.now();
  await page.waitForFunction(() => { const n = document.querySelector('[data-act=next]'); const t = document.querySelector('.notice'); return (n && !n.disabled) || t; }, null, { timeout: 30000 });
  console.log('elapsed', Date.now() - t0, 'ms');
  console.log('heard:', await page.textContent('.heard-text'), '| notice:', await page.$eval('.notice', (e) => e.textContent).catch(() => '-'));
  const az = await page.evaluate(() => window.__lastAzure); for (const w of az.NBest[0].Words) console.log(w.Word, w.PronunciationAssessment, (w.Phonemes||[]).map(p => p.Phoneme + ':' + p.PronunciationAssessment.AccuracyScore + ' ' + (p.PronunciationAssessment.NBestPhonemes||[]).slice(0,3).map(n=>n.Phoneme+n.Score).join(',')).join(' | '));
  await page.screenshot({ path: __dirname + '/shots/live-q1.png', scale: 'device' });
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
