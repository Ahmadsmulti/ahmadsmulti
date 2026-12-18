import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { createClient, type Client } from '@libsql/client';

export interface TursoUserRow {
  usernameKey: string;
  username: string;
  salt: string;
  passwordHash: string;
  isOwner: boolean;
  role?: string;
  banned: boolean;
  banReason?: string;
  createdAt: string;
  updatedAt: string;
  snapshotJson: string;
  pendingGiftsJson: string;
  friendsJson: string;
  friendRequestsInJson: string;
  friendRequestsOutJson: string;
}

export interface TursoSessionRow {
  tokenHash: string;
  usernameKey: string;
  expiresAt: number;
}

const BCRYPT_ROUNDS = 10;

export function hashPasswordBcrypt(password: string): string {
  return bcrypt.hashSync(password, BCRYPT_ROUNDS);
}

export function isBcryptHash(stored: string): boolean {
  return stored.startsWith('$2a$') || stored.startsWith('$2b$') || stored.startsWith('$2y$');
}

export function verifyPasswordAny(password: string, salt: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;
  if (isBcryptHash(storedHash)) {
    try {
      return bcrypt.compareSync(password, storedHash);
    } catch {
      return false;
    }
  }
  // Legacy scrypt fallback for accounts created before bcryptjs migration
  try {
    const derived = crypto.scryptSync(password, salt || '', 64);
    const stored = Buffer.from(storedHash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

export class TursoUserStore {
  public readonly client: Client;
  public readonly isRemoteTurso: boolean;
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    const tursoUrl = String(process.env.TURSO_DATABASE_URL || '').trim();
    const tursoToken = String(process.env.TURSO_AUTH_TOKEN || '').trim();

    if (tursoUrl && !tursoUrl.includes('your-database-name')) {
      this.isRemoteTurso = true;
      this.client = createClient({
        url: tursoUrl,
        ...(tursoToken ? { authToken: tursoToken } : {})
      });
    } else {
      this.isRemoteTurso = false;
      const localDbPath = path.resolve(dataDir, 'ahmad_users.db');
      this.client = createClient({
        url: `file:${localDbPath}`
      });
    }
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.writeQueue.then(fn, fn);
    this.writeQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  public async initSchema(): Promise<void> {
    await this.client.execute(`
      CREATE TABLE IF NOT EXISTS users (
        username_key TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL DEFAULT '',
        is_owner INTEGER NOT NULL DEFAULT 0,
        role TEXT NOT NULL DEFAULT 'player',
        banned INTEGER NOT NULL DEFAULT 0,
        ban_reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        snapshot_json TEXT NOT NULL,
        pending_gifts_json TEXT NOT NULL DEFAULT '[]',
        friends_json TEXT NOT NULL DEFAULT '[]',
        friend_requests_in_json TEXT NOT NULL DEFAULT '[]',
        friend_requests_out_json TEXT NOT NULL DEFAULT '[]'
      )
    `);

    await this.client.execute(`
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        username_key TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      )
    `);

    await this.client.execute(`
      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);
  }

  public async loadAllUsers(): Promise<TursoUserRow[]> {
    const res = await this.client.execute(`
      SELECT
        username_key,
        username,
        password_hash,
        salt,
        is_owner,
        role,
        banned,
        ban_reason,
        created_at,
        updated_at,
        snapshot_json,
        pending_gifts_json,
        friends_json,
        friend_requests_in_json,
        friend_requests_out_json
      FROM users
    `);

    return res.rows.map((r) => ({
      usernameKey: String(r.username_key),
      username: String(r.username),
      passwordHash: String(r.password_hash),
      salt: String(r.salt || ''),
      isOwner: Number(r.is_owner) === 1,
      role: typeof r.role === 'string' && r.role ? r.role : 'player',
      banned: Number(r.banned) === 1,
      banReason: typeof r.ban_reason === 'string' && r.ban_reason ? r.ban_reason : undefined,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      snapshotJson: String(r.snapshot_json || '{}'),
      pendingGiftsJson: String(r.pending_gifts_json || '[]'),
      friendsJson: String(r.friends_json || '[]'),
      friendRequestsInJson: String(r.friend_requests_in_json || '[]'),
      friendRequestsOutJson: String(r.friend_requests_out_json || '[]')
    }));
  }

  public async loadValidSessions(nowMs: number): Promise<TursoSessionRow[]> {
    await this.client.execute({
      sql: 'DELETE FROM sessions WHERE expires_at <= ?',
      args: [nowMs]
    });
    const res = await this.client.execute({
      sql: 'SELECT token_hash, username_key, expires_at FROM sessions WHERE expires_at > ?',
      args: [nowMs]
    });
    return res.rows.map((r) => ({
      tokenHash: String(r.token_hash),
      usernameKey: String(r.username_key),
      expiresAt: Number(r.expires_at)
    }));
  }

  public async getMeta(key: string): Promise<string | null> {
    const res = await this.client.execute({
      sql: 'SELECT value FROM app_meta WHERE key = ? LIMIT 1',
      args: [key]
    });
    if (res.rows.length === 0) return null;
    return String(res.rows[0].value);
  }

  public setMeta(key: string, value: string): Promise<void> {
    return this.enqueue(async () => {
      await this.client.execute({
        sql: `
          INSERT INTO app_meta (key, value)
          VALUES (?, ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `,
        args: [key, value]
      });
    });
  }

  public upsertUser(user: TursoUserRow): Promise<void> {
    return this.enqueue(async () => {
      await this.client.execute({
        sql: `
          INSERT INTO users (
            username_key,
            username,
            password_hash,
            salt,
            is_owner,
            role,
            banned,
            ban_reason,
            created_at,
            updated_at,
            snapshot_json,
            pending_gifts_json,
            friends_json,
            friend_requests_in_json,
            friend_requests_out_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(username_key) DO UPDATE SET
            username = excluded.username,
            password_hash = excluded.password_hash,
            salt = excluded.salt,
            is_owner = excluded.is_owner,
            role = excluded.role,
            banned = excluded.banned,
            ban_reason = excluded.ban_reason,
            updated_at = excluded.updated_at,
            snapshot_json = excluded.snapshot_json,
            pending_gifts_json = excluded.pending_gifts_json,
            friends_json = excluded.friends_json,
            friend_requests_in_json = excluded.friend_requests_in_json,
            friend_requests_out_json = excluded.friend_requests_out_json
        `,
        args: [
          user.usernameKey,
          user.username,
          user.passwordHash,
          user.salt,
          user.isOwner ? 1 : 0,
          user.role || 'player',
          user.banned ? 1 : 0,
          user.banReason ?? null,
          user.createdAt,
          user.updatedAt,
          user.snapshotJson,
          user.pendingGiftsJson,
          user.friendsJson,
          user.friendRequestsInJson,
          user.friendRequestsOutJson
        ]
      });
    });
  }

  public saveSession(tokenHash: string, usernameKey: string, expiresAt: number): Promise<void> {
    return this.enqueue(async () => {
      await this.client.execute({
        sql: `
          INSERT INTO sessions (token_hash, username_key, expires_at)
          VALUES (?, ?, ?)
          ON CONFLICT(token_hash) DO UPDATE SET
            username_key = excluded.username_key,
            expires_at = excluded.expires_at
        `,
        args: [tokenHash, usernameKey, expiresAt]
      });
    });
  }

  public deleteSession(tokenHash: string): Promise<void> {
    return this.enqueue(async () => {
      await this.client.execute({
        sql: 'DELETE FROM sessions WHERE token_hash = ?',
        args: [tokenHash]
      });
    });
  }

  public deleteSessionsForUser(usernameKey: string): Promise<void> {
    return this.enqueue(async () => {
      await this.client.execute({
        sql: 'DELETE FROM sessions WHERE username_key = ?',
        args: [usernameKey]
      });
    });
  }
}
