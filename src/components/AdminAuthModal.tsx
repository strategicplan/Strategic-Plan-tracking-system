import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, RefreshCw, ShieldCheck, X } from 'lucide-react';
import {
  changeAdminCredentials,
  fetchAdminStatus,
  loginAdmin,
  loginAdminWithGoogle,
  setupAdminCredentials,
  type AdminCredentialSource,
  type AdminSession,
} from '../services/adminAuthService';

export type AdminModalMode = 'login' | 'change';

interface AdminAuthModalProps {
  isOpen: boolean;
  mode: AdminModalMode;
  activeSession: AdminSession | null;
  onClose: () => void;
  onAuthenticated: (session: AdminSession) => void;
}

export function AdminAuthModal({
  isOpen,
  mode,
  activeSession,
  onClose,
  onAuthenticated,
}: AdminAuthModalProps) {
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [backendAvailable, setBackendAvailable] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [source, setSource] = useState<AdminCredentialSource>('claimed');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const statusReqIdRef = useRef(0);

  const checkStatus = useCallback(async () => {
    const reqId = ++statusReqIdRef.current;
    setStatusLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchAdminStatus();
      if (statusReqIdRef.current !== reqId) return;
      setBackendAvailable(res.backendAvailable);
      setConfigured(res.configured);
      setSource(res.source);
      setStatusLoaded(true);
      if (res.authenticated && res.username && res.source !== 'unconfigured') {
        onAuthenticated({
          token: '',
          username: res.username,
          source: res.source,
          expiresAt: res.expiresAt || Date.now() + 8 * 60 * 60 * 1000,
        });
        onClose();
        return;
      }
      if (!res.configured) {
        setUsername((prev) => prev || 'admin');
      }
    } catch (err) {
      if (statusReqIdRef.current !== reqId) return;
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ตรวจสอบแอดมินได้'
      );
    } finally {
      if (statusReqIdRef.current === reqId) {
        setStatusLoading(false);
      }
    }
  }, [onAuthenticated, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setPassword('');
    setConfirmPassword('');
    setCurrentPassword('');
    setShowPassword(false);

    if (mode === 'change') {
      setUsername(activeSession?.username || '');
      setSource(activeSession?.source || 'claimed');
      setConfigured(true);
      setStatusLoaded(true);
      return;
    }

    setUsername('');
    setStatusLoaded(false);
    void checkStatus();
    return () => {
      statusReqIdRef.current += 1;
    };
  }, [isOpen, mode, activeSession, checkStatus]);

  if (!isOpen) return null;

  const isFirstRunSetup = mode === 'login' && !configured;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (mode === 'change') {
      if (!currentPassword) {
        setErrorMsg('กรุณากรอกรหัสผ่านเดิม');
        return;
      }
      if (username.trim().length < 3) {
        setErrorMsg('ชื่อผู้ใช้แอดมินต้องมีอย่างน้อย 3 ตัวอักษร');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('ยืนยันรหัสผ่านใหม่ไม่ตรงกัน');
        return;
      }

      setIsSubmitting(true);
      try {
        const updated = await changeAdminCredentials(currentPassword, username.trim(), password);
        onAuthenticated(updated);
        onClose();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'เปลี่ยนรหัสแอดมินไม่สำเร็จ');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (isFirstRunSetup) {
      if (username.trim().length < 3) {
        setErrorMsg('ชื่อผู้ใช้แอดมินต้องมีอย่างน้อย 3 ตัวอักษร');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('ยืนยันรหัสผ่านไม่ตรงกัน');
        return;
      }

      setIsSubmitting(true);
      try {
        const session = await setupAdminCredentials(username.trim(), password);
        onAuthenticated(session);
        onClose();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'ตั้งค่าบัญชีแอดมินไม่สำเร็จ');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!username.trim() || !password) {
      setErrorMsg('กรุณากรอกรหัสผู้ใช้และรหัสผ่านแอดมินให้ครบถ้วน');
      return;
    }

    setIsSubmitting(true);
    try {
      const session = await loginAdmin(username.trim(), password);
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'รหัสผู้ใช้หรือรหัสผ่านแอดมินไม่ถูกต้อง');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const session = await loginAdminWithGoogle();
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบแอดมินด้วย Google ได้'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-auth-modal-title"
    >
      <div className="bg-white border border-violet-200/80 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-violet-200/80 flex items-center justify-between gap-3 bg-gradient-to-r from-violet-50/90 via-rose-50/45 to-sky-50/90">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-violet-100 text-violet-700 border border-violet-200">
              {mode === 'change' ? (
                <KeyRound className="w-4 h-4" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
            </div>
            <div>
              <h2 id="admin-auth-modal-title" className="text-sm font-semibold text-violet-950">
                {mode === 'change'
                  ? 'เปลี่ยนรหัสผู้ดูแลระบบ (แอดมิน)'
                  : isFirstRunSetup
                    ? 'ตั้งค่ารหัสแอดมินครั้งแรก'
                    : 'เข้าสู่ระบบแอดมิน'}
              </h2>
              <p className="text-xs text-slate-500">
                {mode === 'change'
                  ? 'อัปเดตรหัสผู้ใช้และรหัสผ่านสำหรับเข้าใช้งานระบบแอดมิน'
                  : isFirstRunSetup
                    ? 'กำหนดชื่อผู้ใช้และรหัสผ่านแอดมินแยกจากระบบผู้ใช้งาน'
                    : 'กรอกรหัสผู้ใช้และรหัสผ่านแอดมินเพื่อเข้าสู่โหมดจัดการทั้งหมด'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-violet-100/70 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          {statusLoading ? (
            <div className="py-6 text-center text-sm text-slate-500">
              กำลังตรวจสอบการตั้งค่าบัญชีแอดมิน...
            </div>
          ) : mode === 'login' && !backendAvailable ? (
            <div className="space-y-4">
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 leading-relaxed">
                เข้าสู่ระบบผู้ดูแลระบบด้วยบัญชี Google ที่ได้รับสิทธิ์ (Admin)
              </div>

              {errorMsg && (
                <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 leading-relaxed">
                  {errorMsg}
                </div>
              )}

              <div className="pt-1 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleGoogleLogin()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-violet-600 rounded-lg hover:bg-violet-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {isSubmitting ? 'กำลังยืนยันตัวตน...' : 'เข้าสู่ระบบแอดมินด้วย Google'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {isFirstRunSetup && (
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 leading-relaxed">
                  ยังไม่พบรหัสแอดมินในระบบ กรุณากำหนดชื่อผู้ใช้และรหัสผ่านแอดมินครั้งแรก
                  (ระบบจะเข้ารหัสรหัสผ่านไว้บนเซิร์ฟเวอร์อย่างปลอดภัย)
                </div>
              )}

              {mode === 'change' && source === 'env' ? (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                  รหัสแอดมินถูกกำหนดผ่านค่า Secrets ของระบบ (ADMIN_USERNAME / ADMIN_PASSWORD)
                  หากต้องการเปลี่ยน กรุณาแก้ไขในหน้า Settings &rarr; Secrets
                </div>
              ) : (
                <>
                  {mode === 'change' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        รหัสผ่านเดิม <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่านเดิม"
                        className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="admin-username-input"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      {mode === 'change' ? 'ชื่อผู้ใช้แอดมินใหม่ (User)' : 'รหัสผู้ใช้แอดมิน (User)'}{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="admin-username-input"
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="เช่น admin"
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-password-input"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      {mode === 'change' ? 'รหัสผ่านใหม่ (Password)' : 'รหัสผ่าน (Password)'}{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="admin-password-input"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete={isFirstRunSetup || mode === 'change' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          isFirstRunSetup || mode === 'change'
                            ? 'อย่างน้อย 6 ตัวอักษร'
                            : 'กรอกรหัสผ่านแอดมิน'
                        }
                        className="w-full pl-3 pr-10 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {(isFirstRunSetup || mode === 'change') && (
                    <div>
                      <label
                        htmlFor="admin-confirm-password-input"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        ยืนยันรหัสผ่าน <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="admin-confirm-password-input"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่านอีกครั้ง"
                        className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  )}
                </>
              )}

              {errorMsg && (
                <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-start justify-between gap-2.5">
                  <span className="leading-relaxed">{errorMsg}</span>
                  {mode === 'login' && !statusLoaded && (
                    <button
                      type="button"
                      onClick={() => void checkStatus()}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-rose-200 text-rose-700 font-medium hover:bg-rose-100/70 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>ลองใหม่</span>
                    </button>
                  )}
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5">
                {mode === 'login' ? (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleGoogleLogin()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-violet-700 bg-violet-50 border border-violet-200 rounded-lg hover:bg-violet-100 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>เข้าสู่ระบบด้วย Google</span>
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    ยกเลิก
                  </button>
                  {!(mode === 'change' && source === 'env') && (
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-violet-600 rounded-lg hover:bg-violet-700 disabled:opacity-50 transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        {isSubmitting
                          ? 'กำลังดำเนินการ...'
                          : mode === 'change'
                            ? 'บันทึกรหัสใหม่'
                            : isFirstRunSetup
                              ? 'ตั้งค่ารหัสและเข้าสู่ระบบแอดมิน'
                              : 'เข้าสู่ระบบแอดมิน'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
