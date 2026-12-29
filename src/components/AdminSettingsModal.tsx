import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  changeAdminCredentials,
  createAdminAccount,
  deleteAdminAccount,
  fetchAdminAccounts,
  fetchAdminSettings,
  revokeOtherAdminSessions,
  updateAdminSettings,
  type AdminAccountsResponse,
  type AdminSession,
  type SystemSettings,
} from '../services/adminAuthService';

type SettingsTab = 'account' | 'admins' | 'system';

interface AdminSettingsModalProps {
  isOpen: boolean;
  activeSession: AdminSession | null;
  onClose: () => void;
  onSessionUpdated: (session: AdminSession) => void;
  onSettingsUpdated: (settings: SystemSettings) => void;
}

function formatThaiDateTime(value: number | string | undefined | null): string {
  if (!value) return '-';
  const date = typeof value === 'number' ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminSettingsModal({
  isOpen,
  activeSession,
  onClose,
  onSessionUpdated,
  onSettingsUpdated,
}: AdminSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('account');

  // Account & password tab state
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextUsername, setNextUsername] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [savingCreds, setSavingCreds] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);

  // Admin accounts tab state
  const [accountsData, setAccountsData] = useState<AdminAccountsResponse | null>(null);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [newAdminDisplayName, setNewAdminDisplayName] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [showNewAdminPass, setShowNewAdminPass] = useState(false);
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<string | null>(null);
  const [deletingUser, setDeletingUser] = useState<string | null>(null);

  // System settings tab state
  const [orgName, setOrgName] = useState('');
  const [defaultFiscalYear, setDefaultFiscalYear] = useState('2570');
  const [planHeaderPeriodText, setPlanHeaderPeriodText] = useState('');
  const [contactNote, setContactNote] = useState('');
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Shared feedback messages
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadAccounts = useCallback(async () => {
    if (!activeSession) return;
    setLoadingAccounts(true);
    try {
      const res = await fetchAdminAccounts(activeSession.source);
      setAccountsData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถโหลดรายชื่อแอดมินได้');
    } finally {
      setLoadingAccounts(false);
    }
  }, [activeSession]);

  const loadSystemSettings = useCallback(async () => {
    if (!activeSession) return;
    setLoadingSettings(true);
    try {
      const res = await fetchAdminSettings(activeSession.source);
      setOrgName(res.organizationName);
      setDefaultFiscalYear(res.defaultFiscalYear);
      setPlanHeaderPeriodText(res.planHeaderPeriodText);
      setContactNote(res.contactNote || '');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถโหลดการตั้งค่าระบบได้');
    } finally {
      setLoadingSettings(false);
    }
  }, [activeSession]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setSuccessMsg('');
    setConfirmDeleteUser(null);
    setCurrentPassword('');
    setNextPassword('');
    setConfirmPassword('');
    setNextUsername(activeSession?.username || '');
    setNewAdminUsername('');
    setNewAdminDisplayName('');
    setNewAdminPassword('');
    setShowPass(false);
    setShowNewAdminPass(false);
    void loadAccounts();
    void loadSystemSettings();
  }, [isOpen, activeSession?.username, loadAccounts, loadSystemSettings]);

  if (!isOpen || !activeSession) return null;

  const isEnvPrimary = activeSession.source === 'env';
  const isGoogleAdmin = activeSession.source === 'google';

  const switchTab = (tab: SettingsTab) => {
    setActiveTab(tab);
    setErrorMsg('');
    setSuccessMsg('');
    setConfirmDeleteUser(null);
  };

  const handleChangeCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!currentPassword) {
      setErrorMsg('กรุณากรอกรหัสผ่านเดิม');
      return;
    }
    if (nextUsername.trim().length < 3) {
      setErrorMsg('ชื่อผู้ใช้แอดมินต้องมีอย่างน้อย 3 ตัวอักษร');
      return;
    }
    if (nextPassword.length < 6) {
      setErrorMsg('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (nextPassword !== confirmPassword) {
      setErrorMsg('ยืนยันรหัสผ่านใหม่ไม่ตรงกัน');
      return;
    }

    setSavingCreds(true);
    try {
      const updated = await changeAdminCredentials(
        currentPassword,
        nextUsername.trim(),
        nextPassword
      );
      onSessionUpdated(updated);
      setCurrentPassword('');
      setNextPassword('');
      setConfirmPassword('');
      setSuccessMsg('อัปเดตรหัสผู้ใช้และรหัสผ่านเรียบร้อยแล้ว');
      await loadAccounts();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เปลี่ยนรหัสแอดมินไม่สำเร็จ');
    } finally {
      setSavingCreds(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setRevokingSessions(true);
    try {
      const count = await revokeOtherAdminSessions();
      setSuccessMsg(
        count > 0
          ? `ออกจากระบบอุปกรณ์/เซสชันอื่นเรียบร้อยแล้ว (${count} รายการ)`
          : 'ไม่มีเซสชันอื่นที่กำลังเปิดใช้งานอยู่'
      );
      await loadAccounts();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถออกจากเซสชันอื่นได้');
    } finally {
      setRevokingSessions(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (isGoogleAdmin) {
      const email = newAdminUsername.trim().toLowerCase();
      if (!email.includes('@')) {
        setErrorMsg('กรุณากรอกอีเมล Google ที่ถูกต้อง');
        return;
      }
      setAddingAdmin(true);
      try {
        await createAdminAccount(
          {
            username: email,
            displayName: newAdminDisplayName.trim(),
            password: '',
          },
          activeSession.source
        );
        setNewAdminUsername('');
        setNewAdminDisplayName('');
        setSuccessMsg('เพิ่มอีเมลแอดมินใหม่เรียบร้อยแล้ว');
        await loadAccounts();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'เพิ่มบัญชีแอดมินไม่สำเร็จ');
      } finally {
        setAddingAdmin(false);
      }
      return;
    }

    if (newAdminUsername.trim().length < 3) {
      setErrorMsg('ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร');
      return;
    }
    if (newAdminPassword.length < 6) {
      setErrorMsg('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
      return;
    }

    setAddingAdmin(true);
    try {
      await createAdminAccount(
        {
          username: newAdminUsername.trim(),
          displayName: newAdminDisplayName.trim(),
          password: newAdminPassword,
        },
        activeSession.source
      );
      setNewAdminUsername('');
      setNewAdminDisplayName('');
      setNewAdminPassword('');
      setSuccessMsg('เพิ่มบัญชีแอดมินใหม่เรียบร้อยแล้ว');
      await loadAccounts();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เพิ่มบัญชีแอดมินไม่สำเร็จ');
    } finally {
      setAddingAdmin(false);
    }
  };

  const handleDeleteAdmin = async (username: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    setDeletingUser(username);
    try {
      await deleteAdminAccount(username, activeSession.source);
      setConfirmDeleteUser(null);
      setSuccessMsg(`ลบบัญชีแอดมิน "${username}" เรียบร้อยแล้ว`);
      await loadAccounts();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ลบบัญชีแอดมินไม่สำเร็จ');
    } finally {
      setDeletingUser(null);
    }
  };

  const handleSaveSystemSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!orgName.trim()) {
      setErrorMsg('กรุณากรอกชื่อหน่วยงาน');
      return;
    }
    if (!/^\d{4}$/.test(defaultFiscalYear.trim())) {
      setErrorMsg('ปีงบประมาณค่าตั้งต้นต้องเป็นตัวเลข 4 หลัก (เช่น 2570)');
      return;
    }

    setSavingSettings(true);
    try {
      const updated = await updateAdminSettings(
        {
          organizationName: orgName.trim(),
          defaultFiscalYear: defaultFiscalYear.trim(),
          planHeaderPeriodText: planHeaderPeriodText.trim(),
          contactNote: contactNote.trim(),
        },
        activeSession.source
      );
      onSettingsUpdated(updated);
      setOrgName(updated.organizationName);
      setDefaultFiscalYear(updated.defaultFiscalYear);
      setPlanHeaderPeriodText(updated.planHeaderPeriodText);
      setContactNote(updated.contactNote || '');
      setSuccessMsg('บันทึกการตั้งค่าระบบเรียบร้อยแล้ว');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'บันทึกการตั้งค่าระบบไม่สำเร็จ');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-settings-modal-title"
    >
      <div className="bg-white border border-violet-200/80 rounded-2xl w-full max-w-2xl max-h-[90vh] shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-violet-200/80 flex items-center justify-between gap-3 bg-gradient-to-r from-violet-50/90 via-rose-50/45 to-sky-50/90 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-violet-100 text-violet-700 border border-violet-200 shrink-0">
              <Settings className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="admin-settings-modal-title"
                className="text-sm sm:text-base font-semibold text-violet-950 truncate"
              >
                ตั้งค่าแอดมิน
              </h2>
              <p className="text-xs text-slate-500 truncate">
                จัดการบัญชีผู้ดูแลระบบ ความปลอดภัยเซสชัน และค่าตั้งต้นของระบบ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-violet-100/70 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 bg-slate-50/70 flex items-center gap-1 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => switchTab('account')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'account'
                ? 'border-violet-600 text-violet-900 bg-white rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>บัญชีและความปลอดภัย</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab('admins')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'admins'
                ? 'border-violet-600 text-violet-900 bg-white rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>รายชื่อแอดมิน</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab('system')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'system'
                ? 'border-violet-600 text-violet-900 bg-white rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>ค่าตั้งต้นระบบ</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 leading-relaxed">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {activeTab === 'account' && (
            <div className="space-y-4">
              {/* Current session summary */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-800">
                    บัญชีที่กำลังเข้าสู่ระบบ
                  </div>
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-800 font-medium">
                    {activeSession.source === 'env'
                      ? 'แอดมินหลัก (Secrets)'
                      : activeSession.source === 'google'
                        ? 'แอดมิน (Google Auth)'
                        : activeSession.source === 'claimed'
                          ? 'แอดมินหลัก (เซิร์ฟเวอร์)'
                          : 'แอดมินเพิ่มเติม'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-slate-500">
                      {isGoogleAdmin ? 'อีเมลบัญชี Google' : 'ชื่อผู้ใช้ (User)'}
                    </div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-900">
                      {activeSession.username}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">เซสชันหมดอายุ</div>
                    <div className="mt-0.5 font-medium text-slate-900">
                      {formatThaiDateTime(activeSession.expiresAt)}
                    </div>
                  </div>
                  {!isGoogleAdmin && (
                    <div>
                      <div className="text-slate-500">เซสชันแอดมินที่เปิดใช้งาน</div>
                      <div className="mt-0.5 font-medium text-slate-900">
                        {accountsData ? `${accountsData.activeSessionCount} รายการ` : '-'}
                      </div>
                    </div>
                  )}
                </div>
                {!isGoogleAdmin && (
                  <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-500">
                      หากเคยเข้าสู่ระบบไว้บนอุปกรณ์อื่น สามารถสั่งออกจากเซสชันอื่นทั้งหมดได้ทันที
                    </p>
                    <button
                      type="button"
                      disabled={revokingSessions}
                      onClick={() => void handleRevokeOtherSessions()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>
                        {revokingSessions ? 'กำลังดำเนินการ...' : 'ออกจากเซสชันอื่นทั้งหมด'}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Password change section */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <KeyRound className="w-3.5 h-3.5 text-violet-600" />
                  <span>เปลี่ยนชื่อผู้ใช้และรหัสผ่าน</span>
                </div>

                {isGoogleAdmin ? (
                  <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 leading-relaxed">
                    คุณกำลังเข้าสู่ระบบด้วยบัญชี Google (ยืนยันตัวตนผ่านระบบของ Google โดยตรง)
                    หากต้องการเพิ่มสิทธิ์ให้อีเมลอื่นเข้าใช้ระบบแอดมินได้ สามารถเพิ่มได้ที่แท็บ{' '}
                    <strong>รายชื่อแอดมิน</strong>
                  </div>
                ) : isEnvPrimary ? (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                    บัญชีแอดมินหลักถูกกำหนดผ่านค่า Secrets ของระบบ (
                    <span className="font-mono">ADMIN_USERNAME</span> /{' '}
                    <span className="font-mono">ADMIN_PASSWORD</span>) หากต้องการเปลี่ยนรหัสผ่านบัญชีหลัก
                    กรุณาแก้ไขที่หน้า <strong>Settings &rarr; Secrets</strong> หรือสามารถเพิ่มบัญชีแอดมินเพิ่มเติมได้ที่แท็บ{' '}
                    <strong>รายชื่อแอดมิน</strong>
                  </div>
                ) : (
                  <form onSubmit={handleChangeCredentials} className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        รหัสผ่านเดิม <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่านเดิม"
                        className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          ชื่อผู้ใช้ใหม่ <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          autoComplete="username"
                          value={nextUsername}
                          onChange={(e) => setNextUsername(e.target.value)}
                          placeholder="อย่างน้อย 3 ตัวอักษร"
                          className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          รหัสผ่านใหม่ <span className="text-rose-600">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type={showPass ? 'text' : 'password'}
                            required
                            autoComplete="new-password"
                            value={nextPassword}
                            onChange={(e) => setNextPassword(e.target.value)}
                            placeholder="อย่างน้อย 6 ตัวอักษร"
                            className="w-full pl-3 pr-9 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPass((p) => !p)}
                            aria-label={showPass ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                          >
                            {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ยืนยันรหัสผ่านใหม่ <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                        className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingCreds}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-violet-600 rounded-lg hover:bg-violet-700 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>{savingCreds ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}

          {activeTab === 'admins' && (
            <div className="space-y-4">
              {/* List of existing admin accounts */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    รายชื่อผู้ดูแลระบบทั้งหมด
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadAccounts()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingAccounts ? 'animate-spin' : ''}`} />
                    <span>รีเฟรช</span>
                  </button>
                </div>

                {loadingAccounts && !accountsData ? (
                  <div className="p-4 text-xs text-slate-500 text-center">
                    กำลังโหลดรายชื่อผู้ดูแลระบบ...
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {accountsData?.primary && (
                      <li className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-mono font-semibold text-slate-900">
                              {accountsData.primary.username}
                            </span>
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 font-medium">
                              แอดมินหลัก
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {accountsData.primary.source === 'env'
                              ? 'กำหนดผ่าน Secrets ของระบบ'
                              : accountsData.primary.source === 'google'
                                ? 'ผู้ดูแลระบบหลัก (Google Auth)'
                                : 'ตั้งค่าไว้บนเซิร์ฟเวอร์'}
                          </div>
                        </div>
                      </li>
                    )}

                    {accountsData?.accounts.map((acc) => {
                      const isSelf =
                        (activeSession.source === 'extra' &&
                          activeSession.username === acc.username) ||
                        (isGoogleAdmin &&
                          activeSession.username.toLowerCase() === acc.username.toLowerCase());
                      const isConfirming = confirmDeleteUser === acc.username;
                      return (
                        <li
                          key={acc.username}
                          className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-mono font-semibold text-slate-900">
                                {acc.username}
                              </span>
                              {acc.displayName && acc.displayName !== acc.username && (
                                <span className="text-xs text-slate-600">({acc.displayName})</span>
                              )}
                              {isSelf && (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium">
                                  กำลังใช้งาน
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              อัปเดตล่าสุด: {formatThaiDateTime(acc.updatedAt || acc.createdAt)}
                            </div>
                          </div>

                          {!isSelf && (
                            <div className="flex items-center gap-1.5">
                              {isConfirming ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={deletingUser === acc.username}
                                    onClick={() => void handleDeleteAdmin(acc.username)}
                                    className="px-2.5 py-1 text-[11px] font-medium text-white bg-rose-600 rounded-md hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                                  >
                                    {deletingUser === acc.username ? 'กำลังลบ...' : 'ยืนยันลบ'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUser(null)}
                                    className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 cursor-pointer"
                                  >
                                    ยกเลิก
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUser(acc.username)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-md hover:bg-rose-100 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>ลบ</span>
                                </button>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}

                    {accountsData && accountsData.accounts.length === 0 && (
                      <li className="px-4 py-3 text-xs text-slate-500 text-center">
                        ยังไม่มีบัญชีแอดมินเพิ่มเติม สามารถเพิ่มได้จากฟอร์มด้านล่าง
                      </li>
                    )}
                  </ul>
                )}
              </div>

              {/* Add new admin account */}
              <form
                onSubmit={handleAddAdmin}
                className="rounded-xl border border-slate-200 p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <UserPlus className="w-3.5 h-3.5 text-violet-600" />
                  <span>
                    {isGoogleAdmin
                      ? 'เพิ่มอีเมลบัญชี Google ที่มีสิทธิ์แอดมิน'
                      : 'เพิ่มบัญชีแอดมินใหม่'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {isGoogleAdmin ? 'อีเมล Google (Email)' : 'ชื่อผู้ใช้ (User)'}{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type={isGoogleAdmin ? 'email' : 'text'}
                      required
                      value={newAdminUsername}
                      onChange={(e) => setNewAdminUsername(e.target.value)}
                      placeholder={isGoogleAdmin ? 'เช่น staff@gmail.com' : 'เช่น plan_admin'}
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ชื่อแสดงผล (ไม่บังคับ)
                    </label>
                    <input
                      type="text"
                      value={newAdminDisplayName}
                      onChange={(e) => setNewAdminDisplayName(e.target.value)}
                      placeholder="เช่น เจ้าหน้าที่กลุ่มงานแผน"
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                </div>
                {!isGoogleAdmin && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      รหัสผ่าน <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showNewAdminPass ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={newAdminPassword}
                        onChange={(e) => setNewAdminPassword(e.target.value)}
                        placeholder="อย่างน้อย 6 ตัวอักษร"
                        className="w-full pl-3 pr-9 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewAdminPass((p) => !p)}
                        aria-label={showNewAdminPass ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showNewAdminPass ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      รหัสผ่านจะถูกเข้ารหัสอย่างปลอดภัยบนเซิร์ฟเวอร์ก่อนจัดเก็บ
                    </p>
                  </div>
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingAdmin}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-violet-600 rounded-lg hover:bg-violet-700 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {addingAdmin
                        ? 'กำลังเพิ่ม...'
                        : isGoogleAdmin
                          ? 'เพิ่มสิทธิ์อีเมลแอดมิน'
                          : 'เพิ่มบัญชีแอดมิน'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'system' && (
            <form onSubmit={handleSaveSystemSettings} className="space-y-4">
              {loadingSettings ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  กำลังโหลดการตั้งค่าระบบ...
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-slate-200 p-4 space-y-3.5">
                    <div>
                      <label
                        htmlFor="settings-org-name"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        ชื่อหน่วยงาน / โรงพยาบาล <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="settings-org-name"
                        type="text"
                        required
                        maxLength={160}
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        placeholder="โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช"
                        className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor="settings-fiscal-year"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          ปีงบประมาณค่าตั้งต้น <span className="text-rose-600">*</span>
                        </label>
                        <input
                          id="settings-fiscal-year"
                          type="text"
                          required
                          maxLength={4}
                          value={defaultFiscalYear}
                          onChange={(e) =>
                            setDefaultFiscalYear(e.target.value.replace(/\D/g, '').slice(0, 4))
                          }
                          placeholder="2570"
                          className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500 font-mono"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="settings-period-text"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          ข้อความช่วงปีในหัวตารางแผนปฏิบัติการ
                        </label>
                        <input
                          id="settings-period-text"
                          type="text"
                          maxLength={160}
                          value={planHeaderPeriodText}
                          onChange={(e) => setPlanHeaderPeriodText(e.target.value)}
                          placeholder="ประจำปีงบประมาณ พ.ศ. 2570-2571 (15 เดือน)"
                          className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="settings-contact-note"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        ข้อมูลติดต่อสอบถามสำหรับผู้ส่งแผน (ไม่บังคับ)
                      </label>
                      <input
                        id="settings-contact-note"
                        type="text"
                        maxLength={200}
                        value={contactNote}
                        onChange={(e) => setContactNote(e.target.value)}
                        placeholder="เช่น กลุ่มงานยุทธศาสตร์ โทร. 1234"
                        className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-violet-600 rounded-lg hover:bg-violet-700 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{savingSettings ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่าระบบ'}</span>
                    </button>
                  </div>
                </>
              )}
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
