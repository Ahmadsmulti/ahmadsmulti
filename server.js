import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import bcrypt from 'bcryptjs';
import { createClient } from '@libsql/client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

const tursoUrl = String(process.env.TURSO_DATABASE_URL || '').trim();
const tursoToken = String(process.env.TURSO_AUTH_TOKEN || '').trim();

const db =
  tursoUrl && !tursoUrl.includes('your-database-name')
    ? createClient({
        url: tursoUrl,
        ...(tursoToken ? { authToken: tursoToken } : {})
      })
    : createClient({
        url: `file:${path.resolve(__dirname, 'server', 'data', 'ahmad_users.db')}`
      });

const USERNAME_RE = /^[a-zA-Z0-9_-]{2,24}$/;
const SESSION_COOKIE_NAME = 'ahmad_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

async function ensureSchema() {
  await db.execute(`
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

  await db.execute(`
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      username_key TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    )
  `);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function setSessionCookie(req, res, token) {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || '')
    .toLowerCase()
    .split(',')[0]
    .trim();
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly'
  ];
  if (req.secure || proto === 'https') {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function parseCookies(req) {
  const raw = String(req.headers.cookie || '');
  const out = {};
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

app.post('/signup', async (req, res) => {
  try {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    if (!USERNAME_RE.test(username)) {
      res.status(400).json({ error: 'Användarnamn måste vara 2–24 tecken (bokstäver, siffror, _ eller -).' });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({ error: 'Lösenord måste vara minst 4 tecken.' });
      return;
    }
    const usernameKey = username.toLowerCase();
    const existing = await db.execute({
      sql: 'SELECT username_key FROM users WHERE username_key = ? LIMIT 1',
      args: [usernameKey]
    });
    if (existing.rows.length > 0) {
      res.status(409).json({ error: 'Det användarnamnet finns redan.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const now = new Date().toISOString();
    const defaultSnapshot = {
      coins: 50,
      owned: ['skin-yellow', 'skin-light', 'shirt-blue', 'shirt-red', 'pants-jeans', 'pants-dark', 'face-smile', 'hat-none', 'gear-none'],
      config: { skinId: 'skin-yellow', shirtId: 'shirt-blue', pantsId: 'pants-jeans', faceId: 'face-smile', hatId: 'hat-none', gearId: 'gear-none' },
      isAdmin: false,
      isHelper: false,
      serverRole: 'player',
      isOwner: false,
      godMode: false,
      speedBoost: false,
      noMathMode: false,
      gardenSave: { gold: 15, seeds: [], basket: [], basketValue: 0, pets: [], upgrades: {}, plots: [], rebirths: 0, infiniteUnlocked: false },
      stealSave: { cash: 120, rebirths: 0, speedLevel: 0, shieldLevel: 0, batLevel: 0, slots: [] },
      bestScores: {},
      gameStats: {}
    };

    await db.execute({
      sql: `
        INSERT INTO users (username_key, username, password_hash, salt, is_owner, role, banned, created_at, updated_at, snapshot_json)
        VALUES (?, ?, ?, '', 0, 'player', 0, ?, ?, ?)
      `,
      args: [usernameKey, username, passwordHash, now, now, JSON.stringify(defaultSnapshot)]
    });

    const token = crypto.randomBytes(32).toString('hex');
    await db.execute({
      sql: 'INSERT INTO sessions (token_hash, username_key, expires_at) VALUES (?, ?, ?)',
      args: [hashToken(token), usernameKey, Date.now() + SESSION_TTL_MS]
    });
    setSessionCookie(req, res, token);

    res.status(201).json({
      ok: true,
      token,
      user: {
        username,
        role: 'player',
        isOwner: false,
        isAdmin: false,
        isHelper: false,
        createdAt: now,
        snapshot: defaultSnapshot,
        pendingGifts: []
      }
    });
  } catch (err) {
    console.error('POST /signup error:', err);
    res.status(500).json({ error: 'Kunde inte skapa konto just nu.' });
  }
});

app.post('/login', async (req, res) => {
  try {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const usernameKey = username.toLowerCase();
    const result = await db.execute({
      sql: 'SELECT username_key, username, password_hash, is_owner, role, banned, ban_reason, created_at, snapshot_json, pending_gifts_json FROM users WHERE username_key = ? LIMIT 1',
      args: [usernameKey]
    });
    if (result.rows.length === 0) {
      res.status(401).json({ error: 'Fel användarnamn eller lösenord.' });
      return;
    }
    const row = result.rows[0];
    const ok = await bcrypt.compare(password, String(row.password_hash || ''));
    if (!ok) {
      res.status(401).json({ error: 'Fel användarnamn eller lösenord.' });
      return;
    }
    if (Number(row.banned) === 1) {
      res.status(403).json({
        error: row.ban_reason ? `Kontot är avstängt: ${row.ban_reason}` : 'Ditt konto är avstängt av ägaren.'
      });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    await db.execute({
      sql: 'INSERT INTO sessions (token_hash, username_key, expires_at) VALUES (?, ?, ?)',
      args: [hashToken(token), usernameKey, Date.now() + SESSION_TTL_MS]
    });
    setSessionCookie(req, res, token);

    const role = Number(row.is_owner) === 1 ? 'owner' : String(row.role || 'player');
    let snapshot = {};
    let pendingGifts = [];
    try {
      snapshot = JSON.parse(String(row.snapshot_json || '{}'));
    } catch {}
    try {
      pendingGifts = JSON.parse(String(row.pending_gifts_json || '[]'));
    } catch {}

    res.json({
      ok: true,
      token,
      user: {
        username: String(row.username),
        role,
        isOwner: role === 'owner',
        isAdmin: role === 'owner' || role === 'admin',
        isHelper: role === 'owner' || role === 'admin' || role === 'helper',
        createdAt: String(row.created_at),
        snapshot,
        pendingGifts
      }
    });
  } catch (err) {
    console.error('POST /login error:', err);
    res.status(500).json({ error: 'Kunde inte logga in just nu.' });
  }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const token = bearer || parseCookies(req)[SESSION_COOKIE_NAME] || '';
    if (!token) {
      res.status(401).json({ error: 'Inte inloggad.' });
      return;
    }
    const sessRes = await db.execute({
      sql: 'SELECT username_key, expires_at FROM sessions WHERE token_hash = ? LIMIT 1',
      args: [hashToken(token)]
    });
    if (sessRes.rows.length === 0 || Number(sessRes.rows[0].expires_at) <= Date.now()) {
      res.status(401).json({ error: 'Sessionen har gått ut.' });
      return;
    }
    const userRes = await db.execute({
      sql: 'SELECT username, is_owner, role, banned, created_at, snapshot_json, pending_gifts_json FROM users WHERE username_key = ? LIMIT 1',
      args: [String(sessRes.rows[0].username_key)]
    });
    if (userRes.rows.length === 0 || Number(userRes.rows[0].banned) === 1) {
      res.status(401).json({ error: 'Ogiltigt konto.' });
      return;
    }
    const row = userRes.rows[0];
    const role = Number(row.is_owner) === 1 ? 'owner' : String(row.role || 'player');
    res.json({
      token,
      user: {
        username: String(row.username),
        role,
        isOwner: role === 'owner',
        isAdmin: role === 'owner' || role === 'admin',
        isHelper: role === 'owner' || role === 'admin' || role === 'helper',
        createdAt: String(row.created_at),
        snapshot: JSON.parse(String(row.snapshot_json || '{}')),
        pendingGifts: JSON.parse(String(row.pending_gifts_json || '[]'))
      }
    });
  } catch {
    res.status(500).json({ error: 'Auth error' });
  }
});

function isTrustedCookieRequest(req) {
  if (req.headers['x-requested-with']) return true;
  const origin = String(req.headers.origin || '');
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (!origin || !host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

app.post('/api/auth/logout', async (req, res) => {
  try {
    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookieTok = parseCookies(req)[SESSION_COOKIE_NAME] || '';
    const token = bearer || cookieTok;
    if (!bearer && cookieTok && !isTrustedCookieRequest(req)) {
      res.status(403).json({ error: 'Otillåten begäran.' });
      return;
    }
    if (token) {
      await db.execute({ sql: 'DELETE FROM sessions WHERE token_hash = ?', args: [hashToken(token)] });
    }
    res.append('Set-Cookie', `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly`);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Logout error' });
  }
});

app.post('/api/progress/save', async (req, res) => {
  try {
    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookieTok = parseCookies(req)[SESSION_COOKIE_NAME] || '';
    const token = bearer || cookieTok;
    if (!token) {
      res.status(401).json({ error: 'Inte inloggad.' });
      return;
    }
    if (!bearer && cookieTok && !isTrustedCookieRequest(req)) {
      res.status(403).json({ error: 'Otillåten begäran.' });
      return;
    }
    const sessRes = await db.execute({
      sql: 'SELECT username_key, expires_at FROM sessions WHERE token_hash = ? LIMIT 1',
      args: [hashToken(token)]
    });
    if (sessRes.rows.length === 0 || Number(sessRes.rows[0].expires_at) <= Date.now()) {
      res.status(401).json({ error: 'Sessionen har gått ut.' });
      return;
    }
    const usernameKey = String(sessRes.rows[0].username_key);
    const userRes = await db.execute({
      sql: 'SELECT is_owner, role, banned, snapshot_json FROM users WHERE username_key = ? LIMIT 1',
      args: [usernameKey]
    });
    if (userRes.rows.length === 0 || Number(userRes.rows[0].banned) === 1) {
      res.status(403).json({ error: 'Kontot är avstängt eller saknas.' });
      return;
    }
    const row = userRes.rows[0];
    const current = JSON.parse(String(row.snapshot_json || '{}'));
    const incoming = req.body?.snapshot && typeof req.body.snapshot === 'object' ? req.body.snapshot : {};
    const isOwner = Number(row.is_owner) === 1;
    const role = isOwner ? 'owner' : String(row.role || 'player');
    const isOfficialAdmin = role === 'owner' || role === 'admin';
    const nextSnap = {
      ...current,
      coins: Number.isFinite(Number(incoming.coins)) ? Math.max(0, Math.min(999_999_999, Math.floor(Number(incoming.coins)))) : (current.coins ?? 50),
      owned: Array.isArray(incoming.owned) ? incoming.owned.filter((x) => typeof x === 'string').slice(0, 1500) : (current.owned ?? []),
      config: incoming.config && typeof incoming.config === 'object' ? incoming.config : (current.config ?? {}),
      gardenSave: incoming.gardenSave && typeof incoming.gardenSave === 'object' ? incoming.gardenSave : (current.gardenSave ?? {}),
      stealSave: incoming.stealSave && typeof incoming.stealSave === 'object' ? incoming.stealSave : (current.stealSave ?? {}),
      bestScores: incoming.bestScores && typeof incoming.bestScores === 'object' ? incoming.bestScores : (current.bestScores ?? {}),
      gameStats: incoming.gameStats && typeof incoming.gameStats === 'object' ? incoming.gameStats : (current.gameStats ?? {}),
      isOwner,
      serverRole: role,
      isAdmin: isOfficialAdmin,
      isHelper: isOfficialAdmin || role === 'helper'
    };
    const updatedAt = new Date().toISOString();
    await db.execute({
      sql: 'UPDATE users SET snapshot_json = ?, updated_at = ? WHERE username_key = ?',
      args: [JSON.stringify(nextSnap), updatedAt, usernameKey]
    });
    res.json({ ok: true, updatedAt, snapshot: nextSnap });
  } catch (err) {
    console.error('POST /api/progress/save error:', err);
    res.status(500).json({ error: 'Kunde inte spara framsteg just nu.' });
  }
});

const publicDir = path.join(__dirname, 'public');
const distDir = path.join(__dirname, 'dist');
const staticDir = fs.existsSync(path.join(publicDir, 'index.html')) ? publicDir : distDir;

app.use(express.static(staticDir));
app.get('*', (_req, res) => {
  const idx = path.join(staticDir, 'index.html');
  if (fs.existsSync(idx)) {
    res.sendFile(idx);
  } else {
    res.status(404).send('Frontend not built yet. Run npm run build.');
  }
});

const PORT = Number(process.env.PORT) || 3000;
ensureSchema()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Express server.js running on http://0.0.0.0:${PORT} (static: ${staticDir})`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize Turso database:', err);
    process.exit(1);
  });
