(() => {
  const message = document.getElementById('status-message');
  const status = document.getElementById('runtime-status');
  const instructions = document.getElementById('setup-instructions');
  const ready = document.getElementById('ready-instructions');
  const play = document.getElementById('play');
  const recheck = document.getElementById('recheck');
  async function check() {
    recheck.disabled = true;
    message.textContent = 'Checking for the local runtime…';
    status.classList.remove('ready');
    instructions.hidden = false; ready.hidden = true; play.hidden = true;
    try {
      if (location.protocol === 'file:') throw new Error('Start the local server first.');
      const paths = ['runtime/web/index.html','runtime/web/build/re3_wasm.js','runtime/web/build/re3_wasm.wasm'];
      const answers = await Promise.all(paths.map(path => fetch(path, {method:'HEAD',cache:'no-store'})));
      const wasmType = answers[2].headers.get('content-type') || '';
      if (!answers.every(answer => answer.ok) || !wasmType.includes('application/wasm')) {
        throw new Error('The local WASM build is not installed yet.');
      }
      status.classList.add('ready');
      message.textContent = 'Runtime files detected.';
      instructions.hidden = true; ready.hidden = false; play.hidden = false;
    } catch (error) {
      message.textContent = error.message === 'Start the local server first.' ? error.message : 'Local runtime not available — complete the setup below.';
    } finally { recheck.disabled = false; }
  }
  recheck.addEventListener('click', check);
  check();
})();
