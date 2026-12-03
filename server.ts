import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

interface StoredAdminCredential {
  username: string;
  salt: string;
  passwordHash: string;
  updatedAt: string;
}

interface AdminSessionPayload {
  jti: string;
  username: string;
  source: 'env' | 'claimed';
  exp: number;
}

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const CREDENTIAL_FILE = path.join(DATA_DIR, 'admin-credentials.json');
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_SESSION_SECRET.trim().length >= 16
    ? process.env.ADMIN_SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const revokedTokens = new Set<string>();
const failedLoginAttempts = new Map<string, { count: number; resetAt: number }>();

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

function signSessionToken(username: string, source: 'env' | 'claimed'): {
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
  return {
    token: `${encodedPayload}.${signature}`,
    expiresAt,
  };
}

function verifySessionToken(req: Request): AdminSessionPayload | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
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
      (decoded.source !== 'env' && decoded.source !== 'claimed') ||
      typeof decoded.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > decoded.exp || revokedTokens.has(decoded.jti)) {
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

  app.get('/api/admin/status', (req: Request, res: Response) => {
    const source = getCredentialSource();
    const session = verifySessionToken(req);
    res.json({
      configured: source !== 'unconfigured',
      source,
      authenticated: Boolean(session),
      username: session?.username ?? null,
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

    const session = signSessionToken(username, 'claimed');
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
      if (!userOk || !passOk) {
        recordFailedAttempt(ip);
        res.status(401).json({ error: 'รหัสผู้ใช้หรือรหัสผ่านแอดมินไม่ถูกต้อง' });
        return;
      }
      clearFailedAttempts(ip);
      const session = signSessionToken(envCreds.username, 'env');
      res.json({
        token: session.token,
        username: envCreds.username,
        source: 'env',
        expiresAt: session.expiresAt,
      });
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
    if (!userOk || !passOk) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'รหัสผู้ใช้หรือรหัสผ่านแอดมินไม่ถูกต้อง' });
      return;
    }

    clearFailedAttempts(ip);
    const session = signSessionToken(claimed.username, 'claimed');
    res.json({
      token: session.token,
      username: claimed.username,
      source: 'claimed',
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/change-credentials', (req: Request, res: Response) => {
    const session = verifySessionToken(req);
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อนเปลี่ยนรหัส' });
      return;
    }

    if (getEnvCredentials()) {
      res.status(400).json({
        error: 'รหัสแอดมินถูกกำหนดผ่าน Secrets (ADMIN_USERNAME / ADMIN_PASSWORD) กรุณาแก้ไขที่ Settings -> Secrets',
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
    const nextSession = signSessionToken(nextUsername, 'claimed');
    res.json({
      token: nextSession.token,
      username: nextUsername,
      source: 'claimed',
      expiresAt: nextSession.expiresAt,
    });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const session = verifySessionToken(req);
    if (session) {
      revokedTokens.add(session.jti);
    }
    res.json({ ok: true });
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
