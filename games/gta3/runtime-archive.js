(() => {
  'use strict';

  const ARCHIVE_URL = 'https://github.com/iaingaines31-afk/iains-launcher/releases/download/gta3-runtime/gta3-data.data.zip';
  const CACHE_NAME = 'gta3-chunks-116440535';
  const PACKAGE_SIZE = 116440535;
  const CHUNKS = [
    'gta3-data.data.00',
    'gta3-data.data.01',
    'gta3-data.data.02',
    'gta3-data.data.03',
    'gta3-data.data.04',
    'gta3-data.data.05'
  ];
  const WASM = 're3.wasm';

  function status(message, percent) {
    const el = document.getElementById('status');
    if (el) el.textContent = message;
    if (window.GTALoaderUI && typeof window.GTALoaderUI.setProgress === 'function' &&
        typeof percent === 'number') {
      window.GTALoaderUI.setProgress(percent);
    }
  }

  function findEndOfCentralDirectory(view) {
    const min = Math.max(0, view.byteLength - 22 - 65535);
    for (let i = view.byteLength - 22; i >= min; i--) {
      if (view.getUint32(i, true) === 0x06054b50) return i;
    }
    throw new Error('The runtime download is not a valid ZIP archive.');
  }

  function readZipEntries(buffer) {
    const view = new DataView(buffer);
    const decoder = new TextDecoder();
    const eocd = findEndOfCentralDirectory(view);
    const entryCount = view.getUint16(eocd + 10, true);
    const centralOffset = view.getUint32(eocd + 16, true);
    const entries = new Map();
    let cursor = centralOffset;

    for (let i = 0; i < entryCount; i++) {
      if (view.getUint32(cursor, true) !== 0x02014b50) {
        throw new Error('The runtime ZIP has a damaged file directory.');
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
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
      const baseName = name.replace(/\\/g, '/').split('/').pop().toLowerCase();

      if (!(flags & 1) && baseName) {
        entries.set(baseName, {
          name,
          method,
          compressedSize,
          uncompressedSize,
          dataOffset
        });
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
      throw new Error('Unsupported ZIP compression method for ' + entry.name + '. Re-create the ZIP using standard Windows ZIP compression.');
    }
    if (typeof DecompressionStream !== 'function') {
      throw new Error('This browser cannot unpack the runtime ZIP. Update Chrome or Edge.');
    }
    const compressed = new Uint8Array(buffer, entry.dataOffset, entry.compressedSize);
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const unpacked = new Uint8Array(await new Response(stream).arrayBuffer());
    if (unpacked.byteLength !== entry.uncompressedSize) {
      throw new Error('A runtime file failed its ZIP size check: ' + entry.name);
    }
    return unpacked;
  }

  async function install() {
    if (!('caches' in window)) {
      throw new Error('This browser does not support the storage needed for the GTA III runtime.');
    }

    const pkg = window.DATA_PACKAGE;
    if (!pkg || pkg.remote_package_size !== PACKAGE_SIZE ||
        !Array.isArray(pkg.chunks) || pkg.chunks.length !== CHUNKS.length) {
      throw new Error('The GTA III package manifest does not match the uploaded runtime archive.');
    }

    const cache = await caches.open(CACHE_NAME);
    const paths = [...CHUNKS.map(name => '/gta3sky/' + name), '/games/gta3/re3.wasm'];
    const existing = await Promise.all(paths.map(path => cache.match(new URL(path, location.href).href)));
    if (existing.every(Boolean)) {
      status('Runtime already cached. Starting engine…', 100);
      return;
    }

    status('Downloading GTA III runtime archive…', 3);
    let response;
    try {
      response = await fetch(ARCHIVE_URL, { mode: 'cors', credentials: 'omit', cache: 'no-store' });
    } catch (error) {
      throw new Error('GitHub blocked the browser from reading the runtime ZIP. The release asset needs browser CORS access.');
    }
    if (!response.ok) {
      throw new Error('Could not download the GTA III runtime ZIP (HTTP ' + response.status + ').');
    }

    const zipBuffer = await response.arrayBuffer();
    status('Unpacking GTA III data files…', 8);
    const entries = readZipEntries(zipBuffer);
    let total = 0;

    for (let i = 0; i < CHUNKS.length; i++) {
      const name = CHUNKS[i];
      const entry = entries.get(name.toLowerCase());
      if (!entry) throw new Error('The ZIP is missing ' + name + '.');
      const bytes = await unpackEntry(zipBuffer, entry);
      total += bytes.byteLength;
      await cache.put(
        new URL('/gta3sky/' + name, location.href).href,
        new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } })
      );
      status('Preparing runtime data… ' + (i + 1) + '/' + CHUNKS.length,
        10 + Math.round(((i + 1) / (CHUNKS.length + 1)) * 80));
    }

    const wasmEntry = entries.get(WASM);
    if (!wasmEntry) throw new Error('The ZIP is missing re3.wasm.');
    const wasmBytes = await unpackEntry(zipBuffer, wasmEntry);
    await cache.put(
      new URL('/games/gta3/re3.wasm', location.href).href,
      new Response(wasmBytes, { headers: { 'Content-Type': 'application/wasm' } })
    );

    if (total !== PACKAGE_SIZE) {
      await Promise.all(paths.map(path => cache.delete(new URL(path, location.href).href)));
      throw new Error('The six data chunks add up to ' + total + ' bytes; expected ' + PACKAGE_SIZE + '. The uploaded ZIP may be incomplete.');
    }
    status('Runtime prepared. Starting engine…', 100);
  }

  window.GTA3RuntimeArchive = { install };
})();