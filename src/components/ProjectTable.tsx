import { AlertCircle, CheckCircle2, CircleDashed, Clock } from 'lucide-react';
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
}

function MatrixStepCell({
  status,
  date,
  label,
  onClick,
}: {
  status: StepStatus;
  date: string;
  label: string;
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

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={`${label}: ${meta.label}${date ? ` (${formatThaiDate(date)})` : ''}`}
      className={`w-full px-1.5 py-1.5 rounded-md border text-center transition-colors flex flex-col items-center justify-center gap-0.5 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${meta.surfaceClass} ${meta.borderClass} ${meta.textClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className="text-[11px] font-medium leading-none whitespace-nowrap">
        {meta.shortLabel}
      </span>
    </button>
  );
}

export function ProjectTable({ projects, onSelectProject }: ProjectTableProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold text-slate-600">
              <th className="py-3 pl-5 pr-3 min-w-[240px]">
                ชื่อโครงการ/แผนงาน
              </th>
              <th className="py-3 px-3 text-right whitespace-nowrap">
                จำนวนเงินโครงการ
              </th>
              {STEP_DEFINITIONS.map((step) => (
                <th
                  key={step.key}
                  className="py-3 px-1 text-center whitespace-nowrap min-w-[72px]"
                  title={`${step.number}. ${step.label}`}
                >
                  <span className="font-mono text-slate-400 mr-0.5">{step.number}.</span>
                  <span>{step.shortLabel}</span>
                </th>
              ))}
              <th className="py-3 px-3 text-right whitespace-nowrap">
                9.1 ส่งการเงิน
              </th>
              <th className="py-3 pl-3 pr-5 whitespace-nowrap">
                9.2 การเงินรับ ลงวันที่
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {projects.map((project) => (
              <tr
                key={project.id}
                onClick={() => onSelectProject(project)}
                className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
              >
                <td className="py-3 pl-5 pr-3 align-top">
                  <div className="font-medium text-slate-900 group-hover:text-blue-700 transition-colors line-clamp-2 leading-snug">
                    {project.projectName}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                    <span className="font-medium text-blue-700">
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
                <td className="py-3 pl-3 pr-5 align-top font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                  {formatThaiDate(project.financeReceivedDate)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
