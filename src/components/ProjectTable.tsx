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
  pastelTheme?: boolean;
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
  pastelTheme = false,
}: ProjectTableProps) {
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
              <th className="py-3.5 pl-3 pr-5 whitespace-nowrap">
                9.2 การเงินรับ ลงวันที่
              </th>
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
