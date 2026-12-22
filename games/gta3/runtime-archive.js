(() => {
  'use strict';

  const CACHE_NAME = 'gta3-chunks-116440535';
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
  let selectedFile = null;

  function setStatus(message, percent) {
    const el = document.getElementById('status');
    if (el) el.textContent = message;
    if (window.GTALoaderUI && typeof window.GTALoaderUI.setProgress === 'function' &&
        typeof percent === 'number') window.GTALoaderUI.setProgress(percent);
  }

  function filePaths() {
    return [...CHUNKS.map(name => BASE_PATH + '/gta3sky/' + name), BASE_PATH + '/games/gta3/re3.wasm'];
  }

  async function hasCachedPackage() {
    try {
      if (!('caches' in window)) return false;
      const cache = await caches.open(CACHE_NAME);
      const found = await Promise.all(
        filePaths().map(path => cache.match(new URL(path, location.href).href))
      );
      return found.every(Boolean);
    } catch (_) {
      return false;
    }
  }

  function findEOCD(view) {
    const min = Math.max(0, view.byteLength - 22 - 65535);
    for (let i = view.byteLength - 22; i >= min; i--) {
      if (view.getUint32(i, true) === 0x06054b50) return i;
    }
    throw new Error('That file is not a valid ZIP archive.');
  }

  function parseZip(buffer) {
    const view = new DataView(buffer);
    const decoder = new TextDecoder();
    const end = findEOCD(view);
    const entryCount = view.getUint16(end + 10, true);
    const centralOffset = view.getUint32(end + 16, true);
    const entries = new Map();
    let cursor = centralOffset;

    for (let i = 0; i < entryCount; i++) {
      if (view.getUint32(cursor, true) !== 0x02014b50) {
        throw new Error('The ZIP file directory is damaged.');
      }
      const flags = view.getUint16(cursor + 8, true);
      const method = view.getUint16(cursor + 10, true);
      const compressedSize = view.getUint32(cursor + 20, true);
      const uncompressedSize = view.getUint32(cursor + 24, true);
      const nameLength = view.getUint16(cursor + 28, true);
      const extraLength = view.getUint16(cursor + 30, true);
      const commentLength = view.getUint16(cursor + 32, true);
      const localOffset = view.getUint32(cursor + 42, true);
      const name = decoder.decode(new Uint8Array(buffer, cursor + 46, nameLength));
      if (flags & 1) throw new Error('The ZIP is encrypted. Please choose an unencrypted ZIP.');
      if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff ||
          localOffset === 0xffffffff) {
        throw new Error('ZIP64 archives are not supported by this player.');
      }
      if (view.getUint32(localOffset, true) !== 0x04034b50) {
        throw new Error('The ZIP contains a damaged file header.');
      }
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
      const baseName = name.replace(/\\/g, '/').split('/').pop().toLowerCase();
      if (baseName) {
        entries.set(baseName, { name, method, compressedSize, uncompressedSize, dataOffset });
      }
      cursor += 46 + nameLength + extraLength + commentLength;
    }
    return entries;
  }

  async function unpackEntry(buffer, entry) {
    if (entry.method === 0) {
      return new Uint8Array(buffer, entry.dataOffset, entry.compressedSize).slice();
    }
    if (entry.method !== 8) {
      throw new Error('Unsupported ZIP compression for ' + entry.name + '. Use standard ZIP/Deflate compression.');
    }
    if (typeof DecompressionStream !== 'function') {
      throw new Error('Update Chrome or Edge to unpack this ZIP in your browser.');
    }
    const compressed = new Uint8Array(buffer, entry.dataOffset, entry.compressedSize);
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const result = new Uint8Array(await new Response(stream).arrayBuffer());
    if (result.byteLength !== entry.uncompressedSize) {
      throw new Error('The extracted size did not match for ' + entry.name + '.');
    }
    return result;
  }

  async function install() {
    const pkg = window.DATA_PACKAGE;
    if (!pkg || pkg.remote_package_size !== PACKAGE_SIZE ||
        !Array.isArray(pkg.chunks) ||
        pkg.chunks.length !== CHUNKS.length ||
        pkg.chunks.some((name, i) => name !== CHUNKS[i])) {
      throw new Error('The GTA III data manifest does not match this runtime.');
    }
    if (!('caches' in window)) {
      throw new Error('This browser does not support the storage needed by the game.');
    }

    const cache = await caches.open(CACHE_NAME);
    const paths = filePaths();
    const cached = await Promise.all(
      paths.map(path => cache.match(new URL(path, location.href).href))
    );
    if (cached.every(Boolean)) {
      setStatus('Using the runtime already saved in this browser…', 100);
      return;
    }
    if (!selectedFile) {
      throw new Error('Choose a local ZIP containing the six GTA III data chunks and re3.wasm, then press Play again.');
    }

    setStatus('Reading your local runtime ZIP…', 4);
    const buffer = await selectedFile.arrayBuffer();
    const entries = parseZip(buffer);
    const files = [];
    let total = 0;

    for (let i = 0; i < CHUNKS.length; i++) {
      const name = CHUNKS[i];
      const entry = entries.get(name.toLowerCase());
      if (!entry) throw new Error('Your ZIP is missing ' + name + '.');
      const bytes = await unpackEntry(buffer, entry);
      files.push({ path: '/gta3sky/' + name, bytes });
      total += bytes.byteLength;
      setStatus('Preparing local data files… ' + (i + 1) + '/' + CHUNKS.length,
        5 + Math.round(((i + 1) / 7) * 80));
    }

    const wasmEntry = entries.get('re3.wasm');
    if (!wasmEntry) throw new Error('Your ZIP is missing re3.wasm.');
    const wasm = await unpackEntry(buffer, wasmEntry);

    if (total !== PACKAGE_SIZE) {
      throw new Error('The six chunks total ' + total.toLocaleString() +
        ' bytes; this loader expects ' + PACKAGE_SIZE.toLocaleString() +
        '. Please choose the matching GTA III runtime ZIP.');
    }
    files.push({ path: '/games/gta3/re3.wasm', bytes: wasm });

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      await cache.put(
        new URL(file.path, location.href).href,
        new Response(file.bytes, {
          headers: { 'Content-Type': file.path.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' }
        })
      );
      setStatus('Saving runtime in this browser… ' + (i + 1) + '/' + files.length,
        85 + Math.round(((i + 1) / files.length) * 15));
    }
    selectedFile = null;
    setStatus('Runtime saved. Starting GTA III…', 100);
  }

  window.GTA3RuntimeArchive = {
    install,
    hasCachedPackage,
    setSelectedFile(file) { selectedFile = file || null; }
  };
})();
