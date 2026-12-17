import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, ChevronDown, ChevronUp, UserPlus, Gamepad2, Check } from 'lucide-react';
import { MATH_GAME_CATALOG, type MathGameMeta, type MathGameSlug } from './mathQuestionEngine';
import {
  isFriendUsername,
  parseRoomSlug,
  sendFriendRequest,
  sendServerChatMessage,
  setServerCode,
  useAuthSession,
  useFriendsDirectory,
  useServerChat,
  type ServerChatMessage
} from './multiplayerClient';

function roleIcon(role: string) {
  if (role === 'owner') return '👑';
  if (role === 'admin') return '🛡️';
  if (role === 'helper') return '🤝';
  return '';
}

export default function RobloxChatBox({
  variant = 'overlay',
  serverCodeOverride,
  onJoinGame
}: {
  variant?: 'overlay' | 'panel';
  serverCodeOverride?: string;
  onJoinGame?: (game: MathGameMeta) => void;
}) {
  const { username } = useAuthSession();
  const { friends } = useFriendsDirectory();
  const { messages, serverCode } = useServerChat(serverCodeOverride);

  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [draft, setDraft] = useState<string>('');
  const [selectedUser, setSelectedUser] = useState<ServerChatMessage | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const prevLenRef = useRef<number>(messages.length);

  useEffect(() => {
    if (messages.length > prevLenRef.current) {
      if (collapsed) {
        setUnreadCount((c) => c + (messages.length - prevLenRef.current));
      }
      if (listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight;
      }
    }
    prevLenRef.current = messages.length;
  }, [messages.length, collapsed]);

  useEffect(() => {
    if (!collapsed && listRef.current) {
      setUnreadCount(0);
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [collapsed]);

  // Roblox "/" hotkey focuses in-server chat when playing
  useEffect(() => {
    if (variant !== 'overlay') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '/') {
        e.preventDefault();
        setCollapsed(false);
        setTimeout(() => inputRef.current?.focus(), 20);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [variant]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    const sent = sendServerChatMessage(draft, serverCode);
    if (sent) {
      setDraft('');
      setActionMsg(null);
    } else {
      setActionMsg('Ansluter chatten...');
    }
  };

  const handleQuickFriend = async (targetUsername: string) => {
    const res = await sendFriendRequest(targetUsername);
    if (res.ok) {
      setActionMsg(
        res.status === 'accepted'
          ? `Vän med ${targetUsername}!`
          : `Vänförfrågan skickad till ${targetUsername}`
      );
      setTimeout(() => {
        setActionMsg(null);
        setSelectedUser(null);
      }, 1800);
    } else {
      setActionMsg(res.error || 'Kunde inte skicka');
    }
  };

  const handleJoinSenderGame = (msg: ServerChatMessage) => {
    if (!msg.slug || !onJoinGame) return;
    const { baseSlug, serverCode: msgCode } = parseRoomSlug(msg.slug);
    const meta = MATH_GAME_CATALOG.find((g) => g.slug === (baseSlug as MathGameSlug));
    if (!meta) return;
    setServerCode(msgCode || msg.serverCode);
    onJoinGame(meta);
    setSelectedUser(null);
  };

  // Use friends.length so TS/lint sees friends reactivity for ★ badges
  const friendCountNote = friends.length;

  if (variant === 'overlay') {
    return (
      <div
        className="w-[270px] sm:w-[310px] pointer-events-auto select-none"
        data-friend-count={friendCountNote}
      >
        {/* Header Bar — NO backdrop-blur over WebGL! */}
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-t-xl bg-[#0f172a]/90 border border-white/15 text-white">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="flex items-center gap-1.5 text-[11px] font-black cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#38bdf8]" />
            <span>Chatt · {serverCode}</span>
            {collapsed && unreadCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[#22c55e] text-[#052e16] text-[10px] font-black">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Visa chatt' : 'Minimera chatt'}
            className="p-0.5 rounded hover:bg-white/15 text-[#cbd5e1] cursor-pointer"
          >
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>

        {!collapsed && (
          <div className="rounded-b-xl bg-[#0f172a]/85 border-x border-b border-white/15 text-white flex flex-col">
            <div
              ref={listRef}
              className="h-32 overflow-y-auto px-2.5 py-1.5 space-y-1 text-[11px] leading-snug"
            >
              {messages.length === 0 ? (
                <div className="text-[#94a3b8] font-semibold">
                  Tryck / för att chatta med servern...
                </div>
              ) : (
                messages.map((m) => {
                  const isMe = username && m.fromUsername.toLowerCase() === username.toLowerCase();
                  const isFr = !isMe && isFriendUsername(m.fromUsername);
                  const badge = roleIcon(m.role);
                  return (
                    <div key={m.id} className="break-words">
                      <button
                        type="button"
                        onClick={() => {
                          if (!isMe) setSelectedUser((prev) => (prev?.id === m.id ? null : m));
                        }}
                        className={`font-black inline text-left ${
                          isMe
                            ? 'text-[#7dd3fc]'
                            : isFr
                              ? 'text-[#4ade80] hover:underline cursor-pointer'
                              : 'text-[#fde047] hover:underline cursor-pointer'
                        }`}
                      >
                        {badge ? `${badge} ` : ''}
                        {isFr ? '★ ' : ''}
                        {m.fromUsername}:
                      </button>{' '}
                      <span className="text-[#f8fafc] font-semibold">{m.text}</span>
                    </div>
                  );
                })
              )}
            </div>

            {selectedUser && (
              <div className="mx-2 mb-1.5 px-2.5 py-1.5 rounded-lg bg-[#1e293b] border border-[#38bdf8]/40 flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                <span className="font-black text-white truncate">{selectedUser.fromUsername}</span>
                <div className="flex items-center gap-1">
                  {isFriendUsername(selectedUser.fromUsername) ? (
                    <span className="inline-flex items-center gap-0.5 text-[#4ade80] font-black">
                      <Check className="w-3 h-3" /> Vän
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleQuickFriend(selectedUser.fromUsername)}
                      className="px-2 py-0.5 rounded bg-[#0284c7] hover:bg-[#0369a1] text-white font-black cursor-pointer inline-flex items-center gap-0.5"
                    >
                      <UserPlus className="w-3 h-3" /> + Vän
                    </button>
                  )}
                  {selectedUser.slug && onJoinGame && (
                    <button
                      type="button"
                      onClick={() => handleJoinSenderGame(selectedUser)}
                      className="px-2 py-0.5 rounded bg-[#22c55e] text-[#052e16] font-black cursor-pointer inline-flex items-center gap-0.5"
                    >
                      <Gamepad2 className="w-3 h-3" /> Gå med
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedUser(null)}
                    className="px-1.5 py-0.5 rounded bg-white/10 text-[#cbd5e1] cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>
            )}

            {actionMsg && (
              <div className="mx-2 mb-1 px-2 py-1 rounded bg-[#064e3b] text-[#a7f3d0] text-[10px] font-bold">
                {actionMsg}
              </div>
            )}

            <form onSubmit={handleSend} className="flex items-center gap-1 p-1.5 border-t border-white/10">
              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Escape') {
                    e.currentTarget.blur();
                  }
                }}
                maxLength={180}
                placeholder="Skriv i chatten (/)..."
                className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#1e293b] border border-white/15 text-[11px] font-bold text-white placeholder:text-[#94a3b8] focus:outline-none focus:border-[#38bdf8]"
              />
              <button
                type="submit"
                aria-label="Skicka"
                className="p-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  // Lobby / Menu panel variant
  return (
    <div className="rounded-xl bg-white border border-[#d5e7f5] shadow-sm overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#f8fcff] border-b border-[#d5e7f5]">
        <div className="flex items-center gap-2 text-xs font-black text-[#0f172a]">
          <MessageSquare className="w-4 h-4 text-[#0284c7]" />
          <span>Serverchatt · {serverCode}</span>
        </div>
        <span className="text-[11px] font-bold text-[#64748b]">{messages.length} meddelanden</span>
      </div>

      <div
        ref={listRef}
        className="h-40 overflow-y-auto px-4 py-2.5 space-y-1.5 bg-[#f8fafc] text-xs"
      >
        {messages.length === 0 ? (
          <div className="text-[#64748b] font-semibold">
            Skriv till spelare på servern {serverCode}!
          </div>
        ) : (
          messages.map((m) => {
            const isMe = username && m.fromUsername.toLowerCase() === username.toLowerCase();
            const isFr = !isMe && isFriendUsername(m.fromUsername);
            const badge = roleIcon(m.role);
            return (
              <div key={m.id} className="break-words">
                <button
                  type="button"
                  onClick={() => {
                    if (!isMe) setSelectedUser((prev) => (prev?.id === m.id ? null : m));
                  }}
                  className={`font-black inline ${
                    isMe
                      ? 'text-[#0284c7]'
                      : isFr
                        ? 'text-[#16a34a] hover:underline cursor-pointer'
                        : 'text-[#0f172a] hover:underline cursor-pointer'
                  }`}
                >
                  {badge ? `${badge} ` : ''}
                  {isFr ? '★ ' : ''}
                  {m.fromUsername}:
                </button>{' '}
                <span className="text-[#334155] font-medium">{m.text}</span>
              </div>
            );
          })
        )}
      </div>

      {selectedUser && (
        <div className="mx-3 my-1.5 px-3 py-1.5 rounded-lg bg-[#e0f2fe] border border-[#7dd3fc] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-black text-[#0c4a6e]">{selectedUser.fromUsername}</span>
          <div className="flex items-center gap-1.5">
            {isFriendUsername(selectedUser.fromUsername) ? (
              <span className="inline-flex items-center gap-1 text-[#16a34a] font-black">
                <Check className="w-3.5 h-3.5" /> Vän
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void handleQuickFriend(selectedUser.fromUsername)}
                className="px-2.5 py-1 rounded-lg bg-[#0284c7] text-white text-[11px] font-black cursor-pointer inline-flex items-center gap-1"
              >
                <UserPlus className="w-3 h-3" /> + Lägg till vän
              </button>
            )}
            {selectedUser.slug && onJoinGame && (
              <button
                type="button"
                onClick={() => handleJoinSenderGame(selectedUser)}
                className="px-2.5 py-1 rounded-lg bg-[#22c55e] text-[#052e16] text-[11px] font-black cursor-pointer inline-flex items-center gap-1"
              >
                <Gamepad2 className="w-3 h-3" /> Gå med i spel
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedUser(null)}
              className="px-2 py-1 rounded bg-white text-[#475569] text-[11px] font-bold cursor-pointer"
            >
              Stäng
            </button>
          </div>
        </div>
      )}

      {actionMsg && (
        <div className="mx-3 mb-1.5 px-3 py-1 rounded-lg bg-[#dcfce7] text-[#166534] text-xs font-bold">
          {actionMsg}
        </div>
      )}

      <form onSubmit={handleSend} className="flex items-center gap-2 p-2.5 bg-white border-t border-[#d5e7f5]">
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          maxLength={180}
          placeholder={`Chatta i ${serverCode}...`}
          className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-[#f8fafc] border border-[#cbd5e1] text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0284c7]"
        />
        <button
          type="submit"
          className="px-3.5 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-black cursor-pointer inline-flex items-center gap-1"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Skicka</span>
        </button>
      </form>
    </div>
  );
}
