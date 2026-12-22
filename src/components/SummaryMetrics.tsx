import { formatCurrencyTHB, type ProjectRecord } from '../types/project';

interface SummaryMetricsProps {
  projects: ProjectRecord[];
  pastelTheme?: boolean;
}

export function SummaryMetrics({ projects, pastelTheme = false }: SummaryMetricsProps) {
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
      className={`rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x overflow-hidden border ${
        pastelTheme
          ? 'bg-white/95 border-violet-200/80 divide-violet-200/60'
          : 'bg-white border-slate-200 divide-slate-200'
      }`}
    >
      <div className={`p-5 ${pastelTheme ? 'bg-violet-50/55' : ''}`}>
        <p className={`text-xs font-medium ${pastelTheme ? 'text-violet-800/80' : 'text-slate-500'}`}>
          แผนงาน/โครงการทั้งหมด
        </p>
        <p
          className={`mt-2 text-2xl font-semibold font-mono tabular-nums ${
            pastelTheme ? 'text-violet-950' : 'text-slate-900'
          }`}
        >
          {totalCount}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          รายการที่ติดตามในระบบ
        </p>
      </div>

      <div className={`p-5 ${pastelTheme ? 'bg-amber-50/55' : ''}`}>
        <p className={`text-xs font-medium ${pastelTheme ? 'text-amber-900/75' : 'text-slate-500'}`}>
          อยู่ระหว่างดำเนินการ
        </p>
        <p className="mt-2 text-2xl font-semibold text-amber-700 font-mono tabular-nums">
          {inProgressCount}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          ขั้นตอน 1–8 {returnedCount > 0 ? `· ส่งกลับแก้ไข ${returnedCount} รายการ` : '· ปกติทุกรายการ'}
        </p>
      </div>

      <div className={`p-5 ${pastelTheme ? 'bg-emerald-50/55' : ''}`}>
        <p className={`text-xs font-medium ${pastelTheme ? 'text-emerald-900/75' : 'text-slate-500'}`}>
          ส่งสรุปการเงินแล้ว (ข้อ 9)
        </p>
        <p className="mt-2 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
          {completedCount}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          การเงินลงวันที่รับแล้ว {financeReceivedCount} รายการ
        </p>
      </div>

      <div className={`p-5 ${pastelTheme ? 'bg-sky-50/60' : ''}`}>
        <p className={`text-xs font-medium ${pastelTheme ? 'text-sky-900/80' : 'text-slate-500'}`}>
          งบโครงการรวม / ส่งการเงินแล้ว
        </p>
        <p
          className={`mt-2 text-xl font-semibold font-mono tabular-nums truncate ${
            pastelTheme ? 'text-sky-950' : 'text-slate-900'
          }`}
        >
          {formatCurrencyTHB(totalBudget)} <span className="text-xs font-normal text-slate-500">บ.</span>
        </p>
        <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums truncate">
          ส่งการเงินแล้ว {formatCurrencyTHB(totalSubmitted)} บ.
        </p>
      </div>
    </section>
  );
}
