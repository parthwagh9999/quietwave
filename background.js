// QuietWave — Offscreen Audio Orchestrator & Auto-Ducking
const DEFAULT_CHANNELS = { brown: 0.55, pink: 0.2, rain: 0.35, ocean: 0, drone: 0 };
const DEF = {
  playing: false,
  ducked: false,
  master: 0.7,
  autoDuck: true,
  sleepMin: 0,
  sleepEndAt: 0,
  channels: { ...DEFAULT_CHANNELS },
  customPreset: null
};

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function getCfg() {
  const { qwCfg } = await chrome.storage.local.get("qwCfg");
  const merged = {
    ...DEF,
    ...(qwCfg || {}),
    channels: { ...DEFAULT_CHANNELS, ...(qwCfg?.channels || {}) }
  };
  return merged;
}

async function ensureOffscreenReady() {
  const ctxs = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  if (!ctxs.length) {
    await chrome.offscreen.createDocument({
      url: "offscreen/offscreen.html",
      reasons: ["AUDIO_PLAYBACK"],
      justification: "Procedural ambient focus soundscape playback"
    });
  }
  for (let i = 0; i < 12; i++) {
    try {
      const pong = await chrome.runtime.sendMessage({ type: "QW_PING" });
      if (pong?.ok) return true;
    } catch {}
    await delay(40);
  }
  return false;
}

let syncQueue = Promise.resolve();
let closeTimer = null;

function syncAudio() {
  syncQueue = syncQueue.then(_syncAudio).catch(() => {});
  return syncQueue;
}

async function _syncAudio() {
  const cfg = await getCfg();
  if (!cfg.playing) {
    if (cfg.ducked) {
      cfg.ducked = false;
      await chrome.storage.local.set({ qwCfg: cfg });
    }
    await chrome.action.setBadgeText({ text: "" });
    try {
      const ctxs = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
      if (ctxs.length) {
        await chrome.runtime.sendMessage({ type: "QW_STOP" }).catch(() => {});
        clearTimeout(closeTimer);
        closeTimer = setTimeout(async () => {
          const cur = await getCfg();
          if (!cur.playing) chrome.offscreen.closeDocument().catch(() => {});
        }, 450);
      }
    } catch {}
    return;
  }

  clearTimeout(closeTimer);
  const ready = await ensureOffscreenReady();
  const rawAudible = await chrome.tabs.query({ audible: true });
  const audibleTabs = rawAudible.filter((t) => !t.mutedInfo?.muted);
  const isDucked = Boolean(cfg.autoDuck && audibleTabs.length > 0);
  if (cfg.ducked !== isDucked) {
    cfg.ducked = isDucked;
    await chrome.storage.local.set({ qwCfg: cfg });
  }

  const duckFactor = isDucked ? 0.15 : 1.0;
  await chrome.action.setBadgeText({ text: isDucked ? "DUCK" : "♪" });
  await chrome.action.setBadgeBackgroundColor({ color: isDucked ? "#F59E0B" : "#4F46E5" });

  const payload = { type: "QW_SYNC", master: cfg.master * duckFactor, channels: cfg.channels };
  if (ready) {
    const res = await chrome.runtime.sendMessage(payload).catch(() => null);
    if (!res?.ok) {
      await delay(80);
      await chrome.runtime.sendMessage(payload).catch(() => {});
    }
  }
}

async function resetPlaybackOnBoot() {
  const cfg = await getCfg();
  cfg.playing = false;
  cfg.ducked = false;
  cfg.sleepMin = 0;
  cfg.sleepEndAt = 0;
  await chrome.alarms.clear("qw_sleep");
  await chrome.storage.local.set({ qwCfg: cfg });
  await chrome.action.setBadgeText({ text: "" });
}

chrome.runtime.onInstalled.addListener(resetPlaybackOnBoot);
chrome.runtime.onStartup.addListener(resetPlaybackOnBoot);

chrome.tabs.onUpdated.addListener((_id, info) => {
  if ("audible" in info || "mutedInfo" in info) syncAudio();
});

chrome.tabs.onRemoved.addListener(() => {
  syncAudio();
});

chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== "qw_sleep") return;
  const cfg = await getCfg();
  cfg.playing = false;
  cfg.ducked = false;
  cfg.sleepMin = 0;
  cfg.sleepEndAt = 0;
  await chrome.storage.local.set({ qwCfg: cfg });
  await syncAudio();
});

chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
  if (msg.type === "QW_UPDATE") {
    (async () => {
      const cur = await getCfg();
      const patch = msg.patch || {};
      const next = {
        ...cur,
        ...patch,
        channels: patch.channels ? { ...cur.channels, ...patch.channels } : cur.channels
      };
      if ("sleepMin" in patch) {
        await chrome.alarms.clear("qw_sleep");
        if (next.sleepMin > 0) {
          next.sleepEndAt = Date.now() + next.sleepMin * 60000;
          chrome.alarms.create("qw_sleep", { when: next.sleepEndAt });
        } else {
          next.sleepEndAt = 0;
        }
      }
      if ("playing" in patch && !patch.playing) {
        await chrome.alarms.clear("qw_sleep");
        next.sleepMin = 0;
        next.sleepEndAt = 0;
      }
      await chrome.storage.local.set({ qwCfg: next });
      await syncAudio();
      const latest = await getCfg();
      sendResponse({ cfg: latest });
    })();
    return true;
  }
  return false;
});
