const PKG_SUBDIR_MAP: Record<string, string> = {
  'RobloxApp.zip': '.',
  'RobloxStudio.zip': '.',
  'Libraries.zip': '.',
  'LibrariesQt5.zip': '.',
  'redist.zip': '.',
  'WebView2.zip': '.',
  'ApplicationConfig.zip': 'ApplicationConfig',
  'BuiltInPlugins.zip': 'BuiltInPlugins',
  'BuiltInStandalonePlugins.zip': 'BuiltInStandalonePlugins',
  'Plugins.zip': 'Plugins',
  'StudioFonts.zip': 'StudioFonts',
  'shaders.zip': 'shaders',
  'ssl.zip': 'ssl',
  'content-avatar.zip': 'content/avatar',
  'content-configs.zip': 'content/configs',
  'content-fonts.zip': 'content/fonts',
  'content-models.zip': 'content/models',
  'content-qt_translations.zip': 'content/qt_translations',
  'content-sky.zip': 'content/sky',
  'content-sounds.zip': 'content/sounds',
  'content-textures2.zip': 'content/textures',
  'content-studio_svg_textures.zip': 'content/studio_svg_textures',
  'content-api-docs.zip': 'content/api_docs',
  'content-textures3.zip': 'PlatformContent/pc/textures',
  'content-terrain.zip': 'PlatformContent/pc/terrain',
  'content-platform-fonts.zip': 'PlatformContent/pc/fonts',
  'content-platform-dictionaries.zip':
    'PlatformContent/pc/shared_compression_dictionaries',
  'extracontent-scripts.zip': 'ExtraContent/scripts',
  'extracontent-luapackages.zip': 'ExtraContent/LuaPackages',
  'extracontent-translations.zip': 'ExtraContent/translations',
  'extracontent-models.zip': 'ExtraContent/models',
  'extracontent-textures.zip': 'ExtraContent/textures',
  'extracontent-places.zip': 'ExtraContent/places',
  'studiocontent-models.zip': 'StudioContent/models',
  'studiocontent-textures.zip': 'StudioContent/textures',
};

const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MiB per request (fast & resilient across Cloud Run proxies)

interface ManifestPkg {
  name: string;
  size: number;
  subdir: string;
}

interface CentralDirMeta {
  nameBytes: Uint8Array;
  method: number;
  modTime: number;
  modDate: number;
  crc32: number;
  compSize: number;
  uncompSize: number;
  localOffset: number;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function calcCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function parseManifest(text: string): ManifestPkg[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: ManifestPkg[] = [];
  for (let i = 0; i < lines.length; i++) {
    const name = lines[i];
    const subdir = PKG_SUBDIR_MAP[name];
    if (!subdir) continue;
    const rawSize = Number(lines[i + 2]);
    out.push({
      name,
      subdir,
      size: Number.isFinite(rawSize) && rawSize > 0 ? rawSize : 0,
    });
  }
  return out;
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  attempts = 5
): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetch(url, init);
      if (res.ok || res.status === 206) return res;
      let detail = '';
      try {
        detail = (await res.text()).slice(0, 140).trim();
      } catch {
        // ignore
      }
      lastErr = new Error(detail ? `HTTP ${res.status} (${detail})` : `HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    if (attempt < attempts) {
      await new Promise((r) => setTimeout(r, Math.min(3000, 450 * attempt)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Network request failed');
}

async function downloadPackageInChunks(
  ver: string,
  pkg: ManifestPkg,
  onBytes: (delta: number) => void
): Promise<Uint8Array> {
  const url = `/api/roblox/pkg/${encodeURIComponent(ver)}/${encodeURIComponent(pkg.name)}`;

  if (pkg.size > 0 && pkg.size <= CHUNK_SIZE) {
    const res = await fetchWithRetry(url, { cache: 'no-store' });
    const buf = new Uint8Array(await res.arrayBuffer());
    onBytes(buf.byteLength);
    return buf;
  }

  // Probe total size if unknown, or fetch sequentially in 8 MiB ranges
  let totalSize = pkg.size;
  const parts: Uint8Array[] = [];
  let offset = 0;

  if (totalSize === 0) {
    const firstEnd = CHUNK_SIZE - 1;
    const firstRes = await fetchWithRetry(url, {
      cache: 'no-store',
      headers: { Range: `bytes=0-${firstEnd}` },
    });
    const firstChunk = new Uint8Array(await firstRes.arrayBuffer());
    onBytes(firstChunk.byteLength);
    parts.push(firstChunk);

    if (firstRes.status === 200) {
      return firstChunk;
    }
    const contentRange = firstRes.headers.get('Content-Range') || '';
    const match = contentRange.match(/\/(\d+)$/);
    if (!match) {
      return firstChunk;
    }
    totalSize = Number(match[1]);
    offset = firstChunk.byteLength;
  }

  // Download remaining ranges in batches of 3 chunks
  const ranges: Array<{ start: number; end: number; idx: number }> = [];
  let idx = parts.length;
  while (offset < totalSize) {
    const end = Math.min(totalSize - 1, offset + CHUNK_SIZE - 1);
    ranges.push({ start: offset, end, idx });
    offset = end + 1;
    idx++;
  }

  const allParts = new Array<Uint8Array>(parts.length + ranges.length);
  for (let i = 0; i < parts.length; i++) {
    allParts[i] = parts[i];
  }

  let cursor = 0;
  const workerCount = Math.min(2, ranges.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (true) {
        const current = cursor++;
        if (current >= ranges.length) break;
        const r = ranges[current];
        const res = await fetchWithRetry(url, {
          cache: 'no-store',
          headers: { Range: `bytes=${r.start}-${r.end}` },
        });
        const chunk = new Uint8Array(await res.arrayBuffer());
        onBytes(chunk.byteLength);
        allParts[r.idx] = chunk;
      }
    })
  );

  let mergedLen = 0;
  for (const p of allParts) mergedLen += p.byteLength;
  const merged = new Uint8Array(mergedLen);
  let writePos = 0;
  for (const p of allParts) {
    merged.set(p, writePos);
    writePos += p.byteLength;
  }
  return merged;
}

class ZipPacker {
  private readonly encoder = new TextEncoder();
  private readonly decoder = new TextDecoder('utf-8');
  private readonly seen = new Set<string>();
  private readonly parts: BlobPart[] = [];
  private readonly records: CentralDirMeta[] = [];
  private offset = 0;

  private appendBytes(bytes: Uint8Array) {
    this.parts.push(bytes as unknown as BlobPart);
    this.offset += bytes.byteLength;
  }

  private writeEntry(
    arcPath: string,
    method: number,
    modTime: number,
    modDate: number,
    crc32: number,
    compSize: number,
    uncompSize: number,
    payload: Uint8Array
  ) {
    if (this.seen.has(arcPath)) return;
    this.seen.add(arcPath);

    const nameBytes = this.encoder.encode(arcPath);
    const localOffset = this.offset;
    const lfh = new Uint8Array(30 + nameBytes.byteLength);
    const dv = new DataView(lfh.buffer);

    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true); // version needed
    dv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    dv.setUint16(8, method, true);
    dv.setUint16(10, modTime, true);
    dv.setUint16(12, modDate, true);
    dv.setUint32(14, crc32 >>> 0, true);
    dv.setUint32(18, compSize >>> 0, true);
    dv.setUint32(22, uncompSize >>> 0, true);
    dv.setUint16(26, nameBytes.byteLength, true);
    dv.setUint16(28, 0, true);
    lfh.set(nameBytes, 30);

    this.appendBytes(lfh);
    this.appendBytes(payload);

    this.records.push({
      nameBytes,
      method,
      modTime,
      modDate,
      crc32: crc32 >>> 0,
      compSize: compSize >>> 0,
      uncompSize: uncompSize >>> 0,
      localOffset,
    });
  }

  addTextFile(arcPath: string, content: string) {
    const bytes = this.encoder.encode(content);
    const now = new Date();
    const dosTime =
      ((now.getHours() & 0x1f) << 11) |
      ((now.getMinutes() & 0x3f) << 5) |
      ((now.getSeconds() >> 1) & 0x1f);
    const dosDate =
      (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
      (((now.getMonth() + 1) & 0x0f) << 5) |
      (now.getDate() & 0x1f);
    this.writeEntry(
      arcPath,
      0,
      dosTime,
      dosDate,
      calcCrc32(bytes),
      bytes.byteLength,
      bytes.byteLength,
      bytes
    );
  }

  mergeZipBuffer(zipBytes: Uint8Array, subdir: string) {
    const dv = new DataView(
      zipBytes.buffer,
      zipBytes.byteOffset,
      zipBytes.byteLength
    );

    const minPos = Math.max(0, zipBytes.byteLength - 65557);
    let eocdPos = -1;
    for (let i = zipBytes.byteLength - 22; i >= minPos; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocdPos = i;
        break;
      }
    }
    if (eocdPos < 0) {
      throw new Error('Corrupt package archive (missing EOCD)');
    }

    const cdCount = dv.getUint16(eocdPos + 10, true);
    let pos = dv.getUint32(eocdPos + 16, true);

    for (let idx = 0; idx < cdCount; idx++) {
      if (dv.getUint32(pos, true) !== 0x02014b50) {
        throw new Error('Corrupt package archive (bad central directory header)');
      }

      const method = dv.getUint16(pos + 10, true);
      const modTime = dv.getUint16(pos + 12, true);
      const modDate = dv.getUint16(pos + 14, true);
      const crc32 = dv.getUint32(pos + 16, true);
      const compSize = dv.getUint32(pos + 20, true);
      const uncompSize = dv.getUint32(pos + 24, true);
      const nameLen = dv.getUint16(pos + 28, true);
      const extraLen = dv.getUint16(pos + 30, true);
      const commentLen = dv.getUint16(pos + 32, true);
      const lfhOffset = dv.getUint32(pos + 42, true);

      const rawName = this.decoder.decode(
        zipBytes.subarray(pos + 46, pos + 46 + nameLen)
      );
      pos += 46 + nameLen + extraLen + commentLen;

      const rel = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
      if (!rel || rel.endsWith('/')) continue;

      const arcPath = subdir === '.' ? rel : `${subdir}/${rel}`;
      if (this.seen.has(arcPath)) continue;

      if (dv.getUint32(lfhOffset, true) !== 0x04034b50) {
        throw new Error('Corrupt package archive (bad local file header)');
      }
      const lfhNameLen = dv.getUint16(lfhOffset + 26, true);
      const lfhExtraLen = dv.getUint16(lfhOffset + 28, true);
      const dataStart = lfhOffset + 30 + lfhNameLen + lfhExtraLen;
      // Copy slice so the outer package buffer can be garbage-collected immediately
      const payload = zipBytes.slice(dataStart, dataStart + compSize);

      this.writeEntry(
        arcPath,
        method,
        modTime,
        modDate,
        crc32,
        compSize,
        uncompSize,
        payload
      );
    }
  }

  toBlob(): Blob {
    const cdOffset = this.offset;
    let cdByteSize = 0;

    for (const rec of this.records) {
      const cdh = new Uint8Array(46 + rec.nameBytes.byteLength);
      const dv = new DataView(cdh.buffer);
      dv.setUint32(0, 0x02014b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 20, true);
      dv.setUint16(8, 0x0800, true);
      dv.setUint16(10, rec.method, true);
      dv.setUint16(12, rec.modTime, true);
      dv.setUint16(14, rec.modDate, true);
      dv.setUint32(16, rec.crc32, true);
      dv.setUint32(20, rec.compSize, true);
      dv.setUint32(24, rec.uncompSize, true);
      dv.setUint16(28, rec.nameBytes.byteLength, true);
      dv.setUint16(30, 0, true);
      dv.setUint16(32, 0, true);
      dv.setUint16(34, 0, true);
      dv.setUint16(36, 0, true);
      dv.setUint32(38, 0, true);
      dv.setUint32(42, rec.localOffset >>> 0, true);
      cdh.set(rec.nameBytes, 46);

      this.appendBytes(cdh);
      cdByteSize += cdh.byteLength;
    }

    const eocd = new Uint8Array(22);
    const eocdDv = new DataView(eocd.buffer);
    eocdDv.setUint32(0, 0x06054b50, true);
    eocdDv.setUint16(4, 0, true);
    eocdDv.setUint16(6, 0, true);
    eocdDv.setUint16(8, this.records.length, true);
    eocdDv.setUint16(10, this.records.length, true);
    eocdDv.setUint32(12, cdByteSize >>> 0, true);
    eocdDv.setUint32(16, cdOffset >>> 0, true);
    eocdDv.setUint16(20, 0, true);
    this.appendBytes(eocd);

    return new Blob(this.parts, { type: 'application/zip' });
  }
}

export async function downloadPortableRobloxZip(
  target: 'player' | 'studio',
  onProgress: (info: {
    loadedBytes: number;
    totalBytes: number;
    percent: number;
    stage: string;
  }) => void
): Promise<string> {
  const isStudio = target === 'studio';
  const displayName = isStudio ? 'Roblox Studio' : 'Roblox';
  const filename = isStudio
    ? 'RobloxStudio_Portable.zip'
    : 'RobloxPlayer_Portable.zip';

  onProgress({
    loadedBytes: 0,
    totalBytes: 0,
    percent: 0,
    stage: `Checking latest ${displayName} version...`,
  });

  const verRes = await fetchWithRetry(
    `/api/roblox/version?target=${encodeURIComponent(target)}`,
    { cache: 'no-store' }
  );
  const verJson = (await verRes.json()) as { version?: string };
  const ver = verJson.version;
  if (!ver) {
    throw new Error('Could not resolve live Roblox version');
  }

  onProgress({
    loadedBytes: 0,
    totalBytes: 0,
    percent: 2,
    stage: `Preparing ${displayName} download...`,
  });

  const manifestRes = await fetchWithRetry(
    `/api/roblox/manifest/${encodeURIComponent(ver)}`,
    { cache: 'no-store' }
  );
  const manifestText = await manifestRes.text();
  const pkgs = parseManifest(manifestText);
  if (pkgs.length === 0) {
    throw new Error('Roblox package manifest was empty');
  }

  const totalBytes = pkgs.reduce((acc, p) => acc + p.size, 0);
  let loadedBytes = 0;

  const packer = new ZipPacker();
  // Download smaller packages first / larger packages in bounded order to keep RAM low
  const ordered = [...pkgs].sort((a, b) => a.size - b.size);

  for (let i = 0; i < ordered.length; i++) {
    const pkg = ordered[i];
    const zipBytes = await downloadPackageInChunks(ver, pkg, (delta) => {
      loadedBytes += delta;
      const pct =
        totalBytes > 0
          ? Math.min(96, Math.round((loadedBytes / totalBytes) * 94) + 2)
          : Math.min(96, Math.round(((i + 1) / ordered.length) * 94) + 2);
      const mbDone = (loadedBytes / (1024 * 1024)).toFixed(1);
      const mbTotal =
        totalBytes > 0 ? (totalBytes / (1024 * 1024)).toFixed(0) : '?';
      onProgress({
        loadedBytes,
        totalBytes,
        percent: pct,
        stage: `Downloading ${displayName}: ${pct}% (${mbDone} / ${mbTotal} MB)`,
      });
    });

    packer.mergeZipBuffer(zipBytes, pkg.subdir);
  }

  onProgress({
    loadedBytes,
    totalBytes,
    percent: 98,
    stage: `Finalizing ${displayName}...`,
  });

  packer.addTextFile(
    'AppSettings.xml',
    '<?xml version="1.0" encoding="UTF-8"?><Settings><ContentFolder>content</ContentFolder><BaseUrl>http://www.roblox.com</BaseUrl></Settings>'
  );

  const exeName = isStudio ? 'RobloxStudioBeta.exe' : 'RobloxPlayerBeta.exe';
  const arg = isStudio ? '' : ' --app';
  const vbs =
    `Set sh = CreateObject("WScript.Shell")\r\n` +
    `Set fso = CreateObject("Scripting.FileSystemObject")\r\n` +
    `sh.Environment("Process")("__COMPAT_LAYER") = "RunAsInvoker"\r\n` +
    `dir = fso.GetParentFolderName(WScript.ScriptFullName)\r\n` +
    `sh.Run Chr(34) & dir & "\\${exeName}" & Chr(34) & "${arg}", 1, False\r\n`;
  packer.addTextFile('Play_Roblox_Bypass.vbs', vbs);

  const blob = packer.toBlob();
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);

  onProgress({
    loadedBytes: totalBytes || loadedBytes,
    totalBytes: totalBytes || loadedBytes,
    percent: 100,
    stage: `Downloaded ${displayName}! Extract all and open Play_Roblox_Bypass.vbs or ${exeName}.`,
  });

  return filename;
}
