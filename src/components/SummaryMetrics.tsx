import { formatCurrencyTHB, type ProjectRecord } from '../types/project';

interface SummaryMetricsProps {
  projects: ProjectRecord[];
}

export function SummaryMetrics({ projects }: SummaryMetricsProps) {
  const totalCount = projects.length;
  const inProgressCount = projects.filter(
    (p) => p.overallStatus === 'in_progress' || p.overallStatus === 'returned'
  ).length;
  const returnedCount = projects.filter((p) => p.overallStatus === 'returned').length;
  const completedCount = projects.filter(
    (p) => p.overallStatus === 'completed' || p.overallStatus === 'archived'
  ).length;

  const totalBudget = projects.reduce((sum, p) => sum + (p.budgetAmount || 0), 0);
  const totalSubmitted = projects.reduce((sum, p) => sum + (p.submittedFinanceAmount || 0), 0);
  const financeReceivedCount = projects.filter((p) => Boolean(p.financeReceivedDate)).length;

  return (
    <section
      aria-label="สรุปภาพรวมแผนงานและงบประมาณ"
      className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
    >
      <div className="p-5">
        <p className="text-xs font-medium text-slate-500">แผนงาน/โครงการทั้งหมด</p>
        <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
          {totalCount}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          รายการที่ติดตามในระบบ
        </p>
      </div>

      <div className="p-5">
        <p className="text-xs font-medium text-slate-500">อยู่ระหว่างดำเนินการ</p>
        <p className="mt-2 text-2xl font-semibold text-amber-700 font-mono tabular-nums">
          {inProgressCount}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          ขั้นตอน 1–8 {returnedCount > 0 ? `· ส่งกลับแก้ไข ${returnedCount} รายการ` : '· ปกติทุกรายการ'}
        </p>
      </div>

      <div className="p-5">
        <p className="text-xs font-medium text-slate-500">ส่งสรุปการเงินแล้ว (ข้อ 9)</p>
        <p className="mt-2 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
          {completedCount}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          การเงินลงวันที่รับแล้ว {financeReceivedCount} รายการ
        </p>
      </div>

      <div className="p-5">
        <p className="text-xs font-medium text-slate-500">งบโครงการรวม / ส่งการเงินแล้ว</p>
        <p className="mt-2 text-xl font-semibold text-slate-900 font-mono tabular-nums truncate">
          {formatCurrencyTHB(totalBudget)} <span className="text-xs font-normal text-slate-500">บ.</span>
        </p>
        <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums truncate">
          ส่งการเงินแล้ว {formatCurrencyTHB(totalSubmitted)} บ.
        </p>
      </div>
    </section>
  );
}
