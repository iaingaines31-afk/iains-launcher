(() => {
  'use strict';
  const message = document.getElementById('status-message');
  const status = document.getElementById('runtime-status');
  const instructions = document.getElementById('setup-instructions');
  const heading = document.getElementById('unavailable-heading');
  const detail = document.getElementById('unavailable-detail');
  const ready = document.getElementById('ready-instructions');
  const play = document.getElementById('play');
  const recheck = document.getElementById('recheck');
  const paths = [
    ['runtime/web/index.html', /text\/html/i],
    ['runtime/web/build/re3_wasm.js', /(?:java|ecma)script/i],
    ['runtime/web/build/re3_wasm.wasm', /application\/wasm/i],
    ['runtime/web/asset-manifest.json', /application\/json/i],
    ...['vfs.js', 'saves.js', 'input.js', 'perf.js', 'boot.js', 'launcher.js']
      .map(file => ['runtime/web/' + file, /(?:java|ecma)script/i])
  ];
  async function checkFile([path, mime]) {
    const response = await fetch(path, {method: 'HEAD', cache: 'no-store'});
    if (!response.ok || !mime.test(response.headers.get('content-type') || '')) {
      throw new Error(path + ' is missing or served with the wrong content type.');
    }
  }
  function unavailable(title, explanation) {
    heading.textContent = title;
    detail.textContent = explanation;
    message.textContent = title;
  }
  async function check() {
    recheck.disabled = true;
    status.classList.remove('ready');
    message.textContent = 'Checking Windows PC and game runtime…';
    instructions.hidden = false;
    ready.hidden = true;
    play.hidden = true;
    try {
      const platform = navigator.userAgentData?.platform || navigator.platform || '';
      if (!/^Win/i.test(platform)) {
        unavailable('Windows PC only', 'This version of Iain’s Launcher is currently made for Windows 10/11 PCs. Chromebook and other operating systems are not supported yet.');
        return;
      }
      if (location.protocol === 'file:') {
        unavailable('Open the hosted website', 'The game cannot load WebAssembly from a downloaded HTML file. Open the launcher at its HTTP or HTTPS website address.');
        return;
      }
      if (typeof WebAssembly !== 'object') {
        unavailable('WebAssembly is unavailable', 'Try an up-to-date version of Chrome or Edge with WebAssembly enabled.');
        return;
      }
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2');
      if (!gl) {
        unavailable('WebGL 2 is unavailable', 'Enable hardware acceleration in your browser and try again on a compatible Windows PC.');
        return;
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      await Promise.all(paths.map(checkFile));
      status.classList.add('ready');
      message.textContent = 'Windows PC supported · Runtime files found';
      instructions.hidden = true;
      ready.hidden = false;
      play.hidden = false;
    } catch (error) {
      unavailable('Game runtime not published yet', 'The website owner still needs to publish the compatible browser runtime, or correct its hosting settings. Please try again later.');
    } finally {
      recheck.disabled = false;
    }
  }
  recheck.addEventListener('click', check);
  check();
})();