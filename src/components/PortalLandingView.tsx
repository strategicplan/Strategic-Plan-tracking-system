import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  ClipboardCheck,
  Eye,
  EyeOff,
  FilePlus2,
  Lock,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  fetchAdminStatus,
  loginAdmin,
  loginAdminWithGoogle,
  setupAdminCredentials,
  type AdminSession,
} from '../services/adminAuthService';

export type PortalUserIntent = 'create' | 'track' | 'finance';

interface PortalLandingViewProps {
  organizationName?: string;
  contactNote?: string;
  onSelectUserAction: (intent: PortalUserIntent) => void;
  onAdminAuthenticated: (session: AdminSession) => void;
}

export function PortalLandingView({
  organizationName = 'โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช',
  contactNote = '',
  onSelectUserAction,
  onAdminAuthenticated,
}: PortalLandingViewProps) {
  const [activeTab, setActiveTab] = useState<'user' | 'admin'>('user');

  const [statusLoading, setStatusLoading] = useState(false);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [backendAvailable, setBackendAvailable] = useState(true);
  const [configured, setConfigured] = useState(true);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmittingAdmin, setIsSubmittingAdmin] = useState(false);
  const [adminError, setAdminError] = useState('');
  const statusReqIdRef = useRef(0);

  const checkAdminStatus = useCallback(async () => {
    const reqId = ++statusReqIdRef.current;
    setStatusLoading(true);
    setAdminError('');
    try {
      const res = await fetchAdminStatus();
      if (statusReqIdRef.current !== reqId) return;
      setBackendAvailable(res.backendAvailable);
      setConfigured(res.configured);
      setStatusLoaded(true);
      if (res.authenticated && res.username && res.source !== 'unconfigured') {
        onAdminAuthenticated({
          token: '',
          username: res.username,
          source: res.source,
          expiresAt: res.expiresAt || Date.now() + 8 * 60 * 60 * 1000,
        });
        return;
      }
      if (!res.configured) {
        setUsername((prev) => prev || 'admin');
      }
    } catch (err) {
      if (statusReqIdRef.current !== reqId) return;
      setAdminError(
        err instanceof Error ? err.message : 'ไม่สามารถตรวจสอบสถานะระบบแอดมินได้'
      );
    } finally {
      if (statusReqIdRef.current === reqId) {
        setStatusLoading(false);
      }
    }
  }, [onAdminAuthenticated]);

  useEffect(() => {
    if (activeTab !== 'admin' || statusLoaded) return;
    void checkAdminStatus();
    return () => {
      statusReqIdRef.current += 1;
    };
  }, [activeTab, statusLoaded, checkAdminStatus]);

  const isFirstRunSetup = !configured;

  const handleCardClick = (intent: PortalUserIntent) => {
    onSelectUserAction(intent);
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError('');

    if (isFirstRunSetup) {
      if (username.trim().length < 3) {
        setAdminError('ชื่อผู้ใช้แอดมินต้องมีอย่างน้อย 3 ตัวอักษร');
        return;
      }
      if (password.length < 6) {
        setAdminError('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
        return;
      }
      if (password !== confirmPassword) {
        setAdminError('ยืนยันรหัสผ่านไม่ตรงกัน');
        return;
      }

      setIsSubmittingAdmin(true);
      try {
        const session = await setupAdminCredentials(username.trim(), password);
        setConfigured(true);
        onAdminAuthenticated(session);
      } catch (err) {
        setAdminError(err instanceof Error ? err.message : 'ตั้งค่าบัญชีแอดมินไม่สำเร็จ');
      } finally {
        setIsSubmittingAdmin(false);
      }
      return;
    }

    if (!username.trim() || !password) {
      setAdminError('กรุณากรอกรหัสผู้ใช้และรหัสผ่านแอดมินให้ครบถ้วน');
      return;
    }

    setIsSubmittingAdmin(true);
    try {
      const session = await loginAdmin(username.trim(), password);
      onAdminAuthenticated(session);
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'รหัสผู้ใช้หรือรหัสผ่านแอดมินไม่ถูกต้อง'
      );
    } finally {
      setIsSubmittingAdmin(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    setAdminError('');
    setIsSubmittingAdmin(true);
    try {
      const session = await loginAdminWithGoogle();
      onAdminAuthenticated(session);
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบแอดมินด้วย Google ได้'
      );
    } finally {
      setIsSubmittingAdmin(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-[460px]">
        {/* Top Emblem & Organization Heading */}
        <div className="text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-orange-50 border border-orange-100 shadow-xs flex items-center justify-center">
            <ShieldCheck className="w-7 h-7 text-orange-500" strokeWidth={1.75} />
          </div>
          <h1 className="mt-4 text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900">
            ระบบบริหารและติดตามแผนงาน
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {organizationName}
          </p>
          {contactNote && (
            <p className="mt-1 text-xs text-slate-400">
              {contactNote}
            </p>
          )}
        </div>

        {/* Centered Portal Card */}
        <div className="mt-6 bg-white rounded-3xl border border-slate-100 shadow-[0_14px_40px_-10px_rgba(15,23,42,0.08)] p-6 sm:p-7">
          {/* Segmented Role Switcher */}
          <div
            role="tablist"
            aria-label="เลือกประเภทผู้ใช้งาน"
            className="grid grid-cols-2 gap-1.5 p-1.5 bg-slate-100 rounded-2xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'user'}
              onClick={() => setActiveTab('user')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs sm:text-[13px] rounded-xl transition-all whitespace-nowrap ${
                activeTab === 'user'
                  ? 'bg-white text-slate-900 font-semibold shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 font-medium'
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span>สำหรับผู้ส่งแผน / บุคลากร</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'admin'}
              onClick={() => setActiveTab('admin')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs sm:text-[13px] rounded-xl transition-all whitespace-nowrap ${
                activeTab === 'admin'
                  ? 'bg-white text-slate-900 font-semibold shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 font-medium'
              }`}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>สำหรับเจ้าหน้าที่ (Admin)</span>
            </button>
          </div>

          {activeTab === 'user' ? (
            <div className="mt-5">
              <div className="text-center">
                <span className="inline-block px-3.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-xs font-semibold text-amber-800">
                  ระบบบริการออนไลน์ 3 ส่วนหลัก
                </span>
                <p className="mt-2 text-xs sm:text-sm text-slate-600">
                  เลือกประเภทคำขอที่ต้องการทำรายการ (ไม่ต้องใช้รหัสผ่าน)
                </p>
              </div>

              <div className="mt-5 space-y-3">
                {/* Action 1: Submit New Plan */}
                <button
                  type="button"
                  onClick={() => handleCardClick('create')}
                  className="w-full flex items-center gap-3.5 p-4 rounded-2xl bg-gradient-to-r from-[#fb8500] to-[#ea580c] hover:from-[#f07b00] hover:to-[#dc4e07] text-white text-left shadow-sm transition-all group cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-full bg-white/25 flex items-center justify-center font-bold font-mono text-sm shrink-0">
                    1
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold text-sm sm:text-[15px]">
                      <FilePlus2 className="w-4 h-4 shrink-0" />
                      <span className="truncate">ยื่นจัดส่งแผนงาน / โครงการใหม่</span>
                    </div>
                    <div className="text-xs text-white/90 mt-0.5 truncate">
                      เลือกแบบฟอร์ม 7 ประเภท กรอกรายละเอียดส่งเข้าระบบ
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0 opacity-95 group-hover:translate-x-0.5 transition-transform" />
                </button>

                {/* Action 2: Track 9 Steps */}
                <button
                  type="button"
                  onClick={() => handleCardClick('track')}
                  className="w-full flex items-center gap-3.5 p-4 rounded-2xl bg-gradient-to-r from-[#2563eb] to-[#4f46e5] hover:from-[#1d4ed8] hover:to-[#4338ca] text-white text-left shadow-sm transition-all group cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-full bg-white/25 flex items-center justify-center font-bold font-mono text-sm shrink-0">
                    2
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold text-sm sm:text-[15px]">
                      <ClipboardCheck className="w-4 h-4 shrink-0" />
                      <span className="truncate">ติดตามสถานะความคืบหน้า 9 ขั้นตอน</span>
                    </div>
                    <div className="text-xs text-white/90 mt-0.5 truncate">
                      ตรวจสอบสถานะ แก้ไข และส่งเรื่องขั้นตอนที่ 1 / 7 / 9
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0 opacity-95 group-hover:translate-x-0.5 transition-transform" />
                </button>

                {/* Action 3: Financial Summary */}
                <button
                  type="button"
                  onClick={() => handleCardClick('finance')}
                  className="w-full flex items-center gap-3.5 p-4 rounded-2xl bg-gradient-to-r from-[#059669] to-[#0d9488] hover:from-[#047857] hover:to-[#0f766e] text-white text-left shadow-sm transition-all group cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-full bg-white/25 flex items-center justify-center font-bold font-mono text-sm shrink-0">
                    3
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold text-sm sm:text-[15px]">
                      <BarChart3 className="w-4 h-4 shrink-0" />
                      <span className="truncate">สรุปงบประมาณและรายงานการเงิน</span>
                    </div>
                    <div className="text-xs text-white/90 mt-0.5 truncate">
                      ดูยอดงบประมาณโครงการ ส่งออก Excel และพิมพ์ PDF
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0 opacity-95 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5">
              {statusLoading ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  กำลังตรวจสอบสถานะระบบแอดมิน...
                </div>
              ) : !backendAvailable ? (
                <div className="space-y-4">
                  <div className="text-center">
                    <span className="inline-block px-3.5 py-1 rounded-full bg-blue-50 border border-blue-200/80 text-xs font-semibold text-blue-800">
                      เข้าสู่ระบบเจ้าหน้าที่ (Admin)
                    </span>
                    <p className="mt-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      เข้าสู่ระบบด้วยบัญชี Google ที่ได้รับสิทธิ์ผู้ดูแลระบบ
                    </p>
                  </div>

                  {adminError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 leading-relaxed">
                      {adminError}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isSubmittingAdmin}
                    onClick={() => void handleGoogleAdminLogin()}
                    className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-4 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-2xl disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {isSubmittingAdmin
                        ? 'กำลังยืนยันตัวตน...'
                        : 'เข้าสู่ระบบแอดมินด้วย Google'}
                    </span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleAdminSubmit} className="space-y-3.5">
                  <div className="text-center">
                    <span className="inline-block px-3.5 py-1 rounded-full bg-blue-50 border border-blue-200/80 text-xs font-semibold text-blue-800">
                      {isFirstRunSetup
                        ? 'ตั้งค่ารหัสแอดมินครั้งแรก'
                        : 'เข้าสู่ระบบเจ้าหน้าที่ (Admin)'}
                    </span>
                    <p className="mt-2 text-xs text-slate-500">
                      {isFirstRunSetup
                        ? 'กำหนดรหัสผู้ใช้และรหัสผ่านแอดมินแยกจากระบบผู้ส่งแผน'
                        : 'กรอกรหัสผู้ใช้และรหัสผ่านแอดมินที่ตั้งไว้เพื่อเข้าสู่ระบบจัดการ'}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="portal-admin-username"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      รหัสผู้ใช้แอดมิน (User)
                    </label>
                    <input
                      id="portal-admin-username"
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="เช่น admin"
                      className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="portal-admin-password"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      รหัสผ่าน (Password)
                    </label>
                    <div className="relative">
                      <input
                        id="portal-admin-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete={isFirstRunSetup ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          isFirstRunSetup ? 'อย่างน้อย 6 ตัวอักษร' : 'กรอกรหัสผ่านแอดมิน'
                        }
                        className="w-full pl-3.5 pr-10 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isFirstRunSetup && (
                    <div>
                      <label
                        htmlFor="portal-admin-confirm"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        ยืนยันรหัสผ่าน
                      </label>
                      <input
                        id="portal-admin-confirm"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่านอีกครั้ง"
                        className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  )}

                  {adminError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start justify-between gap-2.5">
                      <span className="leading-relaxed">{adminError}</span>
                      {!statusLoaded && (
                        <button
                          type="button"
                          onClick={() => void checkAdminStatus()}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-medium hover:bg-rose-100/70 transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>ลองใหม่</span>
                        </button>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmittingAdmin}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-2xl disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                    <span>
                      {isSubmittingAdmin
                        ? 'กำลังดำเนินการ...'
                        : isFirstRunSetup
                          ? 'ตั้งค่ารหัสและเข้าสู่ระบบแอดมิน'
                          : 'เข้าสู่ระบบแอดมิน'}
                    </span>
                  </button>

                  <div className="relative py-1">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-200" />
                    </div>
                    <div className="relative flex justify-center text-[11px]">
                      <span className="bg-white px-2.5 text-slate-400">หรือ</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isSubmittingAdmin}
                    onClick={() => void handleGoogleAdminLogin()}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs sm:text-sm font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-2xl disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    <span>เข้าสู่ระบบแอดมินด้วย Google</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
