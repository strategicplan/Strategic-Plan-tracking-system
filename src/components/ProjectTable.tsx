import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Clock,
  FileSpreadsheet,
  Pencil,
  Printer,
} from 'lucide-react';
import { getPlanTemplateMeta } from '../data/planTemplates';
import {
  formatCurrencyTHB,
  formatThaiDate,
  STEP_DEFINITIONS,
  STEP_STATUS_META,
  type ProjectRecord,
  type StepKey,
  type StepStatus,
} from '../types/project';
import { OverallStatusText } from './StatusLabel';

interface ProjectTableProps {
  projects: ProjectRecord[];
  onSelectProject: (project: ProjectRecord, focusStep?: StepKey) => void;
  onEditProject?: (project: ProjectRecord) => void;
  onExportExcelProject?: (project: ProjectRecord) => void;
  onPrintProject?: (project: ProjectRecord) => void;
  canEditProject?: (project: ProjectRecord) => boolean;
  pastelTheme?: boolean;
}

function RowActionMenu({
  project,
  canEdit,
  pastelTheme,
  onEdit,
  onExportExcel,
  onPrint,
}: {
  project: ProjectRecord;
  canEdit: boolean;
  pastelTheme: boolean;
  onEdit?: (project: ProjectRecord) => void;
  onExportExcel?: (project: ProjectRecord) => void;
  onPrint?: (project: ProjectRecord) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const menuWidth = 200;

  const updatePosition = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const estimatedHeight = 128;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow < estimatedHeight && rect.top > estimatedHeight
        ? rect.top - estimatedHeight - 4
        : rect.bottom + 4;
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
    setMenuPos({ top, left });
  };

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    const handleReposition = () => {
      setIsOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [isOpen]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={(e) => {
          e.stopPropagation();
          if (isOpen) {
            setIsOpen(false);
          } else {
            updatePosition();
            setIsOpen(true);
          }
        }}
        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
          pastelTheme
            ? 'bg-violet-50/70 border-violet-200 text-violet-800 hover:bg-violet-100/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500'
            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600'
        }`}
      >
        <span>จัดการ</span>
        <ChevronDown className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
      </button>

      {isOpen &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: menuPos.top, left: menuPos.left, width: menuWidth }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-50 bg-white border border-slate-200 rounded-lg shadow-lg py-1 font-sans text-xs text-slate-800"
          >
            {onEdit && (
              <button
                type="button"
                role="menuitem"
                disabled={!canEdit}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                  onEdit(project);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                <span>แก้ไข</span>
              </button>
            )}
            {onExportExcel && (
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                  onExportExcel(project);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-left text-emerald-800 hover:bg-emerald-50/70 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>ส่งออก Excel (แบบฟอร์ม)</span>
              </button>
            )}
            {onPrint && (
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                  onPrint(project);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-left text-blue-800 hover:bg-blue-50/70 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                <span>พิมพ์ / PDF</span>
              </button>
            )}
          </div>,
          document.body
        )}
    </>
  );
}

function MatrixStepCell({
  status,
  date,
  label,
  pastelTheme = false,
  onClick,
}: {
  status: StepStatus;
  date: string;
  label: string;
  pastelTheme?: boolean;
  onClick: () => void;
}) {
  const meta = STEP_STATUS_META[status];
  const Icon =
    status === 'completed'
      ? CheckCircle2
      : status === 'in_progress'
        ? Clock
        : status === 'returned'
          ? AlertCircle
          : CircleDashed;

  const surfaceAndBorder =
    pastelTheme && status === 'pending'
      ? 'bg-violet-50/50 border-violet-200/75 text-slate-600'
      : `${meta.surfaceClass} ${meta.borderClass} ${meta.textClass}`;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={`${label}: ${meta.label}${date ? ` (${formatThaiDate(date)})` : ''}`}
      className={`w-full px-1.5 py-1.5 rounded-md border text-center transition-colors flex flex-col items-center justify-center gap-0.5 ${
        pastelTheme
          ? 'hover:border-violet-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500'
          : 'hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600'
      } ${surfaceAndBorder}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className="text-xs font-medium leading-tight whitespace-nowrap">
        {meta.shortLabel}
      </span>
    </button>
  );
}

export function ProjectTable({
  projects,
  onSelectProject,
  onEditProject,
  onExportExcelProject,
  onPrintProject,
  canEditProject,
  pastelTheme = false,
}: ProjectTableProps) {
  const showActions = Boolean(onEditProject || onExportExcelProject || onPrintProject);
  return (
    <div
      className={`rounded-xl overflow-hidden border ${
        pastelTheme
          ? 'bg-white/95 border-violet-200/80'
          : 'bg-white border-slate-200'
      }`}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr
              className={`border-b text-xs font-semibold ${
                pastelTheme
                  ? 'border-violet-200/80 bg-gradient-to-r from-violet-50/85 via-rose-50/45 to-sky-50/85 text-violet-950'
                  : 'border-slate-200 bg-slate-50/90 text-slate-700'
              }`}
            >
              <th className="py-3.5 pl-5 pr-3 min-w-[240px]">
                ชื่อโครงการ/แผนงาน
              </th>
              <th className="py-3.5 px-3 text-right whitespace-nowrap">
                จำนวนเงินโครงการ
              </th>
              {STEP_DEFINITIONS.map((step) => (
                <th
                  key={step.key}
                  className="py-3.5 px-1 text-center whitespace-nowrap min-w-[74px]"
                  title={`${step.number}. ${step.label}`}
                >
                  <span
                    className={`font-mono mr-0.5 ${
                      pastelTheme ? 'text-violet-500' : 'text-slate-500'
                    }`}
                  >
                    {step.number}.
                  </span>
                  <span>{step.shortLabel}</span>
                </th>
              ))}
              <th className="py-3.5 px-3 text-right whitespace-nowrap">
                9.1 ส่งการเงิน
              </th>
              <th className={`py-3.5 pl-3 whitespace-nowrap ${showActions ? 'pr-3' : 'pr-5'}`}>
                9.2 การเงินรับ ลงวันที่
              </th>
              {showActions && (
                <th className="py-3.5 pl-2 pr-4 text-center whitespace-nowrap">
                  จัดการ
                </th>
              )}
            </tr>
          </thead>
          <tbody
            className={`divide-y text-[15px] leading-relaxed ${
              pastelTheme ? 'divide-violet-100/80' : 'divide-slate-100'
            }`}
          >
            {projects.map((project) => (
              <tr
                key={project.id}
                onClick={() => onSelectProject(project)}
                className={`transition-colors cursor-pointer group ${
                  pastelTheme ? 'hover:bg-violet-50/45' : 'hover:bg-slate-50/80'
                }`}
              >
                <td className="py-3.5 pl-5 pr-3 align-top">
                  <div
                    className={`font-medium text-slate-900 transition-colors line-clamp-2 leading-relaxed ${
                      pastelTheme ? 'group-hover:text-violet-700' : 'group-hover:text-blue-700'
                    }`}
                  >
                    {project.projectName}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-slate-600">
                    <span
                      className={`font-medium ${
                        pastelTheme ? 'text-violet-700' : 'text-blue-700'
                      }`}
                    >
                      {getPlanTemplateMeta(project.planType).shortTitle}
                    </span>
                    <span aria-hidden="true">·</span>
                    {project.missionGroup && (
                      <>
                        <span>{project.missionGroup}</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>{project.responsibleUnit || 'ไม่ระบุหน่วยงาน'}</span>
                    {project.submitterName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>ผู้ส่ง: {project.submitterName}</span>
                      </>
                    )}
                    {project.projectCode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{project.projectCode}</span>
                      </>
                    )}
                    {project.fiscalYear && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>ปีงบ {project.fiscalYear}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <OverallStatusText status={project.overallStatus} />
                  </div>
                </td>
                <td className="py-3 px-3 text-right align-top font-mono tabular-nums text-slate-900 whitespace-nowrap">
                  {formatCurrencyTHB(project.budgetAmount)}
                </td>
                {STEP_DEFINITIONS.map((stepDef) => {
                  const stepState = project[stepDef.key];
                  return (
                    <td key={stepDef.key} className="py-2.5 px-1 align-top">
                      <MatrixStepCell
                        status={stepState.status}
                        date={stepState.date}
                        label={`${stepDef.number}. ${stepDef.label}`}
                        pastelTheme={pastelTheme}
                        onClick={() => onSelectProject(project, stepDef.key)}
                      />
                    </td>
                  );
                })}
                <td className="py-3 px-3 text-right align-top font-mono tabular-nums text-slate-900 whitespace-nowrap">
                  {project.submittedFinanceAmount > 0
                    ? formatCurrencyTHB(project.submittedFinanceAmount)
                    : '-'}
                </td>
                <td className={`py-3 pl-3 align-top font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap ${showActions ? 'pr-3' : 'pr-5'}`}>
                  {formatThaiDate(project.financeReceivedDate)}
                </td>
                {showActions && (
                  <td
                    className="py-2.5 pl-2 pr-4 align-top text-center whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <RowActionMenu
                      project={project}
                      canEdit={
                        canEditProject
                          ? canEditProject(project)
                          : project.overallStatus !== 'archived'
                      }
                      pastelTheme={pastelTheme}
                      onEdit={onEditProject}
                      onExportExcel={onExportExcelProject}
                      onPrint={onPrintProject}
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
