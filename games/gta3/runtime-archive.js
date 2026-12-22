(() => {
  'use strict';

  const BASE_PATH = '/iains-launcher';
  const PACKAGE_SIZE = 116440535;
  const CHUNKS = [
    'gta3-data.data.00',
    'gta3-data.data.01',
    'gta3-data.data.02',
    'gta3-data.data.03',
    'gta3-data.data.04',
    'gta3-data.data.05'
  ];
  const REQUIRED = [
    ...CHUNKS.map(name => BASE_PATH + '/gta3sky/' + name),
    BASE_PATH + '/games/gta3/re3.wasm'
  ];

  function setStatus(message) {
    const el = document.getElementById('status');
    if (el) el.textContent = message;
  }

  async function install() {
    const pkg = window.DATA_PACKAGE;
    if (!pkg || pkg.remote_package_size !== PACKAGE_SIZE ||
        !Array.isArray(pkg.chunks) ||
        pkg.chunks.length !== CHUNKS.length ||
        pkg.chunks.some((name, i) => name !== CHUNKS[i])) {
      throw new Error('The GTA III data manifest does not match this runtime.');
    }

    setStatus('Checking GTA III files hosted on GitHub Pages…');
    for (const path of REQUIRED) {
      let response;
      try {
        response = await fetch(path, { method: 'HEAD', cache: 'no-store' });
      } catch (_) {
        throw new Error('Could not reach ' + path + '. Check your connection and reload.');
      }
      if (!response.ok) {
        throw new Error('GitHub Pages is missing ' + path +
          '. Run the “Publish GTA III runtime” workflow in your GitHub repository first.');
      }
    }
    setStatus('GitHub runtime files found. Starting GTA III…');
    if (window.GTALoaderUI && typeof window.GTALoaderUI.setProgress === 'function') {
      window.GTALoaderUI.setProgress(100);
    }
  }

  async function hasHostedPackage() {
    try {
      const responses = await Promise.all(
        REQUIRED.map(path => fetch(path, { method: 'HEAD', cache: 'no-store' }))
      );
      return responses.every(response => response.ok);
    } catch (_) {
      return false;
    }
  }

  window.GTA3RuntimeArchive = { install, hasHostedPackage };
})();
