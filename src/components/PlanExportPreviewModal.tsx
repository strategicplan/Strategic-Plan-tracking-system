import { useState } from 'react';
import { ArrowLeft, Check, FileSpreadsheet, Printer } from 'lucide-react';
import { getPlanTemplateMeta } from '../data/planTemplates';
import type { ProjectRecord } from '../types/project';
import { exportProjectsBatchToExcel, exportProjectToExcel } from '../utils/exportPlanExcel';
import { OfficialPlanPrintSheet, type ResponsiblePersonPatch } from './OfficialPlanPrintSheet';

interface PlanExportPreviewModalProps {
  projects: ProjectRecord[] | null;
  planHeaderPeriodText?: string;
  canEditProject?: (project: ProjectRecord) => boolean;
  onUpdateItemDuration?: (projectId: string, itemIndex: number, nextDuration: string) => void;
  onUpdateItemBudget?: (
    projectId: string,
    itemIndex: number,
    patch: { budgetSource?: string; budgetDetail?: string }
  ) => void;
  onUpdateItemResponsible?: (
    projectId: string,
    itemIndex: number,
    patch: ResponsiblePersonPatch
  ) => void;
  onUpdateHeaderStrategy?: (projectId: string, nextStrategy: string) => void;
  onUpdateHeaderGoal?: (projectId: string, nextGoal: string) => void;
  onClose: () => void;
  onPrintPdf: (projects: ProjectRecord[]) => void;
}

export function PlanExportPreviewModal({
  projects,
  planHeaderPeriodText,
  canEditProject,
  onUpdateItemDuration,
  onUpdateItemBudget,
  onUpdateItemResponsible,
  onUpdateHeaderStrategy,
  onUpdateHeaderGoal,
  onClose,
  onPrintPdf,
}: PlanExportPreviewModalProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [exportDone, setExportDone] = useState(false);
  const [exportError, setExportError] = useState('');

  if (!projects || projects.length === 0) return null;

  const isSingle = projects.length === 1;
  const singleMeta = isSingle ? getPlanTemplateMeta(projects[0].planType) : null;

  const handleDownloadExcel = async () => {
    setIsExporting(true);
    setExportDone(false);
    setExportError('');
    try {
      if (isSingle) {
        await exportProjectToExcel(projects[0]);
      } else {
        await exportProjectsBatchToExcel(projects);
      }
      setExportDone(true);
      setTimeout(() => setExportDone(false), 3000);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'ไม่สามารถสร้างไฟล์ Excel ได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-white print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-preview-title"
    >
      <div className="bg-white w-full h-full flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 id="export-preview-title" className="text-base font-semibold text-slate-900">
              {isSingle
                ? `ตัวอย่างแบบฟอร์มสำหรับพิมพ์ PDF / ส่งออก Excel — ${singleMeta?.title}`
                : `ตัวอย่างแบบฟอร์มราชการทั้งหมด (${projects.length} รายการ)`}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              จัดรูปแบบตารางตามแบบฟอร์ม PDF ต้นฉบับทั้ง 7 แบบ (รองรับหน้ากระดาษแนวนอน A4 Landscape)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => void handleDownloadExcel()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {exportDone ? (
                <Check className="w-4 h-4 text-emerald-700" />
              ) : (
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              )}
              <span>
                {isExporting
                  ? 'กำลังสร้างไฟล์ Excel...'
                  : exportDone
                    ? 'ดาวน์โหลด Excel สำเร็จ'
                    : 'ส่งออก Excel (.xlsx)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onPrintPdf(projects)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์ / บันทึกเป็น PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="กลับ"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>กลับ</span>
            </button>
          </div>
        </div>

        {exportError && (
          <div className="mx-6 mt-3 px-3.5 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {exportError}
          </div>
        )}

        <div className="flex-1 overflow-auto bg-slate-100 p-4 sm:p-6">
          <div className="mx-auto w-full max-w-[1600px] space-y-6">
            {projects.map((project, idx) => {
              const editable = canEditProject
                ? canEditProject(project)
                : Boolean(
                    onUpdateItemDuration ||
                      onUpdateItemBudget ||
                      onUpdateItemResponsible ||
                      onUpdateHeaderStrategy ||
                      onUpdateHeaderGoal
                  );
              return (
                <div
                  key={project.id}
                  className={`bg-white border border-slate-300 shadow-sm rounded-sm ${
                    project.planType === 'plan1_action'
                      ? 'overflow-x-auto md:overflow-visible'
                      : 'overflow-x-auto'
                  }`}
                >
                  <OfficialPlanPrintSheet
                    project={project}
                    isLast={idx === projects.length - 1}
                    planHeaderPeriodText={planHeaderPeriodText}
                    onUpdateItemDuration={
                      editable && onUpdateItemDuration
                        ? (itemIndex, nextDuration) =>
                            onUpdateItemDuration(project.id, itemIndex, nextDuration)
                        : undefined
                    }
                    onUpdateItemBudget={
                      editable && onUpdateItemBudget
                        ? (itemIndex, patch) =>
                            onUpdateItemBudget(project.id, itemIndex, patch)
                        : undefined
                    }
                    onUpdateItemResponsible={
                      editable && onUpdateItemResponsible
                        ? (itemIndex, patch) =>
                            onUpdateItemResponsible(project.id, itemIndex, patch)
                        : undefined
                    }
                    onUpdateHeaderStrategy={
                      editable && onUpdateHeaderStrategy
                        ? (nextStrategy) => onUpdateHeaderStrategy(project.id, nextStrategy)
                        : undefined
                    }
                    onUpdateHeaderGoal={
                      editable && onUpdateHeaderGoal
                        ? (nextGoal) => onUpdateHeaderGoal(project.id, nextGoal)
                        : undefined
                    }
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
