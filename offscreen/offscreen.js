// QuietWave — Procedural Web Audio Synthesizer (Zero MP3s, Crossfaded Seamless Loops)
let ctx = null;
let masterGain = null;
let channelGains = {};

function makeCrossfadedNoiseBuffer(audioCtx, type) {
  const sr = audioCtx.sampleRate;
  const durationSec = 5;
  const xfade = Math.floor(sr * 0.35);
  const len = sr * durationSec;
  const rawLen = len + xfade;
  const raw = new Float32Array(rawLen);

  let last = 0;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

  for (let i = 0; i < rawLen; i++) {
    const white = Math.random() * 2 - 1;
    if (type === "brown") {
      last = (last + 0.02 * white) / 1.02;
      raw[i] = last * 3.4;
    } else if (type === "pink") {
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
      b6 = white * 0.115926;
    } else {
      raw[i] = white * 0.4;
    }
  }

  // Equal-power crossfade tail into head so loop boundary is seamless
  const buf = audioCtx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    if (i < xfade) {
      const t = i / xfade;
      const wIn = Math.sin(t * Math.PI * 0.5);
      const wOut = Math.cos(t * Math.PI * 0.5);
      data[i] = raw[i] * wIn + raw[len + i] * wOut;
    } else {
      data[i] = raw[i];
    }
  }
  return buf;
}

function initGraph() {
  if (ctx) return;
  ctx = new AudioContext();
  masterGain = ctx.createGain();
  masterGain.gain.value = 0.0001;
  masterGain.connect(ctx.destination);

  // Brown Noise
  const bSrc = ctx.createBufferSource();
  bSrc.buffer = makeCrossfadedNoiseBuffer(ctx, "brown");
  bSrc.loop = true;
  const bFilt = ctx.createBiquadFilter();
  bFilt.type = "lowpass";
  bFilt.frequency.value = 420;
  const bGain = ctx.createGain();
  bGain.gain.value = 0;
  bSrc.connect(bFilt).connect(bGain).connect(masterGain);
  bSrc.start();
  channelGains.brown = bGain;

  // Pink Noise
  const pSrc = ctx.createBufferSource();
  pSrc.buffer = makeCrossfadedNoiseBuffer(ctx, "pink");
  pSrc.loop = true;
  const pFilt = ctx.createBiquadFilter();
  pFilt.type = "lowpass";
  pFilt.frequency.value = 2600;
  const pGain = ctx.createGain();
  pGain.gain.value = 0;
  pSrc.connect(pFilt).connect(pGain).connect(masterGain);
  pSrc.start();
  channelGains.pink = pGain;

  // Soft Rain (bandpassed noise)
  const rSrc = ctx.createBufferSource();
  rSrc.buffer = makeCrossfadedNoiseBuffer(ctx, "white");
  rSrc.loop = true;
  const rFilt = ctx.createBiquadFilter();
  rFilt.type = "bandpass";
  rFilt.frequency.value = 1100;
  rFilt.Q.value = 0.6;
  const rGain = ctx.createGain();
  rGain.gain.value = 0;
  rSrc.connect(rFilt).connect(rGain).connect(masterGain);
  rSrc.start();
  channelGains.rain = rGain;

  // Ocean Surf (LFO-modulated lowpass noise)
  const oSrc = ctx.createBufferSource();
  oSrc.buffer = makeCrossfadedNoiseBuffer(ctx, "brown");
  oSrc.loop = true;
  const oFilt = ctx.createBiquadFilter();
  oFilt.type = "lowpass";
  oFilt.frequency.value = 480;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.11;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 240;
  lfo.connect(lfoGain).connect(oFilt.frequency);
  lfo.start();
  const oGain = ctx.createGain();
  oGain.gain.value = 0;
  oSrc.connect(oFilt).connect(oGain).connect(masterGain);
  oSrc.start();
  channelGains.ocean = oGain;

  // Warm Harmonic Ambient Pad (soft-filtered root + fifth + octave)
  const padFilt = ctx.createBiquadFilter();
  padFilt.type = "lowpass";
  padFilt.frequency.value = 340;
  const dGain = ctx.createGain();
  dGain.gain.value = 0;
  padFilt.connect(dGain).connect(masterGain);

  [
    { freq: 110, type: "sine", amp: 0.42 },
    { freq: 164.81, type: "sine", amp: 0.24 },
    { freq: 220, type: "triangle", amp: 0.12 }
  ].forEach((voice) => {
    const osc = ctx.createOscillator();
    const vg = ctx.createGain();
    osc.type = voice.type;
    osc.frequency.value = voice.freq;
    vg.gain.value = voice.amp;
    osc.connect(vg).connect(padFilt);
    osc.start();
  });
  channelGains.drone = dGain;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "QW_PING") {
    sendResponse({ ok: true });
    return false;
  }
  if (msg.type === "QW_SYNC") {
    (async () => {
      initGraph();
      if (ctx.state === "suspended") await ctx.resume();
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      masterGain.gain.linearRampToValueAtTime(Math.max(0.001, msg.master || 0.5), now + 0.25);
      for (const [k, g] of Object.entries(channelGains)) {
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(g.gain.value, now);
        g.gain.linearRampToValueAtTime(Number(msg.channels?.[k] || 0), now + 0.25);
      }
      sendResponse({ ok: true });
    })();
    return true;
  }
  if (msg.type === "QW_STOP") {
    (async () => {
      if (ctx && masterGain) {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(masterGain.gain.value, now);
        masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.22);
        await new Promise((r) => setTimeout(r, 250));
        if (ctx.state === "running") await ctx.suspend().catch(() => {});
      }
      sendResponse({ ok: true });
    })();
    return true;
  }
  return false;
});
