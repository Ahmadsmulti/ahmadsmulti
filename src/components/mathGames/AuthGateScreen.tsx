import React, { useState, useEffect } from 'react';
import { Lock, User, LogIn, UserPlus, Crown, ArrowLeft, Trash2 } from 'lucide-react';
import {
  claimOwnerAccount,
  fetchOwnerStatus,
  getLastAuthNotice,
  getSavedAccounts,
  loginAccount,
  registerAccount,
  removeSavedAccount,
  switchToSavedAccount,
  type SavedAccountEntry
} from './multiplayerClient';

function SavedRoleTag({ role }: { role?: string }) {
  if (role === 'owner') {
    return (
      <span className="px-1.5 py-0.5 rounded bg-[#facc15] text-[#0f172a] text-[10px] font-black">
        👑 Ägare
      </span>
    );
  }
  if (role === 'admin') {
    return (
      <span className="px-1.5 py-0.5 rounded bg-[#0284c7] text-white text-[10px] font-black">
        🛡️ Admin
      </span>
    );
  }
  if (role === 'helper') {
    return (
      <span className="px-1.5 py-0.5 rounded bg-[#10b981] text-white text-[10px] font-black">
        🤝 Hjälpare
      </span>
    );
  }
  return null;
}

export default function AuthGateScreen() {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [switchingUser, setSwitchingUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(() => getLastAuthNotice());
  const [ownerClaimed, setOwnerClaimed] = useState<boolean>(true);
  const [ownerClaimMode, setOwnerClaimMode] = useState<boolean>(false);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccountEntry[]>(() => getSavedAccounts());

  useEffect(() => {
    let cancelled = false;
    fetchOwnerStatus().then((st) => {
      if (!cancelled) {
        setOwnerClaimed(Boolean(st.ownerClaimed));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Fyll i både användarnamn och lösenord.');
      return;
    }
    setLoading(true);
    const res = ownerClaimMode
      ? await claimOwnerAccount(username, password)
      : authMode === 'register'
      ? await registerAccount(username, password)
      : await loginAccount(username, password);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Något gick fel.');
    }
  };

  const handleQuickSwitch = async (acct: SavedAccountEntry) => {
    setError(null);
    setSwitchingUser(acct.username);
    const res = await switchToSavedAccount(acct.username);
    setSwitchingUser(null);
    if (!res.ok) {
      setSavedAccounts(getSavedAccounts());
      setAuthMode('login');
      setUsername(acct.username);
      setPassword('');
      setError(res.error || 'Kunde inte byta konto.');
    }
  };

  const handleRemoveSaved = (e: React.MouseEvent, targetUsername: string) => {
    e.stopPropagation();
    removeSavedAccount(targetUsername);
    setSavedAccounts(getSavedAccounts());
  };

  return (
    <div
      className="min-h-screen bg-[#f4f8fb] flex flex-col items-center justify-center px-4 py-8"
      style={{ fontFamily: "'Montserrat', Arial, sans-serif" }}
    >
      <div className="w-full max-w-md bg-white rounded-2xl border-2 border-[#d5e7f5] shadow-xl overflow-hidden">
        <div
          className="px-6 py-5 text-white flex items-center gap-3.5"
          style={{
            background: ownerClaimMode
              ? 'linear-gradient(135deg, #ca8a04 0%, #eab308 100%)'
              : 'linear-gradient(135deg, #b5cd21 0%, #9eb817 100%)'
          }}
        >
          <div className="w-12 h-12 rounded-xl bg-[#234f32] border-[3px] border-[#eec45f] flex items-center justify-center shadow-sm shrink-0">
            {ownerClaimMode ? (
              <Crown className="w-6 h-6 text-[#fde047]" />
            ) : (
              <span className="text-white font-extrabold text-2xl leading-none">×</span>
            )}
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight drop-shadow-sm">
              {ownerClaimMode ? 'Skapa Ägar-konto' : 'Ahmadmultiplikation'}
            </h1>
            <p className="text-xs font-bold text-white/90">
              Multipla konton · Dina framsteg sparas i molnet
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {!ownerClaimMode && savedAccounts.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-black text-[#334155]">
                Sparade konton ({savedAccounts.length})
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                {savedAccounts.map((acct) => (
                  <div
                    key={acct.username}
                    onClick={() => void handleQuickSwitch(acct)}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#f8fafc] hover:bg-[#eff6ff] border-2 border-[#cbd5e1] hover:border-[#37a7e9] cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-[#234f32] text-white flex items-center justify-center font-black text-xs shrink-0">
                        {acct.username.slice(0, 1).toUpperCase()}
                      </div>
                      <span className="text-xs font-black text-[#0f172a] truncate">
                        {acct.username}
                      </span>
                      <SavedRoleTag role={acct.role} />
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-1 rounded-lg bg-[#234f32] text-white text-[11px] font-black">
                        {switchingUser === acct.username ? 'Öppnar...' : 'Logga in'}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleRemoveSaved(e, acct.username)}
                        title="Ta bort sparat konto från listan"
                        className="p-1 rounded-lg text-[#64748b] hover:text-[#dc2626] hover:bg-[#fee2e2] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!ownerClaimMode && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#f1f5f9] border border-[#cbd5e1]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setError(null);
                }}
                className={`py-2 rounded-lg text-xs font-black cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
                  authMode === 'login'
                    ? 'bg-white text-[#0f172a] shadow-sm'
                    : 'text-[#64748b] hover:text-[#0f172a]'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Logga in</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setError(null);
                }}
                className={`py-2 rounded-lg text-xs font-black cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
                  authMode === 'register'
                    ? 'bg-white text-[#0f172a] shadow-sm'
                    : 'text-[#64748b] hover:text-[#0f172a]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Skapa nytt konto</span>
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="auth-username"
                className="block text-xs font-extrabold text-[#334155]"
              >
                Användarnamn
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={
                    authMode === 'register'
                      ? 'Välj ett nytt användarnamn'
                      : 'Skriv ditt användarnamn'
                  }
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] focus:border-[#37a7e9] text-sm font-bold text-[#111827] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="auth-password"
                className="block text-xs font-extrabold text-[#334155]"
              >
                Lösenord
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={ownerClaimMode ? 'Minst 6 tecken' : 'Minst 4 tecken'}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] focus:border-[#37a7e9] text-sm font-bold text-[#111827] focus:outline-none"
                />
              </div>
            </div>

            <div className="text-[11px] font-bold text-[#475569] bg-[#f8fafc] border border-[#e2e8f0] rounded-xl px-3 py-2 flex items-center gap-2">
              <span className="text-sm">☁️</span>
              <span>Alla mynt, avatar-kläder, trädgård och rekord sparas på varje konto.</span>
            </div>

            {error && (
              <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-xs font-bold text-[#dc2626]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-3 rounded-xl disabled:opacity-60 font-black text-sm shadow-md transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                ownerClaimMode
                  ? 'bg-[#eab308] hover:bg-[#ca8a04] text-[#0f172a]'
                  : 'bg-[#234f32] hover:bg-[#1a3b25] text-white'
              }`}
            >
              {ownerClaimMode ? (
                <Crown className="w-4 h-4" />
              ) : authMode === 'register' ? (
                <UserPlus className="w-4 h-4" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>
                {loading
                  ? 'Vänta...'
                  : ownerClaimMode
                  ? 'Registrera som Ägare & Spela'
                  : authMode === 'register'
                  ? 'Skapa konto & Spela'
                  : 'Logga in & Spela'}
              </span>
            </button>
          </form>

          {!ownerClaimed && (
            <div className="pt-2 border-t border-[#e2e8f0]">
              <button
                type="button"
                onClick={() => {
                  setOwnerClaimMode((prev) => !prev);
                  setError(null);
                }}
                className={`w-full py-2.5 px-3.5 rounded-xl border-2 text-xs font-black cursor-pointer flex items-center justify-center gap-2 transition-colors ${
                  ownerClaimMode
                    ? 'bg-[#f8fafc] border-[#cbd5e1] text-[#334155] hover:bg-[#f1f5f9]'
                    : 'bg-[#fef9c3] border-[#facc15] text-[#854d0e] hover:bg-[#fef08a]'
                }`}
              >
                {ownerClaimMode ? (
                  <>
                    <ArrowLeft className="w-4 h-4" />
                    <span>Tillbaka till vanlig inloggning</span>
                  </>
                ) : (
                  <>
                    <Crown className="w-4 h-4 text-[#ca8a04]" />
                    <span>Ingen ägare än? Välj Ägar-inloggning här</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
