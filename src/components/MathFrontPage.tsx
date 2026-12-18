import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, ArrowLeft, Maximize2, Minimize2, Coins, User, Timer, CheckCircle2, XCircle, RotateCcw, ShoppingBag, Flame, Crown, Gift, LogOut, Network, Copy, Check, Users, HandHelping } from 'lucide-react';
import {
  MATH_GAME_CATALOG,
  type MathGameCategory,
  type MathGameMeta,
  type MathGameSlug
} from './mathGames/mathQuestionEngine';
import { MathGameCover } from './mathGames/MathGameCovers';
import MathGamePlayer from './mathGames/MathGamePlayer';
import RobloxAvatarShop from './mathGames/RobloxAvatarShop';
import { addCoins, useMathEconomy } from './mathGames/avatarStore';
import AdminCommandModal from './mathGames/AdminCommandModal';
import GiftPlayersModal from './mathGames/GiftPlayersModal';
import FriendsModal from './mathGames/FriendsModal';
import HelpModal from './mathGames/HelpModal';
import RobloxChatBox from './mathGames/RobloxChatBox';
import { getSeasonalTheme } from './mathGames/holidayTheme3d';
import {
  fetchActiveServers,
  fetchHelpRequests,
  generateRandomServerCode,
  getGameMaxSlots,
  logoutAccount,
  openAccountSwitcher,
  parseRoomSlug,
  setActiveGameSlugForAlerts,
  setServerCode,
  useAuthSession,
  useFriendsDirectory,
  useGiftAlerts,
  useHelpRequests,
  useServerCode,
  type ActiveServerInfo
} from './mathGames/multiplayerClient';

const TABLES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

type MathSection = 'home' | 'table' | 'games' | 'speedtest' | '100sec' | 'avatar';

function isUnlockPhrase(raw: string): boolean {
  const normalized = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  return normalized === 'ahmad launcher' || normalized === 'ahmadlauncher';
}

function isGoliskaHattareQuery(raw: string): boolean {
  const normalized = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  return (
    normalized === 'golisk hattare' ||
    normalized === 'goliska hattare' ||
    normalized === 'gölisk hattare' ||
    normalized === 'göliska hattare' ||
    normalized === 'goliskhattare' ||
    normalized === 'goliskahattare'
  );
}

export default function MathFrontPage({
  onUnlockLauncher
}: {
  onUnlockLauncher: () => void;
}) {
  const { coins, isAdmin, isOwner, isHelper, serverRole } = useMathEconomy();
  const canAccessLauncher =
    isOwner || isAdmin || serverRole === 'admin' || serverRole === 'goliska_hattare';
  const isStaffMember =
    (isOwner || isAdmin || serverRole === 'admin' || isHelper || serverRole === 'helper') &&
    serverRole !== 'goliska_hattare';
  const hasGoliskaRank = serverRole === 'goliska_hattare';
  const { username } = useAuthSession();
  const giftAlerts = useGiftAlerts();
  const helpRequests = useHelpRequests();
  const openHelpCount = helpRequests.filter((r) => r.status === 'open').length;
  const { friends, incoming: friendRequests } = useFriendsDirectory();
  const currentServerCode = useServerCode();
  const [serverInput, setServerInput] = useState<string>(currentServerCode);
  const [activeServers, setActiveServers] = useState<ActiveServerInfo[]>([]);
  const [serverCopied, setServerCopied] = useState<boolean>(false);
  const [serverFeedback, setServerFeedback] = useState<string | null>(null);
  const [showGiftModal, setShowGiftModal] = useState<boolean>(false);
  const [showFriendsModal, setShowFriendsModal] = useState<boolean>(false);
  const [showHelpModal, setShowHelpModal] = useState<boolean>(false);
  const [showLobbyChat, setShowLobbyChat] = useState<boolean>(false);
  const [showAdminModal, setShowAdminModal] = useState<boolean>(false);
  const [adminInitialTab, setAdminInitialTab] = useState<'commands' | 'games' | 'help' | 'users' | 'abuse'>('commands');
  const [section, setSection] = useState<MathSection>('home');
  const [selectedTable, setSelectedTable] = useState<number>(3);
  const [searchText, setSearchText] = useState<string>('');
  const [gameFilter, setGameFilter] = useState<'all' | MathGameCategory>('all');
  const [activeMathGame, setActiveMathGame] = useState<MathGameMeta | null>(null);
  const [nativeFullscreen, setNativeFullscreen] = useState<boolean>(false);
  const [theaterFullscreen, setTheaterFullscreen] = useState<boolean>(false);
  const isFullscreen = nativeFullscreen || theaterFullscreen;
  const gameFrameWrapRef = useRef<HTMLDivElement>(null);

  // Interactive Table Quiz state
  const [quizFactor, setQuizFactor] = useState<number>(() => Math.floor(Math.random() * 12) + 1);
  const [quizAnswer, setQuizAnswer] = useState<string>('');
  const [quizFeedback, setQuizFeedback] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [quizCorrectCount, setQuizCorrectCount] = useState<number>(0);

  // Quick sidebar practice widget
  const [sideA, setSideA] = useState<number>(() => Math.floor(Math.random() * 10) + 2);
  const [sideB, setSideB] = useState<number>(() => Math.floor(Math.random() * 10) + 2);
  const [sideInput, setSideInput] = useState<string>('');
  const [sideState, setSideState] = useState<'idle' | 'ok' | 'err'>('idle');

  // Snabbhetstest (Speed Test: 20 questions)
  const [speedTables, setSpeedTables] = useState<number[]>([2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const [speedRunning, setSpeedRunning] = useState<boolean>(false);
  const [speedDone, setSpeedDone] = useState<boolean>(false);
  const [speedIndex, setSpeedIndex] = useState<number>(0);
  const [speedQuestions, setSpeedQuestions] = useState<Array<{ a: number; b: number }>>([]);
  const [speedInput, setSpeedInput] = useState<string>('');
  const [speedScore, setSpeedScore] = useState<number>(0);
  const [speedElapsedSec, setSpeedElapsedSec] = useState<number>(0);

  // 100-Sekunders Test
  const [sec100Running, setSec100Running] = useState<boolean>(false);
  const [sec100Left, setSec100Left] = useState<number>(100);
  const [sec100Q, setSec100Q] = useState<{ a: number; b: number }>({ a: 6, b: 7 });
  const [sec100Input, setSec100Input] = useState<string>('');
  const [sec100Score, setSec100Score] = useState<number>(0);
  const [sec100Best, setSec100Best] = useState<number>(0);
  const [sec100Done, setSec100Done] = useState<boolean>(false);

  useEffect(() => {
    if (!speedRunning) return;
    const t = setInterval(() => setSpeedElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [speedRunning]);

  useEffect(() => {
    setServerInput(currentServerCode);
  }, [currentServerCode]);

  useEffect(() => {
    setActiveGameSlugForAlerts(activeMathGame?.slug ?? null);
    return () => setActiveGameSlugForAlerts(null);
  }, [activeMathGame]);

  useEffect(() => {
    if (username) {
      void fetchHelpRequests();
    }
  }, [username]);

  useEffect(() => {
    let cancelled = false;
    const loadSrvs = async () => {
      const list = await fetchActiveServers();
      if (!cancelled) setActiveServers(list);
    };
    void loadSrvs();
    const timer = setInterval(() => void loadSrvs(), 8000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [currentServerCode]);

  useEffect(() => {
    if (!sec100Running) return;
    const t = setInterval(() => {
      setSec100Left((prev) => {
        if (prev <= 1) {
          setSec100Running(false);
          setSec100Done(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [sec100Running]);

  useEffect(() => {
    const onFs = () => {
      const active = Boolean(document.fullscreenElement);
      setNativeFullscreen(active);
      if (!active) setTheaterFullscreen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTheaterFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isFullscreen]);

  const handleSearchChange = (val: string) => {
    setSearchText(val);
    if (isUnlockPhrase(val) && canAccessLauncher) {
      setSearchText('');
      onUnlockLauncher();
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isUnlockPhrase(searchText)) {
      if (canAccessLauncher) {
        setSearchText('');
        onUnlockLauncher();
      }
      return;
    }
    if (isGoliskaHattareQuery(searchText)) {
      return;
    }
    const q = searchText.trim().toLowerCase();
    const numMatch = q.match(/^(\d{1,2})/);
    if (numMatch) {
      const n = Number(numMatch[1]);
      if (n >= 1 && n <= 12) {
        setSelectedTable(n);
        setSection('table');
        return;
      }
    }
    if (q) {
      setSection('games');
    }
  };

  const showGoliskaResult = isGoliskaHattareQuery(searchText);
  const showLauncherDenied = isUnlockPhrase(searchText) && !canAccessLauncher;

  const filteredMathGames = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return MATH_GAME_CATALOG.filter((g) => {
      if (gameFilter !== 'all' && g.category !== gameFilter) return false;
      if (!q || isUnlockPhrase(q) || isGoliskaHattareQuery(q)) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.slug.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [searchText, gameFilter]);

  const openTableTrainer = (tableNum: number) => {
    setActiveMathGame(null);
    setSelectedTable(tableNum);
    setQuizFactor(Math.floor(Math.random() * 12) + 1);
    setQuizAnswer('');
    setQuizFeedback('idle');
    setSection('table');
  };

  const submitTableQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    const expected = quizFactor * selectedTable;
    if (Number(quizAnswer.trim()) === expected) {
      setQuizFeedback('correct');
      setQuizCorrectCount((c) => c + 1);
      addCoins(4);
      setTimeout(() => {
        setQuizFactor(Math.floor(Math.random() * 12) + 1);
        setQuizAnswer('');
        setQuizFeedback('idle');
      }, 450);
    } else {
      setQuizFeedback('wrong');
    }
  };

  const submitSideQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    if (Number(sideInput.trim()) === sideA * sideB) {
      setSideState('ok');
      addCoins(4);
      setTimeout(() => {
        setSideA(Math.floor(Math.random() * 10) + 2);
        setSideB(Math.floor(Math.random() * 10) + 2);
        setSideInput('');
        setSideState('idle');
      }, 450);
    } else {
      setSideState('err');
    }
  };

  const startSpeedTest = () => {
    const pool = speedTables.length > 0 ? speedTables : [2, 3, 4, 5];
    const questions = Array.from({ length: 20 }, () => ({
      a: Math.floor(Math.random() * 10) + 1,
      b: pool[Math.floor(Math.random() * pool.length)]
    }));
    setSpeedQuestions(questions);
    setSpeedIndex(0);
    setSpeedScore(0);
    setSpeedElapsedSec(0);
    setSpeedInput('');
    setSpeedDone(false);
    setSpeedRunning(true);
  };

  const submitSpeedAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!speedRunning || !speedQuestions[speedIndex]) return;
    const cur = speedQuestions[speedIndex];
    const isRight = Number(speedInput.trim()) === cur.a * cur.b;
    const nextScore = isRight ? speedScore + 1 : speedScore;
    if (isRight) addCoins(5);
    setSpeedScore(nextScore);
    setSpeedInput('');
    if (speedIndex + 1 >= speedQuestions.length) {
      setSpeedRunning(false);
      setSpeedDone(true);
      if (nextScore >= 16) addCoins(25);
    } else {
      setSpeedIndex((i) => i + 1);
    }
  };

  const start100SecTest = () => {
    setSec100Left(100);
    setSec100Score(0);
    setSec100Input('');
    setSec100Done(false);
    setSec100Q({
      a: Math.floor(Math.random() * 10) + 2,
      b: Math.floor(Math.random() * 10) + 2
    });
    setSec100Running(true);
  };

  const submit100SecAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sec100Running) return;
    if (Number(sec100Input.trim()) === sec100Q.a * sec100Q.b) {
      const next = sec100Score + 1;
      addCoins(5);
      setSec100Score(next);
      setSec100Best((b) => Math.max(b, next));
    }
    setSec100Input('');
    setSec100Q({
      a: Math.floor(Math.random() * 10) + 2,
      b: Math.floor(Math.random() * 10) + 2
    });
  };

  const toggleMathGameFullscreen = async () => {
    if (isFullscreen) {
      setTheaterFullscreen(false);
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore fullscreen exit errors
        }
      }
      return;
    }

    setTheaterFullscreen(true);
    try {
      if (gameFrameWrapRef.current?.requestFullscreen) {
        await gameFrameWrapRef.current.requestFullscreen();
      }
    } catch {
      // Restricted iframes block native requestFullscreen; theaterFullscreen still fills the viewport cleanly
    }
  };

  return (
    <div
      className="min-h-screen bg-[#f4f8fb] text-[#1f2937]"
      style={{ fontFamily: "'Montserrat', Arial, sans-serif" }}
    >
      {/* Lime-green Multiplikationstabellen.se Header */}
      <header
        className="w-full shadow-sm"
        style={{
          background: 'linear-gradient(135deg, #b5cd21 0%, #9eb817 100%)'
        }}
      >
        <div className="max-w-[1140px] mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setActiveMathGame(null);
              setSection('home');
            }}
            className="flex items-center gap-3 text-left cursor-pointer group"
          >
            <div className="w-11 h-11 rounded-lg bg-[#234f32] border-[3px] border-[#eec45f] flex items-center justify-center shadow-sm">
              <span className="text-white font-extrabold text-2xl leading-none">×</span>
            </div>
            <div className="text-white font-extrabold text-xl sm:text-2xl tracking-tight drop-shadow-sm group-hover:underline">
              Ahmadmultiplikation
            </div>
          </button>

          {/* Search Bar */}
          <form onSubmit={handleSearchSubmit} className="flex items-center w-full sm:w-auto sm:min-w-[300px] gap-1.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Sök tabell eller spel..."
                aria-label="Sök tabell eller spel"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-white text-[#111827] text-sm font-medium border border-[#8ca312] shadow-inner focus:outline-none focus:ring-2 focus:ring-[#37a7e9]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#37a7e9] hover:bg-[#ff9000] text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
            >
              Sök
            </button>
          </form>
        </div>

        {/* Sub-navigation bar */}
        <nav
          aria-label="Huvudmeny"
          className="bg-white/95 border-b border-[#d5e7f5]"
        >
          <div className="max-w-[1140px] mx-auto px-4 flex flex-wrap items-center justify-between gap-2 py-2 text-xs sm:text-sm font-bold">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ['home', 'Hem'],
                  ['table', 'Multiplikationstabeller'],
                  ['games', 'Spel'],
                  ['speedtest', 'Snabbhetstest'],
                  ['100sec', '100 sekunder'],
                  ['avatar', 'Butik']
                ] as Array<[MathSection, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveMathGame(null);
                    setSection(id);
                  }}
                  className={`px-3.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                    section === id && !activeMathGame
                      ? 'bg-[#b5cd21] text-white'
                      : 'text-[#1f2937] hover:bg-[#e8f4fc] hover:text-[#1d7fc2]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isStaffMember && (
                <button
                  type="button"
                  onClick={() => {
                    setAdminInitialTab(
                      !isOwner && !isAdmin && serverRole !== 'admin' ? 'help' : 'commands'
                    );
                    setShowAdminModal(true);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer shadow-sm whitespace-nowrap ${
                    isOwner
                      ? 'bg-gradient-to-r from-[#facc15] to-[#eab308] hover:from-[#fde047] hover:to-[#facc15] text-[#0f172a]'
                      : isAdmin || serverRole === 'admin'
                      ? 'bg-gradient-to-r from-[#38bdf8] to-[#0284c7] hover:from-[#7dd3fc] hover:to-[#0369a1] text-white'
                      : 'bg-gradient-to-r from-[#10b981] to-[#059669] hover:from-[#34d399] hover:to-[#059669] text-white'
                  }`}
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>
                    {isOwner ? '👑 Ägare' : isAdmin || serverRole === 'admin' ? '🛡️ Admin' : '🤝 Hjälpare'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isStaffMember) {
                    setAdminInitialTab('help');
                    setShowAdminModal(true);
                  } else {
                    setShowHelpModal(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10b981] hover:bg-[#059669] text-[#052e16] hover:text-white text-xs font-black cursor-pointer transition-colors whitespace-nowrap shadow-sm"
              >
                <HandHelping className="w-3.5 h-3.5" />
                <span>
                  Hjälp{openHelpCount > 0 ? ` (${openHelpCount})` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowFriendsModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-xs font-black cursor-pointer transition-colors whitespace-nowrap shadow-sm"
              >
                <Users className="w-3.5 h-3.5" />
                <span>
                  Vänner ({friends.filter((f) => f.online).length}/{friends.length})
                  {friendRequests.length > 0 ? ` · +${friendRequests.length}` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowGiftModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-black cursor-pointer transition-colors whitespace-nowrap shadow-sm"
              >
                <Network className="w-3.5 h-3.5" />
                <span>Gå med i Server ({currentServerCode})</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGiftModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#ecfdf5] hover:bg-[#16a34a] hover:text-white border border-[#86efac] text-[#166534] text-xs font-black cursor-pointer whitespace-nowrap"
              >
                <Gift className="w-3.5 h-3.5" />
                <span>Online &amp; Gåvor{giftAlerts.length > 0 ? ` (${giftAlerts.length})` : ''}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveMathGame(null);
                  setSection('avatar');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#fef9c3] hover:bg-[#fef08a] border border-[#eab308] text-[#854d0e] text-xs font-black tabular-nums cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-[#ca8a04]" />
                <span>{coins} mynt · Butik</span>
              </button>
              {username && (
                <div className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-[#f1f5f9] border border-[#cbd5e1] text-xs font-bold text-[#0f172a]">
                  <span className="w-2 h-2 rounded-full bg-[#22c55e] shrink-0" title="Framsteg sparas i molnet" />
                  <User className="w-3.5 h-3.5 text-[#2563eb]" />
                  <span>{username}</span>
                  <button
                    type="button"
                    onClick={() => void openAccountSwitcher()}
                    title="Byt konto eller skapa nytt"
                    className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-[#e0f2fe] hover:text-[#0369a1] text-[11px] font-bold text-[#334155] border border-[#e2e8f0] cursor-pointer"
                  >
                    <span>Byt konto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void logoutAccount()}
                    title="Logga ut"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-[#fee2e2] hover:text-[#b91c1c] text-[11px] font-bold text-[#475569] border border-[#e2e8f0] cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" />
                    <span>Logga ut</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </nav>
      </header>

      {/* Active Built-in Math Game Viewport */}
      {activeMathGame ? (
        <main className="max-w-[1140px] mx-auto px-4 py-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl p-3.5 border border-[#d5e7f5] shadow-sm">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveMathGame(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#b5cd21] hover:bg-[#9eb817] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Tillbaka till spel</span>
              </button>
              <div>
                <h1 className="text-lg font-extrabold text-[#111827] leading-tight">
                  {activeMathGame.title}
                </h1>
                <div className="text-xs text-[#64748b] font-semibold">
                  {activeMathGame.categoryLabel} · Välj tabeller 1–12
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleMathGameFullscreen}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#37a7e9] hover:bg-[#ff9000] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span>{isFullscreen ? 'Avsluta helskärm' : 'Helskärm'}</span>
            </button>
          </div>

          <div
            ref={gameFrameWrapRef}
            className={
              isFullscreen
                ? 'fixed inset-0 z-50 bg-[#0f172a] p-2 sm:p-4 flex flex-col overflow-hidden'
                : ''
            }
          >
            <MathGamePlayer
              game={activeMathGame}
              isFullscreen={isFullscreen}
              onToggleFullscreen={toggleMathGameFullscreen}
              onJoinGame={(g) => setActiveMathGame(g)}
              onOpenAvatar={() => {
                setTheaterFullscreen(false);
                if (document.fullscreenElement) {
                  document.exitFullscreen().catch(() => {});
                }
                setActiveMathGame(null);
                setSection('avatar');
              }}
            />
          </div>

          <section className="bg-white rounded-xl p-5 border border-[#d5e7f5]">
            <h2 className="text-base font-extrabold mb-3 text-[#111827]">Fler spel</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {MATH_GAME_CATALOG.filter((g) => g.slug !== activeMathGame.slug)
                .slice(0, 5)
                .map((g) => (
                  <button
                    key={g.slug}
                    type="button"
                    onClick={() => setActiveMathGame(g)}
                    className="group relative rounded-lg overflow-hidden shadow-sm hover:shadow-md transition-all cursor-pointer text-left border border-[#e5e7eb]"
                  >
                    <div className="aspect-[4/3] bg-[#0f172a]">
                      <MathGameCover slug={g.slug} title={g.title} />
                    </div>
                    <div className="px-2.5 py-1.5 bg-[#234f32] text-white text-xs font-bold truncate">
                      {g.title}
                    </div>
                  </button>
                ))}
            </div>
          </section>
        </main>
      ) : (
        /* Standard Multiplikationstabellen.se Two-Column Layout */
        <main className="max-w-[1140px] mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Main Left Column */}
          <div className="lg:col-span-8 space-y-6">
            {showGoliskaResult && (
              <div
                role="status"
                className={`rounded-xl px-5 py-4 border-2 shadow-sm flex items-center justify-between gap-3 ${
                  hasGoliskaRank
                    ? 'bg-[#f0fdf4] border-[#22c55e] text-[#14532d]'
                    : 'bg-[#fef2f2] border-[#ef4444] text-[#7f1d1d]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">🎩</span>
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider opacity-75">
                      Goliska Hattare
                    </div>
                    <div className="text-2xl font-black">
                      {hasGoliskaRank ? 'Ja' : 'Nej'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSearchText('')}
                  className="px-3 py-1.5 rounded-lg bg-black/10 hover:bg-black/20 text-xs font-bold cursor-pointer"
                >
                  Stäng
                </button>
              </div>
            )}
            {showLauncherDenied && (
              <div
                role="status"
                className="rounded-xl px-4 py-3 border-2 bg-[#fef2f2] border-[#ef4444] text-[#7f1d1d] text-xs font-black flex items-center justify-between gap-2"
              >
                <span>🔒 Endast Ägare, Admin eller Goliska Hattare kan öppna Ahmad Launcher.</span>
                <button
                  type="button"
                  onClick={() => setSearchText('')}
                  className="px-2.5 py-1 rounded bg-black/10 hover:bg-black/20 text-xs font-bold cursor-pointer"
                >
                  OK
                </button>
              </div>
            )}
            {(section === 'home' || section === 'games') && (
              <section className="bg-white rounded-xl p-4 sm:p-5 border-2 border-[#38bdf8] shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Network className="w-5 h-5 text-[#0284c7]" />
                    <h2 className="text-base sm:text-lg font-black text-[#0f172a]">
                      Gå med i Server
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-md bg-[#e0f2fe] text-[#0369a1] text-xs font-black tracking-wider">
                      {currentServerCode}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(currentServerCode).catch(() => {});
                        setServerCopied(true);
                        setTimeout(() => setServerCopied(false), 1600);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#0f172a] text-xs font-bold cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      {serverCopied ? <Check className="w-3.5 h-3.5 text-[#16a34a]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{serverCopied ? 'Kopierad' : 'Kopiera kod'}</span>
                    </button>
                    {serverFeedback && (
                      <span className="text-xs font-black text-[#16a34a]">{serverFeedback}</span>
                    )}
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const applied = setServerCode(serverInput);
                    setServerInput(applied);
                    setServerFeedback(`Ansluten till ${applied}`);
                    setTimeout(() => setServerFeedback(null), 2200);
                    void fetchActiveServers().then(setActiveServers);
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    value={serverInput}
                    onChange={(e) => setServerInput(e.target.value.toUpperCase())}
                    placeholder="Serverkod (t.ex. KOMPISAR)"
                    className="flex-1 min-w-[160px] px-3 py-2 rounded-lg bg-[#f8fafc] border border-[#cbd5e1] focus:border-[#0284c7] text-xs sm:text-sm font-black tracking-wider text-[#0f172a] uppercase focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-xs font-black cursor-pointer whitespace-nowrap"
                  >
                    Gå med i Server
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const rnd = generateRandomServerCode();
                      const applied = setServerCode(rnd);
                      setServerInput(applied);
                      setServerFeedback(`Ny kod: ${applied}`);
                      setTimeout(() => setServerFeedback(null), 2500);
                      void fetchActiveServers().then(setActiveServers);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-black cursor-pointer whitespace-nowrap"
                  >
                    🎲 Slumpa kod
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const applied = setServerCode('OFFICIELL');
                      setServerInput(applied);
                      setServerFeedback('OFFICIELL');
                      setTimeout(() => setServerFeedback(null), 1800);
                      void fetchActiveServers().then(setActiveServers);
                    }}
                    className="px-3 py-2 rounded-lg bg-[#e2e8f0] hover:bg-[#cbd5e1] text-[#0f172a] text-xs font-black cursor-pointer whitespace-nowrap"
                  >
                    OFFICIELL
                  </button>
                </form>

                {activeServers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#e2e8f0]">
                    <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#475569] mr-1">
                      <Users className="w-3.5 h-3.5 text-[#16a34a]" />
                      <span>Aktiva rum:</span>
                    </span>
                    {activeServers.map((srv) => {
                      const meta = MATH_GAME_CATALOG.find((g) => g.slug === (srv.baseSlug as MathGameSlug));
                      return (
                        <button
                          key={srv.fullSlug}
                          type="button"
                          onClick={() => {
                            setServerCode(srv.serverCode);
                            setServerInput(srv.serverCode);
                            if (meta) setActiveMathGame(meta);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#f0fdf4] hover:bg-[#dcfce7] border border-[#86efac] text-[#14532d] text-[11px] font-black cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span>{meta?.title ?? srv.baseSlug}</span>
                          <span className="text-[#0284c7]">{srv.serverCode}</span>
                          <span>{srv.playerCount}/{srv.maxSlots || getGameMaxSlots(srv.baseSlug)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Roblox Friends Online One-Click Bar + Server Chat Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#e2e8f0]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowFriendsModal(true)}
                      className="px-2.5 py-1 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-[11px] font-black cursor-pointer inline-flex items-center gap-1"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Vänner ({friends.length})</span>
                    </button>
                    {friends
                      .filter((f) => f.online)
                      .slice(0, 6)
                      .map((f) => {
                        const { baseSlug } = parseRoomSlug(f.slug);
                        const meta = MATH_GAME_CATALOG.find((g) => g.slug === (baseSlug as MathGameSlug));
                        const isFriendInSolo = Boolean(meta && getGameMaxSlots(meta.slug) <= 1);
                        return (
                          <button
                            key={f.username}
                            type="button"
                            onClick={() => {
                              if (!isFriendInSolo) {
                                setServerCode(f.serverCode);
                                setServerInput(f.serverCode);
                              }
                              if (meta) setActiveMathGame(meta);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#dcfce7] hover:bg-[#bbf7d0] border border-[#22c55e] text-[#14532d] text-[11px] font-black cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <span className="w-2 h-2 rounded-full bg-[#16a34a]" />
                            <span>{f.username}</span>
                            {meta && (
                              <span className="text-[#0284c7]">
                                · {meta.title}{isFriendInSolo ? ' (Solo)' : ''}
                              </span>
                            )}
                          </button>
                        );
                      })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLobbyChat((v) => !v)}
                    className="px-3 py-1 rounded-lg bg-[#0f172a] hover:bg-[#1e293b] text-white text-[11px] font-black cursor-pointer whitespace-nowrap"
                  >
                    💬 Serverchatt
                  </button>
                </div>

                {showLobbyChat && (
                  <div className="pt-1">
                    <RobloxChatBox
                      variant="panel"
                      onJoinGame={(g) => setActiveMathGame(g)}
                    />
                  </div>
                )}
              </section>
            )}

            {section === 'home' && (
              <>

                {/* Chalkboard Tables 1-12 (Clean buttons with no subtext underneath) */}
                <section className="bg-white rounded-xl p-5 sm:p-6 border border-[#d5e7f5] shadow-sm space-y-4">
                  <h2 className="text-lg sm:text-xl font-black text-[#111827]">
                    Vilken multiplikationstabell vill du lära dig?
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {TABLES.map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => openTableTrainer(num)}
                        className="group rounded-lg p-[5px] bg-gradient-to-b from-[#eec45f] to-[#cfa03d] shadow hover:scale-[1.02] transition-transform cursor-pointer text-left"
                      >
                        <div className="rounded bg-[#234f32] px-3 py-3.5 text-center border border-[#183823]">
                          <div className="text-[#e8f5e9] font-black text-sm sm:text-base">
                            {num}:ans tabell
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Speed Test + Butik + 100 Seconds Quick Banners (NO text under buttons, renamed to Butik) */}
                <section className="bg-white rounded-xl p-5 sm:p-6 border border-[#d5e7f5] shadow-sm space-y-3">
                  <h2 className="text-lg sm:text-xl font-black text-[#111827]">
                    Snabbhetstest, Butik och 100 sekunder
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => setSection('speedtest')}
                      className="rounded-xl py-4 px-4 bg-[#37a7e9] hover:bg-[#ff9000] text-white flex items-center justify-center gap-2 font-black text-sm transition-colors cursor-pointer shadow-sm"
                    >
                      <Timer className="w-5 h-5" />
                      <span>Snabbhetstest</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSection('avatar')}
                      className="rounded-xl py-4 px-4 bg-[#b5cd21] hover:bg-[#ff9000] text-white flex items-center justify-center gap-2 font-black text-sm transition-colors cursor-pointer shadow-sm"
                    >
                      <ShoppingBag className="w-5 h-5" />
                      <span>Butik</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSection('100sec')}
                      className="rounded-xl py-4 px-4 bg-[#234f32] hover:bg-[#ff9000] text-white flex items-center justify-center gap-2 font-black text-sm transition-colors cursor-pointer shadow-sm"
                    >
                      <Flame className="w-5 h-5" />
                      <span>100 sekunder</span>
                    </button>
                  </div>
                </section>

                {/* All 12 Original Built-In Multiplication Games + Famous Classic Editions */}
                <section className="bg-white rounded-xl p-5 sm:p-6 border border-[#d5e7f5] shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg sm:text-xl font-extrabold text-[#111827]">
                        Spel
                      </h2>
                      {getSeasonalTheme().isSnowSeason && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#e0f2fe] border border-[#7dd3fc] text-[#0369a1] text-[11px] font-black">
                          ❄️ Vinter &amp; Snötema
                        </span>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-1 p-1 bg-[#e8f4fc] rounded-lg">
                      {(
                        [
                          ['all', `Alla (${MATH_GAME_CATALOG.length})`],
                          [
                            'classic-math',
                            `Äventyrsspel (${MATH_GAME_CATALOG.filter((g) => g.category === 'classic-math').length})`
                          ],
                          [
                            'famous-edition',
                            `Kända spel (${MATH_GAME_CATALOG.filter((g) => g.category === 'famous-edition').length})`
                          ]
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setGameFilter(id)}
                          className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            gameFilter === id
                              ? 'bg-[#b5cd21] text-white shadow-sm'
                              : 'text-[#1f2937] hover:bg-white/70'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredMathGames.length === 0 ? (
                    <p className="text-sm text-[#64748b] py-4">
                      Inga spel matchade &ldquo;{searchText}&rdquo;.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                      {filteredMathGames.map((game) => (
                        <button
                          key={game.slug}
                          type="button"
                          onClick={() => setActiveMathGame(game)}
                          className="group rounded-xl overflow-hidden bg-white border-2 border-[#e2e8f0] shadow-sm hover:shadow-xl hover:border-[#38bdf8] hover:-translate-y-1 transition-all cursor-pointer text-left relative"
                        >
                          <div className="aspect-[4/3] bg-[#0f172a] overflow-hidden relative">
                            <MathGameCover slug={game.slug} title={game.title} />
                          </div>
                          <div className="px-3 py-2.5 bg-[#f8fafc] border-t border-[#e2e8f0] flex items-center justify-between gap-1">
                            <div className="text-xs sm:text-sm font-black text-[#0f172a] group-hover:text-[#0284c7] truncate">
                              {game.title}
                            </div>
                            <span className="shrink-0 px-2 py-0.5 rounded bg-[#22c55e]/15 text-[#15803d] text-[10px] font-black">
                              SPELA
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {section === 'games' && (
              <section className="bg-white rounded-xl p-5 sm:p-6 border border-[#d5e7f5] shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="text-xl font-extrabold text-[#111827]">
                    Spel
                  </h1>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1 p-1 bg-[#e8f4fc] rounded-lg">
                      {(
                        [
                          ['all', `Alla (${MATH_GAME_CATALOG.length})`],
                          [
                            'classic-math',
                            `Äventyrsspel (${MATH_GAME_CATALOG.filter((g) => g.category === 'classic-math').length})`
                          ],
                          [
                            'famous-edition',
                            `Kända spel (${MATH_GAME_CATALOG.filter((g) => g.category === 'famous-edition').length})`
                          ]
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setGameFilter(id)}
                          className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            gameFilter === id
                              ? 'bg-[#b5cd21] text-white shadow-sm'
                              : 'text-[#1f2937] hover:bg-white/70'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {searchText && (
                      <button
                        type="button"
                        onClick={() => setSearchText('')}
                        className="text-xs font-bold text-[#37a7e9] hover:underline cursor-pointer"
                      >
                        Visa alla ({MATH_GAME_CATALOG.length})
                      </button>
                    )}
                  </div>
                </div>
                {filteredMathGames.length === 0 ? (
                  <p className="text-sm text-[#64748b] py-6">
                    Inga multiplikationsspel matchade &ldquo;{searchText}&rdquo;.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {filteredMathGames.map((game) => (
                      <button
                        key={game.slug}
                        type="button"
                        onClick={() => setActiveMathGame(game)}
                        className="group rounded-xl overflow-hidden bg-white border-2 border-[#e2e8f0] shadow-sm hover:shadow-xl hover:border-[#38bdf8] hover:-translate-y-1 transition-all cursor-pointer text-left relative"
                      >
                        <div className="aspect-[4/3] bg-[#0f172a] overflow-hidden relative">
                          <MathGameCover slug={game.slug} title={game.title} />
                        </div>
                        <div className="px-3 py-2.5 bg-[#f8fafc] border-t border-[#e2e8f0] flex items-center justify-between gap-1">
                          <div className="text-xs sm:text-sm font-black text-[#0f172a] group-hover:text-[#0284c7] truncate">
                            {game.title}
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded bg-[#22c55e]/15 text-[#15803d] text-[10px] font-black">
                            SPELA
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {section === 'table' && (
              <section className="bg-white rounded-xl p-5 sm:p-6 border border-[#d5e7f5] shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="text-xl font-extrabold text-[#111827]">
                    {selectedTable}:ans multiplikationstabell
                  </h1>
                  <div className="flex flex-wrap gap-1">
                    {TABLES.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => openTableTrainer(t)}
                        className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                          selectedTable === t
                            ? 'bg-[#b5cd21] text-white'
                            : 'bg-[#e8f4fc] text-[#1f2937] hover:bg-[#37a7e9] hover:text-white'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Chalkboard Reference + Interactive Quiz */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="rounded-lg p-2 bg-gradient-to-b from-[#eec45f] to-[#cfa03d] shadow">
                    <div className="rounded bg-[#234f32] p-4 text-white space-y-1.5 text-sm font-bold">
                      <div className="text-[#b5cd21] text-xs uppercase tracking-wide mb-2">
                        Steg 1: Lär dig tabellen
                      </div>
                      {TABLES.map((i) => (
                        <div key={i} className="flex justify-between border-b border-white/10 pb-0.5">
                          <span>
                            {i} × {selectedTable}
                          </span>
                          <span className="text-[#eec45f]">= {i * selectedTable}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <form onSubmit={submitTableQuiz} className="rounded-xl border border-[#b6dff7] bg-[#f8fcff] p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="text-xs font-bold uppercase text-[#37a7e9]">
                        Steg 2: Öva på {selectedTable}:ans tabell
                      </div>
                      <div className="text-3xl font-extrabold text-[#111827]">
                        {quizFactor} × {selectedTable} = ?
                      </div>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={quizAnswer}
                        onChange={(e) => {
                          setQuizAnswer(e.target.value);
                          setQuizFeedback('idle');
                        }}
                        placeholder="Ditt svar..."
                        className="w-full px-3.5 py-2.5 rounded-lg border-2 border-[#37a7e9] bg-white text-lg font-bold text-[#111827] focus:outline-none"
                      />
                      {quizFeedback === 'correct' && (
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#16a34a]">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Rätt svar!</span>
                        </div>
                      )}
                      {quizFeedback === 'wrong' && (
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#dc2626]">
                          <XCircle className="w-4 h-4" />
                          <span>Försök igen!</span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-lg bg-[#b5cd21] hover:bg-[#ff9000] text-white font-bold text-sm transition-colors cursor-pointer"
                      >
                        Kontrollera svar
                      </button>
                      <div className="text-xs font-semibold text-[#64748b] text-center">
                        Rätt svar i rad: {quizCorrectCount}
                      </div>
                    </div>
                  </form>
                </div>
              </section>
            )}

            {section === 'speedtest' && (
              <section className="bg-white rounded-xl p-5 sm:p-6 border border-[#d5e7f5] shadow-sm space-y-5">
                <h1 className="text-xl font-extrabold text-[#111827]">Snabbhetstest</h1>
                {!speedRunning && !speedDone && (
                  <div className="space-y-4">
                    <p className="text-sm text-[#4b5563]">
                      Välj vilka multiplikationstabeller du vill testa i snabbhetstestet (20 frågor):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {TABLES.map((t) => {
                        const active = speedTables.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() =>
                              setSpeedTables((prev) =>
                                prev.includes(t)
                                  ? prev.length > 1
                                    ? prev.filter((x) => x !== t)
                                    : prev
                                  : [...prev, t]
                              )
                            }
                            className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer border ${
                              active
                                ? 'bg-[#b5cd21] text-white border-[#9eb817]'
                                : 'bg-[#f8fafc] text-[#334155] border-[#cbd5e1]'
                            }`}
                          >
                            {t}:ans
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={startSpeedTest}
                      className="px-6 py-3 rounded-lg bg-[#37a7e9] hover:bg-[#ff9000] text-white font-bold text-sm cursor-pointer"
                    >
                      Starta snabbhetstest
                    </button>
                  </div>
                )}

                {speedRunning && speedQuestions[speedIndex] && (
                  <form onSubmit={submitSpeedAnswer} className="space-y-4 max-w-sm">
                    <div className="flex justify-between text-xs font-bold text-[#64748b]">
                      <span>Fråga {speedIndex + 1} av {speedQuestions.length}</span>
                      <span>Tid: {speedElapsedSec}s</span>
                    </div>
                    <div className="text-3xl font-extrabold text-[#111827]">
                      {speedQuestions[speedIndex].a} × {speedQuestions[speedIndex].b} = ?
                    </div>
                    <input
                      type="number"
                      autoFocus
                      value={speedInput}
                      onChange={(e) => setSpeedInput(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border-2 border-[#37a7e9] text-lg font-bold"
                    />
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-lg bg-[#b5cd21] hover:bg-[#ff9000] text-white font-bold text-sm cursor-pointer"
                    >
                      Nästa
                    </button>
                  </form>
                )}

                {speedDone && (
                  <div className="space-y-4 rounded-xl bg-[#f8fcff] border border-[#b6dff7] p-5">
                    <h2 className="text-lg font-extrabold text-[#111827]">
                      Resultat: {speedScore} / {speedQuestions.length} rätt på {speedElapsedSec}s
                    </h2>
                    <button
                      type="button"
                      onClick={startSpeedTest}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#37a7e9] text-white font-bold text-xs cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Kör igen</span>
                    </button>
                  </div>
                )}
              </section>
            )}

            {section === '100sec' && (
              <section className="bg-white rounded-xl p-5 sm:p-6 border border-[#d5e7f5] shadow-sm space-y-5">
                <h1 className="text-xl font-extrabold text-[#111827]">100-sekunders test</h1>
                {!sec100Running && !sec100Done && (
                  <div className="space-y-4">
                    <p className="text-sm text-[#4b5563]">
                      Svara rätt på så många multiplikationer som möjligt på 100 sekunder!
                    </p>
                    <button
                      type="button"
                      onClick={start100SecTest}
                      className="px-6 py-3 rounded-lg bg-[#b5cd21] hover:bg-[#ff9000] text-white font-bold text-sm cursor-pointer"
                    >
                      Starta 100 sekunder
                    </button>
                  </div>
                )}

                {sec100Running && (
                  <form onSubmit={submit100SecAnswer} className="space-y-4 max-w-sm">
                    <div className="flex justify-between text-sm font-bold">
                      <span className="text-[#37a7e9]">Tid kvar: {sec100Left}s</span>
                      <span className="text-[#16a34a]">Poäng: {sec100Score}</span>
                    </div>
                    <div className="text-3xl font-extrabold text-[#111827]">
                      {sec100Q.a} × {sec100Q.b} = ?
                    </div>
                    <input
                      type="number"
                      autoFocus
                      value={sec100Input}
                      onChange={(e) => setSec100Input(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border-2 border-[#37a7e9] text-lg font-bold"
                    />
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-lg bg-[#37a7e9] text-white font-bold text-sm cursor-pointer"
                    >
                      Svara
                    </button>
                  </form>
                )}

                {sec100Done && (
                  <div className="space-y-3 rounded-xl bg-[#f8fcff] border border-[#b6dff7] p-5">
                    <h2 className="text-lg font-extrabold">
                      Tiden är slut! Du fick {sec100Score} poäng (bästa: {sec100Best}).
                    </h2>
                    <button
                      type="button"
                      onClick={start100SecTest}
                      className="px-5 py-2.5 rounded-lg bg-[#b5cd21] text-white font-bold text-xs cursor-pointer"
                    >
                      Försök igen
                    </button>
                  </div>
                )}
              </section>
            )}

            {section === 'avatar' && (
              <RobloxAvatarShop onPlayGames={() => setSection('games')} />
            )}
          </div>

          {/* Right Sidebar matching Multiplikationstabellen.se */}
          <aside className="lg:col-span-4 space-y-5">
            {/* Quick Exercise Box */}
            <div className="bg-white rounded-xl p-5 border border-[#d5e7f5] shadow-sm space-y-3">
              <h3 className="text-base font-extrabold text-[#111827]">Snabbövning</h3>
              <form onSubmit={submitSideQuiz} className="space-y-2.5">
                <div className="text-2xl font-extrabold text-[#234f32]">
                  {sideA} × {sideB} = ?
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    value={sideInput}
                    onChange={(e) => {
                      setSideInput(e.target.value);
                      setSideState('idle');
                    }}
                    placeholder="Svar"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#37a7e9] text-sm font-bold"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#b5cd21] hover:bg-[#ff9000] text-white text-xs font-bold cursor-pointer"
                  >
                    Kolla
                  </button>
                </div>
                {sideState === 'ok' && (
                  <p className="text-xs font-bold text-[#16a34a]">Rätt!</p>
                )}
                {sideState === 'err' && (
                  <p className="text-xs font-bold text-[#dc2626]">Inte riktigt, prova igen!</p>
                )}
              </form>
            </div>

            {/* Meny Sidebar */}
            <div className="bg-white rounded-xl p-5 border border-[#d5e7f5] shadow-sm">
              <h3 className="text-base font-extrabold text-[#111827] mb-3">Meny</h3>
              <ul className="divide-y divide-[#b6dff7] text-xs font-bold">
                {(
                  [
                    ['Hem', () => setSection('home')],
                    ['Spel', () => setSection('games')],
                    ['Butik', () => setSection('avatar')],
                    ['Snabbhetstest', () => setSection('speedtest')],
                    ['100 sekunder', () => setSection('100sec')],
                    ...TABLES.slice(0, 6).map(
                      (n): [string, () => void] => [`${n}:ans tabell`, () => openTableTrainer(n)]
                    )
                  ] as Array<[string, () => void]>
                ).map(([label, action]) => (
                  <li key={label} className="py-2">
                    <button
                      type="button"
                      onClick={action}
                      className="flex items-center gap-2.5 text-[#111827] hover:underline cursor-pointer w-full text-left"
                    >
                      <span className="inline-flex items-center justify-center w-4 h-4 bg-[#b5cd21] text-white text-[10px] rounded-sm shrink-0">
                        ▶
                      </span>
                      <span>{label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </main>
      )}

      <footer className="max-w-[1140px] mx-auto px-4 py-5 text-center text-xs font-bold text-[#64748b] border-t border-[#d5e7f5] mt-8">
        Ahmadmultiplikation
      </footer>

      <AdminCommandModal
        open={showAdminModal}
        onClose={() => setShowAdminModal(false)}
        activeGameSlug={activeMathGame?.slug}
        activeGameTitle={activeMathGame?.title}
        onJoinGame={(g) => setActiveMathGame(g)}
        initialTab={adminInitialTab}
      />
      <HelpModal
        open={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        activeGameSlug={activeMathGame?.slug}
      />
      <GiftPlayersModal
        open={showGiftModal}
        onClose={() => setShowGiftModal(false)}
        activeGameSlug={activeMathGame?.slug}
        onJoinGame={(g) => {
          setShowGiftModal(false);
          setActiveMathGame(g);
        }}
      />
      <FriendsModal
        open={showFriendsModal}
        onClose={() => setShowFriendsModal(false)}
        onJoinGame={(g) => {
          setShowFriendsModal(false);
          setActiveMathGame(g);
        }}
      />
    </div>
  );
}
