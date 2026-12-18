/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, useCallback, useDeferredValue } from 'react';
import { Search, Contrast, CheckCircle2, Loader2, ArrowLeft, Maximize2, Minimize2, ExternalLink, Plus, ThumbsUp, X, Gift, Megaphone } from 'lucide-react';
import type { GameItem } from './data/catalog';
import { downloadPortableRobloxZip } from './utils/portableRobloxZip';
import MathFrontPage from './components/MathFrontPage';
import AuthGateScreen from './components/mathGames/AuthGateScreen';
import { useMathEconomy } from './components/mathGames/avatarStore';
import { MATH_GAME_CATALOG } from './components/mathGames/mathQuestionEngine';
import {
  acknowledgeGifts,
  clearServerAnnouncement,
  useActiveGameSlugForAlerts,
  useAuthSession,
  useGiftAlerts,
  useOwnerAbuseEvent,
  useServerAnnouncement
} from './components/mathGames/multiplayerClient';

const INITIAL_PAGE_SIZE = 60;
const PAGE_INCREMENT = 120;
const RECENT_GAMES_KEY = 'ahmad_recent_games_v1';
const MAX_RECENT_GAMES = 8;
const INTRO_TEXT = 'Ahmad Launcher made to bypass göliska ENC';

interface DownloaderEntry {
  name: string;
  openLabel: string;
  subtitle: string;
  openSubtitle: string;
  target: string;
}

interface DownloaderGroup {
  section: string;
  openerSection: string;
  items: DownloaderEntry[];
}

interface UrlBarTarget {
  directUrl?: string;
  slug?: string;
}

interface GameRequestEntry {
  id: string;
  name: string;
  note?: string;
  votes: number;
  createdAt: string;
}

const DOWNLOADER_GROUPS: DownloaderGroup[] = [
  {
    section: 'Roblox',
    openerSection: 'Roblox',
    items: [
      {
        name: 'Roblox',
        openLabel: 'Open Roblox',
        subtitle: 'Downloads the newest Roblox',
        openSubtitle: 'Opens Roblox directly',
        target: 'player'
      },
      {
        name: 'Roblox Studio',
        openLabel: 'Open Roblox Studio',
        subtitle: 'Downloads the newest Roblox Studio',
        openSubtitle: 'Opens Roblox Studio directly',
        target: 'studio'
      }
    ]
  },
  {
    section: 'Browsers',
    openerSection: 'Browsers',
    items: [
      {
        name: 'Brave',
        openLabel: 'Open Brave',
        subtitle: 'Downloads the newest Brave Browser',
        openSubtitle: 'Opens Brave Browser',
        target: 'brave'
      },
      {
        name: 'Epic Secure Browser',
        openLabel: 'Open Epic Secure Browser',
        subtitle: 'Downloads the newest Epic Privacy Browser',
        openSubtitle: 'Opens Epic Secure Browser',
        target: 'epic'
      },
      {
        name: 'Mullvad Browser',
        openLabel: 'Open Mullvad Browser',
        subtitle: 'Downloads the newest Mullvad Browser',
        openSubtitle: 'Opens Mullvad Browser',
        target: 'mullvad-browser'
      },
      {
        name: 'Tor Browser',
        openLabel: 'Open Tor Browser',
        subtitle: 'Downloads the newest Tor Browser',
        openSubtitle: 'Opens Tor Browser',
        target: 'tor-browser'
      },
      {
        name: 'AVG Secure Browser',
        openLabel: 'Open AVG Secure Browser',
        subtitle: 'Downloads the newest AVG Secure Browser',
        openSubtitle: 'Opens AVG Secure Browser',
        target: 'avg'
      },
      {
        name: 'Perplexity Comet',
        openLabel: 'Open Perplexity Comet',
        subtitle: 'Downloads the newest Perplexity Comet',
        openSubtitle: 'Opens Perplexity Comet',
        target: 'comet'
      }
    ]
  },
  {
    section: 'VPN',
    openerSection: 'VPN',
    items: [
      {
        name: 'psiphon3.exe',
        openLabel: 'Open psiphon3.exe',
        subtitle: 'Downloads the newest psiphon3.exe',
        openSubtitle: 'Opens psiphon3.exe',
        target: 'psiphon3'
      },
      {
        name: 'X-VPN',
        openLabel: 'Open X-VPN',
        subtitle: 'Opens Microsoft Store to get X-VPN',
        openSubtitle: 'Opens X-VPN',
        target: 'xvpn'
      }
    ]
  }
];

function parseUrlBarTarget(loc: Location): UrlBarTarget | null {
  try {
    const params = new URLSearchParams(loc.search);
    const paramTarget = (
      params.get('url') ||
      params.get('u') ||
      params.get('open') ||
      ''
    ).trim();

    if (paramTarget) {
      if (/^https?:\/\//i.test(paramTarget)) {
        return { directUrl: paramTarget };
      }
      return { slug: paramTarget.replace(/^\/+/, '').toLowerCase() };
    }

    const hashRaw = loc.hash.replace(/^#/, '').trim();
    if (hashRaw) {
      const decodedHash = decodeURIComponent(hashRaw);
      if (/^https?:\/\//i.test(decodedHash)) {
        return { directUrl: decodedHash };
      }
      if (/^\/?(play|open)\//i.test(decodedHash)) {
        const rest = decodedHash.replace(/^\/?(play|open)\//i, '').trim();
        if (/^https?:\/\//i.test(rest)) return { directUrl: rest };
        if (rest) return { slug: rest.toLowerCase() };
      }
    }

    const pathRaw = loc.pathname;
    if (pathRaw && pathRaw !== '/') {
      const decodedPath = decodeURIComponent(pathRaw.slice(1)).trim();
      if (/^https?:\/\//i.test(decodedPath)) {
        return { directUrl: decodedPath };
      }
      if (/^(play|open)\//i.test(decodedPath)) {
        const rest = decodedPath.replace(/^(play|open)\//i, '').trim();
        if (/^https?:\/\//i.test(rest)) return { directUrl: rest };
        if (rest) return { slug: rest.toLowerCase() };
      }
    }
  } catch {
    // ignore malformed URL bar inputs
  }
  return null;
}

function scrubAddressBar() {
  if (
    window.location.pathname !== '/' ||
    window.location.search !== '' ||
    window.location.hash !== ''
  ) {
    window.history.replaceState(null, '', '/');
  }
}

const IntroOverlay = React.memo(function IntroOverlay({ onDone }: { onDone: () => void }) {
  const [typedText, setTypedText] = useState<string>('');
  const [entered, setEntered] = useState<boolean>(false);
  const [fadingOut, setFadingOut] = useState<boolean>(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));
    let idx = 0;
    let fadeTimer: ReturnType<typeof setTimeout> | null = null;
    let finishTimer: ReturnType<typeof setTimeout> | null = null;
    const timer = setInterval(() => {
      idx += 1;
      setTypedText(INTRO_TEXT.slice(0, idx));
      if (idx >= INTRO_TEXT.length) {
        clearInterval(timer);
        fadeTimer = setTimeout(() => setFadingOut(true), 360);
        finishTimer = setTimeout(onDone, 740);
      }
    }, 30);

    return () => {
      cancelAnimationFrame(raf);
      clearInterval(timer);
      if (fadeTimer) clearTimeout(fadeTimer);
      if (finishTimer) clearTimeout(finishTimer);
    };
  }, [onDone]);

  const progressPct = Math.round((typedText.length / INTRO_TEXT.length) * 100);

  return (
    <div
      onClick={onDone}
      className={`fixed inset-0 z-50 bg-[#030303] text-white flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-opacity duration-300 ${
        fadingOut ? 'opacity-0' : entered ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        className={`transition-all duration-500 flex flex-col items-center ${
          entered && !fadingOut ? 'scale-100 translate-y-0 opacity-100' : 'scale-95 translate-y-3 opacity-80'
        }`}
      >
        <h1 className="font-display font-black text-4xl sm:text-6xl tracking-tight">
          Ahmad Launcher
        </h1>
        <p className="text-sm sm:text-lg text-white/65 mt-2.5 font-mono-tabular">
          To bypass Göliska ENC
        </p>
        <div className="mt-6 font-mono-tabular text-xs sm:text-sm text-white/85 min-h-[24px]">
          <span>{typedText}</span>
          <span className="inline-block w-2 h-4 bg-white ml-1 align-middle animate-pulse" />
        </div>
        <div className="mt-5 w-48 sm:w-64 h-1 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full bg-white transition-all duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
});

interface GameCardProps {
  game: GameItem;
  cardKey: string;
  launchingVersionIdx: number | null;
  onLaunch: (gameId: string, versionIndex: number, cardKey: string) => void;
}

const GameCard = React.memo(function GameCard({
  game,
  cardKey,
  launchingVersionIdx,
  onLaunch
}: GameCardProps) {
  return (
    <article className="liquid-card rounded-2xl p-5 flex flex-col justify-between gap-4">
      <h3 className="font-display font-bold text-base leading-snug">{game.title}</h3>

      <div className="space-y-2">
        <button
          type="button"
          disabled={launchingVersionIdx === 0}
          onClick={() => onLaunch(game.id, 0, cardKey)}
          className="block w-full py-2.5 px-4 rounded-xl text-xs font-bold text-center bg-black text-white dark:bg-white dark:text-black hover:opacity-90 transition-opacity cursor-pointer"
        >
          {launchingVersionIdx === 0 ? 'Opening...' : 'Play'}
        </button>

        {game.versionCount > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: game.versionCount }, (_, idx) => (
              <button
                key={idx}
                type="button"
                disabled={launchingVersionIdx === idx}
                onClick={() => onLaunch(game.id, idx, cardKey)}
                className="flex-1 min-w-[78px] py-1.5 px-2.5 rounded-lg text-[11px] font-mono-tabular font-bold text-center border border-black/20 dark:border-white/20 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors cursor-pointer"
              >
                {launchingVersionIdx === idx ? '...' : `V${idx + 1}`}
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
});

interface DownloaderCardProps {
  item: DownloaderEntry;
  isPortable: boolean;
  isDownloadingThis: boolean;
  isAnyPortableDownloading: boolean;
  percent: number | null;
  onDownloadPortable: (item: DownloaderEntry) => void;
  onDownloadStandard: (item: DownloaderEntry) => void;
}

const DownloaderCard = React.memo(function DownloaderCard({
  item,
  isPortable,
  isDownloadingThis,
  isAnyPortableDownloading,
  percent,
  onDownloadPortable,
  onDownloadStandard
}: DownloaderCardProps) {
  return (
    <article className="liquid-card rounded-2xl p-5 flex flex-col justify-between gap-4">
      <div className="space-y-1">
        <h3 className="font-display font-bold text-base">{item.name}</h3>
        <p className="text-xs opacity-65 leading-relaxed">{item.subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {isPortable ? (
          <button
            type="button"
            disabled={isAnyPortableDownloading}
            onClick={() => onDownloadPortable(item)}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-center bg-black text-white dark:bg-white dark:text-black hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60 disabled:cursor-wait"
          >
            {isDownloadingThis
              ? `Downloading ${item.name} (${percent ?? 0}%)...`
              : `Download ${item.name}`}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onDownloadStandard(item)}
            className="flex-1 min-w-[96px] py-2.5 px-4 rounded-xl text-xs font-bold text-center bg-black text-white dark:bg-white dark:text-black hover:opacity-90 transition-opacity cursor-pointer"
          >
            {`Download ${item.name}`}
          </button>
        )}
      </div>
    </article>
  );
});

interface OpenCardProps {
  item: DownloaderEntry;
  onOpen: (item: DownloaderEntry) => void;
}

const OpenCard = React.memo(function OpenCard({ item, onOpen }: OpenCardProps) {
  return (
    <article className="liquid-card rounded-2xl p-5 flex flex-col justify-between gap-4">
      <div className="space-y-1">
        <h3 className="font-display font-bold text-base">{item.openLabel}</h3>
        <p className="text-xs opacity-65 leading-relaxed">{item.openSubtitle}</p>
      </div>
      <div>
        <button
          type="button"
          onClick={() => onOpen(item)}
          className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-black text-white dark:bg-white dark:text-black hover:opacity-90 transition-opacity cursor-pointer"
        >
          {item.openLabel}
        </button>
      </div>
    </article>
  );
});

interface ActiveGameSession {
  title: string;
  launchPath: string;
  embeddable: boolean;
  payload: { gameId?: string; slug?: string; versionIndex?: number; directUrl?: string };
}

const GamePlayerOverlay = React.memo(function GamePlayerOverlay({
  session,
  onClose,
  onOpenDirectTab
}: {
  session: ActiveGameSession;
  onClose: () => void;
  onOpenDirectTab: (payload: ActiveGameSession['payload']) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [fps, setFps] = useState<number>(60);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [iframeLoaded, setIframeLoaded] = useState<boolean>(false);
  const [showSlowHint, setShowSlowHint] = useState<boolean>(false);

  // Reset load indicators whenever launchPath changes
  useEffect(() => {
    setIframeLoaded(false);
    setShowSlowHint(false);
    if (!session.embeddable) return;
    const timer = setTimeout(() => {
      setShowSlowHint(true);
    }, 4500);
    return () => clearTimeout(timer);
  }, [session.launchPath, session.embeddable]);

  // Live FPS counter updated every 500ms (zero unnecessary React churn)
  useEffect(() => {
    let rafId = 0;
    let frames = 0;
    let lastSample = performance.now();

    const tick = (now: number) => {
      frames += 1;
      const elapsed = now - lastSample;
      if (elapsed >= 500) {
        setFps(Math.round((frames * 1000) / elapsed));
        frames = 0;
        lastSample = now;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Live Ping probe against lightweight /api/ping endpoint every 2 seconds
  useEffect(() => {
    let cancelled = false;

    const measurePing = async () => {
      const started = performance.now();
      try {
        const res = await fetch('/api/ping', { cache: 'no-store' });
        if (!cancelled && (res.ok || res.status === 204)) {
          setPingMs(Math.max(1, Math.round(performance.now() - started)));
        }
      } catch {
        // Ignore transient offline errors
      }
    };

    void measurePing();
    const timer = setInterval(() => {
      void measurePing();
    }, 2000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside restricted iframes
    }
  }, []);

  return (
    <div ref={containerRef} className="fixed inset-0 z-40 bg-[#08080a] flex flex-col">
      {/* Top-Left Compact Controls */}
      <div className="fixed top-3 left-3 z-50 flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 bg-black/85 text-white border border-white/15 backdrop-blur-md shadow-lg">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold hover:bg-white hover:text-black transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>
        <span className="h-3.5 w-px bg-white/20" />
        <span className="text-xs font-display font-semibold max-w-[130px] sm:max-w-[220px] truncate px-1">
          {session.title}
        </span>
        {session.embeddable && (
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        )}
        <a
          href={session.launchPath}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onOpenDirectTab(session.payload)}
          title="Open in New Tab"
          aria-label="Open in New Tab"
          className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer inline-flex items-center"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Top-Right Corner Live FPS & Ping HUD */}
      <div
        aria-label="Performance HUD"
        className="fixed top-3 right-3 z-50 pointer-events-none select-none rounded-xl px-3 py-1.5 bg-black/85 text-white border border-white/15 backdrop-blur-md font-mono-tabular text-xs flex items-center gap-3 shadow-lg"
      >
        <span className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <span className="text-white/60">FPS</span>
          <span className="font-bold text-white">{fps}</span>
        </span>
        <span className="h-3 w-px bg-white/20" />
        <span className="flex items-center gap-1.5">
          <span className="text-white/60">PING</span>
          <span className="font-bold text-white">
            {pingMs !== null ? `${pingMs} ms` : '-- ms'}
          </span>
        </span>
      </div>

      {!session.embeddable ? (
        /* Host blocks iframe embedding (X-Frame-Options / CSP / disableEmbedding) */
        <div className="flex-1 flex items-center justify-center p-6 text-white text-center">
          <div className="max-w-md w-full rounded-2xl border border-white/15 bg-white/5 p-7 space-y-4">
            <h2 className="font-display font-bold text-xl">{session.title}</h2>
            <p className="text-xs text-white/70 leading-relaxed">
              This game&apos;s site blocks embedded windows. Click below to launch it fullscreen without a black screen.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
              <a
                href={session.launchPath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-xs font-bold bg-white text-black hover:opacity-90 transition-opacity"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Launch {session.title}</span>
              </a>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-3 rounded-xl text-xs font-semibold border border-white/20 hover:bg-white/10 transition-colors cursor-pointer"
              >
                Back to Games
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative flex-1 w-full h-full">
          {!iframeLoaded && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white pointer-events-none">
              <Loader2 className="w-6 h-6 animate-spin text-white/80" />
              <p className="text-xs font-mono-tabular text-white/70">
                Loading {session.title}...
              </p>
            </div>
          )}

          <iframe
            src={session.launchPath}
            title={session.title}
            referrerPolicy="strict-origin-when-cross-origin"
            allow="fullscreen; gamepad; autoplay; clipboard-read; clipboard-write; pointer-lock; accelerometer; gyroscope; encrypted-media; midi; xr-spatial-tracking"
            allowFullScreen
            onLoad={() => setIframeLoaded(true)}
            className="w-full h-full border-0 bg-transparent"
          />

          {showSlowHint && (
            <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2.5 rounded-xl px-3.5 py-2 bg-black/85 text-white border border-white/15 backdrop-blur-md text-xs shadow-lg">
              <span className="text-white/75">Seeing a black screen?</span>
              <a
                href={session.launchPath}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onOpenDirectTab(session.payload)}
                className="px-2.5 py-1 rounded-lg bg-white text-black font-bold hover:opacity-90 transition-opacity"
              >
                Open Direct
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

export default function App() {
  const { isLoggedIn, isRestoring } = useAuthSession();
  const { isOwner, isAdmin, serverRole } = useMathEconomy();
  const canAccessLauncher =
    isOwner || isAdmin || serverRole === 'admin' || serverRole === 'goliska_hattare';
  const canAccessLauncherRef = useRef(canAccessLauncher);
  canAccessLauncherRef.current = canAccessLauncher;
  const giftAlerts = useGiftAlerts();
  const serverAnnouncement = useServerAnnouncement();
  const activeGameSlug = useActiveGameSlugForAlerts();
  const activeAbuse = useOwnerAbuseEvent();
  const [isDark, setIsDark] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<
    'downloader' | 'forceopen' | 'games' | 'recent' | 'requests'
  >('downloader');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_PAGE_SIZE);
  const [statusMessage, setStatusMessage] = useState<string>('');

  // Private catalog & live on-open health verification state
  const [games, setGames] = useState<GameItem[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState<boolean>(false);
  const [healthStatus, setHealthStatus] = useState<'checking' | 'done' | 'error'>('checking');
  const [removedLiveCount, setRemovedLiveCount] = useState<number>(0);

  // Requested games ("What games should I add?" -> "Games Y'all Want")
  const [gameRequests, setGameRequests] = useState<GameRequestEntry[]>([]);
  const [requestsLoaded, setRequestsLoaded] = useState<boolean>(false);
  const [showRequestModal, setShowRequestModal] = useState<boolean>(false);
  const [requestName, setRequestName] = useState<string>('');
  const [requestNote, setRequestNote] = useState<string>('');
  const [submittingRequest, setSubmittingRequest] = useState<boolean>(false);
  const [requestError, setRequestError] = useState<string>('');

  // Direct website launch & active in-app player state
  const [launchingCard, setLaunchingCard] = useState<{
    cardKey: string;
    versionIndex: number;
  } | null>(null);
  const [activeGame, setActiveGame] = useState<ActiveGameSession | null>(null);

  // Recent games (slugs only — never stores URLs)
  const [recentSlugs, setRecentSlugs] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_GAMES_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string')
        : [];
    } catch {
      return [];
    }
  });

  // Portable Roblox ZIP download progress state
  const [portableDownload, setPortableDownload] = useState<{
    target: 'player' | 'studio';
    percent: number;
  } | null>(null);

  // Disguise gate: opens as Multiplikationstabellen.se until "Ahmad launcher" is searched
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);

  // Typing intro state (kept off until explicitly needed so disguise stays clean)
  const [showIntro, setShowIntro] = useState<boolean>(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const gamesRef = useRef<GameItem[]>([]);
  useEffect(() => {
    gamesRef.current = games;
  }, [games]);

  useEffect(() => {
    const root = document.documentElement;
    if (isUnlocked && isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = isUnlocked ? 'en' : 'sv';
    document.title = isUnlocked
      ? 'Ahmad Launcher'
      : 'Ahmadmultiplikation';
  }, [isDark, isUnlocked]);

  useEffect(() => {
    if (isUnlocked && !canAccessLauncher) {
      setActiveGame(null);
      setShowIntro(false);
      setIsUnlocked(false);
    }
  }, [isUnlocked, canAccessLauncher]);

  const handleUnlockLauncher = useCallback(() => {
    if (!canAccessLauncherRef.current) return;
    setIsUnlocked(true);
    setShowIntro(true);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleCloakToMath = useCallback(() => {
    setActiveGame(null);
    setIsUnlocked(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const recordRecentGame = useCallback((gameId?: string, slug?: string) => {
    const matched = gamesRef.current.find(
      (g) => (gameId && g.id === gameId) || (slug && g.slug === slug.toLowerCase())
    );
    const resolvedSlug = matched?.slug || slug?.toLowerCase();
    if (!resolvedSlug) return;
    setRecentSlugs((prev) => {
      const next = [resolvedSlug, ...prev.filter((s) => s !== resolvedSlug)].slice(
        0,
        MAX_RECENT_GAMES
      );
      try {
        localStorage.setItem(RECENT_GAMES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const clearRecentGames = useCallback(() => {
    setRecentSlugs([]);
    try {
      localStorage.removeItem(RECENT_GAMES_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Open game inside in-app player (with corner FPS & Ping HUD) via masked launch token
  const launchMaskedTarget = useCallback(
    async (
      payload: { gameId?: string; slug?: string; versionIndex?: number; directUrl?: string },
      cardKey?: string,
      refreshTokenOnly = false
    ) => {
      if (cardKey) {
        setLaunchingCard({ cardKey, versionIndex: payload.versionIndex ?? 0 });
      }
      if (payload.gameId || payload.slug) {
        recordRecentGame(payload.gameId, payload.slug);
      }
      try {
        const res = await fetch('/api/launch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as {
            error?: string;
            removedGameId?: string;
          };
          if (errData.removedGameId) {
            setGames((prev) => prev.filter((g) => g.id !== errData.removedGameId));
            setRemovedLiveCount((prev) => prev + 1);
          }
          setStatusMessage(errData.error || 'Unable to open that game link right now.');
          setLaunchingCard(null);
          return;
        }
        const data = (await res.json()) as {
          launchPath: string;
          title: string;
          embeddable?: boolean;
        };
        scrubAddressBar();
        setLaunchingCard(null);

        const embeddable = data.embeddable !== false;
        const isTopLevelWindow = (() => {
          try {
            return window.self === window.top;
          } catch {
            return false;
          }
        })();

        // If refreshing fallback link only, update session token silently
        if (refreshTokenOnly) {
          setActiveGame((prev) =>
            prev
              ? {
                  ...prev,
                  launchPath: data.launchPath,
                  embeddable
                }
              : prev
          );
          return;
        }

        // If host blocks iframe embedding AND we're running top-level, navigate straight to the game
        if (!embeddable && isTopLevelWindow) {
          window.location.assign(data.launchPath);
          return;
        }

        setActiveGame({
          title: data.title,
          launchPath: data.launchPath,
          embeddable,
          payload
        });
      } catch {
        setStatusMessage('Connection error while opening game website.');
        setLaunchingCard(null);
      }
    },
    [recordRecentGame]
  );

  const handleCloseActiveGame = useCallback(() => {
    setActiveGame(null);
  }, []);

  const handleOpenDirectFromPlayer = useCallback(
    (payload: ActiveGameSession['payload']) => {
      void launchMaskedTarget(payload, undefined, true);
    },
    [launchMaskedTarget]
  );

  const handleGameCardLaunch = useCallback(
    (gameId: string, versionIndex: number, cardKey: string) => {
      void launchMaskedTarget({ gameId, versionIndex }, cardKey);
    },
    [launchMaskedTarget]
  );

  // Parse direct URL / slug entered in URL bar on open, then IMMEDIATELY clear the URL bar to /
  useEffect(() => {
    const handleLocationTarget = () => {
      const target = parseUrlBarTarget(window.location);
      scrubAddressBar();
      if (target && canAccessLauncherRef.current) {
        setIsUnlocked(true);
        setShowIntro(false);
        setActiveTab('games');
        void launchMaskedTarget(target);
      }
    };

    handleLocationTarget();
    window.addEventListener('hashchange', handleLocationTarget);
    window.addEventListener('popstate', handleLocationTarget);
    return () => {
      window.removeEventListener('hashchange', handleLocationTarget);
      window.removeEventListener('popstate', handleLocationTarget);
    };
  }, [launchMaskedTarget]);

  // Load sanitized catalog & run health verification once launcher is unlocked
  useEffect(() => {
    if (!isUnlocked) return;
    let cancelled = false;
    let healthTimer: ReturnType<typeof setTimeout> | null = null;

    async function runHealthCheck() {
      try {
        if (!cancelled) setHealthStatus('checking');
        const checkRes = await fetch('/api/health-check', {
          method: 'POST',
          cache: 'no-store'
        });
        if (checkRes.ok) {
          const report = (await checkRes.json()) as {
            removedIds: string[];
            removedCount: number;
            activeCount: number;
          };
          if (!cancelled) {
            if (Array.isArray(report.removedIds) && report.removedIds.length > 0) {
              const deadSet = new Set(report.removedIds);
              setGames((prev) => prev.filter((g) => !deadSet.has(g.id)));
              setRemovedLiveCount((prev) => prev + report.removedCount);
            }
            setHealthStatus('done');
          }
        } else if (!cancelled) {
          setHealthStatus('error');
        }
      } catch {
        if (!cancelled) {
          setHealthStatus('error');
        }
      }
    }

    async function loadAndVerifyCatalog() {
      try {
        const res = await fetch('/api/games', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as { games: GameItem[]; total: number };
          if (!cancelled) {
            setGames(data.games || []);
            setCatalogLoaded(true);
          }
        }
      } catch {
        if (!cancelled) {
          setCatalogLoaded(true);
        }
      }

      if (!cancelled) {
        healthTimer = setTimeout(() => {
          void runHealthCheck();
        }, 650);
      }
    }

    async function loadGameRequests() {
      try {
        const res = await fetch('/api/game-requests', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as { requests: GameRequestEntry[] };
          if (!cancelled) {
            setGameRequests(data.requests || []);
          }
        }
      } catch {
        // Ignore network errors on optional requests list
      } finally {
        if (!cancelled) {
          setRequestsLoaded(true);
        }
      }
    }

    void loadAndVerifyCatalog();
    void loadGameRequests();
    return () => {
      cancelled = true;
      if (healthTimer) clearTimeout(healthTimer);
    };
  }, [isUnlocked]);

  const handleSubmitGameRequest = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmedName = requestName.trim();
      if (!trimmedName) {
        setRequestError('Please type a game name.');
        return;
      }
      setSubmittingRequest(true);
      setRequestError('');
      try {
        const res = await fetch('/api/game-requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: trimmedName,
            note: requestNote.trim()
          })
        });
        const data = (await res.json()) as {
          error?: string;
          duplicate?: boolean;
          request?: GameRequestEntry;
          requests?: GameRequestEntry[];
        };
        if (!res.ok) {
          setRequestError(data.error || 'Could not save your request.');
          return;
        }
        if (Array.isArray(data.requests)) {
          setGameRequests(data.requests);
        }
        setRequestName('');
        setRequestNote('');
        setShowRequestModal(false);
        setStatusMessage(
          data.duplicate
            ? `"${data.request?.name || trimmedName}" is already in Games Y'all Want — added your vote!`
            : `Added "${data.request?.name || trimmedName}" to Games Y'all Want!`
        );
      } catch {
        setRequestError('Connection error while saving your request.');
      } finally {
        setSubmittingRequest(false);
      }
    },
    [requestName, requestNote]
  );

  const handleVoteGameRequest = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/game-requests/${encodeURIComponent(id)}/vote`, {
        method: 'POST'
      });
      if (res.ok) {
        const data = (await res.json()) as { requests?: GameRequestEntry[] };
        if (Array.isArray(data.requests)) {
          setGameRequests(data.requests);
        }
      }
    } catch {
      // Ignore vote network errors
    }
  }, []);

  // Keep browser address bar clean on tab changes
  useEffect(() => {
    scrubAddressBar();
  }, [activeTab]);

  const handleIntroDone = useCallback(() => {
    setShowIntro(false);
  }, []);

  useEffect(() => {
    setVisibleCount(INITIAL_PAGE_SIZE);
  }, [deferredSearchQuery]);

  // Ctrl+K shortcut to jump to Games search bar when unlocked
  useEffect(() => {
    if (!isUnlocked) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveTab('games');
        setTimeout(() => searchInputRef.current?.focus(), 20);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isUnlocked]);

  const triggerDownloadFile = useCallback((path: string, filename?: string) => {
    const link = document.createElement('a');
    link.href = path;
    if (filename) {
      link.download = filename;
    } else {
      link.setAttribute('download', '');
    }
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => link.remove(), 1000);
  }, []);

  const triggerAutoDownloadAndForceOpen = useCallback(
    async (item: DownloaderEntry) => {
      if (item.target === 'xvpn') {
        setStatusMessage('Opening Microsoft Store and searching for xvpn...');
        window.location.href = 'ms-windows-store://search/?query=xvpn';
        return;
      }

      // Trigger synchronously inside user click so ALL browsers allow the download
      const downloadPath = `/api/download/${encodeURIComponent(item.target)}`;
      triggerDownloadFile(downloadPath);
      setStatusMessage(`Downloading ${item.name} to your Downloads...`);
    },
    [triggerDownloadFile]
  );

  const triggerRobloxPortableZip = useCallback(
    async (item: DownloaderEntry) => {
      if (portableDownload) return;
      const target = item.target === 'studio' ? 'studio' : 'player';
      setPortableDownload({ target, percent: 0 });
      try {
        await downloadPortableRobloxZip(target, (info) => {
          setPortableDownload({ target, percent: info.percent });
          setStatusMessage(info.stage);
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Download failed';
        setStatusMessage(`Could not download ${item.name}: ${msg}. Please try again.`);
      } finally {
        setPortableDownload(null);
      }
    },
    [portableDownload]
  );

  const triggerForceOpen = useCallback(
    async (item: DownloaderEntry) => {
      if (item.target === 'xvpn') {
        setStatusMessage(
          'Triggered Microsoft Store search for X-VPN (requires Microsoft Store to be allowed on your PC).'
        );
        window.location.href = 'ms-windows-store://search/?query=xvpn';
        return;
      }

      // If running inside local Python companion (localhost/127.0.0.1), force-open locally first
      const isLocalHost =
        window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
      if (isLocalHost) {
        try {
          const res = await fetch(
            `/api/roblox/force-open?target=${encodeURIComponent(item.target)}`
          );
          const data = (await res.json()) as {
            force_opened_local?: boolean;
            found_executable?: string;
          };
          if (data.force_opened_local) {
            setStatusMessage(`Force-opened local ${item.name} (${data.found_executable})!`);
            return;
          }
        } catch {
          // fall through to Windows RunAsInvoker .cmd opener
        }
      }

      // From any browser on Windows: download one-click opener script
      const openerPath = `/api/opener-script/${encodeURIComponent(item.target)}?mode=open`;
      const filename = `Ahmad_Open_${item.target.replace(/[^a-z0-9_-]/gi, '')}.cmd`;
      triggerDownloadFile(openerPath, filename);
      setStatusMessage(
        `Downloaded ${filename} — open it from your Downloads to open ${item.name}.`
      );
    },
    [triggerDownloadFile]
  );

  const recentGameItems = useMemo(() => {
    if (recentSlugs.length === 0 || games.length === 0) return [];
    const bySlug = new Map<string, GameItem>();
    for (const g of games) {
      if (!bySlug.has(g.slug)) bySlug.set(g.slug, g);
    }
    const items: GameItem[] = [];
    for (const slug of recentSlugs) {
      const match = bySlug.get(slug);
      if (match) items.push(match);
    }
    return items;
  }, [recentSlugs, games]);

  const searchableGames = useMemo(
    () =>
      games.map((game) => ({
        game,
        lowerTitle: game.title.toLowerCase()
      })),
    [games]
  );

  const filteredGames = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    if (!q) return games;
    const matches: GameItem[] = [];
    for (let i = 0; i < searchableGames.length; i++) {
      if (searchableGames[i].lowerTitle.includes(q)) {
        matches.push(searchableGames[i].game);
      }
    }
    return matches;
  }, [games, searchableGames, deferredSearchQuery]);

  const visibleGames = useMemo(
    () => filteredGames.slice(0, visibleCount),
    [filteredGames, visibleCount]
  );

  if (isRestoring) {
    return (
      <div className="min-h-screen bg-[#f4f8fb] flex flex-col items-center justify-center gap-3">
        <div className="w-9 h-9 border-4 border-[#37a7e9] border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-black text-[#334155]">Laddar ditt konto och sparade framsteg...</span>
      </div>
    );
  }

  if (!isLoggedIn) {
    return <AuthGateScreen />;
  }

  const giftToastBanner = giftAlerts.length > 0 && (
    <div className="fixed bottom-4 right-4 z-[80] max-w-sm rounded-2xl bg-[#0f172a] border-2 border-[#4ade80] text-white shadow-2xl p-3.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#4ade80]">
          <Gift className="w-4 h-4" />
          <span>Ny gåva mottagen! ({giftAlerts.length})</span>
        </span>
        <button
          type="button"
          onClick={() => void acknowledgeGifts()}
          className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[11px] font-bold cursor-pointer"
        >
          OK ✓
        </button>
      </div>
      <div className="space-y-1 max-h-28 overflow-y-auto text-xs">
        {giftAlerts.slice(0, 3).map((g) => (
          <div key={g.id} className="rounded-lg bg-white/5 px-2.5 py-1.5 font-semibold">
            <strong className="text-[#fde047]">{g.fromUsername}</strong> skickade {g.label}
          </div>
        ))}
      </div>
    </div>
  );

  const shouldShowAnnouncement = Boolean(
    serverAnnouncement &&
      (!serverAnnouncement.targetSlug || serverAnnouncement.targetSlug === activeGameSlug)
  );
  const targetedGameTitle = serverAnnouncement?.targetSlug
    ? MATH_GAME_CATALOG.find((g) => g.slug === serverAnnouncement.targetSlug)?.title ??
      serverAnnouncement.targetSlug
    : null;

  const announcementBanner = shouldShowAnnouncement && serverAnnouncement && (
    <div
      className={`fixed top-3 left-1/2 -translate-x-1/2 z-[90] w-[92%] max-w-lg rounded-2xl border-2 shadow-2xl px-4 py-2.5 flex items-center justify-between gap-3 ${
        serverAnnouncement.senderRole === 'helper'
          ? 'bg-gradient-to-r from-[#059669] to-[#10b981] border-[#6ee7b7] text-white'
          : serverAnnouncement.senderRole === 'admin'
          ? 'bg-gradient-to-r from-[#0284c7] to-[#2563eb] border-[#7dd3fc] text-white'
          : 'bg-gradient-to-r from-[#ca8a04] to-[#eab308] border-[#fef08a] text-[#0f172a]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Megaphone className="w-5 h-5 shrink-0" />
        <div className="text-xs font-extrabold leading-snug truncate sm:whitespace-normal">
          {targetedGameTitle && (
            <span className="mr-1.5 inline-block px-1.5 py-0.5 rounded bg-black/20 text-[10px] font-black uppercase tracking-wide">
              🎮 {targetedGameTitle}
            </span>
          )}
          <span className="uppercase tracking-wide opacity-90">
            {serverAnnouncement.senderRole === 'helper'
              ? `🤝 Hjälp-tips från ${serverAnnouncement.fromUsername}: `
              : serverAnnouncement.senderRole === 'admin'
              ? `🛡️ Admin-utrop från ${serverAnnouncement.fromUsername}: `
              : `👑 Ägar-utrop från ${serverAnnouncement.fromUsername}: `}
          </span>
          <span>{serverAnnouncement.message}</span>
        </div>
      </div>
      <button
        type="button"
        onClick={clearServerAnnouncement}
        aria-label="Stäng utrop"
        className="p-1 rounded-lg bg-black/15 hover:bg-black/25 cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  const lobbyDiscoOverlay = !activeGameSlug &&
    activeAbuse &&
    (!activeAbuse.targetSlug || activeAbuse.targetSlug === 'global') && (
      <div className="pointer-events-none fixed inset-0 z-[75] overflow-hidden">
        <div className="absolute inset-0 border-[4px] border-[#ec4899]/80 shadow-[inset_0_0_55px_rgba(236,72,153,0.4),inset_0_0_90px_rgba(56,189,248,0.3)] disco-color-cycle" />
        <div
          className="disco-beam-left absolute -top-24 -left-16 w-[48vw] h-[145vh]"
          style={{
            background:
              'conic-gradient(from 135deg at 10% 0%, transparent 0deg, rgba(236,72,153,0.32) 18deg, rgba(250,204,21,0.25) 32deg, transparent 52deg)'
          }}
        />
        <div
          className="disco-beam-right absolute -top-24 -right-16 w-[48vw] h-[145vh]"
          style={{
            background:
              'conic-gradient(from 205deg at 90% 0%, transparent 0deg, rgba(56,189,248,0.34) 18deg, rgba(168,85,247,0.28) 34deg, transparent 54deg)'
          }}
        />
      </div>
    );

  if (!isUnlocked || !canAccessLauncher) {
    return (
      <>
        {lobbyDiscoOverlay}
        {announcementBanner}
        <MathFrontPage onUnlockLauncher={handleUnlockLauncher} />
        {giftToastBanner}
      </>
    );
  }

  return (
    <div className="min-h-screen relative selection:bg-white selection:text-black dark:selection:bg-white dark:selection:text-black">
      {announcementBanner}
      {/* Intro Typing Screen */}
      {showIntro && <IntroOverlay onDone={handleIntroDone} />}

      {/* In-App Game Player with Corner FPS & Ping HUD */}
      {activeGame && (
        <GamePlayerOverlay
          session={activeGame}
          onClose={handleCloseActiveGame}
          onOpenDirectTab={handleOpenDirectFromPlayer}
        />
      )}

      {/* Quick Return to Math Site (Cloak) */}
      <button
        type="button"
        onClick={handleCloakToMath}
        title="Return to Multiplikationstabellen.se"
        className="fixed top-4 left-4 z-30 px-3 py-2 rounded-xl text-xs font-semibold liquid-glass hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-all flex items-center gap-1.5 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
        <span>Math</span>
      </button>

      {/* Theme Toggle */}
      <button
        type="button"
        onClick={() => setIsDark((prev) => !prev)}
        className="fixed top-4 right-4 z-30 px-3 py-2 rounded-xl text-xs font-semibold liquid-glass hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-all flex items-center gap-1.5 cursor-pointer"
      >
        <Contrast className="w-3.5 h-3.5" />
        <span>◐ BW Mode</span>
      </button>

      {/* Clean Header & Tabs */}
      <header className="pt-10 pb-6 px-4 text-center flex flex-col items-center gap-2">
        <h1 className="font-display font-black text-3xl sm:text-5xl tracking-tight">
          Ahmad Launcher
        </h1>
        <p className="text-xs sm:text-sm opacity-65 font-medium">
          To bypass Göliska ENC
        </p>
        <div className="font-mono-tabular text-xs opacity-60 min-h-[18px]">
          {INTRO_TEXT}
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Main Tabs"
          className="mt-4 liquid-glass rounded-2xl p-1.5 inline-flex flex-wrap items-center justify-center gap-2"
        >
          <button
            type="button"
            onClick={() => setActiveTab('downloader')}
            className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'downloader'
                ? 'bg-black text-white dark:bg-white dark:text-black shadow-sm'
                : 'opacity-75 hover:opacity-100'
            }`}
          >
            Downloader
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('forceopen')}
            className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'forceopen'
                ? 'bg-black text-white dark:bg-white dark:text-black shadow-sm'
                : 'opacity-75 hover:opacity-100'
            }`}
          >
            Open
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('games')}
            className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'games'
                ? 'bg-black text-white dark:bg-white dark:text-black shadow-sm'
                : 'opacity-75 hover:opacity-100'
            }`}
          >
            Games
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('recent')}
            className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'recent'
                ? 'bg-black text-white dark:bg-white dark:text-black shadow-sm'
                : 'opacity-75 hover:opacity-100'
            }`}
          >
            Recent Games
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-black text-white dark:bg-white dark:text-black shadow-sm'
                : 'opacity-75 hover:opacity-100'
            }`}
          >
            Games Y&apos;all Want
          </button>
        </nav>
      </header>

      {/* "What games should I add?" Request Modal */}
      {showRequestModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="request-modal-title"
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmitGameRequest}
            className="liquid-glass-elevated rounded-2xl p-6 w-full max-w-md space-y-4 text-left"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="request-modal-title" className="font-display font-bold text-lg">
                What games should I add?
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowRequestModal(false);
                  setRequestError('');
                }}
                aria-label="Close modal"
                className="p-1.5 rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs opacity-70">
              Type a game you want added and it will show up in the Games Y&apos;all Want tab.
            </p>
            <div className="space-y-3">
              <div>
                <label htmlFor="req-game-name" className="block text-xs font-semibold mb-1.5">
                  Game Name
                </label>
                <input
                  id="req-game-name"
                  type="text"
                  maxLength={80}
                  required
                  autoFocus
                  value={requestName}
                  onChange={(e) => setRequestName(e.target.value)}
                  placeholder="e.g. Minecraft 1.8, Subway Surfers..."
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm liquid-glass focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>
              <div>
                <label htmlFor="req-game-note" className="block text-xs font-semibold mb-1.5">
                  Notes / Version (optional)
                </label>
                <input
                  id="req-game-note"
                  type="text"
                  maxLength={180}
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  placeholder="e.g. Unblocked version or specific edition"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm liquid-glass focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>
              {requestError && (
                <p className="text-xs text-red-500 font-medium">{requestError}</p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowRequestModal(false);
                  setRequestError('');
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold opacity-75 hover:opacity-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingRequest}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-black text-white dark:bg-white dark:text-black hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
              >
                {submittingRequest ? 'Submitting...' : 'Submit Game'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Status Toast */}
      {statusMessage && (
        <div className="max-w-2xl mx-auto mb-6 px-4">
          <div className="liquid-glass rounded-xl px-4 py-3 text-xs font-mono-tabular text-center">
            {statusMessage}
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="max-w-[1360px] mx-auto px-4 sm:px-8 pb-20">
        {activeTab === 'downloader' && (
          /* TAB 1: Downloader */
          <div className="space-y-8">
            {DOWNLOADER_GROUPS.map((group) => (
              <section key={group.section} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-lg tracking-tight">
                    {group.section}
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {group.items.map((item) => {
                    const isPortable = item.target === 'player' || item.target === 'studio';
                    const isDownloadingThis = portableDownload?.target === item.target;
                    return (
                      <DownloaderCard
                        key={item.name}
                        item={item}
                        isPortable={isPortable}
                        isDownloadingThis={isDownloadingThis}
                        isAnyPortableDownloading={portableDownload !== null}
                        percent={isDownloadingThis ? portableDownload.percent : null}
                        onDownloadPortable={triggerRobloxPortableZip}
                        onDownloadStandard={triggerAutoDownloadAndForceOpen}
                      />
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        {activeTab === 'forceopen' && (
          /* TAB 2: Open */
          <div className="space-y-8">
            {DOWNLOADER_GROUPS.map((group) => (
              <section key={group.openerSection} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-lg tracking-tight">
                    {group.openerSection}
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {group.items.map((item) => (
                    <OpenCard key={item.target} item={item} onOpen={triggerForceOpen} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

        {activeTab === 'games' && (
          /* TAB 3: Games (Zero exposed URLs — masked single-use in-app launcher) */
          <div className="space-y-6">
            <div className="max-w-xl mx-auto space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${games.length.toLocaleString()} verified games... (Ctrl+K)`}
                  aria-label="Search games"
                  className="w-full pl-11 pr-16 py-3 rounded-2xl text-sm liquid-glass focus:outline-none focus:border-black dark:focus:border-white"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono-tabular opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Live Health Verification Bar + Request Game Button */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-2">
                <span className="flex items-center gap-1.5 font-mono-tabular opacity-75">
                  {healthStatus === 'checking' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>
                        {catalogLoaded
                          ? `Checking ${games.length.toLocaleString()} games live...`
                          : 'Loading games...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      <span>
                        {filteredGames.length.toLocaleString()} verified working games
                        {removedLiveCount > 0 ? ` (${removedLiveCount} offline removed)` : ''}
                      </span>
                    </>
                  )}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setRequestError('');
                    setShowRequestModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-black text-white dark:bg-white dark:text-black hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>What games should I add?</span>
                </button>
              </div>
            </div>

            {!catalogLoaded ? (
              <div className="text-center py-16 text-xs font-mono-tabular opacity-65">
                Loading verified catalog...
              </div>
            ) : (
              <div className="space-y-8">
                {!deferredSearchQuery.trim() && recentGameItems.length > 0 && (
                  <section aria-label="Recent Games" className="space-y-3">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <h2 className="font-display font-bold text-base tracking-tight">
                        Recent Games
                      </h2>
                      <button
                        type="button"
                        onClick={clearRecentGames}
                        className="text-xs font-mono-tabular opacity-65 hover:opacity-100 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                      {recentGameItems.map((game) => {
                        const cardKey = `recent-${game.id}`;
                        return (
                          <GameCard
                            key={cardKey}
                            game={game}
                            cardKey={cardKey}
                            launchingVersionIdx={
                              launchingCard?.cardKey === cardKey ? launchingCard.versionIndex : null
                            }
                            onLaunch={handleGameCardLaunch}
                          />
                        );
                      })}
                    </div>
                  </section>
                )}

                <section aria-label="Games Grid" className="space-y-3">
                  {!deferredSearchQuery.trim() && recentGameItems.length > 0 && (
                    <div className="px-1">
                      <h2 className="font-display font-bold text-base tracking-tight">
                        All Games
                      </h2>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {visibleGames.map((game) => {
                      const cardKey = `all-${game.id}`;
                      return (
                        <GameCard
                          key={cardKey}
                          game={game}
                          cardKey={cardKey}
                          launchingVersionIdx={
                            launchingCard?.cardKey === cardKey ? launchingCard.versionIndex : null
                          }
                          onLaunch={handleGameCardLaunch}
                        />
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {visibleCount < filteredGames.length && (
              <div className="text-center pt-4">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_INCREMENT)}
                  className="px-6 py-3 rounded-xl text-xs font-bold bg-black text-white dark:bg-white dark:text-black hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Load More Games
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'recent' && (
          /* TAB 4: Recent Games */
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="font-display font-bold text-lg tracking-tight">
                Recent Games
              </h2>
              {recentGameItems.length > 0 && (
                <button
                  type="button"
                  onClick={clearRecentGames}
                  className="text-xs font-mono-tabular opacity-65 hover:opacity-100 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {!catalogLoaded ? (
              <div className="text-center py-16 text-xs font-mono-tabular opacity-65">
                Loading recent games...
              </div>
            ) : recentGameItems.length === 0 ? (
              <div className="liquid-card rounded-2xl p-8 text-center max-w-md mx-auto space-y-4">
                <p className="text-sm font-medium opacity-75">
                  No recent games yet. Play any game in the Games tab and it will appear here.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('games')}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-black text-white dark:bg-white dark:text-black hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Browse Games
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {recentGameItems.map((game) => {
                  const cardKey = `recenttab-${game.id}`;
                  return (
                    <GameCard
                      key={cardKey}
                      game={game}
                      cardKey={cardKey}
                      launchingVersionIdx={
                        launchingCard?.cardKey === cardKey ? launchingCard.versionIndex : null
                      }
                      onLaunch={handleGameCardLaunch}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'requests' && (
          /* TAB 5: Games Y'all Want */
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
              <div>
                <h2 className="font-display font-bold text-lg tracking-tight">
                  Games Y&apos;all Want
                </h2>
                <p className="text-xs opacity-65">
                  Games requested from &ldquo;What games should I add?&rdquo;
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRequestError('');
                  setShowRequestModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-black text-white dark:bg-white dark:text-black hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>What games should I add?</span>
              </button>
            </div>

            {!requestsLoaded ? (
              <div className="text-center py-16 text-xs font-mono-tabular opacity-65">
                Loading requested games...
              </div>
            ) : gameRequests.length === 0 ? (
              <div className="liquid-card rounded-2xl p-8 text-center max-w-md mx-auto space-y-4">
                <p className="text-sm font-medium opacity-75">
                  No requested games yet. Click &ldquo;What games should I add?&rdquo; to suggest one!
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRequestError('');
                    setShowRequestModal(true);
                  }}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-black text-white dark:bg-white dark:text-black hover:opacity-90 transition-opacity cursor-pointer"
                >
                  What games should I add?
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {gameRequests.map((reqItem) => (
                  <article
                    key={reqItem.id}
                    className="liquid-card rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <h3 className="font-display font-bold text-base leading-snug">
                        {reqItem.name}
                      </h3>
                      {reqItem.note && (
                        <p className="text-xs opacity-65 leading-relaxed">{reqItem.note}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleVoteGameRequest(reqItem.id)}
                      className="w-full py-2 px-3 rounded-xl text-xs font-mono-tabular font-bold border border-black/20 dark:border-white/20 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors cursor-pointer flex items-center justify-center gap-2"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>+1 Want ({reqItem.votes})</span>
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
