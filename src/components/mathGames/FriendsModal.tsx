import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Users,
  UserPlus,
  UserCheck,
  UserMinus,
  Gamepad2,
  Network,
  Search,
  RefreshCw,
  Check
} from 'lucide-react';
import { getItemById } from './avatarStore';
import { MATH_GAME_CATALOG, type MathGameMeta, type MathGameSlug } from './mathQuestionEngine';
import {
  fetchFriendsDirectory,
  fetchPlayersDirectory,
  getGameMaxSlots,
  parseRoomSlug,
  removeFriend,
  respondFriendRequest,
  sendFriendRequest,
  setServerCode,
  useAuthSession,
  useFriendsDirectory,
  useOnlinePlayers,
  useServerCode,
  type FriendInfo,
  type OnlinePlayerInfo
} from './multiplayerClient';

function RoleBadge({ role }: { role?: string }) {
  if (role === 'owner') {
    return (
      <span className="px-1.5 py-0.5 rounded bg-[#facc15] text-[#0f172a] text-[9px] font-black shrink-0">
        👑 Ägare
      </span>
    );
  }
  if (role === 'admin') {
    return (
      <span className="px-1.5 py-0.5 rounded bg-[#38bdf8]/25 border border-[#38bdf8]/50 text-[#7dd3fc] text-[9px] font-black shrink-0">
        🛡️ Admin
      </span>
    );
  }
  if (role === 'helper') {
    return (
      <span className="px-1.5 py-0.5 rounded bg-[#10b981]/25 border border-[#34d399]/50 text-[#6ee7b7] text-[9px] font-black shrink-0">
        🤝 Hjälpare
      </span>
    );
  }
  return null;
}

export default function FriendsModal({
  open,
  onClose,
  onJoinGame
}: {
  open: boolean;
  onClose: () => void;
  onJoinGame?: (game: MathGameMeta) => void;
}) {
  const { username } = useAuthSession();
  const { friends, incoming, outgoing } = useFriendsDirectory();
  const onlineLive = useOnlinePlayers();
  const currentServerCode = useServerCode();

  const [players, setPlayers] = useState<OnlinePlayerInfo[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [addInput, setAddInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const refreshAll = async () => {
    setLoading(true);
    const [, dir] = await Promise.all([fetchFriendsDirectory(), fetchPlayersDirectory()]);
    setPlayers(dir);
    setLoading(false);
  };

  useEffect(() => {
    if (open) {
      setNotice(null);
      void refreshAll();
    }
  }, [open, onlineLive.length]);

  const filteredDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return players.filter((p) => {
      if (p.isSelf) return false;
      if (!q) return true;
      return p.username.toLowerCase().includes(q);
    });
  }, [players, searchQuery]);

  if (!open) return null;

  const findGameMeta = (rawSlug: string | null): MathGameMeta | null => {
    if (!rawSlug) return null;
    const { baseSlug } = parseRoomSlug(rawSlug);
    return MATH_GAME_CATALOG.find((g) => g.slug === (baseSlug as MathGameSlug)) ?? null;
  };

  const handleJoinFriend = (f: FriendInfo) => {
    const { serverCode } = parseRoomSlug(f.slug);
    const targetCode = f.serverCode || serverCode || 'OFFICIELL';
    setServerCode(targetCode);
    const meta = findGameMeta(f.slug);
    if (meta && onJoinGame) {
      onJoinGame(meta);
      onClose();
      return;
    }
    setNotice({ ok: true, text: `Ansluten till ${f.username}s server (${targetCode})!` });
  };

  const handleSendRequest = async (targetName: string) => {
    const clean = targetName.trim();
    if (!clean) return;
    const res = await sendFriendRequest(clean);
    if (res.ok) {
      setNotice({
        ok: true,
        text:
          res.status === 'accepted'
            ? `Du och ${clean} är nu vänner!`
            : `Vänförfrågan skickad till ${clean}!`
      });
      setAddInput('');
      void refreshAll();
    } else {
      setNotice({ ok: false, text: res.error || 'Kunde inte lägga till vän.' });
    }
  };

  const handleRespond = async (targetName: string, accept: boolean) => {
    const res = await respondFriendRequest(targetName, accept);
    if (res.ok) {
      setNotice({
        ok: true,
        text: accept ? `${targetName} tillagd som vän!` : `Nekade förfrågan från ${targetName}.`
      });
      void refreshAll();
    } else {
      setNotice({ ok: false, text: res.error || 'Kunde inte svara.' });
    }
  };

  const handleRemove = async (targetName: string) => {
    const res = await removeFriend(targetName);
    if (res.ok) {
      setNotice({ ok: true, text: `Tog bort ${targetName}.` });
      void refreshAll();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vänner"
      className="fixed inset-0 z-[115] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0f172a] border-2 border-[#22c55e] text-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-[#1e293b] border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#4ade80]" />
            <h2 className="text-base sm:text-lg font-black">
              Vänner ({friends.length}) · {username}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={loading}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Uppdatera</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {notice && (
            <div
              className={`rounded-xl px-4 py-2.5 text-xs font-black border ${
                notice.ok
                  ? 'bg-[#064e3b] border-[#34d399]/60 text-[#a7f3d0]'
                  : 'bg-[#7f1d1d] border-[#f87171]/60 text-[#fecaca]'
              }`}
            >
              {notice.text}
            </div>
          )}

          {/* Quick Add by Username */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendRequest(addInput);
            }}
            className="rounded-xl bg-[#1e293b] border border-white/10 p-3.5 flex flex-wrap items-center gap-2"
          >
            <UserPlus className="w-4 h-4 text-[#4ade80] shrink-0" />
            <input
              type="text"
              value={addInput}
              onChange={(e) => setAddInput(e.target.value)}
              placeholder="Skriv användarnamn att lägga till som vän..."
              className="flex-1 min-w-[180px] px-3 py-2 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white focus:outline-none focus:border-[#4ade80]"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-xs font-black cursor-pointer whitespace-nowrap"
            >
              + Lägg till vän
            </button>
          </form>

          {/* Incoming Friend Requests */}
          {incoming.length > 0 && (
            <div className="rounded-xl bg-[#1e3a8a]/30 border border-[#38bdf8]/50 p-4 space-y-2.5">
              <div className="text-xs font-black text-[#bae6fd]">
                Vänförfrågningar ({incoming.length})
              </div>
              <div className="space-y-2">
                {incoming.map((req) => (
                  <div
                    key={req.username}
                    className="rounded-xl bg-[#0f172a]/85 border border-white/10 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          req.online ? 'bg-[#22c55e]' : 'bg-[#64748b]'
                        }`}
                      />
                      <span className="text-xs font-black text-white truncate">{req.username}</span>
                      <RoleBadge role={req.role} />
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleRespond(req.username, true)}
                        className="px-3 py-1 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-[11px] font-black cursor-pointer"
                      >
                        Acceptera
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRespond(req.username, false)}
                        className="px-3 py-1 rounded-lg bg-white/10 hover:bg-[#dc2626] text-white text-[11px] font-bold cursor-pointer"
                      >
                        Neka
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Friends List (Roblox Style with One-Click Join) */}
          <div className="rounded-xl bg-[#1e293b]/90 border border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#4ade80]" />
                <span>Dina vänner ({friends.length})</span>
              </h3>
              <span className="text-[11px] font-bold text-[#94a3b8]">
                Din server: {currentServerCode}
              </span>
            </div>

            {friends.length === 0 ? (
              <div className="rounded-xl bg-[#0f172a]/70 border border-white/10 p-4 text-xs font-bold text-[#94a3b8] text-center">
                Du har inga vänner tillagda ännu. Sök upp en spelare nedan!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                {friends.map((f) => {
                  const activeGame = findGameMeta(f.slug);
                  const skinHex = getItemById(String(f.avatarConfig?.skinId || 'skin-yellow'))?.color ?? '#f5cd30';
                  const shirtHex = getItemById(String(f.avatarConfig?.shirtId || 'shirt-blue'))?.color ?? '#2563eb';
                  return (
                    <div
                      key={f.username}
                      className={`rounded-xl p-3 border flex items-center justify-between gap-2 ${
                        f.online && activeGame
                          ? 'bg-[#064e3b]/35 border-[#22c55e]/60'
                          : f.online
                            ? 'bg-[#0f172a] border-[#38bdf8]/40'
                            : 'bg-[#0f172a]/60 border-white/10 opacity-80'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative w-9 h-9 rounded-lg overflow-hidden border border-white/20 shrink-0 flex flex-col">
                          <div className="h-4 w-full" style={{ backgroundColor: skinHex }} />
                          <div className="h-5 w-full" style={{ backgroundColor: shirtHex }} />
                          <span
                            className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-[#0f172a] ${
                              f.online ? 'bg-[#22c55e]' : 'bg-[#64748b]'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-black truncate">
                            <span className="truncate text-white">{f.username}</span>
                            <RoleBadge role={f.role} />
                          </div>
                          <div className="text-[11px] font-bold truncate">
                            {f.online ? (
                              activeGame ? (
                                <span className="text-[#4ade80]">
                                  Spelar {activeGame.title} · {f.serverCode}
                                </span>
                              ) : (
                                <span className="text-[#7dd3fc]">
                                  Online · {f.serverCode}
                                </span>
                              )
                            ) : (
                              <span className="text-[#64748b]">Offline</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {f.online && activeGame && getGameMaxSlots(activeGame.slug) > 1 && (
                          <button
                            type="button"
                            onClick={() => handleJoinFriend(f)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-[11px] font-black cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shadow-sm"
                          >
                            <Gamepad2 className="w-3.5 h-3.5" />
                            <span>Gå med</span>
                          </button>
                        )}
                        {f.online && activeGame && getGameMaxSlots(activeGame.slug) <= 1 && (
                          <span className="px-2 py-1 rounded-lg bg-white/10 text-[#94a3b8] text-[10px] font-black whitespace-nowrap">
                            Solospel
                          </span>
                        )}
                        {f.online && !activeGame && f.serverCode !== currentServerCode && (
                          <button
                            type="button"
                            onClick={() => handleJoinFriend(f)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-[11px] font-black cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <Network className="w-3 h-3" />
                            <span>Gå med</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleRemove(f.username)}
                          title="Ta bort vän"
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-[#dc2626] text-[#94a3b8] hover:text-white cursor-pointer"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Outgoing Pending Requests */}
          {outgoing.length > 0 && (
            <div className="rounded-xl bg-[#1e293b]/70 border border-white/10 px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-black text-[#94a3b8]">Skickade förfrågningar:</span>
              {outgoing.map((o) => (
                <button
                  key={o.username}
                  type="button"
                  onClick={() => void handleRemove(o.username)}
                  className="px-2.5 py-1 rounded-lg bg-[#0f172a] border border-white/15 hover:border-[#f87171] text-[#cbd5e1] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                >
                  <span>{o.username}</span>
                  <X className="w-3 h-3 text-[#f87171]" />
                </button>
              ))}
            </div>
          )}

          {/* Discover / Add Other Players */}
          <div className="rounded-xl bg-[#1e293b]/90 border border-white/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white">Hitta spelare ({filteredDirectory.length})</h3>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#94a3b8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Sök spelare..."
                  className="pl-8 pr-3 py-1.5 rounded-lg bg-[#0f172a] border border-white/15 text-xs font-bold text-white focus:outline-none focus:border-[#38bdf8]"
                />
              </div>
            </div>

            {filteredDirectory.length === 0 ? (
              <div className="text-xs font-bold text-[#94a3b8]">Inga andra spelare matchade.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                {filteredDirectory.map((p) => {
                  const st = p.friendStatus ?? 'none';
                  return (
                    <div
                      key={p.username}
                      className="rounded-xl bg-[#0f172a]/80 border border-white/10 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            p.online ? 'bg-[#22c55e]' : 'bg-[#64748b]'
                          }`}
                        />
                        <span className="text-xs font-black text-white truncate">{p.username}</span>
                        <RoleBadge role={p.role} />
                      </div>
                      <div className="shrink-0">
                        {st === 'friend' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#16a34a]/20 text-[#4ade80] text-[10px] font-black">
                            <Check className="w-3 h-3" />
                            <span>Vän</span>
                          </span>
                        ) : st === 'outgoing' ? (
                          <span className="px-2 py-1 rounded-lg bg-white/10 text-[#94a3b8] text-[10px] font-bold">
                            Skickad
                          </span>
                        ) : st === 'incoming' ? (
                          <button
                            type="button"
                            onClick={() => void handleRespond(p.username, true)}
                            className="px-2.5 py-1 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-[10px] font-black cursor-pointer"
                          >
                            Acceptera
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleSendRequest(p.username)}
                            className="px-2.5 py-1 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-[10px] font-black cursor-pointer inline-flex items-center gap-1"
                          >
                            <UserPlus className="w-3 h-3" />
                            <span>+ Vän</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
