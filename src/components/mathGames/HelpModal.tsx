import React, { useEffect, useState } from 'react';
import { X, HandHelping, CheckCircle2, RefreshCw, Users, Sparkles } from 'lucide-react';
import {
  fetchHelpRequests,
  fetchPlayersDirectory,
  requestPlayerHelp,
  resolveHelpRequest,
  useAuthSession,
  useHelpRequests,
  useServerCode,
  type OnlinePlayerInfo
} from './multiplayerClient';

export default function HelpModal({
  open,
  onClose,
  activeGameSlug
}: {
  open: boolean;
  onClose: () => void;
  activeGameSlug?: string | null;
}) {
  const { username } = useAuthSession();
  const currentServerCode = useServerCode();
  const helpRequests = useHelpRequests();
  const [helpMsg, setHelpMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [onlineStaff, setOnlineStaff] = useState<OnlinePlayerInfo[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);

  const loadInfo = async () => {
    setLoadingStaff(true);
    const [players] = await Promise.all([fetchPlayersDirectory(), fetchHelpRequests()]);
    setOnlineStaff(
      players.filter(
        (p) =>
          p.online &&
          (p.role === 'owner' || p.role === 'admin' || p.role === 'helper')
      )
    );
    setLoadingStaff(false);
  };

  useEffect(() => {
    if (open) {
      setFeedback(null);
      void loadInfo();
    }
  }, [open]);

  if (!open) return null;

  const myOpenHelp = helpRequests.find(
    (r) =>
      r.status === 'open' &&
      username &&
      r.fromUsername.toLowerCase() === username.toLowerCase()
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hjälp och Support"
      className="fixed inset-0 z-[75] bg-[#0f172a]/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#0f172a] border-2 border-[#10b981] text-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#0b1222]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#10b981] text-[#052e16] flex items-center justify-center shadow">
              <HandHelping className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black tracking-tight text-white">
                🤝 Hjälp &amp; Support
              </h2>
              <p className="text-[11px] font-bold text-[#a7f3d0]">
                Serverkod: {currentServerCode}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadInfo()}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              title="Uppdatera"
            >
              <RefreshCw className={`w-4 h-4 ${loadingStaff ? 'animate-spin' : ''}`} />
            </button>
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

        <div className="p-4 space-y-4 max-h-[78vh] overflow-y-auto">
          {myOpenHelp && (
            <div className="rounded-xl bg-[#064e3b]/60 border border-[#34d399]/50 p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-black text-[#6ee7b7]">Din hjälpförfrågan väntar:</div>
                <p className="text-xs font-semibold text-white truncate">&ldquo;{myOpenHelp.message}&rdquo;</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await resolveHelpRequest(myOpenHelp.id);
                  if (res.ok) {
                    setFeedback({ ok: true, msg: '✅ Markerade hjälpförfrågan som klar!' });
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-xs font-black cursor-pointer shrink-0 inline-flex items-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Klar</span>
              </button>
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!helpMsg.trim()) return;
              setSending(true);
              setFeedback(null);
              const res = await requestPlayerHelp({
                message: helpMsg.trim(),
                slug: activeGameSlug ? `${activeGameSlug}:${currentServerCode}` : undefined,
                serverCode: currentServerCode
              });
              setSending(false);
              if (res.ok) {
                setHelpMsg('');
                setFeedback({
                  ok: true,
                  msg: '🙋 Skickade din hjälpförfrågan till Hjälpare, Admin & Ägaren!'
                });
              } else {
                setFeedback({
                  ok: false,
                  msg: res.error || 'Kunde inte skicka hjälpförfrågan.'
                });
              }
            }}
            className="rounded-xl bg-[#1e293b] border border-[#10b981]/40 p-3.5 space-y-2.5"
          >
            <div className="text-xs font-black text-[#6ee7b7]">
              Be om hjälp från Hjälpare eller Admin
            </div>
            <textarea
              rows={3}
              value={helpMsg}
              onChange={(e) => setHelpMsg(e.target.value)}
              placeholder="Skriv vad du behöver hjälp med (t.ex. fast på en bana, fråga om spelet eller vill ha tips)..."
              className="w-full px-3 py-2 rounded-lg bg-[#0f172a] border border-white/15 focus:border-[#34d399] text-xs font-semibold text-white placeholder:text-[#64748b] focus:outline-none resize-none"
            />
            {feedback && (
              <div
                className={`rounded-lg px-3 py-2 text-xs font-bold border ${
                  feedback.ok
                    ? 'bg-[#064e3b] text-[#a7f3d0] border-[#34d399]/40'
                    : 'bg-[#7f1d1d] text-[#fecaca] border-[#f87171]/40'
                }`}
              >
                {feedback.msg}
              </div>
            )}
            <button
              type="submit"
              disabled={sending || !helpMsg.trim()}
              className="w-full py-2.5 rounded-xl bg-[#10b981] hover:bg-[#059669] disabled:opacity-50 text-[#052e16] text-xs font-black cursor-pointer shadow"
            >
              {sending ? 'Skickar...' : '🙋 Skicka hjälpförfrågan'}
            </button>
          </form>

          <div className="rounded-xl bg-[#1e293b]/70 border border-white/10 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-[#7dd3fc]">
              <Users className="w-3.5 h-3.5" />
              <span>Hjälpare &amp; Admins online ({onlineStaff.length})</span>
            </div>
            {onlineStaff.length === 0 ? (
              <p className="text-[11px] font-semibold text-[#94a3b8]">
                Ingen personal online just nu — skicka din förfrågan så syns den direkt när en Hjälpare loggar in!
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {onlineStaff.map((s) => (
                  <span
                    key={s.username}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0f172a] border border-white/15 text-[11px] font-black text-white"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
                    <span>{s.username}</span>
                    <span className="text-[10px] text-[#6ee7b7]">
                      {s.role === 'owner' ? '👑 Ägare' : s.role === 'admin' ? '🛡️ Admin' : '🤝 Hjälpare'}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-[#1e293b]/70 border border-white/10 p-3 space-y-1.5 text-[11px] text-[#cbd5e1]">
            <div className="font-black text-[#fde047] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Snabbtips</span>
            </div>
            <p>• Spela tillsammans genom att skriva samma Serverkod i &ldquo;Gå med i Server&rdquo; eller klicka på en vän i &ldquo;Vänner&rdquo;.</p>
            <p>• Dina mynt, kläder och rekord sparas automatiskt på ditt konto.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
