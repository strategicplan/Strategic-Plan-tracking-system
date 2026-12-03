export type AdminCredentialSource = 'env' | 'claimed' | 'unconfigured';

export interface AdminStatusResponse {
  configured: boolean;
  source: AdminCredentialSource;
  authenticated: boolean;
  username: string | null;
}

export interface AdminSession {
  token: string;
  username: string;
  source: 'env' | 'claimed';
  expiresAt: number;
}

// Keep admin session token strictly in JS memory (never in localStorage/sessionStorage).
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
  if (!current) return {};
  return { Authorization: `Bearer ${current.token}` };
}

export async function fetchAdminStatus(): Promise<AdminStatusResponse> {
  const res = await fetch('/api/admin/status', {
    headers: {
      ...getAuthHeaders(),
    },
  });
  if (!res.ok) {
    throw new Error('ไม่สามารถตรวจสอบสถานะระบบแอดมินได้');
  }
  const data = (await res.json()) as AdminStatusResponse;
  if (!data.authenticated) {
    inMemoryAdminSession = null;
  }
  return data;
}

export async function setupAdminCredentials(
  username: string,
  password: string
): Promise<AdminSession> {
  const res = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = (await res.json()) as Partial<AdminSession> & { error?: string };
  if (!res.ok || !data.token || !data.username) {
    throw new Error(data.error || 'ตั้งค่าบัญชีแอดมินไม่สำเร็จ');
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
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = (await res.json()) as Partial<AdminSession> & { error?: string };
  if (!res.ok || !data.token || !data.username) {
    throw new Error(data.error || 'รหัสผู้ใช้หรือรหัสผ่านแอดมินไม่ถูกต้อง');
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

export async function changeAdminCredentials(
  currentPassword: string,
  newUsername: string,
  newPassword: string
): Promise<AdminSession> {
  const res = await fetch('/api/admin/change-credentials', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({ currentPassword, newUsername, newPassword }),
  });
  const data = (await res.json()) as Partial<AdminSession> & { error?: string };
  if (!res.ok || !data.token || !data.username) {
    throw new Error(data.error || 'เปลี่ยนรหัสแอดมินไม่สำเร็จ');
  }
  const session: AdminSession = {
    token: data.token,
    username: data.username,
    source: 'claimed',
    expiresAt: data.expiresAt || Date.now() + 8 * 60 * 60 * 1000,
  };
  inMemoryAdminSession = session;
  return session;
}

export async function logoutAdmin(): Promise<void> {
  const headers = getAuthHeaders();
  inMemoryAdminSession = null;
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers,
    });
  } catch {
    // Ignore network errors on client logout
  }
}
