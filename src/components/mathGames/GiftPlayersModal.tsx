import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Users,
  Gift,
  Coins,
  Shirt,
  Sprout,
  Gamepad2,
  RefreshCw,
  CheckCircle2,
  HandHelping,
  Network,
  Copy,
  Check,
  UserPlus
} from 'lucide-react';
import { AVATAR_SHOP_ITEMS, useMathEconomy } from './avatarStore';
import { MATH_GAME_CATALOG, type MathGameMeta, type MathGameSlug } from './mathQuestionEngine';
import {
  acknowledgeGifts,
  fetchActiveServers,
  fetchHelpRequests,
  fetchPlayersDirectory,
  generateRandomServerCode,
  getGameMaxSlots,
  getLocalGardenJson,
  parseRoomSlug,
  requestPlayerHelp,
  resolveHelpRequest,
  respondFriendRequest,
  sendFriendRequest,
  sendGiftTransaction,
  setServerCode,
  useAuthSession,
  useGiftAlerts,
  useHelpRequests,
  useOnlinePlayers,
  useServerCode,
  type ActiveServerInfo,
  type OnlinePlayerInfo
} from './multiplayerClient';

import { GARDEN_CROPS } from './ThreeMathGames';

const GARDEN_SEED_NAMES = GARDEN_CROPS.map((c) => c.name);

export default function GiftPlayersModal({
  open,
  onClose,
  onJoinGame,
  activeGameSlug
}: {
  open: boolean;
  onClose: () => void;
  onJoinGame?: (game: MathGameMeta) => void;
  activeGameSlug?: string | null;
}) {
  const { username } = useAuthSession();
  const { coins, owned, isAdmin } = useMathEconomy();
  const onlineLive = useOnlinePlayers();
  const currentServerCode = useServerCode();
  const giftAlerts = useGiftAlerts();
  const helpRequests = useHelpRequests();

  const [players, setPlayers] = useState<OnlinePlayerInfo[]>([]);
  const [activeServers, setActiveServers] = useState<ActiveServerInfo[]>([]);
  const [serverDraft, setServerDraft] = useState<string>(currentServerCode);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [serverNotice, setServerNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [targetUser, setTargetUser] = useState<string>('');
  const [giftKind, setGiftKind] = useState<'coins' | 'item' | 'gardenGold' | 'gardenSeed'>('coins');
  const [amount, setAmount] = useState<string>('25');
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [selectedCropIdx, setSelectedCropIdx] = useState<number>(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [helpMsg, setHelpMsg] = useState('');
  const [helpSending, setHelpSending] = useState(false);
  const [helpFeedback, setHelpFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const giftableItems = useMemo(() => {
    const ownedSet = new Set(owned);
    return AVATAR_SHOP_ITEMS.filter(
      (i) => i.price > 0 && (isAdmin || ownedSet.has(i.id))
    );
  }, [owned, isAdmin]);

  const localGarden = useMemo(() => {
    if (!open) return { gold: 0, seeds: [] as number[] };
    const g = getLocalGardenJson();
    return {
      gold: Number(g.gold) || 0,
      seeds: Array.isArray(g.seeds) ? g.seeds.map((x) => Number(x) || 0) : []
    };
  }, [open, feedback]);

  useEffect(() => {
    if (!selectedItemId && giftableItems.length > 0) {
      setSelectedItemId(giftableItems[0].id);
    }
  }, [giftableItems, selectedItemId]);

  useEffect(() => {
    setServerDraft(currentServerCode);
  }, [currentServerCode]);

  const refreshDirectory = async () => {
    setLoading(true);
    const [list, srvs] = await Promise.all([fetchPlayersDirectory(), fetchActiveServers()]);
    setPlayers(list);
    setActiveServers(srvs);
    setLoading(false);
    if (!targetUser) {
      const firstOther = list.find((p) => !p.isSelf);
      if (firstOther) setTargetUser(firstOther.username);
    }
  };

  useEffect(() => {
    if (open) {
      setFeedback(null);
      setHelpFeedback(null);
      setServerNotice(null);
      setServerDraft(currentServerCode);
      refreshDirectory();
      void fetchHelpRequests();
    }
  }, [open, onlineLive.length]);

  if (!open) return null;

  const myOpenHelp = helpRequests.find(
    (r) => r.status === 'open' && username && r.fromUsername.toLowerCase() === username.toLowerCase()
  );

  const gameTitleForSlug = (rawSlug: string | null) => {
    if (!rawSlug) return null;
    const { baseSlug } = parseRoomSlug(rawSlug);
    return MATH_GAME_CATALOG.find((g) => g.slug === (baseSlug as MathGameSlug)) ?? null;
  };

  const handleSendGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUser) {
      setFeedback({ ok: false, msg: 'Välj en mottagare först.' });
      return;
    }
    setSending(true);
    setFeedback(null);
    const itemMeta = AVATAR_SHOP_ITEMS.find((i) => i.id === selectedItemId);
    const res = await sendGiftTransaction({
      toUsername: targetUser,
      kind: giftKind,
      amount: Math.max(1, Math.floor(Number(amount) || 0)),
      itemId: giftKind === 'item' ? selectedItemId : undefined,
      itemLabel: giftKind === 'item' ? itemMeta?.name : undefined,
      cropIndex: giftKind === 'gardenSeed' ? selectedCropIdx : undefined,
      cropLabel: giftKind === 'gardenSeed' ? GARDEN_SEED_NAMES[selectedCropIdx] : undefined
    });
    setSending(false);
    if (res.ok) {
      setFeedback({ ok: true, msg: `Skickade gåvan till ${targetUser}!` });
      refreshDirectory();
    } else {
      setFeedback({ ok: false, msg: res.error || 'Kunde inte skicka gåva.' });
    }
  };

  return (
    <div className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0f172a] border-2 border-[#38bdf8] text-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-[#1e293b] border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#38bdf8]" />
            <h2 className="text-base sm:text-lg font-black">
              Gå med i Server &amp; Gåvor ({username})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Inbox Gifts */}
          {giftAlerts.length > 0 && (
            <div className="rounded-xl bg-gradient-to-r from-[#064e3b] to-[#065f46] border border-[#34d399]/60 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-black text-[#a7f3d0]">
                  <Gift className="w-4 h-4 text-[#facc15]" />
                  <span>Du har fått {giftAlerts.length} gåva/gåvor!</span>
                </div>
                <button
                  type="button"
                  onClick={() => acknowledgeGifts()}
                  className="px-2.5 py-1 rounded bg-[#10b981] hover:bg-[#059669] text-[11px] font-black text-white cursor-pointer flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Markera läst</span>
                </button>
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {giftAlerts.map((g) => (
                  <div
                    key={g.id}
                    className="text-xs font-bold bg-black/25 rounded-lg px-3 py-1.5 flex items-center justify-between"
                  >
                    <span>
                      🎁 <strong className="text-[#fde047]">{g.fromUsername}</strong> skickade{' '}
                      <strong className="text-white">{g.label}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Open Friend Server Code Switcher & Live Rooms */}
          <div className="rounded-xl bg-gradient-to-br from-[#0f172a] to-[#1e293b] border border-[#38bdf8]/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black flex items-center gap-2 text-[#7dd3fc]">
                <Network className="w-4 h-4 text-[#38bdf8]" />
                <span>Serverkod &amp; Spela med Vänner</span>
              </h3>
              <div className="flex items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-lg bg-[#0284c7]/30 border border-[#38bdf8]/50 text-xs font-black text-[#bae6fd]">
                  Din kod: {currentServerCode}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(currentServerCode).catch(() => {});
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 1600);
                  }}
                  className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3 h-3 text-[#4ade80]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedCode ? 'Kopierad!' : 'Kopiera'}</span>
                </button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const applied = setServerCode(serverDraft);
                setServerDraft(applied);
                setServerNotice(`🌐 Ansluten till server: ${applied}`);
                void refreshDirectory();
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                value={serverDraft}
                onChange={(e) => setServerDraft(e.target.value.toUpperCase())}
                placeholder="T.ex. KOMPIS-123 eller OFFICIELL"
                className="flex-1 min-w-[160px] px-3 py-2 rounded-lg bg-[#0f172a] border border-[#38bdf8]/40 text-xs font-black tracking-wider text-white uppercase"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-black cursor-pointer"
              >
                Byt Server
              </button>
              <button
                type="button"
                onClick={() => {
                  const rnd = generateRandomServerCode();
                  const applied = setServerCode(rnd);
                  setServerDraft(applied);
                  setServerNotice(`🎲 Skapade privat serverkod: ${applied} — dela med dina vänner!`);
                  void refreshDirectory();
                }}
                className="px-3 py-2 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-black cursor-pointer"
              >
                🎲 Slumpa kod
              </button>
              <button
                type="button"
                onClick={() => {
                  const applied = setServerCode('OFFICIELL');
                  setServerDraft(applied);
                  setServerNotice('🌐 Tillbaka på OFFICIELL server.');
                  void refreshDirectory();
                }}
                className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
              >
                OFFICIELL
              </button>
            </form>

            {serverNotice && (
              <div className="rounded-lg bg-[#0c4a6e] border border-[#38bdf8]/50 px-3 py-1.5 text-xs font-bold text-[#e0f2fe]">
                {serverNotice}
              </div>
            )}

            {activeServers.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-black text-[#bae6fd]">
                  Aktiva spelrum just nu ({activeServers.length}):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                  {activeServers.map((srv) => {
                    const meta = MATH_GAME_CATALOG.find((g) => g.slug === (srv.baseSlug as MathGameSlug));
                    return (
                      <div
                        key={srv.fullSlug}
                        className="rounded-lg bg-[#0f172a]/85 border border-white/10 px-2.5 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-black text-white truncate">
                            {meta?.title || srv.baseSlug}{' '}
                            <span className="text-[#38bdf8]">[{srv.serverCode}]</span>
                          </div>
                          <div className="text-[10px] font-semibold text-[#94a3b8] truncate">
                            {srv.playerCount}/{srv.maxSlots || getGameMaxSlots(srv.baseSlug)} platser: {srv.players.slice(0, 6).join(', ')}
                          </div>
                        </div>
                        {meta && onJoinGame && (
                          <button
                            type="button"
                            onClick={() => {
                              setServerCode(srv.serverCode);
                              onJoinGame(meta);
                              onClose();
                            }}
                            className="px-2.5 py-1 rounded bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-[10px] font-black cursor-pointer shrink-0"
                          >
                            🎮 Gå med
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Online & Registered Players */}
          <div className="rounded-xl bg-[#1e293b]/90 border border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e]" />
                <span>Spelare på servern ({players.length})</span>
              </h3>
              <button
                type="button"
                onClick={refreshDirectory}
                disabled={loading}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Uppdatera</span>
              </button>
            </div>

            {players.length === 0 ? (
              <p className="text-xs text-[#94a3b8] font-semibold">Inga andra spelare än.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                {players.map((p) => {
                  const activeGame = gameTitleForSlug(p.slug);
                  const { serverCode } = parseRoomSlug(p.slug);
                  const friendCode = p.serverCode || serverCode;
                  return (
                    <div
                      key={p.username}
                      className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2 ${
                        p.isSelf
                          ? 'bg-[#1e3a8a]/35 border-[#38bdf8]/40'
                          : 'bg-[#0f172a]/70 border-white/10'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-black truncate">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              p.online ? 'bg-[#22c55e]' : 'bg-[#64748b]'
                            }`}
                          />
                          <span className="truncate">
                            {p.username} {p.isSelf ? '(Du)' : ''}
                          </span>
                          {p.role === 'owner' && (
                            <span className="px-1.5 py-0.5 rounded bg-[#facc15] text-[#0f172a] text-[9px] font-black shrink-0">
                              👑 Ägare
                            </span>
                          )}
                          {p.role === 'admin' && (
                            <span className="px-1.5 py-0.5 rounded bg-[#38bdf8]/25 border border-[#38bdf8]/50 text-[#7dd3fc] text-[9px] font-black shrink-0">
                              🛡️ Admin
                            </span>
                          )}
                          {p.role === 'helper' && (
                            <span className="px-1.5 py-0.5 rounded bg-[#10b981]/25 border border-[#34d399]/50 text-[#6ee7b7] text-[9px] font-black shrink-0">
                              🤝 Hjälpare
                            </span>
                          )}
                          {p.online && activeGame && (
                            <span className="px-1.5 py-0.5 rounded bg-[#0284c7]/30 border border-[#38bdf8]/40 text-[#7dd3fc] text-[9px] font-black shrink-0">
                              {friendCode}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-semibold text-[#94a3b8] truncate">
                          {p.online
                            ? activeGame
                              ? `Spelar: ${activeGame.title}`
                              : `Online i menyn (Kod: ${friendCode || currentServerCode})`
                            : 'Offline'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!p.isSelf && activeGame && onJoinGame && (
                          <button
                            type="button"
                            onClick={() => {
                              if (friendCode) setServerCode(friendCode);
                              onJoinGame(activeGame);
                              onClose();
                            }}
                            className="px-2 py-1 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-[10px] font-black cursor-pointer flex items-center gap-1"
                          >
                            <Gamepad2 className="w-3 h-3" />
                            <span>Gå med</span>
                          </button>
                        )}
                        {!p.isSelf && p.friendStatus === 'friend' && (
                          <span className="px-2 py-1 rounded-lg bg-[#16a34a]/20 text-[#4ade80] text-[10px] font-black">
                            Vän ✓
                          </span>
                        )}
                        {!p.isSelf && p.friendStatus === 'outgoing' && (
                          <span className="px-2 py-1 rounded-lg bg-white/10 text-[#94a3b8] text-[10px] font-bold">
                            Skickad
                          </span>
                        )}
                        {!p.isSelf && p.friendStatus === 'incoming' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await respondFriendRequest(p.username, true);
                              void refreshDirectory();
                            }}
                            className="px-2 py-1 rounded-lg bg-[#22c55e] text-[#052e16] text-[10px] font-black cursor-pointer"
                          >
                            Acceptera
                          </button>
                        )}
                        {!p.isSelf && (!p.friendStatus || p.friendStatus === 'none') && (
                          <button
                            type="button"
                            onClick={async () => {
                              await sendFriendRequest(p.username);
                              void refreshDirectory();
                            }}
                            className="px-2 py-1 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-[10px] font-black cursor-pointer inline-flex items-center gap-0.5"
                          >
                            <UserPlus className="w-3 h-3" />
                            <span>Vän</span>
                          </button>
                        )}
                        {!p.isSelf && (
                          <button
                            type="button"
                            onClick={() => setTargetUser(p.username)}
                            className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                              targetUser === p.username
                                ? 'bg-[#facc15] text-[#0f172a]'
                                : 'bg-white/10 hover:bg-white/20 text-white'
                            }`}
                          >
                            Välj
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Gift Composer */}
          <form
            onSubmit={handleSendGift}
            className="rounded-xl bg-[#1e293b]/90 border border-[#facc15]/40 p-4 space-y-3"
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-sm font-black flex items-center gap-2 text-[#fde047]">
                <Gift className="w-4 h-4" />
                <span>Skicka gåva till en spelare</span>
              </h3>
              <div className="text-[11px] font-bold text-[#cbd5e1]">
                Dina mynt: <strong className="text-[#facc15]">{coins} 🪙</strong> · Trädgård:{' '}
                <strong className="text-[#4ade80]">{localGarden.gold} 🌾</strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#94a3b8] mb-1">Mottagare</label>
                <select
                  value={targetUser}
                  onChange={(e) => setTargetUser(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0f172a] border border-white/20 text-xs font-bold text-white"
                >
                  <option value="">Välj spelare...</option>
                  {players
                    .filter((p) => !p.isSelf)
                    .map((p) => (
                      <option key={p.username} value={p.username}>
                        {p.username} {p.online ? '(Online)' : '(Offline)'}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#94a3b8] mb-1">Typ av gåva</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['coins', 'Avatar-mynt', Coins],
                      ['item', 'Kläder/Hatt', Shirt],
                      ['gardenGold', 'Trädgårdsguld', Coins],
                      ['gardenSeed', 'Trädgårdsfrö', Sprout]
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setGiftKind(id)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer border ${
                        giftKind === id
                          ? 'bg-[#facc15] text-[#0f172a] border-[#fde047]'
                          : 'bg-[#0f172a] text-[#cbd5e1] border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {(giftKind === 'coins' || giftKind === 'gardenGold') && (
              <div>
                <label className="block text-[11px] font-bold text-[#94a3b8] mb-1">
                  Antal ({giftKind === 'coins' ? 'Avatar-mynt' : 'Trädgårdsguld'})
                </label>
                <input
                  type="number"
                  min={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0f172a] border border-white/20 text-xs font-bold text-white"
                />
              </div>
            )}

            {giftKind === 'item' && (
              <div>
                <label className="block text-[11px] font-bold text-[#94a3b8] mb-1">
                  Välj plagg/hatt/pryl ({isAdmin ? 'Alla upplåsta som Admin' : 'Från din garderob'})
                </label>
                {giftableItems.length === 0 ? (
                  <p className="text-xs text-[#f87171] font-bold">
                    Köp ett plagg i Butiken först för att kunna ge bort det!
                  </p>
                ) : (
                  <select
                    value={selectedItemId}
                    onChange={(e) => setSelectedItemId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0f172a] border border-white/20 text-xs font-bold text-white"
                  >
                    {giftableItems.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.category})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {giftKind === 'gardenSeed' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#94a3b8] mb-1">
                    Välj frö ({isAdmin ? 'Obegränsat som Admin' : 'Dina frön'})
                  </label>
                  <select
                    value={selectedCropIdx}
                    onChange={(e) => setSelectedCropIdx(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#0f172a] border border-white/20 text-xs font-bold text-white"
                  >
                    {GARDEN_SEED_NAMES.map((name, idx) => (
                      <option key={name} value={idx}>
                        {name} (Du har: {localGarden.seeds[idx] ?? 0})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#94a3b8] mb-1">Antal frön</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0f172a] border border-white/20 text-xs font-bold text-white"
                  />
                </div>
              </div>
            )}

            {feedback && (
              <div
                className={`rounded-lg px-3 py-2 text-xs font-bold ${
                  feedback.ok
                    ? 'bg-[#064e3b] text-[#a7f3d0] border border-[#34d399]/40'
                    : 'bg-[#7f1d1d] text-[#fecaca] border border-[#f87171]/40'
                }`}
              >
                {feedback.msg}
              </div>
            )}

            <button
              type="submit"
              disabled={sending || !targetUser || (giftKind === 'item' && giftableItems.length === 0)}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#facc15] to-[#eab308] hover:from-[#fde047] hover:to-[#facc15] disabled:opacity-50 text-[#0f172a] text-xs font-black cursor-pointer flex items-center justify-center gap-2 shadow"
            >
              <Gift className="w-4 h-4" />
              <span>{sending ? 'Skickar...' : 'Skicka gåva nu'}</span>
            </button>
          </form>

          {/* Ask a Helper / Admin for Help */}
          <div className="rounded-xl bg-[#064e3b]/40 border border-[#10b981]/50 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black flex items-center gap-2 text-[#6ee7b7]">
                <HandHelping className="w-4 h-4 text-[#34d399]" />
                <span>Be om hjälp från Hjälpare eller Admin</span>
              </h3>
              <span className="text-[10px] font-bold text-[#a7f3d0]">
                Kod: {currentServerCode}
              </span>
            </div>

            {myOpenHelp && (
              <div className="rounded-lg bg-[#0f172a]/80 border border-[#34d399]/40 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-black text-[#6ee7b7]">Din förfrågan är öppen:</div>
                  <div className="text-[#d1fae5] truncate">&ldquo;{myOpenHelp.message}&rdquo;</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await resolveHelpRequest(myOpenHelp.id);
                    setHelpFeedback({ ok: true, msg: 'Markerade hjälpförfrågan som klar!' });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-[11px] font-black cursor-pointer shrink-0"
                >
                  ✅ Klar
                </button>
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!helpMsg.trim()) return;
                setHelpSending(true);
                setHelpFeedback(null);
                const res = await requestPlayerHelp({
                  message: helpMsg.trim(),
                  slug: activeGameSlug ? `${activeGameSlug}:${currentServerCode}` : undefined,
                  serverCode: currentServerCode
                });
                setHelpSending(false);
                if (res.ok) {
                  setHelpMsg('');
                  setHelpFeedback({
                    ok: true,
                    msg: '🙋 Skickade din hjälpförfrågan till Hjälpare, Admins & Ägaren!'
                  });
                } else {
                  setHelpFeedback({
                    ok: false,
                    msg: res.error || 'Kunde inte skicka hjälpförfrågan.'
                  });
                }
              }}
              className="flex flex-wrap sm:flex-nowrap gap-2"
            >
              <input
                type="text"
                value={helpMsg}
                onChange={(e) => setHelpMsg(e.target.value)}
                placeholder="Beskriv vad du behöver hjälp med (t.ex. fast på en bana eller tips)..."
                className="flex-1 px-3 py-2 rounded-lg bg-[#0f172a] border border-[#34d399]/40 text-xs font-semibold text-white placeholder:text-[#64748b]"
              />
              <button
                type="submit"
                disabled={helpSending || !helpMsg.trim()}
                className="px-4 py-2 rounded-lg bg-[#10b981] hover:bg-[#059669] disabled:opacity-50 text-[#052e16] text-xs font-black cursor-pointer shrink-0"
              >
                {helpSending ? 'Skickar...' : '🙋 Be om hjälp'}
              </button>
            </form>

            {helpFeedback && (
              <div
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  helpFeedback.ok
                    ? 'bg-[#064e3b] text-[#a7f3d0] border border-[#34d399]/40'
                    : 'bg-[#7f1d1d] text-[#fecaca] border border-[#f87171]/40'
                }`}
              >
                {helpFeedback.msg}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
