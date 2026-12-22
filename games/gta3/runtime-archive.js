(() => {
  'use strict';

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
    ...CHUNKS.map(name => '/gta3sky/' + name),
    '/games/gta3/re3.wasm'
  ];

  async function install() {
    const pkg = window.DATA_PACKAGE;
    if (!pkg || pkg.remote_package_size !== PACKAGE_SIZE ||
        !Array.isArray(pkg.chunks) || pkg.chunks.length !== CHUNKS.length) {
      throw new Error('The GTA III data manifest does not match this runtime.');
    }
    const status = document.getElementById('status');
    if (status) status.textContent = 'Checking published GTA III runtime files…';

    for (const path of REQUIRED) {
      let response;
      try {
        response = await fetch(path, { method: 'HEAD', cache: 'no-store' });
      } catch (_) {
        throw new Error('Could not check ' + path + '. Reload the page and check your connection.');
      }
      if (!response.ok) {
        throw new Error('Runtime file is not published yet: ' + path +
          '. Open the repository Actions tab and run “Publish GTA III runtime”.');
      }
    }
    if (status) status.textContent = 'Runtime files found. Starting engine…';
    if (window.GTALoaderUI && typeof window.GTALoaderUI.setProgress === 'function') {
      window.GTALoaderUI.setProgress(100);
    }
  }

  window.GTA3RuntimeArchive = { install };
})();
