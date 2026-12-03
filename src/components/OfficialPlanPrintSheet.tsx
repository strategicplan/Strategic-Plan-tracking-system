import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  BUDGET_DETAIL_OPTIONS,
  BUDGET_SOURCE_OPTIONS,
  createDefaultPlanDetails,
  GOAL_OPTIONS,
  HR_DEV_CATEGORIES,
  STRATEGY_OPTIONS,
  type PlanDetails,
  type PlanItemMap,
} from '../data/planTemplates';
import { BudgetDetailMultiSelect } from './BudgetDetailMultiSelect';
import {
  formatCurrencyTHB,
  formatThaiMonthYear,
  formatThaiSlashDate,
  parseThaiMonthYearToIso,
  parseThaiSlashDateToIso,
  type ProjectRecord,
} from '../types/project';

interface OfficialPlanPrintSheetProps {
  project: ProjectRecord;
  isLast?: boolean;
  onUpdateItemDuration?: (itemIndex: number, nextDuration: string) => void;
  onUpdateItemBudget?: (
    itemIndex: number,
    patch: { budgetSource?: string; budgetDetail?: string }
  ) => void;
  onUpdateHeaderStrategy?: (nextStrategy: string) => void;
  onUpdateHeaderGoal?: (nextGoal: string) => void;
}

function strVal(v: unknown): string {
  if (v === undefined || v === null) return '';
  return String(v);
}

function numVal(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function getEffectiveDetails(project: ProjectRecord): PlanDetails {
  if (project.planDetails && Array.isArray(project.planDetails.items)) {
    return project.planDetails;
  }
  return createDefaultPlanDetails(project.planType, project.fiscalYear || '2568');
}

export function OfficialPlanPrintSheet({
  project,
  isLast = true,
  onUpdateItemDuration,
  onUpdateItemBudget,
  onUpdateHeaderStrategy,
  onUpdateHeaderGoal,
}: OfficialPlanPrintSheetProps) {
  const details = getEffectiveDetails(project);

  return (
    <div
      className={`font-form text-[16pt] leading-[1.2] bg-white text-black p-4 print:p-0 ${
        !isLast ? 'mb-8 pb-8 border-b-2 border-dashed border-slate-300 print:mb-0 print:pb-0 print:border-0 break-after-page' : ''
      }`}
    >
      {project.planType === 'plan1_action' && (
        <Plan1Sheet
          project={project}
          details={details}
          onUpdateItemDuration={onUpdateItemDuration}
          onUpdateItemBudget={onUpdateItemBudget}
          onUpdateHeaderStrategy={onUpdateHeaderStrategy}
          onUpdateHeaderGoal={onUpdateHeaderGoal}
        />
      )}
      {(project.planType === 'plan2_office_equip' ||
        project.planType === 'plan3_office_equip_2') && (
        <Plan2Or3Sheet project={project} details={details} />
      )}
      {(project.planType === 'plan4_construction' ||
        project.planType === 'plan5_medical_equip') && (
        <Plan4Or5Sheet project={project} details={details} />
      )}
      {project.planType === 'plan6_computer_equip' && (
        <Plan6Sheet project={project} details={details} />
      )}
      {project.planType === 'plan7_hr_dev' && (
        <Plan7Sheet project={project} details={details} />
      )}
    </div>
  );
}

type DurationFormatMode = 'dmy' | 'my';

function detectDurationMode(value: string): DurationFormatMode {
  const trimmed = value.trim();
  if (/^\d{1,2}\/\d{4}$/.test(trimmed)) {
    return 'my';
  }
  return 'dmy';
}

function Plan1DurationCell({
  value,
  onChange,
}: {
  value: string;
  onChange: (nextValue: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<DurationFormatMode>(() => detectDurationMode(value));
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleModeChange = (nextMode: DurationFormatMode) => {
    setMode(nextMode);
    if (nextMode === 'my') {
      const isoMonth = parseThaiMonthYearToIso(value);
      if (isoMonth && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(value.trim())) {
        onChange(formatThaiMonthYear(isoMonth));
      }
    }
  };

  return (
    <>
      <div className="hidden print:block">
        {value || 'วันที่.../เดือน/\nพ.ศ.'}
      </div>
      <div ref={containerRef} className="relative print:hidden">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          className="w-full flex items-center justify-between gap-1 px-1.5 py-1 text-left bg-white border border-slate-300 rounded hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
        >
          <span className={`truncate ${value ? 'text-black font-medium' : 'text-slate-500'}`}>
            {value || 'เลือกวันที่/เดือน/ปี'}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
        </button>

        {isOpen && (
          <div
            role="dialog"
            aria-label="เลือกรูปแบบและวันที่"
            className="absolute left-0 top-full mt-1 z-50 w-64 bg-white border border-slate-300 rounded-lg shadow-lg p-3 font-sans text-xs text-slate-900 space-y-2.5"
          >
            <div className="font-semibold text-slate-800">เลือกรูปแบบระยะเวลา</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleModeChange('dmy')}
                className={`px-2 py-1.5 rounded border text-center font-medium transition-colors ${
                  mode === 'dmy'
                    ? 'bg-blue-50 border-blue-600 text-blue-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                1. วัน/เดือน/ปี พ.ศ.
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('my')}
                className={`px-2 py-1.5 rounded border text-center font-medium transition-colors ${
                  mode === 'my'
                    ? 'bg-blue-50 border-blue-600 text-blue-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                2. เดือน/ปี พ.ศ.
              </button>
            </div>

            <div>
              <label className="block text-slate-600 mb-1">
                {mode === 'dmy' ? 'เลือก วัน/เดือน/ปี พ.ศ.' : 'เลือก เดือน/ปี พ.ศ.'}
              </label>
              {mode === 'dmy' ? (
                <input
                  type="date"
                  value={parseThaiSlashDateToIso(value)}
                  onChange={(e) => {
                    const iso = e.target.value;
                    onChange(iso ? formatThaiSlashDate(iso) : '');
                    if (iso) setIsOpen(false);
                  }}
                  className="w-full px-2 py-1.5 text-xs font-sans text-slate-900 bg-slate-50 border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white cursor-pointer"
                />
              ) : (
                <input
                  type="month"
                  value={parseThaiMonthYearToIso(value)}
                  onChange={(e) => {
                    const ym = e.target.value;
                    onChange(ym ? formatThaiMonthYear(ym) : '');
                    if (ym) setIsOpen(false);
                  }}
                  className="w-full px-2 py-1.5 text-xs font-sans text-slate-900 bg-slate-50 border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white cursor-pointer"
                />
              )}
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-slate-100">
              {value ? (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setIsOpen(false);
                  }}
                  className="text-rose-600 hover:text-rose-800 font-medium"
                >
                  ล้างค่า
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-2 py-1 text-slate-600 hover:text-slate-900 font-medium"
              >
                ปิด
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Plan1Sheet({
  project,
  details,
  onUpdateItemDuration,
  onUpdateItemBudget,
  onUpdateHeaderStrategy,
  onUpdateHeaderGoal,
}: {
  project: ProjectRecord;
  details: PlanDetails;
  onUpdateItemDuration?: (itemIndex: number, nextDuration: string) => void;
  onUpdateItemBudget?: (
    itemIndex: number,
    patch: { budgetSource?: string; budgetDetail?: string }
  ) => void;
  onUpdateHeaderStrategy?: (nextStrategy: string) => void;
  onUpdateHeaderGoal?: (nextGoal: string) => void;
}) {
  const unitLabel = project.responsibleUnit || '............................';
  const yearLabel = details.header.budgetYear || project.fiscalYear || '2568-2569 (15 เดือน)';
  const items = details.items.length > 0 ? details.items : [{} as PlanItemMap];
  const rowCount = Math.max(items.length, 3);
  const currentStrategy = details.header.strategy;
  const hasCustomStrategy =
    Boolean(currentStrategy) &&
    !STRATEGY_OPTIONS.includes(currentStrategy as (typeof STRATEGY_OPTIONS)[number]);
  const currentGoal = details.header.goal;
  const hasCustomGoal =
    Boolean(currentGoal) &&
    !GOAL_OPTIONS.includes(currentGoal as (typeof GOAL_OPTIONS)[number]);

  return (
    <div className="space-y-2 leading-[1.2]">
      <div className="text-center font-bold">
        แผนปฏิบัติการกลุ่มงาน {unitLabel} ประจำปีงบประมาณ พ.ศ. {yearLabel}
      </div>

      <table className="w-full border-collapse border border-black table-fixed">
        <thead>
          <tr className="font-bold text-center bg-white">
            <th className="border border-black p-1.5 w-[10%]">แผนงาน/โครงการ/กิจกรรม</th>
            <th className="border border-black p-1.5 w-[12%] print:w-[13%]">หลักการและเหตุผล</th>
            <th className="border border-black p-1.5 w-[10%] print:w-[11%]">วัตถุประสงค์</th>
            <th className="border border-black p-1.5 w-[7%]">พื้นที่เป้าหมาย</th>
            <th className="border border-black p-1.5 w-[8%]">กลุ่มเป้าหมาย</th>
            <th className="border border-black p-1.5 w-[11%] print:w-[8%]">ระยะเวลาดำเนินการ</th>
            <th className="border border-black p-1.5 w-[12%]">งบประมาณ (บาท)/ แหล่งงบประมาณ</th>
            <th className="border border-black p-1.5 w-[10%] print:w-[11%]">ผลผลิต/ผลลัพธ์</th>
            <th className="border border-black p-1.5 w-[11%]">การประเมินผล(ตัวชี้วัด/วิธีการประเมินผล)</th>
            <th className="border border-black p-1.5 w-[9%]">ผู้รับผิดชอบ</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-black px-1.5 py-1 font-bold">ยุทธศาสตร์</td>
            <td colSpan={9} className="border border-black px-2 py-1">
              {onUpdateHeaderStrategy ? (
                <>
                  <div className="hidden print:block">{currentStrategy}</div>
                  <select
                    aria-label="เลือกยุทธศาสตร์"
                    value={currentStrategy}
                    onChange={(e) => onUpdateHeaderStrategy(e.target.value)}
                    className="print:hidden w-full font-form text-[16pt] leading-[1.2] text-black bg-white border border-slate-300 rounded px-2 py-0.5 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
                  >
                    <option value="">-- เลือกยุทธศาสตร์ --</option>
                    {hasCustomStrategy && (
                      <option value={currentStrategy}>{currentStrategy}</option>
                    )}
                    {STRATEGY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                currentStrategy
              )}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-1.5 py-1 font-bold">เป้าประสงค์</td>
            <td colSpan={9} className="border border-black px-2 py-1">
              {onUpdateHeaderGoal ? (
                <>
                  <div className="hidden print:block">{currentGoal}</div>
                  <select
                    aria-label="เลือกเป้าประสงค์"
                    value={currentGoal}
                    onChange={(e) => onUpdateHeaderGoal(e.target.value)}
                    className="print:hidden w-full font-form text-[16pt] leading-[1.2] text-black bg-white border border-slate-300 rounded px-2 py-0.5 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
                  >
                    <option value="">-- เลือกเป้าประสงค์ --</option>
                    {hasCustomGoal && (
                      <option value={currentGoal}>{currentGoal}</option>
                    )}
                    {GOAL_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                currentGoal
              )}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-1.5 py-1 font-bold">แผนงาน</td>
            <td colSpan={9} className="border border-black px-2 py-1">
              {details.header.planTitle}
            </td>
          </tr>
          <tr className="bg-yellow-300">
            <td className="border border-black px-1.5 py-1 font-bold">โครงการ</td>
            <td colSpan={9} className="border border-black px-2 py-1 font-bold">
              {details.header.projectTitle || project.projectName}
            </td>
          </tr>

          {Array.from({ length: rowCount }).map((_, idx) => {
            const item = items[idx] ?? {};
            const budgetSource = strVal(item.budgetSource);
            const budgetDetail = strVal(item.budgetDetail);
            const budgetAmount = numVal(item.budgetAmount);
            const hasBudget = budgetAmount > 0 || Boolean(budgetSource) || Boolean(budgetDetail);
            const hasCustomBudgetSource =
              Boolean(budgetSource) &&
              !BUDGET_SOURCE_OPTIONS.includes(
                budgetSource as (typeof BUDGET_SOURCE_OPTIONS)[number]
              );
            const hasCustomBudgetDetail =
              Boolean(budgetDetail) &&
              !BUDGET_DETAIL_OPTIONS.includes(
                budgetDetail as (typeof BUDGET_DETAIL_OPTIONS)[number]
              );

            const budgetPrintBlock = hasBudget ? (
              <>
                <div>งบประมาณจาก {budgetSource || '...........'}</div>
                <div className="whitespace-pre-line">
                  {budgetDetail ? (
                    <>
                      <div>รายละเอียดดังนี้</div>
                      <div className="pl-1">{budgetDetail}</div>
                    </>
                  ) : (
                    'รายละเอียดดังนี้ ...........'
                  )}
                </div>
                {budgetAmount > 0 && (
                  <div className="mt-1 font-mono tabular-nums font-semibold">
                    จำนวน {formatCurrencyTHB(budgetAmount)} บาท
                  </div>
                )}
              </>
            ) : (
              'งบประมาณจาก...........\nรายละเอียดดังนี้\n1.\n2.\n3.'
            );

            return (
              <tr key={idx} className="align-top">
                <td className="border border-black p-1.5">
                  <div className="font-bold underline">กิจกรรมที่ {idx + 1}</div>
                  {strVal(item.activityName) && (
                    <div className="mt-1 whitespace-pre-line">{strVal(item.activityName)}</div>
                  )}
                </td>
                <td className="border border-black p-1.5 whitespace-pre-line">
                  {strVal(item.rationale)}
                </td>
                <td className="border border-black p-1.5 whitespace-pre-line">
                  {strVal(item.objectives) || '1.\n2.\n3.'}
                </td>
                <td className="border border-black p-1.5 whitespace-pre-line">
                  {strVal(item.targetArea)}
                </td>
                <td className="border border-black p-1.5 whitespace-pre-line">
                  {strVal(item.targetGroup)}
                </td>
                <td className="border border-black p-1.5 whitespace-pre-line">
                  {onUpdateItemDuration ? (
                    <Plan1DurationCell
                      value={strVal(item.duration)}
                      onChange={(nextDuration) => onUpdateItemDuration(idx, nextDuration)}
                    />
                  ) : (
                    strVal(item.duration) || 'วันที่.../เดือน/\nพ.ศ.'
                  )}
                </td>
                <td className="border border-black p-1.5 whitespace-pre-line">
                  {onUpdateItemBudget ? (
                    <>
                      <div className="hidden print:block">{budgetPrintBlock}</div>
                      <div className="print:hidden space-y-2">
                        <div>
                          <label className="block font-semibold text-black mb-0.5">
                            งบประมาณจาก
                          </label>
                          <select
                            aria-label="งบประมาณจาก"
                            value={budgetSource}
                            onChange={(e) =>
                              onUpdateItemBudget(idx, { budgetSource: e.target.value })
                            }
                            className="w-full font-sans text-xs text-slate-900 bg-white border border-slate-300 rounded px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
                          >
                            <option value="">-- เลือกแหล่งงบประมาณ --</option>
                            {hasCustomBudgetSource && (
                              <option value={budgetSource}>{budgetSource}</option>
                            )}
                            {BUDGET_SOURCE_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block font-semibold text-black mb-0.5">
                            รายละเอียดดังนี้
                          </label>
                          <BudgetDetailMultiSelect
                            value={budgetDetail}
                            onChange={(nextDetail) =>
                              onUpdateItemBudget(idx, { budgetDetail: nextDetail })
                            }
                            selectClassName="w-full font-sans text-xs text-slate-900 bg-white border border-slate-300 rounded px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
                            compact
                          />
                        </div>

                        {budgetAmount > 0 && (
                          <div className="font-mono tabular-nums font-semibold pt-0.5">
                            จำนวน {formatCurrencyTHB(budgetAmount)} บาท
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    budgetPrintBlock
                  )}
                </td>
                <td className="border border-black p-1.5 whitespace-pre-line">
                  <div className="underline">ผลผลิต</div>
                  <div>{strVal(item.outputs) || '1.\n2.'}</div>
                  <div className="underline mt-1">ผลลัพธ์</div>
                  <div>{strVal(item.outcomes) || '1.\n2.'}</div>
                </td>
                <td className="border border-black p-1.5 whitespace-pre-line">
                  <div>KPI ตัวชี้วัด</div>
                  <div>{strVal(item.kpi) || '1.\n2.'}</div>
                  <div className="mt-1">วิธีการประเมินผล</div>
                  <div>{strVal(item.evalMethod) || '1.\n2.'}</div>
                </td>
                <td className="border border-black p-1.5 whitespace-pre-line">
                  {strVal(item.responsiblePerson) || 'ชื่อ.../ตำแหน่ง...'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Plan2Or3Sheet({ project, details }: { project: ProjectRecord; details: PlanDetails }) {
  const yearLabel = details.header.budgetYear || project.fiscalYear || '๒๕๖๘';
  const rowCount = Math.max(details.items.length, 8);
  const totalSum = details.items.reduce(
    (acc, it) => acc + (numVal(it.totalAmount) || numVal(it.quantity) * numVal(it.unitPrice)),
    0
  );

  return (
    <div className="space-y-2 leading-[1.2]">
      <div className="text-center font-bold">
        แผนคำขอรายการครุภัณฑ์สำนักงาน ปีงบประมาณ {yearLabel} โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช
      </div>
      <div className="font-semibold">
        หน่วยงาน {project.responsibleUnit || '................................'}
      </div>

      <table className="w-full border-collapse border border-black">
        <thead>
          <tr className="font-bold text-center">
            <th className="border border-black px-2 py-1.5 w-12">ลำดับ</th>
            <th className="border border-black px-2 py-1.5">รายการ</th>
            <th className="border border-black px-2 py-1.5 w-20">หน่วยนับ</th>
            <th className="border border-black px-2 py-1.5 w-24">จำนวนที่ตั้งขอ</th>
            <th className="border border-black px-2 py-1.5 w-28">ราคาต่อหน่วย (บาท)</th>
            <th className="border border-black px-2 py-1.5 w-28">รวมเงิน (บาท)</th>
            <th className="border border-black px-2 py-1.5 w-64">คำชี้แจงและเหตุผล</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rowCount }).map((_, idx) => {
            const item = details.items[idx];
            const qty = item ? numVal(item.quantity) : 0;
            const price = item ? numVal(item.unitPrice) : 0;
            const total = item ? numVal(item.totalAmount) || qty * price : 0;
            return (
              <tr key={idx} className="h-7">
                <td className="border border-black px-2 py-1 text-center font-mono">
                  {item ? idx + 1 : ''}
                </td>
                <td className="border border-black px-2 py-1">{item ? strVal(item.itemName) : ''}</td>
                <td className="border border-black px-2 py-1 text-center">
                  {item ? strVal(item.unit) : ''}
                </td>
                <td className="border border-black px-2 py-1 text-right font-mono tabular-nums">
                  {item ? qty : ''}
                </td>
                <td className="border border-black px-2 py-1 text-right font-mono tabular-nums">
                  {item ? formatCurrencyTHB(price) : ''}
                </td>
                <td className="border border-black px-2 py-1 text-right font-mono tabular-nums">
                  {item ? formatCurrencyTHB(total) : ''}
                </td>
                <td className="border border-black px-2 py-1">{item ? strVal(item.reason) : ''}</td>
              </tr>
            );
          })}
          <tr className="bg-slate-50 font-bold">
            <td colSpan={5} className="border border-black px-2 py-1.5 text-right">
              รวมทั้งสิ้น
            </td>
            <td className="border border-black px-2 py-1.5 text-right font-mono tabular-nums">
              {formatCurrencyTHB(totalSum)}
            </td>
            <td className="border border-black px-2 py-1.5" />
          </tr>
        </tbody>
      </table>

      <div className="font-semibold pt-1">
        หมายเหตุ (*) หากมีข้อสงสัย ติดต่อ งานพัสดุ เบอร์ 1046
      </div>
    </div>
  );
}

function Plan4Or5Sheet({ project, details }: { project: ProjectRecord; details: PlanDetails }) {
  const isMedical = project.planType === 'plan5_medical_equip';
  const yearLabel = details.header.budgetYear || project.fiscalYear || '๒๕๖๘';
  const rowCount = Math.max(details.items.length, 8);

  return (
    <div className="space-y-2 leading-[1.18]">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 text-center font-bold">
          {isMedical
            ? `แผนคำขอรายการครุภัณฑ์การแพทย์ ปีงบประมาณ ${yearLabel} โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช`
            : `แผนคำขอรายการสิ่งก่อสร้าง ปีงบประมาณ ${yearLabel} โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช`}
        </div>
        {isMedical && (
          <div className="border-2 border-red-600 text-red-600 font-bold px-3 py-0.5 shrink-0">
            ME-001
          </div>
        )}
      </div>

      <div className="font-semibold">
        หน่วยงาน {project.responsibleUnit || '………………………….'}
      </div>

      <table className="w-full border-collapse border border-black">
        <thead>
          <tr className="font-bold text-center">
            <th rowSpan={2} className="border border-black px-1 py-1">ปี งปม.</th>
            <th rowSpan={2} className="border border-black px-1 py-1">ลำดับ</th>
            <th rowSpan={2} className="border border-black px-1.5 py-1 min-w-[140px]">
              {isMedical ? 'รายการครุภัณฑ์ (เรียงลำดับความสำคัญ)' : 'รายการ'}
            </th>
            <th colSpan={2} className="border border-black px-1 py-1">อยู่ในบัญชี กบรส.</th>
            <th rowSpan={2} className="border border-black px-1 py-1">
              รหัสครุภัณฑ์<br />(กรณีอยู่ในบัญชี กบรส.)
            </th>
            <th rowSpan={2} className="border border-black px-1 py-1">จำนวน</th>
            <th rowSpan={2} className="border border-black px-1 py-1">
              ราคาต่อหน่วย<br />(ตามบัญชี กบรส.)
            </th>
            <th rowSpan={2} className="border border-black px-1 py-1">รวมเงิน<br />(บาท)</th>
            <th rowSpan={2} className="border border-black px-1 py-1">ซื้อใหม่</th>
            <th colSpan={3} className="border border-black px-1 py-1">กรณีทดแทนของเดิม</th>
            <th colSpan={3} className="border border-black px-1 py-1">สภาพของครุภัณฑ์</th>
            <th rowSpan={2} className="border border-black px-1.5 py-1 min-w-[140px]">
              เหตุผลและความจำเป็นในการจัดหา
            </th>
          </tr>
          <tr className="font-bold text-center">
            <th className="border border-black px-1 py-1">มี</th>
            <th className="border border-black px-1 py-1">ไม่มี</th>
            <th className="border border-black px-1 py-1">จำนวนที่มีอยู่เดิม</th>
            <th className="border border-black px-1 py-1">ปีที่ซื้อ</th>
            <th className="border border-black px-1 py-1">เลขครุภัณฑ์</th>
            <th className="border border-black px-1 py-1">ดี</th>
            <th className="border border-black px-1 py-1">พอใช้</th>
            <th className="border border-black px-1 py-1">ชำรุด</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rowCount }).map((_, idx) => {
            const item = details.items[idx];
            const qty = item ? numVal(item.quantity) : 0;
            const price = item ? numVal(item.unitPrice) : 0;
            const total = item ? numVal(item.totalAmount) || qty * price : 0;
            const inGbrs = item ? strVal(item.inGbrs) : '';
            const cond = item ? strVal(item.condition) : '';

            return (
              <tr key={idx} className="h-6">
                <td className="border border-black px-1 py-1 text-center font-mono text-red-600">
                  {item ? strVal(item.budgetYear) || yearLabel : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-mono">{idx + 1}</td>
                <td className="border border-black px-1.5 py-1">{item ? strVal(item.itemName) : ''}</td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {inGbrs === 'มี' ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {inGbrs === 'ไม่มี' ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-mono">
                  {item ? strVal(item.assetCode) : ''}
                </td>
                <td className="border border-black px-1 py-1 text-right font-mono tabular-nums">
                  {item ? qty : ''}
                </td>
                <td className="border border-black px-1 py-1 text-right font-mono tabular-nums">
                  {item ? formatCurrencyTHB(price) : ''}
                </td>
                <td className="border border-black px-1 py-1 text-right font-mono tabular-nums">
                  {item ? formatCurrencyTHB(total) : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {item?.isNewPurchase ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-mono">
                  {item ? strVal(item.existingCount) : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-mono">
                  {item ? strVal(item.purchaseYear) : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-mono">
                  {item ? strVal(item.existingAssetNo) : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {cond === 'ดี' ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {cond === 'พอใช้' ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {cond === 'ชำรุด' ? '✓' : ''}
                </td>
                <td className="border border-black px-1.5 py-1">{item ? strVal(item.reason) : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="font-semibold pt-1">
        {isMedical
          ? 'หมายเหตุ (*) หากมีข้อสงสัย ติดต่อ งาน ศูนย์เครื่องมือแพทย์ เบอร์ 1059'
          : 'หมายเหตุ (*) หากมีข้อสงสัย ติดต่อ งานพัสดุ เบอร์ 1046'}
      </div>
    </div>
  );
}

function Plan6Sheet({ project, details }: { project: ProjectRecord; details: PlanDetails }) {
  const yearLabel = details.header.budgetYear || project.fiscalYear || '๒๕๖๘';
  const rowCount = Math.max(details.items.length, 8);

  return (
    <div className="space-y-2 leading-[1.15]">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 text-center font-bold">
          แผนคำขอรายการครุภัณฑ์ คอมพิวเตอร์ ปีงบประมาณ {yearLabel} โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช
        </div>
        <div className="border-2 border-red-600 text-red-600 font-bold px-3 py-0.5 shrink-0">
          COM-001
        </div>
      </div>

      <div className="font-semibold">
        หน่วยงาน {project.responsibleUnit || '………………………….'} (*)
      </div>

      <table className="w-full border-collapse border border-black">
        <thead>
          <tr className="font-bold text-center">
            <th rowSpan={3} className="border border-black px-1 py-1">ปี งปม.</th>
            <th rowSpan={3} className="border border-black px-1 py-1">ลำดับ</th>
            <th rowSpan={3} className="border border-black px-1 py-1 min-w-[120px]">
              รายการครุภัณฑ์<br />(เรียงลำดับความสำคัญ) (*)
            </th>
            <th colSpan={5} className="border border-black px-1 py-1">
              สำรวจความคุ้มค่าของความต้องการใช้อุปกรณ์ดังกล่าว
            </th>
            <th colSpan={2} className="border border-black px-1 py-1">กรณีจัดซื้อจัดหาใหม่</th>
            <th colSpan={6} className="border border-black px-1 py-1">กรณีทดแทนของเดิม</th>
            <th colSpan={4} className="border border-black px-1 py-1">
              ช่วงเวลาที่ความต้องการใช้งาน (*) (✓)
            </th>
            <th rowSpan={3} className="border border-black px-1 py-1 min-w-[110px]">
              เหตุผลและความจำเป็นในการจัดหา (*)
            </th>
          </tr>
          <tr className="font-bold text-center">
            <th rowSpan={2} className="border border-black px-1 py-1">
              จำนวนผู้ใช้งาน<br />(คน) (*)
            </th>
            <th rowSpan={2} className="border border-black px-1 py-1">
              จำนวนอุปกรณ์<br />ที่มีอยู่เดิม (*)
            </th>
            <th colSpan={3} className="border border-black px-1 py-1">
              ปริมาณการใช้งานอุปกรณ์ที่ต้องการ (*) (✓)
            </th>
            <th rowSpan={2} className="border border-black px-1 py-1">จำนวนขอใหม่ (*)</th>
            <th rowSpan={2} className="border border-black px-1 py-1">ราคาต่อหน่วย (*)</th>
            <th rowSpan={2} className="border border-black px-1 py-1">จำนวนขอทดแทน (*)</th>
            <th rowSpan={2} className="border border-black px-1 py-1">ปีที่ซื้อ (*)</th>
            <th rowSpan={2} className="border border-black px-1 py-1">เลขครุภัณฑ์ (*)</th>
            <th colSpan={3} className="border border-black px-1 py-1">สภาพของครุภัณฑ์ (✓)</th>
            <th rowSpan={2} className="border border-black px-1 py-1">ไตรมาสที่ 1<br />(ต.ค.-ธ.ค.)</th>
            <th rowSpan={2} className="border border-black px-1 py-1">ไตรมาสที่ 2<br />(ม.ค.-มี.ค.)</th>
            <th rowSpan={2} className="border border-black px-1 py-1">ไตรมาสที่ 3<br />(เม.ย.-มิ.ย.)</th>
            <th rowSpan={2} className="border border-black px-1 py-1">ไตรมาสที่ 4<br />(ก.ค.-ก.ย.)</th>
          </tr>
          <tr className="font-bold text-center">
            <th className="border border-black px-1 py-1">ในเวลาราชการ</th>
            <th className="border border-black px-1 py-1">นอกเวลาราชการ</th>
            <th className="border border-black px-1 py-1">ตลอด 24 ชม.</th>
            <th className="border border-black px-1 py-1">ดี</th>
            <th className="border border-black px-1 py-1">พอใช้</th>
            <th className="border border-black px-1 py-1">ชำรุด</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rowCount }).map((_, idx) => {
            const item = details.items[idx];
            const usage = item ? strVal(item.usagePeriod) : '';
            const cond = item ? strVal(item.condition) : '';
            return (
              <tr key={idx} className="h-6">
                <td className="border border-black px-1 py-1 text-center font-mono text-red-600">
                  {item ? strVal(item.budgetYear) || yearLabel : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-mono">{idx + 1}</td>
                <td className="border border-black px-1 py-1">{item ? strVal(item.itemName) : ''}</td>
                <td className="border border-black px-1 py-1 text-center font-mono">
                  {item ? numVal(item.userCount) : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-mono">
                  {item ? numVal(item.existingDeviceCount) : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {usage === 'ในเวลาราชการ' ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {usage === 'นอกเวลาราชการ' ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {usage === 'ตลอด 24 ชั่วโมง' ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-mono">
                  {item ? numVal(item.newQuantity) : ''}
                </td>
                <td className="border border-black px-1 py-1 text-right font-mono tabular-nums">
                  {item ? formatCurrencyTHB(numVal(item.unitPrice)) : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-mono">
                  {item ? numVal(item.replaceQuantity) : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-mono">
                  {item ? strVal(item.purchaseYear) : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-mono">
                  {item ? strVal(item.existingAssetNo) : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {cond === 'ดี' ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {cond === 'พอใช้' ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {cond === 'ชำรุด' ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {item?.quarter1 ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {item?.quarter2 ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {item?.quarter3 ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1 text-center font-bold">
                  {item?.quarter4 ? '✓' : ''}
                </td>
                <td className="border border-black px-1 py-1">{item ? strVal(item.reason) : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="font-semibold pt-1">
        หมายเหตุ (*) หมายถึง ต้องป้อนข้อมูลให้ครบถ้วนประกอบการพิจารณา หากมีผู้สงสัยติดต่อศูนย์คอมพิวเตอร์ เบอร์ 1037
      </div>
    </div>
  );
}

function Plan7Sheet({ project, details }: { project: ProjectRecord; details: PlanDetails }) {
  const yearLabel = details.header.budgetYear || project.fiscalYear || '2568';
  const totalBudget = details.items.reduce((sum, it) => sum + numVal(it.budgetAmount), 0);

  return (
    <div className="space-y-2 leading-[1.18]">
      <div className="text-center font-bold">
        แผนพัฒนาศักยภาพบุคลากร ระดับหน่วยงาน โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช ประจำปีงบประมาณ {yearLabel}
      </div>
      <div className="font-semibold">
        หน่วยงาน {project.responsibleUnit || '…………………………………………'}
      </div>

      <table className="w-full border-collapse border border-black">
        <thead>
          <tr className="font-bold text-center">
            <th rowSpan={2} className="border border-black px-1.5 py-1 w-10">ลำดับ</th>
            <th rowSpan={2} className="border border-black px-1.5 py-1 min-w-[160px]">
              หลักสูตร/เรื่อง/กิจกรรมที่ต้องพัฒนา
            </th>
            <th rowSpan={2} className="border border-black px-1.5 py-1">ระยะเวลา</th>
            <th rowSpan={2} className="border border-black px-1 py-1">จำนวนคนที่ส่งอบรม</th>
            <th rowSpan={2} className="border border-black px-1.5 py-1 min-w-[120px]">
              รายชื่อผู้อบรม (หากสามารถระบุได้)
            </th>
            <th rowSpan={2} className="border border-black px-1.5 py-1">งบประมาณ</th>
            <th rowSpan={2} className="border border-black px-1.5 py-1">แหล่งงบประมาณ</th>
            <th colSpan={3} className="border border-black px-1 py-1">รูปแบบการอบรม (✓)</th>
            <th colSpan={3} className="border border-black px-1 py-1">เหตุผลการพัฒนา</th>
            <th rowSpan={2} className="border border-black px-1.5 py-1">หมายเหตุ</th>
          </tr>
          <tr className="font-bold text-center">
            <th className="border border-black px-1 py-1">หน่วยงานจัดเอง/เรียนรู้หน้างาน</th>
            <th className="border border-black px-1 py-1">ให้ รพ.จัด</th>
            <th className="border border-black px-1 py-1">หน่วยงานภายนอก รพ.</th>
            <th className="border border-black px-1 py-1">Service Plan</th>
            <th className="border border-black px-1 py-1">แผนยุทธศาสตร์</th>
            <th className="border border-black px-1 py-1">สภาพปัญหาในหน่วยงาน</th>
          </tr>
        </thead>
        <tbody>
          {HR_DEV_CATEGORIES.map((cat) => {
            const matching = details.items.filter((it) => strVal(it.category) === cat);
            const count = Math.max(matching.length, 2);

            return (
              <FragmentGroup
                key={cat}
                category={cat}
                items={matching}
                rowCount={count}
              />
            );
          })}
          <tr className="bg-orange-300 font-bold">
            <td colSpan={4} className="border border-black px-2 py-1" />
            <td className="border border-black px-2 py-1 text-center">รวมค่าใช้จ่าย</td>
            <td className="border border-black px-2 py-1 text-right font-mono tabular-nums">
              {formatCurrencyTHB(totalBudget)}
            </td>
            <td colSpan={8} className="border border-black px-2 py-1" />
          </tr>
        </tbody>
      </table>

      <div className="space-y-0.5 pt-1">
        <div className="font-bold">หมายเหตุ</div>
        <div>
          <strong>หมวด Competency</strong> (สำหรับพัฒนาบุคลากรทุกสายอาชีพ ตามหลักการบริหารแบบใช้สมรรถนะ คือหลักสูตรผู้บริหารต่างๆ เช่น หลักสูตรผู้บริหารระดับต้น, หลักสูตรผู้นำองค์กร)
        </div>
        <div>
          <strong>หมวด Continuing Nurse Education</strong> (พัฒนาศักยภาพของบุคลากรสายงานพยาบาลทั้งในส่วนของการอบรมระยะสั้น และการศึกษาต่อเนื่องตามวิชาชีพโดยใช้ระยะเวลาในการอบรมตั้งแต่ 1 เดือนขึ้นไป)
        </div>
        <div>
          <strong>หมวด Continuing Non Nurse Education</strong> (การพัฒนาศักยภาพของบุคลากรสายงานที่ไม่ใช่สายพยาบาลทุกสายงานทั้งในส่วนของการอบรมระยะสั้น และการศึกษาต่อเนื่องตามวิชาชีพโดยใช้ระยะเวลาในการอบรมตั้งแต่ 1 เดือนขึ้นไป)
        </div>
        <div>
          <strong>หมวดการพัฒนาเฉพาะด้านในหน่วยงาน</strong> (การพัฒนาบุคลากร ในเรื่องที่เกี่ยวข้องกับงานที่รับผิดชอบ)
        </div>
        <div>
          <strong>หมวดด้านคุณภาพ</strong> (การพัฒนาระบบคุณภาพของโรงพยาบาล และการตรวจประเมินคุณภาพทั้งหมด)
        </div>
        <div>
          <strong>หมวดวิจัย</strong> (พัฒนาบุคลากรด้านงานวิจัยและงบสนับสนุนการทำวิจัย การนำเสนอผลงานวิชาการในระดับต่างๆ การเข้าร่วมประชุมวิชาการเกี่ยวกับงานวิจัย)
        </div>
      </div>
    </div>
  );
}

function FragmentGroup({
  category,
  items,
  rowCount,
}: {
  category: string;
  items: PlanItemMap[];
  rowCount: number;
}) {
  return (
    <>
      <tr className="bg-slate-200 font-bold">
        <td colSpan={14} className="border border-black px-2 py-1">
          {category}
        </td>
      </tr>
      {Array.from({ length: rowCount }).map((_, idx) => {
        const item = items[idx];
        return (
          <tr key={`${category}-${idx}`} className="h-6">
            <td className="border border-black px-1 py-1 text-center font-mono">
              {item ? idx + 1 : ''}
            </td>
            <td className="border border-black px-1.5 py-1">
              {item ? strVal(item.courseTitle) : ''}
            </td>
            <td className="border border-black px-1.5 py-1 text-center">
              {item ? strVal(item.duration) : ''}
            </td>
            <td className="border border-black px-1 py-1 text-center font-mono">
              {item ? numVal(item.traineeCount) : ''}
            </td>
            <td className="border border-black px-1.5 py-1">
              {item ? strVal(item.traineeNames) : ''}
            </td>
            <td className="border border-black px-1.5 py-1 text-right font-mono tabular-nums">
              {item ? formatCurrencyTHB(numVal(item.budgetAmount)) : ''}
            </td>
            <td className="border border-black px-1.5 py-1">
              {item ? strVal(item.budgetSource) : ''}
            </td>
            <td className="border border-black px-1 py-1 text-center font-bold">
              {item?.formatSelf ? '✓' : ''}
            </td>
            <td className="border border-black px-1 py-1 text-center font-bold">
              {item?.formatHospital ? '✓' : ''}
            </td>
            <td className="border border-black px-1 py-1 text-center font-bold">
              {item?.formatExternal ? '✓' : ''}
            </td>
            <td className="border border-black px-1 py-1 text-center font-bold">
              {item?.reasonServicePlan ? '✓' : ''}
            </td>
            <td className="border border-black px-1 py-1 text-center font-bold">
              {item?.reasonStrategy ? '✓' : ''}
            </td>
            <td className="border border-black px-1 py-1 text-center font-bold">
              {item?.reasonProblem ? '✓' : ''}
            </td>
            <td className="border border-black px-1.5 py-1">{item ? strVal(item.note) : ''}</td>
          </tr>
        );
      })}
    </>
  );
}
