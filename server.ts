import 'dotenv/config';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import express from 'express';
import type { Request, Response } from 'express';
import { GameAccountHub } from './server/gameServer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type RawCatalogTuple = [
  title: string,
  category: string,
  engine: string,
  portals: string[],
  urls: string[]
];

interface ServerGameRecord {
  id: string;
  slug: string;
  title: string;
  category: string;
  engine: string;
  urls: string[];
}

interface LaunchTokenEntry {
  url: string;
  expiresAt: number;
  usesLeft: number;
}

interface GameRequestItem {
  id: string;
  name: string;
  note?: string;
  votes: number;
  createdAt: string;
}

const CATALOG_PATH = path.join(__dirname, 'server', 'data', 'ahmad_games_catalog.json');
const GAME_REQUESTS_PATH = path.join(__dirname, 'server', 'data', 'game_requests.json');

function loadGameRequests(): GameRequestItem[] {
  try {
    if (!fs.existsSync(GAME_REQUESTS_PATH)) return [];
    const raw = fs.readFileSync(GAME_REQUESTS_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is GameRequestItem =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.votes === 'number'
    );
  } catch {
    return [];
  }
}

let gameRequests: GameRequestItem[] = loadGameRequests();

function saveGameRequests() {
  try {
    fs.mkdirSync(path.dirname(GAME_REQUESTS_PATH), { recursive: true });
    fs.writeFileSync(GAME_REQUESTS_PATH, JSON.stringify(gameRequests, null, 2), 'utf-8');
  } catch {
    // Ignore write failures on read-only filesystems while keeping in-memory list live
  }
}

function getSortedGameRequests(): GameRequestItem[] {
  return [...gameRequests].sort(
    (a, b) => b.votes - a.votes || b.createdAt.localeCompare(a.createdAt)
  );
}

const BULK_CDN_HOSTS = new Set([
  'games.crazygames.com',
  'www.viverse.com',
  'worlds.viverse.com',
  'www.retrogames.cc'
]);

interface DownloaderTargetSpec {
  installerUrl: string;
  filename: string;
  protocolUri?: string;
  resolver?: 'roblox-player' | 'roblox-studio' | 'tor-browser';
}

const DOWNLOADER_TARGETS: Record<string, DownloaderTargetSpec> = {
  player: {
    installerUrl: 'https://www.roblox.com/download/client?os=win',
    filename: 'RobloxPlayerInstaller.exe',
    protocolUri: 'roblox-player:1+launchmode:app',
    resolver: 'roblox-player'
  },
  studio: {
    installerUrl: 'https://www.roblox.com/download/studio',
    filename: 'RobloxStudioInstaller.exe',
    protocolUri: 'roblox-studio:1+launchmode:ide',
    resolver: 'roblox-studio'
  },
  brave: {
    installerUrl: 'https://laptop-updates.brave.com/latest/winx64',
    filename: 'BraveBrowserSetup.exe'
  },
  epic: {
    installerUrl: 'https://cdn.epicbrowser.com/EpicSetup.exe',
    filename: 'EpicSetup.exe'
  },
  'mullvad-browser': {
    installerUrl: 'https://mullvad.net/en/download/browser/win64/latest',
    filename: 'MullvadBrowserSetup.exe'
  },
  'tor-browser': {
    installerUrl: 'https://dist.torproject.org/torbrowser/16.0.1/tor-browser-windows-x86_64-portable-16.0.1.exe',
    filename: 'TorBrowser-Setup.exe',
    resolver: 'tor-browser'
  },
  avg: {
    installerUrl: 'https://cdn-download.avgbrowser.com/avg/avg_secure_browser_setup.exe',
    filename: 'avg_secure_browser_setup.exe'
  },
  comet: {
    installerUrl: 'https://browser-download.perplexity.ai/windows-installers/comet_installer_latest.exe',
    filename: 'comet_installer_latest.exe'
  },
  psiphon3: {
    installerUrl: 'https://s3.amazonaws.com/psiphon/web/mjr4-p23r-puwl/psiphon3.exe',
    filename: 'psiphon3.exe'
  },
  xvpn: {
    installerUrl: 'ms-windows-store://search/?query=xvpn',
    filename: 'X-VPN.exe',
    protocolUri: 'ms-windows-store://search/?query=xvpn'
  }
};

const ROBLOX_SETUP_MIRRORS = [
  'https://setup.rbxcdn.com',
  'https://setup-ak.rbxcdn.com',
  'https://s3.amazonaws.com/setup.roblox.com'
];

const robloxVersionCache = new Map<string, { version: string; expiresAt: number }>();
const ROBLOX_FALLBACK_VERSIONS: Record<'WindowsPlayer' | 'WindowsStudio64', string> = {
  WindowsPlayer: 'version-2c6fd5e09aaf4cfa',
  WindowsStudio64: 'version-8d7a1009c17e4ff8'
};

async function resolveDownloadUrl(target: string): Promise<{ url: string; filename: string; version?: string } | null> {
  const cfg = DOWNLOADER_TARGETS[target];
  if (!cfg) return null;

  if (cfg.resolver === 'roblox-player' || cfg.resolver === 'roblox-studio') {
    const isStudio = cfg.resolver === 'roblox-studio';
    const binaryType = isStudio ? 'WindowsStudio64' : 'WindowsPlayer';
    const exeName = isStudio ? 'RobloxStudioInstaller.exe' : 'RobloxPlayerInstaller.exe';
    const cached = robloxVersionCache.get(binaryType);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        url: `https://setup.rbxcdn.com/${cached.version}-${exeName}`,
        filename: exeName,
        version: cached.version
      };
    }

    const endpoints = [
      `https://clientsettings.roblox.com/v2/client-version/${binaryType}`,
      `https://clientsettingscdn.roblox.com/v2/client-version/${binaryType}`
    ];
    for (const endpoint of endpoints) {
      try {
        const res = await fetch(endpoint, {
          signal: AbortSignal.timeout(10_000),
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
        });
        if (res.ok) {
          const json = (await res.json()) as { clientVersionUpload?: string };
          if (json.clientVersionUpload) {
            robloxVersionCache.set(binaryType, {
              version: json.clientVersionUpload,
              expiresAt: Date.now() + 10 * 60_000
            });
            return {
              url: `https://setup.rbxcdn.com/${json.clientVersionUpload}-${exeName}`,
              filename: exeName,
              version: json.clientVersionUpload
            };
          }
        }
      } catch {
        // Try next client-version endpoint
      }
    }

    const fallbackVer = cached?.version || ROBLOX_FALLBACK_VERSIONS[binaryType];
    if (fallbackVer) {
      return {
        url: `https://setup.rbxcdn.com/${fallbackVer}-${exeName}`,
        filename: exeName,
        version: fallbackVer
      };
    }
  } else if (cfg.resolver === 'tor-browser') {
    try {
      const res = await fetch('https://aus1.torproject.org/torbrowser/update_3/release/downloads.json', {
        signal: AbortSignal.timeout(5000),
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
      });
      if (res.ok) {
        const json = (await res.json()) as {
          version?: string;
          downloads?: { win64?: { ALL?: { binary?: string } } };
        };
        const bin = json.downloads?.win64?.ALL?.binary;
        if (bin) {
          return {
            url: bin,
            filename: 'TorBrowser-Setup.exe',
            version: json.version
          };
        }
      }
    } catch {
      // Fallback to latest known version
    }
  }

  return { url: cfg.installerUrl, filename: cfg.filename };
}

function getServerOrigin(req: Request): string {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`;
}

function buildRobloxBypassCmd(
  isStudio: boolean,
  mode: 'open' | 'install',
  serverOrigin: string,
  preResolvedVersion?: string
): string {
  const targetExe = isStudio ? 'RobloxStudioBeta.exe' : 'RobloxPlayerBeta.exe';
  const launchArgs = isStudio ? '' : ' --app';
  const displayName = isStudio ? 'Roblox Studio' : 'Roblox Player';
  const portableFolderPrefix = isStudio ? 'RobloxStudio_Portable' : 'RobloxPlayer_Portable';

  if (mode === 'open') {
    return [
      '@echo off',
      'set "__COMPAT_LAYER=RunAsInvoker"',
      `title Ahmad Launcher - Force Open ${displayName}`,
      `echo Searching for ${displayName} (${targetExe})...`,
      '',
      ':: 1. Check extracted Portable ZIP folders in Downloads / Desktop / OneDrive / current folder',
      `for %%R in ("%~dp0" "%USERPROFILE%\\Downloads" "%USERPROFILE%\\Desktop" "%USERPROFILE%\\OneDrive\\Downloads" "%USERPROFILE%\\OneDrive\\Desktop") do (`,
      `  if exist "%%~R\\${targetExe}" (`,
      `    start "" "%%~R\\${targetExe}"${launchArgs}`,
      '    exit /b 0',
      '  )',
      `  for /d %%D in ("%%~R\\${portableFolderPrefix}*") do (`,
      `    if exist "%%~D\\${targetExe}" (`,
      `      start "" "%%~D\\${targetExe}"${launchArgs}`,
      '      exit /b 0',
      '    )',
      `    if exist "%%~D\\${portableFolderPrefix}\\${targetExe}" (`,
      `      start "" "%%~D\\${portableFolderPrefix}\\${targetExe}"${launchArgs}`,
      '      exit /b 0',
      '    )',
      '  )',
      ')',
      '',
      ':: 2. Check standard Roblox Versions folders (AppData Local & Program Files)',
      'for %%V in ("%LOCALAPPDATA%\\Roblox\\Versions" "%ProgramFiles%\\Roblox\\Versions" "%ProgramFiles(x86)%\\Roblox\\Versions") do (',
      '  if exist "%%~V" (',
      '    for /d %%D in ("%%~V\\*") do (',
      `      if exist "%%~D\\${targetExe}" (`,
      `        start "" "%%~D\\${targetExe}"${launchArgs}`,
      '        exit /b 0',
      '      )',
      '    )',
      '  )',
      ')',
      '',
      'echo.',
      `echo [!] ${displayName} (${targetExe}) was not found on this PC yet.`,
      `echo     Go to the Downloader tab, download ${portableFolderPrefix}.zip, and extract it first!`,
      'echo.',
      'pause',
      'exit /b 1',
      ''
    ].join('\r\n');
  }

  // Fallback install mode if requested directly
  const binaryType = isStudio ? 'WindowsStudio64' : 'WindowsPlayer';
  const safePreVer = (preResolvedVersion || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const psScript = [
    `$ErrorActionPreference = 'Stop'`,
    `$env:__COMPAT_LAYER = 'RunAsInvoker'`,
    `$ver = '${safePreVer}'`,
    `if (-not $ver) { $ver = (Invoke-RestMethod -Uri 'https://clientsettings.roblox.com/v2/client-version/${binaryType}').clientVersionUpload }`,
    `$out = Join-Path $env:USERPROFILE ('Downloads\\${portableFolderPrefix}.zip')`,
    `Invoke-WebRequest -Uri '${serverOrigin}/api/roblox/portable-zip?target=${isStudio ? 'studio' : 'player'}' -OutFile $out -UseBasicParsing`,
    `Write-Host ('Saved to ' + $out)`
  ].join('\r\n');
  const psBase64Utf8 = Buffer.from(psScript, 'utf8').toString('base64');

  return [
    '@echo off',
    'set "__COMPAT_LAYER=RunAsInvoker"',
    `title Ahmad Launcher - ${displayName}`,
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "$b=[Convert]::FromBase64String('${psBase64Utf8}');[IO.File]::WriteAllBytes('%TEMP%\\ahmad_rbx_run.ps1',$b)"`,
    'if exist "%TEMP%\\ahmad_rbx_run.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%TEMP%\\ahmad_rbx_run.ps1"',
    ''
  ].join('\r\n');
}

function buildGenericAppOpenerCmd(target: string, serverOrigin: string, exeName: string): string {
  const searchConfigs: Record<string, { paths: string[]; exes: string[]; glob?: string }> = {
    brave: {
      paths: [
        '%LOCALAPPDATA%\\BraveSoftware\\Brave-Browser\\Application',
        '%ProgramFiles%\\BraveSoftware\\Brave-Browser\\Application',
        '%ProgramFiles(x86)%\\BraveSoftware\\Brave-Browser\\Application',
        '%LOCALAPPDATA%\\Programs\\BraveSoftware\\Brave-Browser\\Application'
      ],
      exes: ['brave.exe', 'BraveBrowserSetup.exe'],
      glob: 'BraveBrowserSetup*.exe'
    },
    epic: {
      paths: [
        '%LOCALAPPDATA%\\Epic Privacy Browser\\Application',
        '%ProgramFiles%\\Epic Privacy Browser\\Application',
        '%ProgramFiles(x86)%\\Epic Privacy Browser\\Application',
        '%LOCALAPPDATA%\\Programs\\Epic Privacy Browser\\Application'
      ],
      exes: ['epic.exe', 'EpicSetup.exe', 'EpicInstaller.exe'],
      glob: 'EpicSetup*.exe'
    },
    'mullvad-browser': {
      paths: [
        '%LOCALAPPDATA%\\Mullvad Browser\\Browser',
        '%ProgramFiles%\\Mullvad Browser\\Browser',
        '%ProgramFiles(x86)%\\Mullvad Browser\\Browser',
        '%USERPROFILE%\\Desktop\\Mullvad Browser\\Browser',
        '%USERPROFILE%\\Downloads\\Mullvad Browser\\Browser',
        '%USERPROFILE%\\OneDrive\\Desktop\\Mullvad Browser\\Browser'
      ],
      exes: ['mullvadbrowser.exe', 'MullvadBrowserSetup.exe'],
      glob: 'MullvadBrowserSetup*.exe'
    },
    'tor-browser': {
      paths: [
        '%USERPROFILE%\\Desktop\\Tor Browser\\Browser',
        '%USERPROFILE%\\Downloads\\Tor Browser\\Browser',
        '%LOCALAPPDATA%\\Tor Browser\\Browser',
        '%USERPROFILE%\\OneDrive\\Desktop\\Tor Browser\\Browser',
        '%USERPROFILE%\\OneDrive\\Downloads\\Tor Browser\\Browser'
      ],
      exes: ['firefox.exe', 'tor-browser.exe', 'TorBrowser-Setup.exe'],
      glob: 'TorBrowser-Setup*.exe'
    },
    avg: {
      paths: [
        '%ProgramFiles%\\AVG\\Browser\\Application',
        '%ProgramFiles(x86)%\\AVG\\Browser\\Application',
        '%LOCALAPPDATA%\\AVG\\Browser\\Application',
        '%LOCALAPPDATA%\\Programs\\AVG\\Browser\\Application'
      ],
      exes: ['AVGBrowser.exe', 'avg_secure_browser_setup.exe'],
      glob: 'avg_secure_browser_setup*.exe'
    },
    comet: {
      paths: [
        '%LOCALAPPDATA%\\Perplexity\\Comet\\Application',
        '%LOCALAPPDATA%\\Programs\\Perplexity\\Comet\\Application',
        '%LOCALAPPDATA%\\Comet\\Application',
        '%ProgramFiles%\\Perplexity\\Comet\\Application'
      ],
      exes: ['comet.exe', 'Comet.exe', 'comet_installer_latest.exe'],
      glob: 'comet_installer*.exe'
    },
    psiphon3: {
      paths: [
        '%LOCALAPPDATA%\\Psiphon3',
        '%LOCALAPPDATA%\\Programs\\Psiphon3'
      ],
      exes: ['psiphon3.exe'],
      glob: 'psiphon3*.exe'
    }
  };

  const cfg = searchConfigs[target] || { paths: [], exes: [exeName] };
  const checks: string[] = [];

  // Check fixed install locations first
  for (const dir of cfg.paths) {
    for (const ex of cfg.exes) {
      checks.push(`if exist "${dir}\\${ex}" (\r\n  start "" "${dir}\\${ex}"\r\n  exit /b 0\r\n)`);
    }
  }

  // Check Downloads, Desktop, OneDrive, and script folder (including (1)/(2) renamed downloads)
  const userRoots = [
    '%~dp0',
    '%USERPROFILE%\\Downloads',
    '%USERPROFILE%\\Desktop',
    '%USERPROFILE%\\OneDrive\\Downloads',
    '%USERPROFILE%\\OneDrive\\Desktop'
  ];
  for (const root of userRoots) {
    for (const ex of cfg.exes) {
      checks.push(`if exist "${root}\\${ex}" (\r\n  start "" "${root}\\${ex}"\r\n  exit /b 0\r\n)`);
    }
    if (cfg.glob) {
      checks.push(`for %%F in ("${root}\\${cfg.glob}") do (\r\n  if exist "%%~F" (\r\n    start "" "%%~F"\r\n    exit /b 0\r\n  )\r\n)`);
    }
  }

  const relayDownloadUrl = `${serverOrigin}/api/download/${encodeURIComponent(target)}`;

  return [
    '@echo off',
    'set "__COMPAT_LAYER=RunAsInvoker"',
    `title Ahmad Launcher - Open ${target}`,
    `echo Searching for ${target} on this PC...`,
    ...checks,
    '',
    `echo Not found on disk yet. Downloading ${exeName} via unblocked relay...`,
    `where curl.exe >nul 2>nul`,
    `if not errorlevel 1 (`,
    `  curl.exe -L -s --fail -o "%TEMP%\\${exeName}" "${relayDownloadUrl}"`,
    `) else (`,
    `  powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri '${relayDownloadUrl}' -OutFile '%TEMP%\\${exeName}' -UseBasicParsing"`,
    `)`,
    `if exist "%TEMP%\\${exeName}" (`,
    `  start "" "%TEMP%\\${exeName}"`,
    '  exit /b 0',
    ')',
    'echo.',
    `echo [!] Could not download or launch ${exeName}. Try downloading it from the Downloader tab first.`,
    'pause',
    'exit /b 1',
    ''
  ].join('\r\n');
}

function loadCatalog(): ServerGameRecord[] {
  const raw = fs.readFileSync(CATALOG_PATH, 'utf-8');
  const tuples = JSON.parse(raw) as RawCatalogTuple[];
  const records: ServerGameRecord[] = [];

  for (let idx = 0; idx < tuples.length; idx++) {
    const [title, category, engine, , rawUrls] = tuples[idx];
    const seen = new Set<string>();
    const uniqueUrls: string[] = [];
    for (const rawUrl of rawUrls) {
      const normalized = rawUrl.trim();
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        uniqueUrls.push(normalized);
      }
    }
    if (uniqueUrls.length === 0) continue;
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    records.push({
      id: `g-${idx}-${slug}`,
      slug,
      title,
      category,
      engine,
      urls: uniqueUrls
    });
  }
  return records;
}

let catalog: ServerGameRecord[] = loadCatalog();
const deadUrlsSet = new Set<string>();
const launchTokens = new Map<string, LaunchTokenEntry>();

// Periodically prune expired launch tokens
setInterval(() => {
  const now = Date.now();
  for (const [token, entry] of launchTokens.entries()) {
    if (entry.expiresAt <= now) {
      launchTokens.delete(token);
    }
  }
}, 30_000).unref();

type CheckOutcome = 'alive' | 'dead' | 'timeout';

async function checkSingleUrl(url: string, timeoutMs = 4500, isHostRoot = false): Promise<CheckOutcome> {
  const attempt = async (method: 'HEAD' | 'GET', ms: number): Promise<CheckOutcome | 'retry-get'> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      const res = await fetch(url, {
        method,
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        }
      });
      if (isHostRoot) {
        // Host roots returning 2xx/3xx/403/404/405/429 mean the domain & server are online
        if (res.status >= 500 && res.status !== 503) return 'dead';
        return 'alive';
      }
      if (res.status === 404 || res.status === 410) return 'dead';
      if (res.status >= 500 && res.status !== 503) return 'dead';
      if (res.status === 405 && method === 'HEAD') return 'retry-get';
      return 'alive';
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'timeout';
      }
      const code = (err as { cause?: { code?: string } })?.cause?.code || '';
      if (
        code === 'ENOTFOUND' ||
        code === 'EAI_AGAIN' ||
        code === 'ECONNREFUSED' ||
        code.includes('CERT')
      ) {
        return 'dead';
      }
      return 'timeout';
    } finally {
      clearTimeout(timer);
    }
  };

  let result = await attempt('HEAD', timeoutMs);
  if (result === 'retry-get') {
    result = await attempt('GET', timeoutMs);
  }
  if (result === 'dead' || result === 'timeout') {
    // Retry once via GET before deciding
    const retry = await attempt('GET', Math.max(timeoutMs, 5000));
    return retry === 'retry-get' ? 'alive' : retry;
  }
  return result === 'retry-get' ? 'alive' : result;
}

async function runPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) break;
      results[idx] = await worker(items[idx]);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

const HEALTH_SWEEP_TTL_MS = 3 * 60_000;
const ALIVE_URL_CACHE_TTL_MS = 10 * 60_000;
const aliveUrlCache = new Map<string, number>();
let catalogVersion = 1;
let lastHealthSweepAt = 0;
let lastSweepCheckedCount = 0;

let activeSweepPromise: Promise<{
  checkedCount: number;
  removedIds: string[];
  removedCount: number;
  activeCount: number;
}> | null = null;

async function performLiveHealthCheck() {
  if (activeSweepPromise) return activeSweepPromise;

  const now = Date.now();
  if (lastHealthSweepAt > 0 && now - lastHealthSweepAt < HEALTH_SWEEP_TTL_MS) {
    return {
      checkedCount: lastSweepCheckedCount,
      removedIds: [],
      removedCount: 0,
      activeCount: catalog.length
    };
  }

  activeSweepPromise = (async () => {
    try {
      const sweepNow = Date.now();
      const hostOrigins = new Map<string, string>();
      const individualUrls = new Set<string>();
      const bulkSamples: string[] = [];

      const PROTECTED_LAUNCHER_HOSTS = new Set(['1v1lolreloaded.com', 'www.1v1lolreloaded.com']);

      for (const game of catalog) {
        for (const u of game.urls) {
          if (deadUrlsSet.has(u)) continue;
          try {
            const parsed = new URL(u);
            if (PROTECTED_LAUNCHER_HOSTS.has(parsed.hostname.toLowerCase())) {
              aliveUrlCache.set(u, sweepNow);
              continue;
            }
            const origin = `${parsed.protocol}//${parsed.host}/`;
            const hostAliveAt = aliveUrlCache.get(origin);
            if (!hostOrigins.has(parsed.hostname) && (!hostAliveAt || sweepNow - hostAliveAt >= ALIVE_URL_CACHE_TTL_MS)) {
              hostOrigins.set(parsed.hostname, origin);
            }
            if (!BULK_CDN_HOSTS.has(parsed.hostname)) {
              const urlAliveAt = aliveUrlCache.get(u);
              if (!urlAliveAt || sweepNow - urlAliveAt >= ALIVE_URL_CACHE_TTL_MS) {
                individualUrls.add(u);
              }
            } else if (bulkSamples.length < 30 && Math.random() < 0.02) {
              const urlAliveAt = aliveUrlCache.get(u);
              if (!urlAliveAt || sweepNow - urlAliveAt >= ALIVE_URL_CACHE_TTL_MS) {
                bulkSamples.push(u);
              }
            }
          } catch {
            deadUrlsSet.add(u);
          }
        }
      }

      // Phase 1: Check uncached host origins (confirm domain/TLS/server liveness)
      const hostEntries = Array.from(hostOrigins.entries());
      const deadHosts = new Set<string>();
      await runPool(hostEntries, 25, async ([host, originUrl]) => {
        const outcome = await checkSingleUrl(originUrl, 4500, true);
        if (outcome === 'dead') {
          deadHosts.add(host);
        } else if (outcome === 'alive') {
          aliveUrlCache.set(originUrl, Date.now());
        }
      });

      // Phase 2: Check uncached non-bulk URLs whose host is alive (+ rotating sample from bulk CDNs)
      const urlsToCheck = [
        ...Array.from(individualUrls).filter((u) => {
          try {
            return !deadHosts.has(new URL(u).hostname);
          } catch {
            return false;
          }
        }),
        ...bulkSamples.filter((u) => {
          try {
            return !deadHosts.has(new URL(u).hostname);
          } catch {
            return false;
          }
        })
      ];

      await runPool(urlsToCheck, 20, async (u) => {
        const outcome = await checkSingleUrl(u, 4500, false);
        // Only remove confirmed 404/410/5xx/DNS failures; do not drop rate-limited timeouts on alive hosts
        if (outcome === 'dead') {
          deadUrlsSet.add(u);
        } else if (outcome === 'alive') {
          aliveUrlCache.set(u, Date.now());
        }
      });

      // Mark all URLs on confirmed dead hosts as dead
      if (deadHosts.size > 0) {
        for (const game of catalog) {
          for (const u of game.urls) {
            try {
              if (deadHosts.has(new URL(u).hostname)) {
                deadUrlsSet.add(u);
              }
            } catch {
              deadUrlsSet.add(u);
            }
          }
        }
      }

      const removedIds: string[] = [];
      const nextCatalog: ServerGameRecord[] = [];
      for (const game of catalog) {
        const working = game.urls.filter((u) => !deadUrlsSet.has(u));
        if (working.length > 0) {
          game.urls = working;
          nextCatalog.push(game);
        } else {
          removedIds.push(game.id);
        }
      }

      catalog = nextCatalog;
      if (removedIds.length > 0) {
        catalogVersion += 1;
      }

      lastHealthSweepAt = Date.now();
      lastSweepCheckedCount = hostEntries.length + urlsToCheck.length;

      return {
        checkedCount: lastSweepCheckedCount,
        removedIds,
        removedCount: removedIds.length,
        activeCount: catalog.length
      };
    } finally {
      activeSweepPromise = null;
    }
  })();

  return activeSweepPromise;
}

function getSanitizedCatalog() {
  return catalog.map((g) => ({
    id: g.id,
    slug: g.slug,
    title: g.title,
    category: g.category,
    engine: g.engine,
    versionCount: g.urls.length
  }));
}

let cachedCatalogPayload: {
  version: number;
  rawJson: Buffer;
  gzipJson: Buffer;
} | null = null;

function getCachedCatalogBuffers() {
  if (cachedCatalogPayload && cachedCatalogPayload.version === catalogVersion) {
    return cachedCatalogPayload;
  }
  const rawJson = Buffer.from(
    JSON.stringify({
      games: getSanitizedCatalog(),
      total: catalog.length
    }),
    'utf-8'
  );
  const gzipJson = zlib.gzipSync(rawJson, { level: 6 });
  cachedCatalogPayload = {
    version: catalogVersion,
    rawJson,
    gzipJson
  };
  return cachedCatalogPayload;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const accountHub = new GameAccountHub(path.join(__dirname, 'server', 'data'));
  await accountHub.init();
  accountHub.registerRoutes(app);

  // Sanitized games catalog (NO URLs exposed anywhere) with pre-gzipped buffer cache
  app.get('/api/games', (req: Request, res: Response) => {
    const payload = getCachedCatalogBuffers();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Accept-Encoding');

    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    if (acceptEncoding.includes('gzip')) {
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', String(payload.gzipJson.byteLength));
      res.send(payload.gzipJson);
      return;
    }

    res.setHeader('Content-Length', String(payload.rawJson.byteLength));
    res.send(payload.rawJson);
  });

  // Live health check triggered every time the webapp opens
  app.post('/api/health-check', async (_req: Request, res: Response) => {
    try {
      const report = await performLiveHealthCheck();
      res.setHeader('Cache-Control', 'no-store');
      res.json(report);
    } catch {
      res.status(500).json({ error: 'Health check failed' });
    }
  });

  // Lightweight latency probe for in-game corner Ping HUD
  app.get('/api/ping', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(204).end();
  });

  // Requested games endpoints ("What games should I add?" -> "Games Y'all Want")
  app.get('/api/game-requests', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ requests: getSortedGameRequests() });
  });

  app.post('/api/game-requests', (req: Request, res: Response) => {
    const body = req.body as { name?: unknown; note?: unknown };
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 180) : '';

    if (!name) {
      res.status(400).json({ error: 'Please enter a game name.' });
      return;
    }

    const existing = gameRequests.find(
      (item) => item.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      existing.votes += 1;
      if (note && !existing.note) {
        existing.note = note;
      }
      saveGameRequests();
      res.json({ request: existing, duplicate: true, requests: getSortedGameRequests() });
      return;
    }

    const created: GameRequestItem = {
      id: crypto.randomBytes(6).toString('hex'),
      name,
      ...(note ? { note } : {}),
      votes: 1,
      createdAt: new Date().toISOString()
    };
    gameRequests.unshift(created);
    saveGameRequests();
    res.status(201).json({ request: created, duplicate: false, requests: getSortedGameRequests() });
  });

  app.post('/api/game-requests/:id/vote', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const target = gameRequests.find((item) => item.id === id);
    if (!target) {
      res.status(404).json({ error: 'Request not found' });
      return;
    }
    target.votes += 1;
    saveGameRequests();
    res.json({ request: target, requests: getSortedGameRequests() });
  });

  app.delete('/api/game-requests/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const next = gameRequests.filter((item) => item.id !== id);
    if (next.length === gameRequests.length) {
      res.status(404).json({ error: 'Request not found' });
      return;
    }
    gameRequests = next;
    saveGameRequests();
    res.json({ requests: getSortedGameRequests() });
  });

  type LaunchInspection = {
    alive: boolean;
    embeddable: boolean;
    expiresAt: number;
  };
  const LAUNCH_INSPECT_TTL_MS = 10 * 60_000;
  const launchInspectCache = new Map<string, LaunchInspection>();

  function isFrameAncestorsBlocked(cspHeader: string | null): boolean {
    if (!cspHeader) return false;
    const directives = cspHeader.split(';');
    for (const rawDirective of directives) {
      const trimmed = rawDirective.trim().toLowerCase();
      if (!trimmed.startsWith('frame-ancestors')) continue;
      const tokens = trimmed.split(/\s+/).slice(1);
      if (tokens.includes('*') || tokens.includes('https:')) {
        return false;
      }
      return true;
    }
    return false;
  }

  async function inspectGameUrl(targetUrl: string): Promise<{ alive: boolean; embeddable: boolean }> {
    const cached = launchInspectCache.get(targetUrl);
    if (cached && cached.expiresAt > Date.now()) {
      return { alive: cached.alive, embeddable: cached.embeddable };
    }

    let alive = true;
    let embeddable = true;

    try {
      const parsed = new URL(targetUrl);
      const isCrazyGames = parsed.hostname === 'games.crazygames.com';
      const res = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(4500),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        }
      });

      if (res.status === 404 || res.status === 410 || (res.status >= 500 && res.status !== 503)) {
        alive = false;
      } else {
        const xfo = (res.headers.get('x-frame-options') || '').trim();
        const csp = res.headers.get('content-security-policy');
        if (xfo || isFrameAncestorsBlocked(csp)) {
          embeddable = false;
        } else if (isCrazyGames && res.ok) {
          // Check only first ~32KB for CrazyGames disableEmbedding flag
          const reader = res.body?.getReader();
          if (reader) {
            let chunkText = '';
            const decoder = new TextDecoder();
            try {
              while (chunkText.length < 32_768) {
                const { done, value } = await reader.read();
                if (done) break;
                chunkText += decoder.decode(value, { stream: true });
                if (chunkText.includes('"disableEmbedding":true')) {
                  embeddable = false;
                  break;
                }
                if (chunkText.includes('"disableEmbedding":false')) {
                  break;
                }
              }
            } finally {
              void reader.cancel().catch(() => {});
            }
          }
        } else {
          void res.body?.cancel().catch(() => {});
        }
      }
    } catch (err: unknown) {
      const code = (err as { cause?: { code?: string } })?.cause?.code || '';
      if (
        code === 'ENOTFOUND' ||
        code === 'EAI_AGAIN' ||
        code === 'ECONNREFUSED' ||
        code.includes('CERT')
      ) {
        alive = false;
      }
    }

    launchInspectCache.set(targetUrl, {
      alive,
      embeddable,
      expiresAt: Date.now() + LAUNCH_INSPECT_TTL_MS
    });
    return { alive, embeddable };
  }

  // Issue a short-lived masked launch token without exposing URLs to the client
  app.post('/api/launch', async (req: Request, res: Response) => {
    const body = req.body as {
      gameId?: string;
      slug?: string;
      versionIndex?: number;
      directUrl?: string;
    };

    let targetUrl: string | null = null;
    let title = 'Direct Launch';
    let embeddable = true;

    if (body.directUrl && typeof body.directUrl === 'string') {
      const candidate = body.directUrl.trim();
      if (/^https?:\/\//i.test(candidate)) {
        targetUrl = candidate;
        const inspected = await inspectGameUrl(candidate);
        if (!inspected.alive) {
          res.status(410).json({ error: 'That game link is offline right now.' });
          return;
        }
        embeddable = inspected.embeddable;
      }
    } else if (body.gameId || body.slug) {
      const game = catalog.find(
        (g) =>
          (body.gameId && g.id === body.gameId) ||
          (body.slug && g.slug === body.slug.toLowerCase())
      );
      if (game) {
        title = game.title;
        const preferredIdx =
          typeof body.versionIndex === 'number' &&
          body.versionIndex >= 0 &&
          body.versionIndex < game.urls.length
            ? body.versionIndex
            : 0;

        // Build ordered candidate list starting with user-selected version
        const candidateIndices = [
          preferredIdx,
          ...game.urls.map((_, idx) => idx).filter((idx) => idx !== preferredIdx)
        ];

        const deadIndices = new Set<number>();
        let fallbackAlive: { url: string; embeddable: boolean } | null = null;

        for (const idx of candidateIndices) {
          const url = game.urls[idx];
          const inspected = await inspectGameUrl(url);
          if (!inspected.alive) {
            deadIndices.add(idx);
            deadUrlsSet.add(url);
            continue;
          }
          if (inspected.embeddable || idx === preferredIdx) {
            targetUrl = url;
            embeddable = inspected.embeddable;
            break;
          }
          if (!fallbackAlive) {
            fallbackAlive = { url, embeddable: inspected.embeddable };
          }
        }

        if (!targetUrl && fallbackAlive) {
          targetUrl = fallbackAlive.url;
          embeddable = fallbackAlive.embeddable;
        }

        if (deadIndices.size > 0) {
          const remaining = game.urls.filter((_, idx) => !deadIndices.has(idx));
          if (remaining.length > 0) {
            game.urls = remaining;
            catalogVersion += 1;
          } else {
            catalog = catalog.filter((g) => g.id !== game.id);
            catalogVersion += 1;
            res.status(410).json({
              error: `${game.title} is offline right now and has been removed.`,
              removedGameId: game.id
            });
            return;
          }
        }
      }
    }

    if (!targetUrl) {
      res.status(404).json({ error: 'Game unavailable' });
      return;
    }

    const token = crypto.randomBytes(18).toString('hex');
    launchTokens.set(token, {
      url: targetUrl,
      expiresAt: Date.now() + 45_000,
      usesLeft: 4
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      launchPath: `/api/play/${token}`,
      title,
      embeddable
    });
  });

  // Consume masked token and redirect straight to the game's website link
  app.get('/api/play/:token', (req: Request, res: Response) => {
    const token = req.params.token;
    const entry = launchTokens.get(token);

    if (!entry || entry.expiresAt < Date.now() || entry.usesLeft <= 0) {
      launchTokens.delete(token);
      res
        .status(410)
        .send(
          '<!doctype html><html><body style="background:#000;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0">Session expired. Please click Play again.</body></html>'
        );
      return;
    }

    entry.usesLeft -= 1;
    if (entry.usesLeft <= 0) {
      launchTokens.delete(token);
    }

    try {
      new URL(entry.url);
    } catch {
      res.status(400).send('Invalid target');
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.redirect(302, entry.url);
  });

  // Stream verified binary installers directly through the server (works across all browsers, hides URLs)
  app.get('/api/download/:target', async (req: Request, res: Response) => {
    const target = String(req.params.target || '');
    if (target === 'player' || target === 'studio') {
      res.redirect(302, `/api/roblox/portable-zip?target=${encodeURIComponent(target)}`);
      return;
    }
    const resolved = await resolveDownloadUrl(target);
    if (!resolved) {
      res.status(404).json({ error: 'Unknown download target' });
      return;
    }
    if (resolved.url.startsWith('ms-windows-store://')) {
      res.redirect(302, resolved.url);
      return;
    }

    try {
      const upstream = await fetch(resolved.url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(45_000),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        }
      });

      if (!upstream.ok || !upstream.body) {
        res.status(502).json({ error: `Upstream download failed (${upstream.status})` });
        return;
      }

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${resolved.filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      const contentLen = upstream.headers.get('content-length');
      if (contentLen) {
        res.setHeader('Content-Length', contentLen);
      }

      const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
      res.on('close', () => {
        if (!nodeStream.destroyed) nodeStream.destroy();
      });
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Download proxy failed' });
      }
    }
  });

  // Resolve active Roblox version hash without exposing external setup URLs
  app.get('/api/roblox/version', async (req: Request, res: Response) => {
    const isStudio = req.query.target === 'studio';
    const resolved = await resolveDownloadUrl(isStudio ? 'studio' : 'player');
    if (!resolved?.version) {
      res.status(502).json({ error: 'Could not resolve live Roblox version' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ version: resolved.version });
  });

  // Proxy Roblox manifest & packages across redundant mirrors (with HTTP Range slices)
  app.get('/api/roblox/manifest/:ver', async (req: Request, res: Response) => {
    const ver = String(req.params.ver || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!ver) {
      res.status(400).send('Invalid version');
      return;
    }
    let lastStatus = 502;
    for (const mirror of ROBLOX_SETUP_MIRRORS) {
      try {
        const upstream = await fetch(`${mirror}/${ver}-rbxPkgManifest.txt`, {
          signal: AbortSignal.timeout(15_000),
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
        });
        if (upstream.ok) {
          const text = await upstream.text();
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.send(text);
          return;
        }
        lastStatus = upstream.status;
      } catch {
        // Try next mirror
      }
    }
    res.status(lastStatus || 502).send('Manifest relay failed across all mirrors');
  });

  app.get('/api/roblox/pkg/:ver/:pkg', async (req: Request, res: Response) => {
    const ver = String(req.params.ver || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const pkg = String(req.params.pkg || '').replace(/[^a-zA-Z0-9_.-]/g, '');
    if (!ver || !pkg) {
      res.status(400).send('Invalid package');
      return;
    }
    const reqHeaders: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
    };
    const hasRange =
      typeof req.headers.range === 'string' && /^bytes=\d+-\d*$/i.test(req.headers.range.trim());
    if (hasRange) {
      reqHeaders.Range = String(req.headers.range).trim();
    }

    let lastStatus = 502;
    for (const mirror of ROBLOX_SETUP_MIRRORS) {
      try {
        const upstream = await fetch(`${mirror}/${ver}-${pkg}`, {
          signal: AbortSignal.timeout(45_000),
          headers: reqHeaders
        });
        if (!upstream.ok && upstream.status !== 206) {
          lastStatus = upstream.status || 502;
          continue;
        }
        const contentLenHeader = upstream.headers.get('content-length');
        const contentLenNum = contentLenHeader ? Number(contentLenHeader) : NaN;
        const contentRange = upstream.headers.get('content-range');

        // Buffer small/sliced chunks (< 8 MiB) before sending headers so mid-transfer drops retry cleanly on the next mirror
        if (hasRange || (Number.isFinite(contentLenNum) && contentLenNum <= 8 * 1024 * 1024)) {
          const buf = Buffer.from(await upstream.arrayBuffer());
          res.status(upstream.status);
          res.setHeader('Content-Type', 'application/octet-stream');
          res.setHeader('Accept-Ranges', 'bytes');
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('Content-Length', String(buf.byteLength));
          if (contentRange) res.setHeader('Content-Range', contentRange);
          res.send(buf);
          return;
        }

        if (!upstream.body) continue;
        res.status(upstream.status);
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'no-store');
        if (contentLenHeader) res.setHeader('Content-Length', contentLenHeader);
        if (contentRange) res.setHeader('Content-Range', contentRange);
        const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
        res.on('close', () => {
          if (!nodeStream.destroyed) nodeStream.destroy();
        });
        nodeStream.on('error', () => {
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        nodeStream.pipe(res);
        return;
      } catch {
        // Try next mirror
      }
    }
    if (!res.headersSent) {
      res.status(lastStatus || 502).send(`Package relay failed for ${pkg}`);
    }
  });

  // Streaming fallback for direct GET /api/roblox/portable-zip (zero /tmp usage to avoid Cloud Run OOM)
  app.get('/api/roblox/portable-zip', async (req: Request, res: Response) => {
    const isStudio = req.query.target === 'studio';
    const resolved = await resolveDownloadUrl(isStudio ? 'studio' : 'player');
    const ver = resolved?.version;
    if (!ver) {
      res.status(502).json({ error: 'Could not resolve live Roblox version' });
      return;
    }

    const filename = isStudio ? 'RobloxStudio_Portable.zip' : 'RobloxPlayer_Portable.zip';
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.flushHeaders();

    const pyCode = [
      'import sys, io, zipfile, urllib.request',
      'ver, is_studio = sys.argv[1], sys.argv[2] == "1"',
      'pkg_map = {',
      '  "RobloxApp.zip": ".", "RobloxStudio.zip": ".", "Libraries.zip": ".", "LibrariesQt5.zip": ".", "redist.zip": ".", "WebView2.zip": ".",',
      '  "ApplicationConfig.zip": "ApplicationConfig", "BuiltInPlugins.zip": "BuiltInPlugins", "BuiltInStandalonePlugins.zip": "BuiltInStandalonePlugins",',
      '  "Plugins.zip": "Plugins", "StudioFonts.zip": "StudioFonts", "shaders.zip": "shaders", "ssl.zip": "ssl",',
      '  "content-avatar.zip": "content/avatar", "content-configs.zip": "content/configs", "content-fonts.zip": "content/fonts",',
      '  "content-models.zip": "content/models", "content-qt_translations.zip": "content/qt_translations", "content-sky.zip": "content/sky",',
      '  "content-sounds.zip": "content/sounds", "content-textures2.zip": "content/textures", "content-studio_svg_textures.zip": "content/studio_svg_textures",',
      '  "content-api-docs.zip": "content/api_docs", "content-textures3.zip": "PlatformContent/pc/textures", "content-terrain.zip": "PlatformContent/pc/terrain",',
      '  "content-platform-fonts.zip": "PlatformContent/pc/fonts", "content-platform-dictionaries.zip": "PlatformContent/pc/shared_compression_dictionaries",',
      '  "extracontent-scripts.zip": "ExtraContent/scripts", "extracontent-luapackages.zip": "ExtraContent/LuaPackages",',
      '  "extracontent-translations.zip": "ExtraContent/translations", "extracontent-models.zip": "ExtraContent/models",',
      '  "extracontent-textures.zip": "ExtraContent/textures", "extracontent-places.zip": "ExtraContent/places",',
      '  "studiocontent-models.zip": "StudioContent/models", "studiocontent-textures.zip": "StudioContent/textures"',
      '}',
      'manifest = urllib.request.urlopen(f"https://setup.rbxcdn.com/{ver}-rbxPkgManifest.txt", timeout=20).read().decode("utf-8")',
      'pkgs = [l.strip() for l in manifest.splitlines() if l.strip() in pkg_map]',
      'seen_names = set()',
      'class UnseekableOut(io.RawIOBase):',
      '    def write(self, b):',
      '        sys.stdout.buffer.write(b)',
      '        return len(b)',
      '    def writable(self): return True',
      'with zipfile.ZipFile(UnseekableOut(), "w", compression=zipfile.ZIP_DEFLATED, compresslevel=1) as out_zf:',
      '    for p in pkgs:',
      '        data = urllib.request.urlopen(f"https://setup.rbxcdn.com/{ver}-{p}", timeout=90).read()',
      '        sub = pkg_map[p]',
      '        with zipfile.ZipFile(io.BytesIO(data)) as in_zf:',
      '            for info in in_zf.infolist():',
      '                if info.is_dir(): continue',
      '                rel = info.filename.replace("\\\\", "/").lstrip("/")',
      '                if not rel: continue',
      '                arc = rel if sub == "." else f"{sub}/{rel}"',
      '                if arc in seen_names: continue',
      '                seen_names.add(arc)',
      '                out_zf.writestr(arc, in_zf.read(info.filename))',
      '        del data',
      '    out_zf.writestr("AppSettings.xml", "<?xml version=\\"1.0\\" encoding=\\"UTF-8\\"?><Settings><ContentFolder>content</ContentFolder><BaseUrl>http://www.roblox.com</BaseUrl></Settings>")',
      '    exe_name = "RobloxStudioBeta.exe" if is_studio else "RobloxPlayerBeta.exe"',
      '    arg = "" if is_studio else " --app"',
      '    vbs = f\'Set sh = CreateObject("WScript.Shell")\\r\\nSet fso = CreateObject("Scripting.FileSystemObject")\\r\\nsh.Environment("Process")("__COMPAT_LAYER") = "RunAsInvoker"\\r\\ndir = fso.GetParentFolderName(WScript.ScriptFullName)\\r\\nsh.Run Chr(34) & dir & "\\\\{exe_name}" & Chr(34) & "{arg}", 1, False\\r\\n\'',
      '    out_zf.writestr("Play_Roblox_Bypass.vbs", vbs)',
      'sys.stdout.buffer.flush()',
    ].join('\n');

    const child = spawn('python3', ['-c', pyCode, ver, isStudio ? '1' : '0'], {
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    child.stdout.pipe(res);
    res.on('close', () => {
      if (!child.killed) child.kill('SIGTERM');
    });
    child.on('exit', (code) => {
      if (code !== 0 && stderr) {
        console.error('Portable zip stream error:', stderr);
      }
      if (!res.writableEnded) res.end();
    });
  });

  // One-click Windows RunAsInvoker bypass opener/installer script (eliminates s3.amazonaws.com Forbidden & Göliska ENC)
  app.get('/api/opener-script/:target', async (req: Request, res: Response) => {
    const target = String(req.params.target || '');
    const mode = req.query.mode === 'install' ? 'install' : 'open';
    const resolved = await resolveDownloadUrl(target);
    if (!resolved) {
      res.status(404).json({ error: 'Unknown target' });
      return;
    }

    const origin = getServerOrigin(req);
    let scriptBody: string;
    let scriptName: string;
    if (target === 'player' || target === 'studio') {
      scriptBody = buildRobloxBypassCmd(target === 'studio', mode, origin, resolved.version);
      scriptName =
        mode === 'install'
          ? target === 'studio'
            ? 'Ahmad_Bypass_RobloxStudio.cmd'
            : 'Ahmad_Bypass_Roblox.cmd'
          : target === 'studio'
            ? 'Ahmad_Open_RobloxStudio.cmd'
            : 'Ahmad_Open_Roblox.cmd';
    } else {
      scriptBody = buildGenericAppOpenerCmd(target, origin, resolved.filename);
      scriptName = `Ahmad_Open_${target.replace(/[^a-z0-9_-]/gi, '')}.cmd`;
    }

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${scriptName}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(scriptBody);
  });

  // Downloader & Opener metadata endpoints
  app.get('/api/roblox/download-and-run', async (req: Request, res: Response) => {
    const target = String(req.query.target || '');
    const cfg = DOWNLOADER_TARGETS[target];
    if (!cfg) {
      res.status(404).json({ error: 'Unknown target' });
      return;
    }
    res.json({
      download_path: `/api/download/${encodeURIComponent(target)}`,
      bypass_script_path:
        target === 'player' || target === 'studio'
          ? `/api/opener-script/${encodeURIComponent(target)}?mode=install`
          : null,
      filename: cfg.filename,
      protocol_uri: cfg.protocolUri || null,
      force_opened_local: false
    });
  });

  app.get('/api/roblox/force-open', (req: Request, res: Response) => {
    const target = String(req.query.target || '');
    const cfg = DOWNLOADER_TARGETS[target];
    if (!cfg) {
      res.status(404).json({ error: 'Unknown target' });
      return;
    }
    res.json({
      opener_script_path: `/api/opener-script/${encodeURIComponent(target)}?mode=open`,
      protocol_uri: cfg.protocolUri || null,
      force_opened_local: false
    });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    // HMR is disabled in AI Studio; Vite 8 middlewareMode still emits a port-24678 WS client by default.
    // Serve a clean no-WS @vite/client shim preserving all Vite dev module exports (CSS + React refresh).
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(
        [
          'const sheetsMap = new Map();',
          'export function updateStyle(id, content) {',
          '  let style = sheetsMap.get(id);',
          '  if (!style) {',
          '    style = document.createElement("style");',
          '    style.setAttribute("type", "text/css");',
          '    style.setAttribute("data-vite-dev-id", id);',
          '    style.textContent = content;',
          '    document.head.appendChild(style);',
          '    sheetsMap.set(id, style);',
          '  } else {',
          '    style.textContent = content;',
          '  }',
          '}',
          'export function removeStyle(id) {',
          '  const style = sheetsMap.get(id);',
          '  if (style) {',
          '    style.remove();',
          '    sheetsMap.delete(id);',
          '  }',
          '}',
          'export function createHotContext() {',
          '  return {',
          '    data: {},',
          '    accept() {},',
          '    dispose() {},',
          '    prune() {},',
          '    invalidate() {},',
          '    decline() {},',
          '    on() {},',
          '    off() {},',
          '    send() {}',
          '  };',
          '}',
          'export function injectQuery(url) { return url; }',
          'export class ErrorOverlay { constructor() {} }'
        ].join('\n')
      );
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        }
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  const httpServer = http.createServer(app);
  accountHub.attachWebSocket(httpServer);
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Ahmad Launcher server running on http://0.0.0.0:${PORT} (${catalog.length} games, WS + Auth active)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
