import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Crown,
  X,
  Coins,
  Shield,
  Zap,
  Sparkles,
  CheckCircle2,
  Heart,
  Trophy,
  Terminal,
  Shirt,
  Ban,
  Megaphone,
  UserX,
  ShieldCheck,
  RefreshCw,
  BookOpen,
  Dna,
  Sprout,
  Network,
  Copy,
  Check,
  Search,
  Play,
  KeyRound,
  HandHelping,
  MessageSquareHeart,
  Lock,
  Flame,
  Globe,
  PartyPopper,
  Rocket,
  Music,
  Snowflake
} from 'lucide-react';
import {
  ADMIN_SONG_LABELS,
  playSnapSound,
  startAdminSong,
  unlockAdminAudio,
  type AdminSongId
} from './adminAbuseAudio';
import {
  AVATAR_SHOP_ITEMS,
  addCoins,
  grantAvatarItem,
  setAdminGodMode,
  setAdminNoMathMode,
  setAdminSpeedBoost,
  setAdminUnlocked,
  setCoins,
  setOwnerAllSeedsStock,
  setOwnerForceMutations,
  unlockAllAvatarItems,
  useMathEconomy
} from './avatarStore';
import { MATH_GAME_CATALOG, type MathGameMeta, type MathGameSlug } from './mathQuestionEngine';
import {
  GARDEN_CROPS,
  formatBigNumber,
  loadGardenSave,
  persistGardenSave
} from './ThreeMathGames';
import {
  saveProgressNow,
  fetchOwnerUsers,
  fetchStaffUsers,
  fetchActiveServers,
  fetchHelpRequests,
  generateRandomServerCode,
  getAuthenticatedUsername,
  getServerCode,
  setServerCode,
  useServerCode,
  useHelpRequests,
  parseRoomSlug,
  ownerAnnounce,
  ownerBanUser,
  ownerGrantCoins,
  ownerKickUser,
  ownerSetRole,
  staffAnnounce,
  staffKickUser,
  staffHelpGrant,
  staffHelpTip,
  resolveHelpRequest,
  updateOwnerCredentials,
  triggerOwnerAdminAbuse,
  emitLocalOwnerAbuse,
  getGameMaxSlots,
  type AdminAbuseEventId,
  type OwnerUserRow,
  type ActiveServerInfo
} from './multiplayerClient';

export type AdminGameExecutor = (cmd: string, arg?: number) => { ok: boolean; text: string };

export interface CommandDoc {
  id: string;
  name: string;
  syntax: string;
  category: 'owner' | 'powers' | 'economy' | 'games';
  categoryLabel: string;
  desc: string;
  isOwner?: boolean;
  gameSlug?: string;
  directAction?: string;
  defaultArg?: number;
  keywords?: string[];
}

export const ALL_ADMIN_COMMANDS: CommandDoc[] = [
  // 👑 Ägare & Server
  {
    id: 'owner-seeds',
    name: `👑 Ägar-Lager (Alla ${GARDEN_CROPS.length} Frön)`,
    syntax: ';allseeds',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: `Gör alla ${GARDEN_CROPS.length} frön tillgängliga i butiken med 9999 st i lager.`,
    isOwner: true,
    directAction: 'toggle-allseeds'
  },
  {
    id: 'owner-mutations',
    name: '👑 Ägar-Mutationer (100%)',
    syntax: ';mutations',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Tvingar 100% Kosmisk/Regnbågs-mutation i alla spel.',
    isOwner: true,
    directAction: 'toggle-mutations'
  },
  {
    id: 'owner-abuse',
    name: '👑 Admin Abuse (Live Kaos i Alla Spel)',
    syntax: ';abuse',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Endast Ägaren · Startar globalt 3D Admin Abuse-event (Disco, Tacos, Krabbor, Snöstorm & Spel-Kaos) för alla i rummet/servern!',
    isOwner: true,
    directAction: 'owner-abuse-special'
  },
  {
    id: 'owner-ahmad-snap',
    name: '🫰 THE AHMAD SNAP (Aktivera ALLA Event!)',
    syntax: ';snap',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Endast Ägaren · Din avatar knäpper med fingrarna, chockvåg skakar hela världen och AKTIVERAR ALLA event, låtar & Ahmad-mutationer!',
    isOwner: true,
    directAction: 'owner-ahmad-snap'
  },
  {
    id: 'owner-taco-rain',
    name: '🌮 It\'s Raining Tacos + Musik',
    syntax: ';tacos',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Endast Ägaren · Regnar 3D-tacos från himlen med Taco-låten & Taco-mutation!',
    isOwner: true,
    directAction: 'owner-taco-rain'
  },
  {
    id: 'owner-crab-raid',
    name: '🦀 Crab Raid + Krabb-dans',
    syntax: ';crabs',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Endast Ägaren · Dansande röda 3D-krabbor invaderar världen med Crab Raid-musik & Crabbed-mutation!',
    isOwner: true,
    directAction: 'owner-crab-raid'
  },
  {
    id: 'owner-blizzard',
    name: '❄️ Winter Blizzard (Snöstorm)',
    syntax: ';blizzard',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Endast Ägaren · Kall snöstorm med Winter-mutation i alla världar!',
    isOwner: true,
    directAction: 'owner-blizzard'
  },
  {
    id: 'owner-server',
    name: '🌐 Byt Serverkod',
    syntax: ';server <KOD>',
    category: 'owner',
    categoryLabel: '🌐 Server',
    desc: 'Byt till ett specifikt serverrum så du och dina kompisar spelar på samma server och ser varandras avatarer.',
    directAction: 'prompt-server'
  },
  {
    id: 'owner-announce',
    name: '📢 Globalt Server-Utrop',
    syntax: ';announce <text>',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Endast Ägaren · Skickar en gyllene banner-notis till alla inloggade spelare på servern.',
    isOwner: true,
    keywords: ['announce', 'utrop', 'meddela', 'banner']
  },
  {
    id: 'owner-grant-all',
    name: '🪙 +100K till Alla Online',
    syntax: ';grantall 100000',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Endast Ägaren · Delar ut 100 000 avatar-mynt till varje spelare som är online just nu.',
    isOwner: true,
    directAction: 'grant-all-online',
    keywords: ['grantall', 'gealla', 'mynt', 'alla']
  },
  {
    id: 'owner-setadmin',
    name: '🛡️ Gör / Ta bort Admin',
    syntax: ';setadmin <namn>',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Endast Ägaren · Ger eller tar bort administratörs-behörighet för en spelare.',
    isOwner: true,
    keywords: ['setadmin', 'admin', 'gör admin', 'ta bort admin', 'unadmin']
  },
  {
    id: 'owner-sethelper',
    name: '🤝 Gör / Ta bort Hjälpare',
    syntax: ';sethelper <namn>',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Endast Ägaren · Ger eller tar bort Hjälpare-roll för en spelare.',
    isOwner: true,
    keywords: ['sethelper', 'helper', 'hjälpare', 'hjalpare', 'gör hjälpare', 'ta bort hjälpare']
  },
  {
    id: 'owner-sethattare',
    name: '🎩 Gör / Ta bort Goliska Hattare',
    syntax: ';sethattare <namn>',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Endast Ägaren · Ger eller tar bort hemliga Goliska Hattare-rollen för en spelare.',
    isOwner: true,
    keywords: ['sethattare', 'hattare', 'goliska', 'golisk', 'goliska hattare', 'ta bort hattare']
  },
  {
    id: 'owner-kick',
    name: '🚪 Sparka Spelare',
    syntax: ';kick <namn>',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Endast Ägaren · Kopplar omedelbart ifrån en spelare från spelsessionen.',
    isOwner: true,
    keywords: ['kick', 'sparka', 'ut']
  },
  {
    id: 'owner-ban',
    name: '🚫 Stäng av Spelare (Ban)',
    syntax: ';ban <namn>',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Endast Ägaren · Stänger av spelarkontot permanent tills du väljer att avbanna.',
    isOwner: true,
    keywords: ['ban', 'banna', 'stäng av', 'avstängning']
  },
  {
    id: 'owner-unban',
    name: '✅ Ta bort Avstängning (Unban)',
    syntax: ';unban <namn>',
    category: 'owner',
    categoryLabel: '👑 Ägare',
    desc: 'Endast Ägaren · Tar bort avstängning (ban) för en spelare.',
    isOwner: true,
    keywords: ['unban', 'avbanna', 'ta bort ban']
  },

  // 🛡️ Krafter
  {
    id: 'god-mode',
    name: '🛡️ God Mode (Odödlig)',
    syntax: ';god',
    category: 'powers',
    categoryLabel: '🛡️ Krafter',
    desc: 'Gör dig helt immun mot skada, monster, eld, lava och tsunamier i alla spel!',
    directAction: 'toggle-god'
  },
  {
    id: 'speed-boost',
    name: '⚡ Superfart',
    syntax: ';speed',
    category: 'powers',
    categoryLabel: '🛡️ Krafter',
    desc: 'Ökar din gång- och löphastighet med 2.5× i alla 3D-världar och hinderbanor.',
    directAction: 'toggle-speed'
  },
  {
    id: 'no-math',
    name: '🚫 Ta bort multiplikation',
    syntax: ';nomath',
    category: 'powers',
    categoryLabel: '🛡️ Krafter',
    desc: 'Tar bort alla multiplikationsfrågor! Plantera, köp, öppna dörrar och klara nivåer direkt utan frågor.',
    directAction: 'toggle-nomath'
  },
  {
    id: 'solve-math',
    name: '✅ Lös Mattefrågan',
    syntax: ';solve',
    category: 'powers',
    categoryLabel: '🛡️ Krafter',
    desc: 'Löser genast den aktuella multiplikationsutmaningen med grönt ljus och rätt svar.',
    directAction: 'live-solve'
  },
  {
    id: 'score-boost',
    name: '🏆 +5 000 Poäng',
    syntax: ';score 5000',
    category: 'powers',
    categoryLabel: '🛡️ Krafter',
    desc: 'Ger +5 000 poäng och höjer din poängställning i det aktiva spelet.',
    directAction: 'live-score',
    defaultArg: 5000
  },
  {
    id: 'heal-lives',
    name: '❤️ Sätt 20 Liv',
    syntax: ';heal 20',
    category: 'powers',
    categoryLabel: '🛡️ Krafter',
    desc: 'Sätter dina hjärtan till 20 så att du aldrig tar slut på liv.',
    directAction: 'live-heal',
    defaultArg: 20
  },
  {
    id: 'instant-win',
    name: '👑 Instant Vinst (+10K & +500 Mynt)',
    syntax: ';win',
    category: 'powers',
    categoryLabel: '🛡️ Krafter',
    desc: 'Avslutar rundan som segrare, ger +10 000 poäng och +500 avatar-mynt!',
    directAction: 'live-win'
  },

  // 🪙 Ekonomi
  {
    id: 'coins-grant',
    name: '🪙 +100 000 Mynt',
    syntax: ';coins 100000',
    category: 'economy',
    categoryLabel: '🪙 Ekonomi',
    desc: 'Ger +100 000 mynt till ditt konto för att köpa kläder och prylar i butiken.',
    directAction: 'grant-coins',
    defaultArg: 100000
  },
  {
    id: 'set-coins',
    name: '♾️ 999M Mynt (Max)',
    syntax: ';setcoins 999999999',
    category: 'economy',
    categoryLabel: '🪙 Ekonomi',
    desc: 'Sätter dina mynt till 999 999 999 så du aldrig behöver bry dig om mynt igen.',
    directAction: 'set-coins-max'
  },
  {
    id: 'unlock-clothes',
    name: '👕 Lås upp ALLA Kläder',
    syntax: ';clothes',
    category: 'economy',
    categoryLabel: '🪙 Ekonomi',
    desc: 'Låser upp alla 100+ tröjor, jackor, byxor, hattar, masker, hudfärger & prylar.',
    directAction: 'unlock-all-clothes'
  },
  {
    id: 'give-item',
    name: '💎 Ge & Utrusta Plagg',
    syntax: ';give <plaggnamn>',
    category: 'economy',
    categoryLabel: '🪙 Ekonomi',
    desc: 'Utrustar ett specifikt plagg direkt på din avatar (t.ex. ;give diamant, ;give galax).'
  },

  // 🌍 Världar & Minispel
  {
    id: 'garden-gold-cheat',
    name: '🌾 +1T Trädgårdsguld',
    syntax: ';garden gold',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Ger +1 Biljard (1 000 000 000 000) Trädgårdsguld till din gård.',
    directAction: 'garden-gold'
  },
  {
    id: 'garden-all-cheat',
    name: `🌱 Maxa Trädgård (Alla ${GARDEN_CROPS.length} Frön & Djur)`,
    syntax: ';garden all',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: `Maxar hela Trädgården: +100T guld, +50 av alla ${GARDEN_CROPS.length} frön, alla husdjur och uppgraderingar!`,
    directAction: 'garden-all'
  },
  {
    id: 'garden-grow-cheat',
    name: '🌌 Kosmisk Mognad (Alla 10 Rutor)',
    syntax: ';garden grow',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Mognar alla 10 odlingsrutor direkt med Kosmisk mutation (×250 multiplikator)!',
    directAction: 'garden-grow'
  },
  {
    id: 'garden-ahmadcrops-cheat',
    name: '🍎 +10 av Alla Ahmad-Grödor',
    syntax: ';ahmadcrops',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Ger +10 Ahmad-Äpple, Ahmad-Melon, Ahmad-Banan & Ahmad-Stjärnfrukt direkt i Trädgården!',
    directAction: 'garden-ahmadcrops'
  },
  {
    id: 'steal-cash-cheat',
    name: '🧠 +500K $ i Steal a Brainrot',
    syntax: ';stealcash',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Ger +500 000 $ och släpper Ahmad-Brainrots i Steal a Brainrot!',
    directAction: 'steal-cash'
  },
  {
    id: 'tsunami-max-cheat',
    name: '🌊 Maxa Tsunami (Bas 16 + Jetpack)',
    syntax: ';tsunami max',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Uppgraderar basen till nivå 16, utrustar jetpack & myntmagnet samt ger +10M mynt.',
    directAction: 'tsunami-max'
  },
  {
    id: 'tsunami-brainrots-cheat',
    name: '👾 Fyll Bas med Kosmiska Brainrots',
    syntax: ';tsunami brainrots',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Placerar Divine, Cosmic och OG Brainrots på alla socklar i din bas.',
    directAction: 'tsunami-brainrots'
  },
  {
    id: 'tsunami-freeze-cheat',
    name: '🧊 Skjut bort Tsunamivågen',
    syntax: ';tsunami freeze',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Knuffar bort den gigantiska flodvågen 200 meter bakåt i havet.',
    directAction: 'tsunami-freeze'
  },
  {
    id: 'blocky-cheat',
    name: '⛏️ Blocky Netherite & Djur',
    syntax: ';blocky',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Ger Netherite-hacka och aktiverar pandor och giraffer i Blocky Miner.',
    directAction: 'blocky-max'
  },
  {
    id: 'mage-cheat',
    name: '🧙 Magi Elementar-kit',
    syntax: ';mage',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Utrustar Eldstav, Is-sköld och Blixtstövlar i Mages of Math.',
    directAction: 'mage-max'
  },
  {
    id: 'highway-cheat',
    name: '🏎️ 200 km/h Turbo + Nitro',
    syntax: ';highway',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Sätter farten till 200 km/h och ger oändlig nitro i Math Highway.',
    directAction: 'highway-turbo'
  },
  {
    id: 'runner-cheat',
    name: '🛹 Hoverboard 30s',
    syntax: ';runner',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Aktiverar hoverboard och myntmagnet i Subway Runner.',
    directAction: 'runner-board'
  },
  {
    id: 'breaker-cheat',
    name: '🔴 Laser & Multiboll',
    syntax: ';breaker',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Utrustar laser, eldboll och multiboll i Brick Breaker.',
    directAction: 'breaker-op'
  },
  {
    id: 'pacman-cheat',
    name: '👻 Ät Spöken Power-Mode',
    syntax: ';pacman',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Gör alla spöken blå och ätbara i 20 sekunder i Pac-Math.',
    directAction: 'pacman-power'
  },
  {
    id: 'fishing-cheat',
    name: '🐳 Kosmisk Val & Maxat Spö',
    syntax: ';fishing',
    category: 'games',
    categoryLabel: '🌍 Världar',
    desc: 'Fångar den sällsynta Kosmiska Valen (+500p) och maxar fiskespöet.',
    directAction: 'fishing-whale'
  }
];

export default function AdminCommandModal({
  open,
  onClose,
  activeGameSlug,
  activeGameTitle,
  gameExecutor,
  onJoinGame,
  initialTab
}: {
  open: boolean;
  onClose: () => void;
  activeGameSlug?: MathGameSlug;
  activeGameTitle?: string;
  gameExecutor?: AdminGameExecutor | null;
  onJoinGame?: (game: MathGameMeta) => void;
  initialTab?: 'commands' | 'games' | 'help' | 'users' | 'abuse';
}) {
  const {
    coins,
    godMode,
    speedBoost,
    noMathMode,
    owned,
    isAdmin,
    isOwner,
    isHelper,
    serverRole,
    ownerAllSeedsStock,
    ownerForceMutations
  } = useMathEconomy();
  const isServerAdmin = serverRole === 'admin';
  const hasFullCheats = isAdmin || isOwner;
  const isPureHelper = !hasFullCheats && isHelper;
  const isStaff = isOwner || isServerAdmin || isHelper;

  const currentServerCode = useServerCode();
  const helpRequests = useHelpRequests();
  const [serverCodeInput, setServerCodeInput] = useState(currentServerCode);
  const [activeServers, setActiveServers] = useState<ActiveServerInfo[]>([]);
  const [loadingServers, setLoadingServers] = useState(false);
  const [showAllCommands, setShowAllCommands] = useState(false);
  const [commandSearch, setCommandSearch] = useState('');
  const [commandCategory, setCommandCategory] = useState<'all' | 'owner' | 'powers' | 'economy' | 'games'>('all');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const [cmdInput, setCmdInput] = useState('');
  const [cmdFocused, setCmdFocused] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const cmdInputRef = useRef<HTMLInputElement | null>(null);
  const [customCoinsInput, setCustomCoinsInput] = useState('100000');
  const [selectedItemId, setSelectedItemId] = useState<string>(
    AVATAR_SHOP_ITEMS.find((i) => i.id === 'shirt-diamond')?.id ?? AVATAR_SHOP_ITEMS[0].id
  );
  const [itemFilter, setItemFilter] = useState('');
  const [log, setLog] = useState<{ text: string; ok: boolean } | null>(null);
  const [ownerUsers, setOwnerUsers] = useState<OwnerUserRow[]>([]);
  const [loadingOwnerUsers, setLoadingOwnerUsers] = useState(false);
  const [staffUsers, setStaffUsers] = useState<OwnerUserRow[]>([]);
  const [loadingStaffUsers, setLoadingStaffUsers] = useState(false);
  const [banReasonInput, setBanReasonInput] = useState('');
  const [announceInput, setAnnounceInput] = useState('');
  const [announceTargetGame, setAnnounceTargetGame] = useState<'all' | MathGameSlug>('all');
  const [adminKickReason, setAdminKickReason] = useState('');
  const [adminAnnounceInput, setAdminAnnounceInput] = useState('');

  // Help Desk form state (used by Helper, Admin & Owner)
  const [helpTargetUser, setHelpTargetUser] = useState('');
  const [helpGrantKind, setHelpGrantKind] = useState<'coins' | 'gardenGold'>('coins');
  const [helpGrantAmount, setHelpGrantAmount] = useState('500');
  const [helpTipTarget, setHelpTipTarget] = useState('');
  const [helpTipInput, setHelpTipInput] = useState('');

  const [showOwnerCreds, setShowOwnerCreds] = useState(false);
  const [credCurrentPassword, setCredCurrentPassword] = useState('');
  const [credNewUsername, setCredNewUsername] = useState('');
  const [credNewPassword, setCredNewPassword] = useState('');
  const [credConfirmPassword, setCredConfirmPassword] = useState('');
  const [credSaving, setCredSaving] = useState(false);

  const [adminTab, setAdminTab] = useState<'commands' | 'games' | 'help' | 'users' | 'abuse'>(
    initialTab ?? (isPureHelper ? 'help' : 'commands')
  );
  const [abuseScope, setAbuseScope] = useState<'room' | 'global'>(() =>
    activeGameSlug ? 'room' : 'global'
  );
  const [abuseTargetGame, setAbuseTargetGame] = useState<MathGameSlug>(
    () => activeGameSlug ?? MATH_GAME_CATALOG[0].slug
  );
  const [abuseSong, setAbuseSong] = useState<AdminSongId>('all');
  const [abuseMutation, setAbuseMutation] = useState<string>('ahmad');
  const [abuseTraits, setAbuseTraits] = useState<string[]>(['ahmad', 'taco', 'crab']);
  const [abuseBusy, setAbuseBusy] = useState(false);

  useEffect(() => {
    if (open && initialTab) {
      setAdminTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (activeGameSlug) {
      setAbuseTargetGame(activeGameSlug);
    }
  }, [activeGameSlug]);

  const refreshServers = useCallback(async () => {
    setLoadingServers(true);
    const list = await fetchActiveServers();
    setActiveServers(list);
    setLoadingServers(false);
  }, []);

  const refreshOwnerUsers = useCallback(async () => {
    if (!isOwner) return;
    setLoadingOwnerUsers(true);
    const list = await fetchOwnerUsers();
    setOwnerUsers(list);
    setLoadingOwnerUsers(false);
  }, [isOwner]);

  const refreshStaffUsers = useCallback(async () => {
    if (!isStaff || isOwner) return;
    setLoadingStaffUsers(true);
    const list = await fetchStaffUsers();
    setStaffUsers(list);
    setLoadingStaffUsers(false);
  }, [isStaff, isOwner]);

  useEffect(() => {
    if (open) {
      setServerCodeInput(currentServerCode);
      void refreshServers();
      if (isOwner) {
        void refreshOwnerUsers();
        setCredNewUsername(getAuthenticatedUsername() || '');
      } else if (isStaff) {
        void refreshStaffUsers();
      }
      if (isStaff) {
        void fetchHelpRequests();
      }
    }
  }, [open, isOwner, isStaff, currentServerCode, refreshServers, refreshOwnerUsers, refreshStaffUsers]);

  const helpPlayerList = isOwner ? ownerUsers : staffUsers;
  const maxHelpGrant = isOwner ? 100_000_000 : isServerAdmin ? 25_000 : 5_000;

  const filteredItems = useMemo(() => {
    const q = itemFilter.trim().toLowerCase();
    if (!q) return AVATAR_SHOP_ITEMS;
    return AVATAR_SHOP_ITEMS.filter(
      (i) => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)
    );
  }, [itemFilter]);

  const filteredCommands = useMemo(() => {
    if (isPureHelper) return [];
    const q = commandSearch.trim().toLowerCase();
    return ALL_ADMIN_COMMANDS.filter((cmd) => {
      if (commandCategory !== 'all' && cmd.category !== commandCategory) {
        return false;
      }
      if (q) {
        return (
          cmd.name.toLowerCase().includes(q) ||
          cmd.syntax.toLowerCase().includes(q) ||
          cmd.desc.toLowerCase().includes(q) ||
          cmd.categoryLabel.toLowerCase().includes(q) ||
          Boolean(cmd.keywords?.some((kw) => kw.toLowerCase().includes(q)))
        );
      }
      return true;
    });
  }, [commandSearch, commandCategory, isPureHelper]);

  type CmdSuggestion =
    | {
        kind: 'command';
        id: string;
        cmd: CommandDoc;
        cmdHead: string;
        hasArgs: boolean;
        fillText: string;
        score: number;
      }
    | {
        kind: 'player';
        id: string;
        username: string;
        role: string;
        online: boolean;
        banned: boolean;
        fillText: string;
        score: number;
      }
    | {
        kind: 'item';
        id: string;
        itemName: string;
        fillText: string;
        score: number;
      };

  const cmdSuggestions = useMemo<CmdSuggestion[]>(() => {
    if (isPureHelper) return [];
    const trimmed = cmdInput.trimStart();
    if (!trimmed) return [];
    const stripped = trimmed.replace(/^[;:!/]+/, '');
    const hasWhitespace = /\s/.test(stripped);

    if (!hasWhitespace) {
      const q = stripped.toLowerCase();
      const visibleCmds = ALL_ADMIN_COMMANDS.filter((c) => !c.isOwner || isOwner);
      if (!q) {
        const featuredIds = [
          'owner-ban',
          'owner-setadmin',
          'owner-sethelper',
          'owner-sethattare',
          'god-mode',
          'speed-boost',
          'coins-grant'
        ];
        return visibleCmds
          .filter((c) => featuredIds.includes(c.id))
          .slice(0, 7)
          .map((c) => {
            const head = c.syntax.replace(/^;/, '').split(/\s+/)[0];
            const hasArgs = c.syntax.includes('<');
            return {
              kind: 'command' as const,
              id: c.id,
              cmd: c,
              cmdHead: `;${head}`,
              hasArgs,
              fillText: hasArgs ? `;${head} ` : c.syntax,
              score: 100
            };
          });
      }

      const scored: CmdSuggestion[] = [];
      for (const c of visibleCmds) {
        const head = c.syntax.replace(/^;/, '').split(/\s+/)[0];
        const headLower = head.toLowerCase();
        const nameLower = c.name.toLowerCase();
        const syntaxLower = c.syntax.toLowerCase();
        const descLower = c.desc.toLowerCase();
        const kwList = c.keywords ?? [];
        let score = 0;

        if (headLower.startsWith(q)) {
          score = 140 - headLower.length;
        } else if (kwList.some((k) => k.toLowerCase().startsWith(q))) {
          score = 110;
        } else if (headLower.includes(q) || syntaxLower.includes(q)) {
          score = 80;
        } else if (nameLower.includes(q)) {
          score = 65;
        } else if (kwList.some((k) => k.toLowerCase().includes(q)) || descLower.includes(q)) {
          score = 40;
        }

        if (score > 0) {
          const hasArgs = c.syntax.includes('<');
          scored.push({
            kind: 'command',
            id: c.id,
            cmd: c,
            cmdHead: `;${head}`,
            hasArgs,
            fillText: hasArgs ? `;${head} ` : c.syntax,
            score
          });
        }
      }
      return scored.sort((a, b) => b.score - a.score).slice(0, 7);
    }

    const firstSpace = stripped.search(/\s+/);
    const cmdWord = stripped.slice(0, firstSpace).toLowerCase();
    const argQuery = stripped.slice(firstSpace).trim().toLowerCase();

    const playerCmds = new Set([
      'setadmin',
      'admin',
      'unadmin',
      'sethelper',
      'helper',
      'hjälpare',
      'hjalpare',
      'unhelper',
      'sethattare',
      'hattare',
      'goliska',
      'golisk',
      'goliskahattare',
      'unhattare',
      'setplayer',
      'player',
      'demote',
      'ban',
      'banna',
      'unban',
      'avbanna',
      'kick',
      'sparka'
    ]);

    if (playerCmds.has(cmdWord)) {
      const scoredPlayers: CmdSuggestion[] = [];
      for (const u of helpPlayerList) {
        if (u.isOwner) continue;
        const uLower = u.username.toLowerCase();
        const uRole = u.role || (u.isAdmin ? 'admin' : u.isHelper ? 'helper' : 'player');
        let score = 0;
        if (!argQuery) score = 80;
        else if (uLower.startsWith(argQuery)) score = 120;
        else if (uLower.includes(argQuery)) score = 70;
        if (score === 0) continue;
        if (cmdWord === 'unban' || cmdWord === 'avbanna') {
          if (u.banned) score += 40;
        } else if (cmdWord === 'kick' || cmdWord === 'sparka') {
          if (u.online && !u.banned) score += 30;
        } else if (u.online) {
          score += 15;
        }
        scoredPlayers.push({
          kind: 'player',
          id: `player-${u.username}`,
          username: u.username,
          role: uRole,
          online: u.online,
          banned: u.banned,
          fillText: `;${cmdWord} ${u.username}`,
          score
        });
      }
      return scoredPlayers.sort((a, b) => b.score - a.score).slice(0, 7);
    }

    if (cmdWord === 'give') {
      return AVATAR_SHOP_ITEMS.filter(
        (it) => !argQuery || it.name.toLowerCase().includes(argQuery) || it.id.toLowerCase().includes(argQuery)
      )
        .slice(0, 7)
        .map((it) => ({
          kind: 'item' as const,
          id: `item-${it.id}`,
          itemName: it.name,
          fillText: `;give ${it.name}`,
          score: it.name.toLowerCase().startsWith(argQuery) ? 100 : 60
        }));
    }

    return [];
  }, [cmdInput, helpPlayerList, isOwner, isPureHelper]);

  useEffect(() => {
    setActiveSuggestionIdx(-1);
  }, [cmdInput]);

  const executeSingleCommand = (cmd: CommandDoc) => {
    if (isPureHelper) {
      setLog({ text: '🤝 Hjälpare har inga kommandon — använd Hjälp-centralen.', ok: false });
      return;
    }
    if (cmd.isOwner && !isOwner) {
      setLog({ text: '👑 Detta kommando kräver Ägar-inloggning.', ok: false });
      return;
    }
    if (cmd.directAction === 'toggle-allseeds') {
      const next = !ownerAllSeedsStock;
      setOwnerAllSeedsStock(next);
      setLog({
        text: next
          ? `👑 Ägar-Lager AKTIVERAT: Alla ${GARDEN_CROPS.length} frön i lager (9999 st)!`
          : 'Ägar-lager avstängt.',
        ok: true
      });
      return;
    }
    if (cmd.directAction === 'toggle-mutations') {
      const next = !ownerForceMutations;
      setOwnerForceMutations(next);
      setLog({
        text: next
          ? '👑 Ägar-Mutationer AKTIVERAT: 100% Kosmisk/Regnbågs-mutation tvingas nu i alla spel!'
          : 'Ägar-mutationer avstängt.',
        ok: true
      });
      return;
    }
    if (cmd.directAction === 'toggle-god') {
      const next = !godMode;
      setAdminGodMode(next);
      setLog({ text: next ? '🛡️ God Mode AKTIVERAD!' : 'God Mode avstängd.', ok: true });
      return;
    }
    if (cmd.directAction === 'toggle-speed') {
      const next = !speedBoost;
      setAdminSpeedBoost(next);
      setLog({ text: next ? '⚡ Superfart AKTIVERAD!' : 'Superfart avstängd.', ok: true });
      return;
    }
    if (cmd.directAction === 'toggle-nomath') {
      const next = !noMathMode;
      setAdminNoMathMode(next);
      setLog({
        text: next ? '🚫 Multiplikation BORTTAGEN! Spela helt fritt!' : 'Multiplikation aktiverad igen.',
        ok: true
      });
      return;
    }
    if (cmd.directAction === 'grant-coins') {
      const amt = cmd.defaultArg ?? 100000;
      addCoins(amt);
      if (gameExecutor) gameExecutor('game-money', amt);
      void saveProgressNow();
      setLog({ text: `Gav +${amt.toLocaleString('sv-SE')} mynt!`, ok: true });
      return;
    }
    if (cmd.directAction === 'set-coins-max') {
      setCoins(999999999);
      void saveProgressNow();
      setLog({ text: 'Satte mynt till 999 999 999!', ok: true });
      return;
    }
    if (cmd.directAction === 'unlock-all-clothes') {
      const all = unlockAllAvatarItems();
      setLog({
        text: `Låste upp ALLA ${all.length} kläder, hattar, ansikten och prylar!`,
        ok: true
      });
      return;
    }
    if (cmd.directAction === 'live-solve') {
      runLiveGameCmd('solve');
      return;
    }
    if (cmd.directAction === 'live-score') {
      runLiveGameCmd('score', cmd.defaultArg ?? 5000);
      return;
    }
    if (cmd.directAction === 'live-heal') {
      runLiveGameCmd('heal', cmd.defaultArg ?? 20);
      return;
    }
    if (cmd.directAction === 'live-win') {
      runLiveGameCmd('win');
      return;
    }
    if (cmd.directAction === 'garden-gold') {
      handleGardenGlobalCheat('gold');
      return;
    }
    if (cmd.directAction === 'garden-all') {
      handleGardenGlobalCheat('all');
      return;
    }
    if (cmd.directAction === 'garden-grow') {
      runLiveGameCmd('garden-grow');
      return;
    }
    if (cmd.directAction === 'garden-ahmadcrops') {
      runLiveGameCmd('ahmadcrops');
      return;
    }
    if (cmd.directAction === 'steal-cash') {
      runLiveGameCmd('steal-cash', 500000);
      return;
    }
    if (cmd.directAction === 'owner-ahmad-snap') {
      void runOwnerAbuse({
        eventId: 'ahmad-snap',
        label: '🫰 THE AHMAD SNAP · ALLA EVENT AKTIVA!',
        song: 'all',
        mutation: 'ahmad',
        traits: ['ahmad', 'taco', 'crab'],
        snapActivated: true,
        enableGodSpeed: true
      });
      return;
    }
    if (cmd.directAction === 'owner-taco-rain') {
      void runOwnerAbuse({
        eventId: 'taco-rain',
        label: "🌮 IT'S RAINING TACOS!",
        song: 'tacos',
        mutation: 'taco',
        traits: ['taco']
      });
      return;
    }
    if (cmd.directAction === 'owner-crab-raid') {
      void runOwnerAbuse({
        eventId: 'crab-raid',
        label: '🦀 CRAB RAID INVASION!',
        song: 'crab',
        mutation: 'crabbed',
        traits: ['crab']
      });
      return;
    }
    if (cmd.directAction === 'owner-blizzard') {
      void runOwnerAbuse({
        eventId: 'winter-blizzard',
        label: '❄️ WINTER BLIZZARD!',
        song: 'disco',
        mutation: 'winter',
        traits: ['winter']
      });
      return;
    }
    if (cmd.directAction === 'tsunami-max') {
      runLiveGameCmd('tsunami-max');
      return;
    }
    if (cmd.directAction === 'tsunami-brainrots') {
      runLiveGameCmd('tsunami-brainrots');
      return;
    }
    if (cmd.directAction === 'tsunami-freeze') {
      runLiveGameCmd('tsunami-freeze');
      return;
    }
    if (cmd.directAction === 'blocky-max') {
      runLiveGameCmd('blocky-max');
      return;
    }
    if (cmd.directAction === 'mage-max') {
      runLiveGameCmd('mage-max');
      return;
    }
    if (cmd.directAction === 'highway-turbo') {
      runLiveGameCmd('highway-turbo');
      return;
    }
    if (cmd.directAction === 'runner-board') {
      runLiveGameCmd('runner-board');
      return;
    }
    if (cmd.directAction === 'breaker-op') {
      runLiveGameCmd('breaker-op');
      return;
    }
    if (cmd.directAction === 'pacman-power') {
      runLiveGameCmd('pacman-power');
      return;
    }
    if (cmd.directAction === 'fishing-whale') {
      runLiveGameCmd('fishing-whale');
      return;
    }
    if (cmd.directAction === 'grant-all-online') {
      void (async () => {
        const res = await ownerGrantCoins({ allOnline: true, coins: 100000 });
        if (res.ok) {
          setLog({
            text: `👑 Gav +100 000 mynt till alla ${res.count ?? 1} spelare online!`,
            ok: true
          });
          void refreshOwnerUsers();
        } else {
          setLog({ text: res.error || 'Ingen online just nu.', ok: false });
        }
      })();
      return;
    }
    if (cmd.directAction === 'owner-abuse-special') {
      const target = activeGameSlug ?? abuseTargetGame;
      void runOwnerAbuse({
        eventId: 'game-special',
        label: '👑 Ägar Super-Abuse!',
        scopeOverride: activeGameSlug ? 'room' : 'global',
        targetSlugOverride: activeGameSlug ? target : 'global'
      });
      return;
    }
    // Fallback: paste into cmd input
    setCmdInput(cmd.syntax);
    setLog({ text: `Fyllde i "${cmd.syntax}" i kommandofältet.`, ok: true });
  };

  if (!open) return null;

  const notify = (text: string, ok = true) => setLog({ text, ok });

  const runOwnerAbuse = async (opts: {
    eventId: AdminAbuseEventId;
    label: string;
    scopeOverride?: 'room' | 'global';
    targetSlugOverride?: string;
    durationSec?: number;
    enableGodSpeed?: boolean;
    song?: AdminSongId;
    mutation?: string;
    traits?: string[];
    snapActivated?: boolean;
  }) => {
    if (!isOwner) {
      notify('👑 Endast Ägaren kan starta Admin Abuse!', false);
      return;
    }
    setAbuseBusy(true);
    const chosenScope = opts.scopeOverride ?? abuseScope;
    const chosenGame = opts.targetSlugOverride ?? (chosenScope === 'global' ? 'global' : abuseTargetGame);
    const shortGame = chosenGame === 'global' ? undefined : `abuse-${chosenGame.replace('-3x3', '')}`;
    if (opts.enableGodSpeed) {
      setAdminGodMode(true);
      setAdminSpeedBoost(true);
    }
    const chosenSong = opts.song ?? abuseSong;
    const chosenMutation = opts.mutation ?? abuseMutation;
    const chosenTraits = opts.traits ?? abuseTraits;
    const resolvedSong: AdminSongId =
      chosenSong && chosenSong !== 'none'
        ? chosenSong
        : opts.eventId === 'taco-rain'
          ? 'tacos'
          : opts.eventId === 'crab-raid'
            ? 'crab'
            : opts.eventId === 'ahmad-snap'
              ? 'all'
              : opts.eventId === 'disco-party'
                ? 'disco'
                : 'none';
    const isSnap = Boolean(opts.snapActivated || opts.eventId === 'ahmad-snap');
    const durationSec = opts.durationSec ?? 25;

    // Synchronously unlock Web Audio inside click handler & ignite disco lights immediately
    unlockAdminAudio();
    if (isSnap) playSnapSound(false);
    if (resolvedSong !== 'none') startAdminSong(resolvedSong, false);
    const nowMs = Date.now();
    emitLocalOwnerAbuse({
      id: `local-${nowMs}`,
      eventId: opts.eventId,
      label: opts.label,
      scope: chosenScope,
      targetSlug: chosenGame,
      serverCode: currentServerCode,
      gameCmd: shortGame,
      song: resolvedSong,
      mutation: chosenMutation,
      traits: chosenTraits,
      snapActivated: isSnap,
      durationSec,
      fromUsername: getAuthenticatedUsername() || 'Ägaren',
      createdAt: nowMs,
      expiresAt: nowMs + durationSec * 1000
    });

    const res = await triggerOwnerAdminAbuse({
      eventId: opts.eventId,
      label: opts.label,
      scope: chosenScope,
      targetSlug: chosenGame,
      serverCode: currentServerCode,
      gameCmd: shortGame,
      song: resolvedSong,
      mutation: chosenMutation,
      traits: chosenTraits,
      snapActivated: isSnap,
      durationSec
    });
    setAbuseBusy(false);
    if (res.ok) {
      if (activeGameSlug && gameExecutor && (chosenScope === 'global' || activeGameSlug === chosenGame)) {
        gameExecutor(opts.eventId === 'ahmad-snap' ? 'ahmad-snap' : shortGame || `abuse-${activeGameSlug.replace('-3x3', '')}`);
      }
      notify(
        `👑 ADMIN ABUSE STARTAT: "${opts.label}" · Skickat live till ${
          res.recipients ?? 1
        } anslutna spelare (${chosenScope === 'global' ? 'Hela servern' : chosenGame})!`
      );
    } else {
      notify(res.error || 'Kunde inte starta Admin Abuse.', false);
    }
  };

  const runLiveGameCmd = (cmd: string, arg?: number) => {
    if (!gameExecutor) {
      notify('Starta ett spel (tryck "Spela nu!") för att köra detta live i spelet!', false);
      return;
    }
    const res = gameExecutor(cmd, arg);
    notify(res.text, res.ok);
  };

  const handleUnlockAllClothes = () => {
    const all = unlockAllAvatarItems();
    notify(`Låste upp ALLA ${all.length} kläder, hattar, ansikten, hudfärger och prylar i Butiken!`);
  };

  const handleGrantSelectedItem = () => {
    const granted = grantAvatarItem(selectedItemId);
    if (granted) {
      notify(`Gav och utrustade "${granted.name}" direkt på din 3D-avatar!`);
    }
  };

  const handleGardenGlobalCheat = (kind: 'gold' | 'all') => {
    if (gameExecutor && activeGameSlug === 'garden-3x3') {
      const res = gameExecutor(kind === 'gold' ? 'garden-gold' : 'garden-all', 1e12);
      void saveProgressNow();
      notify(res.text, res.ok);
      return;
    }
    const cur = loadGardenSave();
    if (kind === 'gold') {
      persistGardenSave({ ...cur, gold: cur.gold + 1e12 });
      void saveProgressNow();
      notify('Gav +1T Trädgårdsguld till din gård!');
    } else {
      persistGardenSave({
        ...cur,
        gold: cur.gold + 1e12,
        seeds: GARDEN_CROPS.map((_, idx) => (cur.seeds[idx] ?? 0) + 50),
        pets: ['chicken', 'dog', 'cow', 'bee', 'rabbit', 'fox', 'dragon', 'unicorn', 'phoenix', 'quantumcat', 'cosmicturtle'],
        upgrades: {
          boots: true,
          pond: true,
          can: true,
          sprinkler: true,
          totem: true,
          duplicator: true,
          greenhouse: true,
          fertilizer: true,
          quantumcan: true,
          infinitycore: true
        }
      });
      void saveProgressNow();
      notify(`Maxade hela Trädgården (+1T guld, +50 av alla ${GARDEN_CROPS.length} frön, 11 djur & 10 uppgraderingar)!`);
    }
  };

  const runTextCommandString = (rawInput: string) => {
    if (isPureHelper) {
      notify('🤝 Hjälpare har inga kommandon — använd Hjälp-centralen.', false);
      setCmdInput('');
      return;
    }
    const raw = rawInput.trim();
    if (!raw) return;
    const clean = raw.replace(/^[;:!/]+/, '').trim();
    const parts = clean.split(/\s+/);
    const cmd = (parts[0] ?? '').toLowerCase();
    const arg1 = parts[1] ? Number(parts[1]) : undefined;
    const origRestText = clean.slice(parts[0]?.length ?? 0).trim();
    const restText = origRestText.toLowerCase();

    const applyOwnerRoleToggle = (
      targetRole: 'admin' | 'helper' | 'goliska_hattare' | 'player',
      roleLabel: string
    ) => {
      if (!isOwner) {
        notify('👑 Endast Ägaren kan ändra roller.', false);
        return;
      }
      const targetArg = parts[1]?.trim();
      if (!targetArg) {
        notify(`Skriv ett spelarnamn: ;${cmd} <namn>`, false);
        return;
      }
      const modeArg = parts[2]?.trim().toLowerCase();
      void (async () => {
        const usersList = ownerUsers.length > 0 ? ownerUsers : await fetchOwnerUsers();
        const found = usersList.find((u) => u.username.toLowerCase() === targetArg.toLowerCase());
        const targetName = found?.username ?? targetArg;
        if (found?.isOwner) {
          notify('👑 Ägarens roll kan inte ändras.', false);
          return;
        }
        const curRole =
          found?.role || (found?.isOwner ? 'owner' : found?.isAdmin ? 'admin' : found?.isHelper ? 'helper' : 'player');
        let nextRole: 'admin' | 'helper' | 'goliska_hattare' | 'player' = targetRole;
        if (targetRole !== 'player') {
          if (modeArg === 'off' || modeArg === 'av' || modeArg === 'remove' || modeArg === 'tabort') {
            nextRole = 'player';
          } else if (modeArg === 'on' || modeArg === 'på') {
            nextRole = targetRole;
          } else {
            nextRole = curRole === targetRole ? 'player' : targetRole;
          }
        }
        const res = await ownerSetRole(targetName, nextRole);
        if (res.ok) {
          if (nextRole === 'player') {
            notify(
              targetRole === 'player'
                ? `👤 Satte roll för ${targetName} till Spelare.`
                : `👤 Tog bort ${roleLabel} från ${targetName}!`
            );
          } else {
            notify(`✅ Gjorde ${targetName} till ${roleLabel}!`);
          }
          void refreshOwnerUsers();
        } else {
          notify(res.error || 'Kunde inte ändra roll.', false);
        }
      })();
    };

    if (
      cmd === 'coins' ||
      cmd === 'money' ||
      cmd === 'mynt' ||
      cmd === 'pengar' ||
      cmd === 'cash' ||
      cmd === 'addcoins' ||
      cmd === 'earn'
    ) {
      const amt = Number.isFinite(arg1) ? Math.floor(arg1 as number) : 100000;
      addCoins(amt);
      let extra = '';
      if (gameExecutor) {
        const sub = gameExecutor('game-money', amt);
        if (sub && sub.ok) {
          extra = ` · ${sub.text}`;
        }
      }
      void saveProgressNow();
      notify(`Gav +${amt.toLocaleString('sv-SE')} avatar-mynt!${extra}`);
    } else if (cmd === 'setcoins') {
      const amt = Number.isFinite(arg1) ? Math.floor(arg1 as number) : 999999;
      setCoins(amt);
      void saveProgressNow();
      notify(`Satte dina mynt till ${amt.toLocaleString('sv-SE')}!`);
    } else if (cmd === 'god' || cmd === 'godmode') {
      const next = restText === 'off' ? false : restText === 'on' ? true : !godMode;
      setAdminGodMode(next);
      notify(next ? '🛡️ God Mode AKTIVERAD (Odödlig i alla spel)!' : 'God Mode avstängd.');
    } else if (cmd === 'speed' || cmd === 'fast') {
      const next = restText === 'off' ? false : restText === 'on' ? true : !speedBoost;
      setAdminSpeedBoost(next);
      notify(next ? '⚡ Superfart AKTIVERAD!' : 'Superfart avstängd.');
    } else if (cmd === 'nomath' || cmd === 'ingenmatte' || cmd === 'skipmath') {
      const next = restText === 'off' ? false : restText === 'on' ? true : !noMathMode;
      setAdminNoMathMode(next);
      notify(next ? '🚫 Multiplikation BORTTAGEN! Alla spel & menyer går rakt igenom!' : 'Multiplikation aktiverad igen.');
    } else if (cmd === 'unlock' || cmd === 'clothes' || cmd === 'shop' || cmd === 'allitems') {
      handleUnlockAllClothes();
    } else if (cmd === 'give' && restText) {
      const found = AVATAR_SHOP_ITEMS.find(
        (i) => i.name.toLowerCase().includes(restText) || i.id.toLowerCase().includes(restText)
      );
      if (found) {
        grantAvatarItem(found.id);
        notify(`Gav och utrustade "${found.name}"!`);
      } else if (restText === 'all') {
        handleUnlockAllClothes();
      } else {
        notify(`Hittade inget plagg som matchade "${restText}".`, false);
      }
    } else if (cmd === 'setadmin' || cmd === 'admin' || cmd === 'unadmin') {
      applyOwnerRoleToggle(cmd === 'unadmin' ? 'player' : 'admin', '🛡️ Admin');
    } else if (cmd === 'sethelper' || cmd === 'helper' || cmd === 'hjälpare' || cmd === 'hjalpare' || cmd === 'unhelper') {
      applyOwnerRoleToggle(cmd === 'unhelper' ? 'player' : 'helper', '🤝 Hjälpare');
    } else if (
      cmd === 'sethattare' ||
      cmd === 'hattare' ||
      cmd === 'goliska' ||
      cmd === 'golisk' ||
      cmd === 'goliskahattare' ||
      cmd === 'unhattare'
    ) {
      applyOwnerRoleToggle(cmd === 'unhattare' ? 'player' : 'goliska_hattare', '🎩 Goliska Hattare');
    } else if (cmd === 'setplayer' || cmd === 'player' || cmd === 'demote') {
      applyOwnerRoleToggle('player', '👤 Spelare');
    } else if (cmd === 'ban' || cmd === 'banna') {
      if (!isOwner) {
        notify('👑 Endast Ägaren kan stänga av spelare.', false);
      } else if (!parts[1]) {
        notify('Skriv ett spelarnamn: ;ban <namn> [anledning]', false);
      } else {
        const targetArg = parts[1];
        const reason = parts.slice(2).join(' ').trim() || banReasonInput.trim() || 'Avstängd av ägaren.';
        void (async () => {
          const res = await ownerBanUser(targetArg, true, reason);
          if (res.ok) {
            notify(`🚫 Bannade ${targetArg}!`);
            void refreshOwnerUsers();
          } else {
            notify(res.error || 'Kunde inte banna spelaren.', false);
          }
        })();
      }
    } else if (cmd === 'unban' || cmd === 'avbanna') {
      if (!isOwner) {
        notify('👑 Endast Ägaren kan avbanna spelare.', false);
      } else if (!parts[1]) {
        notify('Skriv ett spelarnamn: ;unban <namn>', false);
      } else {
        const targetArg = parts[1];
        void (async () => {
          const res = await ownerBanUser(targetArg, false, '');
          if (res.ok) {
            notify(`✅ Avbannade ${targetArg}!`);
            void refreshOwnerUsers();
          } else {
            notify(res.error || 'Kunde inte avbanna spelaren.', false);
          }
        })();
      }
    } else if (cmd === 'kick' || cmd === 'sparka') {
      if (!isOwner && !isServerAdmin) {
        notify('Endast Ägare eller Admin kan sparka spelare.', false);
      } else if (!parts[1]) {
        notify('Skriv ett spelarnamn: ;kick <namn>', false);
      } else {
        const targetArg = parts[1];
        const reason =
          parts.slice(2).join(' ').trim() ||
          (isOwner ? banReasonInput.trim() : adminKickReason.trim()) ||
          'Utsparkad.';
        void (async () => {
          const res = isOwner
            ? await ownerKickUser(targetArg, reason)
            : await staffKickUser(targetArg, reason);
          if (res.ok) {
            notify(`🚪 Sparkade ${targetArg}!`);
            if (isOwner) void refreshOwnerUsers();
            else void refreshStaffUsers();
          } else {
            notify(res.error || 'Kunde inte sparka spelaren.', false);
          }
        })();
      }
    } else if (cmd === 'announce' || cmd === 'utrop') {
      if (!isOwner && !isServerAdmin) {
        notify('Endast Ägare eller Admin kan skicka utrop.', false);
      } else if (!origRestText) {
        notify('Skriv ett meddelande: ;announce <text>', false);
      } else {
        void (async () => {
          const res = isOwner
            ? await ownerAnnounce(origRestText, announceTargetGame)
            : await staffAnnounce(origRestText, announceTargetGame);
          if (res.ok) {
            const gameLabel =
              announceTargetGame === 'all'
                ? 'Alla spel'
                : MATH_GAME_CATALOG.find((g) => g.slug === announceTargetGame)?.title ?? announceTargetGame;
            notify(`📢 Skickade utrop (${gameLabel}): "${origRestText}"`);
          } else {
            notify(res.error || 'Kunde inte skicka utrop.', false);
          }
        })();
      }
    } else if (cmd === 'solve' || cmd === 'answer') {
      runLiveGameCmd('solve');
    } else if (cmd === 'score' || cmd === 'points' || cmd === 'poäng') {
      runLiveGameCmd('score', Number.isFinite(arg1) ? arg1 : 5000);
    } else if (cmd === 'heal' || cmd === 'lives' || cmd === 'liv') {
      runLiveGameCmd('heal', Number.isFinite(arg1) ? arg1 : 10);
    } else if (cmd === 'win') {
      runLiveGameCmd('win');
    } else if (cmd === 'garden' || cmd === 'gold' || cmd === 'grow') {
      if (restText === 'grow' || cmd === 'grow') runLiveGameCmd('garden-grow');
      else if (cmd === 'gold' && Number.isFinite(arg1)) {
        const amt = Math.floor(arg1 as number);
        addCoins(amt);
        if (gameExecutor) gameExecutor('game-money', amt);
        void saveProgressNow();
        notify(`Gav +${amt.toLocaleString('sv-SE')} guld/mynt!`);
      } else if (restText === 'gold' || cmd === 'gold') handleGardenGlobalCheat('gold');
      else handleGardenGlobalCheat('all');
    } else if (cmd === 'tsunami') {
      if (restText.includes('coin')) runLiveGameCmd('tsunami-coins', 10_000_000);
      else if (restText.includes('brainrot')) runLiveGameCmd('tsunami-brainrots');
      else if (restText.includes('freeze') || restText.includes('stop')) runLiveGameCmd('tsunami-freeze');
      else if (restText.includes('shield') || restText.includes('jetpack')) runLiveGameCmd('tsunami-shield');
      else runLiveGameCmd('tsunami-max');
    } else if (cmd === 'blocky') {
      runLiveGameCmd('blocky-max');
    } else if (cmd === 'mage') {
      runLiveGameCmd('mage-max');
    } else if (cmd === 'breaker') {
      runLiveGameCmd('breaker-op');
    } else if (cmd === 'pacman') {
      runLiveGameCmd('pacman-power');
    } else if (cmd === 'runner') {
      runLiveGameCmd('runner-board');
    } else if (cmd === 'highway') {
      runLiveGameCmd('highway-turbo');
    } else if (cmd === 'flappy') {
      runLiveGameCmd('flappy-shield');
    } else if (cmd === 'snake') {
      runLiveGameCmd('snake-mega');
    } else if (cmd === 'invaders') {
      runLiveGameCmd('invaders-nuke');
    } else if (cmd === 'blockdrop' || cmd === 'tetris') {
      runLiveGameCmd('blockdrop-clear');
    } else if (cmd === 'obby') {
      runLiveGameCmd('obby-skip');
    } else if (cmd === 'speedescape') {
      runLiveGameCmd('speedescape-max');
    } else if (cmd === 'eggs' || cmd === 'egg') {
      runLiveGameCmd('eggs-max');
    } else if (cmd === 'panda' || cmd === 'resort' || cmd === 'pandaresort') {
      runLiveGameCmd('panda-max');
    } else if (cmd === 'duck') {
      runLiveGameCmd('duck-keys');
    } else if (cmd === 'spoinky' || cmd === 'portal') {
      runLiveGameCmd('spoinky-warp');
    } else if (cmd === 'memory') {
      runLiveGameCmd('memory-reveal');
    } else if (cmd === 'fishing' || cmd === 'fiske') {
      runLiveGameCmd(restText.includes('rod') ? 'fishing-maxrod' : 'fishing-whale');
    } else if (cmd === 'tower' || cmd === 'torn') {
      runLiveGameCmd('tower-nuke');
    } else if (cmd === 'colorjump' || cmd === 'color') {
      runLiveGameCmd('colorjump-boost');
    } else if (cmd === 'allseeds' || cmd === 'seeds' || cmd === 'allafrön') {
      if (!isOwner) {
        notify('👑 Endast Ägaren kan göra alla frön i lager.', false);
      } else {
        const next = restText === 'off' ? false : restText === 'on' ? true : !ownerAllSeedsStock;
        setOwnerAllSeedsStock(next);
        notify(
          next
            ? `👑 Ägar-Lager AKTIVERAT: Alla ${GARDEN_CROPS.length} frön i lager (9999 st)!`
            : 'Ägar-lager avstängt.'
        );
      }
    } else if (cmd === 'mutations' || cmd === 'mutationer' || cmd === 'mutation') {
      if (!isOwner) {
        notify('👑 Endast Ägaren kan tvinga 100% mutationer.', false);
      } else {
        const next = restText === 'off' ? false : restText === 'on' ? true : !ownerForceMutations;
        setOwnerForceMutations(next);
        notify(
          next
            ? '👑 Ägar-Mutationer AKTIVERAT: 100% Kosmisk/Regnbågs-mutation i alla spel!'
            : 'Ägar-mutationer avstängt.'
        );
      }
    } else if (cmd === 'server' || cmd === 'rum' || cmd === 'kod') {
      if (origRestText) {
        const cleanCode = setServerCode(origRestText);
        setServerCodeInput(cleanCode);
        notify(`🌐 Bytte till serverkod: "${cleanCode}"! Du och dina kompisar på samma kod ser varandra.`);
      } else {
        notify(`Nuvarande serverkod är: ${currentServerCode}. Skriv t.ex. ;server KOMPISAR`);
      }
    } else if (cmd === 'grantall' || cmd === 'gealla') {
      if (!isOwner) {
        notify('👑 Endast Ägaren kan ge mynt till alla spelare.', false);
      } else {
        const amt = Number.isFinite(arg1) ? arg1! : 100000;
        void (async () => {
          const res = await ownerGrantCoins({ allOnline: true, coins: amt });
          if (res.ok) {
            notify(`👑 Gav +${amt.toLocaleString('sv-SE')} mynt till alla ${res.count ?? 1} spelare online!`);
            void refreshOwnerUsers();
          } else {
            notify(res.error || 'Ingen online.', false);
          }
        })();
      }
    } else if (cmd === 'ahmadcrops' || cmd === 'ahmadseed') {
      runLiveGameCmd('ahmadcrops');
    } else if (cmd === 'stealcash' || cmd === 'steal' || cmd === 'stealbrainrot') {
      runLiveGameCmd('steal-cash', Number.isFinite(arg1) ? arg1 : 500000);
    } else if (cmd === 'snap' || cmd === 'ahmadsnap') {
      void runOwnerAbuse({
        eventId: 'ahmad-snap',
        label: '🫰 THE AHMAD SNAP · ALLA EVENT AKTIVA!',
        song: 'all',
        mutation: 'ahmad',
        traits: ['ahmad', 'taco', 'crab'],
        snapActivated: true,
        enableGodSpeed: true
      });
    } else if (cmd === 'tacos' || cmd === 'tacorain') {
      void runOwnerAbuse({
        eventId: 'taco-rain',
        label: "🌮 IT'S RAINING TACOS!",
        song: 'tacos',
        mutation: 'taco',
        traits: ['taco']
      });
    } else if (cmd === 'crabs' || cmd === 'crabraid') {
      void runOwnerAbuse({
        eventId: 'crab-raid',
        label: '🦀 CRAB RAID INVASION!',
        song: 'crab',
        mutation: 'crabbed',
        traits: ['crab']
      });
    } else if (cmd === 'blizzard' || cmd === 'snow') {
      void runOwnerAbuse({
        eventId: 'winter-blizzard',
        label: '❄️ WINTER BLIZZARD!',
        song: 'disco',
        mutation: 'winter',
        traits: ['winter']
      });
    } else if (cmd === 'abuse' || cmd === 'adminabuse' || cmd === 'kaos') {
      if (!isOwner) {
        notify('👑 Endast Ägaren kan starta Admin Abuse.', false);
      } else {
        const evMap: Record<string, { eventId: AdminAbuseEventId; label: string; god?: boolean; song?: AdminSongId; mut?: string; snap?: boolean }> = {
          disco: { eventId: 'disco-party', label: '🪩 DISCO PARTY & 2× KAOS!', song: 'disco' },
          cosmic: { eventId: 'cosmic-rain', label: '🌌 KOSMISK REGNBÅGS-STORM!', song: 'phonk', mut: 'cosmic' },
          lucky: { eventId: 'lucky-shower', label: '🍀 GULD- & MYNTREGN!', song: 'disco', mut: 'gold' },
          chaos: { eventId: 'super-chaos', label: '⚡ ULTRA-FART & GOD MODE!', god: true, song: 'phonk' },
          tacos: { eventId: 'taco-rain', label: "🌮 IT'S RAINING TACOS!", song: 'tacos', mut: 'taco' },
          crab: { eventId: 'crab-raid', label: '🦀 CRAB RAID INVASION!', song: 'crab', mut: 'crabbed' },
          winter: { eventId: 'winter-blizzard', label: '❄️ WINTER BLIZZARD!', song: 'disco', mut: 'winter' },
          snap: { eventId: 'ahmad-snap', label: '🫰 THE AHMAD SNAP · ALLA EVENT AKTIVA!', god: true, song: 'all', mut: 'ahmad', snap: true }
        };
        const picked = evMap[restText] ?? {
          eventId: 'game-special' as AdminAbuseEventId,
          label: '👑 ÄGAR SUPER-ABUSE!'
        };
        void runOwnerAbuse({
          eventId: picked.eventId,
          label: picked.label,
          enableGodSpeed: Boolean(picked.god),
          song: picked.song,
          mutation: picked.mut,
          snapActivated: picked.snap
        });
      }
    } else if (cmd === 'help' || cmd === 'kommandon') {
      setShowAllCommands(true);
      notify(`Öppnade alla ${ALL_ADMIN_COMMANDS.length} kommandon i fönstret nedan!`);
    } else {
      notify(`Okänt kommando "${cmd}". Skriv ;help eller använd listan nedan!`, false);
    }
    setCmdInput('');
    setCmdFocused(false);
  };

  const applySuggestion = (sug: CmdSuggestion, autoRunIfReady = true) => {
    if (sug.kind === 'command') {
      if (sug.hasArgs) {
        setCmdInput(sug.fillText);
        setCmdFocused(true);
        requestAnimationFrame(() => cmdInputRef.current?.focus());
        return;
      }
      if (autoRunIfReady) {
        executeSingleCommand(sug.cmd);
        setCmdInput('');
        setCmdFocused(false);
      } else {
        setCmdInput(sug.fillText);
        setCmdFocused(true);
        requestAnimationFrame(() => cmdInputRef.current?.focus());
      }
      return;
    }
    if (autoRunIfReady) {
      runTextCommandString(sug.fillText);
    } else {
      setCmdInput(sug.fillText);
      setCmdFocused(true);
      requestAnimationFrame(() => cmdInputRef.current?.focus());
    }
  };

  const executeTextCommand = (e: React.FormEvent) => {
    e.preventDefault();
    runTextCommandString(cmdInput);
  };

  const openHelpCount = helpRequests.filter((r) => r.status === 'open').length;

  const renderHelpDesk = () => {
    const openHelpRequests = helpRequests.filter((r) => r.status === 'open');
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black text-[#6ee7b7] flex items-center gap-1.5">
            <HandHelping className="w-4 h-4 text-[#34d399]" />
            <span>🤝 Hjälp-centralen ({openHelpRequests.length} väntar)</span>
          </span>
          <button
            type="button"
            onClick={() => {
              void fetchHelpRequests();
              if (isOwner) void refreshOwnerUsers();
              else void refreshStaffUsers();
            }}
            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Uppdatera</span>
          </button>
        </div>

        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
          {openHelpRequests.length === 0 ? (
            <div className="rounded-xl bg-[#1e293b] border border-white/10 px-3 py-3 text-xs font-bold text-[#a7f3d0] text-center">
              Inga öppna hjälpförfrågningar just nu!
            </div>
          ) : (
            openHelpRequests.map((req) => {
              const parsed = req.slug ? parseRoomSlug(req.slug) : { baseSlug: '', serverCode: '' };
              const matchedGame = parsed.baseSlug
                ? MATH_GAME_CATALOG.find((g) => g.slug === parsed.baseSlug)
                : undefined;
              const targetCode = req.serverCode || parsed.serverCode;
              return (
                <div
                  key={req.id}
                  className="rounded-xl bg-[#1e293b] border border-[#34d399]/35 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-black text-white">🙋 {req.fromUsername}</span>
                      {targetCode && (
                        <span className="px-1.5 py-0.5 rounded bg-[#0284c7]/30 border border-[#38bdf8]/40 text-[#7dd3fc] text-[10px] font-black">
                          {targetCode}
                        </span>
                      )}
                      {matchedGame && (
                        <span className="px-1.5 py-0.5 rounded bg-[#10b981]/20 text-[#6ee7b7] text-[10px] font-bold">
                          {matchedGame.title}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#d1fae5] font-semibold">&ldquo;{req.message}&rdquo;</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 shrink-0">
                    {targetCode && (
                      <button
                        type="button"
                        onClick={() => {
                          const applied = setServerCode(targetCode);
                          setServerCodeInput(applied);
                          if (matchedGame && onJoinGame) {
                            onJoinGame(matchedGame);
                            onClose();
                          } else {
                            notify(`🌐 Gick med i server "${applied}"!`);
                          }
                        }}
                        className="px-2 py-1 rounded-lg bg-[#38bdf8] hover:bg-[#0284c7] text-[#0f172a] hover:text-white text-[10px] font-black cursor-pointer"
                      >
                        🎮 Gå med
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await staffHelpGrant({
                          username: req.fromUsername,
                          kind: 'coins',
                          amount: 500
                        });
                        if (res.ok) notify(`🎁 Skickade +500 mynt till ${req.fromUsername}!`);
                        else notify(res.error || 'Kunde inte skicka.', false);
                      }}
                      className="px-2 py-1 rounded-lg bg-[#eab308] hover:bg-[#ca8a04] text-[#0f172a] text-[10px] font-black cursor-pointer"
                    >
                      +500🪙
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHelpTipTarget(req.fromUsername);
                        setHelpTargetUser(req.fromUsername);
                      }}
                      className="px-2 py-1 rounded-lg bg-[#8b5cf6] hover:bg-[#7c3aed] text-white text-[10px] font-black cursor-pointer"
                    >
                      Svara
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await resolveHelpRequest(req.id);
                        if (res.ok) notify(`✅ Markerade ${req.fromUsername} som hjälpt!`);
                        else notify(res.error || 'Fel.', false);
                      }}
                      className="px-2 py-1 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-[10px] font-black cursor-pointer"
                    >
                      Klar
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="rounded-xl bg-[#1e293b] border border-[#10b981]/35 p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-black text-[#a7f3d0]">
            <span className="flex items-center gap-1">
              <MessageSquareHeart className="w-3.5 h-3.5 text-[#34d399]" />
              <span>Skicka hjälp &amp; tips</span>
            </span>
            <span className="text-[10px] text-[#94a3b8]">Max: {maxHelpGrant.toLocaleString('sv-SE')}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-1.5">
            <select
              value={helpTargetUser}
              onChange={(e) => setHelpTargetUser(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white"
            >
              <option value="">Välj spelare...</option>
              {helpPlayerList
                .filter((u) => !u.banned)
                .map((u) => (
                  <option key={u.username} value={u.username}>
                    {u.username} {u.online ? '🟢' : '⚪'}
                  </option>
                ))}
            </select>
            <select
              value={helpGrantKind}
              onChange={(e) => setHelpGrantKind(e.target.value as 'coins' | 'gardenGold')}
              className="px-2.5 py-1.5 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white"
            >
              <option value="coins">Avatar-mynt 🪙</option>
              <option value="gardenGold">Trädgårdsguld 🌾</option>
            </select>
            <input
              type="number"
              min={1}
              max={maxHelpGrant}
              value={helpGrantAmount}
              onChange={(e) => setHelpGrantAmount(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white"
            />
            <button
              type="button"
              onClick={async () => {
                if (!helpTargetUser) {
                  notify('Välj en spelare först.', false);
                  return;
                }
                const amt = Math.min(maxHelpGrant, Math.max(1, Math.floor(Number(helpGrantAmount) || 0)));
                const res = await staffHelpGrant({
                  username: helpTargetUser,
                  kind: helpGrantKind,
                  amount: amt
                });
                if (res.ok) notify(`🤝 Skickade ${amt.toLocaleString('sv-SE')} till ${helpTargetUser}!`);
                else notify(res.error || 'Fel.', false);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#10b981] hover:bg-[#059669] text-[#052e16] text-xs font-black cursor-pointer"
            >
              Skicka gåva
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <select
              value={helpTipTarget}
              onChange={(e) => setHelpTipTarget(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white"
            >
              <option value="">Till ALLA</option>
              {helpPlayerList
                .filter((u) => u.online && !u.banned)
                .map((u) => (
                  <option key={u.username} value={u.username}>
                    Till: {u.username}
                  </option>
                ))}
            </select>
            <input
              type="text"
              value={helpTipInput}
              onChange={(e) => setHelpTipInput(e.target.value)}
              placeholder="Skriv hjälptips..."
              className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-semibold text-white placeholder:text-[#64748b]"
            />
            <button
              type="button"
              onClick={async () => {
                if (!helpTipInput.trim()) return;
                const res = await staffHelpTip({
                  message: helpTipInput.trim(),
                  targetUsername: helpTipTarget || undefined
                });
                if (res.ok) {
                  notify(helpTipTarget ? `💬 Skickade tips till ${helpTipTarget}!` : '💬 Skickade hjälptips!');
                  setHelpTipInput('');
                } else {
                  notify(res.error || 'Fel.', false);
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-[#38bdf8] hover:bg-[#0284c7] text-[#0f172a] hover:text-white text-xs font-black cursor-pointer"
            >
              Skicka Tips
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Personalpanel"
      className="fixed inset-0 z-[70] bg-[#0f172a]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div
        className={`w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-[#0f172a] border-2 text-white shadow-2xl overflow-hidden ${
          isOwner
            ? 'border-[#facc15]'
            : isServerAdmin
            ? 'border-[#38bdf8]'
            : isPureHelper
            ? 'border-[#10b981]'
            : 'border-[#facc15]'
        }`}
      >
        {/* Clean Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#0b1222] shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shadow ${
                isPureHelper
                  ? 'bg-[#10b981] text-[#052e16]'
                  : isServerAdmin
                  ? 'bg-[#38bdf8] text-[#0f172a]'
                  : 'bg-[#facc15] text-[#0f172a]'
              }`}
            >
              {isPureHelper ? (
                <HandHelping className="w-4 h-4" />
              ) : isServerAdmin ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <Crown className="w-4 h-4" />
              )}
            </div>
            <h2 className="text-sm sm:text-base font-black tracking-tight text-white">
              {isOwner
                ? '👑 ÄGAR-PANEL'
                : isServerAdmin
                ? '🛡️ ADMIN-PANEL'
                : isPureHelper
                ? '🤝 HJÄLPARE-PANEL'
                : 'ADMIN'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-[#fef9c3]/15 border border-[#facc15]/40 text-[#fef08a] text-xs font-black tabular-nums">
              🪙 {coins.toLocaleString('sv-SE')}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Stäng"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Role-specific Tab Bar */}
        <div className="flex flex-wrap gap-1 px-4 py-2 bg-[#0b1222]/80 border-b border-white/10 shrink-0">
          {(
            [
              ...(!isPureHelper ? [{ id: 'commands' as const, label: '⚡ Kommandon' }] : []),
              { id: 'games' as const, label: '🌍 Spel & Server' },
              { id: 'help' as const, label: openHelpCount > 0 ? `🤝 Hjälp-Inkorg (${openHelpCount})` : '🤝 Hjälp-Inkorg' },
              ...((isOwner || isServerAdmin) ? [{ id: 'users' as const, label: '👥 Spelare & Roller' }] : []),
              ...(isOwner ? [{ id: 'abuse' as const, label: '👑 Admin Abuse' }] : [])
            ] as Array<{ id: typeof adminTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAdminTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer transition-colors ${
                adminTab === t.id
                  ? isOwner && t.id === 'abuse'
                    ? 'bg-[#d946ef] text-white'
                    : 'bg-[#38bdf8] text-[#0f172a]'
                  : 'bg-white/5 hover:bg-white/15 text-[#cbd5e1]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {log && (
            <div
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border ${
                log.ok
                  ? 'bg-[#14532d]/60 border-[#4ade80]/60 text-[#bbf7d0]'
                  : 'bg-[#7f1d1d]/60 border-[#f87171]/60 text-[#fecaca]'
              }`}
            >
              {log.text}
            </div>
          )}

          {/* PURE HELPER VIEW: ZERO COMMANDS — ONLY HELP DESK + SERVER JOIN */}
          {isPureHelper && (
            <>
              <div className="rounded-xl bg-[#1e293b] border border-[#38bdf8]/40 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-black text-[#7dd3fc]">
                  <span>🌐 Byt Serverkod ({currentServerCode})</span>
                  <button
                    type="button"
                    onClick={() => void refreshServers()}
                    className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white text-[10px] font-bold cursor-pointer"
                  >
                    Uppdatera
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={serverCodeInput}
                    onChange={(e) => setServerCodeInput(e.target.value.toUpperCase())}
                    placeholder="Serverkod..."
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-black text-white uppercase"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const applied = setServerCode(serverCodeInput);
                      setServerCodeInput(applied);
                      notify(`🌐 Bytte till server "${applied}"!`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#38bdf8] text-[#0f172a] text-xs font-black cursor-pointer"
                  >
                    Gå med
                  </button>
                </div>
                {activeServers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {activeServers.map((srv) => (
                      <button
                        key={srv.fullSlug}
                        type="button"
                        onClick={() => {
                          const applied = setServerCode(srv.serverCode);
                          setServerCodeInput(applied);
                          notify(`🌐 Gick med i "${applied}"!`);
                        }}
                        className="px-2 py-0.5 rounded bg-[#0f172a] border border-white/15 hover:border-[#38bdf8] text-[10px] font-bold text-[#7dd3fc] cursor-pointer"
                      >
                        {srv.serverCode} ({srv.playerCount}/{srv.maxSlots})
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {renderHelpDesk()}
            </>
          )}

          {/* TAB 1: COMMANDS & POWERS */}
          {!isPureHelper && adminTab === 'commands' && hasFullCheats && (
            <div className="space-y-3.5">
              <form onSubmit={executeTextCommand} className="flex flex-wrap sm:flex-nowrap gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Terminal className="w-4 h-4 text-[#facc15] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={cmdInputRef}
                    type="text"
                    value={cmdInput}
                    onFocus={() => setCmdFocused(true)}
                    onBlur={() => setTimeout(() => setCmdFocused(false), 140)}
                    onChange={(e) => {
                      setCmdInput(e.target.value);
                      setCmdFocused(true);
                    }}
                    onKeyDown={(e) => {
                      if (!cmdSuggestions.length) return;
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setCmdFocused(true);
                        setActiveSuggestionIdx((i) => (i + 1) % cmdSuggestions.length);
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setCmdFocused(true);
                        setActiveSuggestionIdx((i) => (i <= 0 ? cmdSuggestions.length - 1 : i - 1));
                      } else if (e.key === 'Escape') {
                        setCmdFocused(false);
                        setActiveSuggestionIdx(-1);
                      } else if (e.key === 'Tab') {
                        const target = cmdSuggestions[activeSuggestionIdx >= 0 ? activeSuggestionIdx : 0];
                        if (target) {
                          e.preventDefault();
                          applySuggestion(target, false);
                        }
                      } else if (e.key === 'Enter' && activeSuggestionIdx >= 0) {
                        const target = cmdSuggestions[activeSuggestionIdx];
                        if (target) {
                          e.preventDefault();
                          applySuggestion(target, true);
                        }
                      }
                    }}
                    placeholder=";ban, ;sethelper, ;sethattare, ;god, ;speed..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#1e293b] border border-white/15 focus:border-[#facc15] text-xs font-bold text-white placeholder:text-[#64748b] focus:outline-none"
                    autoComplete="off"
                  />

                  {cmdFocused && cmdSuggestions.length > 0 && (
                    <div
                      role="listbox"
                      aria-label="Kommandoförslag"
                      className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl bg-[#0b1222] border border-[#38bdf8]/50 shadow-2xl overflow-hidden"
                    >
                      <div className="px-3 py-1 bg-[#020617] border-b border-white/10 flex items-center justify-between text-[10px] font-bold text-[#94a3b8]">
                        <span>Förslag</span>
                        <span>↑↓ välj · Tab fyll i · Enter kör</span>
                      </div>
                      <div className="max-h-60 overflow-y-auto divide-y divide-white/5">
                        {cmdSuggestions.map((sug, idx) => {
                          const active = idx === activeSuggestionIdx;
                          if (sug.kind === 'command') {
                            return (
                              <div
                                key={sug.id}
                                role="option"
                                aria-selected={active}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => applySuggestion(sug, !sug.hasArgs)}
                                className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer transition-colors ${
                                  active ? 'bg-[#1e293b] text-white' : 'hover:bg-[#1e293b]/70 text-[#e2e8f0]'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <Search className="w-3.5 h-3.5 text-[#94a3b8] shrink-0" />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <code className="text-xs font-black text-[#facc15] font-mono">
                                        {sug.cmd.syntax}
                                      </code>
                                      <span className="text-xs font-bold text-white truncate">
                                        {sug.cmd.name}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    applySuggestion(sug, false);
                                  }}
                                  className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold text-[#cbd5e1] shrink-0 cursor-pointer"
                                >
                                  {sug.hasArgs ? 'Fyll i' : 'Kör'}
                                </button>
                              </div>
                            );
                          }

                          if (sug.kind === 'player') {
                            return (
                              <div
                                key={sug.id}
                                role="option"
                                aria-selected={active}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => applySuggestion(sug, false)}
                                className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer transition-colors ${
                                  active ? 'bg-[#1e293b] text-white' : 'hover:bg-[#1e293b]/70 text-[#e2e8f0]'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${
                                      sug.banned ? 'bg-[#ef4444]' : sug.online ? 'bg-[#22c55e]' : 'bg-[#64748b]'
                                    }`}
                                  />
                                  <code className="text-xs font-black text-[#7dd3fc] font-mono truncate">
                                    {sug.fillText}
                                  </code>
                                  {sug.role === 'admin' && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#38bdf8]/20 text-[#7dd3fc] text-[10px] font-black">
                                      🛡️ ADMIN
                                    </span>
                                  )}
                                  {sug.role === 'helper' && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#10b981]/20 text-[#6ee7b7] text-[10px] font-black">
                                      🤝 HJÄLP
                                    </span>
                                  )}
                                  {sug.role === 'goliska_hattare' && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#a855f7]/25 text-[#e9d5ff] text-[10px] font-black">
                                      🎩 HATTARE
                                    </span>
                                  )}
                                  {sug.banned && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#dc2626] text-white text-[10px] font-black">
                                      BANNAD
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    applySuggestion(sug, true);
                                  }}
                                  className="px-2 py-0.5 rounded bg-[#facc15] hover:bg-[#eab308] text-[#0f172a] text-[10px] font-black shrink-0 cursor-pointer"
                                >
                                  Kör
                                </button>
                              </div>
                            );
                          }

                          return (
                            <div
                              key={sug.id}
                              role="option"
                              aria-selected={active}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => applySuggestion(sug, true)}
                              className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer transition-colors ${
                                active ? 'bg-[#1e293b] text-white' : 'hover:bg-[#1e293b]/70 text-[#e2e8f0]'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Search className="w-3.5 h-3.5 text-[#94a3b8] shrink-0" />
                                <code className="text-xs font-black text-[#e9d5ff] font-mono truncate">
                                  {sug.fillText}
                                </code>
                              </div>
                              <span className="text-[10px] font-bold text-[#a855f7]">Utrusta</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#facc15] hover:bg-[#eab308] text-[#0f172a] font-black text-xs cursor-pointer"
                >
                  Kör
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllCommands((v) => !v)}
                  className={`px-3 py-2 rounded-xl font-black text-xs cursor-pointer inline-flex items-center gap-1 border ${
                    showAllCommands
                      ? 'bg-[#38bdf8] text-[#0f172a] border-[#7dd3fc]'
                      : 'bg-[#1e293b] text-[#fef08a] border-white/15'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{showAllCommands ? 'Dölj lista' : `Lista (${ALL_ADMIN_COMMANDS.length})`}</span>
                </button>
              </form>

              {showAllCommands && (
                <div className="rounded-xl bg-[#020617]/90 border border-[#38bdf8]/40 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['all', 'Alla'],
                          ['owner', '👑 Ägare'],
                          ['powers', '🛡️ Krafter'],
                          ['economy', '🪙 Mynt'],
                          ['games', '🌍 Världar']
                        ] as const
                      ).map(([catId, label]) => (
                        <button
                          key={catId}
                          type="button"
                          onClick={() => setCommandCategory(catId)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-black cursor-pointer ${
                            commandCategory === catId
                              ? 'bg-[#38bdf8] text-[#0f172a]'
                              : 'bg-white/10 text-[#cbd5e1]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={commandSearch}
                      onChange={(e) => setCommandSearch(e.target.value)}
                      placeholder="Sök..."
                      className="w-36 px-2.5 py-1 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white"
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                    {filteredCommands.map((cmd) => (
                      <div
                        key={cmd.id}
                        className="rounded-lg px-2.5 py-1.5 bg-[#0f172a] border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-black text-white truncate">{cmd.name}</span>
                          <code className="px-1.5 py-0.5 rounded bg-black/50 text-[#facc15] text-[10px] font-mono">
                            {cmd.syntax}
                          </code>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setCmdInput(cmd.syntax);
                              setCopiedCmd(cmd.id);
                              setTimeout(() => setCopiedCmd(null), 1200);
                            }}
                            className="p-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                            title="Fyll i"
                          >
                            {copiedCmd === cmd.id ? <Check className="w-3 h-3 text-[#4ade80]" /> : <Copy className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(cmd.isOwner && !isOwner)}
                            onClick={() => executeSingleCommand(cmd)}
                            className="px-2 py-1 rounded bg-[#22c55e] hover:bg-[#16a34a] disabled:bg-[#334155] text-[#052e16] text-[10px] font-black cursor-pointer"
                          >
                            Kör
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Power Toggles */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !godMode;
                    setAdminGodMode(next);
                    notify(next ? '🛡️ God Mode AKTIVERAD!' : 'God Mode avstängd.');
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-black border cursor-pointer flex items-center justify-center gap-1.5 ${
                    godMode
                      ? 'bg-[#22c55e] text-[#052e16] border-[#86efac]'
                      : 'bg-[#1e293b] text-white border-white/15 hover:border-[#38bdf8]'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>God Mode: {godMode ? 'PÅ' : 'AV'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !speedBoost;
                    setAdminSpeedBoost(next);
                    notify(next ? '⚡ Superfart AKTIVERAD!' : 'Superfart avstängd.');
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-black border cursor-pointer flex items-center justify-center gap-1.5 ${
                    speedBoost
                      ? 'bg-[#06b6d4] text-[#083344] border-[#67e8f9]'
                      : 'bg-[#1e293b] text-white border-white/15 hover:border-[#38bdf8]'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Superfart: {speedBoost ? 'PÅ' : 'AV'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !noMathMode;
                    setAdminNoMathMode(next);
                    notify(next ? '🚫 Multiplikation BORTTAGEN!' : 'Multiplikation aktiv.');
                  }}
                  className={`col-span-2 sm:col-span-1 px-3 py-2 rounded-xl text-xs font-black border cursor-pointer flex items-center justify-center gap-1.5 ${
                    noMathMode
                      ? 'bg-[#f59e0b] text-[#0f172a] border-[#fde047]'
                      : 'bg-[#1e293b] text-[#fde047] border-[#f59e0b]/50'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Ingen matte: {noMathMode ? 'PÅ' : 'AV'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => runLiveGameCmd('solve')}
                  className="px-3 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Lös frågan</span>
                </button>
                <button
                  type="button"
                  onClick={() => runLiveGameCmd('score', 5000)}
                  className="px-3 py-2 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>+5 000p</span>
                </button>
                <button
                  type="button"
                  onClick={() => runLiveGameCmd('heal', 20)}
                  className="px-3 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Heart className="w-3.5 h-3.5" />
                  <span>20 Liv</span>
                </button>
              </div>

              {/* Coins & Wardrobe */}
              <div className="rounded-xl bg-[#1e293b]/90 border border-white/10 p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-black text-[#fef08a]">
                  <span className="flex items-center gap-1.5">
                    <Coins className="w-4 h-4" />
                    <span>Mynt &amp; Kläder ({owned.length}/{AVATAR_SHOP_ITEMS.length})</span>
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[1000, 100000, 10000000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        addCoins(amt);
                        let extra = '';
                        if (gameExecutor) {
                          const sub = gameExecutor('game-money', amt);
                          if (sub?.ok) extra = ` · ${sub.text}`;
                        }
                        void saveProgressNow();
                        notify(`Gav +${amt.toLocaleString('sv-SE')} mynt!${extra}`);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#eab308] hover:bg-[#ca8a04] text-[#0f172a] font-black text-xs cursor-pointer"
                    >
                      +{formatBigNumber(amt)}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setCoins(999999999);
                      if (gameExecutor) gameExecutor('game-money', 10_000_000);
                      void saveProgressNow();
                      notify('Satte mynt till 999 999 999!');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#f59e0b] text-[#0f172a] font-black text-xs cursor-pointer"
                  >
                    ♾️ 999M
                  </button>
                  <button
                    type="button"
                    onClick={handleUnlockAllClothes}
                    className="px-2.5 py-1.5 rounded-lg bg-[#22c55e] text-[#052e16] font-black text-xs cursor-pointer"
                  >
                    👕 Lås upp allt
                  </button>
                  <button
                    type="button"
                    onClick={() => runLiveGameCmd('win')}
                    className="px-2.5 py-1.5 rounded-lg bg-[#a855f7] text-white font-black text-xs cursor-pointer"
                  >
                    👑 Instant Vinst
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
                  <input
                    type="number"
                    value={customCoinsInput}
                    onChange={(e) => setCustomCoinsInput(e.target.value)}
                    className="w-28 px-2 py-1 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const n = Number(customCoinsInput);
                      if (Number.isFinite(n) && n > 0) {
                        addCoins(n);
                        let extra = '';
                        if (gameExecutor) {
                          const sub = gameExecutor('game-money', Math.floor(n));
                          if (sub?.ok) extra = ` · ${sub.text}`;
                        }
                        void saveProgressNow();
                        notify(`Gav +${Math.floor(n).toLocaleString('sv-SE')} mynt!${extra}`);
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#38bdf8] text-[#0f172a] font-black text-xs cursor-pointer"
                  >
                    +Mynt
                  </button>
                  <input
                    type="text"
                    value={itemFilter}
                    onChange={(e) => setItemFilter(e.target.value)}
                    placeholder="Plagg..."
                    className="w-24 px-2 py-1 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white"
                  />
                  <select
                    value={selectedItemId}
                    onChange={(e) => setSelectedItemId(e.target.value)}
                    className="flex-1 min-w-[130px] px-2 py-1 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white"
                  >
                    {filteredItems.slice(0, 80).map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleGrantSelectedItem}
                    className="px-2.5 py-1 rounded-lg bg-[#a855f7] text-white font-black text-xs cursor-pointer inline-flex items-center gap-1"
                  >
                    <Shirt className="w-3 h-3" />
                    <span>Ta på</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: GAMES & SERVER */}
          {!isPureHelper && adminTab === 'games' && hasFullCheats && (
            <div className="space-y-3">
              <div className="rounded-xl bg-[#1e293b]/90 border border-[#38bdf8]/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-black text-[#7dd3fc]">
                  <span className="flex items-center gap-1.5">
                    <Network className="w-4 h-4" />
                    <span>Serverkod: {currentServerCode}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void refreshServers()}
                    className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingServers ? 'animate-spin' : ''}`} />
                    <span>Uppdatera</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <input
                    type="text"
                    value={serverCodeInput}
                    onChange={(e) => setServerCodeInput(e.target.value.toUpperCase())}
                    placeholder="Serverkod..."
                    className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-black text-white uppercase"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const applied = setServerCode(serverCodeInput);
                      setServerCodeInput(applied);
                      notify(`🌐 Bytte till "${applied}"!`);
                      void refreshServers();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#38bdf8] text-[#0f172a] text-xs font-black cursor-pointer"
                  >
                    Byt Server
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const applied = setServerCode(generateRandomServerCode());
                      setServerCodeInput(applied);
                      notify(`🎲 Ny kod: "${applied}"!`);
                      void refreshServers();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#8b5cf6] text-white text-xs font-black cursor-pointer"
                  >
                    🎲 Slumpa
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(getServerCode()).catch(() => {});
                      notify(`📋 Kopierade "${getServerCode()}"!`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-white/10 text-white text-xs font-bold cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                {activeServers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {activeServers.map((srv) => (
                      <button
                        key={srv.fullSlug}
                        type="button"
                        onClick={() => {
                          const applied = setServerCode(srv.serverCode);
                          setServerCodeInput(applied);
                          notify(`🌐 Ansluten till "${applied}"!`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#0f172a] border border-white/15 hover:border-[#38bdf8] text-[11px] font-bold text-[#7dd3fc] cursor-pointer"
                      >
                        {srv.serverCode} · {srv.baseSlug.replace('-3x3', '')} ({srv.playerCount}/{srv.maxSlots})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-[#1e293b]/90 border border-white/10 p-3 space-y-2.5">
                <div className="text-xs font-black text-[#4ade80]">
                  🌍 Spel-kommandon {activeGameTitle ? `(${activeGameTitle})` : ''}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleGardenGlobalCheat('gold')}
                    className="px-3 py-1.5 rounded-lg bg-[#65a30d] hover:bg-[#4d7c0f] text-white text-xs font-black cursor-pointer"
                  >
                    🌾 +1T Guld
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGardenGlobalCheat('all')}
                    className="px-3 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-black cursor-pointer"
                  >
                    🌱 Maxa Trädgård
                  </button>
                  {activeGameSlug === 'garden-3x3' && (
                    <>
                      <button
                        type="button"
                        onClick={() => runLiveGameCmd('garden-grow')}
                        className="px-3 py-1.5 rounded-lg bg-[#eab308] text-[#0f172a] text-xs font-black cursor-pointer"
                      >
                        🌈 Mogna Alla
                      </button>
                      <button
                        type="button"
                        onClick={() => runLiveGameCmd('ahmadcrops')}
                        className="px-3 py-1.5 rounded-lg bg-[#f43f5e] text-white text-xs font-black cursor-pointer"
                      >
                        🍎 +10 Ahmad-Grödor
                      </button>
                    </>
                  )}
                  {activeGameSlug === 'steal-brainrot-3x3' && (
                    <>
                      <button
                        type="button"
                        onClick={() => runLiveGameCmd('steal-cash', 500000)}
                        className="px-3 py-1.5 rounded-lg bg-[#16a34a] text-white text-xs font-black cursor-pointer"
                      >
                        💸 +500K $
                      </button>
                      <button
                        type="button"
                        onClick={() => runLiveGameCmd('ahmad-snap')}
                        className="px-3 py-1.5 rounded-lg bg-[#d946ef] text-white text-xs font-black cursor-pointer"
                      >
                        🧠 Ahmad Brainrots
                      </button>
                    </>
                  )}
                  {activeGameSlug === 'tsunami-3x3' && (
                    <>
                      <button type="button" onClick={() => runLiveGameCmd('tsunami-coins', 10_000_000)} className="px-3 py-1.5 rounded-lg bg-[#0284c7] text-white text-xs font-black cursor-pointer">🌊 +10M Mynt</button>
                      <button type="button" onClick={() => runLiveGameCmd('tsunami-max')} className="px-3 py-1.5 rounded-lg bg-[#06b6d4] text-[#083344] text-xs font-black cursor-pointer">⚡ Maxa Bas</button>
                      <button type="button" onClick={() => runLiveGameCmd('tsunami-shield')} className="px-3 py-1.5 rounded-lg bg-[#1d4ed8] text-white text-xs font-black cursor-pointer">🛡️ +10 Sköldar</button>
                      <button type="button" onClick={() => runLiveGameCmd('tsunami-brainrots')} className="px-3 py-1.5 rounded-lg bg-[#a855f7] text-white text-xs font-black cursor-pointer">👾 Fyll Bas</button>
                      <button type="button" onClick={() => runLiveGameCmd('tsunami-freeze')} className="px-3 py-1.5 rounded-lg bg-[#334155] text-white text-xs font-black cursor-pointer">🧊 Stoppa Våg</button>
                    </>
                  )}
                  {activeGameSlug === 'blocky-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('blocky-max')} className="px-3 py-1.5 rounded-lg bg-[#0d9488] text-white text-xs font-black cursor-pointer">⛏️ Netherite + Djur</button>
                  )}
                  {activeGameSlug === 'mage-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('mage-max')} className="px-3 py-1.5 rounded-lg bg-[#7c3aed] text-white text-xs font-black cursor-pointer">🧙 Maxa Magi</button>
                  )}
                  {activeGameSlug === 'breaker-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('breaker-op')} className="px-3 py-1.5 rounded-lg bg-[#ef4444] text-white text-xs font-black cursor-pointer">🔴 Laser + Multiboll</button>
                  )}
                  {activeGameSlug === 'pacman-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('pacman-power')} className="px-3 py-1.5 rounded-lg bg-[#2563eb] text-white text-xs font-black cursor-pointer">👻 Power-mode</button>
                  )}
                  {activeGameSlug === 'runner-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('runner-board')} className="px-3 py-1.5 rounded-lg bg-[#06b6d4] text-[#083344] text-xs font-black cursor-pointer">🛹 Hoverboard</button>
                  )}
                  {activeGameSlug === 'highway-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('highway-turbo')} className="px-3 py-1.5 rounded-lg bg-[#0284c7] text-white text-xs font-black cursor-pointer">🏎️ Turbo 200</button>
                  )}
                  {activeGameSlug === 'flappy-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('flappy-shield')} className="px-3 py-1.5 rounded-lg bg-[#16a34a] text-white text-xs font-black cursor-pointer">🛡️ Sköld</button>
                  )}
                  {activeGameSlug === 'snake-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('snake-mega')} className="px-3 py-1.5 rounded-lg bg-[#06b6d4] text-[#083344] text-xs font-black cursor-pointer">🐍 Mega-Orm</button>
                  )}
                  {activeGameSlug === 'invaders-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('invaders-nuke')} className="px-3 py-1.5 rounded-lg bg-[#4f46e5] text-white text-xs font-black cursor-pointer">🛸 Spräng Aliens</button>
                  )}
                  {activeGameSlug === 'blockdrop-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('blockdrop-clear')} className="px-3 py-1.5 rounded-lg bg-[#1d4ed8] text-white text-xs font-black cursor-pointer">🧱 Rad-bomb</button>
                  )}
                  {activeGameSlug === 'obby-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('obby-skip')} className="px-3 py-1.5 rounded-lg bg-[#ec4899] text-white text-xs font-black cursor-pointer">🧗 Nästa Checkpoint</button>
                  )}
                  {activeGameSlug === 'speedescape-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('speedescape-max')} className="px-3 py-1.5 rounded-lg bg-[#06b6d4] text-[#083344] text-xs font-black cursor-pointer">⚡ Fart Lv 25</button>
                  )}
                  {activeGameSlug === 'eggs-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('eggs-max')} className="px-3 py-1.5 rounded-lg bg-[#f59e0b] text-[#0f172a] text-xs font-black cursor-pointer">🥚 Maxa Ägg</button>
                  )}
                  {activeGameSlug === 'pandaresort-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('panda-max')} className="px-3 py-1.5 rounded-lg bg-[#10b981] text-[#052e16] text-xs font-black cursor-pointer">🐼 Maxa Resort</button>
                  )}
                  {activeGameSlug === 'duck-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('duck-keys')} className="px-3 py-1.5 rounded-lg bg-[#eab308] text-[#0f172a] text-xs font-black cursor-pointer">🔑 Alla Nycklar</button>
                  )}
                  {activeGameSlug === 'spoinky-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('spoinky-warp')} className="px-3 py-1.5 rounded-lg bg-[#8b5cf6] text-white text-xs font-black cursor-pointer">🌀 Warp</button>
                  )}
                  {activeGameSlug === 'memory-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('memory-reveal')} className="px-3 py-1.5 rounded-lg bg-[#6366f1] text-white text-xs font-black cursor-pointer">🃏 Lös Par</button>
                  )}
                  {activeGameSlug === 'fishing-3x3' && (
                    <>
                      <button type="button" onClick={() => runLiveGameCmd('fishing-whale')} className="px-3 py-1.5 rounded-lg bg-[#0284c7] text-white text-xs font-black cursor-pointer">🐳 Kosmisk Val</button>
                      <button type="button" onClick={() => runLiveGameCmd('fishing-maxrod')} className="px-3 py-1.5 rounded-lg bg-[#f59e0b] text-[#0f172a] text-xs font-black cursor-pointer">🎣 Spö Lv 5</button>
                    </>
                  )}
                  {activeGameSlug === 'tower-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('tower-nuke')} className="px-3 py-1.5 rounded-lg bg-[#dc2626] text-white text-xs font-black cursor-pointer">💣 Tornado-Nuke</button>
                  )}
                  {activeGameSlug === 'colorjump-3x3' && (
                    <button type="button" onClick={() => runLiveGameCmd('colorjump-boost')} className="px-3 py-1.5 rounded-lg bg-[#14b8a6] text-[#052e16] text-xs font-black cursor-pointer">🌈 Skyhopp</button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: HELP DESK */}
          {!isPureHelper && adminTab === 'help' && renderHelpDesk()}

          {/* TAB 4: USERS & ROLES (OWNER OR ADMIN) */}
          {!isPureHelper && adminTab === 'users' && isOwner && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-[#fef08a] flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-[#facc15]" />
                  <span>Spelare, Roller &amp; Moderering</span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowOwnerCreds((v) => !v)}
                    className="px-2.5 py-1 rounded-lg bg-[#1e293b] border border-[#facc15]/40 text-[#fef08a] text-[11px] font-black cursor-pointer inline-flex items-center gap-1"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>{showOwnerCreds ? 'Dölj Inlogg' : '🔑 Inloggning'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void refreshOwnerUsers()}
                    className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingOwnerUsers ? 'animate-spin' : ''}`} />
                    <span>Uppdatera</span>
                  </button>
                </div>
              </div>

              {showOwnerCreds && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!credCurrentPassword) {
                      notify('Skriv nuvarande lösenord.', false);
                      return;
                    }
                    if (credNewPassword && credNewPassword !== credConfirmPassword) {
                      notify('Lösenorden matchar inte.', false);
                      return;
                    }
                    if (credNewPassword && credNewPassword.length < 6) {
                      notify('Minst 6 tecken.', false);
                      return;
                    }
                    setCredSaving(true);
                    const res = await updateOwnerCredentials({
                      currentPassword: credCurrentPassword,
                      newUsername: credNewUsername,
                      newPassword: credNewPassword
                    });
                    setCredSaving(false);
                    if (res.ok) {
                      setCredCurrentPassword('');
                      setCredNewPassword('');
                      setCredConfirmPassword('');
                      if (res.username) setCredNewUsername(res.username);
                      setShowOwnerCreds(false);
                      notify(`🔑 Uppdaterat! Inloggad som "${res.username || credNewUsername.trim()}".`);
                      void refreshOwnerUsers();
                    } else {
                      notify(res.error || 'Kunde inte spara.', false);
                    }
                  }}
                  className="rounded-xl bg-[#1e293b] border border-[#facc15]/50 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2"
                >
                  <input
                    type="password"
                    value={credCurrentPassword}
                    onChange={(e) => setCredCurrentPassword(e.target.value)}
                    placeholder="Nuvarande lösenord *"
                    className="px-2.5 py-1.5 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white"
                  />
                  <input
                    type="text"
                    value={credNewUsername}
                    onChange={(e) => setCredNewUsername(e.target.value)}
                    placeholder="Nytt användarnamn"
                    className="px-2.5 py-1.5 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white"
                  />
                  <input
                    type="password"
                    value={credNewPassword}
                    onChange={(e) => setCredNewPassword(e.target.value)}
                    placeholder="Nytt lösenord (valfritt)"
                    className="px-2.5 py-1.5 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="password"
                      value={credConfirmPassword}
                      onChange={(e) => setCredConfirmPassword(e.target.value)}
                      placeholder="Bekräfta lösenord"
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white"
                    />
                    <button
                      type="submit"
                      disabled={credSaving}
                      className="px-3 py-1.5 rounded-lg bg-[#eab308] text-[#0f172a] text-xs font-black cursor-pointer shrink-0"
                    >
                      Spara
                    </button>
                  </div>
                </form>
              )}

              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Välj mål för utrop"
                  value={announceTargetGame}
                  onChange={(e) => setAnnounceTargetGame(e.target.value as 'all' | MathGameSlug)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#1e293b] border border-[#facc15]/40 text-xs font-bold text-[#fef08a]"
                >
                  <option value="all">🌐 Alla spel / Hela sajten</option>
                  {MATH_GAME_CATALOG.map((g) => (
                    <option key={g.slug} value={g.slug}>
                      🎮 {g.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={announceInput}
                  onChange={(e) => setAnnounceInput(e.target.value)}
                  placeholder={
                    announceTargetGame === 'all'
                      ? 'Skicka globalt server-utrop...'
                      : `Utrop till ${MATH_GAME_CATALOG.find((g) => g.slug === announceTargetGame)?.title ?? announceTargetGame}...`
                  }
                  className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg bg-[#1e293b] border border-[#facc15]/40 text-xs font-bold text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await ownerAnnounce(announceInput, announceTargetGame);
                    if (res.ok) {
                      const targetTitle =
                        announceTargetGame === 'all'
                          ? 'Alla spel'
                          : MATH_GAME_CATALOG.find((g) => g.slug === announceTargetGame)?.title ?? announceTargetGame;
                      notify(`📢 Skickade (${targetTitle}): "${announceInput.trim()}"`);
                      setAnnounceInput('');
                    } else notify(res.error || 'Fel.', false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#facc15] text-[#0f172a] text-xs font-black cursor-pointer"
                >
                  Utrop
                </button>
                <input
                  type="text"
                  value={banReasonInput}
                  onChange={(e) => setBanReasonInput(e.target.value)}
                  placeholder="Anledning (ban/spark)..."
                  className="w-44 px-3 py-1.5 rounded-lg bg-[#1e293b] border border-white/15 text-xs font-semibold text-white"
                />
              </div>

              <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                {ownerUsers.length === 0 ? (
                  <div className="text-xs text-[#94a3b8] py-3 text-center">Inga konton hittades än.</div>
                ) : (
                  ownerUsers.map((u) => {
                    const uRole = u.role || (u.isOwner ? 'owner' : u.isAdmin ? 'admin' : u.isHelper ? 'helper' : 'player');
                    return (
                      <div
                        key={u.username}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 border text-xs ${
                          u.banned ? 'bg-[#450a0a]/60 border-[#ef4444]/50' : 'bg-[#1e293b] border-white/10'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              u.banned ? 'bg-[#ef4444]' : u.online ? 'bg-[#22c55e]' : 'bg-[#64748b]'
                            }`}
                          />
                          <span className="font-black text-white truncate">{u.username}</span>
                          {uRole === 'owner' && <span className="px-1.5 py-0.5 rounded bg-[#facc15] text-[#0f172a] text-[10px] font-black">👑 ÄGARE</span>}
                          {uRole === 'admin' && <span className="px-1.5 py-0.5 rounded bg-[#38bdf8]/20 text-[#7dd3fc] text-[10px] font-black">🛡️ ADMIN</span>}
                          {uRole === 'helper' && <span className="px-1.5 py-0.5 rounded bg-[#10b981]/20 text-[#6ee7b7] text-[10px] font-black">🤝 HJÄLP</span>}
                          {uRole === 'goliska_hattare' && <span className="px-1.5 py-0.5 rounded bg-[#a855f7]/25 text-[#e9d5ff] border border-[#c084fc]/40 text-[10px] font-black">🎩 HATTARE</span>}
                          {u.banned && <span className="px-1.5 py-0.5 rounded bg-[#dc2626] text-white text-[10px] font-black">BANNAD</span>}
                        </div>

                        {!u.isOwner && (
                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await ownerGrantCoins({ username: u.username, coins: 50000 });
                                if (res.ok) {
                                  notify(`Gav +50 000 mynt till ${u.username}!`);
                                  void refreshOwnerUsers();
                                } else notify(res.error || 'Fel.', false);
                              }}
                              className="px-2 py-1 rounded bg-[#15803d] text-white text-[10px] font-black cursor-pointer"
                            >
                              +50K
                            </button>

                            <div className="inline-flex rounded-lg overflow-hidden border border-white/15">
                              {(
                                [
                                  ['admin', '🛡️ Admin', 'bg-[#0284c7] text-white'],
                                  ['helper', '🤝 Hjälp', 'bg-[#10b981] text-[#052e16]'],
                                  ['goliska_hattare', '🎩 Hattare', 'bg-[#9333ea] text-white'],
                                  ['player', '👤 Spelare', 'bg-[#475569] text-white']
                                ] as const
                              ).map(([roleId, label, activeCls]) => {
                                const isActive = uRole === roleId;
                                const nextRole = isActive && roleId !== 'player' ? 'player' : roleId;
                                return (
                                  <button
                                    key={roleId}
                                    type="button"
                                    title={
                                      isActive && roleId !== 'player'
                                        ? `Klicka för att ta bort ${label}`
                                        : `Ge rollen ${label}`
                                    }
                                    onClick={async () => {
                                      const res = await ownerSetRole(u.username, nextRole);
                                      if (res.ok) {
                                        notify(
                                          nextRole === 'player' && isActive && roleId !== 'player'
                                            ? `👤 Tog bort ${label} från ${u.username}!`
                                            : `Satte roll för ${u.username} till ${label}!`
                                        );
                                        void refreshOwnerUsers();
                                      } else {
                                        notify(res.error || 'Fel.', false);
                                      }
                                    }}
                                    className={`px-2 py-1 text-[10px] font-black cursor-pointer border-l first:border-l-0 border-white/10 ${
                                      isActive ? activeCls : 'bg-[#0f172a] hover:bg-[#334155] text-[#94a3b8]'
                                    }`}
                                  >
                                    {label}
                                  </button>
                                );
                              })}
                            </div>

                            {u.online && !u.banned && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await ownerKickUser(u.username, banReasonInput.trim() || 'Utsparkad.');
                                  if (res.ok) {
                                    notify(`Sparkade ${u.username}.`);
                                    void refreshOwnerUsers();
                                  } else notify(res.error || 'Fel.', false);
                                }}
                                className="px-2 py-1 rounded bg-[#f97316] text-white text-[10px] font-black cursor-pointer inline-flex items-center gap-0.5"
                              >
                                <UserX className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await ownerBanUser(u.username, !u.banned, banReasonInput.trim() || 'Avstängd.');
                                if (res.ok) {
                                  notify(!u.banned ? `🚫 Bannade ${u.username}` : `✅ Avbannade ${u.username}`);
                                  void refreshOwnerUsers();
                                } else notify(res.error || 'Fel.', false);
                              }}
                              className={`px-2 py-1 rounded text-[10px] font-black cursor-pointer ${
                                u.banned ? 'bg-[#22c55e] text-[#052e16]' : 'bg-[#dc2626] text-white'
                              }`}
                            >
                              {u.banned ? 'Avbanna' : 'Banna'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {!isPureHelper && adminTab === 'users' && isServerAdmin && !isOwner && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-[#7dd3fc] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Spelare &amp; Utrop (Admin)</span>
                </span>
                <button
                  type="button"
                  onClick={() => void refreshStaffUsers()}
                  className="px-2 py-1 rounded-lg bg-white/10 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingStaffUsers ? 'animate-spin' : ''}`} />
                  <span>Uppdatera</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Välj mål för admin-utrop"
                  value={announceTargetGame}
                  onChange={(e) => setAnnounceTargetGame(e.target.value as 'all' | MathGameSlug)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#1e293b] border border-[#38bdf8]/40 text-xs font-bold text-[#7dd3fc]"
                >
                  <option value="all">🌐 Alla spel / Hela sajten</option>
                  {MATH_GAME_CATALOG.map((g) => (
                    <option key={g.slug} value={g.slug}>
                      🎮 {g.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={adminAnnounceInput}
                  onChange={(e) => setAdminAnnounceInput(e.target.value)}
                  placeholder={
                    announceTargetGame === 'all'
                      ? 'Admin-utrop till hela sajten...'
                      : `Admin-utrop i ${MATH_GAME_CATALOG.find((g) => g.slug === announceTargetGame)?.title ?? announceTargetGame}...`
                  }
                  className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg bg-[#1e293b] border border-[#38bdf8]/40 text-xs font-bold text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await staffAnnounce(adminAnnounceInput, announceTargetGame);
                    if (res.ok) {
                      const targetTitle =
                        announceTargetGame === 'all'
                          ? 'Alla spel'
                          : MATH_GAME_CATALOG.find((g) => g.slug === announceTargetGame)?.title ?? announceTargetGame;
                      notify(`🛡️ Skickade utrop (${targetTitle})!`);
                      setAdminAnnounceInput('');
                    } else notify(res.error || 'Fel.', false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#38bdf8] text-[#0f172a] text-xs font-black cursor-pointer"
                >
                  Utrop
                </button>
                <input
                  type="text"
                  value={adminKickReason}
                  onChange={(e) => setAdminKickReason(e.target.value)}
                  placeholder="Spark-anledning..."
                  className="w-40 px-3 py-1.5 rounded-lg bg-[#1e293b] border border-white/15 text-xs font-semibold text-white"
                />
              </div>
              <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                {staffUsers.map((u) => {
                  const uRole = u.role || (u.isOwner ? 'owner' : u.isAdmin ? 'admin' : u.isHelper ? 'helper' : 'player');
                  const canKick = u.online && !u.banned && uRole !== 'owner' && uRole !== 'admin';
                  return (
                    <div
                      key={u.username}
                      className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 bg-[#1e293b] border border-white/10 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2 h-2 rounded-full ${u.online ? 'bg-[#22c55e]' : 'bg-[#64748b]'}`} />
                        <span className="font-black text-white truncate">{u.username}</span>
                        {uRole === 'owner' && <span className="px-1.5 py-0.5 rounded bg-[#facc15] text-[#0f172a] text-[10px] font-black">👑 ÄGARE</span>}
                        {uRole === 'admin' && <span className="px-1.5 py-0.5 rounded bg-[#38bdf8]/20 text-[#7dd3fc] text-[10px] font-black">🛡️ ADMIN</span>}
                        {uRole === 'helper' && <span className="px-1.5 py-0.5 rounded bg-[#10b981]/20 text-[#6ee7b7] text-[10px] font-black">🤝 HJÄLP</span>}
                      </div>
                      {uRole !== 'owner' && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await staffHelpGrant({ username: u.username, kind: 'coins', amount: 5000 });
                              if (res.ok) notify(`Gav +5 000 till ${u.username}`);
                            }}
                            className="px-2 py-1 rounded bg-[#15803d] text-white text-[10px] font-black cursor-pointer"
                          >
                            +5K
                          </button>
                          {canKick && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await staffKickUser(u.username, adminKickReason.trim() || 'Utsparkad av Admin.');
                                if (res.ok) {
                                  notify(`Sparkade ${u.username}`);
                                  void refreshStaffUsers();
                                }
                              }}
                              className="px-2 py-1 rounded bg-[#f97316] text-white text-[10px] font-black cursor-pointer"
                            >
                              Sparka
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 5: OWNER ADMIN ABUSE */}
          {!isPureHelper && adminTab === 'abuse' && isOwner && (
            <div className="space-y-3">
              {/* HERO AHMAD SNAP BUTTON */}
              <button
                type="button"
                disabled={abuseBusy}
                onClick={() =>
                  void runOwnerAbuse({
                    eventId: 'ahmad-snap',
                    label: '🫰 THE AHMAD SNAP · ALLA EVENT AKTIVA!',
                    song: 'all',
                    mutation: 'ahmad',
                    traits: ['ahmad', 'taco', 'crab'],
                    snapActivated: true,
                    enableGodSpeed: true,
                    durationSec: 30
                  })
                }
                className="w-full px-4 py-3.5 rounded-xl bg-gradient-to-r from-[#facc15] via-[#ec4899] to-[#7c3aed] text-white text-sm font-black border-2 border-[#fef08a] shadow-lg hover:scale-[1.01] transition-transform cursor-pointer flex items-center justify-center gap-2"
              >
                <span className="text-lg">🫰</span>
                <span>THE AHMAD SNAP — KNÄPP &amp; AKTIVERA ALLA EVENT!</span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !ownerAllSeedsStock;
                    setOwnerAllSeedsStock(next);
                    notify(next ? `👑 Alla ${GARDEN_CROPS.length} Frön i Lager PÅ!` : 'Ägar-lager AV.');
                  }}
                  className={`px-3 py-2.5 rounded-xl text-xs font-black border cursor-pointer flex items-center justify-center gap-1.5 ${
                    ownerAllSeedsStock ? 'bg-[#22c55e] text-[#052e16] border-[#86efac]' : 'bg-[#1e293b] text-[#bbf7d0] border-[#22c55e]/40'
                  }`}
                >
                  <Sprout className="w-4 h-4" />
                  <span>{GARDEN_CROPS.length} Frön: {ownerAllSeedsStock ? 'PÅ' : 'AV'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !ownerForceMutations;
                    setOwnerForceMutations(next);
                    notify(next ? '👑 100% Kosmisk/Ahmad Mutation PÅ!' : 'Mutationer AV.');
                  }}
                  className={`px-3 py-2.5 rounded-xl text-xs font-black border cursor-pointer flex items-center justify-center gap-1.5 ${
                    ownerForceMutations ? 'bg-[#d946ef] text-white border-[#f0abfc]' : 'bg-[#1e293b] text-[#f0abfc] border-[#d946ef]/40'
                  }`}
                >
                  <Dna className="w-4 h-4" />
                  <span>100% Mutation: {ownerForceMutations ? 'PÅ' : 'AV'}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await ownerGrantCoins({ allOnline: true, coins: 100000 });
                    if (res.ok) notify(`👑 +100K till alla ${res.count ?? 1} online!`);
                    else notify(res.error || 'Ingen online.', false);
                  }}
                  className="px-3 py-2.5 rounded-xl bg-[#eab308] hover:bg-[#ca8a04] text-[#0f172a] text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Coins className="w-4 h-4" />
                  <span>+100K Alla Online</span>
                </button>
              </div>

              {/* Jukebox Music Selector */}
              <div className="rounded-xl bg-[#1e293b] border border-[#facc15]/30 p-2.5 space-y-1.5">
                <div className="text-[11px] font-black text-[#fef08a] flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-[#facc15]" />
                  <span>🎵 Admin Abuse Låtar (Jukebox):</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(ADMIN_SONG_LABELS) as AdminSongId[]).map((sid) => (
                    <button
                      key={sid}
                      type="button"
                      onClick={() => setAbuseSong(sid)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer border ${
                        abuseSong === sid
                          ? 'bg-[#facc15] text-[#0f172a] border-[#fef08a]'
                          : 'bg-[#0f172a] text-[#cbd5e1] border-white/10 hover:border-[#facc15]/50'
                      }`}
                    >
                      {ADMIN_SONG_LABELS[sid]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Special Mutations & Traits */}
              <div className="rounded-xl bg-[#1e293b] border border-[#c084fc]/35 p-2.5 space-y-2">
                <div className="text-[11px] font-black text-[#f0abfc]">
                  🧬 Special-Mutation &amp; Egenskaper (Traits):
                </div>
                <div className="flex flex-wrap gap-1">
                  {[
                    ['ahmad', '👑 Ahmad ×1000'],
                    ['taco', '🌮 Taco ×120'],
                    ['crabbed', '🦀 Crabbed ×150'],
                    ['winter', '❄️ Winter ×90'],
                    ['void', '🕳️ Void ×500'],
                    ['cosmic', '🌌 Kosmisk ×250'],
                    ['rainbow', '🌈 Regnbåge']
                  ].map(([mId, label]) => (
                    <button
                      key={mId}
                      type="button"
                      onClick={() => setAbuseMutation(mId)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer border ${
                        abuseMutation === mId
                          ? 'bg-[#d946ef] text-white border-[#f0abfc]'
                          : 'bg-[#0f172a] text-[#cbd5e1] border-white/10'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-white/10">
                  <span className="text-[10px] font-bold text-[#94a3b8] mr-1">Traits:</span>
                  {[
                    ['ahmad', '👑 Ahmad'],
                    ['taco', '🌮 Taco'],
                    ['crab', '🦀 Krabba'],
                    ['winter', '❄️ Vinter'],
                    ['galactic', '🌌 Galaktisk']
                  ].map(([tId, label]) => {
                    const active = abuseTraits.includes(tId);
                    return (
                      <button
                        key={tId}
                        type="button"
                        onClick={() =>
                          setAbuseTraits((prev) =>
                            prev.includes(tId) ? prev.filter((x) => x !== tId) : [...prev, tId]
                          )
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-black cursor-pointer border ${
                          active
                            ? 'bg-[#38bdf8] text-[#0f172a] border-[#bae6fd]'
                            : 'bg-[#0f172a] text-[#94a3b8] border-white/10'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl overflow-hidden border border-[#e879f9]/40 bg-[#1e293b]">
                  <button
                    type="button"
                    onClick={() => setAbuseScope('room')}
                    className={`px-3 py-1.5 text-xs font-black cursor-pointer inline-flex items-center gap-1 ${
                      abuseScope === 'room' ? 'bg-[#d946ef] text-white' : 'text-[#cbd5e1]'
                    }`}
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    <span>Valt spel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAbuseScope('global')}
                    className={`px-3 py-1.5 text-xs font-black cursor-pointer inline-flex items-center gap-1 border-l border-white/10 ${
                      abuseScope === 'global' ? 'bg-[#d946ef] text-white' : 'text-[#cbd5e1]'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Alla {MATH_GAME_CATALOG.length} spel</span>
                  </button>
                </div>
                {abuseScope === 'room' && (
                  <select
                    value={abuseTargetGame}
                    onChange={(e) => setAbuseTargetGame(e.target.value as MathGameSlug)}
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-xl bg-[#1e293b] border border-[#e879f9]/40 text-xs font-bold text-white"
                  >
                    {MATH_GAME_CATALOG.map((g) => (
                      <option key={g.slug} value={g.slug}>
                        {g.title} ({getGameMaxSlots(g.slug)}p)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={abuseBusy}
                  onClick={() =>
                    void runOwnerAbuse({
                      eventId: 'taco-rain',
                      label: "🌮 IT'S RAINING TACOS!",
                      song: abuseSong === 'none' ? 'tacos' : abuseSong,
                      mutation: abuseMutation || 'taco'
                    })
                  }
                  className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#ef4444] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>🌮</span>
                  <span>It&apos;s Raining Tacos!</span>
                </button>
                <button
                  type="button"
                  disabled={abuseBusy}
                  onClick={() =>
                    void runOwnerAbuse({
                      eventId: 'crab-raid',
                      label: '🦀 CRAB RAID INVASION!',
                      song: abuseSong === 'none' ? 'crab' : abuseSong,
                      mutation: abuseMutation || 'crabbed'
                    })
                  }
                  className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>🦀</span>
                  <span>Crab Raid!</span>
                </button>
                <button
                  type="button"
                  disabled={abuseBusy}
                  onClick={() =>
                    void runOwnerAbuse({
                      eventId: 'winter-blizzard',
                      label: '❄️ WINTER BLIZZARD!',
                      mutation: 'winter'
                    })
                  }
                  className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#0284c7] to-[#38bdf8] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Snowflake className="w-4 h-4" />
                  <span>❄️ Winter Blizzard</span>
                </button>
                <button
                  type="button"
                  disabled={abuseBusy}
                  onClick={() => void runOwnerAbuse({ eventId: 'disco-party', label: '🪩 DISCO PARTY & 2× KAOS!' })}
                  className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#ec4899] to-[#8b5cf6] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <PartyPopper className="w-4 h-4" />
                  <span>🪩 Disco Party</span>
                </button>
                <button
                  type="button"
                  disabled={abuseBusy}
                  onClick={() => void runOwnerAbuse({ eventId: 'cosmic-rain', label: '🌌 KOSMISK REGNBÅGS-STORM!' })}
                  className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#2563eb] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>🌌 Kosmisk Storm</span>
                </button>
                <button
                  type="button"
                  disabled={abuseBusy}
                  onClick={() => void runOwnerAbuse({ eventId: 'lucky-shower', label: '🍀 GULD-, MYNT- & LYCKOREGN!' })}
                  className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#eab308] to-[#f97316] text-[#0f172a] text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Coins className="w-4 h-4" />
                  <span>🍀 Lyckoregn</span>
                </button>
                <button
                  type="button"
                  disabled={abuseBusy}
                  onClick={() => void runOwnerAbuse({ eventId: 'super-chaos', label: '⚡ ULTRA-FART & GOD MODE!', enableGodSpeed: true })}
                  className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#06b6d4] to-[#10b981] text-[#052e16] text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-4 h-4" />
                  <span>⚡ Ultra Kaos</span>
                </button>
                <button
                  type="button"
                  disabled={abuseBusy}
                  onClick={() =>
                    void runOwnerAbuse({
                      eventId: 'game-special',
                      label:
                        abuseScope === 'global'
                          ? `👑 ALLA ${MATH_GAME_CATALOG.length} SPEL SUPER-ABUSE!`
                          : `👑 ${(MATH_GAME_CATALOG.find((g) => g.slug === abuseTargetGame)?.title ?? 'SPEL').toUpperCase()} SUPER-ABUSE!`
                    })
                  }
                  className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#facc15] via-[#f43f5e] to-[#a855f7] text-white text-xs font-black border border-[#fef08a] cursor-pointer flex items-center justify-center gap-2"
                >
                  <Crown className="w-4 h-4 text-[#fef08a]" />
                  <span>👑 Super-Abuse</span>
                </button>
              </div>
            </div>
          )}

          {!isOwner && !isServerAdmin && !isPureHelper && (
            <div className="flex justify-end pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setAdminUnlocked(false);
                  onClose();
                }}
                className="px-3 py-1.5 rounded-lg bg-[#334155] text-white text-xs font-bold cursor-pointer"
              >
                Lås &amp; Dölj
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
