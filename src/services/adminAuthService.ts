import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  checkIsAdminUser,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from '../lib/firebase';

export type AdminCredentialSource = 'env' | 'claimed' | 'extra' | 'google' | 'unconfigured';

export interface AdminStatusResponse {
  configured: boolean;
  source: AdminCredentialSource;
  backendAvailable: boolean;
  authenticated: boolean;
  username: string | null;
  expiresAt?: number | null;
}

export interface AdminSession {
  token: string;
  username: string;
  source: 'env' | 'claimed' | 'extra' | 'google';
  expiresAt: number;
}

export interface AdminAccountSummary {
  username: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAccountsResponse {
  primary: { username: string; source: 'env' | 'claimed' | 'google' } | null;
  accounts: AdminAccountSummary[];
  activeSessionCount: number;
}

export interface SystemSettings {
  organizationName: string;
  defaultFiscalYear: string;
  planHeaderPeriodText: string;
  contactNote: string;
  updatedAt?: string;
}

const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  organizationName: 'โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช',
  defaultFiscalYear: '2570',
  planHeaderPeriodText: 'ประจำปีงบประมาณ พ.ศ. 2570-2571 (15 เดือน)',
  contactNote: '',
};

const EMAIL_PATTERN = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;

// Keep any fallback Bearer token strictly in JS memory; primary persistence across reloads uses HttpOnly cookie.
let inMemoryAdminSession: AdminSession | null = null;

export function getInMemoryAdminSession(): AdminSession | null {
  if (inMemoryAdminSession && Date.now() >= inMemoryAdminSession.expiresAt) {
    inMemoryAdminSession = null;
  }
  return inMemoryAdminSession;
}

export function clearInMemoryAdminSession(): void {
  inMemoryAdminSession = null;
}

function getAuthHeaders(): Record<string, string> {
  const current = getInMemoryAdminSession();
  if (!current?.token) return {};
  return { Authorization: `Bearer ${current.token}` };
}

const TRANSIENT_HTTP_STATUSES = new Set([502, 503, 504]);
const STATUS_MAX_RETRIES = 2;
const STATUS_RETRY_DELAY_MS = 700;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readJsonSafe<T>(res: Response): Promise<T | null> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return null;
  }
  try {
    const text = await res.text();
    if (!text.trim()) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function timestampToIso(value: unknown): string {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate().toISOString();
  }
  return typeof value === 'string' ? value : '';
}

async function getCurrentGoogleAdminSession(): Promise<AdminSession | null> {
  const currentUser = auth.currentUser;
  if (!currentUser) return null;
  const isAdmin = await checkIsAdminUser(currentUser);
  if (!isAdmin) return null;
  return {
    token: '',
    username: currentUser.email || currentUser.displayName || 'admin',
    source: 'google',
    expiresAt: Date.now() + 8 * 60 * 60 * 1000,
  };
}

export async function fetchAdminStatus(): Promise<AdminStatusResponse> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= STATUS_MAX_RETRIES; attempt += 1) {
    try {
      const res = await fetch('/api/admin/status', {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: {
          ...getAuthHeaders(),
        },
      });

      // Static hosting (e.g., Shared App) returns 404/405 or HTML fallback index.html for /api/*
      if (res.status === 404 || res.status === 405) {
        const googleSession = await getCurrentGoogleAdminSession();
        if (googleSession) {
          inMemoryAdminSession = googleSession;
        } else {
          inMemoryAdminSession = null;
        }
        return {
          configured: true,
          source: 'google',
          backendAvailable: false,
          authenticated: Boolean(googleSession),
          username: googleSession?.username ?? null,
          expiresAt: googleSession?.expiresAt ?? null,
        };
      }

      if (!res.ok) {
        if (TRANSIENT_HTTP_STATUSES.has(res.status) && attempt < STATUS_MAX_RETRIES) {
          await sleep(STATUS_RETRY_DELAY_MS * (attempt + 1));
          continue;
        }
        const errPayload = await readJsonSafe<{ error?: string }>(res);
        throw new Error(
          errPayload?.error || `ไม่สามารถตรวจสอบสถานะระบบแอดมินได้ (รหัส ${res.status})`
        );
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        const googleSession = await getCurrentGoogleAdminSession();
        if (googleSession) {
          inMemoryAdminSession = googleSession;
        } else {
          inMemoryAdminSession = null;
        }
        return {
          configured: true,
          source: 'google',
          backendAvailable: false,
          authenticated: Boolean(googleSession),
          username: googleSession?.username ?? null,
          expiresAt: googleSession?.expiresAt ?? null,
        };
      }

      const data = await readJsonSafe<AdminStatusResponse>(res);
      if (
        !data ||
        typeof data.configured !== 'boolean' ||
        typeof data.authenticated !== 'boolean'
      ) {
        if (attempt < STATUS_MAX_RETRIES) {
          await sleep(STATUS_RETRY_DELAY_MS * (attempt + 1));
          continue;
        }
        throw new Error('การตอบกลับจากเซิร์ฟเวอร์ไม่ถูกต้อง กรุณากดลองใหม่อีกครั้ง');
      }

      if (!data.authenticated) {
        const googleSession = await getCurrentGoogleAdminSession();
        if (googleSession) {
          inMemoryAdminSession = googleSession;
          return {
            configured: data.configured,
            source: 'google',
            backendAvailable: true,
            authenticated: true,
            username: googleSession.username,
            expiresAt: googleSession.expiresAt,
          };
        }
        inMemoryAdminSession = null;
      } else if (data.username && data.source !== 'unconfigured') {
        inMemoryAdminSession = {
          token: inMemoryAdminSession?.token ?? '',
          username: data.username,
          source: data.source === 'google' ? 'google' : data.source,
          expiresAt: data.expiresAt || Date.now() + 8 * 60 * 60 * 1000,
        };
      }
      return {
        ...data,
        backendAvailable: true,
      };
    } catch (err) {
      const isNetworkError = err instanceof TypeError;
      if (isNetworkError && attempt < STATUS_MAX_RETRIES) {
        await sleep(STATUS_RETRY_DELAY_MS * (attempt + 1));
        continue;
      }
      if (isNetworkError) {
        lastError = new Error(
          'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ตรวจสอบแอดมินได้ กรุณากดลองใหม่อีกครั้ง'
        );
      } else {
        lastError =
          err instanceof Error ? err : new Error('ไม่สามารถตรวจสอบสถานะระบบแอดมินได้');
      }
    }
  }

  throw lastError || new Error('ไม่สามารถตรวจสอบสถานะระบบแอดมินได้');
}

export async function loginAdminWithGoogle(): Promise<AdminSession> {
  let email = '';
  try {
    const cred = await signInWithGoogle();
    email = cred.user.email || '';
    const isAdmin = await checkIsAdminUser(cred.user);
    if (!isAdmin) {
      await signOutUser().catch(() => {});
      throw new Error(
        `บัญชี Google (${email || 'ไม่ระบุอีเมล'}) ไม่มีสิทธิ์ผู้ดูแลระบบ (Admin) กรุณาเข้าสู่ระบบด้วยอีเมล ${BOOTSTRAP_ADMIN_EMAIL} หรือให้แอดมินหลักเพิ่มสิทธิ์ก่อน`
      );
    }
    const session: AdminSession = {
      token: '',
      username: email || cred.user.displayName || 'admin',
      source: 'google',
      expiresAt: Date.now() + 8 * 60 * 60 * 1000,
    };
    inMemoryAdminSession = session;
    return session;
  } catch (err) {
    if (err instanceof Error && err.message.includes('ไม่มีสิทธิ์ผู้ดูแลระบบ')) {
      throw err;
    }
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('ยกเลิกการเข้าสู่ระบบด้วย Google');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ Google กรุณาอนุญาตป๊อปอัปแล้วลองใหม่');
    }
    throw new Error(
      err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบแอดมินด้วย Google ได้'
    );
  }
}

export async function setupAdminCredentials(
  username: string,
  password: string
): Promise<AdminSession> {
  let res: Response;
  try {
    res = await fetch('/api/admin/setup', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    throw new Error('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
  }
  const data = await readJsonSafe<Partial<AdminSession> & { error?: string }>(res);
  if (!res.ok || !data?.token || !data?.username) {
    throw new Error(
      data?.error ||
        (res.ok
          ? 'การตอบกลับจากเซิร์ฟเวอร์ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง'
          : `ตั้งค่าบัญชีแอดมินไม่สำเร็จ (รหัส ${res.status})`)
    );
  }
  const session: AdminSession = {
    token: data.token,
    username: data.username,
    source: data.source === 'env' ? 'env' : 'claimed',
    expiresAt: data.expiresAt || Date.now() + 8 * 60 * 60 * 1000,
  };
  inMemoryAdminSession = session;
  return session;
}

export async function loginAdmin(username: string, password: string): Promise<AdminSession> {
  let res: Response;
  try {
    res = await fetch('/api/admin/login', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    throw new Error('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
  }
  if (res.status === 404 || res.status === 405) {
    throw new Error(
      'แอพที่เผยแพร่รองรับการเข้าสู่ระบบแอดมินผ่านบัญชี Google กรุณากดปุ่ม "เข้าสู่ระบบด้วย Google" ด้านล่าง'
    );
  }
  const data = await readJsonSafe<Partial<AdminSession> & { error?: string }>(res);
  if (!res.ok || !data?.token || !data?.username) {
    throw new Error(
      data?.error ||
        (res.ok
          ? 'การตอบกลับจากเซิร์ฟเวอร์ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง'
          : res.status === 401
            ? 'รหัสผู้ใช้หรือรหัสผ่านแอดมินไม่ถูกต้อง'
            : `ไม่สามารถเข้าสู่ระบบแอดมินได้ (รหัส ${res.status})`)
    );
  }
  const session: AdminSession = {
    token: data.token,
    username: data.username,
    source: data.source === 'env' ? 'env' : data.source === 'extra' ? 'extra' : 'claimed',
    expiresAt: data.expiresAt || Date.now() + 8 * 60 * 60 * 1000,
  };
  inMemoryAdminSession = session;
  return session;
}

export async function changeAdminCredentials(
  currentPassword: string,
  newUsername: string,
  newPassword: string
): Promise<AdminSession> {
  let res: Response;
  try {
    res = await fetch('/api/admin/change-credentials', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...getAuthHeaders(),
      },
      body: JSON.stringify({ currentPassword, newUsername, newPassword }),
    });
  } catch {
    throw new Error('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
  }
  const data = await readJsonSafe<Partial<AdminSession> & { error?: string }>(res);
  if (!res.ok || !data?.token || !data?.username) {
    throw new Error(
      data?.error ||
        (res.ok
          ? 'การตอบกลับจากเซิร์ฟเวอร์ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง'
          : `เปลี่ยนรหัสแอดมินไม่สำเร็จ (รหัส ${res.status})`)
    );
  }
  const session: AdminSession = {
    token: data.token,
    username: data.username,
    source: data.source === 'extra' ? 'extra' : 'claimed',
    expiresAt: data.expiresAt || Date.now() + 8 * 60 * 60 * 1000,
  };
  inMemoryAdminSession = session;
  return session;
}

export async function fetchAdminAccounts(
  sessionSource?: AdminSession['source']
): Promise<AdminAccountsResponse> {
  if (sessionSource === 'google') {
    const path = 'admin_emails';
    try {
      const snap = await getDocs(queryLimitAdminEmails());
      const accounts: AdminAccountSummary[] = snap.docs.map((docSnap) => {
        const data = docSnap.data();
        const email = typeof data.email === 'string' ? data.email : docSnap.id;
        return {
          username: email,
          displayName: typeof data.displayName === 'string' ? data.displayName : email,
          createdAt: timestampToIso(data.updatedAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      });
      return {
        primary: { username: BOOTSTRAP_ADMIN_EMAIL, source: 'google' },
        accounts,
        activeSessionCount: 1,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  const res = await fetch('/api/admin/accounts', {
    cache: 'no-store',
    credentials: 'same-origin',
    headers: {
      ...getAuthHeaders(),
    },
  });
  const data = await readJsonSafe<AdminAccountsResponse & { error?: string }>(res);
  if (!res.ok || !data || !Array.isArray(data.accounts)) {
    throw new Error(data?.error || 'ไม่สามารถโหลดรายชื่อผู้ดูแลระบบได้');
  }
  return data;
}

function queryLimitAdminEmails() {
  return query(collection(db, 'admin_emails'), limit(50));
}

export async function createAdminAccount(
  input: {
    username: string;
    displayName: string;
    password: string;
  },
  sessionSource?: AdminSession['source']
): Promise<AdminAccountSummary> {
  if (sessionSource === 'google') {
    const emailLower = input.username.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(emailLower) || emailLower.length > 128) {
      throw new Error('กรุณากรอกอีเมล Google ที่ถูกต้อง (เช่น user@gmail.com)');
    }
    if (emailLower === BOOTSTRAP_ADMIN_EMAIL) {
      throw new Error('อีเมลนี้เป็นผู้ดูแลระบบหลักอยู่แล้ว');
    }
    const path = `admin_emails/${emailLower}`;
    try {
      const displayName = (input.displayName || emailLower).trim().slice(0, 120);
      await setDoc(doc(db, 'admin_emails', emailLower), {
        email: emailLower,
        displayName,
        addedBy: (auth.currentUser?.email || auth.currentUser?.uid || BOOTSTRAP_ADMIN_EMAIL).slice(0, 128),
        updatedAt: serverTimestamp(),
      });
      const nowIso = new Date().toISOString();
      return {
        username: emailLower,
        displayName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  const res = await fetch('/api/admin/accounts', {
    method: 'POST',
    cache: 'no-store',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(input),
  });
  const data = await readJsonSafe<AdminAccountSummary & { error?: string }>(res);
  if (!res.ok || !data?.username) {
    throw new Error(data?.error || 'เพิ่มบัญชีแอดมินไม่สำเร็จ');
  }
  return data;
}

export async function deleteAdminAccount(
  username: string,
  sessionSource?: AdminSession['source']
): Promise<void> {
  if (sessionSource === 'google') {
    const emailLower = username.trim().toLowerCase();
    if (emailLower === BOOTSTRAP_ADMIN_EMAIL) {
      throw new Error('ไม่สามารถลบผู้ดูแลระบบหลักได้');
    }
    const path = `admin_emails/${emailLower}`;
    try {
      await deleteDoc(doc(db, 'admin_emails', emailLower));
      return;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  const res = await fetch(`/api/admin/accounts/${encodeURIComponent(username)}`, {
    method: 'DELETE',
    cache: 'no-store',
    credentials: 'same-origin',
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
      ...getAuthHeaders(),
    },
  });
  const data = await readJsonSafe<{ ok?: boolean; error?: string }>(res);
  if (!res.ok) {
    throw new Error(data?.error || 'ลบบัญชีแอดมินไม่สำเร็จ');
  }
}

export async function revokeOtherAdminSessions(): Promise<number> {
  const res = await fetch('/api/admin/revoke-other-sessions', {
    method: 'POST',
    cache: 'no-store',
    credentials: 'same-origin',
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
      ...getAuthHeaders(),
    },
  });
  const data = await readJsonSafe<{ ok?: boolean; revokedCount?: number; error?: string }>(res);
  if (!res.ok) {
    throw new Error(data?.error || 'ไม่สามารถออกจากเซสชันอื่นได้');
  }
  return data?.revokedCount ?? 0;
}

async function readSettingsFromFirestore(): Promise<SystemSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'app_settings', 'public'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      organizationName:
        typeof data.organizationName === 'string' && data.organizationName.trim()
          ? data.organizationName.trim()
          : DEFAULT_SYSTEM_SETTINGS.organizationName,
      defaultFiscalYear:
        typeof data.defaultFiscalYear === 'string' && /^\d{4}$/.test(data.defaultFiscalYear.trim())
          ? data.defaultFiscalYear.trim()
          : DEFAULT_SYSTEM_SETTINGS.defaultFiscalYear,
      planHeaderPeriodText:
        typeof data.planHeaderPeriodText === 'string' && data.planHeaderPeriodText.trim()
          ? data.planHeaderPeriodText.trim()
          : DEFAULT_SYSTEM_SETTINGS.planHeaderPeriodText,
      contactNote: typeof data.contactNote === 'string' ? data.contactNote.trim() : '',
      updatedAt: timestampToIso(data.updatedAt),
    };
  } catch {
    return null;
  }
}

export async function fetchPublicSettings(): Promise<SystemSettings> {
  try {
    const res = await fetch('/api/settings/public', {
      cache: 'no-store',
      credentials: 'same-origin',
    });
    const data = await readJsonSafe<SystemSettings>(res);
    if (res.ok && data?.organizationName) {
      return data;
    }
  } catch {
    // Fallback to Firestore
  }

  const fsSettings = await readSettingsFromFirestore();
  return fsSettings ?? { ...DEFAULT_SYSTEM_SETTINGS };
}

export async function fetchAdminSettings(
  sessionSource?: AdminSession['source']
): Promise<SystemSettings> {
  if (sessionSource === 'google') {
    const fsSettings = await readSettingsFromFirestore();
    return fsSettings ?? { ...DEFAULT_SYSTEM_SETTINGS };
  }

  const res = await fetch('/api/admin/settings', {
    cache: 'no-store',
    credentials: 'same-origin',
    headers: {
      ...getAuthHeaders(),
    },
  });
  const data = await readJsonSafe<SystemSettings & { error?: string }>(res);
  if (!res.ok || !data?.organizationName) {
    throw new Error(data?.error || 'ไม่สามารถโหลดการตั้งค่าระบบได้');
  }
  return data;
}

export async function updateAdminSettings(
  input: Omit<SystemSettings, 'updatedAt'>,
  sessionSource?: AdminSession['source']
): Promise<SystemSettings> {
  if (sessionSource === 'google') {
    const path = 'app_settings/public';
    const payload = {
      organizationName: input.organizationName.trim().slice(0, 160),
      defaultFiscalYear: input.defaultFiscalYear.trim().slice(0, 4),
      planHeaderPeriodText:
        (input.planHeaderPeriodText || DEFAULT_SYSTEM_SETTINGS.planHeaderPeriodText)
          .trim()
          .slice(0, 160),
      contactNote: (input.contactNote || '').trim().slice(0, 200),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'app_settings', 'public'), payload);
      return {
        organizationName: payload.organizationName,
        defaultFiscalYear: payload.defaultFiscalYear,
        planHeaderPeriodText: payload.planHeaderPeriodText,
        contactNote: payload.contactNote,
        updatedAt: new Date().toISOString(),
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  const res = await fetch('/api/admin/settings', {
    method: 'PUT',
    cache: 'no-store',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(input),
  });
  const data = await readJsonSafe<SystemSettings & { error?: string }>(res);
  if (!res.ok || !data?.organizationName) {
    throw new Error(data?.error || 'บันทึกการตั้งค่าระบบไม่สำเร็จ');
  }
  return data;
}

export async function logoutAdmin(): Promise<void> {
  const headers = getAuthHeaders();
  inMemoryAdminSession = null;
  if (auth.currentUser) {
    await signOutUser().catch(() => {});
  }
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...headers,
      },
    });
  } catch {
    // Ignore network errors on client logout
  }
}
