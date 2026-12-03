import { ArrowUpRight } from 'lucide-react';
import { getPlanTemplateMeta } from '../data/planTemplates';
import {
  formatCurrencyTHB,
  formatThaiDate,
  type ProjectRecord,
} from '../types/project';
import { StepStatusBadge } from './StatusLabel';

interface FinancialReportViewProps {
  projects: ProjectRecord[];
  onSelectProject: (project: ProjectRecord) => void;
}

export function FinancialReportView({
  projects,
  onSelectProject,
}: FinancialReportViewProps) {
  const totalBudget = projects.reduce((acc, p) => acc + p.budgetAmount, 0);
  const totalSubmitted = projects.reduce((acc, p) => acc + p.submittedFinanceAmount, 0);
  const totalRemaining = totalBudget - totalSubmitted;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            รายงานสรุปงบประมาณและการส่งสรุปการเงิน (ข้อ 9)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            เปรียบเทียบจำนวนเงินโครงการ จำนวนเงินที่ส่งการเงิน ส่วนต่างคงเหลือ และวันที่การเงินลงรับ
          </p>
        </div>
        <div className="text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap">
          เบิกจ่ายรวม {totalBudget > 0 ? ((totalSubmitted / totalBudget) * 100).toFixed(1) : '0.0'}%
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
              <th className="py-3 pl-6 pr-3 whitespace-nowrap">ชื่อโครงการ/แผนงาน</th>
              <th className="py-3 px-3 text-right whitespace-nowrap">จำนวนเงินโครงการ (บาท)</th>
              <th className="py-3 px-3 whitespace-nowrap">9. สถานะส่งสรุปการเงิน</th>
              <th className="py-3 px-3 text-right whitespace-nowrap">9.1 จำนวนเงินที่ส่งการเงิน (บาท)</th>
              <th className="py-3 px-3 text-right whitespace-nowrap">คงเหลือ / ส่วนต่าง (บาท)</th>
              <th className="py-3 px-3 whitespace-nowrap">9.2 การเงินรับ ลงวันที่</th>
              <th className="py-3 pl-3 pr-6 text-right whitespace-nowrap">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {projects.map((project) => {
              const diff = project.budgetAmount - project.submittedFinanceAmount;
              const hasSubmitted = project.submittedFinanceAmount > 0;
              return (
                <tr
                  key={project.id}
                  onClick={() => onSelectProject(project)}
                  className="hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <td className="py-3.5 pl-6 pr-3 max-w-sm">
                    <div className="font-medium text-slate-900 line-clamp-1">
                      {project.projectName}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 flex items-center gap-1.5 truncate">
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
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                    {formatCurrencyTHB(project.budgetAmount)}
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <StepStatusBadge status={project.step11_financialSummary.status} />
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                    {hasSubmitted ? formatCurrencyTHB(project.submittedFinanceAmount) : '-'}
                  </td>
                  <td
                    className={`py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                      !hasSubmitted
                        ? 'text-slate-400'
                        : diff < 0
                          ? 'text-rose-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {hasSubmitted ? formatCurrencyTHB(diff) : '-'}
                  </td>
                  <td className="py-3.5 px-3 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                    {formatThaiDate(project.financeReceivedDate)}
                  </td>
                  <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectProject(project);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
                    >
                      <span>อัปเดต</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900">
              <td className="py-3.5 pl-6 pr-3">รวมทั้งหมด ({projects.length} รายการ)</td>
              <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                {formatCurrencyTHB(totalBudget)}
              </td>
              <td className="py-3.5 px-3" />
              <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                {formatCurrencyTHB(totalSubmitted)}
              </td>
              <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-emerald-700">
                {formatCurrencyTHB(totalRemaining)}
              </td>
              <td colSpan={2} className="py-3.5 pl-3 pr-6" />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
