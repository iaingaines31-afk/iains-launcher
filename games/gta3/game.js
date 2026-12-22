/*
 * Browser runtime files supplied by WASM Arcade and reused with permission.
 * Independent fan-made project; not affiliated with WASM Arcade or Rockstar Games.
 * See games/gta3/README.md for attribution and third-party rights information.
 */
(function () {
'use strict';

const BUILD_VERSION = 139;
const DEFAULTS_RESET_VERSION = 91;
const ASSET_CACHE_NAME = 'gta3-assets';
const PRELOAD_CONCURRENCY = 16;
const ASSET_PREFIX = 'gta3-assets/local';
/* Resolve the repository base automatically: / on local hosting, /iains-launcher/ on GitHub Pages. */
const scriptRoot = document.currentScript?.src
  ? new URL("../../", document.currentScript.src)
  : new URL("../../", window.location.href);
const DEPLOYMENT_PREFIX = scriptRoot.pathname.endsWith("/")
  ? scriptRoot.pathname
  : scriptRoot.pathname + "/";
/* Assets live in public/gta3-assets/local — served from the site root. */
const ASSET_BASE = new URL(`${DEPLOYMENT_PREFIX}${ASSET_PREFIX}/`, window.location.origin).href;
const ASSET_BASES_WORKING = [ASSET_BASE];
/* IDBFS mount for save slots (name = mount point for Emscripten IDBFS). */
const USERFILES_MOUNT = `/${ASSET_PREFIX}/userfiles`;

/**
 * Stamp a loader URL with the page's build version.
 *
 * The files under /games/ were once served `immutable`, and a browser holding
 * such an entry will not revalidate it no matter what the server now says.
 * A versioned URL is what lets a corrected loader — or a rebuilt re3.wasm —
 * reach those caches. The chunk packages under /gta3sky/ stay unversioned so
 * the multi-hundred-megabyte download is not re-fetched on every loader edit.
 */
const vq = (url) => {
  const raw = String(url);
  const resolved = raw.startsWith(DEPLOYMENT_PREFIX)
    ? raw
    : DEPLOYMENT_PREFIX + raw.replace(/^\\/+/, '');
  const v = window.__gameAssetVersion;
  if (!v) return resolved;
  return resolved + (resolved.indexOf('?') === -1 ? '?' : '&') + 'v=' + v;
};

const isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const isTouch = isMobile && (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

const RE3_WASM_URL = vq('/games/gta3/re3.wasm');
const PRELOAD_URL = vq('/games/gta3/preload_files.list');

/* Every audio stem on disk is exclusively .mp3 OR .wav (never both).
 * Requesting the wrong extension floods the console with 404s. */
const AUDIO_MP3_STEMS = new Set((
  'bet c1_tex d1_stog d2_kk d3_ado d4_gta d4_gta2 d5_es d6_sts d7_mld ' +
  'el_ph1 el_ph2 el_ph3 el_ph4 end hd_ph1 hd_ph2 hd_ph3 hd_ph4 hd_ph5 ' +
  'j0_dm2 j1_lfl j2_kcl j3_vh j4_eth j5_dst j6_tbj jb k1_kbo k2_gis k3_ds ' +
  'k4_shi k4_shi2 k5_sd l1_lg l2_dsb l3_dm l4_pap l5_tfb mt_ph1 mt_ph2 ' +
  'mt_ph3 mt_ph4 r0_pdr2 r1_sw r2_ap r3_ed r4_gf r5_pb r6_mm s0_mas s1_pf ' +
  's2_ctg s2_ctg2 s3_rtc s4_bdba s4_bdbb s4_bdbd s5_lrq s5_lrqb s5_lrqc ' +
  't1_tol t2_tpu t3_mas t4_tat t5_bf yd_ph1 yd_ph2 yd_ph3 yd_ph4'
).split(/\s+/));

function resolveAudioRel(rel) {
  const r = normalizeAssetRel(rel);
  /* Per-sample SFX stay as requested (.mp3 under sfx.raw/). */
  if (r.includes('/sfx') || r.startsWith('sfx')) return r;
  const m = r.match(/^audio\/([^/]+)\.(wav|mp3)$/i);
  if (!m) return r;
  const stem = m[1].toLowerCase();
  const want = AUDIO_MP3_STEMS.has(stem) ? 'mp3' : 'wav';
  return `audio/${stem}.${want}`;
}

function isWrongAudioFormat(rel) {
  const r = normalizeAssetRel(rel);
  if (r.includes('/sfx') || r.startsWith('sfx')) return false;
  const m = r.match(/^audio\/([^/]+)\.(wav|mp3)$/i);
  if (!m) return false;
  return resolveAudioRel(r) !== r;
}

const statusEl = document.getElementById('status');
const progressEl = document.getElementById('progress');
const tapHintEl = document.getElementById('tap-hint');
const canvas = document.getElementById('canvas');

const defaultRe3Ini = `[VideoMode]
Width=1280
Height=720
Depth=32
Subsystem=0
Windowed=1

[Controller]
HeadBob1stPerson=0
HorizantalMouseSens=0.002500
InvertMouseVertically=1
DisableMouseSteering=1
Vibration=0
Method=0
InvertPad=0

[Audio]
SfxVolume=64
MusicVolume=64
MP3BoostVolume=0
Radio=0
SpeakerType=0
Provider=0
DynamicAcoustics=0

[Display]
Brightness=256
DrawDistance=1.200000
Subtitles=1
ShowHud=1
RadarMode=0
ShowLegends=0
PedDensity=1.000000
CarDensity=1.000000
CutsceneBorders=1

[Graphics]
AspectRatio=0
VSync=1
Trails=1
FrameLimiter=0
MultiSampling=0

[General]
SkinFile=$$""
Language=0
DrawVersionText=0
NoMovies=1
[Bindings]
VEHICLE_HORN=kbd:H
`;

function sanitizeRe3Ini(ini) {
  /* The stock binding put the horn on Shift (collides with sprint, leaves the
   * horn stuck on in a car). Migrate stored and default inis alike. */
  if (/^VEHICLE_HORN=.*$/im.test(ini)) {
    ini = ini.replace(/^VEHICLE_HORN=.*$/im, 'VEHICLE_HORN=kbd:H');
  } else if (!/^VEHICLE_HORN=/im.test(ini)) {
    ini += '\n[Bindings]\nVEHICLE_HORN=kbd:H\n';
  }
  // Guard against a saved mute from earlier broken sessions.
  let out = ini || defaultRe3Ini;
  out = out.replace(/SfxVolume=\d+/i, 'SfxVolume=64');
  out = out.replace(/MusicVolume=\d+/i, 'MusicVolume=64');
  if (!/SfxVolume=/i.test(out)) out += '\nSfxVolume=64\n';
  if (!/MusicVolume=/i.test(out)) out += '\nMusicVolume=64\n';
  return out;
}

/** A localStorage value, or null when nothing is stored or the browser blocks site data (reading `localStorage` then
 * throws, and at the top of this script that stopped the whole loader: Play said "GTA III startup hook not found"). */
function readLocal(key) {
  try {
    return localStorage.getItem(key);
  } catch (_) {
    return null;
  }
}
let re3Ini = sanitizeRe3Ini(readLocal('regta3dos.re3.ini') || defaultRe3Ini);

/* Language codes */
const LANGUAGE_CODES = {
  en: 0, american: 0, english: 0,
  fr: 1, french: 1,
  de: 2, german: 2,
  it: 3, italian: 3,
  es: 4, spanish: 4,
};

function isBootDeferredAsset(rel) {
  const r = normalizeAssetRel(rel);
  /* sfxbank.raw must NEVER be delivered: without it, sampman enables per-sample MP3 mode */
  if (r.includes('sfxbank')) return true;
  /* Per-file CdStream fetches models on demand (.dff); .txd/.col/.dir/.ide/.dat stay in boot set */
  if ((r.includes('gta3.img') || r.includes('cuts.img')) && !/\.(txd|col|dir|ide|dat)$/i.test(r)) {
    return true;
  }
  /* Audio: only preload critical intro stems; defer bulk mp3/wav and loose sfx.raw */
  if (r.startsWith('audio/')) {
    if (/\b(bet|jb|end)\./i.test(r)) return false;
    if (r.includes('sfx.raw') || /\.(wav|mp3)$/i.test(r)) return true;
  }
  return false;
}

const languageOverride = (() => {
  try {
    const raw = (new URLSearchParams(location.search).get('lang') || '').trim().toLowerCase();
    if (!raw) return null;
    if (raw in LANGUAGE_CODES) return LANGUAGE_CODES[raw];
    const num = parseInt(raw, 10);
    if (Number.isInteger(num) && num >= 0 && num <= 7) return num;
    console.warn('[regta3] unknown lang query param:', raw);
    return null;
  } catch (_) {
    return null;
  }
})();

function applyLanguageOverride(ini) {
  // Default to English (0); ?lang= still overrides.
  const lang = languageOverride === null ? 0 : languageOverride;
  const line = 'Language=' + lang;
  if (/Language=\d+/i.test(ini)) return ini.replace(/Language=\d+/i, line);
  return ini + '\n[General]\n' + line + '\n';
}

/* [Controller] Method: 0 = CONTROL_STANDARD (мышиная камера, свободный
 * прицел), 1 = CONTROL_CLASSIC (консольная схема, захват цели). На тач
 * играбельна только вторая. C++ выставляет то же самое сам
 * (regta3_js_is_touch в glfw.cpp/Frontend.cpp) — здесь для того, чтобы
 * меню и сохранённый ini показывали правду. */
function applyTouchControlMethod(ini) {
  const want = isTouchDevice ? 1 : 0;
  if (/Method=\d+/i.test(ini)) return ini.replace(/Method=\d+/i, 'Method=' + want);
  return ini + '\n[Controller]\nMethod=' + want + '\n';
}
let bootStarted = false;
let audioUnlocked = false;
let worldLoadComplete = false;
let autoEnterDone = false;
const trackedAudioContexts = new Set();
const asyncUrlCache = new Map();
const assetDataCache = new Map();
const assetNotFound = new Set();
const streamedPreloadLog = new Set();

function toPreloadListPath(path) {
  const normalized = normalizeAssetRel(path);
  const rel = normalized.replace(/^gta3-assets\/local\//i, '');
  return `${ASSET_PREFIX}/${rel}`;
}

function parsePreloadList(text) {
  const paths = [];
  const seen = new Set();
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const path = toPreloadListPath(line);
    const key = normalizeAssetRel(path);
    if (seen.has(key)) continue;
    seen.add(key);
    paths.push(path);
  }
  return paths;
}

function recordStreamedPreload(rel) {
  streamedPreloadLog.add(toPreloadListPath(rel));
}

function printStreamedPreloadLog() {
  const lines = ['# regta3dos streamed preload list', ...streamedPreloadLog];
  const text = lines.join('\n');
  console.log(text);
  streamedPreloadLog.clear();
  return text;
}

window.regta3PrintStreamedPreload = printStreamedPreloadLog;
window.regta3DumpStreamedPreload = printStreamedPreloadLog;

/** Track every AudioContext OpenAL creates (must run before createRe3Module). */
(function patchAudioContextTracking() {
  const Orig = window.AudioContext || window.webkitAudioContext;
  if (!Orig || Orig.__regta3Patched) return;
  class PatchedAudioContext extends Orig {
    constructor(...args) {
      let opts = args[0];
      if (opts === undefined || (opts && typeof opts === 'object')) {
        opts = Object.assign({ latencyHint: 'interactive' }, opts || {});
        args[0] = opts;
      }
      super(...args);
      trackedAudioContexts.add(this);
      // Browsers often start suspended; resume as soon as a gesture arrives.
      const kick = () => {
        if (this.state === 'suspended') {
          this.resume().catch(() => {});
        }
      };
      for (const ev of ['keydown', 'mousedown', 'pointerdown', 'touchstart']) {
        document.addEventListener(ev, kick, true);
      }
    }
  }
  PatchedAudioContext.__regta3Patched = true;
  window.AudioContext = PatchedAudioContext;
  if ('webkitAudioContext' in window) window.webkitAudioContext = PatchedAudioContext;
})();

// Frame-level watchdog: detect hang inside CGame::Process on Frame 1
let frameEnterTime = 0;
let frameIndex = -1;
let frameFinished = true;
let syncCallCount = 0;
let syncCallLog = [];
// When the page last became visible (the frame watchdog ignores time spent hidden).
let frameWatchVisibleSince = Date.now();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) frameWatchVisibleSince = Date.now();
});
let lastSlowEnsure = '';
let ensureBudgetUsedMs = 0;
let ensureBudgetWindowStart = 0;
const ENSURE_BUDGET_PER_FRAME_MS = 12;
/* Absolute ceiling even for "critical" paths — unlimited sync XHR hard-froze
 * free roam after ~30s when ped/SFX storms ignored the soft budget. */
const ENSURE_HARD_CAP_PER_FRAME_MS = 28;

function showDiagError(msg) {
  console.warn('[regta3] diagnostics:', msg);
  setStatus('Error: ' + msg);
}

// Catch WASM traps / JS errors from the rAF callback
window.addEventListener('error', (ev) => {
  const err = ev.error || ev;
  const msg = (err && err.message) ? err.message : String(err);
  if (msg && (msg.includes('RuntimeError') || msg.includes('unreachable') || msg.includes('memory access') ||
      msg.includes('abort') || msg.includes('Aborted') || msg.includes('wasm'))) {
    showDiagError('WASM crash: ' + msg + '\n[sync calls in last frame: ' + syncCallCount + ']\n' + syncCallLog.slice(-10).join('\n'));
  }
});

window.addEventListener('unhandledrejection', (ev) => {
  const msg = ev.reason ? String(ev.reason.message || ev.reason) : 'unknown';
  console.error('[regta3] Unhandled rejection:', msg);
});

function setStatus(text) {
  if (text) console.log('[regta3] status:', text);
  window.GTALoaderUI.setStatus(text);
}

function setProgress(done, total) {
  if (!total) {
    window.GTALoaderUI.done();
    return;
  }
  window.GTALoaderUI.setProgress((done / total) * 100);
}

function hideTapHint() {
  if (tapHintEl) tapHintEl.hidden = true;
}

/* Fade the launcher out in place. It is a fixed overlay above the
 * already-mounted canvas, so this never collapses the page the way the
 * previous display:none did. */
function dismissLauncher() {
  const launcher = document.querySelector('.start-container');
  if (!launcher || launcher.classList.contains('is-gone')) return;
  launcher.classList.add('is-leaving');
  const finish = () => launcher.classList.add('is-gone');
  launcher.addEventListener('transitionend', finish, { once: true });
  setTimeout(finish, 400);
}

function setupGameHUD() {
  // The play controls live in the navbar. It keys off the hidden attribute,
  // not Tailwind classes, because this module is not scanned by the CSS build.
  const hud = document.getElementById('game-hud-bar');
  if (hud) hud.hidden = false;
  const fsBtn = document.getElementById('hud-fullscreen-btn');
  if (fsBtn) {
    fsBtn.onclick = () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    };
  }
  const exitBtn = document.getElementById('hud-exit-btn');
  if (exitBtn) {
    exitBtn.onclick = () => {
      if (confirm('Exit GTA III and return to launcher?')) {
        location.reload();
      }
    };
  }
}

function markGameStarted() {
  if (worldLoadComplete) return;
  worldLoadComplete = true;
  setProgress(0, 0);
  hideTapHint();
  document.body.classList.add('game-started');
  document.body.classList.add('gameIsStarted');
  const introContainer = document.querySelector('.intro-container');
  if (introContainer) {
    introContainer.style.opacity = '0';
    introContainer.style.transition = 'opacity 0.3s ease';
    setTimeout(() => {
      introContainer.hidden = true;
      introContainer.style.display = 'none';
    }, 300);
  }
  dismissLauncher();
  setupGameHUD();
  const c = canvas || document.getElementById('canvas');
  if (c) {
    c.setAttribute('tabindex', '0');
    c.focus({ preventScroll: true });
  }
}

function simulateEnter(target) {
  const el = target || canvas || window;
  const opts = {
    key: 'Enter',
    code: 'Enter',
    keyCode: 13,
    which: 13,
    bubbles: true,
    cancelable: true,
  };
  el.dispatchEvent(new KeyboardEvent('keydown', opts));
  el.dispatchEvent(new KeyboardEvent('keyup', opts));
}

function maybeAutoEnter(line) {
  if (autoEnterDone) return;
  // Only after the real frontend state print (not TRACE stubs).
  if (!line.includes('[regta3] gGameState = GS_FRONTEND')) return;
  autoEnterDone = true;
  // Title → New Game → Confirm. Manual Enter still works if this races.
  const target = canvas || window;
  let n = 0;
  const kick = () => {
    simulateEnter(target);
    n += 1;
    if (n < 3) setTimeout(kick, 700);
  };
  setTimeout(kick, 400);
}

function updateStatusFromRegta3(line) {
  maybeAutoEnter(line);
  // Kick off async prefetch for any TXD mentioned in log (e.g. "casepath couldn't find X.txd")
  const txdMatch = line.match(/full path was (models\/[^\s"]+\.txd)/i);
  if (txdMatch) {
    prefetchAssetAsync(txdMatch[1].toLowerCase());
  }
  if (line.includes('gGameState = GS_PLAYING_GAME') || line.includes('[regta3] gGameState = GS_PLAYING_GAME')) {
    unlockWebAudio();
    // Kick an async prefetch for the cutscene archive so the first START_CUTSCENE has data ready
    prefetchAssetAsync('anim/cuts.img');
    prefetchAssetAsync('ANIM/CUTS.IMG');
    prefetchAssetAsync('audio/bet.mp3');
    prefetchAssetAsync('audio/head.wav');
    prefetchAssetAsync('audio/sfx.sdt');
    return;
  }
  if (line.includes('SET_INTRO_IS_PLAYING 0') || line.includes('post-intro stream')) {
    prefetchFirstMissionAudio();
  }
  if (line.includes('per-sample MP3 bank')) {
    prefetchHotSfxAsync();
    prefetchFirstMissionAudio();
  }
  if (line.includes('OpenAL context created') || line.includes('per-sample MP3 bank') ||
      line.includes("LoadCutsceneData('") || line.includes('START_CUTSCENE') || line.includes('preload audio')) {
    unlockWebAudio();
    const cut = line.match(/LoadCutsceneData\('([^']+)'\)/i) || line.match(/START_CUTSCENE '([^']+)'/i) || line.match(/preload audio (\S+)/i);
    if (cut && cut[1]) {
      const name = String(cut[1]).toLowerCase();
      /* One prefetch — resolveAudioRel picks mp3 vs wav; no dual 404 spam. */
      prefetchAssetAsync(resolveAudioRel(`audio/${name}.mp3`));
    }
  }
  if (line.includes('gGameState = GS_INIT_PLAYING_GAME')) {
    unlockWebAudio();
    return;
  }
  if (line.includes('gGameState = GS_FRONTEND') ||
      line.includes('gGameState = GS_PLAYING_GAME') ||
      line.includes('Idle frame 0: after RenderScene')) {
    markGameStarted();
  }
}

function getOpenAlHandle() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.__regta3AL) return globalThis.__regta3AL;
    if (typeof Module !== 'undefined' && Module.AL) return Module.AL;
    if (typeof AL !== 'undefined') return AL;
  } catch (_) {}
  return null;
}

function beepOnContext(ctx) {
  if (!ctx) return;
  try {
    const buf = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch (_) {}
}

function resumeAudioCtx(ctx) {
  if (!ctx) return Promise.resolve();
  try {
    if (ctx.state === 'suspended') {
      const p = ctx.resume();
      if (p && typeof p.then === 'function') {
        return p.then(() => beepOnContext(ctx)).catch(() => {});
      }
    } else if (ctx.state === 'running') {
      beepOnContext(ctx);
    }
  } catch (_) {}
  return Promise.resolve();
}

function collectAudioContexts() {
  const out = new Set(trackedAudioContexts);
  try {
    const al = getOpenAlHandle();
    if (al && al.contexts) {
      for (const id of Object.keys(al.contexts)) {
        const c = al.contexts[id];
        if (c && c.audioCtx) out.add(c.audioCtx);
      }
    }
    if (al && al.currentCtx && al.currentCtx.audioCtx) out.add(al.currentCtx.audioCtx);
  } catch (_) {}
  return [...out];
}

function resumeOpenAlContexts() {
  try {
    if (typeof globalThis !== 'undefined' && typeof globalThis.__regta3ResumeOpenAl === 'function') {
      globalThis.__regta3ResumeOpenAl();
    }
    if (typeof Module !== 'undefined' && typeof Module.resumeRegta3Audio === 'function') {
      Module.resumeRegta3Audio();
    }
  } catch (_) {}
  return Promise.all(collectAudioContexts().map((ctx) => resumeAudioCtx(ctx)));
}

function anyAudioRunning() {
  return collectAudioContexts().some((ctx) => ctx && ctx.state === 'running');
}

function unlockWebAudio() {
  return resumeOpenAlContexts().then(() => {
    if (anyAudioRunning()) {
      audioUnlocked = true;
      hideTapHint();
      try {
        if (typeof Module !== 'undefined' && typeof Module._regta3_on_audio_resumed === 'function') {
          Module._regta3_on_audio_resumed();
        }
      } catch (_) {}
    } else {
      console.warn('[regta3] audio still suspended; contexts:', collectAudioContexts().map((c) => c && c.state));
    }
  });
}

function installGestureUnlock() {
  const unlock = () => {
    unlockWebAudio();
    try {
      if (canvas) canvas.focus({ preventScroll: true });
    } catch (_) {}
  };
  // Keep listening: OpenAL often creates its AudioContext after the first gesture.
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('mousedown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  window.addEventListener('touchstart', unlock, true);
}

/**
 * Every pointer lock goes through here: raw mouse movement where the browser has it (unadjustedMovement, without OS
 * acceleration), and no lock at all during touch play. The engine's GLFW layer asks for one whenever the game takes the
 * cursor (glfwSetInputMode: leaving the pause menu or a cutscene), on a phone too, and right after a tap Chrome grants
 * it. Under a lock setPointerCapture throws InvalidStateError, and the vendored stick (gamepad-emulator.js) calls it
 * before its drag starts: both sticks went dead and the page showed "Game stopped" (5 player reports, Oct 15 to Dec 12
 * 2026). The touch controls cover the whole game then (#game-surface[data-touch-play], set by GameSurface), so a lock
 * had nothing to do.
 */
function patchRequestPointerLock(proto, doc) {
  if (!proto || proto.__regta3LockSwallow) return;
  proto.__regta3LockSwallow = true;
  const orig = proto.requestPointerLock;
  if (typeof orig !== 'function') return;
  proto.requestPointerLock = function (options, ...args) {
    if (doc.querySelector('#game-surface[data-touch-play]')) return undefined;
    try {
      const opts = (options && typeof options === 'object')
        ? { unadjustedMovement: true, ...options }
        : { unadjustedMovement: true };
      const ret = orig.call(this, opts, ...args);
      if (ret && typeof ret.catch === 'function') {
        return ret.catch(() => {
          // Fallback for browsers without unadjustedMovement support
          return orig.call(this, ...args);
        }).catch(() => {});
      }
      return ret;
    } catch (_) {
      try { return orig.call(this, ...args); } catch (e) {}
      return undefined;
    }
  };
}

function installPointerLockErrorSwallow() {
  patchRequestPointerLock(Element.prototype, document);
  if (canvas) patchRequestPointerLock(Object.getPrototypeOf(canvas), document);

  // Lock the mouse when the player clicks the game, but never when the click
  // lands anywhere else. A document-level capture listener sees every
  // mousedown, and locking the pointer retargets the rest of that click to the
  // canvas, which would leave the navbar's fullscreen/exit controls dead; a
  // click on the page's text, FAQ or footer must not grab the mouse either.
  if (!isTouchDevice) {
    const isGameClick = (target) => {
      if (!target || typeof target.closest !== 'function') return false;
      if (!target.closest('#game-surface')) return false;
      return !target.closest('header, .start-container, .start-overlay, .modal, dialog, button, a, input, select, label');
    };

    function lockMouseIfNeeded(event) {
      if (!event || !isGameClick(event.target)) return;
      if (document.body.classList.contains('gameIsStarted') && !document.pointerLockElement) {
        const c = canvas || document.getElementById('canvas');
        if (c && c.requestPointerLock) {
          // The patched requestPointerLock above adds unadjustedMovement and falls back without it. Firefox, and
          // Safari before 18.4, return undefined instead of a promise: chaining .catch on that threw a TypeError on
          // every click in the game there, which the page's diagnostics showed as "Game stopped" over a running game.
          const p = c.requestPointerLock();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      }
    }
    document.addEventListener('mousedown', lockMouseIfNeeded, { capture: true });
    if (navigator.keyboard && navigator.keyboard.lock) {
      navigator.keyboard.lock(['Escape', 'KeyW']).catch(() => {});
    }

    // Filter out initial rogue centering jump deltas when pointer lock engages
    let skipRogueDeltas = 0;
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement) {
        skipRogueDeltas = 2;
      }
    });
    window.addEventListener('mousemove', (e) => {
      if (skipRogueDeltas > 0) {
        skipRogueDeltas--;
        e.stopImmediatePropagation();
      }
    }, { capture: true });
  }
}

async function loadPreloadList() {
  try {
    const res = await fetch(PRELOAD_URL);
    if (res.ok) return parsePreloadList(await res.text());
    console.warn(`[regta3] preload list: HTTP ${res.status}`);
  } catch (err) {
    console.warn('[regta3] preload list fetch failed:', err && err.message ? err.message : err);
  }
  // Fall back to the package manifest so a missing list cannot block boot.
  const pkg = window.DATA_PACKAGE;
  if (pkg && Array.isArray(pkg.files)) {
    console.warn('[regta3] deriving preload list from DATA_PACKAGE');
    return pkg.files.map((f) => f.filename.replace(/^\/+/, ''));
  }
  return [];
}

/* ── Chunked data package ────────────────────────────────────────────────
 * The startup assets ship as an Emscripten file_packager package split into
 * fixed-size chunks (gta3sky/gta3-data.data.NN) described by window.DATA_PACKAGE.
 * Downloading 6 chunks in parallel and slicing them into the RAM cache is far
 * cheaper than ~1.3k individual requests, and CacheStorage keeps them across
 * visits. Anything not covered by the package still streams per-file later. */
/* Absolute, not './gta3sky/'.
 *
 * The relative form is right only when the game is served at exactly `/gta3`.
 * `/gta3/` is served too — Caddy's try_files answers it from the same
 * index.html without redirecting — and there the relative form resolves to
 * `/gta3/gta3sky/…`, which is not a payload path, so every chunk 404s and
 * loadDataChunks throws before the menu draws. One shared link with a trailing
 * slash was enough to hit that.
 *
 * This is also the CacheStorage key, and that is deliberate rather than
 * sloppy: `cache.match('./gta3sky/x')` and `cache.match('/gta3sky/x')` both
 * resolve to https://wasmarcade.com/gta3sky/x when the document is at /gta3,
 * so entries written by earlier builds are still hits. Making it absolute
 * costs existing players nothing. */
const CHUNKS_DIR = `${DEPLOYMENT_PREFIX}gta3sky/`;
/* The package size is in the cache name because chunks are namespaced by it.
 * A rebuilt package with the SAME size still needs a fresh cache: bump
 * BUILD_VERSION above (which changes this loader, its stamp and the manifest
 * URL) or clear CacheStorage after replacing packages.js/chunks. */
const CHUNKS_CACHE = 'gta3-chunks-116440535';

/** Fetch a large static binary through CacheStorage. */
async function fetchCached(url) {
  try {
    const cache = await caches.open(CHUNKS_CACHE);
    const hit = await cache.match(url);
    if (hit) return await hit.arrayBuffer();
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    try {
      await cache.put(url, new Response(buf.slice(0)));
      pruneOldCopies(cache, url, location.href).catch(() => {});
    } catch (_) {}
    return buf;
  } catch (err) {
    console.warn('[regta3] cached fetch failed, falling back:', err);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return await res.arrayBuffer();
  }
}

/** Deletes the cached copies of `url`'s file stored under another `?v=` stamp. Each new stamp of re3.wasm (3.5 MB) was
 * stored beside the old ones and none was ever deleted, so a returning player's storage kept growing. */
async function pruneOldCopies(cache, url, base) {
  const want = new URL(url, base);
  for (const req of await cache.keys()) {
    const got = new URL(req.url);
    if (got.origin === want.origin && got.pathname === want.pathname && got.search !== want.search) {
      await cache.delete(req);
    }
  }
}

/**
 * Starts the engine for Emscripten's `instantiateWasm` hook. The glue (index.js) wraps the hook in `new Promise` and
 * ignores what it returns, so while the hook was an async function a failure inside it settled nothing: a re3.wasm
 * that did not download (403, offline), "Out of memory: Cannot allocate Wasm memory" on a low-memory phone, or a broken
 * cached copy left Play on "Loading WebAssembly engine..." for good, with no message (Dec 9 2026 audit). Every failure
 * now goes to `fail`; a copy that does not compile is dropped from the cache first, so a reload downloads it again.
 * Returns the promise for tests (the glue ignores it). tests/gta3-loader.test.ts runs this on its own.
 */
function startEngineWasm(imports, callback, { load, instantiate, ready, forget, fail }) {
  return Promise.resolve()
    .then(load)
    .then((binary) => instantiate(binary, imports))
    .then((wasm) => ready(wasm.instance, () => callback(wasm.instance)))
    .catch(async (err) => {
      if (err && err.name === 'CompileError') {
        try {
          await forget();
        } catch (_) {}
      }
      fail(err);
    });
}

/** What the page says when GTA III cannot start: the cause in words a player can act on. */
function startFailureMessage(err) {
  const message = String((err && err.message) || err || 'unknown error');
  if (/out of memory|cannot allocate|could not allocate/i.test(message)) {
    return 'GTA III could not start: this device ran out of memory. Close other tabs and apps, then reload the page.';
  }
  if (err && err.name === 'CompileError') {
    return 'GTA III could not start: the engine file was damaged on the way. Reload the page to download it again.';
  }
  return 'Could not start GTA III: ' + message;
}

/**
 * Resolves with the ok response of `get()` (a fetch), tried up to three times: a dropped connection or a server error
 * on one chunk of the boot package no longer ends the start. Rejects with the last failure, labelled.
 */
async function fetchRetrying(get, label, waits = [1000, 3000]) {
  let last = null;
  for (let attempt = 0; attempt <= waits.length; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, waits[attempt - 1]));
    try {
      const res = await get();
      if (res.ok) return res;
      last = new Error(`${label}: HTTP ${res.status}`);
    } catch (err) {
      last = new Error(`${label}: ${err && err.message ? err.message : err}`);
    }
  }
  throw last;
}

/**
 * Downloads the boot package. A chunk that fails is fetched again (fetchRetrying, and once more if the download breaks
 * off mid-way); a package that does not add up from cached chunks (a stale cache) is fetched again from the network.
 * If it still fails, it throws: the per-file fallback that used to follow could not work, because anim/cuts.img and
 * several textures exist only inside the package (GTA III audit 3.6), so those sessions had no cutscenes.
 */
async function loadDataChunks() {
  const pkg = window.DATA_PACKAGE;
  if (!pkg || !Array.isArray(pkg.chunks) || !pkg.remote_package_size) {
    console.warn('[regta3] DATA_PACKAGE missing; falling back to per-file streaming');
    return null;
  }

  let cache = null;
  try {
    cache = await caches.open(CHUNKS_CACHE);
  } catch (err) {
    console.warn('[regta3] CacheStorage unavailable:', err);
  }

  const totalSize = pkg.remote_package_size;
  let downloaded = 0;

  let fromCache = 0;
  const downloadChunk = async (chunkName, path) => {
    const res = await fetchRetrying(() => fetch(path), `chunk ${chunkName}`);
    if (!res.body) throw new Error(`chunk ${chunkName}: empty response`);
    const reader = res.body.getReader();
    const parts = [];
    let received = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        received += value.length;
        downloaded += value.length;
        setStatus(`Package: ${(downloaded / 1048576).toFixed(0)}/${(totalSize / 1048576).toFixed(0)} MB`);
        setProgress(downloaded, totalSize);
      }
    } catch (err) {
      downloaded -= received; // the next try counts these bytes again
      throw new Error(`chunk ${chunkName}: ${err && err.message ? err.message : err}`);
    }
    const out = new Uint8Array(received);
    let off = 0;
    for (const part of parts) {
      out.set(part, off);
      off += part.length;
    }
    return out;
  };

  const processChunk = async (chunkName, useCache) => {
    const path = CHUNKS_DIR + chunkName;
    if (cache && useCache) {
      const hit = await cache.match(path);
      if (hit) {
        const buf = await hit.arrayBuffer();
        downloaded += buf.byteLength;
        fromCache++;
        setProgress(downloaded, totalSize);
        return buf;
      }
    }
    let out;
    try {
      out = await downloadChunk(chunkName, path);
    } catch (err) {
      console.warn('[regta3] ' + (err && err.message ? err.message : err) + ', downloading it once more');
      out = await downloadChunk(chunkName, path);
    }
    if (cache) {
      try { await cache.put(path, new Response(out.slice(0))); } catch (_) {}
    }
    return out.buffer;
  };

  const assemble = async (useCache) => {
    const full = new Uint8Array(totalSize);
    let offset = 0;
    for (const buf of await Promise.all(pkg.chunks.map((name) => processChunk(name, useCache)))) {
      const bytes = new Uint8Array(buf);
      if (offset + bytes.byteLength > totalSize) {
        throw new Error(`chunk overruns package: ${offset + bytes.byteLength} > ${totalSize}`);
      }
      full.set(bytes, offset);
      offset += bytes.byteLength;
    }
    if (offset !== totalSize) {
      throw new Error(`package incomplete: ${offset} of ${totalSize} bytes`);
    }
    return full;
  };

  const t0 = performance.now();
  let full;
  try {
    full = await assemble(true);
  } catch (err) {
    // Chunks from the cache that do not add up to the package (a cache left by another build): drop them and fetch
    // the package from the network once. A failed download is not retried here: processChunk already tried again.
    if (!cache || !fromCache || !/^(chunk overruns|package incomplete)/.test(err.message)) throw err;
    console.warn('[regta3] cached package does not match (' + err.message + '), downloading it again');
    await Promise.all(pkg.chunks.map((name) => cache.delete(CHUNKS_DIR + name).catch(() => false)));
    downloaded = 0;
    full = await assemble(false);
  }

  for (const file of pkg.files) {
    const data = full.subarray(file.start, file.end);
    const cleanPath = file.filename.replace(/^\/+/, '');
    const rel = cleanPath.replace(/^gta3-assets\/local\//i, '').replace(/^\/+/, '');
    cacheAssetData(rel, data);
    cacheAssetData(cleanPath, data);
    cacheAssetData(file.filename, data);
    for (const cand of assetCandidates(rel)) cacheAssetData(cand, data);
  }

  const secs = ((performance.now() - t0) / 1000).toFixed(1);
  console.log(`[regta3] data package: ${pkg.files.length} assets from ${pkg.chunks.length} chunks in ${secs}s (${(totalSize / 1048576).toFixed(0)} MB)`);
  return full;
}

function bootPreloadPriority(path) {
  const r = normalizeAssetRel(path.replace(/^gta3-assets\/local\//i, ''));
  if (/gta3_archive\.img$/i.test(r) || /(?:^|\/)cuts\.img$/i.test(r)) return 0;
  if (/\.dir$/i.test(r) || /frontend|menu\.txd|fonts/i.test(r)) return 1;
  if (r.startsWith('data/') || r.startsWith('text/')) return 2;
  if (r.startsWith('models/') || r.startsWith('anim/')) return 3;
  return 4;
}

/* Персистентный кэш ассетов: OPFS через libopfs.js (Module.OPFS —
 * emscripten js-library, см. src/skel/emscripten/libopfs.js). Все операции
 * идут в Web Worker через createSyncAccessHandle — в отличие от
 * createWritable на main thread это работает на iOS/Safari с 15.2.
 * Файлы лежат под корнем ASSET_CACHE_NAME, зеркаля rel-путь ассета;
 * раскладка совместима с прежним main-thread бекендом. */
let opfsInitPromise = null;
function opfsInit() {
  if (opfsInitPromise) return opfsInitPromise;
  const M = window.Module;
  const api = (M && M.OPFS) ? M.OPFS : null;
  if (!api) return Promise.resolve(null); // до создания wasm-модуля кэша нет
  opfsInitPromise = (async () => {
    try {
      /* 'list' обязателен до read/write: он заводит корень в
       * rootDirectoryCache воркера (иначе getMeta/updateMeta бросают). */
      const entries = await api.opfsList(ASSET_CACHE_NAME);
      console.log('[regta3] OPFS cache (worker):', Object.keys(entries).length, 'entries');
      /* одноразовая уборка прежних бекендов: CacheStorage и старый
       * OPFS-корень main-thread реализации */
      if (navigator.storage && navigator.storage.getDirectory) {
        navigator.storage.getDirectory()
          .catch(() => {});
      }
      return api;
    } catch (e) {
      console.warn('[regta3] OPFS unavailable:', e && e.message ? e.message : e);
      return null;
    }
  })();
  return opfsInitPromise;
}

async function opfsReadAsset(rel) {
  const api = await opfsInit();
  if (!api) return null;
  try {
    const { contents } = await api.opfsRead(ASSET_CACHE_NAME, "/local/" + normalizeAssetRel(rel));
    return (contents && contents.length) ? new Uint8Array(contents) : null;
  } catch (_) {
    return null; // NotFoundError и прочее — промах кэша
  }
}

let opfsFlushTimer = 0;
async function opfsWriteAsset(rel, data) {
  const api = await opfsInit();
  if (!api) return;
  try {
    await api.opfsWrite(ASSET_CACHE_NAME, "/local/" + normalizeAssetRel(rel), 0, data, data.length);
    /* метаданные (.emscripten-opfs-stats) — отложенно, батчем */
    clearTimeout(opfsFlushTimer);
    opfsFlushTimer = setTimeout(() => {
      try { api.opfsFlush(ASSET_CACHE_NAME).catch(() => {}); } catch (_) {}
    }, 3000);
  } catch (_) { /* quota / unsupported */ }
}

function cacheAssetData(rel, data) {
  assetDataCache.set(normalizeAssetRel(rel), data);
}

function getCachedAsset(rel) {
  return assetDataCache.get(normalizeAssetRel(rel));
}

/* Drop the RAM copies of an asset once it is in MEMFS. FS.writeFile copies the bytes, and every reader checks MEMFS
 * first (loadAsyncFileInner, getAsyncFileStatus), so a RAM copy kept after that is dead weight: until Nov 2026 every
 * streamed file (models, sounds, the 12 radio stations) stayed in this Map for the whole session as well as in MEMFS,
 * which doubled the JS heap and kept growing as the player explored. A later request for a file the engine removed
 * from MEMFS is answered by the OPFS cache, not the network. */
function releaseAssetData(...rels) {
  for (const rel of rels) if (rel) assetDataCache.delete(normalizeAssetRel(rel));
}

async function readResponseBytes(res, onProgress) {
  const total = Number(res.headers.get('Content-Length')) || 0;
  if (!res.body || !onProgress) {
    const buf = new Uint8Array(await res.arrayBuffer());
    if (onProgress && total) onProgress(buf.length, total);
    return buf;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let received = 0;
  let lastNotify = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    if (received - lastNotify >= 256 * 1024 || (total && received >= total)) {
      lastNotify = received;
      onProgress(received, total);
    }
  }
  const data = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.length;
  }
  if (onProgress) onProgress(received, total || received);
  return data;
}

/* Concurrent callers for the same asset share one download. */
const assetInflight = new Map();
function fetchAsset(relPath, onProgress) {
  const key = normalizeAssetRel(relPath);
  const pending = assetInflight.get(key);
  if (pending) return pending;
  const job = fetchAssetInner(relPath, onProgress).finally(() => assetInflight.delete(key));
  assetInflight.set(key, job);
  return job;
}

async function fetchAssetInner(relPath, onProgress) {
  const cached = getCachedAsset(relPath);
  if (cached) {
    if (onProgress) onProgress(cached.length, cached.length);
    return cached;
  }
  const nKey = normalizeAssetRel(relPath);
  if (nKey === 'audio/sfx.raw' || nKey.endsWith('/sfx.raw')) {
    throw new Error(`asset ${relPath}: directory, not a file`);
  }
  const bases = ASSET_BASES_WORKING;
  const persisted = await opfsReadAsset(relPath);
  if (persisted && !looksLikeHtmlDirectoryListing(persisted)) {
    if (onProgress) onProgress(persisted.length, persisted.length);
    cacheAssetData(relPath, persisted);
    return persisted;
  }
  if (isNeverOnServer(relPath)) throw new Error(`asset ${relPath}: never on the server`);
  let lastErr;
  for (const base of bases) {
    const url = base + relPath;
    try {
      const res = await fetch(url);
      if (!res.ok) {
        lastErr = new Error(`asset ${relPath}: HTTP ${res.status}`);
        continue;
      }
      const ct = (res.headers.get('Content-Type') || '').toLowerCase();
      const data = await readResponseBytes(res, onProgress);
      if (ct.includes('text/html') || looksLikeHtmlDirectoryListing(data)) {
        lastErr = new Error(`asset ${relPath}: HTML directory listing`);
        continue;
      }
      cacheAssetData(relPath, data);
      await opfsWriteAsset(relPath, data);
      return data;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error(`asset ${relPath}: fetch failed`);
}

async function runPool(items, concurrency, workerFn) {
  let cursor = 0;
  const workers = [];
  const n = Math.min(concurrency, Math.max(1, items.length));
  for (let w = 0; w < n; w++) {
    workers.push((async () => {
      for (;;) {
        const i = cursor++;
        if (i >= items.length) return;
        await workerFn(items[i], i);
      }
    })());
  }
  await Promise.all(workers);
}

function normalizeAssetRel(rel) {
  return String(rel).replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
}

function isTextureProbe(rel) {
  const r = normalizeAssetRel(rel);
  if (!/\.(tga|bmp|png)$/i.test(r)) return false;
  // Internal texture raster names (from materials inside TXDs) are bare or oddly named like "xxx_128.tga", "$$".tga etc.
  // Real asset files that happen to end in .bmp (e.g. player.bmp) or under generic/ must still be loadable if listed.
  if (/\/(generic|misc)\//i.test(r) || /player\./i.test(r) || /fonts/i.test(r)) return false;
  if (/^[^/]+\.(tga|bmp|png)$/i.test(r)) return true; // bare name -> likely internal probe
  // Conservative: other .tga/.png under models/ that are not our known loose UI ones are probes
  return true;
}

/* Files the server never has: the player's own settings and save slots live only in the IDBFS mount (userfiles/),
 * and gta3.set, gta3.ini, playback.dat and record.dat exist only in the data package (gta3sky/packages.js; on the
 * server they are empty directories). Once the RAM cache is trimmed after boot, every later lookup of them went to the
 * network and got a 404 (about 550,000 a day in Oct 2026). fetchAssetInner now skips only that network step: the RAM
 * cache, OPFS and the VFS still answer first, so the engine gets exactly what it got before, minus the request. */
const NEVER_ON_SERVER = new Set(['gta3.set', 'gta3.ini', 'playback.dat', 'record.dat']);
function isNeverOnServer(rel) {
  const r = normalizeAssetRel(rel);
  return r.startsWith('userfiles/') || NEVER_ON_SERVER.has(r);
}

function shouldAvoidNetworkForAsset(rel) {
  const r = normalizeAssetRel(rel);
  if (isTextureProbe(r)) return true;
  /* Монолитный SFX-банк (80МБ) сознательно не доставляем: без него sampman
   * включает пофайловый mp3-режим (_emscriptenMp3Sfx). */
  if (r === 'audio/sfxbank.raw') return true;
  // reVCDOS-style resources are extracted from IMG archives into directories
  // and can be loaded on demand as ordinary files.
  return false;
}

function toAssetPath(file) {
  let path = String(file).replace(/\\/g, '/').replace(/\/+/g, '/');
  if (!path.startsWith(`${ASSET_PREFIX}/`)) {
    path = `${ASSET_PREFIX}/${path.replace(/^\/+/, '')}`;
  }
  return path.toLowerCase();
}

function assetCandidates(rel) {
  const r0 = normalizeAssetRel(rel);
  /* Remap wrong audio extension before building the candidate list. */
  const r = (r0.startsWith('audio/') && !r0.includes('sfx')) ? resolveAudioRel(r0) : r0;
  const out = [];
  const add = (path) => {
    const n = normalizeAssetRel(path);
    if (!out.includes(n)) out.push(n);
  };

  // Prefer the requested path first; unpacked gta3.img/ is a fallback (reVCDOS layout).
  add(r);

  let m = r.match(/^models\/([^/]+\.(dff|txd|col|ifp))$/);
  if (m) add(`models/gta3.img/${m[1]}`);

  m = r.match(/^models\/([^/]+)\/([^/]+\.(dff|txd|col|ifp))$/);
  if (m && m[1] !== 'gta3.img' && m[1] !== 'coll' && m[1] !== 'generic') {
    add(`models/gta3.img/${m[2]}`);
  }

  m = r.match(/^([^/]+\.(txd|dff))$/);
  if (m) {
    add(`txd/${m[1]}`);
    add(`models/${m[1]}`);
  }

  if (r.endsWith('.dir')) {
    const base = r.slice(0, -4);
    if (base.endsWith('gta3_archive')) add('models/gta3.dir');
    if (base.endsWith('gta3')) add('models/gta3_archive.dir');
    if (base.endsWith('cuts')) add('anim/cuts.dir');
  }

  if (r.endsWith('cuts.img') || r.endsWith('cuts.IMG')) {
    add('anim/cuts.img');
    add('ANIM/CUTS.IMG');
  }

  /* Do NOT add alternate .wav/.mp3 — every stem has exactly one format on disk. */

  /* Intro convoy recordings: bare chaseN.dat after SetDir("data/paths"). */
  m = r.match(/^chase(\d+)\.dat$/i);
  if (m) add(`data/paths/chase${m[1]}.dat`);
  m = r.match(/^data\/paths\/chase(\d+)\.dat$/i);
  if (m) add(`chase${m[1]}.dat`);

  if (r === 'userfiles/gta3.set' || r.endsWith('/userfiles/gta3.set')) {
    add('gta3.set');
  }

  return out;
}

async function fetchFirstAvailable(candidates, onProgress) {
  let lastErr;
  for (const rel of candidates) {
    try {
      return { rel, data: await fetchAsset(rel, onProgress) };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error('no asset candidates');
}

function vfsPathExists(Module, vfsPath) {
  try {
    return Module.FS.analyzePath(vfsPath).exists;
  } catch (_) {
    return false;
  }
}

function writeAssetToFs(Module, path, data) {
  const vfsPath = '/' + path.replace(/^\/+/, '');
  const dir = vfsPath.substring(0, vfsPath.lastIndexOf('/'));
  Module.FS.mkdirTree(dir);
  Module.FS.writeFile(vfsPath, data);
}

function ensureGameDirs(Module) {
  const dirs = [
    `/${ASSET_PREFIX}/userfiles`,
    `/${ASSET_PREFIX}/skins`,
    `/${ASSET_PREFIX}/audio`,
    `/${ASSET_PREFIX}/audio/sfx.raw`,
    `/${ASSET_PREFIX}/data`,
    `/${ASSET_PREFIX}/data/paths`,
    `/${ASSET_PREFIX}/models/gta3.img`,
    `/${ASSET_PREFIX}/anim`,
    `/${ASSET_PREFIX}/ANIM`,
  ];
  for (const dir of dirs) {
    try { Module.FS.mkdirTree(dir); } catch (_) {}
  }
}

function isExpectedAssetMiss(vfsPath) {
  const p = String(vfsPath || '').toLowerCase();
  return (
    p.includes('sound.cache') ||
    p.includes('sfxbank') ||
    p.includes('$$') ||
    p.endsWith('.tga') ||
    p.endsWith('.bmp') ||
    p.endsWith('.png') ||
    p.endsWith('.tif') ||
    isWrongAudioFormat(p.replace(/^\/gta3-assets\/local\//i, ''))
  );
}

async function mountUserfilesIdbfs(Module) {
  const mountPath = USERFILES_MOUNT;
  try { Module.FS.mkdirTree(mountPath); } catch (_) {}
  if (!Module.FS.filesystems || !Module.FS.filesystems.IDBFS) {
    console.warn('[regta3] IDBFS unavailable — saves will not persist across reload');
    return false;
  }
  try {
    Module.FS.mount(Module.FS.filesystems.IDBFS, {}, mountPath);
  } catch (err) {
    console.warn('[regta3] IDBFS mount failed:', err && err.message ? err.message : err);
    return false;
  }
  /* populate IndexedDB → MEMFS */
  return new Promise((resolve) => {
    Module.FS.syncfs(true, (err) => {
      if (err) {
        console.warn('[regta3] IDBFS populate failed:', err);
        resolve(false);
        return;
      }
      console.log('[regta3] IDBFS userfiles ready');
      resolve(true);
    });
  });
}

/* Saves the engine crashes on, repaired in its own file system (Nov 2026). A save written while the player sits in a
 * vehicle has no player in it, and loading it kills the engine on its first frame (src/lib/gta3-save.ts). The page
 * repairs the stored saves when it opens, but a save written and then loaded in the same session never goes through
 * that: the engine reads it back from this file system. So a save file the engine closes after writing is repaired
 * here, once that task ends and the engine has let go of it, with the page's own repair (`repair()` returns
 * window.__repairGta3Save, src/routes/gta3.tsx). Every flush to IndexedDB checks first too, so the stored copy is the
 * repaired one. Each file is read again only when its time changes. Returns that check, for the flush.
 * tests/gta3-save.test.ts runs this function on its own: it uses only its arguments and console. */
function guardSessionSaves(FS, mount, repair) {
  const SAVE = /^GTA3sf\d+\.b$/;
  const checked = new Map(); // path -> the file time last looked at
  const check = () => {
    const fix = repair();
    if (typeof fix !== 'function') return;
    let names = [];
    try {
      names = FS.readdir(mount);
    } catch (_) {
      return;
    }
    for (const name of names) {
      if (!SAVE.test(name)) continue;
      const path = mount + '/' + name;
      try {
        if (checked.get(path) === +FS.stat(path).mtime) continue;
        const data = FS.readFile(path);
        const fixed = fix(data);
        if (fixed !== data) {
          FS.writeFile(path, fixed);
          console.info('[regta3] ' + name + ' had no player in it and was repaired (' + data.length + ' -> ' + fixed.length + ' bytes)');
        }
        checked.set(path, +FS.stat(path).mtime);
      } catch (err) {
        console.warn('[regta3] could not check ' + name + ':', err && err.message ? err.message : err);
      }
    }
  };
  let queued = false;
  const close = FS.close;
  FS.close = function (stream) {
    // O_WRONLY or O_RDWR: a save just written (the engine's own writes, and the page's import, come through here).
    const path = stream && typeof stream.path === 'string' ? stream.path : '';
    const wrote = path.startsWith(mount + '/') && (stream.flags & 3) !== 0 && SAVE.test(path.slice(mount.length + 1));
    const result = close.apply(this, arguments);
    if (wrote && !queued) {
      queued = true;
      queueMicrotask(() => {
        queued = false;
        check();
      });
    }
    return result;
  };
  return check;
}

/**
 * Tells the player when saves stop reaching the browser's storage. A failed flush used to be only a console line
 * ("IDBFS flush failed"): the game said it had saved, and after a reload the save was gone (a full phone, storage
 * blocked), with nothing in the Save Manager to export either. Once per run of failures; a flush that gets through
 * arms it again. Returns the callback for each flush result (an error, or null).
 */
function saveFailureReporter(show) {
  let told = false;
  return (err) => {
    if (!err) {
      told = false;
      return;
    }
    if (told) return;
    told = true;
    const full = err.name === 'QuotaExceededError' || /quota/i.test(String(err.message || err));
    show(full
      ? "GTA III could not store your save: this browser's storage for the site is full. Free some space, then save again. Until then your save lasts only while this tab is open."
      : 'GTA III could not store your save in this browser. Save again in a moment; until then your save lasts only while this tab is open.');
  };
}

/** A short notice over the game: inside #game-surface, so it shows in fullscreen too; gone after 12 s or a tap. */
function showGameNotice(text) {
  let el = document.getElementById('gta3-notice');
  if (!el) {
    el = document.createElement('p');
    el.id = 'gta3-notice';
    el.setAttribute('role', 'alert');
    el.style.cssText = 'position:absolute;left:50%;top:12px;translate:-50% 0;z-index:70;margin:0;max-width:min(92%,36rem);' +
      'padding:10px 14px;background:#111;color:#fff;border:2px solid #ffd400;font:600 14px/1.4 system-ui,sans-serif;' +
      'text-align:center;cursor:pointer';
    el.addEventListener('click', () => { el.hidden = true; });
    (document.getElementById('game-surface') || document.body).appendChild(el);
  }
  el.textContent = text;
  el.hidden = false;
  clearTimeout(showGameNotice.timer);
  showGameNotice.timer = setTimeout(() => { el.hidden = true; }, 12000);
}

function scheduleUserfilesPersist(Module, checkSaves) {
  if (!Module.FS.filesystems || !Module.FS.filesystems.IDBFS) return;
  const reportSave = saveFailureReporter(showGameNotice);
  let pending = false;
  /* Страховка от облачного pull: pullIDBFSStorage заменяет базу маунта
   * целиком, и снапшот без re3.ini (старая версия / другое устройство)
   * выкидывает настройки. Бэкап в localStorage — источник для повторного
   * сеяния (см. re3Ini выше) вместо голых дефолтов. */
  const backupRe3Ini = () => {
    try {
      const data = Module.FS.readFile(`${USERFILES_MOUNT}/re3.ini`, { encoding: 'utf8' });
      if (data && data.length > 0) localStorage.setItem('regta3dos.re3.ini', data);
    } catch (_) {}
  };
  /* A call that arrives while a flush is running (the engine calls this right after writing a save) runs again when
   * that flush ends. It used to be dropped, so a save written during the 20-second timer's flush reached IndexedDB
   * only on the next tick, and was lost if the tab closed or crashed first. */
  let again = false;
  const flush = () => {
    if (pending) {
      again = true;
      return;
    }
    pending = true;
    again = false;
    backupRe3Ini();
    checkSaves();
    try {
      Module.FS.syncfs(false, (err) => {
        pending = false;
        if (err) console.warn('[regta3] IDBFS flush failed:', err);
        reportSave(err);
        if (again) flush();
      });
    } catch (err) {
      pending = false;
      reportSave(err);
    }
  };
  setInterval(flush, 20000);
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
  Module.persistUserfiles = flush;
}

function scheduleRe3IniPersist(Module) {
  // Joypad bindings and the detected-joystick name are saved to re3.ini
  // (SaveINIControllerSettings), not to the IDBFS-backed gta3.set — so copy the
  // ini back to localStorage, otherwise controller setup dies on reload.
  const iniPath = `/${ASSET_PREFIX}/re3.ini`;
  const save = () => {
    try {
      if (!vfsPathExists(Module, iniPath)) return;
      const data = Module.FS.readFile(iniPath, { encoding: 'utf8' });
      if (data && data.length > 0) localStorage.setItem('regta3dos.re3.ini', data);
    } catch (err) {
      console.warn('[regta3] re3.ini persist failed:', err && err.message ? err.message : err);
    }
  };
  setInterval(save, 20000);
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save();
  });
  Module.persistRe3Ini = save;
}

function looksLikeHtmlDirectoryListing(data) {
  if (!data || data.length < 15) return false;
  const head = String.fromCharCode(...data.subarray(0, Math.min(64, data.length))).toLowerCase();
  return head.includes('<!doctype') || head.includes('<html');
}

// Background async prefetch for assets we know will be needed
// (avoids sync XHR blocking the main thread on future frames)
const prefetchPending = new Set();
function prefetchAssetAsync(rel) {
  const resolved = (normalizeAssetRel(rel).startsWith('audio/') && !normalizeAssetRel(rel).includes('sfx'))
    ? resolveAudioRel(rel) : normalizeAssetRel(rel);
  const nKey = normalizeAssetRel(resolved);
  if (shouldAvoidNetworkForAsset(resolved) || assetNotFound.has(nKey) || assetDataCache.has(nKey) || prefetchPending.has(nKey)) return;
  if (window.Module && window.Module.FS && vfsPathExists(window.Module, `/${ASSET_PREFIX}/${nKey}`)) return;
  /* Engine asked for wrong extension — do not hit the network for it. */
  if (isWrongAudioFormat(rel)) {
    assetNotFound.add(normalizeAssetRel(rel));
  }
  prefetchPending.add(nKey);
  fetchFirstAvailable(assetCandidates(resolved)).then(({ rel: usedRel, data }) => {
    cacheAssetData(usedRel, data);
    cacheAssetData(resolved, data);
    recordStreamedPreload(usedRel);
    const Module = window.Module;
    if (Module && Module.FS) {
      let written = false;
      try { writeAssetToFs(Module, `${ASSET_PREFIX}/${usedRel}`, data); written = true; } catch (_) {}
      if (usedRel !== resolved) {
        try { writeAssetToFs(Module, `${ASSET_PREFIX}/${resolved}`, data); } catch (_) { written = false; }
      }
      if (written) releaseAssetData(usedRel, resolved);
    }
  }).catch(() => {
    assetNotFound.add(nKey);
  });
}

/* Единственный канал доставки для C++ (regta3_js_prefetch_asset): OPFS →
 * сеть → OPFS-кэш → MEMFS, без блокировок. Итог фиксируется в
 * asyncFileStatus, чтобы C++ (regta3_wait_file) мог возобновиться сразу,
 * в т.ч. по 404. Дедуплицирует параллельные запросы по пути. */
const loadAsyncFilePending = new Map();
const asyncFileStatus = new Map(); // key -> 'pending' | 'ok' | 'notfound'
let reportLoadProgressLast = 0;
let reportLoadProgressShown = false;
function loadAsyncFile(vfsPath) {
  const key = String(vfsPath).toLowerCase();
  const inflight = loadAsyncFilePending.get(key);
  if (inflight) return inflight;
  asyncFileStatus.set(key, 'pending');
  const p = loadAsyncFileInner(vfsPath)
    .catch(() => false)
    .then((ok) => {
      asyncFileStatus.set(key, ok ? 'ok' : 'notfound');
      return ok;
    })
    .finally(() => loadAsyncFilePending.delete(key));
  loadAsyncFilePending.set(key, p);
  return p;
}

/* Синхронный статус для C++-опроса (regta3_js_file_status):
 * 0 = неизвестно/качается, 1 = есть, 2 = точно нет (404/проба). */
function getAsyncFileStatus(vfsPath) {
  const Module = window.Module;
  const key = String(vfsPath).toLowerCase();
  const normalized = '/' + key.replace(/^\/+/, '');
  if (Module && Module.FS && vfsPathExists(Module, normalized)) return 1;
  const rel = normalizeAssetRel(normalized.replace(/^\/gta3-assets\/local\//i, ''));
  const st = asyncFileStatus.get(key);
  if (st === 'ok') return 1;
  if (st === 'notfound') return 2;
  /* синхронно известные отказы — пробы текстур и кэшированные 404 */
  if (shouldAvoidNetworkForAsset(rel) || assetNotFound.has(rel)) return 2;
  return 0;
}

async function loadAsyncFileInner(vfsPath) {
  const Module = window.Module;
  if (!Module || !Module.FS) return false;
  const normalized = '/' + String(vfsPath).replace(/^\/+/, '').toLowerCase();
  if (vfsPathExists(Module, normalized)) return true;
  let rel = normalized.replace(/^\/gta3-assets\/local\//i, '');
  let aliasWrongExt = null;
  if (rel.startsWith('audio/') && !rel.includes('sfx')) {
    const fixed = resolveAudioRel(rel);
    if (fixed !== rel) {
      aliasWrongExt = normalizeAssetRel(rel);
      rel = fixed;
      const fixedVfs = `/${ASSET_PREFIX}/${fixed}`;
      if (vfsPathExists(Module, fixedVfs)) {
        try {
          writeAssetToFs(Module, `${ASSET_PREFIX}/${aliasWrongExt}`, Module.FS.readFile(fixedVfs));
        } catch (_) {}
        return true;
      }
    }
  }
  if (shouldAvoidNetworkForAsset(rel)) return false;
  const candidates = assetCandidates(rel);
  for (const c of candidates) {
    if (c !== rel && vfsPathExists(Module, `/${ASSET_PREFIX}/${c}`)) {
      try {
        const data = Module.FS.readFile(`/${ASSET_PREFIX}/${c}`);
        writeAssetToFs(Module, `${ASSET_PREFIX}/${rel}`, data);
        if (aliasWrongExt) writeAssetToFs(Module, `${ASSET_PREFIX}/${aliasWrongExt}`, data);
        return true;
      } catch (_) {}
    }
  }
  if (assetNotFound.has(normalizeAssetRel(rel)) &&
      candidates.every((c) => assetNotFound.has(normalizeAssetRel(c)))) {
    return false;
  }
  try {
    const { rel: usedRel, data } = await fetchFirstAvailable(candidates);
    recordStreamedPreload(usedRel);
    writeAssetToFs(Module, `${ASSET_PREFIX}/${usedRel}`, data);
    if (usedRel !== rel) {
      try { writeAssetToFs(Module, `${ASSET_PREFIX}/${rel}`, data); } catch (_) {}
    }
    if (aliasWrongExt && aliasWrongExt !== usedRel) {
      try { writeAssetToFs(Module, `${ASSET_PREFIX}/${aliasWrongExt}`, data); } catch (_) {}
    }
    // In MEMFS now (the throw above skips this), so the RAM copy goes: see releaseAssetData.
    releaseAssetData(usedRel, rel, aliasWrongExt);
    return true;
  } catch (err) {
    assetNotFound.add(normalizeAssetRel(rel));
    if (!isExpectedAssetMiss(rel)) {
      console.warn('[regta3] loadAsyncFile miss:', rel, err && err.message ? err.message : err);
    }
    return false;
  }
}

/* Common UI / footsteps / weapons / fire — first-play sync XHR hurts less if warm. */
const HOT_SFX_IDS = [
  10, 11, 15, 16, 18, 19, 21, 22, 29, 30, 32, 33, 34, 35, 36,
  103, 104, 105, 106, 107, 116, 117, 118, 119, 120,
  141, 142, 143, 144, 148, 157, 188,
  284, 285, 287, 288, 294, 295, 297, 298,
  338, 339, 343, 344, 357, 358, 359, 372, 373, 374, 375, 376, 377, 378, 379,
];
let hotSfxPrefetchStarted = false;
function prefetchHotSfxAsync() {
  if (hotSfxPrefetchStarted) return;
  hotSfxPrefetchStarted = true;
  let i = 0;
  const pump = () => {
    const batch = 6;
    for (let n = 0; n < batch && i < HOT_SFX_IDS.length; n++, i++) {
      prefetchAssetAsync(`audio/sfx.raw/${HOT_SFX_IDS[i]}.mp3`);
    }
    if (i < HOT_SFX_IDS.length) {
      setTimeout(pump, 40);
    } else {
      console.log(`[regta3] SFX prefetch queued: ${HOT_SFX_IDS.length} samples`);
    }
  };
  setTimeout(pump, 100);
}

/* Cold-cache fix. The files below are streamed on demand (models, sound samples), so a first visit with an empty
 * cache pays a network round trip for each one at the moment the engine needs it: the first cutscene's sound
 * starts late and the picture stutters. A repeat visit finds them in the OPFS cache and plays in sync.
 * warm.json (written by tools/gen-warm-lists.mjs from real request counts) lists the small files nearly every
 * session asks for in its first minutes. They are fetched here with a plain low-priority request that only fills the
 * browser's HTTP cache (every asset URL is immutable), which the engine's own fetch then hits: nothing is kept in
 * JS memory, MEMFS or OPFS for files the session may never use. Six at a time so it never competes with the boot
 * preload, and a failure changes nothing. */
let startupWarmStarted = false;
function warmStartupAssets() {
  if (startupWarmStarted) return;
  startupWarmStarted = true;
  fetch(vq('/games/gta3/warm.json'))
    .then((r) => (r.ok ? r.json() : []))
    .then(async (urls) => {
      let next = 0;
      const worker = async () => {
        while (next < urls.length) {
          const url = urls[next++];
          try {
            const r = await fetch(url, { priority: 'low' });
            if (r.ok) await r.arrayBuffer();
          } catch (_) {}
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
      console.log(`[regta3] start-up warm-up done: ${urls.length} files`);
    })
    .catch(() => {});
}

/* The pause menu's map (re3's MENU_MAP) draws nine tiles, mapTop01..mapBot03, from MODELS/MENU.TXD, but the PC game's
 * menu.txd never had them: re3 ships them in its own gamefiles/models/menu.txd. Without them every tile drew as a blank
 * white square (a player's report, Dec 8 2026). They ship apart, in models/menu-map.txd (2.4 MB, about 160 KB
 * compressed; a payload file, so a new name if it ever changes), and are added to menu.txd as boot writes it into
 * MEMFS, so the 111 MB data package and its cache stay as they are. If they cannot be fetched or added, menu.txd goes
 * in unchanged and only the map stays white. */
const MENU_MAP_TXD = 'models/menu-map.txd';

/* Adds the textures of `extra` (a RenderWare texture dictionary) to `base`, skipping names base already has. Both must
 * be dictionaries of one RenderWare version and device, laid out as the game's .txd files are (a struct holding the
 * texture count and device, the texture chunks, one extension chunk); anything else returns null. */
function mergeTxdTextures(base, extra) {
  const nameOf = (bytes) => {
    let s = '';
    for (const b of bytes) {
      if (!b) break;
      s += String.fromCharCode(b);
    }
    return s.toLowerCase();
  };
  const parse = (u8) => {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (u8.length < 28 || v.getUint32(0, true) !== 0x16 || v.getUint32(4, true) !== u8.length - 12) return null;
    const version = v.getUint32(8, true);
    if (v.getUint32(12, true) !== 0x01 || v.getUint32(16, true) !== 4 || v.getUint32(20, true) !== version) return null;
    const textures = [];
    let ext = null;
    for (let off = 28; off < u8.length;) {
      if (ext || off + 12 > u8.length) return null;
      const type = v.getUint32(off, true);
      const end = off + 12 + v.getUint32(off + 4, true);
      if (end > u8.length) return null;
      const chunk = u8.subarray(off, end);
      // A texture's name sits in its struct, 32 bytes from the chunk start (platform and filter come first).
      if (type === 0x15 && chunk.length >= 64) textures.push({ chunk, name: nameOf(chunk.subarray(32, 64)) });
      else if (type === 0x03) ext = chunk;
      else return null;
      off = end;
    }
    return ext && textures.length === v.getUint16(24, true) ? { version, device: v.getUint16(26, true), textures, ext } : null;
  };
  const a = parse(base);
  const b = parse(extra);
  if (!a || !b || a.version !== b.version || a.device !== b.device) return null;
  const have = new Set(a.textures.map((t) => t.name));
  const added = b.textures.filter((t) => !have.has(t.name));
  const parts = [...a.textures, ...added].map((t) => t.chunk).concat([a.ext]);
  const size = 28 + parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(size);
  const v = new DataView(out.buffer);
  v.setUint32(0, 0x16, true);
  v.setUint32(4, size - 12, true);
  v.setUint32(8, a.version, true);
  v.setUint32(12, 0x01, true);
  v.setUint32(16, 4, true);
  v.setUint32(20, a.version, true);
  v.setUint16(24, a.textures.length + added.length, true);
  v.setUint16(26, a.device, true);
  let off = 28;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

/* Radio stations (audio/<station>.wav, MP3 data, 5-20 MB each, 114 MB for the twelve) are not fetched ahead. The engine
 * asks for a station itself (regta3_js_prefetch_asset -> loadAsyncFile) when a car first plays it, and keeps running
 * while it downloads; Head Radio, the first car's station, is still fetched at boot (initFS). Until Nov 2026 all twelve
 * were fetched at once when the audio started, at the title menu: 114 MB for every new player, phones and mobile data
 * included, about 3 TB a day through Cloudflare, competing with the streamed models, and held twice in memory. */

/* First story mission (Luigi's Girls) — warm cutscene bed + early dialogue
 * before the player reaches the club, while post-intro streaming is busy. */
const FIRST_MISSION_AUDIO = [
  'audio/l1_lg.mp3',
  'audio/lib_a.wav', 'audio/lib_a1.wav', 'audio/lib_a2.wav',
  'audio/lib_b.wav', 'audio/lib_c.wav', 'audio/lib_d.wav',
  'audio/l2_a.wav', 'audio/ammu_a.wav', 'audio/ammu_b.wav', 'audio/ammu_c.wav',
];
let firstMissionAudioPrefetchStarted = false;
function prefetchFirstMissionAudio() {
  if (firstMissionAudioPrefetchStarted) return;
  firstMissionAudioPrefetchStarted = true;
  for (const rel of FIRST_MISSION_AUDIO)
    prefetchAssetAsync(rel);
  console.log('[regta3] first-mission audio prefetch started');
}

/* ===================== Тач-управление =====================
 * Игра о существовании тача не знает ни одной строкой C++-кода. Оверлей
 * из DOM жмёт эмулированный «стандартный» геймпад (gamepad-emulator.js),
 * тот патчит navigator.getGamepads, emscripten_sample_gamepad_data
 * перечитывает её каждый семпл — и дальше это обычный джойстик:
 * Regta3Joy* → CapturePad → PCTempJoyState → штатные биндинги.
 * Обратно игра шлёт своё состояние (regta3_js_touch_state) в data-state-*
 * на <body>, а CSS перекрашивает и переставляет те же самые div'ы.
 * Подробности — touch-controls/TOUCH_CONTROLS.md. */

function wantsTouchControls() {
  try {
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
  } catch (_) {}
  return ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
}

const isTouchDevice = wantsTouchControls();

/* Индексы кнопок — W3C Standard Gamepad, не GLFW: 6/7 это триггеры, а
 * Back/Start — 8/9. Перевод в порядок GLFW делает Regta3JoyRefresh
 * (src/skel/glfw/glfw.cpp), там же аналоговые триггеры становятся осями. */
const TOUCH_BTN = {
  A: 0, B: 1, X: 2, Y: 3,
  LB: 4, RB: 5, LT: 6, RT: 7,
  BACK: 8, START: 9, L3: 10, R3: 11,
};

/* selector → индекс(ы) кнопки пада. Массив = один тап жмёт несколько
 * кнопок: drive-by в III это «огонь» + «смотреть вбок», отдельного
 * действия у игры нет и заводить его не нужно. */
const TOUCH_BUTTONS = [
  ['.touch-control.run', TOUCH_BTN.A],          // спринт / газ / выбор в меню
  ['.touch-control.fist', TOUCH_BTN.B],         // огонь
  ['.touch-control.jump', TOUCH_BTN.X],         // прыжок / тормоз
  ['.touch-control.getIn', TOUCH_BTN.Y],        // сесть-выйти / назад в меню
  ['.touch-control.radio', TOUCH_BTN.LB],       // радиостанция
  ['.touch-control.drift', TOUCH_BTN.RB],       // ручник / захват цели
  ['.touch-control.weapon', TOUCH_BTN.RT],      // следующее оружие
  ['.touch-control.camera', TOUCH_BTN.BACK],    // вид камеры
  ['.touch-control.menu', TOUCH_BTN.START],     // пауза
  ['.touch-control.horn', TOUCH_BTN.L3],        // клаксон
  ['.touch-control.job', TOUCH_BTN.R3],         // субмиссия
  ['.touch-control.fireLeft', [TOUCH_BTN.B, TOUCH_BTN.LT]],
  ['.touch-control.fireRight', [TOUCH_BTN.B, TOUCH_BTN.RT]],
];

let touchEmulator = null;
let touchPadIndex = -1;
/* [{ el, buttonIndexes }] — для releaseHiddenTouchButtons. */
let touchBindings = [];

/* Кнопка, которую спрятали прямо во время удержания (сел в машину с
 * зажатым «огонь», открыл меню с зажатым газом), может не получить
 * pointerup: гарантий, что браузер пришлёт boundary-событие на
 * display:none, нет. Тогда пад так и останется с нажатой кнопкой.
 * Поэтому на каждой смене состояния отпускаем всё, что стало невидимым. */
function releaseHiddenTouchButtons() {
  if (!touchEmulator || touchPadIndex < 0) return;
  for (const { el, buttonIndexes } of touchBindings) {
    if (getComputedStyle(el).display !== 'none') continue;
    try {
      touchEmulator.PressButton(touchPadIndex, buttonIndexes, 0, false);
    } catch (_) {}
  }
}

/**
 * The vendored stick (gamepad-emulator.js, AddDragControlListener) lets go only on a document pointerup with the
 * pointerId it holds. A touch the browser cancels (the notification shade, an edge swipe, the app switcher) never sends
 * one, so the player kept walking or the camera kept turning until the stick was touched again (Dec 9 2026 audit). A
 * cancelled pointer, a pointer captured away, or the page going hidden now ends the drag through the stick's own
 * release: a pointerup with that pointerId, sent to the document.
 */
function releaseStickOnCancel(target, doc) {
  const active = new Set();
  const end = (id) => {
    if (!active.delete(id)) return;
    doc.dispatchEvent(new PointerEvent('pointerup', { pointerId: id }));
  };
  target.addEventListener('pointerdown', (e) => active.add(e.pointerId));
  doc.addEventListener('pointerup', (e) => active.delete(e.pointerId));
  target.addEventListener('pointercancel', (e) => end(e.pointerId));
  target.addEventListener('lostpointercapture', (e) => end(e.pointerId));
  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState === 'hidden') for (const id of [...active]) end(id);
  });
}

function installTouchControls() {
  document.body.dataset.isTouch = isTouchDevice ? '1' : '0';
  if (!isTouchDevice) return;
  if (typeof GamepadEmulator !== 'function') {
    console.warn('[regta3] gamepad-emulator.js не загружен — тач недоступен');
    return;
  }
  if (touchEmulator) return; // конструктор бросает на второй экземпляр

  try {
    touchEmulator = new GamepadEmulator();
  } catch (err) {
    console.warn('[regta3] GamepadEmulator:', err && err.message ? err.message : err);
    return;
  }

  /* overlayMode=true: пад занимает индекс 0 и в patched getGamepads
   * сливается с настоящим геймпадом на том же индексе (кнопка = OR,
   * ось = большая по модулю). Поэтому реальный пад и тач работают
   * одновременно и joy1id не переезжает. */
  const pad = touchEmulator.AddEmulatedGamepad(null, true);
  if (!pad) {
    console.warn('[regta3] не удалось создать эмулированный пад');
    return;
  }

  const index = pad.index;

  /* Левая половина экрана — движение, правая — камера. Центр стика там,
   * где палец коснулся, поэтому рисовать нечего: вся половина и есть
   * стик. lockTargetWhilePressed → setPointerCapture, драг продолжает
   * отслеживаться, даже если палец ушёл на чужую половину. */
  const sticks = [
    ['move', 0, 1],
    ['look', 2, 3],
  ];
  for (const [id, xAxisIndex, yAxisIndex] of sticks) {
    const tapTarget = document.getElementById(id);
    if (!tapTarget) continue;
    touchEmulator.AddDisplayJoystickEventListeners(index, [{
      directions: { up: true, down: true, left: true, right: true },
      dragDistance: 100,
      tapTarget,
      lockTargetWhilePressed: true,
      xAxisIndex,
      yAxisIndex,
    }]);
    releaseStickOnCancel(tapTarget, document);
  }

  /* type:'onOff' обязателен: без него AddButtonTouchEventListeners вешает
   * только pointerenter/leave, а pointerdown/up — нет. lockTargetWhilePressed
   * держим false, тогда enter/leave тоже живы и палец, съехавший на
   * соседнюю кнопку, её нажимает. */
  const configs = [];
  for (const [selector, buttonIndexes] of TOUCH_BUTTONS) {
    const tapTarget = document.querySelector(selector);
    if (!tapTarget) {
      console.warn('[regta3] нет элемента ' + selector);
      continue;
    }
    const indexes = Array.isArray(buttonIndexes) ? buttonIndexes : [buttonIndexes];
    configs.push({
      buttonIndexes: indexes,
      type: 'onOff',
      lockTargetWhilePressed: false,
      tapTarget,
    });
    touchBindings.push({ el: tapTarget, buttonIndexes: indexes });
  }
  touchEmulator.AddDisplayButtonEventListeners(index, configs);
  touchPadIndex = index;

  console.log('[regta3] тач-управление включено (эмулированный пад #' + index + ')');
}

/* Битовая маска из regta3_js_touch_state (REGTA3_TOUCH_* в crossplatform.h). */
const TOUCH_STATE_BITS = [
  [1 << 0, 'stateMenu'],
  [1 << 1, 'stateCutscene'],
  [1 << 2, 'stateCar'],
  [1 << 3, 'stateGun'],
  [1 << 4, 'stateCarGun'],
  [1 << 5, 'stateJob'],
  [1 << 6, 'stateVehGun'],
];

function setTouchState(flags) {
  const ds = document.body.dataset;
  let changed = false;
  for (const [bit, name] of TOUCH_STATE_BITS) {
    const want = (flags & bit) ? '1' : '0';
    if (ds[name] !== want) {
      ds[name] = want;
      changed = true;
    }
  }
  if (changed) releaseHiddenTouchButtons();
}

/* Пока идёт блокирующая докачка ассетов, оверлей прячем: тапать всё равно
 * нечего. Зовётся из reportLoadProgress, отдельного состояния в C++ нет. */
function setTouchDownloadState(on) {
  const want = on ? '1' : '0';
  if (document.body.dataset.stateDownload !== want) {
    document.body.dataset.stateDownload = want;
    releaseHiddenTouchButtons();
  }
}

async function resolveAsyncUrl(file) {
  const path = toAssetPath(file);
  if (asyncUrlCache.has(path)) {
    return asyncUrlCache.get(path);
  }
  const rel = path.replace(/^gta3-assets\/local\//i, '');
  const { rel: usedRel, data } = await fetchFirstAvailable(assetCandidates(rel));
  recordStreamedPreload(usedRel);
  const url = URL.createObjectURL(new Blob([data]));
  asyncUrlCache.set(path, url);
  return url;
}

/** Set by bootGame while it waits for the engine: a failed start (startEngineWasm) rejects that wait. */
let engineStartFailed = null;

const Module = {
  instantiateWasm(imports, callback) {
    startEngineWasm(imports, callback, {
      load: () => fetchCached(RE3_WASM_URL),
      instantiate: (binary, imp) => WebAssembly.instantiate(binary, imp),
      ready: (instance, go) => (window.agti ? window.agti(instance, go) : go()),
      forget: () => caches.open(CHUNKS_CACHE).then((cache) => cache.delete(RE3_WASM_URL)),
      fail: (err) => {
        console.error('[regta3] engine start failed:', err);
        if (engineStartFailed) engineStartFailed(err);
      },
    });
  },
  noInitialRun: true,
  noExitRuntime: true,
  canvas,
  /* Читается из wasm через regta3_js_language_override (regta3_em_lib.js):
   * -1 — параметра нет, иначе 0..7. При явном ?lang= C++ не форсит русский
   * поверх значения из re3.ini (см. CMenuManager::LoadSettings). */
  regta3LanguageOverride: languageOverride === null ? 0 : languageOverride,
  /* regta3_js_is_touch: на тач-устройстве C++ выбирает CONTROL_CLASSIC. */
  regta3IsTouch: isTouchDevice,
  /* regta3_js_touch_state: маска состояния игры → data-state-* на <body>. */
  setTouchState,
  locateFile(path) {
    if (path.endsWith('.wasm')) return RE3_WASM_URL;
    return path;
  },
  preRun: [],
  postRun: [],
  print(...args) {
    const line = args.join(' ');
    console.log(...args);
    updateStatusFromRegta3(line);
    // Track frame-level hang detection
    const enterM = line.match(/\[regta3\] Idle enter frame (\d+)/);
    if (enterM) {
      const fn = parseInt(enterM[1], 10);
      frameIndex = fn;
      frameEnterTime = Date.now();
      frameFinished = false;
      syncCallCount = 0;
      syncCallLog = [];
      if (fn === 1) {/* world init — silent */}
      // Watchdog: if frame doesn't finish within ~5s, show diagnostic (faster feedback for render hangs). Only while
      // the page was visible the whole time: a hidden page (a sponsor tab opened from Saves, Cheats or Fullscreen)
      // stops drawing, which is not a hang.
      const capturedFrame = fn;
      setTimeout(() => {
        if (!frameFinished && frameIndex === capturedFrame && !document.hidden && Date.now() - frameWatchVisibleSince >= 5000) {
          showDiagError(
            `Frame ${capturedFrame} hung (5 s+)\n` +
            `sync calls (legacy): ${syncCallCount}\n` +
            `Last calls:\n` + syncCallLog.slice(-15).join('\n')
          );
        }
      }, 5000);
    }
    const finishM = line.match(/\[regta3\] Idle finish frame/);
    if (finishM) {
      frameFinished = true;
    }
  },
  printErr(...args) {
    const msg = args.join(' ');
    if (msg.includes('emscripten_set_main_loop_timing') ||
        msg.includes('GLFW_CURSOR_HIDDEN') ||
        msg.includes('emscripten_sleep') ||
        msg.includes('alGetProcAddress') ||
        msg.includes('bad name in alGetProcAddress')) return;
    console.error(...args);
  },
  setStatus,
  async initFS() {
    // Warm the RAM cache from the chunked package first: the per-file pool
    // below then resolves entirely from memory, with the network path kept
    // only as a fallback for assets outside the package.
    warmStartupAssets();
    // Small, and needed when menu.txd goes in below (OPFS keeps it after the first visit).
    const menuMapTiles = fetchAsset(MENU_MAP_TXD).catch((err) => {
      console.warn('[regta3] menu map tiles:', err && err.message ? err.message : err);
      return null;
    });
    prefetchAssetAsync('audio/bet.mp3');
    prefetchAssetAsync('audio/head.wav');
    try {
      await loadDataChunks();
    } catch (err) {
      throw new Error(`the game data did not download (${err && err.message ? err.message : err}). Check your connection, then reload the page.`);
    }
    const allPaths = await loadPreloadList();
    const paths = allPaths
      .filter((path) => !isBootDeferredAsset(path.replace(/^gta3-assets\/local\//i, '')))
      .sort((a, b) => bootPreloadPriority(a) - bootPreloadPriority(b));
    const deferred = allPaths.length - paths.length;
    console.log(`[regta3] boot preload ${paths.length}/${allPaths.length} files (deferred ${deferred}), concurrency=${PRELOAD_CONCURRENCY}`);
    setStatus(`Assets: 0/${paths.length} (streaming...)`);
    setProgress(0, paths.length);

    let done = 0;
    let bytes = 0;
    const t0 = performance.now();
    const total = paths.length;

    const ingestLoaded = (path, rel, data) => {
      writeAssetToFs(Module, path, data);
      bytes += data.length || 0;
      const imgMatch = rel.match(/^(models)\/gta3\.img\/([^/]+)$/i);
      if (imgMatch) {
        const aliasRel = `${imgMatch[1]}/${imgMatch[2]}`;
        try { writeAssetToFs(Module, `${ASSET_PREFIX}/${aliasRel}`, data); } catch (_) {}
        assetNotFound.delete(normalizeAssetRel(aliasRel));
        cacheAssetData(aliasRel, data);
      }
      const cutsMatch = rel.match(/^anim\/(cuts\.(img|dir))$/i);
      if (cutsMatch) {
        const fname = cutsMatch[1].toUpperCase();
        const upperRel = `ANIM/${fname}`;
        try { writeAssetToFs(Module, `${ASSET_PREFIX}/${upperRel}`, data); } catch (_) {}
        assetNotFound.delete(normalizeAssetRel(upperRel));
        cacheAssetData(upperRel, data);
        const lowerRel = `anim/${cutsMatch[1].toLowerCase()}`;
        assetNotFound.delete(normalizeAssetRel(lowerRel));
        cacheAssetData(lowerRel, data);
      }
    };

    await runPool(paths, PRELOAD_CONCURRENCY, async (path) => {
      const rel = path.replace(/^gta3-assets\/local\//i, '');
      const shortRel = rel.length > 48 ? '…' + rel.slice(-47) : rel;
      try {
        const { data } = await fetchFirstAvailable(assetCandidates(rel), (recv, totalBytes) => {
          if (!totalBytes || totalBytes < 1024 * 1024) return;
          const mb = (recv / (1024 * 1024)).toFixed(1);
          const tmb = (totalBytes / (1024 * 1024)).toFixed(1);
          setStatus(`Assets: ${done + 1}/${total} — ${shortRel} (${mb}/${tmb} MB)`);
        });
        let bytesIn = data;
        if (normalizeAssetRel(rel) === 'models/menu.txd') {
          const tiles = await menuMapTiles;
          const merged = tiles && mergeTxdTextures(data, tiles);
          if (merged) bytesIn = merged;
          else if (tiles) console.warn('[regta3] menu map tiles: could not add them to menu.txd');
        }
        ingestLoaded(path, rel, bytesIn);
      } catch (err) {
        console.warn('preload skip:', path, err.message || err);
      }
      done += 1;
      if (done % 2 === 0 || done === total) {
        const mb = (bytes / (1024 * 1024)).toFixed(0);
        setProgress(done, total);
        setStatus(`Assets: ${done}/${total} (${mb} MB)`);
      }
    });

    // Release the RAM views for everything now in MEMFS, but keep the deferred
    // assets (cutscene archive, bulk audio) cached — those are not written at
    // boot and the engine still resolves them straight from the package.
    const deferredRels = new Set(
      allPaths
        .filter((p) => isBootDeferredAsset(p.replace(/^gta3-assets\/local\//i, '')))
        .map((p) => normalizeAssetRel(p.replace(/^gta3-assets\/local\//i, '')))
    );
    // The kept entries are views into the whole 111 MB package buffer, and one view keeps all of it alive for the
    // session: copy them out (cuts.img and the deferred models, about 56 MB) so the package buffer is freed.
    const copies = new Map();
    for (const key of Array.from(assetDataCache.keys())) {
      if (!deferredRels.has(key)) {
        assetDataCache.delete(key);
        continue;
      }
      const view = assetDataCache.get(key);
      let copy = copies.get(view);
      if (!copy) {
        copy = view.slice();
        copies.set(view, copy);
      }
      assetDataCache.set(key, copy);
    }
    copies.clear();
    console.log(`[regta3] RAM cache trimmed: ${assetDataCache.size} deferred entries kept`);

    const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
    console.log(`[regta3] boot preload done in ${elapsed}s, ${(bytes / (1024 * 1024)).toFixed(1)} MB into VFS`);
    setStatus(`Assets ready (${elapsed}s, ${(bytes / (1024 * 1024)).toFixed(0)} MB)`);
    setProgress(0, 0);

    ensureGameDirs(Module);
    try {
      const resetKey = 'regta3dos.defaultsReset';
      const prev = parseInt(localStorage.getItem(resetKey) || '0', 10);
      if (prev < DEFAULTS_RESET_VERSION) {
        /* Drop stale gta3.set so default binds apply once. */
        for (const p of [
          `/${ASSET_PREFIX}/userfiles/gta3.set`,
          `/${ASSET_PREFIX}/gta3.set`,
        ]) {
          try {
            if (Module.FS.analyzePath(p).exists) Module.FS.unlink(p);
          } catch (_) {}
        }
        localStorage.setItem(resetKey, String(DEFAULTS_RESET_VERSION));
        console.log('[regta3] reset gta3.set for defaults v' + DEFAULTS_RESET_VERSION);
      }
    } catch (_) {}
    // Before the mount, so the saves IndexedDB fills it with are checked as well.
    const checkSaves = guardSessionSaves(Module.FS, USERFILES_MOUNT, () => window.__repairGta3Save);
    const idbfsOk = await mountUserfilesIdbfs(Module);
    if (idbfsOk) scheduleUserfilesPersist(Module, checkSaves);
    else showGameNotice('This browser is not letting the site store data, so GTA III saves last only while this tab is open.');

    /* Game reads/writes userfiles/re3.ini */
    try {
      const userIni = `/${ASSET_PREFIX}/userfiles/re3.ini`;
      const hasUserIni = vfsPathExists(Module, userIni) &&
        (Module.FS.stat(userIni).size || 0) > 0;
      if (!hasUserIni) {
        Module.FS.writeFile(userIni, applyTouchControlMethod(applyLanguageOverride(re3Ini)));
        console.log('[regta3] seeded userfiles/re3.ini (' +
          (localStorage.getItem('regta3dos.re3.ini') ? 'localStorage backup' : 'defaults') + ')');
      } else {
        const saved = Module.FS.readFile(userIni, { encoding: 'utf8' });
        const patched = applyTouchControlMethod(applyLanguageOverride(saved));
        if (patched !== saved) {
          Module.FS.writeFile(userIni, patched);
          console.log('[regta3] re3.ini patched (lang=' + languageOverride +
            ', touch=' + (isTouchDevice ? 1 : 0) + ')');
        }
      }
    } catch (_) {}
    try {
      const setPath = `/${ASSET_PREFIX}/gta3.set`;
      const userSet = `/${ASSET_PREFIX}/userfiles/gta3.set`;
      // Seed defaults only when IDB has no settings yet.
      const hasUserSet = vfsPathExists(Module, userSet) &&
        (Module.FS.stat(userSet).size || 0) > 0;
      if (!hasUserSet && vfsPathExists(Module, setPath)) {
        const setData = Module.FS.readFile(setPath);
        if (setData && setData.length > 0) {
          Module.FS.writeFile(userSet, setData);
        }
      }
      if (vfsPathExists(Module, userSet)) {
        const existing = Module.FS.readFile(userSet);
        if (!existing || existing.length === 0) {
          Module.FS.unlink(userSet);
        }
      }
    } catch (_) {}
    if (idbfsOk && typeof Module.persistUserfiles === 'function') {
      Module.persistUserfiles();
    }

    const critical = [
      'models/frontend.txd',
      'models/menu.txd',
      'models/fonts.txd',
      'models/fonts_r.txd',
      'data/gta3.dat',
      'text/american.gxt',
      'text/russian.gxt',
      'anim/cuts.dir',
      'models/gta3.dir',
    ];
    const missing = critical.filter((rel) => !vfsPathExists(Module, `/${ASSET_PREFIX}/${rel}`));
    if (missing.length) {
      throw new Error(
        'Critical assets missing from VFS: ' + missing.join(', ')
      );
    }
    try {
      const cutsStat = Module.FS.stat(`/${ASSET_PREFIX}/anim/cuts.img`);
      if (cutsStat && cutsStat.size > 0 && cutsStat.size < 1_000_000) {
        throw new Error(
          `anim/cuts.img too small (${cutsStat.size} bytes) — needs archive.`
        );
      }
      if (cutsStat) console.log(`[regta3] cuts.img ok: ${cutsStat.size} bytes`);
    } catch (err) {
      if (String(err.message || err).includes('too small')) throw err;
      /* not in VFS yet — background prefetch delivers it */
    }
    prefetchAssetAsync('anim/cuts.img');
  },
  onAbort(what) {
    showDiagError('WASM abort: ' + what + '\n[frame: ' + frameIndex + ', sync calls: ' + syncCallCount + ']\n' + syncCallLog.slice(-10).join('\n'));
  },
  prefetchFirstMissionAudio,
  loadAsyncFile,
  getAsyncFileStatus,
  reportLoadProgress(current, total) {
    const now = performance.now();
    if (current >= total) {
      if (reportLoadProgressShown) {
        reportLoadProgressShown = false;
        setStatus('');
        setProgress(0, 0);
        setTouchDownloadState(false);
      }
      return;
    }
    if (now - reportLoadProgressLast < 100) return;
    reportLoadProgressLast = now;
    reportLoadProgressShown = true;
    setTouchDownloadState(true);
    setStatus(`Loading models: ${current}/${total}`);
    setProgress(current, total);
  },
  getAsyncUrl(file, onload, onerror) {
    const promise = resolveAsyncUrl(file);
    if (typeof onload === 'function') {
      promise.then(onload).catch((err) => {
        if (typeof onerror === 'function') onerror(err);
      });
      return;
    }
    return promise;
  },
  async mainCalled() {
    Module.FS.mkdirTree('/' + ASSET_PREFIX);
    unlockWebAudio();
    await Module.initFS();
    setStatus('Starting engine...');
    installHangWatchdog();
    if (typeof Module.callMain === 'function') {
      Module.callMain();
    } else if (typeof Module._async_main === 'function') {
      Module._async_main();
    } else {
      throw new Error('callMain / _async_main not found in WASM');
    }
    if (!worldLoadComplete) {
      setStatus('Loading menu...');
      // Safety fallback: once the engine loop is running, reveal the game menu
      setTimeout(() => {
        markGameStarted();
      }, 1500);
    }
  },
};

window.Module = Module;

/* Worker-based hang detector — rAF/setInterval die with the main thread.
 * Installed when the engine starts (mainCalled), not at page load: before Play
 * nothing runs, and Play opens the sponsor tab, which hides this page and stops
 * rAF, so a page-load watchdog reported false hangs over real failure messages.
 * Time while the page is hidden is not counted either (rAF never runs then). */
let hangWatchdogInstalled = false;
function installHangWatchdog() {
  if (hangWatchdogInstalled) return;
  hangWatchdogInstalled = true;
  try {
    // A message is a heartbeat; its value says whether the page is hidden.
    const src = `
      let last = Date.now();
      let hidden = false;
      onmessage = (ev) => { last = Date.now(); hidden = ev.data === 1; };
      setInterval(() => {
        const gap = Date.now() - last;
        if (!hidden && gap > 5000) postMessage(gap);
      }, 1000);
    `;
    const blob = new Blob([src], { type: 'application/javascript' });
    const worker = new Worker(URL.createObjectURL(blob));
    const beatNow = () => {
      try { worker.postMessage(document.hidden ? 1 : 0); } catch (_) {}
    };
    let lastWarn = 0;
    worker.onmessage = (ev) => {
      if (document.hidden) return;
      const gap = ev.data | 0;
      const now = Date.now();
      if (now - lastWarn < 8000) return;
      lastWarn = now;
      console.warn('[regta3] HARD HANG suspected:', gap + 'ms');
      showDiagError(
        `Hard hang ~${Math.round(gap / 1000)}s (main thread blocked).\n` +
        `syncCalls=${syncCallCount} lastSlow=${lastSlowEnsure || '-'}\n` +
        syncCallLog.slice(-12).join('\n')
      );
    };
    document.addEventListener('visibilitychange', beatNow);
    function beat() {
      beatNow();
      requestAnimationFrame(beat);
    }
    requestAnimationFrame(beat);
  } catch (err) {
    console.warn('[regta3] hang watchdog unavailable:', err && err.message ? err.message : err);
  }
}

/** Load a classic script once, on demand (used for the heavy glue + manifest). */
const loadedScripts = new Set();
function loadScriptOnce(src) {
  if (loadedScripts.has(src)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    // packages.js is redirected to the R2 host, which serves only requests with our Origin or Referer. A plain script
    // sends no Origin, and school filters on Chromebooks strip the Referer (Dec 2026), so ask with CORS: the browser
    // then sends our Origin, and the host allows it by CORS.
    el.crossOrigin = 'anonymous';
    el.src = src;
    el.async = false;
    el.onload = () => { loadedScripts.add(src); resolve(); };
    el.onerror = () => reject(new Error('Failed to load ' + src));
    document.body.appendChild(el);
  });
}

/**
 * One tab at a time runs GTA III. A running tab flushes its whole save folder to IndexedDB (FS.syncfs) every 20 s and
 * when hidden, and Emscripten's flush deletes every stored file that tab does not have and rewrites every one whose
 * time differs: with the game open in two tabs, a save made in one was deleted or reverted by the other's next flush
 * (Dec 9 2026 audit). The lock is held until the tab closes. Resolves with a function that lets go (for tests), or
 * null while another tab holds it; a browser without Web Locks plays as before.
 */
function holdTabLock(locks, name) {
  const free = () => Promise.resolve();
  if (!locks || typeof locks.request !== 'function') return Promise.resolve(free);
  return new Promise((resolve) => {
    let letGo = null;
    const held = locks.request(name, { ifAvailable: true }, (lock) => {
      if (!lock) {
        resolve(null);
        return undefined;
      }
      resolve(() => {
        letGo();
        return held;
      });
      return new Promise((release) => { letGo = release; });
    });
    held.catch(() => resolve(free));
  });
}

async function bootGame() {
  if (bootStarted) return;
  bootStarted = true;

  document.body.classList.add('gameIsStarted');
  const introContainer = document.querySelector('.intro-container');
  if (introContainer) {
    introContainer.hidden = false;
    introContainer.style.opacity = '1';
  }
  dismissLauncher();

  if (!(await holdTabLock(navigator.locks, 'wasmarcade-gta3-saves'))) {
    window.GTALoaderUI.fail('GTA III is already running in another tab. Close that tab, then reload this page.');
    bootStarted = false;
    return;
  }

  installGestureUnlock();
  installPointerLockErrorSwallow();
  installTouchControls();
  unlockWebAudio();

  try {
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      if (typeof type === 'string' && type.indexOf('webgl') !== -1) {
        const safeAttrs = Object.assign({
          preserveDrawingBuffer: false,
          powerPreference: 'high-performance',
        }, attrs || {});
        if (isMobile || isTouch) {
          delete safeAttrs.desynchronized;
        }
        /* If GLFW did not specify, prefer MSAA on for sharper edges. */
        if (safeAttrs.antialias === undefined)
          safeAttrs.antialias = true;
        let ctx = null;
        try {
          ctx = origGetContext.call(this, type, safeAttrs);
        } catch (_) {}
        if (ctx) return ctx;
        return origGetContext.call(this, type, attrs);
      }
      return origGetContext.call(this, type, attrs);
    };

    // The Emscripten glue (533 KB) and the package manifest (135 KB) are only
    // needed once the player starts, so they load here instead of blocking
    // every page view. The manifest is stamped like the loaders: /gta3sky is
    // immutable for a year, so an unstamped URL kept serving an old manifest
    // (and its offsets) after a package rebuild. The chunks themselves stay
    // unversioned, so a loader edit never re-downloads them.
    setStatus('Loading engine…', 5);
    await loadScriptOnce(vq('/gta3sky/packages.js'));
    await loadScriptOnce(vq('/games/gta3/index.js'));

    setStatus('Loading WebAssembly engine...', 20);
    if (typeof createRe3Module !== 'function') {
      throw new Error('createRe3Module not found — check /games/gta3/index.js');
    }
    const failed = new Promise((_, reject) => { engineStartFailed = reject; });
    await Promise.race([createRe3Module(Module), failed]);
    await Module.mainCalled();
  } catch (err) {
    console.error(err);
    window.GTALoaderUI.fail(startFailureMessage(err));
    bootStarted = false;
  }
}

window.__startGTA3 = bootGame;
window.startGame = bootGame;
})();
