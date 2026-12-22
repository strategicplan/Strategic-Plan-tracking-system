import { ChevronRight } from 'lucide-react';
import { getPlanTemplateMeta } from '../data/planTemplates';
import {
  formatCurrencyTHB,
  formatThaiDate,
  getActiveStepInfo,
  STEP_DEFINITIONS,
  STEP_STATUS_META,
  type ProjectRecord,
  type StepKey,
} from '../types/project';
import { OverallStatusText } from './StatusLabel';

interface ProjectCardGridProps {
  projects: ProjectRecord[];
  onSelectProject: (project: ProjectRecord, focusStep?: StepKey) => void;
  pastelTheme?: boolean;
}

export function ProjectCardGrid({
  projects,
  onSelectProject,
  pastelTheme = false,
}: ProjectCardGridProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {projects.map((project) => {
        const { currentStep, completedCount, totalSteps } = getActiveStepInfo(project);
        const progressPercent = Math.round((completedCount / totalSteps) * 100);

        return (
          <article
            key={project.id}
            onClick={() => onSelectProject(project)}
            className={`rounded-xl p-5 border transition-colors cursor-pointer flex flex-col justify-between gap-4 ${
              pastelTheme
                ? 'bg-white/95 border-violet-200/80 hover:border-violet-300'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-slate-600 leading-relaxed">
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
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold text-slate-900 leading-relaxed line-clamp-2">
                    {project.projectName}
                  </h3>
                </div>
                <OverallStatusText status={project.overallStatus} />
              </div>

              <div
                className={`mt-4 pt-3 border-t grid grid-cols-3 gap-3 text-[13px] ${
                  pastelTheme ? 'border-violet-100' : 'border-slate-100'
                }`}
              >
                <div>
                  <span className="text-slate-500 block">จำนวนเงินโครงการ</span>
                  <span className="mt-0.5 block font-mono tabular-nums font-semibold text-slate-900">
                    {formatCurrencyTHB(project.budgetAmount)} บ.
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">9.1 ส่งการเงิน</span>
                  <span className="mt-0.5 block font-mono tabular-nums font-semibold text-slate-900">
                    {project.submittedFinanceAmount > 0
                      ? `${formatCurrencyTHB(project.submittedFinanceAmount)} บ.`
                      : '-'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">9.2 การเงินรับ ลงวันที่</span>
                  <span className="mt-0.5 block font-mono tabular-nums font-medium text-slate-700">
                    {formatThaiDate(project.financeReceivedDate)}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-slate-600">
                  {currentStep
                    ? `ขั้นตอนปัจจุบัน: ${currentStep.number}. ${currentStep.label}`
                    : 'ผ่านครบทุกขั้นตอนแล้ว (9/9)'}
                </span>
                <span className="font-mono tabular-nums text-slate-500">
                  {completedCount}/{totalSteps} ({progressPercent}%)
                </span>
              </div>

              <div className="grid grid-cols-9 gap-1">
                {STEP_DEFINITIONS.map((stepDef) => {
                  const s = project[stepDef.key];
                  const barColor =
                    s.status === 'completed'
                      ? pastelTheme
                        ? 'bg-emerald-400'
                        : 'bg-emerald-600'
                      : s.status === 'in_progress'
                        ? pastelTheme
                          ? 'bg-amber-300'
                          : 'bg-amber-500'
                        : s.status === 'returned'
                          ? pastelTheme
                            ? 'bg-rose-400'
                            : 'bg-rose-600'
                          : pastelTheme
                            ? 'bg-violet-100'
                            : 'bg-slate-200';
                  return (
                    <button
                      key={stepDef.key}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectProject(project, stepDef.key);
                      }}
                      title={`${stepDef.number}. ${stepDef.label}: ${STEP_STATUS_META[s.status].label}`}
                      className="group/bar flex flex-col items-start gap-1 text-left focus-visible:outline-none"
                    >
                      <span className={`block w-full h-2 rounded-sm ${barColor} transition-opacity group-hover/bar:opacity-80`} />
                      <span className="text-[10px] font-mono tabular-nums text-slate-400">
                        {stepDef.number}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div
                className={`mt-3 pt-3 border-t flex items-center justify-end ${
                  pastelTheme ? 'border-violet-100' : 'border-slate-100'
                }`}
              >
                <span
                  className={`inline-flex items-center gap-1 text-xs font-medium ${
                    pastelTheme ? 'text-violet-700' : 'text-blue-700'
                  }`}
                >
                  <span>ดูรายละเอียดและอัปเดตสถานะ</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
