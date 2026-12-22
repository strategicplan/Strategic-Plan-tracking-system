import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Download,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { AdminAuthModal, type AdminModalMode } from './components/AdminAuthModal';
import { FinancialReportView } from './components/FinancialReportView';
import { OfficialPlanPrintSheet } from './components/OfficialPlanPrintSheet';
import { PlanExportPreviewModal } from './components/PlanExportPreviewModal';
import { PortalLandingView, type PortalUserIntent } from './components/PortalLandingView';
import { ProjectCardGrid } from './components/ProjectCardGrid';
import { ProjectDetailDrawer } from './components/ProjectDetailDrawer';
import { ProjectFormModal } from './components/ProjectFormModal';
import { ProjectTable } from './components/ProjectTable';
import { SummaryMetrics } from './components/SummaryMetrics';
import { exportProjectsBatchToExcel } from './utils/exportPlanExcel';
import {
  clearInMemoryAdminSession,
  fetchAdminStatus,
  getInMemoryAdminSession,
  logoutAdmin,
  type AdminSession,
} from './services/adminAuthService';
import { MISSION_GROUPS } from './data/organizationUnits';
import {
  createDefaultPlanDetails,
  createDefaultPlanItem,
  getPlanTemplateMeta,
  PLAN_TEMPLATES,
  type PlanType,
} from './data/planTemplates';
import {
  auth,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase';
import {
  archiveProject,
  createProject,
  deleteProject,
  seedSampleProjects,
  submitUserStageUpdate,
  subscribeToProjects,
  updateProject,
  updateProjectMetadata,
  updateProjectPlanDetails,
} from './services/projectService';
import {
  getActiveStepInfo,
  OVERALL_STATUS_META,
  STEP_DEFINITIONS,
  STEP_STATUS_META,
  type OverallStatus,
  type ProjectDraft,
  type ProjectRecord,
  type StepKey,
} from './types/project';

type ViewMode = 'table' | 'cards' | 'finance';
type PortalRole = 'admin' | 'user';
type StatusFilter = 'all' | OverallStatus;
type StepFilter = 'all' | StepKey;
type PlanTypeFilter = 'all' | PlanType;

const GUEST_OWNER_STORAGE_KEY = 'portal_guest_owner_id';

function getOrCreateGuestOwnerId(): string {
  try {
    const existing = window.localStorage.getItem(GUEST_OWNER_STORAGE_KEY);
    if (existing && /^guest_[a-zA-Z0-9_\-]{8,64}$/.test(existing)) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    const nextId = `guest_${randomPart}`;
    window.localStorage.setItem(GUEST_OWNER_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return `guest_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isGuestPortalActive, setIsGuestPortalActive] = useState(false);
  const [guestOwnerId] = useState<string>(() => getOrCreateGuestOwnerId());
  const [adminSession, setAdminSession] = useState<AdminSession | null>(() =>
    getInMemoryAdminSession()
  );
  const [adminModalMode, setAdminModalMode] = useState<AdminModalMode | null>(null);
  const [portalRole, setPortalRole] = useState<PortalRole>('user');

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<Error | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [stepFilter, setStepFilter] = useState<StepFilter>('all');
  const [missionGroupFilter, setMissionGroupFilter] = useState<string>('all');
  const [planTypeFilter, setPlanTypeFilter] = useState<PlanTypeFilter>('all');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [focusStep, setFocusStep] = useState<StepKey | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);
  const [previewProjectIds, setPreviewProjectIds] = useState<string[] | null>(null);
  const [printQueue, setPrintQueue] = useState<ProjectRecord[] | null>(null);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  useEffect(() => {
    let active = true;
    let firebaseChecked = false;
    let adminChecked = false;

    const maybeMarkReady = () => {
      if (active && firebaseChecked && adminChecked) {
        setAuthReady(true);
      }
    };

    void testFirestoreConnection();

    void fetchAdminStatus()
      .then((res) => {
        if (!active) return;
        if (res.authenticated && res.username && res.source !== 'unconfigured') {
          setAdminSession({
            token: getInMemoryAdminSession()?.token ?? '',
            username: res.username,
            source: res.source,
            expiresAt: res.expiresAt || Date.now() + 8 * 60 * 60 * 1000,
          });
          setPortalRole('admin');
          setIsGuestPortalActive(true);
        }
      })
      .catch(() => {
        // Ignore network/offline errors on initial session check
      })
      .finally(() => {
        adminChecked = true;
        maybeMarkReady();
      });

    const unsub = onAuthStateChanged(auth, (nextUser) => {
      if (nextUser) {
        // Clear any leftover Google Auth session since User & Admin portals do not use Google sign-in
        void signOutUser().catch(() => {});
      }
      if (!active) return;
      setUser(null);
      setDataLoading(false);
      firebaseChecked = true;
      maybeMarkReady();
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const isAdminVerified = Boolean(adminSession);
  const isAdminModeActive = isAdminVerified && portalRole === 'admin';
  const showWorkspace = isGuestPortalActive || isAdminVerified;
  const adminOwnerId = adminSession
    ? (() => {
        const slug = adminSession.username.replace(/[^a-zA-Z0-9_.\-@]/g, '_').slice(0, 64);
        return `admin_${slug.length >= 3 ? slug : slug.padEnd(3, '_')}`;
      })()
    : null;
  const activeOwnerId = isAdminModeActive
    ? adminOwnerId
    : isGuestPortalActive
      ? guestOwnerId
      : null;

  useEffect(() => {
    if (!authReady || !activeOwnerId) return;
    setDataLoading(true);
    setDataError(null);
    const unsub = subscribeToProjects(
      activeOwnerId,
      isAdminModeActive,
      (items) => {
        setProjects(items);
        setDataLoading(false);
      },
      (err) => {
        setDataError(err);
        setDataLoading(false);
      }
    );
    return () => unsub();
  }, [authReady, activeOwnerId, isAdminModeActive]);

  if (dataError) {
    throw dataError;
  }

  // In Admin mode, show all projects; in User mode, show projects owned by current user/guest
  const roleScopedProjects = useMemo(() => {
    if (!activeOwnerId) return [];
    if (isAdminModeActive) return projects;
    return projects.filter((p) => p.ownerId === activeOwnerId);
  }, [projects, activeOwnerId, isAdminModeActive]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  const previewProjects = useMemo(() => {
    if (!previewProjectIds) return null;
    const matched = previewProjectIds
      .map((id) => projects.find((p) => p.id === id))
      .filter((p): p is ProjectRecord => Boolean(p));
    return matched.length > 0 ? matched : null;
  }, [previewProjectIds, projects]);

  const filteredProjects = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    return roleScopedProjects.filter((p) => {
      if (missionGroupFilter !== 'all' && p.missionGroup !== missionGroupFilter) {
        return false;
      }
      if (planTypeFilter !== 'all' && p.planType !== planTypeFilter) {
        return false;
      }
      if (statusFilter !== 'all' && p.overallStatus !== statusFilter) {
        return false;
      }
      if (stepFilter !== 'all') {
        const { currentStep } = getActiveStepInfo(p);
        if (!currentStep || currentStep.key !== stepFilter) {
          return false;
        }
      }
      if (queryLower) {
        const planMeta = getPlanTemplateMeta(p.planType);
        const haystack = [
          p.projectName,
          p.projectCode,
          p.missionGroup,
          p.responsibleUnit,
          p.submitterName,
          p.fiscalYear,
          planMeta.title,
          planMeta.shortTitle,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(queryLower)) {
          return false;
        }
      }
      return true;
    });
  }, [roleScopedProjects, searchQuery, statusFilter, stepFilter, missionGroupFilter, planTypeFilter]);

  const handleSelectPortalUserAction = (intent: PortalUserIntent) => {
    setIsGuestPortalActive(true);
    setPortalRole('user');
    if (intent === 'finance') {
      setViewMode('finance');
    } else if (intent === 'create') {
      setViewMode('table');
      setEditingProject(null);
      setIsFormOpen(true);
    } else {
      setViewMode('table');
    }
  };

  const handleLockAdminMode = async () => {
    await logoutAdmin();
    clearInMemoryAdminSession();
    setAdminSession(null);
    setPortalRole('user');
    if (!user) {
      setIsGuestPortalActive(true);
    }
  };

  const handleSignOut = async () => {
    await logoutAdmin();
    clearInMemoryAdminSession();
    setAdminSession(null);
    setPortalRole('user');
    setIsGuestPortalActive(false);
    setViewMode('table');
    if (user) {
      await signOutUser();
    } else {
      setProjects([]);
    }
  };

  const handleOpenAdminSystem = () => {
    if (isAdminVerified) {
      setPortalRole('admin');
      if (viewMode === 'finance') setViewMode('table');
    } else {
      setAdminModalMode('login');
    }
  };

  const handleOpenUserSystem = () => {
    setPortalRole('user');
    if (viewMode === 'finance') setViewMode('table');
  };

  const handleCreateOrUpdateMetadata = async (draft: ProjectDraft) => {
    if (!activeOwnerId) {
      throw new Error('ไม่พบสิทธิ์ผู้ส่งแผนงาน กรุณากลับหน้าหลักแล้วเลือกเข้าสู่ระบบใหม่อีกครั้ง');
    }
    if (editingProject) {
      if (isAdminModeActive) {
        await updateProject(editingProject.id, draft, false);
      } else {
        await updateProjectMetadata(editingProject.id, draft);
      }
    } else {
      await createProject(activeOwnerId, draft, isAdminModeActive);
    }
  };

  const handleSaveAdmin = async (projectId: string, draft: ProjectDraft) => {
    await updateProject(projectId, draft, false);
  };

  const handleSaveUser = async (projectId: string, draft: ProjectDraft) => {
    await submitUserStageUpdate(projectId, draft);
  };

  const handleSeedSamples = async () => {
    if (!activeOwnerId) return;
    setIsSeeding(true);
    try {
      await seedSampleProjects(activeOwnerId);
    } finally {
      setIsSeeding(false);
    }
  };

  const handleBatchExportExcel = async () => {
    if (filteredProjects.length === 0) return;
    setIsExportingExcel(true);
    try {
      await exportProjectsBatchToExcel(filteredProjects);
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handlePrintPdf = (targets: ProjectRecord[]) => {
    if (targets.length === 0) return;
    setPrintQueue(targets);
    requestAnimationFrame(() => {
      setTimeout(() => {
        window.print();
      }, 80);
    });
  };

  const canEditPreviewProject = (project: ProjectRecord): boolean => {
    if (isAdminModeActive) return true;
    if (!activeOwnerId || project.ownerId !== activeOwnerId) return false;
    return project.overallStatus === 'in_progress' || project.overallStatus === 'returned';
  };

  const handleUpdatePreviewItemDuration = async (
    projectId: string,
    itemIndex: number,
    nextDuration: string
  ) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target || !canEditPreviewProject(target)) return;

    const baseDetails =
      target.planDetails && Array.isArray(target.planDetails.items)
        ? target.planDetails
        : createDefaultPlanDetails(target.planType, target.fiscalYear || '2568');

    const nextItems = [...baseDetails.items];
    while (nextItems.length <= itemIndex) {
      nextItems.push(
        createDefaultPlanItem(
          target.planType,
          baseDetails.header.budgetYear || target.fiscalYear || '2568'
        )
      );
    }
    nextItems[itemIndex] = {
      ...nextItems[itemIndex],
      duration: nextDuration,
    };

    await updateProjectPlanDetails(projectId, {
      ...baseDetails,
      items: nextItems,
    });
  };

  const handleUpdatePreviewItemBudget = async (
    projectId: string,
    itemIndex: number,
    patch: { budgetSource?: string; budgetDetail?: string }
  ) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target || !canEditPreviewProject(target)) return;

    const baseDetails =
      target.planDetails && Array.isArray(target.planDetails.items)
        ? target.planDetails
        : createDefaultPlanDetails(target.planType, target.fiscalYear || '2568');

    const nextItems = [...baseDetails.items];
    while (nextItems.length <= itemIndex) {
      nextItems.push(
        createDefaultPlanItem(
          target.planType,
          baseDetails.header.budgetYear || target.fiscalYear || '2568'
        )
      );
    }
    nextItems[itemIndex] = {
      ...nextItems[itemIndex],
      ...(patch.budgetSource !== undefined ? { budgetSource: patch.budgetSource } : {}),
      ...(patch.budgetDetail !== undefined ? { budgetDetail: patch.budgetDetail } : {}),
    };

    await updateProjectPlanDetails(projectId, {
      ...baseDetails,
      items: nextItems,
    });
  };

  const handleUpdatePreviewItemResponsible = async (
    projectId: string,
    itemIndex: number,
    patch: {
      prefix?: string;
      firstName?: string;
      lastName?: string;
      position?: string;
      level?: string;
    }
  ) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target || !canEditPreviewProject(target)) return;

    const baseDetails =
      target.planDetails && Array.isArray(target.planDetails.items)
        ? target.planDetails
        : createDefaultPlanDetails(target.planType, target.fiscalYear || '2568');

    const nextItems = [...baseDetails.items];
    while (nextItems.length <= itemIndex) {
      nextItems.push(
        createDefaultPlanItem(
          target.planType,
          baseDetails.header.budgetYear || target.fiscalYear || '2568'
        )
      );
    }
    nextItems[itemIndex] = {
      ...nextItems[itemIndex],
      ...(patch.prefix !== undefined ? { prefix: patch.prefix } : {}),
      ...(patch.firstName !== undefined ? { firstName: patch.firstName } : {}),
      ...(patch.lastName !== undefined ? { lastName: patch.lastName } : {}),
      ...(patch.position !== undefined ? { position: patch.position } : {}),
      ...(patch.level !== undefined ? { level: patch.level } : {}),
    };

    await updateProjectPlanDetails(projectId, {
      ...baseDetails,
      items: nextItems,
    });
  };

  const handleUpdatePreviewHeaderStrategy = async (
    projectId: string,
    nextStrategy: string
  ) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target || !canEditPreviewProject(target)) return;

    const baseDetails =
      target.planDetails && Array.isArray(target.planDetails.items)
        ? target.planDetails
        : createDefaultPlanDetails(target.planType, target.fiscalYear || '2568');

    await updateProjectPlanDetails(projectId, {
      ...baseDetails,
      header: {
        ...baseDetails.header,
        strategy: nextStrategy,
      },
    });
  };

  const handleUpdatePreviewHeaderGoal = async (
    projectId: string,
    nextGoal: string
  ) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target || !canEditPreviewProject(target)) return;

    const baseDetails =
      target.planDetails && Array.isArray(target.planDetails.items)
        ? target.planDetails
        : createDefaultPlanDetails(target.planType, target.fiscalYear || '2568');

    await updateProjectPlanDetails(projectId, {
      ...baseDetails,
      header: {
        ...baseDetails.header,
        goal: nextGoal,
      },
    });
  };

  const handleExportCsv = () => {
    const headers = [
      'ประเภทแผน (แบบฟอร์ม)',
      'ชื่อโครงการ/แผนงาน',
      'รหัส/เลขที่หนังสือ',
      'กลุ่มภารกิจ',
      'กลุ่มงาน/งาน',
      'ผู้จัดส่งแผน',
      'ปีงบประมาณ',
      'จำนวนเงินโครงการ (บาท)',
      '1. ขออนุมัติโครงการ/แผนงาน',
      '1. วันที่/หมายเหตุ',
      '2. การเงิน',
      '2. วันที่/หมายเหตุ',
      '3. นิติกร',
      '3. วันที่/หมายเหตุ',
      '4. ผอ. อนุมัติ',
      '4. วันที่/หมายเหตุ',
      '5. สสจ.',
      '5. วันที่/หมายเหตุ',
      '6. หน่วยงานรับคืน (1)',
      '6. วันที่/หมายเหตุ',
      '7. ขอดำเนินการ',
      '7. วันที่/หมายเหตุ',
      '8. หน่วยงานรับคืน (2)',
      '8. วันที่/หมายเหตุ',
      '9. ส่งสรุปการเงิน',
      '9. วันที่/หมายเหตุ',
      '9.1 จำนวนเงินที่ส่งการเงิน (บาท)',
      '9.2 การเงินรับ ลงวันที่',
      'สถานะภาพรวม',
    ];

    const escapeCsv = (val: string | number) => {
      const str = String(val ?? '');
      if (str.includes('"') || str.includes(',') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = filteredProjects.map((p) => {
      const stepCols = STEP_DEFINITIONS.flatMap((def) => {
        const s = p[def.key];
        const statusLabel = STEP_STATUS_META[s.status].label;
        const detail = [s.date, s.note].filter(Boolean).join(' / ');
        return [statusLabel, detail];
      });
      return [
        getPlanTemplateMeta(p.planType).title,
        p.projectName,
        p.projectCode,
        p.missionGroup,
        p.responsibleUnit,
        p.submitterName,
        p.fiscalYear,
        p.budgetAmount.toFixed(2),
        ...stepCols,
        p.submittedFinanceAmount.toFixed(2),
        p.financeReceivedDate,
        OVERALL_STATUS_META[p.overallStatus].label,
      ].map(escapeCsv);
    });

    const csvContent =
      '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `project-tracking-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-500">กำลังตรวจสอบสิทธิ์การเข้าใช้งาน...</div>
      </div>
    );
  }

  return (
    <>
      {!showWorkspace ? (
        <PortalLandingView
          onSelectUserAction={handleSelectPortalUserAction}
          onAdminAuthenticated={(session) => {
            setAdminSession(session);
            setPortalRole('admin');
            setIsGuestPortalActive(true);
            if (viewMode === 'finance') setViewMode('table');
          }}
        />
      ) : (
        <>
          <div
            className={`min-h-screen text-slate-900 flex flex-col print:hidden transition-colors ${
              isAdminModeActive ? 'bg-[#FAF7FD]' : 'bg-slate-50'
            }`}
          >
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header
        className={`sticky top-0 z-30 border-b transition-colors ${
          isAdminModeActive
            ? 'bg-white/95 border-violet-200/80 backdrop-blur-xs'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setViewMode('table');
            }}
            className={`text-base sm:text-lg font-bold tracking-tight whitespace-nowrap shrink-0 ${
              isAdminModeActive ? 'text-violet-950' : 'text-slate-900'
            }`}
          >
            ระบบติดตามแผนงานและโครงการ
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="มุมมองหลัก"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={handleOpenAdminSystem}
              className={`inline-flex items-center gap-1.5 py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                isAdminModeActive && viewMode !== 'finance'
                  ? 'border-violet-500 text-violet-950'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {!isAdminVerified && <Lock className="w-3.5 h-3.5 text-slate-400" />}
              <span>ระบบแอดมิน</span>
            </button>
            <button
              type="button"
              onClick={handleOpenUserSystem}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                !isAdminModeActive && viewMode !== 'finance'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              ระบบผู้ใช้งาน (ส่งแผน)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('finance')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'finance'
                  ? isAdminModeActive
                    ? 'border-violet-500 text-violet-950'
                    : 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              สรุปการเงิน
            </button>
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingProject(null);
                setIsFormOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                isAdminModeActive
                  ? 'bg-violet-600 hover:bg-violet-700'
                  : 'bg-blue-700 hover:bg-blue-800'
              }`}
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>จัดส่งแผนใหม่</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              title={
                user
                  ? `ออกจากระบบ (${user.email || user.displayName || 'ผู้ใช้'})`
                  : 'กลับหน้าเข้าสู่ระบบแรก'
              }
              aria-label={user ? 'ออกจากระบบ' : 'กลับหน้าหลัก'}
              className={`p-2 text-slate-500 hover:text-slate-900 rounded-lg transition-colors shrink-0 ${
                isAdminModeActive ? 'hover:bg-violet-100/70' : 'hover:bg-slate-100'
              }`}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Mobile Navigation Switcher */}
        <div
          className={`flex md:hidden items-center gap-1 p-1 rounded-lg overflow-x-auto ${
            isAdminModeActive ? 'bg-violet-100/70' : 'bg-slate-200/70'
          }`}
        >
          <button
            type="button"
            onClick={handleOpenAdminSystem}
            className={`flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              isAdminModeActive && viewMode !== 'finance'
                ? 'bg-white text-violet-950 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            {!isAdminVerified && <Lock className="w-3 h-3 text-slate-400" />}
            <span>ระบบแอดมิน</span>
          </button>
          <button
            type="button"
            onClick={handleOpenUserSystem}
            className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              !isAdminModeActive && viewMode !== 'finance'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            ระบบผู้ใช้งาน
          </button>
          <button
            type="button"
            onClick={() => setViewMode('finance')}
            className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              viewMode === 'finance'
                ? isAdminModeActive
                  ? 'bg-white text-violet-950 shadow-sm'
                  : 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            สรุปการเงิน
          </button>
        </div>

        {/* Workspace Role Context Strip */}
        <div
          className={`rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
            isAdminModeActive
              ? 'bg-gradient-to-r from-violet-50/90 via-rose-50/50 to-sky-50/90 border-violet-200/80'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div
              className={`p-2 rounded-lg shrink-0 ${
                isAdminModeActive
                  ? 'bg-violet-100/90 text-violet-700'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {isAdminModeActive ? (
                <ShieldCheck className="w-4 h-4 text-violet-700" aria-hidden="true" />
              ) : (
                <UserCheck className="w-4 h-4 text-slate-700" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <div
                className={`text-sm font-semibold ${
                  isAdminModeActive ? 'text-violet-950' : 'text-slate-900'
                }`}
              >
                {isAdminModeActive
                  ? 'ระบบแอดมิน — ตรวจสอบและอัปเดตสถานะแผนงานทั้งหมด'
                  : 'ระบบผู้ใช้งาน — จัดส่งแผนงาน/โครงการ และตรวจสอบสถานะความคืบหน้า'}
              </div>
              <div className="text-xs text-slate-500 mt-0.5 truncate">
                {isAdminModeActive ? (
                  <>
                    <span>แอดมิน: {adminSession?.username}</span>
                    {user && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>บัญชี: {user.displayName || user.email}</span>
                      </>
                    )}
                    <span aria-hidden="true"> · </span>
                    <span>สิทธิ์ผู้ดูแลระบบ (อนุมัติขั้นตอน 1–9, ส่งกลับแก้ไข, บันทึกวันที่การเงินรับ)</span>
                  </>
                ) : (
                  <>
                    <span>
                      บัญชี:{' '}
                      {user
                        ? user.displayName || user.email
                        : 'ผู้ใช้งานทั่วไป / บุคลากร (ไม่ต้องใช้รหัสผ่าน)'}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>สิทธิ์ผู้ใช้งาน (จัดส่งแผนใหม่, ยื่นเรื่องขั้นที่ 1/7/9, ตรวจสอบสถานะทุกขั้นตอน)</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
            {isAdminModeActive && (
              <>
                {adminSession?.source === 'claimed' && (
                  <button
                    type="button"
                    onClick={() => setAdminModalMode('change')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-violet-800 bg-white/90 border border-violet-200 rounded-lg hover:bg-violet-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-violet-600" />
                    <span>เปลี่ยนรหัสแอดมิน</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleLockAdminMode()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>ล็อกระบบแอดมิน</span>
                </button>
              </>
            )}

            {viewMode !== 'finance' && (
              <div
                className={`flex items-center gap-1 p-1 rounded-lg shrink-0 ${
                  isAdminModeActive ? 'bg-violet-100/70' : 'bg-slate-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    viewMode === 'table'
                      ? isAdminModeActive
                        ? 'bg-white text-violet-950 shadow-sm'
                        : 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ตาราง 9 ขั้นตอน
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    viewMode === 'cards'
                      ? isAdminModeActive
                        ? 'bg-white text-violet-950 shadow-sm'
                        : 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  การ์ดขั้นตอน
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <SummaryMetrics projects={roleScopedProjects} pastelTheme={isAdminModeActive} />

        {/* Filter & Search Toolbar */}
        <section
          aria-label="ค้นหาและตัวกรองรายการ"
          className={`rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border ${
            isAdminModeActive
              ? 'bg-white/95 border-violet-200/80'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search
                className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isAdminModeActive ? 'text-violet-400' : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อโครงการ เลขที่หนังสือ ผู้ส่ง หรือกลุ่มงาน..."
                className={`w-full pl-9 pr-3.5 py-2 text-sm text-slate-900 border rounded-lg focus:bg-white focus:outline-none focus:ring-2 ${
                  isAdminModeActive
                    ? 'bg-violet-50/45 border-violet-200 focus:ring-violet-400 focus:border-violet-400'
                    : 'bg-slate-50 border-slate-200 focus:ring-blue-600 focus:border-blue-600'
                }`}
              />
            </div>

            <select
              aria-label="กรองตามประเภทแผน"
              value={planTypeFilter}
              onChange={(e) => setPlanTypeFilter(e.target.value as PlanTypeFilter)}
              className={`px-3 py-2 text-xs font-medium text-slate-700 bg-white border rounded-lg focus:outline-none focus:ring-2 max-w-[230px] ${
                isAdminModeActive
                  ? 'border-violet-200 focus:ring-violet-400'
                  : 'border-slate-200 focus:ring-blue-600'
              }`}
            >
              <option value="all">ประเภทแผน: ทั้งหมด (7 แผน)</option>
              {PLAN_TEMPLATES.map((tpl) => (
                <option key={tpl.type} value={tpl.type}>
                  {tpl.title}
                </option>
              ))}
            </select>

            <select
              aria-label="กรองตามกลุ่มภารกิจ"
              value={missionGroupFilter}
              onChange={(e) => setMissionGroupFilter(e.target.value)}
              className={`px-3 py-2 text-xs font-medium text-slate-700 bg-white border rounded-lg focus:outline-none focus:ring-2 max-w-[220px] ${
                isAdminModeActive
                  ? 'border-violet-200 focus:ring-violet-400'
                  : 'border-slate-200 focus:ring-blue-600'
              }`}
            >
              <option value="all">กลุ่มภารกิจ: ทั้งหมด (8 กลุ่ม)</option>
              {MISSION_GROUPS.map((group) => (
                <option key={group.id} value={group.label}>
                  {group.label}
                </option>
              ))}
            </select>

            <select
              aria-label="กรองตามขั้นตอนปัจจุบัน"
              value={stepFilter}
              onChange={(e) => setStepFilter(e.target.value as StepFilter)}
              className={`px-3 py-2 text-xs font-medium text-slate-700 bg-white border rounded-lg focus:outline-none focus:ring-2 ${
                isAdminModeActive
                  ? 'border-violet-200 focus:ring-violet-400'
                  : 'border-slate-200 focus:ring-blue-600'
              }`}
            >
              <option value="all">ขั้นตอนปัจจุบัน: ทั้งหมด</option>
              {STEP_DEFINITIONS.map((step) => (
                <option key={step.key} value={step.key}>
                  ขั้นตอนที่ {step.number}. {step.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
            <div
              className={`flex items-center gap-1 p-1 rounded-lg overflow-x-auto ${
                isAdminModeActive ? 'bg-violet-100/60' : 'bg-slate-100'
              }`}
            >
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: 'in_progress', label: 'กำลังดำเนินการ' },
                  { id: 'returned', label: 'ส่งกลับแก้ไข' },
                  { id: 'completed', label: 'ส่งสรุปการเงินแล้ว' },
                ] as { id: StatusFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? isAdminModeActive
                        ? 'bg-white text-violet-950 shadow-sm'
                        : 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filteredProjects.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isExportingExcel}
                  onClick={() => void handleBatchExportExcel()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>{isExportingExcel ? 'กำลังส่งออก...' : 'ส่งออก Excel (แบบฟอร์ม)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewProjectIds(filteredProjects.map((p) => p.id))}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    isAdminModeActive
                      ? 'text-sky-800 bg-sky-50 border-sky-200 hover:bg-sky-100'
                      : 'text-blue-800 bg-blue-50 border-blue-200 hover:bg-blue-100'
                  }`}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์ / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    isAdminModeActive
                      ? 'text-rose-800 bg-rose-50/75 border-rose-200 hover:bg-rose-100'
                      : 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Data Viewport */}
        {dataLoading ? (
          <div
            className={`border rounded-xl p-5 space-y-3 ${
              isAdminModeActive
                ? 'bg-white/95 border-violet-200/80'
                : 'bg-white border-slate-200'
            }`}
          >
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className={`h-11 rounded-lg ${
                  isAdminModeActive ? 'bg-violet-50' : 'bg-slate-100'
                }`}
                aria-hidden="true"
              />
            ))}
          </div>
        ) : roleScopedProjects.length === 0 ? (
          <div
            className={`border rounded-xl px-6 py-14 text-center ${
              isAdminModeActive
                ? 'bg-white/95 border-violet-200/80'
                : 'bg-white border-slate-200'
            }`}
          >
            <div
              className={`mx-auto w-11 h-11 rounded-xl flex items-center justify-center ${
                isAdminModeActive
                  ? 'bg-violet-100/90 text-violet-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              {isAdminModeActive
                ? 'ยังไม่มีรายการแผนงาน/โครงการที่ส่งเข้ามาในระบบ'
                : 'ท่านยังไม่ได้จัดส่งแผนงาน/โครงการในระบบ'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">
              เริ่มต้นจัดส่งแผนงาน/โครงการใหม่โดยเลือกกลุ่มภารกิจและกลุ่มงาน เพื่อติดตามสถานะครบทั้ง 9 ขั้นตอน
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setEditingProject(null);
                  setIsFormOpen(true);
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  isAdminModeActive
                    ? 'bg-violet-600 hover:bg-violet-700'
                    : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                <Plus className="w-4 h-4" />
                <span>จัดส่งแผนงาน/โครงการแรก</span>
              </button>
              {isAdminModeActive && (
                <button
                  type="button"
                  disabled={isSeeding}
                  onClick={handleSeedSamples}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-violet-800 bg-violet-50 border border-violet-200 rounded-lg hover:bg-violet-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4 text-violet-600" />
                  <span>{isSeeding ? 'กำลังสร้างตัวอย่าง...' : 'โหลดข้อมูลตัวอย่าง 5 โครงการ'}</span>
                </button>
              )}
            </div>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div
            className={`border rounded-xl px-6 py-12 text-center ${
              isAdminModeActive
                ? 'bg-white/95 border-violet-200/80'
                : 'bg-white border-slate-200'
            }`}
          >
            <h2 className="text-sm font-semibold text-slate-900">
              ไม่พบรายการที่ตรงกับเงื่อนไขการค้นหา
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              ลองเปลี่ยนคำค้นหาหรือล้างตัวกรองสถานะเพื่อดูรายการทั้งหมด
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
                setStepFilter('all');
                setMissionGroupFilter('all');
                setPlanTypeFilter('all');
              }}
              className={`mt-4 px-4 py-2 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap ${
                isAdminModeActive
                  ? 'text-violet-800 bg-violet-50 border-violet-200 hover:bg-violet-100'
                  : 'text-blue-700 bg-blue-50 border-blue-200 hover:bg-blue-100'
              }`}
            >
              ล้างตัวกรองทั้งหมด
            </button>
          </div>
        ) : viewMode === 'table' ? (
          <ProjectTable
            projects={filteredProjects}
            pastelTheme={isAdminModeActive}
            canEditProject={(project) =>
              project.overallStatus !== 'archived' && canEditPreviewProject(project)
            }
            onSelectProject={(project, step) => {
              setSelectedProjectId(project.id);
              setFocusStep(step ?? null);
            }}
            onEditProject={(project) => {
              setEditingProject(project);
              setIsFormOpen(true);
            }}
            onPrintProject={(project) => {
              setPreviewProjectIds([project.id]);
            }}
          />
        ) : viewMode === 'cards' ? (
          <ProjectCardGrid
            projects={filteredProjects}
            pastelTheme={isAdminModeActive}
            onSelectProject={(project, step) => {
              setSelectedProjectId(project.id);
              setFocusStep(step ?? null);
            }}
          />
        ) : (
          <FinancialReportView
            projects={filteredProjects}
            pastelTheme={isAdminModeActive}
            onSelectProject={(project) => {
              setSelectedProjectId(project.id);
              setFocusStep('step11_financialSummary');
            }}
          />
        )}
      </main>

      <ProjectFormModal
        isOpen={isFormOpen}
        editingProject={editingProject}
        defaultSubmitterName={user?.displayName || ''}
        onClose={() => {
          setIsFormOpen(false);
          setEditingProject(null);
        }}
        onSubmit={handleCreateOrUpdateMetadata}
      />

      <ProjectDetailDrawer
        project={selectedProject}
        focusStep={focusStep}
        isAdminView={isAdminModeActive}
        onClose={() => {
          setSelectedProjectId(null);
          setFocusStep(null);
        }}
        onSaveAdmin={handleSaveAdmin}
        onSaveUser={handleSaveUser}
        onArchive={archiveProject}
        onDelete={deleteProject}
        onEditMetadata={(project) => {
          setEditingProject(project);
          setIsFormOpen(true);
        }}
        onOpenPrintPreview={(project) => setPreviewProjectIds([project.id])}
      />

      <PlanExportPreviewModal
        projects={previewProjects}
        canEditProject={canEditPreviewProject}
        onUpdateItemDuration={(projectId, itemIndex, nextDuration) => {
          void handleUpdatePreviewItemDuration(projectId, itemIndex, nextDuration);
        }}
        onUpdateItemBudget={(projectId, itemIndex, patch) => {
          void handleUpdatePreviewItemBudget(projectId, itemIndex, patch);
        }}
        onUpdateItemResponsible={(projectId, itemIndex, patch) => {
          void handleUpdatePreviewItemResponsible(projectId, itemIndex, patch);
        }}
        onUpdateHeaderStrategy={(projectId, nextStrategy) => {
          void handleUpdatePreviewHeaderStrategy(projectId, nextStrategy);
        }}
        onUpdateHeaderGoal={(projectId, nextGoal) => {
          void handleUpdatePreviewHeaderGoal(projectId, nextGoal);
        }}
        onClose={() => setPreviewProjectIds(null)}
        onPrintPdf={handlePrintPdf}
      />
      </div>

      {/* Dedicated A4 Landscape Print Container */}
      <div id="print-sheet-root" className="hidden print:block bg-white">
        {printQueue?.map((project, idx) => (
          <OfficialPlanPrintSheet
            key={`print-${project.id}`}
            project={project}
            isLast={idx === printQueue.length - 1}
          />
        ))}
      </div>
        </>
      )}

      <AdminAuthModal
        isOpen={adminModalMode !== null}
        mode={adminModalMode ?? 'login'}
        activeSession={adminSession}
        onClose={() => setAdminModalMode(null)}
        onAuthenticated={(session) => {
          setAdminSession(session);
          setPortalRole('admin');
          setIsGuestPortalActive(true);
          if (viewMode === 'finance') setViewMode('table');
        }}
      />
    </>
  );
}
