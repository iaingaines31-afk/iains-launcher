(() => {
  'use strict';
  const message = document.getElementById('status-message');
  const status = document.getElementById('runtime-status');
  const heading = document.getElementById('unavailable-heading');
  const detail = document.getElementById('unavailable-detail');
  const ready = document.getElementById('ready-instructions');
  const missingWrap = document.getElementById('missing-files-wrap');
  const missingList = document.getElementById('missing-files');
  const start = document.getElementById('start-game');
  const recheck = document.getElementById('recheck');
  const siteBase = new URL('../../', window.location.href);
  const files = [
    ['games/loader-ui.js', 'JavaScript'],
    ['games/gta3/game.js', 'JavaScript'],
    ['games/gta3/index.js', 'Emscripten JavaScript glue'],
    ['games/gta3/gamepad-emulator.js', 'Gamepad helper'],
    ['games/gta3/re3.wasm', 'WebAssembly engine'],
    ['games/gta3/preload_files.list', 'Preload list'],
    ['games/gta3/warm.json', 'Warm-up list'],
    ['gta3sky/packages.js', 'Data-package manifest'],
    ...Array.from({length: 6}, (_, i) => ['gta3sky/gta3-data.data.0' + i, 'Data-package chunk'])
  ];
  function show(title, explanation, isError = true) {
    heading.textContent = title;
    detail.textContent = explanation;
    message.textContent = title;
    status.classList.toggle('ready', !isError);
    status.classList.toggle('error', isError);
  }
  async function checkOne([path, kind]) {
    const url = new URL(path, siteBase);
    const response = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    if (!response.ok) throw new Error(path);
    if (path.endsWith('.wasm')) {
      const type = (response.headers.get('content-type') || '').toLowerCase();
      if (!type.includes('application/wasm')) throw new Error(path + ' (wrong MIME type; expected application/wasm)');
    }
    const length = response.headers.get('content-length');
    if (length === '0') throw new Error(path + ' (empty file)');
    return path;
  }
  async function check() {
    recheck.disabled = true;
    start.hidden = true;
    start.disabled = true;
    ready.hidden = true;
    missingWrap.hidden = true;
    missingList.replaceChildren();
    show('Checking runtime files…', 'Checking Windows support, WebAssembly, WebGL 2 and the hosted runtime.');
    try {
      const platform = navigator.userAgentData?.platform || navigator.platform || '';
      if (!/^Win/i.test(platform)) {
        show('Windows PC only', 'This launcher build currently targets Windows 10/11 desktop PCs.');
        return;
      }
      if (location.protocol === 'file:') {
        show('Open the hosted website', 'Open the launcher through its HTTPS website address, not as a downloaded HTML file.');
        return;
      }
      if (typeof WebAssembly !== 'object') {
        show('WebAssembly unavailable', 'Use an up-to-date Chrome or Edge browser.');
        return;
      }
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2');
      if (!gl) {
        show('WebGL 2 unavailable', 'Enable browser hardware acceleration and update your graphics drivers.');
        return;
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const results = await Promise.all(files.map(async file => {
        try { await checkOne(file); return null; }
        catch (error) { return error.message || file[0]; }
      }));
      const missing = results.filter(Boolean);
      if (missing.length) {
        show('GTA III runtime is incomplete', 'The old runtime check has been replaced. The WASM Arcade loader files are now wired in, but the files listed below still need to be hosted.');
        missing.forEach(path => {
          const li = document.createElement('li');
          li.textContent = path;
          missingList.appendChild(li);
        });
        missingWrap.hidden = false;
        return;
      }
      show('Runtime files found', 'All required loader, engine and data-package files are reachable.', false);
      ready.hidden = false;
      start.hidden = false;
      start.disabled = false;
    } catch (error) {
      show('Could not check runtime', error.message || 'Network error while checking files.');
    } finally {
      recheck.disabled = false;
    }
  }
  recheck.addEventListener('click', check);
  check();
})();