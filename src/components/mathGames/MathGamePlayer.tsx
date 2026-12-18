import React, { useState, useCallback, useEffect } from 'react';
import {
  Volume2,
  VolumeX,
  RotateCcw,
  Play,
  Trophy,
  Heart,
  Flame,
  Coins,
  User,
  Maximize2,
  Minimize2,
  ShoppingBag,
  BookOpen,
  Gamepad2,
  Calculator,
  Shield,
  Sparkles,
  Check,
  Lock,
  Home,
  Crown,
  Gift,
  Users,
  Network,
  Copy,
  RefreshCw,
  X,
  HandHelping
} from 'lucide-react';
import AdminCommandModal, { type AdminGameExecutor } from './AdminCommandModal';
import GiftPlayersModal from './GiftPlayersModal';
import FriendsModal from './FriendsModal';
import HelpModal from './HelpModal';
import RobloxChatBox from './RobloxChatBox';
import {
  fetchActiveServers,
  generateRandomServerCode,
  getGameMaxSlots,
  setServerCode,
  useFriendsDirectory,
  useGiftAlerts,
  useHelpRequests,
  useOwnerAbuseEvent,
  useRoomMaxSlots,
  useRoomPeers,
  useServerCode,
  type ActiveServerInfo
} from './multiplayerClient';
import ThreeMathGames, {
  GARDEN_CROPS,
  GARDEN_PET_DEFS,
  GARDEN_CARPENTER_DEFS,
  INFINITE_WEALTH_THRESHOLD,
  formatBigNumber,
  formatMoneyDisplay,
  loadGardenSave,
  persistGardenSave,
  type GardenPetKind,
  type GardenUpgradeId,
  type GardenSaveState
} from './ThreeMathGames';
import {
  AVATAR_SHOP_ITEMS,
  addCoins,
  buyOrEquipAvatarItem,
  useMathEconomy
} from './avatarStore';
import {
  DIFFICULTY_SETTINGS,
  GAME_MODES,
  generateMathQuestion,
  getBestScore,
  getGameStats,
  playSfx,
  recordGameStats,
  saveBestScore,
  type DifficultyLevel,
  type GameMode,
  type MathGameMeta,
  type MathGameStats,
  type MathQuestion
} from './mathQuestionEngine';

type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';
type MenuTab = 'play' | 'tables' | 'store' | 'guide';

const ALL_TABLES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const DIFFICULTIES: DifficultyLevel[] = ['easy', 'medium', 'hard'];

const QUICK_WARDROBE_IDS = [
  'hat-straw',
  'hat-cap',
  'hat-helmet',
  'hat-wizard',
  'hat-phones',
  'hat-crown',
  'gear-pack',
  'gear-can',
  'gear-pick',
  'gear-cape',
  'gear-jetpack'
];

const IN_WORLD_STORES: Record<
  string,
  {
    storeName: string;
    subtitle: string;
    items: Array<{ icon: string; name: string; price: string; desc: string }>;
  }
> = {
  'tsunami-3x3': {
    storeName: 'Bas & Strandbutik (Tsunami-mynt)',
    subtitle: 'Fånga Brainrots (Common → Cosmic & OG) på den 178m långa stranden, placera på upp till 16 Bas-piedestaler!',
    items: [
      { icon: '🦘', name: 'Hoppkraft & Jetpack', price: '25 / 4.5K 🪙', desc: 'Hoppa högre (Mellanslag) över vågor och glid med Jetpack!' },
      { icon: '🛡️', name: 'Vågsköld & Magnet', price: '650 / 18K 🪙', desc: 'Tål en Tsunami-träff eller dra in Brainrots automatiskt på avstånd.' },
      { icon: '🏛️', name: 'Utöka Bas (4→8→12→16)', price: '120–35K 🪙', desc: 'Låser upp fler Bas-piedestaler som genererar passiva mynt varje sekund.' },
      { icon: '👟', name: 'Snabbhet & Ryggsäck', price: '15+ Tsunami-mynt', desc: 'Spring fortare mot Cosmic/OG-zonen och bär fler Brainrots samtidigt.' }
    ]
  },
  'blocky-3x3': {
    storeName: 'Djurvän-butiken (Avatar-mynt)',
    subtitle: 'Gå till DJURVÄNNER-båset i voxel-gruvan eller tryck B i spelet för att öppna butiksmenyn!',
    items: [
      { icon: '🐼', name: 'Panda', price: '20 mynt', desc: 'Går runt i gruvan & ger +3 bonusmynt per rätt block!' },
      { icon: '🦒', name: 'Giraff', price: '35 mynt', desc: 'Stor vän som ger +5 bonusmynt per rätt block!' },
      { icon: '⛏️', name: 'Diamanthacka', price: '45 mynt', desc: 'Spring 25% snabbare + 2 extra mynt per block!' },
      { icon: '❤️', name: 'Extra Hjärt-kit', price: '25 mynt', desc: 'Återställer +1 liv direkt under rundan.' }
    ]
  },
  'mage-3x3': {
    storeName: 'Trolldomsbutiken (Avatar-mynt)',
    subtitle: 'Gå till MAGIBUTIK på borggården eller tryck B i spelet för att öppna butiksmenyn!',
    items: [
      { icon: '🔥', name: 'Eldstav', price: '20 mynt', desc: 'Ger +5 bonusmynt på varje rätt besvärjelse!' },
      { icon: '❄️', name: 'Is-sköld', price: '25 mynt', desc: 'Skyddar dig mot 1 goblinträff eller fel svar!' },
      { icon: '⚡', name: 'Blixtstövlar', price: '35 mynt', desc: 'Spring 35% snabbare mellan magirunorna!' },
      { icon: '💖', name: 'Helande Dryck', price: '25 mynt', desc: 'Återställer +1 liv direkt.' }
    ]
  },
  'eggs-3x3': {
    storeName: 'Äggbutiken (Ägg-mynt)',
    subtitle: 'Samla ägg på ön, undvik röda vaktsvep och lämna i Korgen för att köpa uppgraderingar!',
    items: [
      { icon: '👟', name: 'Snabb-kängor', price: '30+ Ägg-mynt', desc: 'Spring snabbare förbi gårdsvakterna!' },
      { icon: '🧺', name: 'Större Korg (+3)', price: '40+ Ägg-mynt', desc: 'Bär fler sällsynta Guld- & Regnbågsägg åt gången!' },
      { icon: '👻', name: 'Osynlighetsmantel', price: '50 Ägg-mynt', desc: 'Smyg rakt förbi vakter i 20 sekunder!' }
    ]
  },
  'pandaresort-3x3': {
    storeName: 'Panda Resort Byggbutik (Bambu-mynt)',
    subtitle: 'Servera pandagäster med gångertabellen och bygg 5 resort-attraktioner upp till Nivå 3 Guld!',
    items: [
      { icon: '🍵', name: 'Bambu-kafé & Spa', price: '40–90 🎍', desc: 'Ger passiva Bambu-mynt varje sekund & lockar fler pandor!' },
      { icon: '🏡', name: 'Gäststugor & Pandapark', price: '220–550 🎍', desc: 'Höjer ditt resort till fler stjärnor och stor inkomst!' },
      { icon: '🏯', name: 'Zen-pagod', price: '1 400 🎍', desc: 'Mästerlig attraktion som maxar resortet till 5 stjärnor!' }
    ]
  },
  'steal-brainrot-3x3': {
    storeName: 'Steal a Brainrot 3D — Bas & Uppgraderingar',
    subtitle: 'Köp Brainrots från Röda Mattan (lätt tabell för Common, svårare tabell för Secret/OG/Ahmad!) eller stjäl från rivalers baser!',
    items: [
      { icon: '⚡', name: 'Speed Coil', price: '1 200+ $', desc: 'Spring snabbare när du stjäl från rivalernas baser!' },
      { icon: '🏏', name: 'Tung Slap Bat', price: '800+ $', desc: 'Tryck F för att slå bort vakter och rivaler så de släpper stulna Brainrots!' },
      { icon: '🛡️', name: 'Lasersköld & Rebirth', price: 'Gratis / 50K $', desc: 'Stå på Cyan Lock-plattan för 60s laserbarriär & Rebirth för 2×–5× intäkt!' }
    ]
  }
};

export default function MathGamePlayer({
  game,
  isFullscreen = false,
  onToggleFullscreen,
  onOpenAvatar,
  onJoinGame
}: {
  game: MathGameMeta;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onOpenAvatar?: () => void;
  onJoinGame?: (game: MathGameMeta) => void;
}) {
  const { coins, owned, config, isAdmin, isOwner, isHelper, serverRole, noMathMode } = useMathEconomy();
  const canOpenStaffPanel = isAdmin || isOwner || isHelper;
  const roomPeers = useRoomPeers(game.slug);
  const roomMaxSlots = useRoomMaxSlots(game.slug);
  const isMultiplayerGame = roomMaxSlots > 1;
  const activeAbuse = useOwnerAbuseEvent();
  const currentServerCode = useServerCode();
  const giftAlerts = useGiftAlerts();
  const helpRequests = useHelpRequests();
  const openHelpCount = helpRequests.filter((r) => r.status === 'open').length;
  const { friends, incoming: friendRequests } = useFriendsDirectory();
  const [giftModalOpen, setGiftModalOpen] = useState<boolean>(false);
  const [friendsModalOpen, setFriendsModalOpen] = useState<boolean>(false);
  const [helpModalOpen, setHelpModalOpen] = useState<boolean>(false);
  const [serverModalOpen, setServerModalOpen] = useState<boolean>(false);
  const [serverCodeDraft, setServerCodeDraft] = useState<string>(currentServerCode);
  const [activeServers, setActiveServers] = useState<ActiveServerInfo[]>([]);
  const [loadingServers, setLoadingServers] = useState<boolean>(false);
  const [copiedServerCode, setCopiedServerCode] = useState<boolean>(false);
  const [adminOpen, setAdminOpen] = useState<boolean>(false);
  const [adminInitialTab, setAdminInitialTab] = useState<'commands' | 'games' | 'help' | 'users' | 'abuse'>('commands');
  const adminExecutorRef = React.useRef<AdminGameExecutor | null>(null);
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [menuTab, setMenuTab] = useState<MenuTab>('play');
  const [selectedTables, setSelectedTables] = useState<number[]>([2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [gameMode, setGameMode] = useState<GameMode>('classic');
  const [muted, setMuted] = useState<boolean>(false);
  const [cameraSensitivity, setCameraSensitivity] = useState<number>(1.0);

  // Starter boosts bought/queued in Main Menu for the next round
  const [queuedBoosts, setQueuedBoosts] = useState<{ extraLife: boolean; coinBoost: boolean }>({
    extraLife: false,
    coinBoost: false
  });
  const [activeBoosts, setActiveBoosts] = useState<{ extraLife: boolean; coinBoost: boolean }>({
    extraLife: false,
    coinBoost: false
  });

  // Live gameplay HUD state
  const [score, setScore] = useState<number>(0);
  const [lives, setLives] = useState<number>(3);
  const [streak, setStreak] = useState<number>(0);
  const [maxRoundStreak, setMaxRoundStreak] = useState<number>(0);
  const [bestScore, setBestScore] = useState<number>(() => getBestScore(game.slug));
  const [gameStats, setGameStats] = useState<MathGameStats>(() => getGameStats(game.slug));
  const [lastCorrectCount, setLastCorrectCount] = useState<number>(0);
  const [resetSignal, setResetSignal] = useState<number>(0);

  // Main Menu Warm-up Quiz state
  const [warmupQ, setWarmupQ] = useState<MathQuestion>(() => generateMathQuestion([2, 3, 4, 5, 6, 7, 8, 9, 10], 4));
  const [warmupStreak, setWarmupStreak] = useState(0);
  const [menuNotice, setMenuNotice] = useState<{ text: string; ok: boolean } | null>(null);

  // 3x3 Garden Save synced in Main Menu so players can shop seeds/pets/upgrades before entering
  const [gardenSave, setGardenSave] = useState<GardenSaveState>(() => loadGardenSave());

  // Reset cleanly whenever user picks a different game
  useEffect(() => {
    setPhase('TITLE_MENU');
    setMenuTab('play');
    setScore(0);
    setLives(3);
    setStreak(0);
    setMaxRoundStreak(0);
    setLastCorrectCount(0);
    setBestScore(getBestScore(game.slug));
    setGameStats(getGameStats(game.slug));
    setGardenSave(loadGardenSave());
    setMenuNotice(null);
    setQueuedBoosts({ extraLife: false, coinBoost: false });
    setActiveBoosts({ extraLife: false, coinBoost: false });
    setResetSignal((n) => n + 1);
  }, [game.slug]);

  useEffect(() => {
    setWarmupQ(generateMathQuestion(selectedTables, 4));
  }, [selectedTables]);

  useEffect(() => {
    if (phase !== 'PLAYING') {
      adminExecutorRef.current = null;
    }
  }, [phase]);

  useEffect(() => {
    if (!canOpenStaffPanel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        setAdminOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canOpenStaffPanel]);

  const loadServersList = useCallback(async () => {
    setLoadingServers(true);
    const list = await fetchActiveServers();
    setActiveServers(list);
    setLoadingServers(false);
  }, []);

  useEffect(() => {
    if (!isMultiplayerGame) return;
    setServerCodeDraft(currentServerCode);
    void loadServersList();
  }, [isMultiplayerGame, currentServerCode, loadServersList]);

  useEffect(() => {
    if (isMultiplayerGame && serverModalOpen) {
      setServerCodeDraft(currentServerCode);
      void loadServersList();
    }
  }, [isMultiplayerGame, serverModalOpen, currentServerCode, loadServersList]);

  const handleScoreChange = useCallback(
    (nextScore: number, nextLives: number, nextStreak: number) => {
      setScore(nextScore);
      setLives(nextLives);
      setStreak(nextStreak);
      setMaxRoundStreak((prev) => Math.max(prev, nextStreak));
      setBestScore((prev) => {
        if (nextScore > prev) {
          return saveBestScore(game.slug, nextScore);
        }
        return prev;
      });
    },
    [game.slug]
  );

  const handleGameOver = useCallback(
    (finalScore: number, correctCount: number) => {
      setScore(finalScore);
      setLastCorrectCount(correctCount);
      setBestScore(saveBestScore(game.slug, finalScore));
      const updated = recordGameStats(game.slug, {
        gamesPlayed: 1,
        correctCount,
        streak: Math.max(maxRoundStreak, correctCount > 0 ? 1 : 0)
      });
      setGameStats(updated);
      playSfx('win', muted);
      setPhase('GAME_OVER');
    },
    [game.slug, muted, maxRoundStreak]
  );

  const startGame = () => {
    if (selectedTables.length === 0) {
      setSelectedTables([2, 3, 4, 5]);
    }
    const boostsForRound = { ...queuedBoosts };
    setActiveBoosts(boostsForRound);
    setQueuedBoosts({ extraLife: false, coinBoost: false });
    setScore(0);
    setLives(boostsForRound.extraLife ? 4 : 3);
    setStreak(0);
    setMaxRoundStreak(0);
    setMenuNotice(null);
    setResetSignal((n) => n + 1);
    setPhase('PLAYING');
  };

  const returnToMainMenu = () => {
    setScore(0);
    setLives(3);
    setStreak(0);
    setMaxRoundStreak(0);
    setGardenSave(loadGardenSave());
    setBestScore(getBestScore(game.slug));
    setMenuNotice(null);
    setPhase('TITLE_MENU');
  };

  const toggleTable = (t: number) => {
    setSelectedTables((prev) => {
      if (prev.includes(t)) {
        return prev.length > 1 ? prev.filter((x) => x !== t) : prev;
      }
      return [...prev, t].sort((a, b) => a - b);
    });
  };

  const handleBuyStarterBoost = (kind: 'extraLife' | 'coinBoost') => {
    if (queuedBoosts[kind]) return;
    const price = kind === 'extraLife' ? 15 : 20;
    if (coins < price) {
      setMenuNotice({ text: `Behöver ${price} mynt! Svara rätt i Uppvärmningen eller i spelen.`, ok: false });
      return;
    }
    addCoins(-price);
    setQueuedBoosts((prev) => ({ ...prev, [kind]: true }));
    playSfx('win', muted);
    setMenuNotice({
      text:
        kind === 'extraLife'
          ? '🛡️ Extra Sköld (+1 liv) aktiverad för nästa runda!'
          : '🪙 +50% Mynt-boost aktiverad för nästa runda!',
      ok: true
    });
  };

  const handleWarmupAnswer = (val: number) => {
    if (val === warmupQ.answer) {
      const nextStreak = warmupStreak + 1;
      setWarmupStreak(nextStreak);
      addCoins(3);
      playSfx('correct', muted);
      setMenuNotice({ text: `Rätt! ${warmupQ.a} × ${warmupQ.b} = ${warmupQ.answer} · +3 mynt!`, ok: true });
      setWarmupQ(generateMathQuestion(selectedTables, 4));
    } else {
      setWarmupStreak(0);
      playSfx('wrong', muted);
      setMenuNotice({
        text: `Nästan! ${warmupQ.a} × ${warmupQ.b} = ${warmupQ.answer}. Försök nästa!`,
        ok: false
      });
      setWarmupQ(generateMathQuestion(selectedTables, 4));
    }
  };

  const handleWardrobeClick = (itemId: string) => {
    const res = buyOrEquipAvatarItem(itemId);
    if (!res.ok) {
      setMenuNotice({ text: res.reason ?? 'För få mynt!', ok: false });
      return;
    }
    playSfx('correct', muted);
    const wasOwned = owned.includes(itemId);
    setMenuNotice({
      text: wasOwned ? 'Utrustade föremålet på din 3D-avatar!' : 'Köpte och utrustade på din 3D-avatar!',
      ok: true
    });
  };

  const updateGardenFromMenu = (updater: (prev: GardenSaveState) => GardenSaveState) => {
    setGardenSave((prev) => {
      const next = updater(prev);
      persistGardenSave(next);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('math-garden-updated', { detail: { skipCloudSync: false } }));
      }
      return next;
    });
  };

  const buyGardenSeedFromMenu = (cropIdx: number) => {
    const crop = GARDEN_CROPS[cropIdx];
    if (!crop) return;
    const isInf = Boolean(gardenSave.infiniteUnlocked || gardenSave.gold >= INFINITE_WEALTH_THRESHOLD);
    const cost = isInf ? 0 : crop.seedPrice;
    if (gardenSave.gold < cost) {
      setMenuNotice({
        text: `Behöver ${formatBigNumber(cost)} Trädgårdsguld för ${crop.name}-frö! Odla & sälj skörd i 3D-spelet.`,
        ok: false
      });
      return;
    }
    updateGardenFromMenu((prev) => {
      const nextSeeds = [...prev.seeds];
      nextSeeds[cropIdx] = (nextSeeds[cropIdx] ?? 0) + 1;
      return { ...prev, gold: prev.gold - cost, seeds: nextSeeds };
    });
    playSfx('correct', muted);
    setMenuNotice({
      text: isInf
        ? `Köpte 1× ${crop.emoji} ${crop.name}-frö GRATIS (∞)!`
        : `Köpte 1× ${crop.emoji} ${crop.name}-frö till din trädgårdsväska!`,
      ok: true
    });
  };

  const buyGardenPetFromMenu = (petKind: GardenPetKind, price: number, label: string) => {
    const isInf = Boolean(gardenSave.infiniteUnlocked || gardenSave.gold >= INFINITE_WEALTH_THRESHOLD);
    const cost = isInf ? 0 : price;
    if (gardenSave.gold < cost) {
      setMenuNotice({ text: `Behöver ${formatBigNumber(cost)} Trädgårdsguld för ${label}!`, ok: false });
      return;
    }
    updateGardenFromMenu((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      pets: [...prev.pets, petKind]
    }));
    playSfx('win', muted);
    setMenuNotice({ text: `${label} köpt! Väntar redo att arbeta i Sunny Garden!`, ok: true });
  };

  const buyGardenUpgradeFromMenu = (id: GardenUpgradeId, price: number, label: string) => {
    if (gardenSave.upgrades[id]) return;
    const isInf = Boolean(gardenSave.infiniteUnlocked || gardenSave.gold >= INFINITE_WEALTH_THRESHOLD);
    const cost = isInf ? 0 : price;
    if (gardenSave.gold < cost) {
      setMenuNotice({ text: `Behöver ${formatBigNumber(cost)} Trädgårdsguld för ${label}!`, ok: false });
      return;
    }
    updateGardenFromMenu((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      upgrades: { ...prev.upgrades, [id]: true }
    }));
    playSfx('win', muted);
    setMenuNotice({ text: `${label} byggd och redo på din gård!`, ok: true });
  };

  const diffCfg = DIFFICULTY_SETTINGS[difficulty];
  const worldStore = IN_WORLD_STORES[game.slug];

  const medals = [
    { id: 'first', icon: '🥉', title: 'Första rundan', desc: 'Spela minst 1 match', unlocked: gameStats.gamesPlayed >= 1 || bestScore > 0 },
    { id: 'accuracy', icon: '🥈', title: 'Tabelltränare', desc: '15+ rätt totalt i detta spel', unlocked: gameStats.totalCorrect >= 15 },
    { id: 'score', icon: '🥇', title: 'Poängjägare', desc: '150+ poäng som rekord', unlocked: bestScore >= 150 },
    { id: 'legend', icon: '👑', title: 'Matte-Mästare', desc: '8+ i rad eller 350+ poäng', unlocked: gameStats.bestStreak >= 8 || bestScore >= 350 }
  ];

  return (
    <div
      className={`bg-white rounded-xl border border-[#d5e7f5] shadow-sm overflow-hidden ${
        isFullscreen ? 'flex-1 flex flex-col min-h-0 h-full' : ''
      }`}
    >
      {/* Top Unobtrusive Game HUD */}
      <div className="px-4 py-2.5 bg-[#f8fcff] border-b border-[#d5e7f5] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs sm:text-sm font-extrabold text-[#111827] tabular-nums">
          {phase !== 'TITLE_MENU' && (
            <>
              <span>Poäng: {score}</span>
              <span className="flex items-center gap-1 text-[#dc2626]">
                <Heart className="w-4 h-4 fill-current" />
                <span>
                  {['garden-3x3', 'fishing-3x3', 'pandaresort-3x3', 'eggs-3x3', 'memory-3x3', 'steal-brainrot-3x3'].includes(game.slug) || (phase === 'PLAYING' && gameMode === 'practice')
                    ? '∞ (Oändligt)'
                    : `Liv: ${lives}/${activeBoosts.extraLife ? 4 : 3}`}
                </span>
              </span>
              <span className="flex items-center gap-1 text-[#ea580c]">
                <Flame className="w-4 h-4" />
                <span>Rätt i rad: {streak}</span>
              </span>
              <div className="flex items-center gap-1.5 text-xs text-[#4b5563] ml-1">
                <span>Kam-sens:</span>
                <input
                  type="range"
                  min="0.5"
                  max="2.0"
                  step="0.1"
                  value={cameraSensitivity}
                  onChange={(e) => setCameraSensitivity(Number(e.target.value))}
                  className="w-16 accent-[#0284c7] cursor-pointer"
                />
                <span>{cameraSensitivity.toFixed(1)}×</span>
              </div>
            </>
          )}
          <span className="flex items-center gap-1 text-[#ca8a04]">
            <Trophy className="w-4 h-4" />
            <span>Rekord: {bestScore}</span>
          </span>
          <span
            className={`px-2 py-0.5 rounded text-[11px] font-black border ${
              difficulty === 'hard'
                ? 'bg-[#fee2e2] border-[#fca5a5] text-[#991b1b]'
                : difficulty === 'easy'
                  ? 'bg-[#dcfce7] border-[#86efac] text-[#166534]'
                  : 'bg-[#e0f2fe] border-[#7dd3fc] text-[#075985]'
            }`}
          >
            {diffCfg.label}
          </span>
          {phase === 'PLAYING' && activeBoosts.coinBoost && (
            <span className="px-2 py-0.5 rounded bg-[#fef3c7] border border-[#f59e0b] text-[#92400e] text-[11px] font-black">
              1.5× Mynt
            </span>
          )}
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#fef9c3] border border-[#eab308] text-[#854d0e]">
            <Coins className="w-3.5 h-3.5 text-[#ca8a04]" />
            <span>{coins} mynt</span>
          </span>
          {isMultiplayerGame && (
            <button
              type="button"
              onClick={() => setServerModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-[11px] font-black cursor-pointer transition-colors whitespace-nowrap shadow-sm"
            >
              <Network className="w-3.5 h-3.5" />
              <span>Gå med i Server ({currentServerCode} · {roomPeers.length + 1}/{roomMaxSlots})</span>
            </button>
          )}
          {activeAbuse && (
            <span className="px-2 py-0.5 rounded-lg bg-gradient-to-r from-[#dc2626] via-[#f59e0b] to-[#9333ea] text-white text-[11px] font-black animate-pulse shadow">
              👑 {activeAbuse.label}
            </span>
          )}
          {noMathMode && (
            <span className="px-2 py-0.5 rounded-lg bg-[#fef3c7] border border-[#f59e0b] text-[#92400e] text-[11px] font-black">
              🚫 Ingen multiplikation
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {phase === 'PLAYING' && (
            <>
              <button
                type="button"
                onClick={startGame}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white text-[#1f2937] text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Starta om</span>
              </button>
              <button
                type="button"
                onClick={returnToMainMenu}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#234f32] hover:bg-[#166534] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Huvudmeny</span>
              </button>
            </>
          )}
          {isMultiplayerGame && (
            <>
              <button
                type="button"
                onClick={() => setFriendsModalOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-xs font-black cursor-pointer whitespace-nowrap shadow-sm"
              >
                <Users className="w-3.5 h-3.5" />
                <span>
                  Vänner ({friends.filter((f) => f.online).length}/{friends.length})
                  {friendRequests.length > 0 ? ` · +${friendRequests.length}` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setGiftModalOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#ecfdf5] hover:bg-[#16a34a] hover:text-white border border-[#86efac] text-[#166534] text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Gift className="w-3.5 h-3.5" />
                <span>Online &amp; Gåvor{giftAlerts.length > 0 ? ` (${giftAlerts.length})` : ''}</span>
              </button>
            </>
          )}
          {onOpenAvatar && !isFullscreen && (
            <button
              type="button"
              onClick={onOpenAvatar}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#e8f4fc] hover:bg-[#37a7e9] hover:text-white text-[#1f2937] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Butik</span>
            </button>
          )}
          {canOpenStaffPanel && (
            <button
              type="button"
              onClick={() => {
                setAdminInitialTab(
                  !isOwner && !isAdmin && serverRole !== 'admin' ? 'help' : 'commands'
                );
                setAdminOpen(true);
              }}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap shadow-sm ${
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
              if (canOpenStaffPanel) {
                setAdminInitialTab('help');
                setAdminOpen(true);
              } else {
                setHelpModalOpen(true);
              }
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#10b981] hover:bg-[#059669] text-[#052e16] hover:text-white text-xs font-black cursor-pointer whitespace-nowrap shadow-sm"
          >
            <HandHelping className="w-3.5 h-3.5" />
            <span>Hjälp{openHelpCount > 0 ? ` (${openHelpCount})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Slå på ljud' : 'Stäng av ljud'}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{muted ? 'Ljud av' : 'Ljud på'}</span>
          </button>
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#37a7e9] hover:bg-[#ff9000] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span>{isFullscreen ? 'Avsluta helskärm' : 'Helskärm'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Stage */}
      <div className={isFullscreen ? 'flex-1 flex flex-col min-h-0 p-2 sm:p-3 overflow-y-auto' : 'p-4 sm:p-5'}>
        {phase === 'TITLE_MENU' && (
          <div className="max-w-3xl mx-auto space-y-4">
            {/* Game Main Menu Hero Banner */}
            <div
              className="rounded-2xl p-4 sm:p-5 text-white shadow-sm flex flex-wrap items-center justify-between gap-4"
              style={{
                background: `linear-gradient(135deg, ${game.accentColor} 0%, #0f172a 100%)`
              }}
            >
              <div className="space-y-1.5 max-w-lg">
                <div className="text-[11px] font-black uppercase tracking-wider text-white/75">
                  {game.categoryLabel}
                </div>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight">{game.title}</h2>
                <div className="text-xs font-bold text-white/90 pt-0.5">
                  Rekord: {bestScore}p · Rundor: {gameStats.gamesPlayed} · Rätt: {gameStats.totalCorrect} · Bästa serie: {gameStats.bestStreak}
                </div>
              </div>

              <div className="flex items-center">
                <button
                  type="button"
                  onClick={startGame}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-[#b5cd21] hover:bg-[#ff9000] text-white font-black text-base shadow-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>Spela nu!</span>
                </button>
              </div>
            </div>

            {/* Direct Inline Join Server Bar (only for multiplayer games) */}
            {isMultiplayerGame && (
              <div className="rounded-xl bg-[#f8fcff] border-2 border-[#38bdf8] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-black text-[#0f172a]">
                    <Network className="w-4 h-4 text-[#0284c7]" />
                    <span>Gå med i Server</span>
                    <span className="px-2 py-0.5 rounded bg-[#e0f2fe] text-[#0369a1] tracking-wider">
                      {currentServerCode}
                    </span>
                  </div>
                  <div className="text-[11px] font-black text-[#166534]">
                    {roomPeers.length + 1}/{roomMaxSlots} spelare
                  </div>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const applied = setServerCode(serverCodeDraft);
                    setServerCodeDraft(applied);
                    setMenuNotice({ text: `Ansluten till server: ${applied}`, ok: true });
                    void loadServersList();
                  }}
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={serverCodeDraft}
                    onChange={(e) => setServerCodeDraft(e.target.value.toUpperCase())}
                    placeholder="Skriv serverkod..."
                    className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg bg-white border border-[#cbd5e1] text-xs font-black tracking-wider text-[#0f172a] uppercase focus:outline-none focus:border-[#0284c7]"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-xs font-black cursor-pointer whitespace-nowrap"
                  >
                    Gå med
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const rand = generateRandomServerCode();
                      const applied = setServerCode(rand);
                      setServerCodeDraft(applied);
                      setMenuNotice({ text: `Skapade serverkod: ${applied}`, ok: true });
                      void loadServersList();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-black cursor-pointer whitespace-nowrap"
                  >
                    🎲 Slumpa
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(currentServerCode).catch(() => {});
                      setCopiedServerCode(true);
                      setTimeout(() => setCopiedServerCode(false), 1600);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#e2e8f0] hover:bg-[#cbd5e1] text-[#0f172a] text-xs font-bold cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    {copiedServerCode ? <Check className="w-3.5 h-3.5 text-[#16a34a]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedServerCode ? 'Kopierad' : 'Kopiera'}</span>
                  </button>
                </form>
                {activeServers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#e2e8f0]">
                    {activeServers.map((srv) => (
                      <button
                        key={srv.fullSlug}
                        type="button"
                        onClick={() => {
                          const applied = setServerCode(srv.serverCode);
                          setServerCodeDraft(applied);
                          setMenuNotice({ text: `Ansluten till ${applied}`, ok: true });
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-black cursor-pointer border whitespace-nowrap ${
                          srv.serverCode === currentServerCode
                            ? 'bg-[#0284c7] text-white border-[#0284c7]'
                            : 'bg-white text-[#0f172a] border-[#cbd5e1] hover:border-[#0284c7]'
                        }`}
                      >
                        {srv.serverCode} · {srv.playerCount}/{srv.maxSlots || getGameMaxSlots(srv.baseSlug)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Interactive Main Menu Navigation Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'play', label: 'Spela & Boosts', icon: Gamepad2 },
                  { id: 'tables', label: 'Tabeller & Öva', icon: Calculator },
                  { id: 'store', label: 'Butik', icon: ShoppingBag },
                  { id: 'guide', label: 'Mål & Medaljer', icon: BookOpen }
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = menuTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setMenuTab(tab.id);
                      setMenuNotice(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-black border-2 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#234f32] text-white border-[#eec45f]'
                        : 'bg-[#f8fcff] text-[#1f2937] border-[#d5e7f5] hover:border-[#37a7e9]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {menuNotice && (
              <div
                className={`px-4 py-2.5 rounded-xl text-xs font-extrabold border ${
                  menuNotice.ok
                    ? 'bg-[#dcfce7] border-[#86efac] text-[#166534]'
                    : 'bg-[#fee2e2] border-[#fca5a5] text-[#991b1b]'
                }`}
              >
                {menuNotice.text}
              </div>
            )}

            {/* TAB 1: PLAY, GAME MODE, DIFFICULTY & STARTER BOOSTS */}
            {menuTab === 'play' && (
              <div className="space-y-3">
                {/* Game Mode Picker */}
                <div className="rounded-xl bg-[#f8fcff] border border-[#b6dff7] p-4 space-y-2.5">
                  <div className="text-xs font-black text-[#111827]">Välj spelläge:</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {GAME_MODES.map((m) => {
                      const active = gameMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setGameMode(m.id)}
                          className={`py-3 px-3 rounded-xl border-2 text-center cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#234f32] border-[#eec45f] text-white shadow-sm'
                              : 'bg-white border-[#e2e8f0] text-[#111827] hover:border-[#37a7e9]'
                          }`}
                        >
                          <div className="text-xs font-black">{m.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Difficulty & Speed/Time Picker */}
                <div className="rounded-xl bg-[#fffbeb] border border-[#fde68a] p-4 space-y-2.5">
                  <div className="text-xs font-black text-[#111827]">Välj svårighetsgrad &amp; tid:</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {DIFFICULTIES.map((id) => {
                      const cfg = DIFFICULTY_SETTINGS[id];
                      const active = difficulty === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setDifficulty(id)}
                          className={`py-3 px-3 rounded-xl border-2 text-center cursor-pointer transition-colors ${
                            active
                              ? id === 'hard'
                                ? 'bg-[#dc2626] border-[#991b1b] text-white shadow-sm'
                                : id === 'easy'
                                  ? 'bg-[#16a34a] border-[#14532d] text-white shadow-sm'
                                  : 'bg-[#0284c7] border-[#075985] text-white shadow-sm'
                              : 'bg-white border-[#e2e8f0] text-[#111827] hover:border-[#37a7e9]'
                          }`}
                        >
                          <div className="text-xs font-black">{cfg.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Starter Boosts Shop usable in EVERY game's Main Menu */}
                <div className="rounded-xl bg-[#f0fdf4] border border-[#86efac] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[#14532d]">
                      ⚡ Förberedelse-boosts inför rundan (Dina mynt: {coins}🪙)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#bbf7d0] px-3 py-2.5">
                      <div className="text-xs font-black text-[#0f172a] flex items-center gap-1.5">
                        <Shield className="w-4 h-4 text-[#16a34a]" />
                        <span>Extra Hjärt-sköld (+1 liv)</span>
                      </div>
                      {queuedBoosts.extraLife ? (
                        <span className="px-2.5 py-1 rounded-lg bg-[#16a34a] text-white text-[11px] font-black">
                          Redo ✓
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleBuyStarterBoost('extraLife')}
                          className="shrink-0 px-3 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-black cursor-pointer"
                        >
                          15🪙
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#fde68a] px-3 py-2.5">
                      <div className="text-xs font-black text-[#0f172a] flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-[#eab308]" />
                        <span>1.5× Mynt-boost</span>
                      </div>
                      {queuedBoosts.coinBoost ? (
                        <span className="px-2.5 py-1 rounded-lg bg-[#ca8a04] text-white text-[11px] font-black">
                          Redo ✓
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleBuyStarterBoost('coinBoost')}
                          className="shrink-0 px-3 py-1.5 rounded-lg bg-[#eab308] hover:bg-[#ca8a04] text-white text-xs font-black cursor-pointer"
                        >
                          20🪙
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: MULTIPLICATION TABLES + INTERACTIVE WARM-UP */}
            {menuTab === 'tables' && (
              <div className="space-y-3">
                <div className="rounded-xl bg-[#f8fcff] border border-[#b6dff7] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#111827]">
                      Välj multiplikationstabeller att öva i {game.title}:
                    </span>
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSelectedTables([1, 2, 3, 4, 5])}
                        className="px-2.5 py-1 rounded bg-white border border-[#cbd5e1] hover:border-[#37a7e9] cursor-pointer"
                      >
                        1–5
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTables([6, 7, 8, 9, 10])}
                        className="px-2.5 py-1 rounded bg-white border border-[#cbd5e1] hover:border-[#37a7e9] cursor-pointer"
                      >
                        6–10
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTables([2, 3, 4, 5, 6, 7, 8, 9, 10])}
                        className="px-2.5 py-1 rounded bg-white border border-[#cbd5e1] hover:border-[#37a7e9] cursor-pointer"
                      >
                        1–10
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTables([...ALL_TABLES])}
                        className="px-2.5 py-1 rounded bg-white border border-[#cbd5e1] hover:border-[#37a7e9] cursor-pointer"
                      >
                        Alla (1–12)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {ALL_TABLES.map((t) => {
                      const active = selectedTables.includes(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => toggleTable(t)}
                          className={`py-2 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#234f32] text-white border-[#eec45f]'
                              : 'bg-white text-[#475569] border-[#cbd5e1] hover:border-[#37a7e9]'
                          }`}
                        >
                          {t}:ans
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Interactive Quick Math Warm-up inside the Main Menu */}
                <div className="rounded-xl bg-[#fffbeb] border-2 border-[#fbbf24] p-4 space-y-3 text-center">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black text-[#92400e]">
                    <span>🔥 Snabb-uppvärmning (tjäna +3 mynt per rätt innan du startar!)</span>
                    <span>Uppvärmningsserie: {warmupStreak}</span>
                  </div>
                  <div className="text-3xl font-black text-[#0f172a] tabular-nums">
                    {warmupQ.a} × {warmupQ.b} = ?
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-lg mx-auto">
                    {warmupQ.choices.map((c, idx) => (
                      <button
                        key={`${c}-${idx}`}
                        type="button"
                        onClick={() => handleWarmupAnswer(c)}
                        className="py-2.5 rounded-xl bg-[#234f32] hover:bg-[#37a7e9] text-white font-black text-lg cursor-pointer shadow-sm"
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: STORE & AVATAR RIGHT INSIDE MAIN MENU */}
            {menuTab === 'store' && (
              <div className="space-y-3">
                {/* 3x3 Garden Live Village Shop directly usable from Main Menu */}
                {game.slug === 'garden-3x3' && (
                  <div className="rounded-xl bg-[#f0fdf4] border-2 border-[#65a30d] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#bbf7d0] pb-2">
                      <h3 className="text-sm font-black text-[#14532d]">🌾 Trädgårdens Bybutiker</h3>
                      <span className="px-3 py-1 rounded-lg bg-[#fef9c3] border border-[#facc15] text-xs font-black text-[#854d0e]">
                        🪙 Trädgårdsguld: {formatMoneyDisplay(gardenSave.gold, gardenSave.infiniteUnlocked)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Seed Store */}
                      <div className="rounded-xl bg-white border border-[#bbf7d0] p-3 space-y-1.5">
                        <div className="text-xs font-black text-[#14532d]">🏪 Fröbutiken ({GARDEN_CROPS.length} grödor)</div>
                        <div className="max-h-60 overflow-y-auto pr-1 space-y-0.5">
                          {GARDEN_CROPS.map((cr, idx) => ({ cr, idx }))
                            .sort((a, b) => a.cr.seedPrice - b.cr.seedPrice)
                            .map(({ cr, idx }) => {
                              const isInf = Boolean(gardenSave.infiniteUnlocked || gardenSave.gold >= INFINITE_WEALTH_THRESHOLD);
                              return (
                                <div key={cr.id} className="flex items-center justify-between text-xs py-1 border-b border-[#f1f5f9] last:border-0">
                                  <span className="font-bold text-[#0f172a]">
                                    {cr.emoji} {cr.name} ({gardenSave.seeds[idx] ?? 0} st)
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => buyGardenSeedFromMenu(idx)}
                                    className="px-2.5 py-1 rounded bg-[#65a30d] hover:bg-[#4d7c0f] text-white text-[11px] font-black cursor-pointer shrink-0"
                                  >
                                    {isInf ? 'Gratis (∞)' : `Köp (${formatBigNumber(cr.seedPrice)}🪙)`}
                                  </button>
                                </div>
                              );
                            })}
                        </div>
                      </div>

                      {/* Pet & Carpenter Store */}
                      <div className="rounded-xl bg-white border border-[#fde68a] p-3 space-y-1.5">
                        <div className="text-xs font-black text-[#78350f]">🐾 Husdjur ({GARDEN_PET_DEFS.length}) &amp; Snickarbod ({GARDEN_CARPENTER_DEFS.length})</div>
                        <div className="max-h-60 overflow-y-auto pr-1 space-y-0.5">
                          {GARDEN_PET_DEFS.map((pet) => {
                            const cnt = gardenSave.pets.filter((p) => p === pet.kind).length;
                            const isInf = Boolean(gardenSave.infiniteUnlocked || gardenSave.gold >= INFINITE_WEALTH_THRESHOLD);
                            return (
                              <div key={pet.kind} className="flex items-center justify-between text-xs py-1 border-b border-[#f1f5f9]">
                                <span className="font-bold text-[#0f172a]">
                                  {pet.emoji} {pet.name} {cnt > 0 ? `(${cnt})` : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => buyGardenPetFromMenu(pet.kind, pet.price, pet.name)}
                                  className="px-2.5 py-1 rounded bg-[#f59e0b] hover:bg-[#d97706] text-white text-[11px] font-black cursor-pointer shrink-0"
                                >
                                  {isInf ? 'Gratis (∞)' : `Köp (${formatBigNumber(pet.price)}🪙)`}
                                </button>
                              </div>
                            );
                          })}
                          {GARDEN_CARPENTER_DEFS.map((up) => {
                            const isInf = Boolean(gardenSave.infiniteUnlocked || gardenSave.gold >= INFINITE_WEALTH_THRESHOLD);
                            return (
                              <div key={up.id} className="flex items-center justify-between text-xs py-1 border-b border-[#f1f5f9] last:border-0">
                                <span className="font-bold text-[#0f172a]">🔨 {up.name}</span>
                                {gardenSave.upgrades[up.id] ? (
                                  <span className="px-2 py-0.5 rounded bg-[#16a34a] text-white text-[10px] font-black">Ägs ✓</span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => buyGardenUpgradeFromMenu(up.id, up.price, up.name)}
                                    className="px-2.5 py-1 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[11px] font-black cursor-pointer shrink-0"
                                  >
                                    {isInf ? 'Gratis (∞)' : `Köp (${formatBigNumber(up.price)}🪙)`}
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Store Preview for Tsunami, Blocky & Mage */}
                {worldStore && (
                  <div className="rounded-xl bg-[#f8fcff] border-2 border-[#37a7e9] p-4 space-y-2.5">
                    <h3 className="text-sm font-black text-[#0c4a6e]">🏪 {worldStore.storeName}</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {worldStore.items.map((it) => (
                        <div key={it.name} className="rounded-xl bg-white border border-[#d5e7f5] px-3 py-2 flex items-center justify-between gap-2">
                          <div className="text-xs font-black text-[#0f172a]">
                            {it.icon} {it.name}
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded bg-[#fef9c3] border border-[#eab308] text-[10px] font-black text-[#854d0e]">
                            {it.price}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quick Avatar Wardrobe usable in ALL Games' Main Menu */}
                <div className="rounded-xl bg-white border border-[#d5e7f5] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-[#111827]">🧍 Garderob &amp; Skins</h3>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-[#fef9c3] border border-[#eab308] text-xs font-black text-[#854d0e]">
                        🪙 {coins} mynt
                      </span>
                      {onOpenAvatar && !isFullscreen && (
                        <button
                          type="button"
                          onClick={onOpenAvatar}
                          className="px-3 py-1.5 rounded-lg bg-[#234f32] hover:bg-[#166534] text-white text-xs font-black cursor-pointer"
                        >
                          Öppna Butik →
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {QUICK_WARDROBE_IDS.map((id) => {
                      const item = AVATAR_SHOP_ITEMS.find((i) => i.id === id);
                      if (!item) return null;
                      const isOwned = owned.includes(item.id);
                      const isEquipped =
                        (item.category === 'hat' && config.hatId === item.id) ||
                        (item.category === 'gear' && config.gearId === item.id);
                      const canAfford = coins >= item.price;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleWardrobeClick(item.id)}
                          className={`rounded-xl p-2.5 border-2 text-left cursor-pointer transition-all ${
                            isEquipped
                              ? 'border-[#16a34a] bg-[#f0fdf4]'
                              : 'border-[#e2e8f0] bg-[#f8fafc] hover:border-[#37a7e9]'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-5 h-5 rounded border border-black/15 shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="text-xs font-black text-[#0f172a] leading-tight">
                              {item.name}
                            </span>
                          </div>
                          <div className="mt-1.5 text-[10px] font-black">
                            {isEquipped ? (
                              <span className="text-[#16a34a] inline-flex items-center gap-0.5">
                                <Check className="w-3 h-3" /> Vald
                              </span>
                            ) : isOwned ? (
                              <span className="text-[#0284c7]">Ägd · Byt till</span>
                            ) : (
                              <span className={canAfford ? 'text-[#ca8a04]' : 'text-[#94a3b8]'}>
                                {!canAfford && <Lock className="w-2.5 h-2.5 inline mr-0.5" />}
                                {item.price} mynt
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: GOALS, CONTROLS & MEDALS */}
            {menuTab === 'guide' && (
              <div className="space-y-3">
                <div className="rounded-xl bg-[#ecfdf5] border border-[#86efac] p-4 space-y-2">
                  <div className="text-xs font-black text-[#14532d]">🎯 Mål &amp; Grejer i {game.title}</div>
                  <p className="text-xs font-bold text-[#166534]">{game.goalTip}</p>
                  <div className="pt-1 text-xs font-bold text-[#334155]">
                    🎮 Kontroller: <span className="font-semibold text-[#475569]">{game.controls}</span>
                  </div>
                </div>

                <div className="rounded-xl bg-[#f8fcff] border border-[#b6dff7] p-4 space-y-2.5">
                  <div className="text-xs font-black text-[#111827]">
                    🏅 Dina medaljer i {game.title}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {medals.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-xl px-3 py-2.5 border-2 flex items-center gap-3 ${
                          m.unlocked
                            ? 'bg-[#fefce8] border-[#facc15]'
                            : 'bg-white border-[#e2e8f0] opacity-70'
                        }`}
                      >
                        <span className="text-2xl">{m.icon}</span>
                        <div>
                          <div className="text-xs font-black text-[#0f172a]">
                            {m.title} {m.unlocked ? '✓' : ''}
                          </div>
                          <div className="text-[11px] font-semibold text-[#64748b]">{m.desc}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={startGame}
                className="inline-flex items-center gap-2 px-10 py-3.5 rounded-xl bg-[#b5cd21] hover:bg-[#ff9000] text-white font-black text-base shadow-sm transition-colors cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Starta spelet</span>
              </button>
            </div>
          </div>
        )}

        {phase === 'PLAYING' && (
          <div className={isFullscreen ? 'relative flex-1 flex flex-col min-h-0' : 'relative'}>
            <ThreeMathGames
              slug={game.slug}
              selectedTables={selectedTables}
              difficulty={difficulty}
              gameMode={gameMode}
              starterBoosts={activeBoosts}
              muted={muted}
              isFullscreen={isFullscreen}
              onScoreChange={handleScoreChange}
              onGameOver={handleGameOver}
              resetSignal={resetSignal}
              adminExecutorRef={adminExecutorRef}
              cameraSensitivity={cameraSensitivity}
            />
            {isMultiplayerGame && (
              <div className="absolute top-2.5 left-2.5 z-20 pointer-events-none">
                <RobloxChatBox variant="overlay" onJoinGame={onJoinGame} />
              </div>
            )}
          </div>
        )}

        {phase === 'GAME_OVER' && (
          <div className="max-w-md mx-auto py-8 text-center space-y-5">
            <Trophy className="w-12 h-12 text-[#eab308] mx-auto" />
            <div className="space-y-1">
              <h2 className="text-2xl font-black text-[#111827]">Bra spelat!</h2>
              <p className="text-sm text-[#4b5563]">
                Du fick <strong className="text-[#111827]">{score} poäng</strong> och svarade rätt på{' '}
                <strong className="text-[#16a34a]">{lastCorrectCount}</strong> multiplikationer.
              </p>
              <p className="text-xs font-bold text-[#ca8a04]">
                Ditt rekord i {game.title}: {bestScore} poäng
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={startGame}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#b5cd21] hover:bg-[#ff9000] text-white font-extrabold text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Spela igen</span>
              </button>
              <button
                type="button"
                onClick={returnToMainMenu}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#234f32] hover:bg-[#166534] text-white font-extrabold text-sm cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Huvudmeny</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <AdminCommandModal
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        activeGameSlug={game.slug}
        activeGameTitle={game.title}
        onJoinGame={onJoinGame}
        initialTab={adminInitialTab}
        gameExecutor={
          phase === 'PLAYING'
            ? (cmd, arg) =>
                adminExecutorRef.current
                  ? adminExecutorRef.current(cmd, arg)
                  : { ok: false, text: 'Starta om spelet eller vänta en sekund...' }
            : null
        }
      />

      <HelpModal
        open={helpModalOpen}
        onClose={() => setHelpModalOpen(false)}
        activeGameSlug={game.slug}
      />

      <GiftPlayersModal
        open={giftModalOpen}
        onClose={() => setGiftModalOpen(false)}
        activeGameSlug={game.slug}
        onJoinGame={(g) => {
          setGiftModalOpen(false);
          onJoinGame?.(g);
        }}
      />

      <FriendsModal
        open={friendsModalOpen}
        onClose={() => setFriendsModalOpen(false)}
        onJoinGame={(g) => {
          setFriendsModalOpen(false);
          onJoinGame?.(g);
        }}
      />

      {isMultiplayerGame && serverModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Byt Serverkod"
          className="fixed inset-0 z-[105] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0f172a] border-2 border-[#38bdf8] text-white shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/15 pb-3">
              <div className="flex items-center gap-2">
                <Network className="w-5 h-5 text-[#38bdf8]" />
                <h2 className="text-base font-black text-white">Gå med i Server</h2>
              </div>
              <button
                type="button"
                onClick={() => setServerModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#1e293b] border border-white/10 p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold text-[#94a3b8] uppercase">Din nuvarande serverkod</div>
                <div className="text-lg font-black tracking-widest text-[#38bdf8]">{currentServerCode}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(currentServerCode).catch(() => {});
                  setCopiedServerCode(true);
                  setTimeout(() => setCopiedServerCode(false), 1800);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-black cursor-pointer inline-flex items-center gap-1.5"
              >
                {copiedServerCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedServerCode ? 'Kopierad!' : 'Kopiera kod'}</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const applied = setServerCode(serverCodeDraft);
                setServerCodeDraft(applied);
                setServerModalOpen(false);
              }}
              className="space-y-2"
            >
              <label className="block text-xs font-bold text-[#cbd5e1]">
                Gå med via serverkod (t.ex. OFFICIELL, KOMPISAR, VIP-123)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={serverCodeDraft}
                  onChange={(e) => setServerCodeDraft(e.target.value.toUpperCase())}
                  placeholder="Skriv kod..."
                  className="flex-1 px-3 py-2 rounded-xl bg-[#1e293b] border border-[#38bdf8]/40 text-sm font-black tracking-wider text-white uppercase focus:outline-none focus:border-[#38bdf8]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] font-black text-xs cursor-pointer"
                >
                  Anslut
                </button>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const rand = generateRandomServerCode();
                    setServerCode(rand);
                    setServerCodeDraft(rand);
                    void loadServersList();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#8b5cf6] hover:bg-[#7c3aed] text-white text-xs font-black cursor-pointer"
                >
                  🎲 Skapa privat serverkod
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setServerCode('OFFICIELL');
                    setServerCodeDraft('OFFICIELL');
                    void loadServersList();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
                >
                  Tillbaka till OFFICIELL
                </button>
              </div>
            </form>

            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-[#cbd5e1] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#22c55e]" />
                  <span>Aktiva servrar just nu</span>
                </span>
                <button
                  type="button"
                  onClick={() => void loadServersList()}
                  className="text-[11px] font-bold text-[#38bdf8] hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingServers ? 'animate-spin' : ''}`} />
                  <span>Uppdatera</span>
                </button>
              </div>

              {activeServers.length === 0 ? (
                <div className="text-xs text-[#94a3b8]">Du är ensam i ett aktivt rum just nu — bjud in en vän med koden!</div>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {activeServers.map((srv) => (
                    <button
                      key={srv.fullSlug}
                      type="button"
                      onClick={() => {
                        setServerCode(srv.serverCode);
                        setServerModalOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs cursor-pointer ${
                        srv.serverCode === currentServerCode
                          ? 'bg-[#0284c7]/30 border-[#38bdf8] text-white'
                          : 'bg-[#1e293b] border-white/10 hover:border-[#38bdf8]'
                      }`}
                    >
                      <div>
                        <span className="font-black text-[#7dd3fc]">{srv.serverCode}</span>
                        <span className="text-[11px] text-[#94a3b8] ml-2">
                          ({srv.baseSlug.replace('-3x3', '')})
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-[#22c55e]/20 text-[#4ade80] text-[10px] font-black">
                        {srv.playerCount}/{srv.maxSlots || getGameMaxSlots(srv.baseSlug)} platser
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
