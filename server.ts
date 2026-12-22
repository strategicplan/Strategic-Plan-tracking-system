import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

type AdminSource = 'env' | 'claimed' | 'extra';

interface StoredAdminCredential {
  username: string;
  salt: string;
  passwordHash: string;
  updatedAt: string;
}

interface StoredAdditionalAdmin {
  username: string;
  displayName: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

interface PublicSystemSettings {
  organizationName: string;
  defaultFiscalYear: string;
  planHeaderPeriodText: string;
  contactNote: string;
  updatedAt: string;
}

interface AdminSessionPayload {
  jti: string;
  username: string;
  source: AdminSource;
  exp: number;
}

interface StoredAdminSession {
  username: string;
  source: AdminSource;
  exp: number;
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const CREDENTIAL_FILE = path.join(DATA_DIR, 'admin-credentials.json');
const ADMIN_ACCOUNTS_FILE = path.join(DATA_DIR, 'admin-accounts.json');
const SYSTEM_SETTINGS_FILE = path.join(DATA_DIR, 'system-settings.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'admin-sessions.json');
const SESSION_COOKIE_NAME = 'admin_session';

const DEFAULT_SYSTEM_SETTINGS: PublicSystemSettings = {
  organizationName: 'โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช',
  defaultFiscalYear: '2570',
  planHeaderPeriodText: 'ประจำปีงบประมาณ พ.ศ. 2570-2571 (15 เดือน)',
  contactNote: '',
  updatedAt: '',
};
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const SESSION_TTL_SEC = Math.floor(SESSION_TTL_MS / 1000);
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_SESSION_SECRET.trim().length >= 16
    ? process.env.ADMIN_SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const revokedTokens = new Set<string>();
const activeSessions = new Map<string, StoredAdminSession>();
const failedLoginAttempts = new Map<string, { count: number; resetAt: number }>();

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function loadSessionsFromDisk(): void {
  try {
    if (!fs.existsSync(SESSIONS_FILE)) return;
    const raw = fs.readFileSync(SESSIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, Partial<StoredAdminSession>>;
    if (!parsed || typeof parsed !== 'object') return;
    const now = Date.now();
    for (const [tokenHash, entry] of Object.entries(parsed)) {
      if (
        /^[a-f0-9]{64}$/.test(tokenHash) &&
        entry &&
        typeof entry.username === 'string' &&
        (entry.source === 'env' || entry.source === 'claimed' || entry.source === 'extra') &&
        typeof entry.exp === 'number' &&
        entry.exp > now
      ) {
        activeSessions.set(tokenHash, {
          username: entry.username,
          source: entry.source,
          exp: entry.exp,
        });
      }
    }
  } catch {
    // Ignore corrupt or unavailable session store
  }
}

function saveSessionsToDisk(): void {
  const now = Date.now();
  const serializable: Record<string, StoredAdminSession> = {};
  for (const [tokenHash, entry] of activeSessions.entries()) {
    if (entry.exp > now) {
      serializable[tokenHash] = entry;
    } else {
      activeSessions.delete(tokenHash);
    }
  }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(serializable, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch {
    // Non-fatal in read-only/serverless environments; in-memory Map still operates
  }
}

loadSessionsFromDisk();

const MAX_FAILED_ATTEMPTS = 10;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function isRateLimited(ip: string): boolean {
  const record = failedLoginAttempts.get(ip);
  if (!record) return false;
  if (Date.now() > record.resetAt) {
    failedLoginAttempts.delete(ip);
    return false;
  }
  return record.count >= MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const existing = failedLoginAttempts.get(ip);
  if (!existing || now > existing.resetAt) {
    failedLoginAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

function clearFailedAttempts(ip: string): void {
  failedLoginAttempts.delete(ip);
}

function getEnvCredentials(): { username: string; password: string } | null {
  const username = (process.env.ADMIN_USERNAME || '').trim();
  const password = process.env.ADMIN_PASSWORD || '';
  if (username.length > 0 && password.length > 0) {
    return { username, password };
  }
  return null;
}

function readClaimedCredentials(): StoredAdminCredential | null {
  try {
    if (!fs.existsSync(CREDENTIAL_FILE)) return null;
    const raw = fs.readFileSync(CREDENTIAL_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminCredential>;
    if (
      typeof parsed.username === 'string' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.passwordHash === 'string' &&
      parsed.username.length > 0 &&
      parsed.salt.length > 0 &&
      parsed.passwordHash.length > 0
    ) {
      return {
        username: parsed.username,
        salt: parsed.salt,
        passwordHash: parsed.passwordHash,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function readAdditionalAdmins(): StoredAdditionalAdmin[] {
  try {
    if (!fs.existsSync(ADMIN_ACCOUNTS_FILE)) return [];
    const raw = fs.readFileSync(ADMIN_ACCOUNTS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Partial<StoredAdditionalAdmin> => Boolean(item && typeof item === 'object'))
      .filter(
        (item): item is StoredAdditionalAdmin =>
          typeof item.username === 'string' &&
          item.username.length > 0 &&
          typeof item.salt === 'string' &&
          item.salt.length > 0 &&
          typeof item.passwordHash === 'string' &&
          item.passwordHash.length > 0
      )
      .map((item) => ({
        username: item.username,
        displayName: typeof item.displayName === 'string' ? item.displayName : item.username,
        salt: item.salt,
        passwordHash: item.passwordHash,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : '',
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : '',
      }));
  } catch {
    return [];
  }
}

function writeAdditionalAdmins(accounts: StoredAdditionalAdmin[]): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(ADMIN_ACCOUNTS_FILE, JSON.stringify(accounts, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
}

function getPrimaryAdminInfo(): { username: string; source: 'env' | 'claimed' } | null {
  const envCreds = getEnvCredentials();
  if (envCreds) {
    return { username: envCreds.username, source: 'env' };
  }
  const claimed = readClaimedCredentials();
  if (claimed) {
    return { username: claimed.username, source: 'claimed' };
  }
  return null;
}

function sanitizeSettingString(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  return raw.trim().slice(0, maxLen);
}

function readSystemSettings(): PublicSystemSettings {
  try {
    if (!fs.existsSync(SYSTEM_SETTINGS_FILE)) return { ...DEFAULT_SYSTEM_SETTINGS };
    const raw = fs.readFileSync(SYSTEM_SETTINGS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PublicSystemSettings>;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SYSTEM_SETTINGS };
    const org = sanitizeSettingString(
      parsed.organizationName,
      DEFAULT_SYSTEM_SETTINGS.organizationName,
      160
    );
    const year = sanitizeSettingString(
      parsed.defaultFiscalYear,
      DEFAULT_SYSTEM_SETTINGS.defaultFiscalYear,
      20
    );
    const period = sanitizeSettingString(
      parsed.planHeaderPeriodText,
      DEFAULT_SYSTEM_SETTINGS.planHeaderPeriodText,
      160
    );
    const contact = sanitizeSettingString(
      parsed.contactNote,
      DEFAULT_SYSTEM_SETTINGS.contactNote,
      200
    );
    return {
      organizationName: org || DEFAULT_SYSTEM_SETTINGS.organizationName,
      defaultFiscalYear: year || DEFAULT_SYSTEM_SETTINGS.defaultFiscalYear,
      planHeaderPeriodText: period || DEFAULT_SYSTEM_SETTINGS.planHeaderPeriodText,
      contactNote: contact,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return { ...DEFAULT_SYSTEM_SETTINGS };
  }
}

function writeSystemSettings(settings: PublicSystemSettings): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(SYSTEM_SETTINGS_FILE, JSON.stringify(settings, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
}

function getCredentialSource(): 'env' | 'claimed' | 'unconfigured' {
  if (getEnvCredentials()) return 'env';
  if (readClaimedCredentials()) return 'claimed';
  return 'unconfigured';
}

function hashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHmac('sha256', SESSION_SECRET).update(a).digest();
  const digestB = crypto.createHmac('sha256', SESSION_SECRET).update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function verifyPasswordHash(password: string, saltHex: string, expectedHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, saltHex, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function validateUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 3 || trimmed.length > 32) return null;
  if (!/^[a-zA-Z0-9_.\-@]+$/.test(trimmed)) return null;
  return trimmed;
}

function validatePassword(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.length < 6 || raw.length > 128) return null;
  return raw;
}

function isHttpsRequest(req: Request): boolean {
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim().toLowerCase() : '';
  return req.secure || proto === 'https';
}

function setAdminSessionCookie(req: Request, res: Response, token: string): void {
  const encoded = encodeURIComponent(token);
  if (isHttpsRequest(req)) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encoded}; Path=/; Max-Age=${SESSION_TTL_SEC}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encoded}; Path=/; Max-Age=${SESSION_TTL_SEC}; HttpOnly; SameSite=Lax`
    );
  }
}

function clearAdminSessionCookie(req: Request, res: Response): void {
  if (isHttpsRequest(req)) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`
    );
  }
}

function parseCookieHeader(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader || typeof cookieHeader !== 'string') return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      const rawVal = part.slice(eqIdx + 1).trim();
      if (!rawVal) return null;
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return null;
}

function isTrustedMutationOrigin(req: Request): boolean {
  const xRequestedWith = req.headers['x-requested-with'];
  if (typeof xRequestedWith === 'string' && xRequestedWith === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  const rawHost = req.headers['x-forwarded-host'] || req.headers.host;
  const expectedHost =
    typeof rawHost === 'string' ? rawHost.split(',')[0].trim().toLowerCase() : '';
  if (typeof origin === 'string' && expectedHost) {
    try {
      const parsed = new URL(origin);
      return parsed.host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }
  return false;
}

function issueSessionToken(
  req: Request,
  res: Response,
  username: string,
  source: AdminSource
): {
  token: string;
  expiresAt: number;
} {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload: AdminSessionPayload = {
    jti: crypto.randomBytes(16).toString('hex'),
    username,
    source,
    exp: expiresAt,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  const token = `${encodedPayload}.${signature}`;

  activeSessions.set(hashSessionToken(token), {
    username,
    source,
    exp: expiresAt,
  });
  saveSessionsToDisk();
  setAdminSessionCookie(req, res, token);

  return { token, expiresAt };
}

function extractRequestToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer) return bearer;
  }
  return parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
}

function isCurrentAdminIdentity(username: string, source: AdminSource): boolean {
  if (source === 'extra') {
    const primary = getPrimaryAdminInfo();
    if (primary && primary.username === username) {
      return false;
    }
    return readAdditionalAdmins().some((item) => item.username === username);
  }
  const envCreds = getEnvCredentials();
  if (envCreds) {
    return source === 'env' && username === envCreds.username;
  }
  const claimed = readClaimedCredentials();
  if (claimed) {
    return source === 'claimed' && username === claimed.username;
  }
  return false;
}

function verifySessionToken(req: Request): AdminSessionPayload | null {
  const token = extractRequestToken(req);
  if (!token) return null;

  const tokenHash = hashSessionToken(token);
  const stored = activeSessions.get(tokenHash);
  if (stored) {
    if (Date.now() > stored.exp || !isCurrentAdminIdentity(stored.username, stored.source)) {
      activeSessions.delete(tokenHash);
      saveSessionsToDisk();
      return null;
    }
    return {
      jti: tokenHash,
      username: stored.username,
      source: stored.source,
      exp: stored.exp,
    };
  }

  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  if (!constantTimeStringEqual(signature, expectedSig)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<AdminSessionPayload>;
    if (
      typeof decoded.jti !== 'string' ||
      typeof decoded.username !== 'string' ||
      (decoded.source !== 'env' && decoded.source !== 'claimed' && decoded.source !== 'extra') ||
      typeof decoded.exp !== 'number'
    ) {
      return null;
    }
    if (
      Date.now() > decoded.exp ||
      revokedTokens.has(decoded.jti) ||
      !isCurrentAdminIdentity(decoded.username, decoded.source)
    ) {
      return null;
    }
    return decoded as AdminSessionPayload;
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));
  app.use('/api/admin', (_req: Request, res: Response, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/admin/status', (req: Request, res: Response) => {
    const source = getCredentialSource();
    const session = verifySessionToken(req);
    res.json({
      configured: source !== 'unconfigured',
      source,
      authenticated: Boolean(session),
      username: session?.username ?? null,
      expiresAt: session?.exp ?? null,
    });
  });

  app.post('/api/admin/setup', (req: Request, res: Response) => {
    const currentSource = getCredentialSource();
    if (currentSource !== 'unconfigured') {
      res.status(409).json({
        error: 'บัญชีแอดมินถูกตั้งค่าไว้แล้ว กรุณาเข้าสู่ระบบด้วยรหัสแอดมิน',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const username = validateUsername(body?.username);
    const password = validatePassword(body?.password);

    if (!username) {
      res.status(400).json({
        error: 'ชื่อผู้ใช้แอดมินต้องยาว 3–32 ตัวอักษร และใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข หรือ _ . - @',
      });
      return;
    }
    if (!password) {
      res.status(400).json({
        error: 'รหัสผ่านแอดมินต้องมีอย่างน้อย 6 ตัวอักษร (สูงสุด 128 ตัวอักษร)',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    const record: StoredAdminCredential = {
      username,
      salt,
      passwordHash,
      updatedAt: new Date().toISOString(),
    };

    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(CREDENTIAL_FILE, JSON.stringify(record, null, 2), {
        encoding: 'utf8',
        flag: 'wx',
        mode: 0o600,
      });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'EEXIST') {
        res.status(409).json({
          error: 'บัญชีแอดมินถูกตั้งค่าไว้แล้ว กรุณาเข้าสู่ระบบด้วยรหัสแอดมิน',
        });
        return;
      }
      res.status(500).json({ error: 'ไม่สามารถบันทึกข้อมูลรหัสแอดมินบนเซิร์ฟเวอร์ได้' });
      return;
    }

    const session = issueSessionToken(req, res, username, 'claimed');
    res.status(201).json({
      token: session.token,
      username,
      source: 'claimed',
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({
        error: 'กรอกรหัสผ่านผิดเกินจำนวนครั้งที่กำหนด กรุณารอสักครู่แล้วลองใหม่อีกครั้ง',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const rawUser = typeof body?.username === 'string' ? body.username.trim() : '';
    const rawPass = typeof body?.password === 'string' ? body.password : '';

    if (!rawUser || !rawPass) {
      res.status(400).json({ error: 'กรุณากรอกรหัสผู้ใช้และรหัสผ่านแอดมินให้ครบถ้วน' });
      return;
    }

    const envCreds = getEnvCredentials();
    if (envCreds) {
      const userOk = constantTimeStringEqual(rawUser, envCreds.username);
      const passOk = constantTimeStringEqual(rawPass, envCreds.password);
      if (userOk && passOk) {
        clearFailedAttempts(ip);
        const session = issueSessionToken(req, res, envCreds.username, 'env');
        res.json({
          token: session.token,
          username: envCreds.username,
          source: 'env',
          expiresAt: session.expiresAt,
        });
        return;
      }
      if (!userOk) {
        const extra = readAdditionalAdmins().find((item) =>
          constantTimeStringEqual(rawUser, item.username)
        );
        if (extra && verifyPasswordHash(rawPass, extra.salt, extra.passwordHash)) {
          clearFailedAttempts(ip);
          const session = issueSessionToken(req, res, extra.username, 'extra');
          res.json({
            token: session.token,
            username: extra.username,
            source: 'extra',
            expiresAt: session.expiresAt,
          });
          return;
        }
      }
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'รหัสผู้ใช้หรือรหัสผ่านแอดมินไม่ถูกต้อง' });
      return;
    }

    const claimed = readClaimedCredentials();
    if (!claimed) {
      res.status(404).json({
        error: 'ยังไม่ได้ตั้งค่าบัญชีแอดมิน กรุณาตั้งค่ารหัสแอดมินครั้งแรกก่อน',
      });
      return;
    }

    const userOk = constantTimeStringEqual(rawUser, claimed.username);
    const passOk = verifyPasswordHash(rawPass, claimed.salt, claimed.passwordHash);
    if (userOk && passOk) {
      clearFailedAttempts(ip);
      const session = issueSessionToken(req, res, claimed.username, 'claimed');
      res.json({
        token: session.token,
        username: claimed.username,
        source: 'claimed',
        expiresAt: session.expiresAt,
      });
      return;
    }

    if (!userOk) {
      const extra = readAdditionalAdmins().find((item) =>
        constantTimeStringEqual(rawUser, item.username)
      );
      if (extra && verifyPasswordHash(rawPass, extra.salt, extra.passwordHash)) {
        clearFailedAttempts(ip);
        const session = issueSessionToken(req, res, extra.username, 'extra');
        res.json({
          token: session.token,
          username: extra.username,
          source: 'extra',
          expiresAt: session.expiresAt,
        });
        return;
      }
    }

    recordFailedAttempt(ip);
    res.status(401).json({ error: 'รหัสผู้ใช้หรือรหัสผ่านแอดมินไม่ถูกต้อง' });
  });

  app.post('/api/admin/change-credentials', (req: Request, res: Response) => {
    if (!isTrustedMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ผ่านการตรวจสอบแหล่งที่มา' });
      return;
    }
    const session = verifySessionToken(req);
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อนเปลี่ยนรหัส' });
      return;
    }

    if (session.source === 'extra') {
      const accounts = readAdditionalAdmins();
      const idx = accounts.findIndex((item) => item.username === session.username);
      if (idx === -1) {
        res.status(404).json({ error: 'ไม่พบบัญชีแอดมินนี้ในระบบ' });
        return;
      }
      const target = accounts[idx];
      const body = req.body as Record<string, unknown> | undefined;
      const currentPassword =
        typeof body?.currentPassword === 'string' ? body.currentPassword : '';
      const nextUsername = validateUsername(body?.newUsername ?? target.username);
      const nextPassword = validatePassword(body?.newPassword);

      if (!verifyPasswordHash(currentPassword, target.salt, target.passwordHash)) {
        res.status(401).json({ error: 'รหัสผ่านเดิมไม่ถูกต้อง' });
        return;
      }
      if (!nextUsername) {
        res.status(400).json({
          error: 'ชื่อผู้ใช้แอดมินใหม่ต้องยาว 3–32 ตัวอักษร และใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข หรือ _ . - @',
        });
        return;
      }
      if (!nextPassword) {
        res.status(400).json({
          error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร (สูงสุด 128 ตัวอักษร)',
        });
        return;
      }
      const primary = getPrimaryAdminInfo();
      const conflictWithPrimary = primary && primary.username === nextUsername;
      const conflictWithOther = accounts.some(
        (item, itemIdx) => itemIdx !== idx && item.username === nextUsername
      );
      if (conflictWithPrimary || conflictWithOther) {
        res.status(409).json({ error: 'ชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว กรุณาใช้ชื่ออื่น' });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = hashPassword(nextPassword, salt);
      accounts[idx] = {
        ...target,
        username: nextUsername,
        salt,
        passwordHash,
        updatedAt: new Date().toISOString(),
      };
      try {
        writeAdditionalAdmins(accounts);
      } catch {
        res.status(500).json({ error: 'ไม่สามารถอัปเดตรหัสแอดมินได้' });
        return;
      }
      for (const [tokenHash, entry] of activeSessions.entries()) {
        if (entry.source === 'extra' && entry.username === session.username) {
          activeSessions.delete(tokenHash);
        }
      }
      revokedTokens.add(session.jti);
      const nextSession = issueSessionToken(req, res, nextUsername, 'extra');
      res.json({
        token: nextSession.token,
        username: nextUsername,
        source: 'extra',
        expiresAt: nextSession.expiresAt,
      });
      return;
    }

    if (getEnvCredentials()) {
      res.status(400).json({
        error: 'รหัสแอดมินหลักถูกกำหนดผ่าน Secrets (ADMIN_USERNAME / ADMIN_PASSWORD) กรุณาแก้ไขที่ Settings -> Secrets',
      });
      return;
    }

    const claimed = readClaimedCredentials();
    if (!claimed) {
      res.status(404).json({ error: 'ไม่พบข้อมูลรหัสแอดมินในระบบ' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const currentPassword =
      typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const nextUsername = validateUsername(body?.newUsername ?? claimed.username);
    const nextPassword = validatePassword(body?.newPassword);

    if (!verifyPasswordHash(currentPassword, claimed.salt, claimed.passwordHash)) {
      res.status(401).json({ error: 'รหัสผ่านเดิมไม่ถูกต้อง' });
      return;
    }
    if (!nextUsername) {
      res.status(400).json({
        error: 'ชื่อผู้ใช้แอดมินใหม่ต้องยาว 3–32 ตัวอักษร และใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข หรือ _ . - @',
      });
      return;
    }
    if (!nextPassword) {
      res.status(400).json({
        error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร (สูงสุด 128 ตัวอักษร)',
      });
      return;
    }

    const extraConflict = readAdditionalAdmins().some((item) => item.username === nextUsername);
    if (extraConflict) {
      res.status(409).json({ error: 'ชื่อผู้ใช้นี้ถูกใช้โดยบัญชีแอดมินอื่นแล้ว' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(nextPassword, salt);
    const updated: StoredAdminCredential = {
      username: nextUsername,
      salt,
      passwordHash,
      updatedAt: new Date().toISOString(),
    };

    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(CREDENTIAL_FILE, JSON.stringify(updated, null, 2), {
        encoding: 'utf8',
        mode: 0o600,
      });
    } catch {
      res.status(500).json({ error: 'ไม่สามารถอัปเดตรหัสแอดมินได้' });
      return;
    }

    revokedTokens.add(session.jti);
    activeSessions.clear();
    const nextSession = issueSessionToken(req, res, nextUsername, 'claimed');
    res.json({
      token: nextSession.token,
      username: nextUsername,
      source: 'claimed',
      expiresAt: nextSession.expiresAt,
    });
  });

  app.get('/api/admin/accounts', (req: Request, res: Response) => {
    const session = verifySessionToken(req);
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อน' });
      return;
    }
    const primary = getPrimaryAdminInfo();
    const accounts = readAdditionalAdmins().map((item) => ({
      username: item.username,
      displayName: item.displayName,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }));
    const now = Date.now();
    let activeSessionCount = 0;
    for (const entry of activeSessions.values()) {
      if (entry.exp > now && isCurrentAdminIdentity(entry.username, entry.source)) {
        activeSessionCount += 1;
      }
    }
    res.json({
      primary,
      accounts,
      activeSessionCount,
    });
  });

  app.post('/api/admin/accounts', (req: Request, res: Response) => {
    if (!isTrustedMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ผ่านการตรวจสอบแหล่งที่มา' });
      return;
    }
    const session = verifySessionToken(req);
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อนเพิ่มบัญชี' });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const username = validateUsername(body?.username);
    const password = validatePassword(body?.password);
    const displayName = sanitizeSettingString(body?.displayName, '', 80);

    if (!username) {
      res.status(400).json({
        error: 'ชื่อผู้ใช้ต้องยาว 3–32 ตัวอักษร และใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข หรือ _ . - @',
      });
      return;
    }
    if (!password) {
      res.status(400).json({
        error: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร (สูงสุด 128 ตัวอักษร)',
      });
      return;
    }

    const primary = getPrimaryAdminInfo();
    const accounts = readAdditionalAdmins();
    if (
      (primary && primary.username === username) ||
      accounts.some((item) => item.username === username)
    ) {
      res.status(409).json({ error: 'ชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว' });
      return;
    }
    if (accounts.length >= 25) {
      res.status(400).json({ error: 'เพิ่มบัญชีแอดมินได้สูงสุด 25 บัญชี' });
      return;
    }

    const nowIso = new Date().toISOString();
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    const nextItem: StoredAdditionalAdmin = {
      username,
      displayName: displayName || username,
      salt,
      passwordHash,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      writeAdditionalAdmins([...accounts, nextItem]);
    } catch {
      res.status(500).json({ error: 'ไม่สามารถบันทึกบัญชีแอดมินใหม่ได้' });
      return;
    }

    res.status(201).json({
      username: nextItem.username,
      displayName: nextItem.displayName,
      createdAt: nextItem.createdAt,
      updatedAt: nextItem.updatedAt,
    });
  });

  app.delete('/api/admin/accounts/:username', (req: Request, res: Response) => {
    if (!isTrustedMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ผ่านการตรวจสอบแหล่งที่มา' });
      return;
    }
    const session = verifySessionToken(req);
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อนลบบัญชี' });
      return;
    }
    const targetUsername = validateUsername(req.params.username);
    if (!targetUsername) {
      res.status(400).json({ error: 'ชื่อผู้ใช้ไม่ถูกต้อง' });
      return;
    }
    const primary = getPrimaryAdminInfo();
    if (primary && primary.username === targetUsername) {
      res.status(400).json({ error: 'ไม่สามารถลบบัญชีแอดมินหลักได้' });
      return;
    }
    if (session.source === 'extra' && session.username === targetUsername) {
      res.status(400).json({ error: 'ไม่สามารถลบบัญชีที่กำลังเข้าสู่ระบบอยู่ได้' });
      return;
    }

    const accounts = readAdditionalAdmins();
    const nextAccounts = accounts.filter((item) => item.username !== targetUsername);
    if (nextAccounts.length === accounts.length) {
      res.status(404).json({ error: 'ไม่พบบัญชีแอดมินที่ต้องการลบ' });
      return;
    }

    try {
      writeAdditionalAdmins(nextAccounts);
    } catch {
      res.status(500).json({ error: 'ไม่สามารถลบบัญชีแอดมินได้' });
      return;
    }

    for (const [tokenHash, entry] of activeSessions.entries()) {
      if (entry.source === 'extra' && entry.username === targetUsername) {
        activeSessions.delete(tokenHash);
      }
    }
    saveSessionsToDisk();

    res.json({ ok: true });
  });

  app.post('/api/admin/revoke-other-sessions', (req: Request, res: Response) => {
    if (!isTrustedMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ผ่านการตรวจสอบแหล่งที่มา' });
      return;
    }
    const session = verifySessionToken(req);
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อน' });
      return;
    }
    const currentToken = extractRequestToken(req);
    const currentHash = currentToken ? hashSessionToken(currentToken) : '';
    let revokedCount = 0;
    for (const tokenHash of Array.from(activeSessions.keys())) {
      if (tokenHash !== currentHash) {
        activeSessions.delete(tokenHash);
        revokedCount += 1;
      }
    }
    saveSessionsToDisk();
    res.json({ ok: true, revokedCount });
  });

  app.get('/api/settings/public', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const settings = readSystemSettings();
    res.json({
      organizationName: settings.organizationName,
      defaultFiscalYear: settings.defaultFiscalYear,
      planHeaderPeriodText: settings.planHeaderPeriodText,
      contactNote: settings.contactNote,
    });
  });

  app.get('/api/admin/settings', (req: Request, res: Response) => {
    const session = verifySessionToken(req);
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อน' });
      return;
    }
    res.json(readSystemSettings());
  });

  app.put('/api/admin/settings', (req: Request, res: Response) => {
    if (!isTrustedMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ผ่านการตรวจสอบแหล่งที่มา' });
      return;
    }
    const session = verifySessionToken(req);
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อนบันทึกการตั้งค่า' });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const organizationName = sanitizeSettingString(body?.organizationName, '', 160);
    const defaultFiscalYear = sanitizeSettingString(body?.defaultFiscalYear, '', 20);
    const planHeaderPeriodText = sanitizeSettingString(body?.planHeaderPeriodText, '', 160);
    const contactNote = sanitizeSettingString(body?.contactNote, '', 200);

    if (!organizationName) {
      res.status(400).json({ error: 'กรุณากรอกชื่อหน่วยงาน' });
      return;
    }
    if (!/^\d{4}$/.test(defaultFiscalYear)) {
      res.status(400).json({ error: 'ปีงบประมาณค่าตั้งต้นต้องเป็นตัวเลข 4 หลัก (เช่น 2570)' });
      return;
    }

    const updated: PublicSystemSettings = {
      organizationName,
      defaultFiscalYear,
      planHeaderPeriodText:
        planHeaderPeriodText || DEFAULT_SYSTEM_SETTINGS.planHeaderPeriodText,
      contactNote,
      updatedAt: new Date().toISOString(),
    };

    try {
      writeSystemSettings(updated);
    } catch {
      res.status(500).json({ error: 'ไม่สามารถบันทึกการตั้งค่าระบบได้' });
      return;
    }

    res.json(updated);
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    if (!isTrustedMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ผ่านการตรวจสอบแหล่งที่มา' });
      return;
    }
    const rawToken = extractRequestToken(req);
    if (rawToken) {
      activeSessions.delete(hashSessionToken(rawToken));
      saveSessionsToDisk();
    }
    const session = verifySessionToken(req);
    if (session) {
      revokedTokens.add(session.jti);
    }
    clearAdminSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'ไม่พบเส้นทาง API ที่ร้องขอ' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
