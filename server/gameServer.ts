import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type http from 'http';
import type { Express, Request, Response, NextFunction } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  TursoUserStore,
  hashPasswordBcrypt,
  isBcryptHash,
  verifyPasswordAny,
  type TursoUserRow
} from './tursoDb';

export interface GardenSavePayload {
  gold: number;
  seeds: number[];
  basket?: number[];
  basketValue?: number;
  pets: unknown[];
  upgrades?: Record<string, boolean>;
  plots: unknown[];
  rebirths?: number;
  infiniteUnlocked?: boolean;
}

export const GARDEN_CROP_COUNT = 36;

export type StaffRole = 'owner' | 'admin' | 'helper' | 'goliska_hattare' | 'player';

export interface HelpRequestRecord {
  id: string;
  fromUsername: string;
  fromUsernameKey: string;
  message: string;
  slug: string | null;
  serverCode: string;
  status: 'open' | 'resolved';
  helpedBy?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface StealSaveSlotPayload {
  name: string;
  mutation: string;
  traits: string[];
}

export interface StealSavePayload {
  cash: number;
  rebirths: number;
  speedLevel: number;
  shieldLevel: number;
  batLevel: number;
  slots: StealSaveSlotPayload[];
}

export interface UserProgressSnapshot {
  coins: number;
  owned: string[];
  config: Record<string, unknown>;
  isAdmin: boolean;
  isHelper?: boolean;
  serverRole?: StaffRole;
  isOwner?: boolean;
  ownerAllSeedsStock?: boolean;
  ownerForceMutations?: boolean;
  godMode: boolean;
  speedBoost: boolean;
  noMathMode: boolean;
  gardenSave: GardenSavePayload;
  stealSave?: StealSavePayload;
  bestScores: Record<string, number>;
  gameStats: Record<string, unknown>;
}

export interface GiftRecord {
  id: string;
  fromUsername: string;
  kind: 'coins' | 'item' | 'gardenGold' | 'gardenSeed';
  label: string;
  amount?: number;
  itemId?: string;
  cropIndex?: number;
  createdAt: string;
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

function normalizeServerCode(raw: unknown): string {
  if (typeof raw !== 'string') return 'OFFICIELL';
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
  return cleaned.length >= 2 ? cleaned : 'OFFICIELL';
}

interface StoredUserRecord {
  usernameKey: string;
  username: string;
  salt: string;
  passwordHash: string;
  isOwner?: boolean;
  role?: StaffRole;
  banned?: boolean;
  banReason?: string;
  createdAt: string;
  updatedAt: string;
  snapshot: UserProgressSnapshot;
  pendingGifts: GiftRecord[];
  friends?: string[];
  friendRequestsIn?: string[];
  friendRequestsOut?: string[];
}

interface UsersDatabaseFile {
  users: Record<string, StoredUserRecord>;
  sessions?: Record<string, AuthSession>;
  ownerRotatedEnvFingerprint?: string;
}

interface AuthSession {
  usernameKey: string;
  expiresAt: number;
}

export interface AuthenticatedRequest extends Request {
  authUsernameKey?: string;
  authUser?: StoredUserRecord;
  authToken?: string;
  authSource?: 'bearer' | 'cookie';
}

interface LiveWsClient {
  id: string;
  ws: WebSocket;
  authenticated: boolean;
  usernameKey: string;
  displayUsername: string;
  slug: string | null;
  serverCode: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  avatarConfig: Record<string, unknown> | null;
  gardenSlot?: number;
  gardenPlots?: Array<{ plantIdx: number; stage: number; mutation: string }>;
  coopState?: Record<string, unknown>;
  lastBroadcastMs: number;
  lastChatMs: number;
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
  'flappy-3x3': 1,
  'steal-brainrot-3x3': 6
};

export function getMaxSlotsForRoom(rawSlug: string | null | undefined): number {
  if (!rawSlug) return 4;
  const idx = rawSlug.indexOf(':');
  const base = idx === -1 ? rawSlug : rawSlug.slice(0, idx);
  return GAME_MAX_SLOTS[base] ?? 6;
}

export type AdminAbuseEventId =
  | 'disco-party'
  | 'cosmic-rain'
  | 'lucky-shower'
  | 'super-chaos'
  | 'boss-event'
  | 'game-special'
  | 'taco-rain'
  | 'crab-raid'
  | 'winter-blizzard'
  | 'mutation-frenzy'
  | 'ahmad-snap';

const VALID_ABUSE_EVENTS = new Set<string>([
  'disco-party',
  'cosmic-rain',
  'lucky-shower',
  'super-chaos',
  'boss-event',
  'game-special',
  'taco-rain',
  'crab-raid',
  'winter-blizzard',
  'mutation-frenzy',
  'ahmad-snap'
]);

export interface OwnerAbuseEventRecord {
  id: string;
  eventId: AdminAbuseEventId;
  label: string;
  scope: 'room' | 'global';
  targetSlug?: string;
  serverCode?: string;
  gameCmd?: string;
  song?: string;
  mutation?: string;
  traits?: string[];
  snapActivated?: boolean;
  durationSec: number;
  fromUsername: string;
  createdAt: number;
  expiresAt: number;
}

function sanitizeCoopValue(v: unknown, depth = 0): unknown {
  if (v === null || v === undefined) return null;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;
  if (typeof v === 'string') return v.slice(0, 48);
  if (depth >= 2) return null;
  if (Array.isArray(v)) {
    return v.slice(0, 20).map((item) => sanitizeCoopValue(item, depth + 1));
  }
  if (typeof v === 'object') {
    const out: Record<string, unknown> = {};
    let count = 0;
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (count >= 12) break;
      if (typeof k === 'string' && k.length <= 32) {
        out[k] = sanitizeCoopValue(val, depth + 1);
        count++;
      }
    }
    return out;
  }
  return null;
}

function sanitizeCoopState(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, unknown> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 20) break;
    if (typeof k === 'string' && k.length > 0 && k.length <= 32) {
      out[k] = sanitizeCoopValue(v, 0);
      count++;
    }
  }
  return out;
}

const VALID_GARDEN_MUTATIONS = new Set([
  'none',
  'wet',
  'frozen',
  'gold',
  'shocked',
  'rainbow',
  'meteor',
  'cosmic',
  'winter',
  'taco',
  'crabbed',
  'void',
  'ahmad'
]);

function sanitizeGardenPlots(
  raw: unknown
): Array<{ plantIdx: number; stage: number; mutation: string }> {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 12).map((item) => {
    const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const pRaw = Number(obj.plantIdx);
    const plantIdx = Number.isFinite(pRaw) ? Math.max(-1, Math.min(GARDEN_CROP_COUNT - 1, Math.floor(pRaw))) : -1;
    const sRaw = Number(obj.stage);
    const stage = Number.isFinite(sRaw) ? Math.max(0, Math.min(3, Math.floor(sRaw))) : 0;
    const mutStr = typeof obj.mutation === 'string' && VALID_GARDEN_MUTATIONS.has(obj.mutation)
      ? obj.mutation
      : 'none';
    return { plantIdx, stage, mutation: mutStr };
  });
}

const USERNAME_RE = /^[a-zA-Z0-9_-]{2,24}$/;
const STARTER_OWNED_ITEMS = new Set([
  'skin-yellow',
  'skin-light',
  'shirt-blue',
  'shirt-red',
  'pants-jeans',
  'pants-dark',
  'face-smile',
  'hat-none',
  'gear-none'
]);
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function defaultSnapshot(): UserProgressSnapshot {
  return {
    coins: 50,
    owned: Array.from(STARTER_OWNED_ITEMS),
    config: {
      skinId: 'skin-yellow',
      shirtId: 'shirt-blue',
      pantsId: 'pants-jeans',
      faceId: 'face-smile',
      hatId: 'hat-none',
      gearId: 'gear-none'
    },
    isAdmin: false,
    isHelper: false,
    serverRole: 'player',
    isOwner: false,
    ownerAllSeedsStock: false,
    ownerForceMutations: false,
    godMode: false,
    speedBoost: false,
    noMathMode: false,
    gardenSave: {
      gold: 15,
      seeds: Array.from({ length: GARDEN_CROP_COUNT }, (_, i) => (i === 0 ? 2 : i === 1 ? 1 : 0)),
      basket: Array.from({ length: GARDEN_CROP_COUNT }, () => 0),
      basketValue: 0,
      pets: [],
      upgrades: {
        boots: false,
        pond: false,
        can: false,
        sprinkler: false,
        totem: false,
        duplicator: false,
        greenhouse: false,
        fertilizer: false,
        quantumcan: false,
        infinitycore: false
      },
      plots: [],
      rebirths: 0,
      infiniteUnlocked: false
    },
    stealSave: {
      cash: 120,
      rebirths: 0,
      speedLevel: 0,
      shieldLevel: 0,
      batLevel: 0,
      slots: []
    },
    bestScores: {},
    gameStats: {}
  };
}

function clampNonNegInt(n: unknown, max = 999_999_999, fallback = 0): number {
  const num = Number(n);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.min(max, Math.floor(num));
}

function sanitizeSnapshot(
  raw: unknown,
  existing?: UserProgressSnapshot,
  isOwnerAccount = false,
  serverRole: StaffRole = isOwnerAccount ? 'owner' : 'player'
): UserProgressSnapshot {
  const base = existing ? structuredClone(existing) : defaultSnapshot();
  const effectiveRole: StaffRole = isOwnerAccount ? 'owner' : serverRole;
  const isOfficialAdmin = effectiveRole === 'owner' || effectiveRole === 'admin';
  const isOfficialHelper = isOfficialAdmin || effectiveRole === 'helper';

  if (raw && typeof raw === 'object') {
    const r = raw as Record<string, unknown>;

    if ('coins' in r) base.coins = clampNonNegInt(r.coins, 999_999_999, base.coins);
    if (Array.isArray(r.owned)) {
      const cleanOwned = Array.from(
        new Set(
          r.owned
            .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 64)
            .slice(0, 1500)
        )
      );
      for (const starter of STARTER_OWNED_ITEMS) {
        if (!cleanOwned.includes(starter)) cleanOwned.push(starter);
      }
      base.owned = cleanOwned;
    }
    if (r.config && typeof r.config === 'object') {
      const cfg = r.config as Record<string, unknown>;
      const sanitizedCfg: Record<string, unknown> = {};
      for (const k of ['skinId', 'shirtId', 'pantsId', 'faceId', 'hatId', 'gearId']) {
        if (typeof cfg[k] === 'string' && cfg[k].length <= 64) {
          sanitizedCfg[k] = cfg[k];
        } else if (k in base.config) {
          sanitizedCfg[k] = base.config[k];
        }
      }
      base.config = sanitizedCfg;
    }
    if (isOfficialAdmin) {
      if (typeof r.godMode === 'boolean') base.godMode = r.godMode;
      if (typeof r.speedBoost === 'boolean') base.speedBoost = r.speedBoost;
      if (typeof r.noMathMode === 'boolean') base.noMathMode = r.noMathMode;
    } else {
      base.godMode = false;
      base.speedBoost = false;
      base.noMathMode = false;
    }

    if (effectiveRole === 'owner') {
      if (typeof r.ownerAllSeedsStock === 'boolean') base.ownerAllSeedsStock = r.ownerAllSeedsStock;
      if (typeof r.ownerForceMutations === 'boolean') base.ownerForceMutations = r.ownerForceMutations;
    } else {
      base.ownerAllSeedsStock = false;
      base.ownerForceMutations = false;
    }

    if (r.gardenSave && typeof r.gardenSave === 'object') {
      const g = r.gardenSave as Record<string, unknown>;
      const seedsRaw = Array.isArray(g.seeds) ? g.seeds : base.gardenSave.seeds;
      const seeds = Array.from({ length: GARDEN_CROP_COUNT }, (_, i) => clampNonNegInt(seedsRaw[i], 99999, 0));
      const basketRaw = Array.isArray(g.basket) ? g.basket : base.gardenSave.basket ?? [];
      const basket = Array.from({ length: GARDEN_CROP_COUNT }, (_, i) => clampNonNegInt(basketRaw[i], 99999, 0));
      const upgradesRaw =
        g.upgrades && typeof g.upgrades === 'object' ? (g.upgrades as Record<string, unknown>) : {};
      base.gardenSave = {
        gold: clampNonNegInt(g.gold, 1_000_000_000_000_000, base.gardenSave.gold),
        seeds,
        basket,
        basketValue: clampNonNegInt(g.basketValue, 1_000_000_000_000_000, base.gardenSave.basketValue ?? 0),
        pets: Array.isArray(g.pets)
          ? g.pets.filter((x): x is string => typeof x === 'string' && x.length <= 24).slice(0, 48)
          : base.gardenSave.pets,
        upgrades: {
          boots: Boolean(upgradesRaw.boots),
          pond: Boolean(upgradesRaw.pond),
          can: Boolean(upgradesRaw.can),
          sprinkler: Boolean(upgradesRaw.sprinkler),
          totem: Boolean(upgradesRaw.totem),
          duplicator: Boolean(upgradesRaw.duplicator),
          greenhouse: Boolean(upgradesRaw.greenhouse),
          fertilizer: Boolean(upgradesRaw.fertilizer),
          quantumcan: Boolean(upgradesRaw.quantumcan),
          infinitycore: Boolean(upgradesRaw.infinitycore)
        },
        plots: Array.isArray(g.plots) ? g.plots.slice(0, 24) : base.gardenSave.plots,
        rebirths: clampNonNegInt(g.rebirths, 1000, base.gardenSave.rebirths ?? 0),
        infiniteUnlocked: Boolean(g.infiniteUnlocked)
      };
    }

    if (r.stealSave && typeof r.stealSave === 'object') {
      const st = r.stealSave as Record<string, unknown>;
      const prev = base.stealSave ?? {
        cash: 120,
        rebirths: 0,
        speedLevel: 0,
        shieldLevel: 0,
        batLevel: 0,
        slots: []
      };
      const cleanSlots: StealSaveSlotPayload[] = Array.isArray(st.slots)
        ? st.slots
            .slice(0, 24)
            .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
            .map((s) => ({
              name: typeof s.name === 'string' ? s.name.slice(0, 64) : 'Noobini Pizzanini',
              mutation: typeof s.mutation === 'string' && s.mutation.length <= 24 ? s.mutation : 'none',
              traits: Array.isArray(s.traits)
                ? s.traits.filter((t): t is string => typeof t === 'string' && t.length <= 24).slice(0, 12)
                : []
            }))
        : prev.slots;
      base.stealSave = {
        cash: clampNonNegInt(st.cash, 999_999_999_999, prev.cash),
        rebirths: clampNonNegInt(st.rebirths, 1000, prev.rebirths),
        speedLevel: clampNonNegInt(st.speedLevel, 250, prev.speedLevel),
        shieldLevel: clampNonNegInt(st.shieldLevel, 250, prev.shieldLevel),
        batLevel: clampNonNegInt(st.batLevel, 250, prev.batLevel),
        slots: cleanSlots
      };
    }

    if (r.bestScores && typeof r.bestScores === 'object') {
      const cleanScores: Record<string, number> = {};
      for (const [k, v] of Object.entries(r.bestScores as Record<string, unknown>)) {
        if (typeof k === 'string' && k.length <= 48) {
          cleanScores[k] = clampNonNegInt(v, 999_999_999, 0);
        }
      }
      base.bestScores = cleanScores;
    }

    if (r.gameStats && typeof r.gameStats === 'object') {
      const cleanStats: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(r.gameStats as Record<string, unknown>)) {
        if (typeof k === 'string' && k.length <= 48 && v && typeof v === 'object') {
          const st = v as Record<string, unknown>;
          cleanStats[k] = {
            gamesPlayed: clampNonNegInt(st.gamesPlayed, 1_000_000, 0),
            totalCorrect: clampNonNegInt(st.totalCorrect, 10_000_000, 0),
            bestStreak: clampNonNegInt(st.bestStreak, 1_000_000, 0)
          };
        }
      }
      base.gameStats = cleanStats;
    }
  }

  // Server-authoritative role flags (clients can never elevate themselves to Owner/Admin/Helper)
  base.isOwner = effectiveRole === 'owner';
  base.serverRole = effectiveRole;
  base.isHelper = isOfficialHelper;
  base.isAdmin = isOfficialAdmin;

  return base;
}

function hashPassword(password: string, _salt?: string): string {
  return hashPasswordBcrypt(password);
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  return verifyPasswordAny(password, salt, storedHash);
}

function getEnvOwnerCredentials(): { username: string; password: string } | null {
  const username = String(process.env.OWNER_USERNAME || '').trim();
  const password = String(process.env.OWNER_PASSWORD || '');
  if (!username || !password) return null;
  return { username, password };
}

function getEnvOwnerFingerprint(creds: { username: string; password: string }): string {
  return crypto
    .createHash('sha256')
    .update(`${creds.username.trim().toLowerCase()}\0${creds.password}`)
    .digest('hex');
}

function matchesEnvOwner(rawUsername: string, password: string): boolean {
  const envOwner = getEnvOwnerCredentials();
  if (!envOwner) return false;
  if (rawUsername.trim().toLowerCase() !== envOwner.username.toLowerCase()) return false;
  const a = crypto.createHash('sha256').update(password).digest();
  const b = crypto.createHash('sha256').update(envOwner.password).digest();
  return crypto.timingSafeEqual(a, b);
}

const SESSION_COOKIE_NAME = 'ahmad_session';
const MAX_SESSIONS_PER_USER = 12;

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseCookies(req: Request): Record<string, string> {
  const raw = String(req.headers.cookie || '');
  if (!raw) return {};
  const out: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .toLowerCase()
    .split(',')[0]
    ?.trim();
  return proto === 'https';
}

function setAuthCookie(req: Request, res: Response, token: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly'
  ];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function clearAuthCookie(req: Request, res: Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly'
  ];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function extractAuthFromRequest(req: Request): {
  token: string;
  source: 'bearer' | 'cookie' | 'none';
} {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, source: 'bearer' };
  }
  const cookieTok = parseCookies(req)[SESSION_COOKIE_NAME];
  if (cookieTok && cookieTok.trim()) {
    return { token: cookieTok.trim(), source: 'cookie' };
  }
  return { token: '', source: 'none' };
}

function isTrustedCookieMutation(req: Request): boolean {
  const xrw = String(req.headers['x-requested-with'] || '').trim();
  if (xrw === 'AhmadClient') return true;
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    ?.trim()
    .toLowerCase();
  if (!hostHeader) return false;
  const originOrReferer = String(req.headers.origin || req.headers.referer || '').trim();
  if (!originOrReferer) return false;
  try {
    return new URL(originOrReferer).host.toLowerCase() === hostHeader;
  } catch {
    return false;
  }
}

export class GameAccountHub {
  private readonly dbPath: string;
  private readonly turso: TursoUserStore;
  private db: UsersDatabaseFile;
  private sessions = new Map<string, AuthSession>();
  private wsClients = new Map<string, LiveWsClient>();
  private helpRequests: HelpRequestRecord[] = [];
  private activeAbuseEvents = new Map<string, OwnerAbuseEventRecord>();
  private chatHistoryByServer = new Map<string, ServerChatMessage[]>();
  private wss: WebSocketServer | null = null;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.dbPath = path.join(dataDir, 'users_db.json');
    this.turso = new TursoUserStore(dataDir);
    this.db = { users: {}, sessions: {} };
  }

  private toTursoRow(u: StoredUserRecord): TursoUserRow {
    return {
      usernameKey: u.usernameKey,
      username: u.username,
      salt: u.salt || '',
      passwordHash: u.passwordHash,
      isOwner: Boolean(u.isOwner),
      role: u.role || 'player',
      banned: Boolean(u.banned),
      banReason: u.banReason,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      snapshotJson: JSON.stringify(u.snapshot || defaultSnapshot()),
      pendingGiftsJson: JSON.stringify(u.pendingGifts || []),
      friendsJson: JSON.stringify(u.friends || []),
      friendRequestsInJson: JSON.stringify(u.friendRequestsIn || []),
      friendRequestsOutJson: JSON.stringify(u.friendRequestsOut || [])
    };
  }

  private fromTursoRow(row: TursoUserRow): StoredUserRecord {
    const isOwner = Boolean(row.isOwner);
    const role = (row.role as StaffRole) || (isOwner ? 'owner' : 'player');
    let parsedSnap: unknown = undefined;
    try {
      parsedSnap = JSON.parse(row.snapshotJson);
    } catch {
      parsedSnap = undefined;
    }
    const safeParseList = <T>(raw: string): T[] => {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as T[]) : [];
      } catch {
        return [];
      }
    };
    return {
      usernameKey: row.usernameKey,
      username: row.username,
      salt: row.salt || '',
      passwordHash: row.passwordHash,
      isOwner,
      role,
      banned: Boolean(row.banned),
      banReason: row.banReason,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      snapshot: sanitizeSnapshot(parsedSnap, undefined, isOwner, role),
      pendingGifts: safeParseList<GiftRecord>(row.pendingGiftsJson),
      friends: safeParseList<string>(row.friendsJson),
      friendRequestsIn: safeParseList<string>(row.friendRequestsInJson),
      friendRequestsOut: safeParseList<string>(row.friendRequestsOutJson)
    };
  }

  public async init(): Promise<void> {
    await this.turso.initSchema();
    const rows = await this.turso.loadAllUsers();

    if (rows.length > 0) {
      const usersMap: Record<string, StoredUserRecord> = {};
      for (const r of rows) {
        usersMap[r.usernameKey] = this.fromTursoRow(r);
      }
      this.db.users = usersMap;
    } else {
      // One-time migration from legacy JSON file if it exists
      const legacy = this.loadLegacyJsonDb();
      this.db.users = legacy.users || {};
      for (const u of Object.values(this.db.users)) {
        await this.turso.upsertUser(this.toTursoRow(u));
      }
      if (legacy.ownerRotatedEnvFingerprint) {
        await this.turso.setMeta('ownerRotatedEnvFingerprint', legacy.ownerRotatedEnvFingerprint);
      }
    }

    const rotatedMeta = await this.turso.getMeta('ownerRotatedEnvFingerprint');
    if (rotatedMeta) {
      this.db.ownerRotatedEnvFingerprint = rotatedMeta;
    }

    if (this.db.ownerRotatedEnvFingerprint === 'pending') {
      const envOwner = getEnvOwnerCredentials();
      if (envOwner) {
        this.db.ownerRotatedEnvFingerprint = getEnvOwnerFingerprint(envOwner);
        await this.turso.setMeta('ownerRotatedEnvFingerprint', this.db.ownerRotatedEnvFingerprint);
      }
    }

    const validSessions = await this.turso.loadValidSessions(Date.now());
    this.sessions.clear();
    this.db.sessions = {};
    for (const s of validSessions) {
      const u = this.db.users[s.usernameKey];
      if (u && !u.banned) {
        const sess: AuthSession = { usernameKey: s.usernameKey, expiresAt: s.expiresAt };
        this.sessions.set(s.tokenHash, sess);
        this.db.sessions[s.tokenHash] = sess;
      } else {
        void this.turso.deleteSession(s.tokenHash).catch(() => {});
      }
    }

    console.log(
      `[Turso Auth] ${this.turso.isRemoteTurso ? 'Connected to TURSO_DATABASE_URL' : 'Using local libSQL file (set TURSO_DATABASE_URL for cloud Turso)'} — ${Object.keys(this.db.users).length} users loaded.`
    );
  }

  private resolveUserRole(user: StoredUserRecord): StaffRole {
    if (user.isOwner) return 'owner';
    if (user.role === 'admin') return 'admin';
    if (user.role === 'helper') return 'helper';
    if (user.role === 'goliska_hattare') return 'goliska_hattare';
    return 'player';
  }

  private publicVisibleRole(role: StaffRole): StaffRole {
    return role === 'goliska_hattare' ? 'player' : role;
  }

  private broadcastHelpRequests() {
    const packet = JSON.stringify({
      type: 'help:updated',
      requests: this.helpRequests.slice(0, 30)
    });
    for (const c of this.wsClients.values()) {
      if (c.authenticated && c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(packet);
      }
    }
  }

  private loadLegacyJsonDb(): UsersDatabaseFile {
    try {
      if (fs.existsSync(this.dbPath)) {
        const raw = fs.readFileSync(this.dbPath, 'utf-8');
        const parsed = JSON.parse(raw) as UsersDatabaseFile;
        if (parsed && parsed.users && typeof parsed.users === 'object') {
          return parsed;
        }
      }
    } catch (err) {
      console.error('Failed to read legacy users_db.json:', err);
    }
    return { users: {} };
  }

  private persistUser(user: StoredUserRecord): void {
    void this.turso.upsertUser(this.toTursoRow(user)).catch((err) => {
      console.error('Turso user save failed:', err);
    });
  }

  private persistDb(): void {
    for (const u of Object.values(this.db.users)) {
      this.persistUser(u);
    }
    if (this.db.ownerRotatedEnvFingerprint) {
      void this.turso
        .setMeta('ownerRotatedEnvFingerprint', this.db.ownerRotatedEnvFingerprint)
        .catch(() => {});
    }
  }

  private isEnvOwnerActive(): boolean {
    if (this.db.ownerRotatedEnvFingerprint === 'pending') return false;
    const envOwner = getEnvOwnerCredentials();
    if (!envOwner) return false;
    return this.db.ownerRotatedEnvFingerprint !== getEnvOwnerFingerprint(envOwner);
  }

  private hasAnyOwner(): boolean {
    if (this.isEnvOwnerActive()) return true;
    return Object.values(this.db.users).some((u) => Boolean(u.isOwner));
  }

  private hydratePersistedSessions(): boolean {
    let pruned = false;
    const now = Date.now();
    const rawSessions = this.db.sessions;
    if (!rawSessions || typeof rawSessions !== 'object') {
      this.db.sessions = {};
      return false;
    }
    const clean: Record<string, AuthSession> = {};
    for (const [tokenHash, sess] of Object.entries(rawSessions)) {
      if (
        sess &&
        typeof sess.usernameKey === 'string' &&
        typeof sess.expiresAt === 'number' &&
        sess.expiresAt > now &&
        this.db.users[sess.usernameKey] &&
        !this.db.users[sess.usernameKey].banned
      ) {
        clean[tokenHash] = sess;
        this.sessions.set(tokenHash, sess);
      } else {
        pruned = true;
      }
    }
    this.db.sessions = clean;
    return pruned;
  }

  private issueSession(usernameKey: string): string {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(token);
    const session: AuthSession = {
      usernameKey,
      expiresAt: Date.now() + SESSION_TTL_MS
    };
    if (!this.db.sessions || typeof this.db.sessions !== 'object') {
      this.db.sessions = {};
    }

    // Keep at most MAX_SESSIONS_PER_USER active persisted sessions per user
    const userSessions: Array<[string, number]> = [];
    for (const [hash, sess] of Object.entries(this.db.sessions)) {
      if (sess.usernameKey === usernameKey) {
        userSessions.push([hash, sess.expiresAt]);
      }
    }
    if (userSessions.length >= MAX_SESSIONS_PER_USER) {
      userSessions.sort((a, b) => a[1] - b[1]);
      const toEvict = userSessions.length - MAX_SESSIONS_PER_USER + 1;
      for (let i = 0; i < toEvict; i++) {
        const oldHash = userSessions[i][0];
        this.sessions.delete(oldHash);
        delete this.db.sessions[oldHash];
        void this.turso.deleteSession(oldHash).catch(() => {});
      }
    }

    this.sessions.set(tokenHash, session);
    this.db.sessions[tokenHash] = session;
    void this.turso.saveSession(tokenHash, usernameKey, session.expiresAt).catch((err) => {
      console.error('Turso saveSession failed:', err);
    });
    return token;
  }

  private revokeToken(token: string | undefined | null): void {
    if (!token) return;
    const trimmed = token.trim();
    if (!trimmed) return;
    const tokenHash = hashSessionToken(trimmed);
    this.sessions.delete(tokenHash);
    if (this.db.sessions && this.db.sessions[tokenHash]) {
      delete this.db.sessions[tokenHash];
    }
    void this.turso.deleteSession(tokenHash).catch(() => {});
  }

  private revokeUserSessions(usernameKey: string): void {
    for (const [tokHash, sess] of this.sessions.entries()) {
      if (sess.usernameKey === usernameKey) {
        this.sessions.delete(tokHash);
      }
    }
    if (this.db.sessions) {
      for (const [tokHash, sess] of Object.entries(this.db.sessions)) {
        if (sess.usernameKey === usernameKey) {
          delete this.db.sessions[tokHash];
        }
      }
    }
    void this.turso.deleteSessionsForUser(usernameKey).catch(() => {});
  }

  private resolveToken(token: string | undefined | null): StoredUserRecord | null {
    if (!token) return null;
    const trimmed = token.trim();
    if (!trimmed) return null;
    const tokenHash = hashSessionToken(trimmed);
    const sess = this.sessions.get(tokenHash);
    if (!sess) return null;
    const now = Date.now();
    if (sess.expiresAt < now) {
      this.sessions.delete(tokenHash);
      if (this.db.sessions && this.db.sessions[tokenHash]) {
        delete this.db.sessions[tokenHash];
      }
      void this.turso.deleteSession(tokenHash).catch(() => {});
      return null;
    }
    const user = this.db.users[sess.usernameKey] ?? null;
    if (!user) return null;
    // Sliding renewal when less than 20 days remain so returning players stay signed in
    if (sess.expiresAt - now < 20 * 24 * 60 * 60 * 1000) {
      sess.expiresAt = now + SESSION_TTL_MS;
      if (this.db.sessions) {
        this.db.sessions[tokenHash] = sess;
      }
      void this.turso.saveSession(tokenHash, sess.usernameKey, sess.expiresAt).catch(() => {});
    }
    return user;
  }

  private publicUserPayload(user: StoredUserRecord) {
    const role = this.resolveUserRole(user);
    const snap = sanitizeSnapshot(user.snapshot, user.snapshot, role === 'owner', role);
    user.snapshot = snap;
    return {
      username: user.username,
      role,
      isOwner: role === 'owner',
      isAdmin: role === 'owner' || role === 'admin',
      isHelper: role === 'owner' || role === 'admin' || role === 'helper',
      createdAt: user.createdAt,
      snapshot: snap,
      pendingGifts: user.pendingGifts
    };
  }

  private ensureEnvOwnerRecord(rawUsername: string, password: string): StoredUserRecord {
    const key = rawUsername.trim().toLowerCase();
    const now = new Date().toISOString();
    const existing = this.db.users[key];
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);

    if (existing) {
      existing.salt = salt;
      existing.passwordHash = passwordHash;
      existing.isOwner = true;
      existing.banned = false;
      existing.banReason = undefined;
      existing.snapshot = sanitizeSnapshot(existing.snapshot, existing.snapshot, true);
      existing.updatedAt = now;
      this.persistDb();
      return existing;
    }

    const record: StoredUserRecord = {
      usernameKey: key,
      username: rawUsername.trim(),
      salt,
      passwordHash,
      isOwner: true,
      banned: false,
      createdAt: now,
      updatedAt: now,
      snapshot: sanitizeSnapshot(undefined, undefined, true),
      pendingGifts: []
    };
    this.db.users[key] = record;
    this.persistDb();
    return record;
  }

  private getOnlineSummary() {
    const byUser = new Map<string, { username: string; slug: string | null; serverCode?: string }>();
    for (const c of this.wsClients.values()) {
      if (!c.authenticated) continue;
      const existing = byUser.get(c.usernameKey);
      if (!existing || c.slug) {
        let serverCode: string | undefined = c.serverCode || 'OFFICIELL';
        if (c.slug) {
          const idx = c.slug.indexOf(':');
          serverCode = idx === -1 ? 'OFFICIELL' : normalizeServerCode(c.slug.slice(idx + 1));
        }
        byUser.set(c.usernameKey, {
          username: c.displayUsername,
          slug: c.slug,
          serverCode
        });
      }
    }
    return Array.from(byUser.values());
  }

  private getFriendStatus(
    viewer: StoredUserRecord,
    targetKey: string
  ): 'friend' | 'incoming' | 'outgoing' | 'none' {
    if ((viewer.friends ?? []).includes(targetKey)) return 'friend';
    if ((viewer.friendRequestsIn ?? []).includes(targetKey)) return 'incoming';
    if ((viewer.friendRequestsOut ?? []).includes(targetKey)) return 'outgoing';
    return 'none';
  }

  private buildFriendsPayload(userKey: string) {
    const me = this.db.users[userKey];
    const online = this.getOnlineSummary();
    const onlineMap = new Map(online.map((o) => [o.username.toLowerCase(), o]));

    const mapKey = (targetKey: string) => {
      const target = this.db.users[targetKey];
      if (!target || target.banned) return null;
      const onInfo = onlineMap.get(targetKey);
      return {
        username: target.username,
        online: Boolean(onInfo),
        slug: onInfo?.slug ?? null,
        serverCode: onInfo?.serverCode ?? 'OFFICIELL',
        role: this.publicVisibleRole(this.resolveUserRole(target)),
        coins: target.snapshot.coins,
        avatarConfig: target.snapshot.config
      };
    };

    const friends = (me?.friends ?? [])
      .map(mapKey)
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    friends.sort((a, b) => {
      const aRank = a.online ? (a.slug ? 2 : 1) : 0;
      const bRank = b.online ? (b.slug ? 2 : 1) : 0;
      if (bRank !== aRank) return bRank - aRank;
      return a.username.localeCompare(b.username);
    });

    const incoming = (me?.friendRequestsIn ?? [])
      .map(mapKey)
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    const outgoing = (me?.friendRequestsOut ?? [])
      .map(mapKey)
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return { friends, incoming, outgoing };
  }

  private sendChatHistory(ws: WebSocket, rawCode: string) {
    if (ws.readyState !== WebSocket.OPEN) return;
    const serverCode = normalizeServerCode(rawCode);
    const messages = this.chatHistoryByServer.get(serverCode) ?? [];
    ws.send(JSON.stringify({ type: 'chat:history', serverCode, messages }));
  }

  private broadcastOnlineList() {
    const players = this.getOnlineSummary();
    const payload = JSON.stringify({ type: 'players:online', players });
    for (const c of this.wsClients.values()) {
      if (c.authenticated && c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(payload);
      }
    }
  }

  private assignRoomSlot(slug: string, client: LiveWsClient): number {
    const maxSlots = getMaxSlotsForRoom(slug);
    if (maxSlots <= 1) return 0;
    const used = new Set<number>();
    let othersCount = 0;
    for (const c of this.wsClients.values()) {
      if (
        c.id !== client.id &&
        c.usernameKey !== client.usernameKey &&
        c.authenticated &&
        c.slug === slug
      ) {
        othersCount++;
        if (typeof c.gardenSlot === 'number' && c.gardenSlot >= 0 && c.gardenSlot < maxSlots) {
          used.add(c.gardenSlot);
        }
      } else if (
        c.id !== client.id &&
        c.usernameKey === client.usernameKey &&
        c.authenticated &&
        c.slug === slug &&
        typeof c.gardenSlot === 'number'
      ) {
        // Inherit existing slot when same user opens a second tab
        if (typeof client.gardenSlot !== 'number') {
          client.gardenSlot = c.gardenSlot;
        }
      }
    }
    if (
      typeof client.gardenSlot === 'number' &&
      client.gardenSlot >= 0 &&
      client.gardenSlot < maxSlots &&
      !used.has(client.gardenSlot)
    ) {
      return client.gardenSlot;
    }
    for (let slot = 0; slot < maxSlots; slot++) {
      if (!used.has(slot)) return slot;
    }
    return othersCount % maxSlots;
  }

  private broadcastRoomState(slug: string | null) {
    if (!slug) return;
    const maxSlots = getMaxSlotsForRoom(slug);
    const roomClients = Array.from(this.wsClients.values()).filter(
      (c) => c.authenticated && c.slug === slug && c.ws.readyState === WebSocket.OPEN
    );
    // Deduplicate peers by usernameKey (latest socket wins) so 2 tabs never render ghost clones
    const latestByUser = new Map<string, LiveWsClient>();
    for (const c of roomClients) {
      latestByUser.set(c.usernameKey, c);
    }
    const peers = Array.from(latestByUser.values()).map((c) => {
      const userRec = this.db.users[c.usernameKey];
      const publicRole: StaffRole = this.publicVisibleRole(
        userRec ? this.resolveUserRole(userRec) : 'player'
      );
      return {
        id: c.usernameKey,
        username: c.displayUsername,
        role: publicRole,
        x: c.x,
        y: c.y,
        z: c.z,
        yaw: c.yaw,
        slot: c.gardenSlot ?? 0,
        gardenPlots: c.gardenPlots ?? [],
        coopState: c.coopState,
        avatarConfig: c.avatarConfig
      };
    });

    for (const c of roomClients) {
      c.ws.send(
        JSON.stringify({
          type: 'room:state',
          slug,
          yourSlot: c.gardenSlot ?? 0,
          maxSlots,
          peers
        })
      );
    }
  }

  private notifyUser(usernameKey: string, message: Record<string, unknown>) {
    const serialized = JSON.stringify(message);
    for (const c of this.wsClients.values()) {
      if (c.authenticated && c.usernameKey === usernameKey && c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(serialized);
      }
    }
  }

  private disconnectUserSockets(
    usernameKey: string,
    payload: Record<string, unknown>,
    closeCode: number,
    closeReason: string
  ) {
    const serialized = JSON.stringify(payload);
    const affectedRooms = new Set<string>();
    for (const c of this.wsClients.values()) {
      if (c.authenticated && c.usernameKey === usernameKey) {
        if (c.slug) {
          affectedRooms.add(c.slug);
          c.slug = null;
        }
        c.authenticated = false;
        if (c.ws.readyState === WebSocket.OPEN) {
          c.ws.send(serialized);
          c.ws.close(closeCode, closeReason);
        }
      }
    }
    for (const slug of affectedRooms) {
      this.broadcastRoomState(slug);
    }
    this.broadcastOnlineList();
  }

  public registerRoutes(app: Express): void {
    const requireAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      const { token, source } = extractAuthFromRequest(req);
      if (
        source === 'cookie' &&
        !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase()) &&
        !isTrustedCookieMutation(req)
      ) {
        res.status(403).json({ error: 'Otillåten begäran.' });
        return;
      }
      const user = this.resolveToken(token);
      if (!user) {
        res.status(401).json({ error: 'Inte inloggad eller sessionen har gått ut.' });
        return;
      }
      if (user.banned) {
        this.revokeUserSessions(user.usernameKey);
        clearAuthCookie(req, res);
        res.status(403).json({
          error: user.banReason
            ? `Kontot är avstängt: ${user.banReason}`
            : 'Ditt konto är avstängt av ägaren.'
        });
        return;
      }
      req.authUsernameKey = user.usernameKey;
      req.authUser = user;
      req.authToken = token;
      req.authSource = source === 'cookie' ? 'cookie' : 'bearer';
      next();
    };

    const requireOwner = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      if (this.resolveUserRole(req.authUser!) !== 'owner') {
        res.status(403).json({ error: 'Endast ägaren har behörighet till detta.' });
        return;
      }
      next();
    };

    const requireAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      const role = this.resolveUserRole(req.authUser!);
      if (role !== 'owner' && role !== 'admin') {
        res.status(403).json({ error: 'Endast Ägare eller Admin har behörighet till detta.' });
        return;
      }
      next();
    };

    const requireStaff = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      const role = this.resolveUserRole(req.authUser!);
      if (role !== 'owner' && role !== 'admin' && role !== 'helper') {
        res.status(403).json({ error: 'Endast Ägare, Admin eller Hjälpare har behörighet till detta.' });
        return;
      }
      next();
    };

    app.get('/api/owner/status', (_req: Request, res: Response) => {
      res.json({
        ownerClaimed: this.hasAnyOwner()
      });
    });

    app.post('/api/owner/credentials', requireAuth, requireOwner, (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      if (!currentPassword) {
        res.status(400).json({ error: 'Skriv ditt nuvarande lösenord för att bekräfta.' });
        return;
      }
      if (!verifyPassword(currentPassword, user.salt, user.passwordHash)) {
        res.status(401).json({ error: 'Fel nuvarande lösenord.' });
        return;
      }

      const rawNewUsername =
        typeof req.body?.newUsername === 'string' ? req.body.newUsername.trim() : user.username;
      if (!USERNAME_RE.test(rawNewUsername)) {
        res.status(400).json({
          error: 'Användarnamn måste vara 2–24 tecken (bokstäver, siffror, _ eller -).'
        });
        return;
      }

      const rawNewPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (rawNewPassword.length > 0 && (rawNewPassword.length < 6 || rawNewPassword.length > 128)) {
        res.status(400).json({ error: 'Nytt lösenord måste vara 6–128 tecken.' });
        return;
      }

      const oldKey = user.usernameKey;
      const newKey = rawNewUsername.toLowerCase();
      const usernameChanged = rawNewUsername !== user.username;
      const passwordChanged = rawNewPassword.length > 0;

      if (!usernameChanged && !passwordChanged) {
        res.status(400).json({ error: 'Ange ett nytt användarnamn eller ett nytt lösenord.' });
        return;
      }

      if (newKey !== oldKey && this.db.users[newKey]) {
        res.status(409).json({ error: 'Det användarnamnet används redan av ett annat konto.' });
        return;
      }

      if (passwordChanged) {
        const newSalt = crypto.randomBytes(16).toString('hex');
        user.salt = newSalt;
        user.passwordHash = hashPassword(rawNewPassword, newSalt);
      }

      if (newKey !== oldKey) {
        delete this.db.users[oldKey];
        user.usernameKey = newKey;
        this.db.users[newKey] = user;
        for (const other of Object.values(this.db.users)) {
          if (other.friends) {
            other.friends = other.friends.map((k) => (k === oldKey ? newKey : k));
          }
          if (other.friendRequestsIn) {
            other.friendRequestsIn = other.friendRequestsIn.map((k) => (k === oldKey ? newKey : k));
          }
          if (other.friendRequestsOut) {
            other.friendRequestsOut = other.friendRequestsOut.map((k) => (k === oldKey ? newKey : k));
          }
        }
      }
      user.username = rawNewUsername;
      user.updatedAt = new Date().toISOString();

      const envOwner = getEnvOwnerCredentials();
      if (envOwner) {
        this.db.ownerRotatedEnvFingerprint = getEnvOwnerFingerprint(envOwner);
      }

      this.revokeUserSessions(oldKey);
      if (newKey !== oldKey) {
        this.revokeUserSessions(newKey);
      }

      const affectedRooms = new Set<string>();
      for (const c of this.wsClients.values()) {
        if (c.authenticated && c.usernameKey === oldKey) {
          c.usernameKey = newKey;
          c.displayUsername = rawNewUsername;
          if (c.slug) affectedRooms.add(c.slug);
        }
      }

      this.persistDb();
      const token = this.issueSession(user.usernameKey);
      setAuthCookie(req, res, token);

      for (const slug of affectedRooms) {
        this.broadcastRoomState(slug);
      }
      this.broadcastOnlineList();

      res.json({
        ok: true,
        token,
        user: this.publicUserPayload(user)
      });
    });

    app.post('/api/owner/claim', (req: Request, res: Response) => {
      if (this.hasAnyOwner()) {
        res.status(403).json({ error: 'Ägar-kontot är redan konfigurerat.' });
        return;
      }
      const rawName = String(req.body?.username || '').trim();
      const password = String(req.body?.password || '');
      if (!USERNAME_RE.test(rawName)) {
        res.status(400).json({
          error: 'Användarnamn måste vara 2–24 tecken (bokstäver, siffror, _ eller -).'
        });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({
          error: 'Ägar-lösenordet måste vara minst 6 tecken.'
        });
        return;
      }
      const key = rawName.toLowerCase();
      const existing = this.db.users[key];
      const now = new Date().toISOString();

      if (existing) {
        if (!verifyPassword(password, existing.salt, existing.passwordHash)) {
          res.status(409).json({
            error: 'Det användarnamnet finns redan med ett annat lösenord.'
          });
          return;
        }
        existing.isOwner = true;
        existing.banned = false;
        existing.banReason = undefined;
        existing.snapshot = sanitizeSnapshot(existing.snapshot, existing.snapshot, true);
        existing.updatedAt = now;
        this.persistDb();
        const token = this.issueSession(key);
        setAuthCookie(req, res, token);
        res.json({ token, user: this.publicUserPayload(existing) });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const record: StoredUserRecord = {
        usernameKey: key,
        username: rawName,
        salt,
        passwordHash: hashPassword(password, salt),
        isOwner: true,
        banned: false,
        createdAt: now,
        updatedAt: now,
        snapshot: sanitizeSnapshot(req.body?.initialSnapshot, undefined, true),
        pendingGifts: []
      };
      this.db.users[key] = record;
      this.persistDb();

      const token = this.issueSession(key);
      setAuthCookie(req, res, token);
      res.status(201).json({
        token,
        user: this.publicUserPayload(record)
      });
    });

    // Single unified login-or-create endpoint
    app.post('/api/auth/enter', (req: Request, res: Response) => {
      const rawName = String(req.body?.username || '').trim();
      const password = String(req.body?.password || '');
      if (!USERNAME_RE.test(rawName)) {
        res.status(400).json({
          error: 'Användarnamn måste vara 2–24 tecken (bokstäver, siffror, _ eller -).'
        });
        return;
      }
      if (password.length < 4 || password.length > 128) {
        res.status(400).json({
          error: 'Lösenord måste vara minst 4 tecken.'
        });
        return;
      }

      if (this.isEnvOwnerActive() && matchesEnvOwner(rawName, password)) {
        const ownerRecord = this.ensureEnvOwnerRecord(rawName, password);
        const token = this.issueSession(ownerRecord.usernameKey);
        setAuthCookie(req, res, token);
        res.json({
          token,
          user: this.publicUserPayload(ownerRecord),
          created: false
        });
        return;
      }

      const key = rawName.toLowerCase();
      const existing = this.db.users[key];
      if (existing) {
        if (!verifyPassword(password, existing.salt, existing.passwordHash)) {
          res.status(401).json({ error: 'Fel användarnamn eller lösenord.' });
          return;
        }
        if (existing.banned) {
          res.status(403).json({
            error: existing.banReason
              ? `Kontot är avstängt: ${existing.banReason}`
              : 'Ditt konto är avstängt av ägaren.'
          });
          return;
        }
        const token = this.issueSession(key);
        setAuthCookie(req, res, token);
        res.json({
          token,
          user: this.publicUserPayload(existing),
          created: false
        });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const now = new Date().toISOString();
      const record: StoredUserRecord = {
        usernameKey: key,
        username: rawName,
        salt,
        passwordHash: hashPassword(password, salt),
        isOwner: false,
        banned: false,
        createdAt: now,
        updatedAt: now,
        snapshot: sanitizeSnapshot(req.body?.initialSnapshot, undefined, false),
        pendingGifts: []
      };
      this.db.users[key] = record;
      this.persistDb();

      const token = this.issueSession(key);
      setAuthCookie(req, res, token);
      res.status(201).json({
        token,
        user: this.publicUserPayload(record),
        created: true
      });
    });

    const handleSignup = async (req: Request, res: Response) => {
      const rawName = String(req.body?.username || '').trim();
      const password = String(req.body?.password || '');
      if (!USERNAME_RE.test(rawName)) {
        res.status(400).json({
          error: 'Användarnamn måste vara 2–24 tecken (bokstäver, siffror, _ eller -).'
        });
        return;
      }
      if (password.length < 4 || password.length > 128) {
        res.status(400).json({
          error: 'Lösenord måste vara minst 4 tecken.'
        });
        return;
      }
      const key = rawName.toLowerCase();
      if (this.db.users[key]) {
        res.status(409).json({ error: 'Det användarnamnet finns redan.' });
        return;
      }

      const now = new Date().toISOString();
      const record: StoredUserRecord = {
        usernameKey: key,
        username: rawName,
        salt: '',
        passwordHash: hashPassword(password),
        isOwner: false,
        role: 'player',
        banned: false,
        createdAt: now,
        updatedAt: now,
        snapshot: sanitizeSnapshot(req.body?.initialSnapshot, undefined, false),
        pendingGifts: []
      };
      this.db.users[key] = record;
      await this.turso.upsertUser(this.toTursoRow(record));

      const token = this.issueSession(key);
      setAuthCookie(req, res, token);
      res.status(201).json({
        ok: true,
        token,
        user: this.publicUserPayload(record)
      });
    };

    const handleLogin = async (req: Request, res: Response) => {
      const rawName = String(req.body?.username || '').trim();
      const password = String(req.body?.password || '');
      if (this.isEnvOwnerActive() && matchesEnvOwner(rawName, password)) {
        const ownerRecord = this.ensureEnvOwnerRecord(rawName, password);
        const token = this.issueSession(ownerRecord.usernameKey);
        setAuthCookie(req, res, token);
        res.json({
          ok: true,
          token,
          user: this.publicUserPayload(ownerRecord)
        });
        return;
      }
      const key = rawName.toLowerCase();
      const user = this.db.users[key];
      if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
        res.status(401).json({ error: 'Fel användarnamn eller lösenord.' });
        return;
      }
      if (user.banned) {
        res.status(403).json({
          error: user.banReason
            ? `Kontot är avstängt: ${user.banReason}`
            : 'Ditt konto är avstängt av ägaren.'
        });
        return;
      }
      // Transparently upgrade legacy scrypt hash to bcryptjs hash on login
      if (!isBcryptHash(user.passwordHash)) {
        user.salt = '';
        user.passwordHash = hashPassword(password);
        user.updatedAt = new Date().toISOString();
        await this.turso.upsertUser(this.toTursoRow(user));
      }
      const token = this.issueSession(key);
      setAuthCookie(req, res, token);
      res.json({
        ok: true,
        token,
        user: this.publicUserPayload(user)
      });
    };

    app.post('/signup', handleSignup);
    app.post('/api/auth/register', handleSignup);

    app.post('/login', handleLogin);
    app.post('/api/auth/login', handleLogin);

    app.post('/api/auth/logout', (req: Request, res: Response) => {
      const { token, source } = extractAuthFromRequest(req);
      if (source === 'cookie' && !isTrustedCookieMutation(req)) {
        res.status(403).json({ error: 'Otillåten begäran.' });
        return;
      }
      if (token) this.revokeToken(token);
      clearAuthCookie(req, res);
      res.json({ ok: true });
    });

    app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
      if (req.authToken) {
        setAuthCookie(req, res, req.authToken);
      }
      res.json({
        token: req.authToken,
        user: this.publicUserPayload(req.authUser!)
      });
    });

    app.post('/api/progress/save', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const role = this.resolveUserRole(user);
      user.snapshot = sanitizeSnapshot(req.body?.snapshot, user.snapshot, role === 'owner', role);
      user.updatedAt = new Date().toISOString();
      try {
        await this.turso.upsertUser(this.toTursoRow(user));
      } catch (err) {
        console.error('Turso progress save failed:', err);
      }
      res.json({ ok: true, updatedAt: user.updatedAt, snapshot: user.snapshot });
    });

    app.get('/api/servers/active', (_req: Request, res: Response) => {
      const roomMap = new Map<
        string,
        { fullSlug: string; baseSlug: string; serverCode: string; players: string[] }
      >();
      for (const c of this.wsClients.values()) {
        if (!c.authenticated || !c.slug) continue;
        if (getMaxSlotsForRoom(c.slug) <= 1) continue;
        const full = c.slug;
        const idx = full.indexOf(':');
        const baseSlug = idx === -1 ? full : full.slice(0, idx);
        const serverCode = idx === -1 ? 'OFFICIELL' : full.slice(idx + 1).toUpperCase();
        let entry = roomMap.get(full);
        if (!entry) {
          entry = { fullSlug: full, baseSlug, serverCode, players: [] };
          roomMap.set(full, entry);
        }
        if (!entry.players.includes(c.displayUsername)) {
          entry.players.push(c.displayUsername);
        }
      }
      const servers = Array.from(roomMap.values()).map((s) => ({
        ...s,
        playerCount: s.players.length,
        maxSlots: getMaxSlotsForRoom(s.fullSlug)
      }));
      servers.sort((a, b) => b.playerCount - a.playerCount || a.serverCode.localeCompare(b.serverCode));
      res.json({ servers });
    });

    app.get('/api/players', requireAuth, (req: AuthenticatedRequest, res: Response) => {
      const viewer = req.authUser!;
      const online = this.getOnlineSummary();
      const onlineMap = new Map(online.map((o) => [o.username.toLowerCase(), o]));
      const players = Object.values(this.db.users)
        .filter((u) => !u.banned)
        .map((u) => {
          const onInfo = onlineMap.get(u.usernameKey);
          return {
            username: u.username,
            online: Boolean(onInfo),
            slug: onInfo?.slug ?? null,
            serverCode: onInfo?.serverCode,
            role: this.publicVisibleRole(this.resolveUserRole(u)),
            isSelf: u.usernameKey === req.authUsernameKey,
            friendStatus:
              u.usernameKey === req.authUsernameKey
                ? 'none'
                : this.getFriendStatus(viewer, u.usernameKey)
          };
        });
      players.sort((a, b) => Number(b.online) - Number(a.online) || a.username.localeCompare(b.username));
      res.json({ players });
    });

    // ---------------- ROBLOX FRIENDS SYSTEM ----------------
    app.get('/api/friends', requireAuth, (req: AuthenticatedRequest, res: Response) => {
      res.json(this.buildFriendsPayload(req.authUsernameKey!));
    });

    app.post('/api/friends/request', requireAuth, (req: AuthenticatedRequest, res: Response) => {
      const me = req.authUser!;
      const targetName = String(req.body?.username || '').trim();
      const targetKey = targetName.toLowerCase();
      if (!targetKey || targetKey === me.usernameKey) {
        res.status(400).json({ error: 'Välj en annan spelare.' });
        return;
      }
      const target = this.db.users[targetKey];
      if (!target || target.banned) {
        res.status(404).json({ error: 'Spelaren hittades inte.' });
        return;
      }

      me.friends = Array.isArray(me.friends) ? me.friends : [];
      me.friendRequestsIn = Array.isArray(me.friendRequestsIn) ? me.friendRequestsIn : [];
      me.friendRequestsOut = Array.isArray(me.friendRequestsOut) ? me.friendRequestsOut : [];
      target.friends = Array.isArray(target.friends) ? target.friends : [];
      target.friendRequestsIn = Array.isArray(target.friendRequestsIn) ? target.friendRequestsIn : [];
      target.friendRequestsOut = Array.isArray(target.friendRequestsOut) ? target.friendRequestsOut : [];

      if (me.friends.includes(targetKey)) {
        res.json({ ok: true, status: 'already-friends', ...this.buildFriendsPayload(me.usernameKey) });
        return;
      }

      // Mutual request -> auto accept!
      if (me.friendRequestsIn.includes(targetKey)) {
        me.friendRequestsIn = me.friendRequestsIn.filter((k) => k !== targetKey);
        target.friendRequestsOut = target.friendRequestsOut.filter((k) => k !== me.usernameKey);
        if (!me.friends.includes(targetKey)) me.friends.push(targetKey);
        if (!target.friends.includes(me.usernameKey)) target.friends.push(me.usernameKey);
        this.persistDb();
        this.notifyUser(targetKey, { type: 'friends:updated', by: me.username });
        this.notifyUser(me.usernameKey, { type: 'friends:updated', by: target.username });
        res.json({ ok: true, status: 'accepted', ...this.buildFriendsPayload(me.usernameKey) });
        return;
      }

      if (!me.friendRequestsOut.includes(targetKey)) {
        me.friendRequestsOut.push(targetKey);
      }
      if (!target.friendRequestsIn.includes(me.usernameKey)) {
        target.friendRequestsIn.push(me.usernameKey);
      }
      this.persistDb();
      this.notifyUser(targetKey, { type: 'friends:updated', by: me.username });
      this.notifyUser(me.usernameKey, { type: 'friends:updated', by: target.username });
      res.json({ ok: true, status: 'requested', ...this.buildFriendsPayload(me.usernameKey) });
    });

    app.post('/api/friends/respond', requireAuth, (req: AuthenticatedRequest, res: Response) => {
      const me = req.authUser!;
      const targetKey = String(req.body?.username || '').trim().toLowerCase();
      const accept = Boolean(req.body?.accept);
      const target = this.db.users[targetKey];
      if (!target) {
        res.status(404).json({ error: 'Spelaren hittades inte.' });
        return;
      }

      me.friends = Array.isArray(me.friends) ? me.friends : [];
      me.friendRequestsIn = Array.isArray(me.friendRequestsIn) ? me.friendRequestsIn : [];
      me.friendRequestsOut = Array.isArray(me.friendRequestsOut) ? me.friendRequestsOut : [];
      target.friends = Array.isArray(target.friends) ? target.friends : [];
      target.friendRequestsOut = Array.isArray(target.friendRequestsOut) ? target.friendRequestsOut : [];
      target.friendRequestsIn = Array.isArray(target.friendRequestsIn) ? target.friendRequestsIn : [];

      me.friendRequestsIn = me.friendRequestsIn.filter((k) => k !== targetKey);
      target.friendRequestsOut = target.friendRequestsOut.filter((k) => k !== me.usernameKey);

      if (accept && !target.banned) {
        if (!me.friends.includes(targetKey)) me.friends.push(targetKey);
        if (!target.friends.includes(me.usernameKey)) target.friends.push(me.usernameKey);
        target.friendRequestsIn = target.friendRequestsIn.filter((k) => k !== me.usernameKey);
        me.friendRequestsOut = me.friendRequestsOut.filter((k) => k !== targetKey);
      }

      this.persistDb();
      this.notifyUser(targetKey, { type: 'friends:updated', by: me.username });
      this.notifyUser(me.usernameKey, { type: 'friends:updated', by: target.username });
      res.json({ ok: true, ...this.buildFriendsPayload(me.usernameKey) });
    });

    app.post('/api/friends/remove', requireAuth, (req: AuthenticatedRequest, res: Response) => {
      const me = req.authUser!;
      const targetKey = String(req.body?.username || '').trim().toLowerCase();
      const target = this.db.users[targetKey];

      me.friends = (me.friends ?? []).filter((k) => k !== targetKey);
      me.friendRequestsIn = (me.friendRequestsIn ?? []).filter((k) => k !== targetKey);
      me.friendRequestsOut = (me.friendRequestsOut ?? []).filter((k) => k !== targetKey);

      if (target) {
        target.friends = (target.friends ?? []).filter((k) => k !== me.usernameKey);
        target.friendRequestsIn = (target.friendRequestsIn ?? []).filter((k) => k !== me.usernameKey);
        target.friendRequestsOut = (target.friendRequestsOut ?? []).filter((k) => k !== me.usernameKey);
      }

      this.persistDb();
      if (target) {
        this.notifyUser(targetKey, { type: 'friends:updated', by: me.username });
      }
      this.notifyUser(me.usernameKey, { type: 'friends:updated' });
      res.json({ ok: true, ...this.buildFriendsPayload(me.usernameKey) });
    });

    // ---------------- OWNER & STAFF CONTROLS ----------------
    app.get('/api/owner/users', requireAuth, requireOwner, (_req: AuthenticatedRequest, res: Response) => {
      const online = this.getOnlineSummary();
      const onlineMap = new Map(online.map((o) => [o.username.toLowerCase(), o]));
      const users = Object.values(this.db.users).map((u) => {
        const role = this.resolveUserRole(u);
        const onInfo = onlineMap.get(u.usernameKey);
        return {
          username: u.username,
          online: Boolean(onInfo),
          slug: onInfo?.slug ?? null,
          serverCode: onInfo?.serverCode,
          coins: u.snapshot.coins,
          role,
          isAdmin: role === 'owner' || role === 'admin',
          isHelper: role === 'owner' || role === 'admin' || role === 'helper',
          isOwner: role === 'owner',
          banned: Boolean(u.banned),
          banReason: u.banReason || '',
          updatedAt: u.updatedAt
        };
      });
      users.sort(
        (a, b) =>
          Number(b.isOwner) - Number(a.isOwner) ||
          Number(b.isAdmin) - Number(a.isAdmin) ||
          Number(b.isHelper) - Number(a.isHelper) ||
          Number(b.online) - Number(a.online) ||
          a.username.localeCompare(b.username)
      );
      res.json({ users });
    });

    app.get('/api/staff/users', requireAuth, requireStaff, (_req: AuthenticatedRequest, res: Response) => {
      const online = this.getOnlineSummary();
      const onlineMap = new Map(online.map((o) => [o.username.toLowerCase(), o]));
      const users = Object.values(this.db.users)
        .filter((u) => !u.banned)
        .map((u) => {
          const role = this.publicVisibleRole(this.resolveUserRole(u));
          const onInfo = onlineMap.get(u.usernameKey);
          return {
            username: u.username,
            online: Boolean(onInfo),
            slug: onInfo?.slug ?? null,
            serverCode: onInfo?.serverCode,
            coins: u.snapshot.coins,
            role,
            isAdmin: role === 'owner' || role === 'admin',
            isHelper: role === 'owner' || role === 'admin' || role === 'helper',
            isOwner: role === 'owner',
            banned: false,
            banReason: '',
            updatedAt: u.updatedAt
          };
        });
      users.sort(
        (a, b) =>
          Number(b.online) - Number(a.online) ||
          Number(b.isOwner) - Number(a.isOwner) ||
          Number(b.isAdmin) - Number(a.isAdmin) ||
          Number(b.isHelper) - Number(a.isHelper) ||
          a.username.localeCompare(b.username)
      );
      res.json({ users });
    });

    app.post('/api/owner/ban', requireAuth, requireOwner, (req: AuthenticatedRequest, res: Response) => {
      const targetKey = String(req.body?.username || '').trim().toLowerCase();
      const banned = Boolean(req.body?.banned);
      const reason = String(req.body?.reason || '').trim().slice(0, 120);
      const target = this.db.users[targetKey];
      if (!target) {
        res.status(404).json({ error: 'Spelaren hittades inte.' });
        return;
      }
      if (target.isOwner || target.usernameKey === req.authUsernameKey) {
        res.status(400).json({ error: 'Det går inte att stänga av ett ägar-konto.' });
        return;
      }
      target.banned = banned;
      target.banReason = banned ? reason || 'Avstängd av ägaren.' : undefined;
      target.updatedAt = new Date().toISOString();
      this.persistDb();

      if (banned) {
        this.revokeUserSessions(target.usernameKey);
        this.disconnectUserSockets(
          target.usernameKey,
          {
            type: 'account:banned',
            reason: target.banReason
          },
          4003,
          'Banned'
        );
      }
      res.json({ ok: true, banned: target.banned, username: target.username });
    });

    app.post('/api/owner/kick', requireAuth, requireOwner, (req: AuthenticatedRequest, res: Response) => {
      const targetKey = String(req.body?.username || '').trim().toLowerCase();
      const reason = String(req.body?.reason || 'Utsparkad av ägaren.').trim().slice(0, 120);
      const target = this.db.users[targetKey];
      if (!target) {
        res.status(404).json({ error: 'Spelaren hittades inte.' });
        return;
      }
      if (target.isOwner || target.usernameKey === req.authUsernameKey) {
        res.status(400).json({ error: 'Det går inte att sparka ut ägaren.' });
        return;
      }
      this.revokeUserSessions(target.usernameKey);
      this.disconnectUserSockets(
        target.usernameKey,
        {
          type: 'owner:kicked',
          reason
        },
        4002,
        'Kicked'
      );
      res.json({ ok: true, username: target.username });
    });

    app.post('/api/owner/set-role', requireAuth, requireOwner, (req: AuthenticatedRequest, res: Response) => {
      const targetKey = String(req.body?.username || '').trim().toLowerCase();
      const requestedRole = String(req.body?.role || '').trim().toLowerCase();
      if (
        requestedRole !== 'admin' &&
        requestedRole !== 'helper' &&
        requestedRole !== 'goliska_hattare' &&
        requestedRole !== 'player'
      ) {
        res.status(400).json({ error: 'Ogiltig roll. Välj admin, helper, goliska_hattare eller player.' });
        return;
      }
      const target = this.db.users[targetKey];
      if (!target) {
        res.status(404).json({ error: 'Spelaren hittades inte.' });
        return;
      }
      if (target.isOwner || target.usernameKey === req.authUsernameKey) {
        res.status(400).json({ error: 'Ägarens roll kan inte ändras.' });
        return;
      }

      target.role = requestedRole;
      target.snapshot.serverRole = requestedRole;
      target.snapshot.isAdmin = requestedRole === 'admin';
      target.snapshot.isHelper = requestedRole === 'admin' || requestedRole === 'helper';
      if (requestedRole !== 'admin') {
        target.snapshot.godMode = false;
        target.snapshot.speedBoost = false;
        target.snapshot.noMathMode = false;
      }
      target.updatedAt = new Date().toISOString();
      this.persistDb();
      this.notifyUser(target.usernameKey, {
        type: 'account:sync',
        snapshot: target.snapshot
      });
      res.json({
        ok: true,
        username: target.username,
        role: requestedRole,
        isAdmin: target.snapshot.isAdmin,
        isHelper: target.snapshot.isHelper
      });
    });

    app.post('/api/owner/set-admin', requireAuth, requireOwner, (req: AuthenticatedRequest, res: Response) => {
      const targetKey = String(req.body?.username || '').trim().toLowerCase();
      const isAdmin = Boolean(req.body?.isAdmin);
      const target = this.db.users[targetKey];
      if (!target) {
        res.status(404).json({ error: 'Spelaren hittades inte.' });
        return;
      }
      if (target.isOwner && !isAdmin) {
        res.status(400).json({ error: 'Ägaren behåller alltid admin-rättigheter.' });
        return;
      }
      const nextRole: StaffRole = isAdmin ? 'admin' : 'player';
      target.role = nextRole;
      target.snapshot.serverRole = nextRole;
      target.snapshot.isAdmin = isAdmin;
      target.snapshot.isHelper = isAdmin;
      if (!isAdmin) {
        target.snapshot.godMode = false;
        target.snapshot.speedBoost = false;
        target.snapshot.noMathMode = false;
      }
      target.updatedAt = new Date().toISOString();
      this.persistDb();
      this.notifyUser(target.usernameKey, {
        type: 'account:sync',
        snapshot: target.snapshot
      });
      res.json({ ok: true, username: target.username, role: nextRole, isAdmin: target.snapshot.isAdmin });
    });

    app.post('/api/owner/grant', requireAuth, requireOwner, (req: AuthenticatedRequest, res: Response) => {
      const targetKey = String(req.body?.username || '').trim().toLowerCase();
      const allOnline = Boolean(req.body?.allOnline);
      const coinsDelta = clampNonNegInt(req.body?.coins, 100_000_000, 0);
      const now = new Date().toISOString();

      const targets: StoredUserRecord[] = [];
      if (allOnline) {
        const onlineKeys = new Set(
          this.getOnlineSummary().map((o) => o.username.toLowerCase())
        );
        for (const key of onlineKeys) {
          const rec = this.db.users[key];
          if (rec && !rec.banned) targets.push(rec);
        }
      } else if (targetKey) {
        const rec = this.db.users[targetKey];
        if (!rec) {
          res.status(404).json({ error: 'Spelaren hittades inte.' });
          return;
        }
        targets.push(rec);
      }

      if (targets.length === 0) {
        res.status(400).json({ error: 'Ingen spelare hittades.' });
        return;
      }

      for (const rec of targets) {
        if (coinsDelta > 0) {
          rec.snapshot.coins = clampNonNegInt(rec.snapshot.coins + coinsDelta, 999_999_999, rec.snapshot.coins);
          const gift: GiftRecord = {
            id: crypto.randomBytes(6).toString('hex'),
            fromUsername: `👑 ${req.authUser!.username}`,
            kind: 'coins',
            label: `${coinsDelta.toLocaleString('sv-SE')} Ägar-mynt`,
            amount: coinsDelta,
            createdAt: now
          };
          rec.pendingGifts.unshift(gift);
          rec.pendingGifts = rec.pendingGifts.slice(0, 25);
          this.notifyUser(rec.usernameKey, {
            type: 'gift:received',
            gift,
            snapshot: rec.snapshot
          });
        } else {
          this.notifyUser(rec.usernameKey, {
            type: 'account:sync',
            snapshot: rec.snapshot
          });
        }
        rec.updatedAt = now;
      }
      this.persistDb();
      res.json({ ok: true, count: targets.length });
    });

    app.post('/api/owner/announce', requireAuth, requireOwner, (req: AuthenticatedRequest, res: Response) => {
      const message = String(req.body?.message || '').trim().slice(0, 160);
      if (!message) {
        res.status(400).json({ error: 'Skriv ett meddelande att skicka.' });
        return;
      }
      const rawTarget = typeof req.body?.targetSlug === 'string' ? req.body.targetSlug.trim() : '';
      const targetSlug =
        rawTarget && rawTarget !== 'all' && /^[a-z0-9-]{2,40}$/i.test(rawTarget) ? rawTarget : undefined;
      const packet = JSON.stringify({
        type: 'server:announcement',
        fromUsername: `👑 ${req.authUser!.username}`,
        senderRole: 'owner',
        message,
        ...(targetSlug ? { targetSlug } : {}),
        createdAt: new Date().toISOString()
      });
      for (const c of this.wsClients.values()) {
        if (c.authenticated && c.ws.readyState === WebSocket.OPEN) {
          c.ws.send(packet);
        }
      }
      res.json({ ok: true, targetSlug });
    });

    app.post('/api/owner/admin-abuse', requireAuth, requireOwner, (req: AuthenticatedRequest, res: Response) => {
      const rawEvent = String(req.body?.eventId || 'disco-party').trim();
      const eventId: AdminAbuseEventId = VALID_ABUSE_EVENTS.has(rawEvent)
        ? (rawEvent as AdminAbuseEventId)
        : 'disco-party';
      const scope: 'room' | 'global' = req.body?.scope === 'room' ? 'room' : 'global';
      const label =
        String(req.body?.label || '👑 OWNER ADMIN ABUSE!').trim().slice(0, 80) || '👑 OWNER ADMIN ABUSE!';
      const targetSlug =
        typeof req.body?.targetSlug === 'string' && req.body.targetSlug.trim()
          ? req.body.targetSlug.trim().slice(0, 48)
          : undefined;
      const serverCode =
        typeof req.body?.serverCode === 'string' && req.body.serverCode.trim()
          ? req.body.serverCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16)
          : undefined;
      const gameCmd =
        typeof req.body?.gameCmd === 'string' && /^[a-z0-9-]{2,40}$/i.test(req.body.gameCmd.trim())
          ? req.body.gameCmd.trim()
          : undefined;
      const validSongs = new Set(['none', 'tacos', 'crab', 'disco', 'phonk', 'all']);
      const rawSong = typeof req.body?.song === 'string' ? req.body.song.trim() : undefined;
      const song = rawSong && validSongs.has(rawSong) ? rawSong : undefined;
      const validMuts = new Set(['none', 'gold', 'rainbow', 'cosmic', 'winter', 'taco', 'crabbed', 'void', 'ahmad']);
      const rawMutation = typeof req.body?.mutation === 'string' ? req.body.mutation.trim() : undefined;
      const mutation = rawMutation && validMuts.has(rawMutation) ? rawMutation : undefined;
      const validTraits = new Set(['taco', 'crab', 'winter', 'ahmad', 'galactic']);
      const traits = Array.isArray(req.body?.traits)
        ? req.body.traits
            .filter((t: unknown): t is string => typeof t === 'string' && validTraits.has(t.trim()))
            .slice(0, 5)
        : undefined;
      const snapActivated = Boolean(req.body?.snapActivated) || eventId === 'ahmad-snap';
      const durRaw = Number(req.body?.durationSec);
      const durationSec = Number.isFinite(durRaw) ? Math.max(8, Math.min(45, Math.round(durRaw))) : 22;
      const now = Date.now();
      const event: OwnerAbuseEventRecord = {
        id: crypto.randomBytes(6).toString('hex'),
        eventId,
        label,
        scope,
        targetSlug,
        serverCode,
        gameCmd,
        song,
        mutation,
        traits,
        snapActivated,
        durationSec,
        fromUsername: req.authUser!.username,
        createdAt: now,
        expiresAt: now + durationSec * 1000
      };
      this.activeAbuseEvents.set(scope === 'global' ? 'global' : `${targetSlug || '*'}:${serverCode || '*'}`, event);
      const packet = JSON.stringify({ type: 'owner:abuse', event });
      let recipients = 0;
      for (const c of this.wsClients.values()) {
        if (!c.authenticated || c.ws.readyState !== WebSocket.OPEN) continue;
        if (scope === 'room') {
          if (!c.slug) continue;
          const idx = c.slug.indexOf(':');
          const cBase = idx === -1 ? c.slug : c.slug.slice(0, idx);
          const cCode = idx === -1 ? 'OFFICIELL' : c.slug.slice(idx + 1).toUpperCase();
          if (targetSlug && cBase !== targetSlug) continue;
          if (serverCode && cCode !== serverCode) continue;
        }
        c.ws.send(packet);
        recipients++;
      }
      res.json({ ok: true, event, recipients });
    });

    // ---------------- ADMIN & HELPER (STAFF) CONTROLS ----------------
    app.post('/api/staff/kick', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
      const actorRole = this.resolveUserRole(req.authUser!);
      const targetKey = String(req.body?.username || '').trim().toLowerCase();
      const reason = String(
        req.body?.reason || (actorRole === 'owner' ? 'Utsparkad av ägaren.' : 'Utsparkad av admin.')
      )
        .trim()
        .slice(0, 120);
      const target = this.db.users[targetKey];
      if (!target) {
        res.status(404).json({ error: 'Spelaren hittades inte.' });
        return;
      }
      const targetRole = this.resolveUserRole(target);
      if (targetRole === 'owner' || target.usernameKey === req.authUsernameKey) {
        res.status(403).json({ error: 'Du kan inte sparka ut ägaren.' });
        return;
      }
      if (actorRole === 'admin' && targetRole === 'admin') {
        res.status(403).json({ error: 'En Admin kan inte sparka ut en annan Admin (endast Ägaren kan det).' });
        return;
      }
      this.revokeUserSessions(target.usernameKey);
      this.disconnectUserSockets(
        target.usernameKey,
        {
          type: 'owner:kicked',
          reason
        },
        4002,
        'Kicked'
      );
      res.json({ ok: true, username: target.username });
    });

    app.post('/api/staff/announce', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
      const actorRole = this.resolveUserRole(req.authUser!);
      const message = String(req.body?.message || '').trim().slice(0, 160);
      if (!message) {
        res.status(400).json({ error: 'Skriv ett meddelande att skicka.' });
        return;
      }
      const rawTarget = typeof req.body?.targetSlug === 'string' ? req.body.targetSlug.trim() : '';
      const targetSlug =
        rawTarget && rawTarget !== 'all' && /^[a-z0-9-]{2,40}$/i.test(rawTarget) ? rawTarget : undefined;
      const badge = actorRole === 'owner' ? '👑' : '🛡️';
      const packet = JSON.stringify({
        type: 'server:announcement',
        fromUsername: `${badge} ${req.authUser!.username}`,
        senderRole: actorRole,
        message,
        ...(targetSlug ? { targetSlug } : {}),
        createdAt: new Date().toISOString()
      });
      for (const c of this.wsClients.values()) {
        if (c.authenticated && c.ws.readyState === WebSocket.OPEN) {
          c.ws.send(packet);
        }
      }
      res.json({ ok: true, targetSlug });
    });

    app.post('/api/staff/help-grant', requireAuth, requireStaff, (req: AuthenticatedRequest, res: Response) => {
      const actorRole = this.resolveUserRole(req.authUser!);
      const targetKey = String(req.body?.username || '').trim().toLowerCase();
      const kind = req.body?.kind === 'gardenGold' ? 'gardenGold' : 'coins';
      const maxCap = actorRole === 'owner' ? 100_000_000 : actorRole === 'admin' ? 25_000 : 5_000;
      const requested = clampNonNegInt(req.body?.amount, 100_000_000, 0);

      if (requested < 1) {
        res.status(400).json({ error: 'Ange minst 1 att ge i hjälp.' });
        return;
      }
      if (requested > maxCap) {
        res.status(403).json({
          error:
            actorRole === 'helper'
              ? `Hjälpare kan ge max ${maxCap.toLocaleString('sv-SE')} per hjälp-gåva.`
              : `Admin kan ge max ${maxCap.toLocaleString('sv-SE')} per gåva (endast Ägaren kan ge mer).`
        });
        return;
      }

      const target = this.db.users[targetKey];
      if (!target || target.banned) {
        res.status(404).json({ error: 'Spelaren hittades inte.' });
        return;
      }

      const now = new Date().toISOString();
      const badge = actorRole === 'owner' ? '👑' : actorRole === 'admin' ? '🛡️' : '🤝';
      const roleWord = actorRole === 'owner' ? 'Ägar-hjälp' : actorRole === 'admin' ? 'Admin-hjälp' : 'Hjälpar-bonus';
      let gift: GiftRecord;

      if (kind === 'gardenGold') {
        const nextGold = clampNonNegInt(
          target.snapshot.gardenSave.gold + requested,
          1_000_000_000_000_000,
          target.snapshot.gardenSave.gold
        );
        target.snapshot.gardenSave.gold = nextGold;
        if (nextGold >= 1_000_000_000_000) {
          target.snapshot.gardenSave.infiniteUnlocked = true;
        }
        gift = {
          id: crypto.randomBytes(6).toString('hex'),
          fromUsername: `${badge} ${req.authUser!.username}`,
          kind: 'gardenGold',
          label: `${requested.toLocaleString('sv-SE')} Trädgårdsguld (${roleWord})`,
          amount: requested,
          createdAt: now
        };
      } else {
        target.snapshot.coins = clampNonNegInt(
          target.snapshot.coins + requested,
          999_999_999,
          target.snapshot.coins
        );
        gift = {
          id: crypto.randomBytes(6).toString('hex'),
          fromUsername: `${badge} ${req.authUser!.username}`,
          kind: 'coins',
          label: `${requested.toLocaleString('sv-SE')} Mynt (${roleWord})`,
          amount: requested,
          createdAt: now
        };
      }

      target.pendingGifts.unshift(gift);
      target.pendingGifts = target.pendingGifts.slice(0, 25);
      target.updatedAt = now;
      this.persistDb();

      this.notifyUser(target.usernameKey, {
        type: 'gift:received',
        gift,
        snapshot: target.snapshot
      });
      res.json({ ok: true, username: target.username, amount: requested, kind });
    });

    app.post('/api/staff/help-tip', requireAuth, requireStaff, (req: AuthenticatedRequest, res: Response) => {
      const actorRole = this.resolveUserRole(req.authUser!);
      const message = String(req.body?.message || '').trim().slice(0, 160);
      const targetKey = String(req.body?.targetUsername || '').trim().toLowerCase();
      if (!message) {
        res.status(400).json({ error: 'Skriv ett hjälptips att skicka.' });
        return;
      }
      const badge = actorRole === 'owner' ? '👑' : actorRole === 'admin' ? '🛡️' : '🤝';
      const packet = {
        type: 'server:announcement',
        fromUsername: `${badge} ${req.authUser!.username}`,
        senderRole: actorRole,
        message,
        createdAt: new Date().toISOString()
      };
      if (targetKey) {
        this.notifyUser(targetKey, packet);
      } else {
        const serialized = JSON.stringify(packet);
        for (const c of this.wsClients.values()) {
          if (c.authenticated && c.ws.readyState === WebSocket.OPEN) {
            c.ws.send(serialized);
          }
        }
      }
      res.json({ ok: true });
    });

    app.get('/api/help/requests', requireAuth, (req: AuthenticatedRequest, res: Response) => {
      const role = this.resolveUserRole(req.authUser!);
      if (role === 'owner' || role === 'admin' || role === 'helper') {
        res.json({ requests: this.helpRequests.slice(0, 30) });
      } else {
        res.json({
          requests: this.helpRequests.filter((r) => r.fromUsernameKey === req.authUsernameKey)
        });
      }
    });

    app.post('/api/help/request', requireAuth, (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const message = String(req.body?.message || 'Behöver hjälp!').trim().slice(0, 140) || 'Behöver hjälp!';
      const slug = typeof req.body?.slug === 'string' ? req.body.slug.slice(0, 80) : null;
      const serverCode = String(req.body?.serverCode || 'OFFICIELL')
        .trim()
        .toUpperCase()
        .slice(0, 16);

      // Replace any previous open request from same player
      this.helpRequests = this.helpRequests.filter(
        (r) => !(r.fromUsernameKey === user.usernameKey && r.status === 'open')
      );
      const rec: HelpRequestRecord = {
        id: crypto.randomBytes(6).toString('hex'),
        fromUsername: user.username,
        fromUsernameKey: user.usernameKey,
        message,
        slug,
        serverCode: serverCode || 'OFFICIELL',
        status: 'open',
        createdAt: new Date().toISOString()
      };
      this.helpRequests.unshift(rec);
      this.helpRequests = this.helpRequests.slice(0, 40);
      this.broadcastHelpRequests();
      res.status(201).json({ ok: true, request: rec });
    });

    app.post('/api/help/resolve', requireAuth, (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.body?.id || '').trim();
      const role = this.resolveUserRole(req.authUser!);
      const target = this.helpRequests.find((r) => r.id === id);
      if (!target) {
        res.status(404).json({ error: 'Hjälpförfrågan hittades inte.' });
        return;
      }
      if (
        role !== 'owner' &&
        role !== 'admin' &&
        role !== 'helper' &&
        target.fromUsernameKey !== req.authUsernameKey
      ) {
        res.status(403).json({ error: 'Endast personal eller spelaren själv kan markera som löst.' });
        return;
      }
      target.status = 'resolved';
      target.helpedBy = req.authUser!.username;
      target.resolvedAt = new Date().toISOString();
      this.broadcastHelpRequests();
      res.json({ ok: true, request: target });
    });

    app.post('/api/gift', requireAuth, (req: AuthenticatedRequest, res: Response) => {
      const sender = req.authUser!;
      const targetName = String(req.body?.toUsername || '').trim().toLowerCase();
      const kind = String(req.body?.kind || '');
      if (!targetName || targetName === sender.usernameKey) {
        res.status(400).json({ error: 'Välj en annan spelare att skicka gåvan till.' });
        return;
      }
      const recipient = this.db.users[targetName];
      if (!recipient || recipient.banned) {
        res.status(404).json({ error: 'Spelaren hittades inte.' });
        return;
      }

      let giftRecord: GiftRecord | null = null;
      const now = new Date().toISOString();
      const giftId = crypto.randomBytes(8).toString('hex');

      if (kind === 'coins') {
        const amount = clampNonNegInt(req.body?.amount, 1_000_000, 0);
        if (amount < 1) {
          res.status(400).json({ error: 'Ange minst 1 mynt att skicka.' });
          return;
        }
        if (sender.snapshot.coins < amount) {
          res.status(400).json({ error: 'Du har inte tillräckligt med avatar-mynt.' });
          return;
        }
        sender.snapshot.coins -= amount;
        recipient.snapshot.coins = clampNonNegInt(recipient.snapshot.coins + amount);
        giftRecord = {
          id: giftId,
          fromUsername: sender.username,
          kind: 'coins',
          label: `${amount} Avatar-mynt`,
          amount,
          createdAt: now
        };
      } else if (kind === 'item') {
        const itemId = String(req.body?.itemId || '').trim();
        const itemName = String(req.body?.itemLabel || itemId).slice(0, 60);
        if (!itemId || itemId.length > 64) {
          res.status(400).json({ error: 'Ogiltigt plagg valt.' });
          return;
        }
        if (!sender.snapshot.isAdmin && !sender.snapshot.owned.includes(itemId)) {
          res.status(400).json({ error: 'Du måste äga plagget i Butiken för att ge bort det.' });
          return;
        }
        if (recipient.snapshot.owned.includes(itemId)) {
          res.status(400).json({ error: `${recipient.username} äger redan detta plagg.` });
          return;
        }
        if (!sender.snapshot.isAdmin && !STARTER_OWNED_ITEMS.has(itemId)) {
          sender.snapshot.owned = sender.snapshot.owned.filter((id) => id !== itemId);
          for (const slot of ['skinId', 'shirtId', 'pantsId', 'faceId', 'hatId', 'gearId']) {
            if (sender.snapshot.config[slot] === itemId) {
              sender.snapshot.config[slot] =
                slot === 'skinId'
                  ? 'skin-yellow'
                  : slot === 'shirtId'
                  ? 'shirt-blue'
                  : slot === 'pantsId'
                  ? 'pants-jeans'
                  : slot === 'faceId'
                  ? 'face-smile'
                  : slot === 'hatId'
                  ? 'hat-none'
                  : 'gear-none';
            }
          }
        }
        recipient.snapshot.owned.push(itemId);
        giftRecord = {
          id: giftId,
          fromUsername: sender.username,
          kind: 'item',
          label: itemName,
          itemId,
          createdAt: now
        };
      } else if (kind === 'gardenGold') {
        const amount = clampNonNegInt(req.body?.amount, 10_000_000, 0);
        if (amount < 1) {
          res.status(400).json({ error: 'Ange minst 1 trädgårdsguld.' });
          return;
        }
        if (sender.snapshot.gardenSave.gold < amount) {
          res.status(400).json({ error: 'Du har inte tillräckligt med trädgårdsguld.' });
          return;
        }
        sender.snapshot.gardenSave.gold -= amount;
        const nextRecipientGold = clampNonNegInt(
          recipient.snapshot.gardenSave.gold + amount,
          1_000_000_000_000_000,
          recipient.snapshot.gardenSave.gold
        );
        recipient.snapshot.gardenSave.gold = nextRecipientGold;
        if (nextRecipientGold >= 1_000_000_000_000) {
          recipient.snapshot.gardenSave.infiniteUnlocked = true;
        }
        giftRecord = {
          id: giftId,
          fromUsername: sender.username,
          kind: 'gardenGold',
          label: `${amount} Trädgårdsguld`,
          amount,
          createdAt: now
        };
      } else if (kind === 'gardenSeed') {
        const cropIndex = Number(req.body?.cropIndex);
        const amount = clampNonNegInt(req.body?.amount, 500, 0);
        const cropLabel = String(req.body?.cropLabel || `Frö #${cropIndex + 1}`).slice(0, 48);
        if (!Number.isInteger(cropIndex) || cropIndex < 0 || cropIndex >= GARDEN_CROP_COUNT || amount < 1) {
          res.status(400).json({ error: 'Ogiltigt frö eller antal.' });
          return;
        }
        const curQty = sender.snapshot.gardenSave.seeds[cropIndex] ?? 0;
        if (!sender.snapshot.isAdmin && curQty < amount) {
          res.status(400).json({ error: 'Du har inte tillräckligt många sådana frön.' });
          return;
        }
        if (!sender.snapshot.isAdmin) {
          sender.snapshot.gardenSave.seeds[cropIndex] = Math.max(0, curQty - amount);
        }
        while (recipient.snapshot.gardenSave.seeds.length < GARDEN_CROP_COUNT) {
          recipient.snapshot.gardenSave.seeds.push(0);
        }
        recipient.snapshot.gardenSave.seeds[cropIndex] = clampNonNegInt(
          (recipient.snapshot.gardenSave.seeds[cropIndex] ?? 0) + amount,
          99999,
          amount
        );
        giftRecord = {
          id: giftId,
          fromUsername: sender.username,
          kind: 'gardenSeed',
          label: `${amount}× ${cropLabel}`,
          amount,
          cropIndex,
          createdAt: now
        };
      } else {
        res.status(400).json({ error: 'Okänd gåvotyp.' });
        return;
      }

      recipient.pendingGifts.unshift(giftRecord);
      recipient.pendingGifts = recipient.pendingGifts.slice(0, 25);
      sender.updatedAt = now;
      recipient.updatedAt = now;
      this.persistDb();

      this.notifyUser(recipient.usernameKey, {
        type: 'gift:received',
        gift: giftRecord,
        snapshot: recipient.snapshot
      });
      this.notifyUser(sender.usernameKey, {
        type: 'account:sync',
        snapshot: sender.snapshot
      });

      res.json({
        ok: true,
        gift: giftRecord,
        snapshot: sender.snapshot
      });
    });

    app.post('/api/gifts/ack', requireAuth, (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      user.pendingGifts = [];
      this.persistDb();
      res.json({ ok: true });
    });
  }

  public attachWebSocket(server: http.Server): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.wss.on('connection', (ws: WebSocket) => {
      const clientId = crypto.randomBytes(6).toString('hex');
      const client: LiveWsClient = {
        id: clientId,
        ws,
        authenticated: false,
        usernameKey: '',
        displayUsername: '',
        slug: null,
        serverCode: 'OFFICIELL',
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        avatarConfig: null,
        lastBroadcastMs: 0,
        lastChatMs: 0
      };
      this.wsClients.set(clientId, client);

      ws.on('message', (rawBuf) => {
        try {
          const msg = JSON.parse(rawBuf.toString()) as Record<string, unknown>;
          const type = String(msg.type || '');

          if (type === 'auth') {
            const user = this.resolveToken(typeof msg.token === 'string' ? msg.token : '');
            if (!user) {
              ws.send(JSON.stringify({ type: 'auth:error', error: 'Ogiltig session.' }));
              return;
            }
            if (user.banned) {
              ws.send(
                JSON.stringify({
                  type: 'account:banned',
                  reason: user.banReason || 'Ditt konto är avstängt av ägaren.'
                })
              );
              ws.close(4003, 'Banned');
              return;
            }
            client.authenticated = true;
            client.usernameKey = user.usernameKey;
            client.displayUsername = user.username;
            client.avatarConfig = user.snapshot.config;
            if (typeof msg.serverCode === 'string') {
              client.serverCode = normalizeServerCode(msg.serverCode);
            }
            const role = this.resolveUserRole(user);
            ws.send(
              JSON.stringify({
                type: 'auth:ok',
                username: user.username,
                role,
                snapshot: user.snapshot,
                pendingGifts: user.pendingGifts,
                helpRequests:
                  role === 'owner' || role === 'admin' || role === 'helper'
                    ? this.helpRequests.slice(0, 30)
                    : this.helpRequests.filter((r) => r.fromUsernameKey === user.usernameKey)
              })
            );
            this.sendChatHistory(ws, client.serverCode);
            this.broadcastOnlineList();
            return;
          }

          if (!client.authenticated) return;

          if (type === 'chat:subscribe') {
            client.serverCode = normalizeServerCode(msg.serverCode);
            this.sendChatHistory(ws, client.serverCode);
            this.broadcastOnlineList();
            return;
          }

          if (type === 'chat:send') {
            const now = Date.now();
            if (now - client.lastChatMs < 300) return;
            client.lastChatMs = now;
            const rawText = typeof msg.text === 'string' ? msg.text : '';
            const text = rawText.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 180);
            if (!text) return;

            const serverCode = normalizeServerCode(msg.serverCode || client.serverCode);
            client.serverCode = serverCode;
            const user = this.db.users[client.usernameKey];
            const role: StaffRole = this.publicVisibleRole(user ? this.resolveUserRole(user) : 'player');
            const chatMsg: ServerChatMessage = {
              id: crypto.randomBytes(6).toString('hex'),
              fromUsername: client.displayUsername,
              role,
              serverCode,
              slug: client.slug,
              text,
              createdAt: new Date().toISOString()
            };

            const list = this.chatHistoryByServer.get(serverCode) ?? [];
            list.push(chatMsg);
            if (list.length > 50) list.splice(0, list.length - 50);
            this.chatHistoryByServer.set(serverCode, list);

            const packet = JSON.stringify({ type: 'chat:message', message: chatMsg });
            for (const c of this.wsClients.values()) {
              if (!c.authenticated || c.ws.readyState !== WebSocket.OPEN) continue;
              const cCode = c.slug
                ? normalizeServerCode(c.slug.includes(':') ? c.slug.slice(c.slug.indexOf(':') + 1) : 'OFFICIELL')
                : c.serverCode;
              if (cCode === serverCode) {
                c.ws.send(packet);
              }
            }
            return;
          }

          if (type === 'room:join') {
            const prevSlug = client.slug;
            const rawNextSlug = typeof msg.slug === 'string' && msg.slug.length <= 80 ? msg.slug : null;
            const nextSlug = rawNextSlug && getMaxSlotsForRoom(rawNextSlug) > 1 ? rawNextSlug : null;
            if (prevSlug !== nextSlug) {
              client.gardenSlot = undefined;
              client.coopState = undefined;
            }
            client.slug = nextSlug;
            if (nextSlug) {
              const idx = nextSlug.indexOf(':');
              client.serverCode = idx === -1 ? 'OFFICIELL' : normalizeServerCode(nextSlug.slice(idx + 1));
            }
            client.x = Number.isFinite(Number(msg.x)) ? Number(msg.x) : 0;
            client.y = Number.isFinite(Number(msg.y)) ? Number(msg.y) : 0;
            client.z = Number.isFinite(Number(msg.z)) ? Number(msg.z) : 0;
            client.yaw = Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : 0;
            if (msg.avatarConfig && typeof msg.avatarConfig === 'object') {
              client.avatarConfig = msg.avatarConfig as Record<string, unknown>;
            }
            if (Array.isArray(msg.gardenPlots)) {
              client.gardenPlots = sanitizeGardenPlots(msg.gardenPlots);
            } else {
              const userRec = this.db.users[client.usernameKey];
              if (userRec?.snapshot?.gardenSave?.plots) {
                client.gardenPlots = sanitizeGardenPlots(userRec.snapshot.gardenSave.plots);
              }
            }
            if (msg.coopState) {
              client.coopState = sanitizeCoopState(msg.coopState);
            }
            if (nextSlug) {
              client.gardenSlot = this.assignRoomSlot(nextSlug, client);
            }
            if (prevSlug && prevSlug !== nextSlug) this.broadcastRoomState(prevSlug);
            if (nextSlug) this.broadcastRoomState(nextSlug);
            this.sendChatHistory(ws, client.serverCode);
            this.broadcastOnlineList();

            // Send active Owner Admin Abuse event if still live
            const now = Date.now();
            for (const [key, ev] of this.activeAbuseEvents.entries()) {
              if (ev.expiresAt <= now) {
                this.activeAbuseEvents.delete(key);
                continue;
              }
              if (ev.scope === 'global') {
                ws.send(JSON.stringify({ type: 'owner:abuse', event: ev }));
              } else if (nextSlug) {
                const idx = nextSlug.indexOf(':');
                const cBase = idx === -1 ? nextSlug : nextSlug.slice(0, idx);
                const cCode = idx === -1 ? 'OFFICIELL' : nextSlug.slice(idx + 1).toUpperCase();
                if ((!ev.targetSlug || ev.targetSlug === cBase) && (!ev.serverCode || ev.serverCode === cCode)) {
                  ws.send(JSON.stringify({ type: 'owner:abuse', event: ev }));
                }
              }
            }
            return;
          }

          if (type === 'room:garden-sync') {
            if (!client.slug) return;
            client.gardenPlots = sanitizeGardenPlots(msg.plots);
            this.broadcastRoomState(client.slug);
            return;
          }

          if (type === 'room:coop-sync') {
            if (!client.slug) return;
            client.coopState = sanitizeCoopState(msg.state);
            this.broadcastRoomState(client.slug);
            return;
          }

          if (type === 'room:move') {
            if (!client.slug || getMaxSlotsForRoom(client.slug) <= 1) return;
            if (typeof msg.slug === 'string' && msg.slug !== client.slug) {
              if (getMaxSlotsForRoom(msg.slug) <= 1) return;
              const old = client.slug;
              client.slug = msg.slug.slice(0, 80);
              const idx = client.slug.indexOf(':');
              client.serverCode = idx === -1 ? 'OFFICIELL' : normalizeServerCode(client.slug.slice(idx + 1));
              client.gardenSlot = this.assignRoomSlot(client.slug, client);
              this.broadcastRoomState(old);
            }
            if (Number.isFinite(Number(msg.x))) client.x = Number(msg.x);
            if (Number.isFinite(Number(msg.y))) client.y = Number(msg.y);
            if (Number.isFinite(Number(msg.z))) client.z = Number(msg.z);
            if (Number.isFinite(Number(msg.yaw))) client.yaw = Number(msg.yaw);
            if (msg.avatarConfig && typeof msg.avatarConfig === 'object') {
              client.avatarConfig = msg.avatarConfig as Record<string, unknown>;
            }
            const now = Date.now();
            if (now - client.lastBroadcastMs >= 65) {
              client.lastBroadcastMs = now;
              this.broadcastRoomState(client.slug);
            }
            return;
          }

          if (type === 'room:leave') {
            const old = client.slug;
            client.slug = null;
            client.gardenSlot = undefined;
            if (old) this.broadcastRoomState(old);
            this.broadcastOnlineList();
          }
        } catch {
          // Ignore malformed frame
        }
      });

      ws.on('close', () => {
        const prevSlug = client.slug;
        this.wsClients.delete(clientId);
        if (prevSlug) this.broadcastRoomState(prevSlug);
        if (client.authenticated) this.broadcastOnlineList();
      });
    });
  }
}
