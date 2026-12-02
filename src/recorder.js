// 마이크 녹음: 음량 표시 + 16kHz 16bit PCM 조각을 만들어 Azure로 흘려보낸다.
let stream = null;
let ctx = null;

export async function requestMic() {
  if (stream && stream.active) return stream;
  stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  });
  return stream;
}

export function micSupported() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext));
}

// 아이폰(사파리)은 버튼을 누른 그 순간에 오디오를 켜야 한다. 누르자마자(기다림 없이) 호출할 것.
export function unlockAudio() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch { /* 오디오 미지원 */ }
}

function downsample(buf, from, to = 16000) {
  const ratio = from / to;
  const out = new Int16Array(Math.floor(buf.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(buf.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += buf[j];
    const v = Math.max(-1, Math.min(1, sum / Math.max(1, end - start)));
    out[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  return out;
}

// 녹음 시작. onChunk(ArrayBuffer), onLevel(0~1).
// 말이 끝나고 silenceMs 동안 조용하면 또는 maxMs가 지나면 자동으로 멈춘다.
// onNoAudio: 녹음을 시작했는데 마이크 소리 조각이 하나도 안 들어올 때 (오디오가 꺼져 있거나 다른 앱이 마이크를 쓰는 중)
export async function startRecording({ onChunk, onLevel, onAutoStop, onNoAudio, maxMs = 8000, silenceMs = 1600 }) {
  const s = await requestMic();
  ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
  // resume()이 끝나지 않는 브라우저가 있어 1.5초까지만 기다린다 (그래도 꺼져 있으면 '소리가 안 들림'으로 처리됨)
  if (ctx.state === 'suspended') await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
  const src = ctx.createMediaStreamSource(s);
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  const startedAt = performance.now();
  let lastVoice = 0;
  let voicedMs = 0;
  let peak = 0;
  let frames = 0;
  let stopped = false;

  proc.onaudioprocess = (e) => {
    if (stopped) return;
    frames++;
    const data = e.inputBuffer.getChannelData(0);
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    const rms = Math.sqrt(sum / data.length);
    const level = Math.min(1, rms * 8);
    peak = Math.max(peak, rms);
    onLevel?.(level);
    const now = performance.now();
    const chunkMs = (data.length / ctx.sampleRate) * 1000;
    if (rms > 0.02) { lastVoice = now; voicedMs += chunkMs; }
    onChunk?.(downsample(data, ctx.sampleRate).buffer);
    const elapsed = now - startedAt;
    if (elapsed > maxMs || (voicedMs > 300 && now - lastVoice > silenceMs)) onAutoStop?.();
  };
  src.connect(proc);
  proc.connect(ctx.destination);
  // 최대 시간은 소리 조각과 상관없이 타이머로도 지킨다 (소리가 안 들어와도 멈추도록)
  const maxTimer = setTimeout(() => { if (!stopped) onAutoStop?.(); }, maxMs + 300);
  // 1.2초 안에 소리 조각이 없으면 오디오를 한 번 더 깨우고, 2.5초에도 없으면 알린다
  const wake = setTimeout(() => { if (!frames && ctx.state !== 'running') ctx.resume().catch(() => {}); }, 1200);
  const watchdog = setTimeout(() => { if (!stopped && !frames) onNoAudio?.(); }, 2500);

  return {
    stop() {
      if (stopped) return stats();
      stopped = true;
      clearTimeout(maxTimer); clearTimeout(wake); clearTimeout(watchdog);
      try { proc.disconnect(); src.disconnect(); } catch {}
      onLevel?.(0);
      return stats();
    },
  };
  function stats() {
    return { durationMs: performance.now() - startedAt, voicedMs, peak, frames, ctxState: ctx.state };
  }
}
