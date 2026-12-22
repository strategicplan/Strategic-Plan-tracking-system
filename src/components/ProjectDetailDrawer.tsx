import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Edit3,
  FastForward,
  FileSpreadsheet,
  FileText,
  ListChecks,
  Lock,
  Printer,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  calculatePlanDetailsBudget,
  createDefaultPlanDetails,
  getPlanTemplateMeta,
  type PlanDetails,
} from '../data/planTemplates';
import { formatFirestoreErrorMessage } from '../utils/formatFirestoreError';
import { exportProjectToExcel } from '../utils/exportPlanExcel';
import {
  BLUEPRINT_LIMITS,
  formatCurrencyTHB,
  formatThaiDate,
  getTodayIsoDate,
  STEP_DEFINITIONS,
  STEP_STATUS_META,
  type ProjectDraft,
  type ProjectRecord,
  type StepKey,
  type StepStatus,
} from '../types/project';
import { PlanDetailsEditor } from './PlanDetailsEditor';
import { OverallStatusText, StepStatusBadge } from './StatusLabel';

interface ProjectDetailDrawerProps {
  project: ProjectRecord | null;
  focusStep?: StepKey | null;
  isAdminView: boolean;
  onClose: () => void;
  onSaveAdmin: (projectId: string, draft: ProjectDraft) => Promise<void>;
  onSaveUser: (projectId: string, draft: ProjectDraft) => Promise<void>;
  onArchive: (projectId: string) => Promise<void>;
  onDelete: (projectId: string) => Promise<void>;
  onEditMetadata: (project: ProjectRecord) => void;
  onOpenPrintPreview: (project: ProjectRecord) => void;
}

const STEP_STATUS_OPTIONS: StepStatus[] = [
  'pending',
  'in_progress',
  'completed',
  'returned',
];

const USER_SUBMITTABLE_STEPS: StepKey[] = [
  'step3_projectApproval',
  'step9_operationApproval',
  'step11_financialSummary',
];

export function ProjectDetailDrawer({
  project,
  focusStep,
  isAdminView,
  onClose,
  onSaveAdmin,
  onSaveUser,
  onArchive,
  onDelete,
  onEditMetadata,
  onOpenPrintPreview,
}: ProjectDetailDrawerProps) {
  const [draft, setDraft] = useState<ProjectDraft | null>(null);
  const [activeTab, setActiveTab] = useState<'workflow' | 'form'>('workflow');
  const [submittedAmountInput, setSubmittedAmountInput] = useState('0');
  const [isSaving, setIsSaving] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const stepRefs = useRef<Partial<Record<StepKey, HTMLDivElement | null>>>({});

  useEffect(() => {
    if (!project) {
      setDraft(null);
      return;
    }
    const nextPlanType = project.planType || 'plan1_action';
    const defaultDetails = createDefaultPlanDetails(nextPlanType, project.fiscalYear || '2568');
    const nextDetails = project.planDetails
      ? {
          header: { ...defaultDetails.header, ...project.planDetails.header },
          items:
            Array.isArray(project.planDetails.items) && project.planDetails.items.length > 0
              ? project.planDetails.items
              : defaultDetails.items,
        }
      : defaultDetails;

    setDraft({
      projectName: project.projectName,
      projectCode: project.projectCode,
      missionGroup: project.missionGroup,
      responsibleUnit: project.responsibleUnit,
      submitterName: project.submitterName,
      planType: nextPlanType,
      planDetails: nextDetails,
      fiscalYear: project.fiscalYear,
      budgetAmount: project.budgetAmount,
      step3_projectApproval: { ...project.step3_projectApproval },
      step4_finance: { ...project.step4_finance },
      step5_legal: { ...project.step5_legal },
      step6_director: { ...project.step6_director },
      step7_ssj: { ...project.step7_ssj },
      step8_unitReturn1: { ...project.step8_unitReturn1 },
      step9_operationApproval: { ...project.step9_operationApproval },
      step10_unitReturn2: { ...project.step10_unitReturn2 },
      step11_financialSummary: { ...project.step11_financialSummary },
      submittedFinanceAmount: project.submittedFinanceAmount,
      financeReceivedDate: project.financeReceivedDate,
      overallStatus: project.overallStatus,
    });
    setSubmittedAmountInput(
      project.submittedFinanceAmount > 0 ? String(project.submittedFinanceAmount) : ''
    );
    setActiveTab('workflow');
    setConfirmDelete(false);
    setConfirmArchive(false);
    setSaveNotice('');
    setErrorMsg('');
  }, [project]);

  useEffect(() => {
    if (project && focusStep && stepRefs.current[focusStep]) {
      setActiveTab('workflow');
      const timer = setTimeout(() => {
        stepRefs.current[focusStep]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [project, focusStep]);

  if (!project || !draft) return null;

  const planMeta = getPlanTemplateMeta(draft.planType);
  const isArchived = project.overallStatus === 'archived';
  const canEditFormInDrawer = !isArchived && (isAdminView || project.overallStatus !== 'completed');
  const canUserDelete =
    !isAdminView &&
    project.overallStatus === 'in_progress' &&
    project.step4_finance.status === 'pending';

  const canUserEditStep = (stepKey: StepKey): boolean => {
    if (isAdminView || isArchived) return false;
    if (!USER_SUBMITTABLE_STEPS.includes(stepKey)) return false;
    const current = project[stepKey];
    if (current.status === 'completed') return false;
    if (stepKey === 'step3_projectApproval') return true;
    if (stepKey === 'step9_operationApproval') {
      return project.step8_unitReturn1.status === 'completed' || current.status !== 'pending';
    }
    if (stepKey === 'step11_financialSummary') {
      return project.step10_unitReturn2.status === 'completed' || current.status !== 'pending';
    }
    return false;
  };

  const updateStepField = (
    key: StepKey,
    patch: Partial<{ status: StepStatus; date: string; note: string }>
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const existing = prev[key];
      const nextStatus = patch.status ?? existing.status;
      let nextDate = patch.date !== undefined ? patch.date : existing.date;
      if (
        patch.status &&
        (patch.status === 'completed' || patch.status === 'in_progress' || patch.status === 'returned') &&
        !nextDate
      ) {
        nextDate = getTodayIsoDate();
      }
      return {
        ...prev,
        [key]: {
          ...existing,
          ...patch,
          status: nextStatus,
          date: nextDate,
        },
      };
    });
    setSaveNotice('');
  };

  const handleUserSubmitStage = async (key: StepKey) => {
    if (!draft || isArchived) return;
    const parsedSubmitted = Number(submittedAmountInput || 0);
    if (
      !Number.isFinite(parsedSubmitted) ||
      parsedSubmitted < 0 ||
      parsedSubmitted > BLUEPRINT_LIMITS.maxAmount
    ) {
      setErrorMsg('9.1 จำนวนเงินที่ส่งการเงินต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }

    const today = getTodayIsoDate();
    const nextDraft: ProjectDraft = {
      ...draft,
      submittedFinanceAmount: parsedSubmitted,
      [key]: {
        ...draft[key],
        status: 'in_progress',
        date: draft[key].date || today,
      },
    };

    setDraft(nextDraft);
    setIsSaving(true);
    setErrorMsg('');
    try {
      await onSaveUser(project.id, nextDraft);
      setSaveNotice('ส่งเรื่องเข้าสู่ระบบตรวจสอบเรียบร้อยแล้ว');
    } catch (err) {
      setErrorMsg(formatFirestoreErrorMessage(err, 'ไม่สามารถส่งข้อมูลได้'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleAdvanceNextStep = () => {
    if (!draft || isArchived || !isAdminView) return;
    const today = getTodayIsoDate();
    const firstUnfinishedIdx = STEP_DEFINITIONS.findIndex(
      (def) => draft[def.key].status !== 'completed'
    );
    if (firstUnfinishedIdx === -1) return;

    const currentDef = STEP_DEFINITIONS[firstUnfinishedIdx];
    const nextDef = STEP_DEFINITIONS[firstUnfinishedIdx + 1];

    setDraft((prev) => {
      if (!prev) return prev;
      const updated: ProjectDraft = {
        ...prev,
        [currentDef.key]: {
          ...prev[currentDef.key],
          status: 'completed',
          date: prev[currentDef.key].date || today,
        },
      };
      if (nextDef && prev[nextDef.key].status === 'pending') {
        updated[nextDef.key] = {
          ...prev[nextDef.key],
          status: 'in_progress',
          date: prev[nextDef.key].date || today,
        };
      }
      return updated;
    });
    setSaveNotice('อัปเดตสถานะขั้นถัดไปในแบบร่างแล้ว กด "บันทึกการเปลี่ยนแปลง" เพื่อยืนยัน');
  };

  const handleSave = async () => {
    if (!draft || isArchived) return;
    const parsedSubmitted = Number(submittedAmountInput || 0);
    if (
      !Number.isFinite(parsedSubmitted) ||
      parsedSubmitted < 0 ||
      parsedSubmitted > BLUEPRINT_LIMITS.maxAmount
    ) {
      setErrorMsg('9.1 จำนวนเงินที่ส่งการเงินต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    try {
      const payload: ProjectDraft = {
        ...draft,
        submittedFinanceAmount: parsedSubmitted,
      };
      if (isAdminView) {
        await onSaveAdmin(project.id, payload);
      } else {
        await onSaveUser(project.id, payload);
      }
      setSaveNotice('บันทึกข้อมูลล่าสุดเรียบร้อยแล้ว');
    } catch (err) {
      setErrorMsg(formatFirestoreErrorMessage(err, 'ไม่สามารถบันทึกข้อมูลได้'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleArchiveConfirmed = async () => {
    setIsSaving(true);
    setErrorMsg('');
    try {
      await onArchive(project.id);
      setConfirmArchive(false);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorMessage(err, 'ไม่สามารถปิดงานถาวรได้'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    setIsSaving(true);
    setErrorMsg('');
    try {
      await onDelete(project.id);
      onClose();
    } catch (err) {
      setErrorMsg(formatFirestoreErrorMessage(err, 'ไม่สามารถลบรายการได้'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportExcel = async () => {
    if (!project || !draft) return;
    setIsExportingExcel(true);
    setErrorMsg('');
    try {
      await exportProjectToExcel({ ...project, ...draft });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถสร้างไฟล์ Excel ได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setIsExportingExcel(false);
    }
  };

  const parsedSubmittedAmount = Number(submittedAmountInput || 0);
  const budgetRemaining =
    draft.budgetAmount - (Number.isFinite(parsedSubmittedAmount) ? parsedSubmittedAmount : 0);
  const canUserEditFinanceAmount =
    !isAdminView &&
    !isArchived &&
    project.step11_financialSummary.status !== 'completed' &&
    (project.step10_unitReturn2.status === 'completed' ||
      project.step11_financialSummary.status !== 'pending');

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-project-title"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-3xl bg-white h-full border-l flex flex-col shadow-xl ${
          isAdminView ? 'border-violet-200/80' : 'border-slate-200'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div
          className={`px-6 py-4 border-b flex items-start justify-between gap-4 shrink-0 ${
            isAdminView
              ? 'border-violet-200/80 bg-gradient-to-r from-violet-50/75 via-rose-50/40 to-sky-50/75'
              : 'border-slate-200'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className={`font-medium ${isAdminView ? 'text-violet-700' : 'text-blue-700'}`}>
                {planMeta.shortTitle}
              </span>
              <span aria-hidden="true">·</span>
              {draft.missionGroup && (
                <>
                  <span>{draft.missionGroup}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>{draft.responsibleUnit || 'ไม่ระบุหน่วยงาน'}</span>
              {draft.submitterName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>ผู้ส่ง: {draft.submitterName}</span>
                </>
              )}
              {draft.projectCode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{draft.projectCode}</span>
                </>
              )}
              {draft.fiscalYear && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>ปีงบประมาณ {draft.fiscalYear}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <OverallStatusText status={project.overallStatus} />
            </div>
            <h2
              id="drawer-project-title"
              className="mt-1.5 text-lg font-semibold text-slate-900 leading-snug"
            >
              1. {draft.projectName}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
              <span className="text-slate-600">
                จำนวนเงินโครงการ:{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {formatCurrencyTHB(draft.budgetAmount)} บาท
                </strong>
              </span>
              {!isArchived && (isAdminView || project.overallStatus !== 'completed') && (
                <button
                  type="button"
                  onClick={() => onEditMetadata(project)}
                  className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${
                    isAdminView
                      ? 'text-violet-700 hover:text-violet-900'
                      : 'text-blue-700 hover:text-blue-900'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  แก้ไขชื่อ/งบโครงการ
                </button>
              )}
              <button
                type="button"
                disabled={isExportingExcel}
                onClick={() => void handleExportExcel()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{isExportingExcel ? 'กำลังส่งออก...' : 'ส่งออก Excel'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenPrintPreview({ ...project, ...draft })}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                  isAdminView
                    ? 'text-sky-800 bg-sky-50 border-sky-200 hover:bg-sky-100'
                    : 'text-blue-800 bg-blue-50 border-blue-200 hover:bg-blue-100'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>พิมพ์ / PDF</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดแผงรายละเอียด"
            className={`p-2 rounded-lg text-slate-400 hover:text-slate-700 transition-colors shrink-0 ${
              isAdminView ? 'hover:bg-violet-100/70' : 'hover:bg-slate-100'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Tabs */}
        <div
          className={`px-6 border-b flex items-center gap-6 shrink-0 ${
            isAdminView
              ? 'border-violet-200/80 bg-violet-50/40'
              : 'border-slate-200 bg-slate-50/60'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTab('workflow')}
            className={`inline-flex items-center gap-1.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'workflow'
                ? isAdminView
                  ? 'border-violet-500 text-violet-950'
                  : 'border-blue-700 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" />
            <span>ขั้นตอนติดตามสถานะ (9 ขั้นตอน)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('form')}
            className={`inline-flex items-center gap-1.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'form'
                ? isAdminView
                  ? 'border-violet-500 text-violet-950'
                  : 'border-blue-700 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>รายละเอียดแบบฟอร์ม ({planMeta.shortTitle})</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {isArchived && (
            <div className="p-3.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
              รายการนี้ถูกปิดงานเข้าแฟ้มถาวรแล้ว ไม่สามารถแก้ไขข้อมูลได้
            </div>
          )}

          {activeTab === 'form' ? (
            <div className="space-y-4">
              <PlanDetailsEditor
                planType={draft.planType}
                details={draft.planDetails}
                fiscalYear={draft.fiscalYear}
                readOnly={!canEditFormInDrawer}
                onChange={(nextDetails: PlanDetails) => {
                  setDraft((prev) => {
                    if (!prev) return prev;
                    const calc = calculatePlanDetailsBudget(prev.planType, nextDetails);
                    return {
                      ...prev,
                      planDetails: nextDetails,
                      fiscalYear: nextDetails.header.budgetYear || prev.fiscalYear,
                      budgetAmount: calc > 0 ? calc : prev.budgetAmount,
                    };
                  });
                  setSaveNotice('');
                }}
              />
            </div>
          ) : (
            <>
              {!isAdminView && !isArchived && (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                  โหมดผู้ใช้งาน: ท่านสามารถตรวจสอบความคืบหน้าทุกขั้นตอน จัดส่ง/แก้ไขเรื่องในข้อ 1, 7 และแจ้งส่งสรุปการเงินในข้อ 9 ได้ ส่วนการตรวจรับและอนุมัติในขั้นตอนที่ 2–6, 8 และ 9.2 จะดำเนินการโดยเจ้าหน้าที่ผู้ดูแลระบบ
                </div>
              )}

              {isAdminView && !isArchived && (
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-violet-100">
                  <span className="text-xs font-medium text-violet-900/80">
                    โหมดแอดมิน: ตรวจสอบและอัปเดตสถานะ (ข้อ 1 – 9)
                  </span>
                  <button
                    type="button"
                    onClick={handleAdvanceNextStep}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-violet-800 bg-violet-50 border border-violet-200 rounded-lg hover:bg-violet-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span>อนุมัติขั้นปัจจุบันและไปขั้นถัดไป</span>
                  </button>
                </div>
              )}

              {/* 9 Workflow Steps (Items 3 - 11) */}
              <div
                className={`divide-y border rounded-xl overflow-hidden ${
                  isAdminView
                    ? 'divide-violet-100 border-violet-200/80'
                    : 'divide-slate-200 border-slate-200'
                }`}
              >
                {STEP_DEFINITIONS.map((stepDef) => {
                  const stepVal = draft[stepDef.key];
                  const isFocused = focusStep === stepDef.key;
                  const userEditable = canUserEditStep(stepDef.key);
                  const showInputs = isAdminView ? !isArchived : userEditable;

                  return (
                    <div
                      key={stepDef.key}
                      ref={(el) => {
                        stepRefs.current[stepDef.key] = el;
                      }}
                      className={`p-4 transition-colors ${
                        isFocused
                          ? isAdminView
                            ? 'bg-violet-50/55'
                            : 'bg-blue-50/40'
                          : 'bg-white'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            <span
                              className={`font-mono tabular-nums mr-1.5 ${
                                isAdminView ? 'text-violet-400' : 'text-slate-400'
                              }`}
                            >
                              {stepDef.number}.
                            </span>
                            {stepDef.label}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">{stepDef.description}</p>
                        </div>

                        {isAdminView ? (
                          <div className="flex items-center gap-1 p-1 bg-violet-100/70 rounded-lg shrink-0 self-start">
                            {STEP_STATUS_OPTIONS.map((opt) => {
                              const active = stepVal.status === opt;
                              const meta = STEP_STATUS_META[opt];
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  disabled={isArchived}
                                  onClick={() => updateStepField(stepDef.key, { status: opt })}
                                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                                    active
                                      ? `bg-white shadow-sm ${meta.textClass}`
                                      : 'text-slate-600 hover:text-violet-950'
                                  } disabled:opacity-60`}
                                >
                                  {meta.shortLabel}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="shrink-0 self-start">
                            <StepStatusBadge status={stepVal.status} />
                          </div>
                        )}
                      </div>

                      {showInputs ? (
                        <div className="mt-3 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">
                                ลงวันที่ {stepVal.date ? `(${formatThaiDate(stepVal.date)})` : ''}
                              </label>
                              <input
                                type="date"
                                value={stepVal.date}
                                onChange={(e) => updateStepField(stepDef.key, { date: e.target.value })}
                                className={`w-full px-2.5 py-1.5 text-xs font-mono text-slate-900 bg-white border rounded-lg focus:outline-none focus:ring-2 ${
                                  isAdminView
                                    ? 'border-violet-200 focus:ring-violet-400 focus:border-violet-400'
                                    : 'border-slate-300 focus:ring-blue-600'
                                }`}
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-xs font-medium text-slate-600 mb-1">
                                รายละเอียด / หมายเหตุ / ผู้รับคืน
                              </label>
                              <input
                                type="text"
                                maxLength={BLUEPRINT_LIMITS.note}
                                value={stepVal.note}
                                onChange={(e) => updateStepField(stepDef.key, { note: e.target.value })}
                                placeholder={stepDef.notePlaceholder}
                                className={`w-full px-3 py-1.5 text-xs text-slate-900 bg-white border rounded-lg focus:outline-none focus:ring-2 ${
                                  isAdminView
                                    ? 'border-violet-200 focus:ring-violet-400 focus:border-violet-400'
                                    : 'border-slate-300 focus:ring-blue-600'
                                }`}
                              />
                            </div>
                          </div>

                          {!isAdminView && userEditable && (
                            <div className="flex justify-end">
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => void handleUserSubmitStage(stepDef.key)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>
                                  {stepVal.status === 'returned'
                                    ? 'ส่งเรื่องแก้ไขกลับเข้าระบบ'
                                    : `จัดส่ง${stepDef.shortLabel}`}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span>
                            ลงวันที่:{' '}
                            <span className="font-mono tabular-nums text-slate-800">
                              {formatThaiDate(stepVal.date)}
                            </span>
                          </span>
                          {stepVal.note && (
                            <span>
                              หมายเหตุ: <span className="text-slate-800">{stepVal.note}</span>
                            </span>
                          )}
                          {!isAdminView && !USER_SUBMITTABLE_STEPS.includes(stepDef.key) && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <Lock className="w-3 h-3" aria-hidden="true" />
                              <span>บันทึกผลโดยเจ้าหน้าที่</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 9.1 & 9.2 Financial Summary Details */}
              <div
                className={`border rounded-xl p-5 space-y-4 ${
                  isAdminView
                    ? 'border-violet-200/80 bg-gradient-to-br from-violet-50/50 via-white to-sky-50/50'
                    : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    รายละเอียดข้อ 9. ส่งสรุปการเงิน
                  </h3>
                  {parsedSubmittedAmount > 0 && (
                    <span
                      className={`text-xs font-mono tabular-nums font-medium ${
                        budgetRemaining < 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      คงเหลือเทียบงบ: {formatCurrencyTHB(budgetRemaining)} บาท
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="submitted-finance-amount"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      9.1 จำนวนเงินที่ส่งการเงิน (บาท)
                    </label>
                    <input
                      id="submitted-finance-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      disabled={isArchived || (!isAdminView && !canUserEditFinanceAmount)}
                      value={submittedAmountInput}
                      onChange={(e) => {
                        setSubmittedAmountInput(e.target.value);
                        setSaveNotice('');
                      }}
                      placeholder="0.00"
                      className={`w-full px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border rounded-lg focus:outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-600 ${
                        isAdminView
                          ? 'border-violet-200 focus:ring-violet-400 focus:border-violet-400'
                          : 'border-slate-300 focus:ring-blue-600'
                      }`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="finance-received-date"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      9.2 การเงินรับ ลงวันที่{' '}
                      {draft.financeReceivedDate ? `(${formatThaiDate(draft.financeReceivedDate)})` : ''}
                    </label>
                    <input
                      id="finance-received-date"
                      type="date"
                      disabled={isArchived || !isAdminView}
                      value={draft.financeReceivedDate}
                      onChange={(e) => {
                        setDraft((prev) =>
                          prev ? { ...prev, financeReceivedDate: e.target.value } : prev
                        );
                        setSaveNotice('');
                      }}
                      className={`w-full px-3.5 py-2 text-sm font-mono text-slate-900 bg-white border rounded-lg focus:outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-600 ${
                        isAdminView
                          ? 'border-violet-200 focus:ring-violet-400 focus:border-violet-400'
                          : 'border-slate-300 focus:ring-blue-600'
                      }`}
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {saveNotice && (
            <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
              <Check className="w-4 h-4 shrink-0" />
              <span>{saveNotice}</span>
            </div>
          )}

          {errorMsg && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        <div
          className={`px-6 py-4 border-t flex flex-wrap items-center justify-between gap-3 shrink-0 ${
            isAdminView
              ? 'border-violet-200/80 bg-violet-50/35'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center gap-2">
            {(isAdminView || canUserDelete) && !isArchived && !confirmDelete && (
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(true);
                  setConfirmArchive(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>ลบรายการ</span>
              </button>
            )}

            {confirmDelete && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleDeleteConfirmed}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 whitespace-nowrap shrink-0"
                >
                  ยืนยันลบถาวร
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 whitespace-nowrap"
                >
                  ยกเลิก
                </button>
              </div>
            )}

            {isAdminView &&
              !isArchived &&
              project.overallStatus === 'completed' &&
              !confirmArchive &&
              !confirmDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmArchive(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-violet-100/70 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>ปิดงานเข้าแฟ้ม</span>
                </button>
              )}

            {confirmArchive && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleArchiveConfirmed}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-slate-800 rounded-lg hover:bg-slate-900 whitespace-nowrap shrink-0"
                >
                  ยืนยันปิดงานถาวร
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmArchive(false)}
                  className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 whitespace-nowrap"
                >
                  ยกเลิก
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 text-sm font-medium text-slate-700 bg-white border rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                isAdminView
                  ? 'border-violet-200 hover:bg-violet-50'
                  : 'border-slate-300 hover:bg-slate-50'
              }`}
            >
              ปิด
            </button>
            {!isArchived &&
              (isAdminView ||
                canEditFormInDrawer ||
                canUserEditStep('step3_projectApproval') ||
                canUserEditStep('step9_operationApproval') ||
                canUserEditStep('step11_financialSummary')) && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSave}
                  className={`px-4 py-2 text-sm font-medium text-white rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 ${
                    isAdminView
                      ? 'bg-violet-600 hover:bg-violet-700'
                      : 'bg-blue-700 hover:bg-blue-800'
                  }`}
                >
                  {isSaving ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลง'}
                </button>
              )}
          </div>
        </div>
      </div>
    </div>
  );
}
