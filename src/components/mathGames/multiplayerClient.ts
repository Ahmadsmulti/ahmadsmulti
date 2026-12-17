import { useState, useEffect } from 'react';
import {
  exportAvatarSnapshot,
  hydrateAvatarSnapshot,
  scopedStorageKey,
  setActiveAccountScope,
  setOwnerUnlocked,
  type AvatarConfig,
  type StaffRole
} from './avatarStore';
import {
  exportAllScoresAndStats,
  hydrateAllScoresAndStats,
  type MathGameStats
} from './mathQuestionEngine';
import { setPeerOverlayProvider } from './threeHelpers';

export type { StaffRole };

export interface RemotePeerState {
  id: string;
  username: string;
  role?: StaffRole;
  x: number;
  y: number;
  z: number;
  yaw: number;
  slot?: number;
  gardenPlots?: Array<{ plantIdx: number; stage: number; mutation: string }>;
  coopState?: Record<string, unknown>;
  avatarConfig?: Partial<AvatarConfig> | null;
}

export const GAME_MAX_SLOTS: Record<string, number> = {
  'garden-3x3': 4,
  'pandaresort-3x3': 4,
  'eggs-3x3': 4,
  'tower-3x3': 1,
  'pacman-3x3': 1,
  'invaders-3x3': 1,
  'memory-3x3': 1,
  'blockdrop-3x3': 1,
  'breaker-3x3': 1,
  'tsunami-3x3': 6,
  'blocky-3x3': 6,
  'fishing-3x3': 6,
  'duck-3x3': 6,
  'spoinky-3x3': 6,
  'mage-3x3': 1,
  'colorjump-3x3': 6,
  'runner-3x3': 1,
  'highway-3x3': 1,
  'snake-3x3': 1,
  'obby-3x3': 8,
  'speedescape-3x3': 8,
  'flappy-3x3': 1
};

export function getGameMaxSlots(slug: string | null | undefined): number {
  if (!slug) return 4;
  const idx = slug.indexOf(':');
  const base = idx === -1 ? slug : slug.slice(0, idx);
  return GAME_MAX_SLOTS[base] ?? 6;
}

export interface OnlinePlayerInfo {
  username: string;
  online: boolean;
  slug: string | null;
  serverCode?: string;
  role?: StaffRole;
  isSelf?: boolean;
  friendStatus?: 'friend' | 'incoming' | 'outgoing' | 'none';
}

export interface FriendInfo {
  username: string;
  online: boolean;
  slug: string | null;
  serverCode: string;
  role?: StaffRole;
  coins?: number;
  avatarConfig?: Partial<AvatarConfig>;
}

export interface FriendsDirectoryState {
  friends: FriendInfo[];
  incoming: FriendInfo[];
  outgoing: FriendInfo[];
}

export interface ServerChatMessage {
  id: string;
  fromUsername: string;
  role: StaffRole;
  serverCode: string;
  slug: string | null;
  text: string;
  createdAt: string;
}

export interface ActiveServerInfo {
  fullSlug: string;
  baseSlug: string;
  serverCode: string;
  playerCount: number;
  maxSlots: number;
  players: string[];
}

export interface OwnerUserRow {
  username: string;
  online: boolean;
  slug: string | null;
  serverCode?: string;
  coins: number;
  role?: StaffRole;
  isAdmin: boolean;
  isHelper?: boolean;
  isOwner: boolean;
  banned: boolean;
  banReason: string;
  updatedAt: string;
}

export interface HelpRequestItem {
  id: string;
  fromUsername: string;
  message: string;
  slug: string | null;
  serverCode: string;
  status: 'open' | 'resolved';
  helpedBy?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface ServerAnnouncement {
  fromUsername: string;
  senderRole?: StaffRole;
  message: string;
  createdAt: string;
}

export interface GiftItem {
  id: string;
  fromUsername: string;
  kind: 'coins' | 'item' | 'gardenGold' | 'gardenSeed';
  label: string;
  amount?: number;
  itemId?: string;
  cropIndex?: number;
  createdAt: string;
}

export interface ServerProgressSnapshot {
  coins: number;
  owned: string[];
  config: Partial<AvatarConfig>;
  isAdmin: boolean;
  isHelper?: boolean;
  serverRole?: StaffRole;
  isOwner?: boolean;
  godMode: boolean;
  speedBoost: boolean;
  noMathMode: boolean;
  gardenSave: Record<string, unknown>;
  bestScores: Record<string, number>;
  gameStats: Record<string, MathGameStats>;
}

const GARDEN_KEY = 'garden_farm_v3';

export const SESSION_STORAGE_KEY = 'ahmad_auth_session_token';
const TAB_SESSION_STORAGE_KEY = 'ahmad_tab_auth_session_token';
const SAVED_ACCOUNTS_KEY = 'ahmad_saved_accounts_v1';

export interface SavedAccountEntry {
  username: string;
  token: string;
  role?: StaffRole;
  lastUsedAt: number;
}

let sessionToken: string | null = null;
let currentUsername: string | null = null;
let isSessionChecking = false;
let onlinePlayersCache: Array<{ username: string; slug: string | null }> = [];
export type AdminAbuseEventId =
  | 'disco-party'
  | 'cosmic-rain'
  | 'lucky-shower'
  | 'super-chaos'
  | 'boss-event'
  | 'game-special';

export interface OwnerAbuseEvent {
  id: string;
  eventId: AdminAbuseEventId;
  label: string;
  scope: 'room' | 'global';
  targetSlug?: string;
  serverCode?: string;
  gameCmd?: string;
  durationSec: number;
  fromUsername: string;
  createdAt: number;
  expiresAt: number;
}

let roomPeersMap = new Map<string, RemotePeerState[]>();
let roomSlotMap = new Map<string, number>();
let roomMaxSlotsMap = new Map<string, number>();
let pendingGiftsCache: GiftItem[] = [];
let helpRequestsCache: HelpRequestItem[] = [];
let lastAuthNotice: string | null = null;
let activeAnnouncement: ServerAnnouncement | null = null;
let activeAbuseEvent: OwnerAbuseEvent | null = null;

let ws: WebSocket | null = null;
let wsReconnectTimer: ReturnType<typeof setTimeout> | null = null;
let currentRoomSlug: string | null = null;
let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let listenersSetup = false;

const AUTH_EVENT = 'ahmad-auth-updated';
const ONLINE_EVENT = 'ahmad-online-updated';
const PEERS_EVENT = 'ahmad-room-peers-updated';
const GIFT_EVENT = 'ahmad-gifts-updated';
const HELP_EVENT = 'ahmad-help-updated';
const ANNOUNCE_EVENT = 'ahmad-announcement-updated';
const ABUSE_EVENT = 'ahmad-owner-abuse-updated';
const FRIENDS_EVENT = 'ahmad-friends-updated';
const CHAT_EVENT = 'ahmad-server-chat-updated';
export const SERVER_CODE_EVENT = 'ahmad-server-code-updated';

let friendsDirectoryCache: FriendsDirectoryState = {
  friends: [],
  incoming: [],
  outgoing: []
};
let friendSetLower = new Set<string>();
const chatByServerMap = new Map<string, ServerChatMessage[]>();
const peerChatBubbles = new Map<string, { text: string; expiresAt: number }>();

export function isFriendUsername(username: string): boolean {
  return friendSetLower.has(username.trim().toLowerCase());
}

export function getActiveChatBubble(username: string): string | null {
  const key = username.trim().toLowerCase();
  const entry = peerChatBubbles.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    peerChatBubbles.delete(key);
    return null;
  }
  return entry.text;
}

setPeerOverlayProvider({
  isFriend: isFriendUsername,
  getBubble: getActiveChatBubble
});

function applyFriendsState(raw: Partial<FriendsDirectoryState> | undefined) {
  const friends = Array.isArray(raw?.friends) ? raw.friends : [];
  const incoming = Array.isArray(raw?.incoming) ? raw.incoming : [];
  const outgoing = Array.isArray(raw?.outgoing) ? raw.outgoing : [];
  friendsDirectoryCache = { friends, incoming, outgoing };
  friendSetLower = new Set(friends.map((f) => f.username.trim().toLowerCase()));
  emit(FRIENDS_EVENT);
}

export const SERVER_CODE_KEY = 'ahmad_multiplayer_server_code';
export const DEFAULT_SERVER_CODE = 'OFFICIELL';

export function sanitizeServerCode(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_SERVER_CODE;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
  return cleaned.length >= 2 ? cleaned : DEFAULT_SERVER_CODE;
}

export function getServerCode(): string {
  try {
    const val = localStorage.getItem(SERVER_CODE_KEY);
    return sanitizeServerCode(val);
  } catch {
    return DEFAULT_SERVER_CODE;
  }
}

export function setServerCode(rawCode: string): string {
  const code = sanitizeServerCode(rawCode);
  try {
    localStorage.setItem(SERVER_CODE_KEY, code);
  } catch {
    // Ignore storage errors
  }
  emit(SERVER_CODE_EVENT);
  emit(CHAT_EVENT);

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'chat:subscribe', serverCode: code }));
  }

  // If player is currently inside a room, migrate room seamlessly
  if (currentRoomSlug) {
    const { baseSlug } = parseRoomSlug(currentRoomSlug);
    const newFullSlug = `${baseSlug}:${code}`;
    if (newFullSlug !== currentRoomSlug) {
      leaveGameRoom(currentRoomSlug);
      joinGameRoom(newFullSlug);
    }
  }
  return code;
}

export function generateRandomServerCode(): string {
  const randNum = Math.floor(100 + Math.random() * 900);
  const prefixes = ['RUM', 'VIP', 'PRO', 'KOMPIS', 'KLUBB', 'SPEL', 'MATH'];
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  return `${prefix}-${randNum}`;
}

export function getFullRoomSlug(baseSlug: string, code?: string): string {
  if (!baseSlug) return '';
  if (baseSlug.includes(':')) return baseSlug;
  const c = sanitizeServerCode(code || getServerCode());
  return `${baseSlug}:${c}`;
}

export function parseRoomSlug(rawSlug: string | null | undefined): {
  baseSlug: string;
  serverCode: string;
} {
  if (!rawSlug) return { baseSlug: '', serverCode: DEFAULT_SERVER_CODE };
  const idx = rawSlug.indexOf(':');
  if (idx === -1) return { baseSlug: rawSlug, serverCode: DEFAULT_SERVER_CODE };
  return {
    baseSlug: rawSlug.slice(0, idx),
    serverCode: sanitizeServerCode(rawSlug.slice(idx + 1))
  };
}

function emit(name: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(name));
  }
}

export function getLocalGardenJson(): Record<string, unknown> {
  try {
    const raw = localStorage.getItem(scopedStorageKey(GARDEN_KEY));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function hydrateGardenSnapshot(gardenSave?: Record<string, unknown>): void {
  if (!gardenSave || typeof gardenSave !== 'object') return;
  try {
    localStorage.setItem(scopedStorageKey(GARDEN_KEY), JSON.stringify(gardenSave));
    window.dispatchEvent(new CustomEvent('math-garden-updated', { detail: { skipCloudSync: true } }));
  } catch {
    // Ignore storage errors
  }
}

export function applyServerSnapshotToClient(
  snap?: ServerProgressSnapshot,
  opts?: { protectRecentCoinsMs?: number }
): void {
  if (!snap) return;
  hydrateAvatarSnapshot(snap, opts);
  hydrateAllScoresAndStats(snap.bestScores, snap.gameStats);
  if (snap.gardenSave && typeof snap.gardenSave === 'object') {
    hydrateGardenSnapshot(snap.gardenSave);
  }
}

export function collectClientSnapshot(): ServerProgressSnapshot {
  const avatar = exportAvatarSnapshot();
  const scores = exportAllScoresAndStats();
  return {
    ...avatar,
    gardenSave: getLocalGardenJson(),
    bestScores: scores.bestScores,
    gameStats: scores.gameStats
  };
}

export function getSavedAccounts(): SavedAccountEntry[] {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is SavedAccountEntry =>
          Boolean(e) &&
          typeof e.username === 'string' &&
          typeof e.token === 'string' &&
          e.username.trim().length > 0 &&
          e.token.trim().length > 0
      )
      .sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
  } catch {
    return [];
  }
}

function upsertSavedAccount(entry: SavedAccountEntry): void {
  try {
    const list = getSavedAccounts().filter(
      (a) => a.username.toLowerCase() !== entry.username.toLowerCase()
    );
    list.unshift(entry);
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(list.slice(0, 10)));
  } catch {
    // Ignore storage quota errors
  }
}

export function removeSavedAccount(username: string): void {
  try {
    const next = getSavedAccounts().filter(
      (a) => a.username.toLowerCase() !== username.trim().toLowerCase()
    );
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  emit(AUTH_EVENT);
}

function clearTabSessionToken(tokToMatch?: string | null) {
  try {
    sessionStorage.removeItem(TAB_SESSION_STORAGE_KEY);
    if (!tokToMatch || localStorage.getItem(SESSION_STORAGE_KEY) === tokToMatch) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function closeWebSocket() {
  if (wsReconnectTimer) {
    clearTimeout(wsReconnectTimer);
    wsReconnectTimer = null;
  }
  if (ws) {
    try {
      ws.close();
    } catch {
      // Ignore
    }
    ws = null;
  }
  onlinePlayersCache = [];
  roomPeersMap.clear();
  peerChatBubbles.clear();
  emit(ONLINE_EVENT);
  emit(PEERS_EVENT);
}

function forceLocalSignOut(noticeMessage: string) {
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  const prevTok = sessionToken;
  sessionToken = null;
  clearTabSessionToken(prevTok);
  if (currentUsername) {
    removeSavedAccount(currentUsername);
  }
  currentUsername = null;
  setActiveAccountScope(null);
  pendingGiftsCache = [];
  helpRequestsCache = [];
  friendsDirectoryCache = { friends: [], incoming: [], outgoing: [] };
  friendSetLower.clear();
  chatByServerMap.clear();
  currentRoomSlug = null;
  lastAuthNotice = noticeMessage;
  setOwnerUnlocked(false);
  closeWebSocket();
  emit(AUTH_EVENT);
  emit(GIFT_EVENT);
  emit(HELP_EVENT);
  emit(FRIENDS_EVENT);
  emit(CHAT_EVENT);
}

function connectWebSocket() {
  if (typeof window === 'undefined' || !sessionToken) return;
  if (ws) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'auth', token: sessionToken, serverCode: getServerCode() }));
      return;
    }
    if (ws.readyState === WebSocket.CONNECTING) {
      return;
    }
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(`${proto}//${window.location.host}/ws`);
  ws = socket;

  socket.onopen = () => {
    if (!sessionToken) return;
    socket.send(JSON.stringify({ type: 'auth', token: sessionToken, serverCode: getServerCode() }));
  };

  socket.onmessage = (ev) => {
    try {
      const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
      const type = String(msg.type || '');
      if (type === 'auth:ok') {
        if (Array.isArray(msg.helpRequests)) {
          helpRequestsCache = msg.helpRequests as HelpRequestItem[];
          emit(HELP_EVENT);
        }
        void fetchFriendsDirectory();
        if (currentRoomSlug) {
          socket.send(
            JSON.stringify({
              type: 'room:join',
              slug: currentRoomSlug,
              avatarConfig: exportAvatarSnapshot().config
            })
          );
        }
        return;
      }
      if (type === 'account:banned') {
        const reason = typeof msg.reason === 'string' ? msg.reason : 'Ditt konto är avstängt av ägaren.';
        forceLocalSignOut(`Avstängd: ${reason}`);
        return;
      }
      if (type === 'owner:kicked') {
        const reason = typeof msg.reason === 'string' ? msg.reason : 'Utsparkad av ägaren.';
        forceLocalSignOut(reason);
        return;
      }
      if (type === 'help:updated' && Array.isArray(msg.requests)) {
        helpRequestsCache = msg.requests as HelpRequestItem[];
        emit(HELP_EVENT);
        return;
      }
      if (type === 'server:announcement' && typeof msg.message === 'string') {
        activeAnnouncement = {
          fromUsername: String(msg.fromUsername || 'Ägaren'),
          senderRole:
            msg.senderRole === 'helper' || msg.senderRole === 'admin' || msg.senderRole === 'owner'
              ? msg.senderRole
              : undefined,
          message: msg.message,
          createdAt: String(msg.createdAt || new Date().toISOString())
        };
        emit(ANNOUNCE_EVENT);
        return;
      }
      if (type === 'owner:abuse' && msg.event && typeof msg.event === 'object') {
        activeAbuseEvent = msg.event as OwnerAbuseEvent;
        emit(ABUSE_EVENT);
        return;
      }
      if (type === 'friends:updated') {
        void fetchFriendsDirectory();
        return;
      }
      if (type === 'chat:history' && typeof msg.serverCode === 'string' && Array.isArray(msg.messages)) {
        const code = sanitizeServerCode(msg.serverCode);
        chatByServerMap.set(code, (msg.messages as ServerChatMessage[]).slice(-50));
        emit(CHAT_EVENT);
        return;
      }
      if (type === 'chat:message' && msg.message && typeof msg.message === 'object') {
        const chatMsg = msg.message as ServerChatMessage;
        const code = sanitizeServerCode(chatMsg.serverCode);
        const list = [...(chatByServerMap.get(code) ?? [])];
        if (!list.some((m) => m.id === chatMsg.id)) {
          list.push(chatMsg);
          if (list.length > 50) list.splice(0, list.length - 50);
          chatByServerMap.set(code, list);
        }
        peerChatBubbles.set(chatMsg.fromUsername.trim().toLowerCase(), {
          text: chatMsg.text,
          expiresAt: Date.now() + 6500
        });
        setTimeout(() => {
          emit(PEERS_EVENT);
        }, 6600);
        emit(CHAT_EVENT);
        emit(PEERS_EVENT);
        return;
      }
      if (type === 'players:online' && Array.isArray(msg.players)) {
        onlinePlayersCache = msg.players
          .filter((p): p is { username: string; slug: string | null } => Boolean(p && typeof p === 'object'))
          .map((p) => ({
            username: String(p.username),
            slug: typeof p.slug === 'string' ? p.slug : null
          }));
        emit(ONLINE_EVENT);
        if (
          friendsDirectoryCache.friends.length > 0 ||
          friendsDirectoryCache.incoming.length > 0 ||
          friendsDirectoryCache.outgoing.length > 0
        ) {
          void fetchFriendsDirectory();
        }
        return;
      }
      if (type === 'room:state' && typeof msg.slug === 'string' && Array.isArray(msg.peers)) {
        const myName = currentUsername?.toLowerCase() ?? '';
        const cap =
          typeof msg.maxSlots === 'number' && Number.isFinite(msg.maxSlots)
            ? Math.max(1, Math.min(12, Math.floor(msg.maxSlots)))
            : getGameMaxSlots(msg.slug);
        roomMaxSlotsMap.set(msg.slug, cap);
        if (typeof msg.yourSlot === 'number' && Number.isFinite(msg.yourSlot)) {
          roomSlotMap.set(msg.slug, Math.max(0, Math.min(cap - 1, Math.floor(msg.yourSlot))));
        }
        const others = (msg.peers as RemotePeerState[]).filter(
          (p) => p && typeof p.username === 'string' && p.username.toLowerCase() !== myName
        );
        roomPeersMap.set(msg.slug, others);
        emit(PEERS_EVENT);
        return;
      }
      if (type === 'gift:received' && msg.gift) {
        const gift = msg.gift as GiftItem;
        pendingGiftsCache = [gift, ...pendingGiftsCache.filter((g) => g.id !== gift.id)].slice(0, 25);
        if (msg.snapshot) {
          applyServerSnapshotToClient(msg.snapshot as ServerProgressSnapshot);
        }
        emit(GIFT_EVENT);
        return;
      }
      if (type === 'account:sync' && msg.snapshot) {
        applyServerSnapshotToClient(msg.snapshot as ServerProgressSnapshot, {
          protectRecentCoinsMs: 4000
        });
      }
    } catch {
      // Ignore malformed frame
    }
  };

  socket.onclose = () => {
    if (ws === socket) ws = null;
    if (sessionToken && !wsReconnectTimer) {
      wsReconnectTimer = setTimeout(() => {
        wsReconnectTimer = null;
        connectWebSocket();
      }, 2200);
    }
  };
}

function setupLocalSyncListeners() {
  if (listenersSetup || typeof window === 'undefined') return;
  listenersSetup = true;
  const handler = (ev: Event) => {
    const ce = ev as CustomEvent<{ skipCloudSync?: boolean }>;
    if (ce?.detail?.skipCloudSync) return;
    scheduleProgressSave();
  };
  window.addEventListener('math-economy-updated', handler);
  window.addEventListener('math-scores-updated', handler);
  window.addEventListener('math-garden-updated', handler);
}

export async function saveProgressNow(): Promise<void> {
  if (!sessionToken) return;
  try {
    const res = await fetch('/api/progress/save', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify({ snapshot: collectClientSnapshot() })
    });
    if (res.status === 403) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      forceLocalSignOut(data.error || 'Kontot är avstängt.');
    }
  } catch {
    // Ignore transient save errors
  }
}

export function scheduleProgressSave(): void {
  if (!sessionToken) return;
  if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    saveProgressNow();
  }, 650);
}

const AUTH_CHOOSER_FLAG = 'ahmad_account_chooser_open';

function applyAuthenticatedPayload(data: {
  token: string;
  user: {
    username: string;
    role?: StaffRole;
    isOwner?: boolean;
    isAdmin?: boolean;
    isHelper?: boolean;
    pendingGifts?: GiftItem[];
    snapshot?: ServerProgressSnapshot;
  };
}) {
  lastAuthNotice = null;
  sessionToken = data.token;
  currentUsername = data.user.username;
  setActiveAccountScope(data.user.username);
  try {
    sessionStorage.removeItem(AUTH_CHOOSER_FLAG);
    sessionStorage.setItem(TAB_SESSION_STORAGE_KEY, data.token);
    localStorage.setItem(SESSION_STORAGE_KEY, data.token);
  } catch {
    // Ignore storage errors
  }
  const effectiveRole: StaffRole = data.user.isOwner
    ? 'owner'
    : data.user.role || 'player';
  upsertSavedAccount({
    username: data.user.username,
    token: data.token,
    role: effectiveRole,
    lastUsedAt: Date.now()
  });

  pendingGiftsCache = Array.isArray(data.user.pendingGifts) ? data.user.pendingGifts : [];
  if (data.user.snapshot) {
    applyServerSnapshotToClient({
      ...data.user.snapshot,
      serverRole: data.user.role || data.user.snapshot.serverRole,
      isOwner: Boolean(data.user.isOwner || data.user.snapshot.isOwner),
      isHelper: Boolean(data.user.isHelper || data.user.snapshot.isHelper)
    });
  } else {
    setOwnerUnlocked(Boolean(data.user.isOwner));
  }
  connectWebSocket();
  emit(AUTH_EVENT);
  emit(GIFT_EVENT);
}

function getTabInitialToken(): string | null {
  try {
    const tabTok = sessionStorage.getItem(TAB_SESSION_STORAGE_KEY);
    if (tabTok && tabTok.trim()) return tabTok.trim();
    const sharedTok = localStorage.getItem(SESSION_STORAGE_KEY);
    if (sharedTok && sharedTok.trim()) {
      sessionStorage.setItem(TAB_SESSION_STORAGE_KEY, sharedTok.trim());
      return sharedTok.trim();
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

async function fetchMeWithTimeout(token?: string | null): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 2800);
  try {
    return await fetch('/api/auth/me', {
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'X-Requested-With': 'AhmadClient',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function tryAutoRestoreSession(tokenOverride?: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const isExplicitSwitch = Boolean(tokenOverride && tokenOverride.trim());
  const savedToken = tokenOverride?.trim() || getTabInitialToken();
  const chooserOpen = !isExplicitSwitch && (() => {
    try {
      return sessionStorage.getItem(AUTH_CHOOSER_FLAG) === '1';
    } catch {
      return false;
    }
  })();

  if (!savedToken && chooserOpen) {
    isSessionChecking = false;
    emit(AUTH_EVENT);
    return false;
  }

  // Show loading indicator only when verifying a saved token/explicit switch;
  // when checking cookie silently without a stored token, keep AuthGateScreen interactive immediately.
  if (savedToken) {
    isSessionChecking = true;
    emit(AUTH_EVENT);
  }
  setupLocalSyncListeners();

  try {
    if (savedToken) {
      const res = await fetchMeWithTimeout(savedToken);
      if (res.ok) {
        const data = (await res.json()) as {
          token?: string;
          user?: {
            username: string;
            role?: StaffRole;
            isOwner?: boolean;
            isAdmin?: boolean;
            isHelper?: boolean;
            pendingGifts?: GiftItem[];
            snapshot?: ServerProgressSnapshot;
          };
        };
        if (data?.user) {
          applyAuthenticatedPayload({
            token: data.token || savedToken,
            user: data.user
          });
          return true;
        }
      } else if (res.status === 401 || res.status === 403) {
        clearTabSessionToken(savedToken);
      } else {
        return false;
      }
    }

    // Fallback: restore via HttpOnly session cookie (survives iframe storage partitioning)
    if (!isExplicitSwitch && !chooserOpen) {
      const cookieRes = await fetchMeWithTimeout(null);
      if (cookieRes.ok) {
        const data = (await cookieRes.json()) as {
          token?: string;
          user?: {
            username: string;
            role?: StaffRole;
            isOwner?: boolean;
            isAdmin?: boolean;
            isHelper?: boolean;
            pendingGifts?: GiftItem[];
            snapshot?: ServerProgressSnapshot;
          };
        };
        if (data?.user && data?.token) {
          applyAuthenticatedPayload({
            token: data.token,
            user: data.user
          });
          return true;
        }
      }
    }
  } catch {
    // Timeout or transient network failure: fall back cleanly without deleting saved tokens
  } finally {
    isSessionChecking = false;
    emit(AUTH_EVENT);
  }
  return false;
}

export async function switchToSavedAccount(
  username: string
): Promise<{ ok: boolean; error?: string }> {
  const entry = getSavedAccounts().find(
    (a) => a.username.toLowerCase() === username.trim().toLowerCase()
  );
  if (!entry) {
    return { ok: false, error: 'Kontot hittades inte i listan.' };
  }
  if (sessionToken && currentUsername) {
    await saveProgressNow();
  }
  closeWebSocket();
  const ok = await tryAutoRestoreSession(entry.token);
  if (!ok) {
    return {
      ok: false,
      error: `Sessionen för ${entry.username} behöver loggas in igen — skriv ditt lösenord så sparas inloggningen.`
    };
  }
  return { ok: true };
}

if (typeof window !== 'undefined') {
  try {
    if (getTabInitialToken()) {
      isSessionChecking = true;
      void tryAutoRestoreSession();
    } else if (sessionStorage.getItem(AUTH_CHOOSER_FLAG) !== '1') {
      void tryAutoRestoreSession();
    }
  } catch {
    isSessionChecking = false;
  }
}

export async function enterAccount(
  username: string,
  password: string
): Promise<{ ok: boolean; error?: string }> {
  setupLocalSyncListeners();
  try {
    const res = await fetch('/api/auth/enter', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'AhmadClient'
      },
      body: JSON.stringify({
        username: username.trim(),
        password
      })
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || 'Kunde inte logga in.' };
    }
    applyAuthenticatedPayload(data);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Nätverksfel vid inloggning.' };
  }
}

export async function fetchOwnerStatus(): Promise<{ ownerClaimed: boolean; envManaged?: boolean }> {
  try {
    const res = await fetch('/api/owner/status', { cache: 'no-store' });
    if (!res.ok) return { ownerClaimed: true, envManaged: false };
    return (await res.json()) as { ownerClaimed: boolean; envManaged?: boolean };
  } catch {
    return { ownerClaimed: true, envManaged: false };
  }
}

export async function updateOwnerCredentials(payload: {
  currentPassword: string;
  newUsername: string;
  newPassword?: string;
}): Promise<{ ok: boolean; username?: string; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/owner/credentials', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'AhmadClient',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify({
        currentPassword: payload.currentPassword,
        newUsername: payload.newUsername.trim(),
        newPassword: payload.newPassword || ''
      })
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || 'Kunde inte ändra ägar-inloggning.' };
    }
    applyAuthenticatedPayload(data);
    return { ok: true, username: data.user?.username };
  } catch {
    return { ok: false, error: 'Nätverksfel vid uppdatering av ägar-inloggning.' };
  }
}

export async function claimOwnerAccount(
  username: string,
  password: string
): Promise<{ ok: boolean; error?: string }> {
  setupLocalSyncListeners();
  try {
    const res = await fetch('/api/owner/claim', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'AhmadClient'
      },
      body: JSON.stringify({
        username: username.trim(),
        password
      })
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || 'Kunde inte skapa Ägar-konto.' };
    }
    applyAuthenticatedPayload(data);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Nätverksfel vid Ägar-skapande.' };
  }
}

export async function registerAccount(
  username: string,
  password: string
): Promise<{ ok: boolean; error?: string }> {
  setupLocalSyncListeners();
  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'AhmadClient'
      },
      body: JSON.stringify({
        username: username.trim(),
        password
      })
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || 'Kunde inte skapa konto.' };
    }
    applyAuthenticatedPayload(data);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Nätverksfel vid registrering.' };
  }
}

export async function loginAccount(
  username: string,
  password: string
): Promise<{ ok: boolean; error?: string }> {
  setupLocalSyncListeners();
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'AhmadClient'
      },
      body: JSON.stringify({
        username: username.trim(),
        password
      })
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || 'Fel användarnamn eller lösenord.' };
    }
    applyAuthenticatedPayload(data);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Nätverksfel vid inloggning.' };
  }
}

export async function openAccountSwitcher(): Promise<void> {
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  await saveProgressNow();
  const prevTok = sessionToken;
  sessionToken = null;
  clearTabSessionToken(prevTok);
  try {
    sessionStorage.setItem(AUTH_CHOOSER_FLAG, '1');
  } catch {
    // Ignore
  }
  currentUsername = null;
  setActiveAccountScope(null);
  pendingGiftsCache = [];
  friendsDirectoryCache = { friends: [], incoming: [], outgoing: [] };
  friendSetLower.clear();
  chatByServerMap.clear();
  currentRoomSlug = null;
  lastAuthNotice = null;
  closeWebSocket();
  emit(AUTH_EVENT);
  emit(GIFT_EVENT);
  emit(FRIENDS_EVENT);
  emit(CHAT_EVENT);
}

export async function logoutAccount(): Promise<void> {
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  await saveProgressNow();
  const tok = sessionToken;
  const oldUsername = currentUsername;
  sessionToken = null;
  clearTabSessionToken(tok);
  try {
    sessionStorage.removeItem(AUTH_CHOOSER_FLAG);
  } catch {
    // Ignore
  }
  if (oldUsername) {
    removeSavedAccount(oldUsername);
  }
  currentUsername = null;
  setActiveAccountScope(null);
  pendingGiftsCache = [];
  friendsDirectoryCache = { friends: [], incoming: [], outgoing: [] };
  friendSetLower.clear();
  chatByServerMap.clear();
  currentRoomSlug = null;
  lastAuthNotice = null;
  setOwnerUnlocked(false);
  closeWebSocket();
  fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'X-Requested-With': 'AhmadClient',
      ...(tok ? { Authorization: `Bearer ${tok}` } : {})
    }
  }).catch(() => {});
  emit(AUTH_EVENT);
  emit(GIFT_EVENT);
  emit(FRIENDS_EVENT);
  emit(CHAT_EVENT);
}

export async function fetchPlayersDirectory(): Promise<OnlinePlayerInfo[]> {
  if (!sessionToken) return [];
  try {
    const res = await fetch('/api/players', {
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.players) ? data.players : [];
  } catch {
    return [];
  }
}

export async function fetchFriendsDirectory(): Promise<FriendsDirectoryState> {
  if (!sessionToken) return friendsDirectoryCache;
  try {
    const res = await fetch('/api/friends', {
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
    if (!res.ok) return friendsDirectoryCache;
    const data = (await res.json()) as Partial<FriendsDirectoryState>;
    applyFriendsState(data);
    return friendsDirectoryCache;
  } catch {
    return friendsDirectoryCache;
  }
}

export async function sendFriendRequest(
  username: string
): Promise<{ ok: boolean; status?: string; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/friends/request', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify({ username })
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error || 'Kunde inte skicka vänförfrågan.' };
    applyFriendsState(data);
    return { ok: true, status: data.status };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function respondFriendRequest(
  username: string,
  accept: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/friends/respond', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify({ username, accept })
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error || 'Kunde inte svara på förfrågan.' };
    applyFriendsState(data);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function removeFriend(
  username: string
): Promise<{ ok: boolean; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/friends/remove', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify({ username })
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error || 'Kunde inte ta bort vän.' };
    applyFriendsState(data);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export function subscribeServerChat(serverCode?: string): void {
  const code = sanitizeServerCode(serverCode || getServerCode());
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'chat:subscribe', serverCode: code }));
  }
}

export function sendServerChatMessage(text: string, serverCodeOverride?: string): boolean {
  const trimmed = text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 180);
  if (!trimmed || !ws || ws.readyState !== WebSocket.OPEN) return false;
  const code = sanitizeServerCode(serverCodeOverride || getServerCode());
  ws.send(
    JSON.stringify({
      type: 'chat:send',
      text: trimmed,
      serverCode: code,
      slug: currentRoomSlug
    })
  );
  return true;
}

export async function fetchOwnerUsers(): Promise<OwnerUserRow[]> {
  if (!sessionToken) return [];
  try {
    const res = await fetch('/api/owner/users', {
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.users) ? data.users : [];
  } catch {
    return [];
  }
}

export async function ownerBanUser(
  username: string,
  banned: boolean,
  reason?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/owner/ban', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify({ username, banned, reason })
    });
    const data = await res.json();
    return res.ok ? { ok: true } : { ok: false, error: data.error || 'Kunde inte ändra avstängning.' };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function ownerKickUser(
  username: string,
  reason?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/owner/kick', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify({ username, reason })
    });
    const data = await res.json();
    return res.ok ? { ok: true } : { ok: false, error: data.error || 'Kunde inte sparka ut spelaren.' };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function ownerSetRole(
  username: string,
  role: 'admin' | 'helper' | 'goliska_hattare' | 'player'
): Promise<{ ok: boolean; role?: StaffRole; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/owner/set-role', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify({ username, role })
    });
    const data = await res.json();
    return res.ok ? { ok: true, role: data.role } : { ok: false, error: data.error || 'Kunde inte ändra roll.' };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function ownerSetAdmin(
  username: string,
  isAdmin: boolean
): Promise<{ ok: boolean; error?: string }> {
  return ownerSetRole(username, isAdmin ? 'admin' : 'player');
}

export async function fetchStaffUsers(): Promise<OwnerUserRow[]> {
  if (!sessionToken) return [];
  try {
    const res = await fetch('/api/staff/users', {
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.users) ? data.users : [];
  } catch {
    return [];
  }
}

export async function staffKickUser(
  username: string,
  reason?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/staff/kick', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify({ username, reason })
    });
    const data = await res.json();
    return res.ok ? { ok: true } : { ok: false, error: data.error || 'Kunde inte sparka ut spelaren.' };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function staffAnnounce(message: string): Promise<{ ok: boolean; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/staff/announce', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify({ message })
    });
    const data = await res.json();
    return res.ok ? { ok: true } : { ok: false, error: data.error || 'Kunde inte skicka utrop.' };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function staffHelpGrant(payload: {
  username: string;
  kind: 'coins' | 'gardenGold';
  amount: number;
}): Promise<{ ok: boolean; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/staff/help-grant', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    return res.ok ? { ok: true } : { ok: false, error: data.error || 'Kunde inte skicka hjälp-bonus.' };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function staffHelpTip(payload: {
  message: string;
  targetUsername?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/staff/help-tip', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    return res.ok ? { ok: true } : { ok: false, error: data.error || 'Kunde inte skicka hjälptips.' };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function fetchHelpRequests(): Promise<HelpRequestItem[]> {
  if (!sessionToken) return [];
  try {
    const res = await fetch('/api/help/requests', {
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (Array.isArray(data.requests)) {
      helpRequestsCache = data.requests;
      emit(HELP_EVENT);
      return data.requests;
    }
    return [];
  } catch {
    return [];
  }
}

export async function requestPlayerHelp(payload: {
  message: string;
  slug?: string | null;
  serverCode?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/help/request', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error || 'Kunde inte skicka hjälpförfrågan.' };
    void fetchHelpRequests();
    return { ok: true };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function resolveHelpRequest(id: string): Promise<{ ok: boolean; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/help/resolve', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify({ id })
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error || 'Kunde inte markera som löst.' };
    void fetchHelpRequests();
    return { ok: true };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function ownerGrantCoins(payload: {
  username?: string;
  allOnline?: boolean;
  coins: number;
}): Promise<{ ok: boolean; count?: number; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/owner/grant', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    return res.ok
      ? { ok: true, count: Number(data.count || 1) }
      : { ok: false, error: data.error || 'Kunde inte ge mynt.' };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function ownerAnnounce(
  message: string
): Promise<{ ok: boolean; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/owner/announce', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify({ message })
    });
    const data = await res.json();
    return res.ok ? { ok: true } : { ok: false, error: data.error || 'Kunde inte skicka utrop.' };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function triggerOwnerAdminAbuse(payload: {
  eventId: AdminAbuseEventId;
  label: string;
  scope: 'room' | 'global';
  targetSlug?: string;
  serverCode?: string;
  gameCmd?: string;
  durationSec?: number;
}): Promise<{ ok: boolean; recipients?: number; event?: OwnerAbuseEvent; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  try {
    const res = await fetch('/api/owner/admin-abuse', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || 'Kunde inte starta Admin Abuse.' };
    }
    if (data.event) {
      activeAbuseEvent = data.event as OwnerAbuseEvent;
      emit(ABUSE_EVENT);
    }
    return { ok: true, recipients: Number(data.recipients || 0), event: data.event };
  } catch {
    return { ok: false, error: 'Nätverksfel.' };
  }
}

export async function sendGiftTransaction(payload: {
  toUsername: string;
  kind: 'coins' | 'item' | 'gardenGold' | 'gardenSeed';
  amount?: number;
  itemId?: string;
  itemLabel?: string;
  cropIndex?: number;
  cropLabel?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!sessionToken) return { ok: false, error: 'Inte inloggad.' };
  await saveProgressNow();
  try {
    const res = await fetch('/api/gift', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || 'Kunde inte skicka gåvan.' };
    }
    if (data.snapshot) {
      applyServerSnapshotToClient(data.snapshot);
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Nätverksfel vid gåva.' };
  }
}

export async function acknowledgeGifts(): Promise<void> {
  pendingGiftsCache = [];
  emit(GIFT_EVENT);
  if (!sessionToken) return;
  try {
    await fetch('/api/gifts/ack', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
  } catch {
    // Ignore
  }
}

export async function fetchActiveServers(): Promise<ActiveServerInfo[]> {
  try {
    const headers: Record<string, string> = {};
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
    const res = await fetch('/api/servers/active', { headers });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.servers) ? data.servers : [];
  } catch {
    return [];
  }
}

export function joinGameRoom(slug: string, codeOverride?: string): void {
  if (getGameMaxSlots(slug) <= 1) {
    if (currentRoomSlug) {
      leaveGameRoom(currentRoomSlug);
    }
    return;
  }
  const fullSlug = getFullRoomSlug(slug, codeOverride);
  currentRoomSlug = fullSlug;
  if (ws && ws.readyState === WebSocket.OPEN) {
    const gardenJson = getLocalGardenJson();
    ws.send(
      JSON.stringify({
        type: 'room:join',
        slug: fullSlug,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        avatarConfig: exportAvatarSnapshot().config,
        gardenPlots: Array.isArray(gardenJson.plots) ? gardenJson.plots : undefined
      })
    );
  }
}

export function sendGardenPlotsSync(
  plots: Array<{ plantIdx: number; stage: number; mutation: string }>
): void {
  if (!ws || ws.readyState !== WebSocket.OPEN || !currentRoomSlug) return;
  ws.send(
    JSON.stringify({
      type: 'room:garden-sync',
      plots
    })
  );
}

let lastCoopSyncMs = 0;
export function sendCoopStateSync(state: Record<string, unknown>, force = false): void {
  if (!ws || ws.readyState !== WebSocket.OPEN || !currentRoomSlug) return;
  const now = performance.now();
  if (!force && now - lastCoopSyncMs < 450) return;
  lastCoopSyncMs = now;
  ws.send(
    JSON.stringify({
      type: 'room:coop-sync',
      state
    })
  );
}

export function leaveGameRoom(slug?: string): void {
  if (slug) {
    const full = slug.includes(':') ? slug : getFullRoomSlug(slug);
    if (currentRoomSlug === full || currentRoomSlug?.startsWith(`${slug}:`)) {
      currentRoomSlug = null;
    }
  } else {
    currentRoomSlug = null;
  }
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'room:leave' }));
  }
}

let lastSentPoseMs = 0;
export function sendPlayerPose(slug: string, x: number, y: number, z: number, yaw: number): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const fullSlug = slug.includes(':') ? slug : getFullRoomSlug(slug);
  const now = performance.now();
  if (now - lastSentPoseMs < 75) return;
  lastSentPoseMs = now;
  ws.send(
    JSON.stringify({
      type: 'room:move',
      slug: fullSlug,
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
      z: Math.round(z * 100) / 100,
      yaw: Math.round(yaw * 100) / 100
    })
  );
}

export function getRoomPeers(slug: string): RemotePeerState[] {
  const fullSlug = slug.includes(':') ? slug : getFullRoomSlug(slug);
  return roomPeersMap.get(fullSlug) ?? [];
}

export function getMyRoomSlot(slug: string): number {
  const fullSlug = slug.includes(':') ? slug : getFullRoomSlug(slug);
  return roomSlotMap.get(fullSlug) ?? 0;
}

export function getRoomMaxSlots(slug: string): number {
  const fullSlug = slug.includes(':') ? slug : getFullRoomSlug(slug);
  return roomMaxSlotsMap.get(fullSlug) ?? getGameMaxSlots(slug);
}

export function getAuthenticatedUsername(): string | null {
  return currentUsername;
}

export function getLastAuthNotice(): string | null {
  return lastAuthNotice;
}

export function clearServerAnnouncement(): void {
  activeAnnouncement = null;
  emit(ANNOUNCE_EVENT);
}

export function useAuthSession(): {
  isLoggedIn: boolean;
  username: string | null;
  isRestoring: boolean;
} {
  const [state, setState] = useState(() => ({
    isLoggedIn: Boolean(sessionToken && currentUsername),
    username: currentUsername,
    isRestoring: isSessionChecking
  }));

  useEffect(() => {
    const sync = () => {
      setState({
        isLoggedIn: Boolean(sessionToken && currentUsername),
        username: currentUsername,
        isRestoring: isSessionChecking
      });
    };
    sync();
    window.addEventListener(AUTH_EVENT, sync);
    return () => window.removeEventListener(AUTH_EVENT, sync);
  }, []);

  return state;
}

export function useOnlinePlayers(): Array<{ username: string; slug: string | null; serverCode?: string }> {
  const [list, setList] = useState(onlinePlayersCache);
  useEffect(() => {
    const sync = () => setList([...onlinePlayersCache]);
    window.addEventListener(ONLINE_EVENT, sync);
    return () => window.removeEventListener(ONLINE_EVENT, sync);
  }, []);
  return list;
}

export function useRoomPeers(slug: string): RemotePeerState[] {
  const [peers, setPeers] = useState<RemotePeerState[]>(() => getRoomPeers(slug));
  useEffect(() => {
    const sync = () => setPeers([...getRoomPeers(slug)]);
    sync();
    window.addEventListener(PEERS_EVENT, sync);
    window.addEventListener(SERVER_CODE_EVENT, sync);
    return () => {
      window.removeEventListener(PEERS_EVENT, sync);
      window.removeEventListener(SERVER_CODE_EVENT, sync);
    };
  }, [slug]);
  return peers;
}

export function useMyRoomSlot(slug: string): number {
  const [slot, setSlot] = useState<number>(() => getMyRoomSlot(slug));
  useEffect(() => {
    const sync = () => setSlot(getMyRoomSlot(slug));
    sync();
    window.addEventListener(PEERS_EVENT, sync);
    window.addEventListener(SERVER_CODE_EVENT, sync);
    return () => {
      window.removeEventListener(PEERS_EVENT, sync);
      window.removeEventListener(SERVER_CODE_EVENT, sync);
    };
  }, [slug]);
  return slot;
}

export function useServerCode(): string {
  const [code, setCode] = useState(() => getServerCode());
  useEffect(() => {
    const sync = () => setCode(getServerCode());
    window.addEventListener(SERVER_CODE_EVENT, sync);
    return () => window.removeEventListener(SERVER_CODE_EVENT, sync);
  }, []);
  return code;
}

export function useGiftAlerts(): GiftItem[] {
  const [gifts, setGifts] = useState<GiftItem[]>(pendingGiftsCache);
  useEffect(() => {
    const sync = () => setGifts([...pendingGiftsCache]);
    window.addEventListener(GIFT_EVENT, sync);
    return () => window.removeEventListener(GIFT_EVENT, sync);
  }, []);
  return gifts;
}

export function useServerAnnouncement(): ServerAnnouncement | null {
  const [ann, setAnn] = useState<ServerAnnouncement | null>(activeAnnouncement);
  useEffect(() => {
    const sync = () => setAnn(activeAnnouncement);
    window.addEventListener(ANNOUNCE_EVENT, sync);
    return () => window.removeEventListener(ANNOUNCE_EVENT, sync);
  }, []);
  return ann;
}

export function useHelpRequests(): HelpRequestItem[] {
  const [list, setList] = useState<HelpRequestItem[]>(helpRequestsCache);
  useEffect(() => {
    const sync = () => setList([...helpRequestsCache]);
    window.addEventListener(HELP_EVENT, sync);
    return () => window.removeEventListener(HELP_EVENT, sync);
  }, []);
  return list;
}

export function useRoomMaxSlots(slug: string): number {
  const [maxSlots, setMaxSlots] = useState<number>(() => getRoomMaxSlots(slug));
  useEffect(() => {
    const sync = () => setMaxSlots(getRoomMaxSlots(slug));
    sync();
    window.addEventListener(PEERS_EVENT, sync);
    window.addEventListener(SERVER_CODE_EVENT, sync);
    return () => {
      window.removeEventListener(PEERS_EVENT, sync);
      window.removeEventListener(SERVER_CODE_EVENT, sync);
    };
  }, [slug]);
  return maxSlots;
}

export function useOwnerAbuseEvent(): OwnerAbuseEvent | null {
  const [ev, setEv] = useState<OwnerAbuseEvent | null>(() => {
    if (!activeAbuseEvent || activeAbuseEvent.expiresAt <= Date.now()) return null;
    return activeAbuseEvent;
  });

  useEffect(() => {
    const sync = () => {
      if (!activeAbuseEvent || activeAbuseEvent.expiresAt <= Date.now()) {
        setEv(null);
      } else {
        setEv(activeAbuseEvent);
      }
    };
    sync();
    window.addEventListener(ABUSE_EVENT, sync);
    const timer = setInterval(() => {
      if (activeAbuseEvent && activeAbuseEvent.expiresAt <= Date.now()) {
        activeAbuseEvent = null;
        setEv(null);
      }
    }, 500);
    return () => {
      window.removeEventListener(ABUSE_EVENT, sync);
      clearInterval(timer);
    };
  }, []);

  return ev;
}

export function useFriendsDirectory(): FriendsDirectoryState {
  const [state, setState] = useState<FriendsDirectoryState>(friendsDirectoryCache);
  useEffect(() => {
    const sync = () =>
      setState({
        friends: [...friendsDirectoryCache.friends],
        incoming: [...friendsDirectoryCache.incoming],
        outgoing: [...friendsDirectoryCache.outgoing]
      });
    sync();
    if (sessionToken) {
      void fetchFriendsDirectory();
    }
    window.addEventListener(FRIENDS_EVENT, sync);
    window.addEventListener(AUTH_EVENT, sync);
    return () => {
      window.removeEventListener(FRIENDS_EVENT, sync);
      window.removeEventListener(AUTH_EVENT, sync);
    };
  }, []);
  return state;
}

export function useServerChat(serverCodeOverride?: string): {
  messages: ServerChatMessage[];
  serverCode: string;
} {
  const activeCode = useServerCode();
  const code = sanitizeServerCode(serverCodeOverride || activeCode);
  const [messages, setMessages] = useState<ServerChatMessage[]>(() => chatByServerMap.get(code) ?? []);

  useEffect(() => {
    const sync = () => setMessages([...(chatByServerMap.get(code) ?? [])]);
    sync();
    subscribeServerChat(code);
    window.addEventListener(CHAT_EVENT, sync);
    return () => window.removeEventListener(CHAT_EVENT, sync);
  }, [code]);

  return { messages, serverCode: code };
}

