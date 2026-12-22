export type AdminCredentialSource = 'env' | 'claimed' | 'extra' | 'unconfigured';

export interface AdminStatusResponse {
  configured: boolean;
  source: AdminCredentialSource;
  authenticated: boolean;
  username: string | null;
  expiresAt?: number | null;
}

export interface AdminSession {
  token: string;
  username: string;
  source: 'env' | 'claimed' | 'extra';
  expiresAt: number;
}

export interface AdminAccountSummary {
  username: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAccountsResponse {
  primary: { username: string; source: 'env' | 'claimed' } | null;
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
        inMemoryAdminSession = null;
      } else if (data.username && data.source !== 'unconfigured') {
        inMemoryAdminSession = {
          token: inMemoryAdminSession?.token ?? '',
          username: data.username,
          source: data.source,
          expiresAt: data.expiresAt || Date.now() + 8 * 60 * 60 * 1000,
        };
      }
      return data;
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

export async function fetchAdminAccounts(): Promise<AdminAccountsResponse> {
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

export async function createAdminAccount(input: {
  username: string;
  displayName: string;
  password: string;
}): Promise<AdminAccountSummary> {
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

export async function deleteAdminAccount(username: string): Promise<void> {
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

export async function fetchPublicSettings(): Promise<SystemSettings> {
  const res = await fetch('/api/settings/public', {
    cache: 'no-store',
    credentials: 'same-origin',
  });
  const data = await readJsonSafe<SystemSettings>(res);
  if (!res.ok || !data?.organizationName) {
    throw new Error('ไม่สามารถโหลดค่าตั้งต้นระบบได้');
  }
  return data;
}

export async function fetchAdminSettings(): Promise<SystemSettings> {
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
  input: Omit<SystemSettings, 'updatedAt'>
): Promise<SystemSettings> {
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
