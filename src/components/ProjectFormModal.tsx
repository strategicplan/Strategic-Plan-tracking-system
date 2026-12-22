import React, { useEffect, useMemo, useState } from 'react';
import { Save, Search, X } from 'lucide-react';
import { findMissionGroupForUnit, MISSION_GROUPS } from '../data/organizationUnits';
import {
  calculatePlanDetailsBudget,
  createDefaultPlanDetails,
  createDefaultPlanItem,
  getPlanTemplateMeta,
  PLAN_TEMPLATES,
  type PlanDetails,
  type PlanItemMap,
  type PlanType,
} from '../data/planTemplates';
import {
  BLUEPRINT_LIMITS,
  createEmptyStep,
  getTodayIsoDate,
  type ProjectDraft,
  type ProjectRecord,
} from '../types/project';
import { PlanDetailsEditor, ResponsiblePersonFields } from './PlanDetailsEditor';
import { formatFirestoreErrorMessage } from '../utils/formatFirestoreError';

interface ProjectFormModalProps {
  isOpen: boolean;
  editingProject?: ProjectRecord | null;
  defaultSubmitterName?: string;
  defaultFiscalYear?: string;
  onClose: () => void;
  onSubmit: (draft: ProjectDraft) => Promise<void>;
}

export function ProjectFormModal({
  isOpen,
  editingProject,
  defaultSubmitterName = '',
  defaultFiscalYear = '2570',
  onClose,
  onSubmit,
}: ProjectFormModalProps) {
  const [missionGroup, setMissionGroup] = useState('');
  const [responsibleUnit, setResponsibleUnit] = useState('');
  const [unitSearch, setUnitSearch] = useState('');
  const [planType, setPlanType] = useState<PlanType>('plan1_action');
  const [planDetails, setPlanDetails] = useState<PlanDetails>(() =>
    createDefaultPlanDetails('plan1_action', defaultFiscalYear)
  );
  const [submitterName, setSubmitterName] = useState('');
  const [projectName, setProjectName] = useState('');
  const [projectCode, setProjectCode] = useState('');
  const [fiscalYear, setFiscalYear] = useState(defaultFiscalYear);
  const [budgetAmount, setBudgetAmount] = useState('');
  const [startStep3InProgress, setStartStep3InProgress] = useState(true);
  const [step3Date, setStep3Date] = useState(getTodayIsoDate());
  const [step3Note, setStep3Note] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [savingAction, setSavingAction] = useState<'draft' | 'submit' | null>(null);
  const isSaving = savingAction !== null;

  useEffect(() => {
    if (!isOpen) return;
    if (editingProject) {
      const inferredGroup =
        editingProject.missionGroup || findMissionGroupForUnit(editingProject.responsibleUnit);
      const nextPlanType = editingProject.planType || 'plan1_action';
      const syncedYear =
        editingProject.fiscalYear ||
        editingProject.planDetails?.header?.budgetYear ||
        '2570';
      const defaultDetails = createDefaultPlanDetails(nextPlanType, syncedYear);
      const baseDetails = editingProject.planDetails
        ? {
            header: { ...defaultDetails.header, ...editingProject.planDetails.header },
            items:
              Array.isArray(editingProject.planDetails.items) &&
              editingProject.planDetails.items.length > 0
                ? editingProject.planDetails.items
                : defaultDetails.items,
          }
        : defaultDetails;
      setMissionGroup(inferredGroup);
      setResponsibleUnit(editingProject.responsibleUnit);
      setUnitSearch('');
      setPlanType(nextPlanType);
      setPlanDetails({
        ...baseDetails,
        header: {
          ...baseDetails.header,
          budgetYear: syncedYear,
        },
      });
      setSubmitterName(editingProject.submitterName || defaultSubmitterName);
      setProjectName(editingProject.projectName);
      setProjectCode(editingProject.projectCode);
      setFiscalYear(syncedYear);
      setBudgetAmount(String(editingProject.budgetAmount));
      setStartStep3InProgress(editingProject.step3_projectApproval.status !== 'pending');
      setStep3Date(editingProject.step3_projectApproval.date);
      setStep3Note(editingProject.step3_projectApproval.note);
    } else {
      setMissionGroup('');
      setResponsibleUnit('');
      setUnitSearch('');
      setPlanType('plan1_action');
      setPlanDetails(createDefaultPlanDetails('plan1_action', defaultFiscalYear));
      setSubmitterName(defaultSubmitterName);
      setProjectName('');
      setProjectCode('');
      setFiscalYear(defaultFiscalYear);
      setBudgetAmount('');
      setStartStep3InProgress(true);
      setStep3Date(getTodayIsoDate());
      setStep3Note('');
    }
    setErrorMessage('');
  }, [isOpen, editingProject, defaultSubmitterName, defaultFiscalYear]);

  const selectedGroupObj = useMemo(
    () => MISSION_GROUPS.find((g) => g.label === missionGroup) ?? null,
    [missionGroup]
  );

  const filteredUnits = useMemo(() => {
    if (!selectedGroupObj) return [];
    const q = unitSearch.trim().toLowerCase();
    const list = q
      ? selectedGroupObj.units.filter((u) => u.toLowerCase().includes(q))
      : selectedGroupObj.units;

    if (
      responsibleUnit &&
      !list.includes(responsibleUnit) &&
      (!q || responsibleUnit.toLowerCase().includes(q)) &&
      selectedGroupObj.units.includes(responsibleUnit)
    ) {
      return [responsibleUnit, ...list];
    }
    return list;
  }, [selectedGroupObj, unitSearch, responsibleUnit]);

  const handleGroupChange = (nextGroup: string) => {
    setMissionGroup(nextGroup);
    setUnitSearch('');
    const groupObj = MISSION_GROUPS.find((g) => g.label === nextGroup);
    if (groupObj && groupObj.units.length === 1) {
      setResponsibleUnit(groupObj.units[0]);
    } else if (groupObj && !groupObj.units.includes(responsibleUnit)) {
      setResponsibleUnit('');
    }
  };

  const selectedPlanTemplate = useMemo(
    () => getPlanTemplateMeta(planType),
    [planType]
  );

  const handlePlanTypeChange = (nextType: PlanType) => {
    setPlanType(nextType);
    const nextDetails = createDefaultPlanDetails(nextType, fiscalYear || '2570');
    setPlanDetails(nextDetails);
    const calc = calculatePlanDetailsBudget(nextType, nextDetails);
    if (!editingProject) {
      setBudgetAmount(calc > 0 ? String(calc) : '');
    }
  };

  const handleFiscalYearChange = (nextYear: string) => {
    const prevYear = fiscalYear;
    setFiscalYear(nextYear);
    setPlanDetails((prev) => ({
      ...prev,
      header: {
        ...prev.header,
        budgetYear: nextYear,
      },
      items: prev.items.map((item) =>
        'budgetYear' in item &&
        (item.budgetYear === prevYear || item.budgetYear === prev.header.budgetYear || !item.budgetYear)
          ? { ...item, budgetYear: nextYear }
          : item
      ),
    }));
  };

  const handlePlanDetailsChange = (nextDetails: PlanDetails) => {
    if (nextDetails.header.budgetYear !== planDetails.header.budgetYear) {
      setFiscalYear(nextDetails.header.budgetYear);
    }
    setPlanDetails(nextDetails);
    const calc = calculatePlanDetailsBudget(planType, nextDetails);
    if (calc > 0) {
      setBudgetAmount(String(calc));
    }
  };

  const handleUpdateResponsiblePerson = (patch: Partial<PlanItemMap>) => {
    const baseItems =
      planDetails.items.length > 0
        ? [...planDetails.items]
        : [createDefaultPlanItem(planType, planDetails.header.budgetYear || fiscalYear || '2570')];
    const merged: PlanItemMap = { ...baseItems[0] };
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) {
        merged[k] = v;
      }
    }
    baseItems[0] = merged;
    handlePlanDetailsChange({
      ...planDetails,
      items: baseItems,
    });
  };

  if (!isOpen) return null;

  const submitForm = async (saveAsDraft: boolean) => {
    if (!missionGroup.trim()) {
      setErrorMessage('กรุณาเลือกกลุ่มภารกิจก่อน');
      return;
    }
    if (!responsibleUnit.trim()) {
      setErrorMessage('กรุณาเลือกกลุ่มงาน / งาน');
      return;
    }
    const trimmedName = projectName.trim();
    if (!trimmedName) {
      setErrorMessage('กรุณาระบุชื่อโครงการหรือแผนงาน');
      return;
    }

    const calculatedBudget = calculatePlanDetailsBudget(planType, planDetails);
    const numericBudget =
      calculatedBudget > 0 ? calculatedBudget : Number(budgetAmount || 0);
    if (
      !Number.isFinite(numericBudget) ||
      numericBudget < 0 ||
      numericBudget > BLUEPRINT_LIMITS.maxAmount
    ) {
      setErrorMessage('จำนวนเงินโครงการต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }

    setSavingAction(saveAsDraft ? 'draft' : 'submit');
    setErrorMessage('');

    try {
      const baseDraft: ProjectDraft = editingProject
        ? {
            projectName: trimmedName,
            projectCode: projectCode.trim(),
            missionGroup: missionGroup.trim(),
            responsibleUnit: responsibleUnit.trim(),
            submitterName: submitterName.trim(),
            planType,
            planDetails,
            fiscalYear: fiscalYear.trim(),
            budgetAmount: numericBudget,
            step3_projectApproval: editingProject.step3_projectApproval,
            step4_finance: editingProject.step4_finance,
            step5_legal: editingProject.step5_legal,
            step6_director: editingProject.step6_director,
            step7_ssj: editingProject.step7_ssj,
            step8_unitReturn1: editingProject.step8_unitReturn1,
            step9_operationApproval: editingProject.step9_operationApproval,
            step10_unitReturn2: editingProject.step10_unitReturn2,
            step11_financialSummary: editingProject.step11_financialSummary,
            submittedFinanceAmount: editingProject.submittedFinanceAmount,
            financeReceivedDate: editingProject.financeReceivedDate,
            overallStatus: editingProject.overallStatus,
          }
        : {
            projectName: trimmedName,
            projectCode: projectCode.trim(),
            missionGroup: missionGroup.trim(),
            responsibleUnit: responsibleUnit.trim(),
            submitterName: submitterName.trim(),
            planType,
            planDetails,
            fiscalYear: fiscalYear.trim(),
            budgetAmount: numericBudget,
            step3_projectApproval:
              !saveAsDraft && startStep3InProgress
                ? {
                    status: 'in_progress',
                    date: step3Date,
                    note: step3Note.trim(),
                  }
                : createEmptyStep(),
            step4_finance: createEmptyStep(),
            step5_legal: createEmptyStep(),
            step6_director: createEmptyStep(),
            step7_ssj: createEmptyStep(),
            step8_unitReturn1: createEmptyStep(),
            step9_operationApproval: createEmptyStep(),
            step10_unitReturn2: createEmptyStep(),
            step11_financialSummary: createEmptyStep(),
            submittedFinanceAmount: 0,
            financeReceivedDate: '',
            overallStatus: 'in_progress',
          };

      await onSubmit(baseDraft);
      onClose();
    } catch (err) {
      setErrorMessage(formatFirestoreErrorMessage(err));
    } finally {
      setSavingAction(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitForm(false);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <h2 id="project-modal-title" className="text-base font-semibold text-slate-900">
            {editingProject ? 'แก้ไขข้อมูลแผนงาน/โครงการ' : 'จัดส่งแผนงาน/โครงการใหม่เข้าสู่ระบบ'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="font-sans text-[15px] leading-relaxed p-6 space-y-5 overflow-y-auto text-slate-800">
          {/* Step 1: Select Mission Group & Work Unit first */}
          <div className="space-y-3.5 pb-4 border-b border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                ขั้นตอนแรก: เลือกกลุ่มภารกิจ กลุ่มงาน และงาน
              </h3>
              <span className="text-sm text-slate-600">ทั้งหมด 8 กลุ่มภารกิจ</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="mission-group"
                  className="block text-[16px] font-medium text-slate-700 mb-1.5"
                >
                  กลุ่มภารกิจ <span className="text-rose-600">*</span>
                </label>
                <select
                  id="mission-group"
                  required
                  value={missionGroup}
                  onChange={(e) => handleGroupChange(e.target.value)}
                  className="w-full px-3 py-2 text-[16px] text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                >
                  <option value="">-- เลือกกลุ่มภารกิจ --</option>
                  {MISSION_GROUPS.map((group) => (
                    <option key={group.id} value={group.label}>
                      {group.label} ({group.units.length} กลุ่มงาน)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="responsible-unit"
                  className="block text-[16px] font-medium text-slate-700 mb-1.5"
                >
                  กลุ่มงาน / งาน <span className="text-rose-600">*</span>
                </label>
                <select
                  id="responsible-unit"
                  required
                  disabled={!selectedGroupObj}
                  value={responsibleUnit}
                  onChange={(e) => setResponsibleUnit(e.target.value)}
                  className="w-full px-3 py-2 text-[16px] text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">
                    {selectedGroupObj
                      ? `-- เลือกกลุ่มงาน/งาน (${filteredUnits.length}) --`
                      : '-- กรุณาเลือกกลุ่มภารกิจก่อน --'}
                  </option>
                  {editingProject &&
                    responsibleUnit &&
                    selectedGroupObj &&
                    !selectedGroupObj.units.includes(responsibleUnit) && (
                      <option value={responsibleUnit}>{responsibleUnit}</option>
                    )}
                  {filteredUnits.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedGroupObj && selectedGroupObj.units.length > 8 && (
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={unitSearch}
                  onChange={(e) => {
                    const nextQ = e.target.value;
                    setUnitSearch(nextQ);
                    const matches = selectedGroupObj.units.filter((u) =>
                      u.toLowerCase().includes(nextQ.trim().toLowerCase())
                    );
                    if (matches.length === 1) {
                      setResponsibleUnit(matches[0]);
                    }
                  }}
                  placeholder={`ค้นหาชื่องานใน${selectedGroupObj.label}...`}
                  className="w-full pl-9 pr-3 py-1.5 text-[16px] text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>

          {/* Step 2: Select 1 of 7 PDF Plan Templates */}
          <div className="space-y-3 pb-4 border-b border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                ขั้นตอนที่ 2: เลือกรูปแบบแผนที่ต้องการลง (7 แผนตามแบบฟอร์ม PDF)
              </h3>
              <span className="text-sm text-slate-600">ทั้งหมด 7 แบบฟอร์ม</span>
            </div>

            <div>
              <label htmlFor="plan-type" className="block text-[15px] font-medium text-slate-800 mb-1.5">
                ประเภทแผนงาน / แบบฟอร์มคำขอ <span className="text-rose-600">*</span>
              </label>
              <select
                id="plan-type"
                value={planType}
                onChange={(e) => handlePlanTypeChange(e.target.value as PlanType)}
                className="w-full px-3 py-2 text-[15px] text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              >
                {PLAN_TEMPLATES.map((tpl) => (
                  <option key={tpl.type} value={tpl.type}>
                    {tpl.title}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                หัวข้อในแบบฟอร์ม: {selectedPlanTemplate.description}
              </p>
            </div>
          </div>

          {/* Step 3: Core Tracking Fields + Dynamic PDF Form */}
          <div className="space-y-4">
            <div>
              <label htmlFor="project-name" className="block text-[16px] font-medium text-slate-700 mb-1.5">
                ชื่อโครงการ/แผนงาน <span className="text-rose-600">*</span>
              </label>
              <input
                id="project-name"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.projectName}
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="เช่น โครงการอบรมเชิงปฏิบัติการพัฒนาคุณภาพบริการ"
                className="w-full px-3.5 py-2 text-[16px] text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>

            {planType === 'plan1_action' && (
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                <ResponsiblePersonFields
                  item={planDetails.items[0] ?? {}}
                  onChange={handleUpdateResponsiblePerson}
                  inputClass="w-full px-3 py-2 text-[15px] leading-relaxed text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
            )}

            <div>
              <label htmlFor="fiscal-year" className="block text-[16px] font-medium text-slate-700 mb-1.5">
                ปีงบประมาณ
              </label>
              <input
                id="fiscal-year"
                type="text"
                maxLength={BLUEPRINT_LIMITS.fiscalYear}
                value={fiscalYear}
                onChange={(e) => handleFiscalYearChange(e.target.value)}
                placeholder="2570"
                className="w-full px-3.5 py-2 text-[16px] font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>

            {/* Dynamic 7-PDF Plan Form */}
            <PlanDetailsEditor
              planType={planType}
              details={planDetails}
              fiscalYear={fiscalYear}
              hideResponsibleInHeader={planType === 'plan1_action'}
              onChange={handlePlanDetailsChange}
            />
          </div>

          {!editingProject && (
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <label className="flex items-center gap-2.5 text-[16px] text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={startStep3InProgress}
                  onChange={(e) => setStartStep3InProgress(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>จัดส่งเข้าสู่ขั้นตอนที่ 1 (ขออนุมัติโครงการ/แผนงาน) ทันที</span>
              </label>

              {startStep3InProgress && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-6">
                  <div>
                    <label className="block text-[16px] text-slate-600 mb-1">วันที่จัดส่งแผน</label>
                    <input
                      type="date"
                      value={step3Date}
                      onChange={(e) => setStep3Date(e.target.value)}
                      className="w-full px-3 py-1.5 text-[16px] font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[16px] text-slate-600 mb-1">หมายเหตุ / เลขส่ง</label>
                    <input
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.note}
                      value={step3Note}
                      onChange={(e) => setStep3Note(e.target.value)}
                      placeholder="เลขที่หนังสือ / ผู้ส่งเรื่อง"
                      className="w-full px-3 py-1.5 text-[16px] text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {errorMessage && (
            <p className="text-[16px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {errorMessage}
            </p>
          )}

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 text-[16px] font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              ยกเลิก
            </button>
            {!editingProject && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void submitForm(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[16px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4 shrink-0" />
                <span>{savingAction === 'draft' ? 'กำลังบันทึก...' : 'บันทึก'}</span>
              </button>
            )}
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 text-[16px] font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {savingAction === 'submit'
                ? 'กำลังบันทึก...'
                : editingProject
                  ? 'บันทึก'
                  : 'จัดส่งแผนเข้าสู่ระบบ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
