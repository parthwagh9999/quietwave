const $ = (id) => document.getElementById(id);
const CHANNELS = ["brown", "pink", "rain", "ocean", "drone"];
const DEFAULT_CHANNELS = { brown: 0.55, pink: 0.2, rain: 0.35, ocean: 0, drone: 0 };
const PRESETS = {
  focus: { brown: 0.65, pink: 0.25, rain: 0.2, ocean: 0, drone: 0.1 },
  rainy: { brown: 0.2, pink: 0.15, rain: 0.7, ocean: 0, drone: 0 },
  ocean: { brown: 0.15, pink: 0.1, rain: 0, ocean: 0.75, drone: 0.1 }
};

let draggingSlider = false;
let lastCfg = null;
let toastTimer = null;

function toast(m) {
  const t = $("toast");
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 1600);
}

async function getCfg() {
  const { qwCfg } = await chrome.storage.local.get("qwCfg");
  return {
    playing: false,
    ducked: false,
    master: 0.7,
    autoDuck: true,
    sleepMin: 0,
    sleepEndAt: 0,
    channels: { ...DEFAULT_CHANNELS },
    customPreset: null,
    ...(qwCfg || {}),
    channels: { ...DEFAULT_CHANNELS, ...(qwCfg?.channels || {}) }
  };
}

let pushQueue = Promise.resolve();
function push(patch, skipSliderOverwrite = false) {
  pushQueue = pushQueue.then(async () => {
    const res = await chrome.runtime.sendMessage({ type: "QW_UPDATE", patch });
    if (res?.cfg) {
      lastCfg = res.cfg;
      applyUi(res.cfg, skipSliderOverwrite);
    }
  }).catch(() => {});
  return pushQueue;
}

function updateSleepCountdown(c = lastCfg) {
  if (!c) return;
  const active = c.playing && c.sleepEndAt && c.sleepEndAt > Date.now();
  $("sleepCountdown").style.display = active ? "inline-flex" : "none";
  $("cancelSleepBtn").style.display = active ? "inline-flex" : "none";
  if (active) {
    const sec = Math.max(0, Math.ceil((c.sleepEndAt - Date.now()) / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    $("sleepCountdown").textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
}

function applyUi(c, skipSliders = false) {
  lastCfg = c;
  $("playBtn").textContent = c.playing ? "Pause ■" : "Play ▶";
  $("duckPill").style.display = (c.playing && c.ducked) ? "inline-flex" : "none";
  $("duckToggle").checked = Boolean(c.autoDuck);
  $("sleepSel").value = String(c.sleepMin || 0);
  $("customPreBtn").style.display = c.customPreset ? "inline-flex" : "none";

  if (!skipSliders && !draggingSlider) {
    $("masterVol").value = c.master ?? 0.7;
    $("masterVal").textContent = `${Math.round((c.master ?? 0.7) * 100)}%`;
    for (const k of CHANNELS) {
      const val = c.channels[k] ?? 0;
      $(`ch_${k}`).value = val;
      $(`val_${k}`).textContent = `${Math.round(val * 100)}%`;
    }
  }
  updateSleepCountdown(c);
}

async function render() {
  const c = await getCfg();
  applyUi(c, false);
}

$("playBtn").addEventListener("click", async () => {
  const c = await getCfg();
  push({ playing: !c.playing });
});

$("duckToggle").addEventListener("change", (e) => push({ autoDuck: e.target.checked }));
$("sleepSel").addEventListener("change", (e) => push({ sleepMin: Number(e.target.value) }));
$("cancelSleepBtn").addEventListener("click", () => {
  push({ sleepMin: 0 });
  toast("Sleep timer cancelled");
});

const sliderIds = ["masterVol", ...CHANNELS.map((k) => `ch_${k}`)];
sliderIds.forEach((id) => {
  const el = $(id);
  el.addEventListener("pointerdown", () => { draggingSlider = true; });
  el.addEventListener("touchstart", () => { draggingSlider = true; }, { passive: true });
  el.addEventListener("change", () => { draggingSlider = false; });
});
window.addEventListener("pointerup", () => { draggingSlider = false; });
window.addEventListener("touchend", () => { draggingSlider = false; });

let sliderSendTimer = null;
$("masterVol").addEventListener("input", (e) => {
  const val = Number(e.target.value);
  $("masterVal").textContent = `${Math.round(val * 100)}%`;
  clearTimeout(sliderSendTimer);
  sliderSendTimer = setTimeout(() => push({ master: val }, true), 40);
});

for (const k of CHANNELS) {
  $(`ch_${k}`).addEventListener("input", (e) => {
    const val = Number(e.target.value);
    $(`val_${k}`).textContent = `${Math.round(val * 100)}%`;
    clearTimeout(sliderSendTimer);
    sliderSendTimer = setTimeout(async () => {
      const cur = await getCfg();
      push({ channels: { ...cur.channels, [k]: val } }, true);
    }, 40);
  });
}

document.querySelectorAll("[data-pre]").forEach((b) => {
  b.addEventListener("click", () => {
    push({ playing: true, channels: PRESETS[b.dataset.pre] });
    toast(`${b.textContent} mix active`);
  });
});

$("saveCustomBtn").addEventListener("click", async () => {
  const cur = await getCfg();
  await push({ customPreset: { ...cur.channels } });
  toast("Saved current mix as 'My Mix'");
});

$("customPreBtn").addEventListener("click", async () => {
  const cur = await getCfg();
  if (!cur.customPreset) return;
  await push({ playing: true, channels: { ...cur.customPreset } });
  toast("My Mix active");
});

$("resetZeroBtn").addEventListener("click", async () => {
  await push({ channels: { brown: 0, pink: 0, rain: 0, ocean: 0, drone: 0 } });
  toast("Mixer zeroed");
});

$("restoreDefBtn").addEventListener("click", async () => {
  await push({ master: 0.7, autoDuck: true, channels: { ...DEFAULT_CHANNELS } });
  toast("Default mix restored");
});

chrome.storage.onChanged.addListener((ch, area) => {
  if (area === "local" && ch.qwCfg?.newValue) {
    applyUi(ch.qwCfg.newValue, draggingSlider);
  }
});

setInterval(() => updateSleepCountdown(), 1000);
render();
