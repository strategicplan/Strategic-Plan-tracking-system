import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import {
  BUDGET_DETAIL_OPTIONS,
  BUDGET_SOURCE_OPTIONS,
  calculatePlanDetailsBudget,
  createDefaultPlanItem,
  getPlanTemplateMeta,
  GOAL_OPTIONS,
  HR_DEV_CATEGORIES,
  OFFICE_EQUIP_UNIT_OPTIONS,
  STRATEGY_OPTIONS,
  type PlanDetails,
  type PlanHeaderMeta,
  type PlanItemMap,
  type PlanType,
} from '../data/planTemplates';
import {
  BudgetDetailMultiSelect,
  calculateBudgetDetailTotal,
} from './BudgetDetailMultiSelect';
import {
  formatCurrencyTHB,
  formatThaiMonthYear,
  parseThaiMonthYearToIso,
  parseThaiSlashDateToIso,
} from '../types/project';

interface PlanDetailsEditorProps {
  planType: PlanType;
  details: PlanDetails;
  fiscalYear?: string;
  readOnly?: boolean;
  hideResponsibleInHeader?: boolean;
  onChange?: (next: PlanDetails) => void;
  onApplyBudget?: (totalBudget: number) => void;
}

const RESPONSIBLE_PREFIX_OPTIONS = ['นาย', 'นางสาว', 'นาง'] as const;

export function ResponsiblePersonFields({
  item,
  onChange,
  inputClass,
  disabled = false,
  label = 'ผู้รับผิดชอบโครงการ',
}: {
  item: PlanItemMap;
  onChange: (patch: Partial<PlanItemMap>) => void;
  inputClass: string;
  disabled?: boolean;
  label?: string;
}) {
  const s = (v: unknown) => (typeof v === 'string' ? v : String(v ?? ''));
  const currentPrefix = s(item.prefix);
  const hasCustomPrefix =
    Boolean(currentPrefix) &&
    !RESPONSIBLE_PREFIX_OPTIONS.includes(
      currentPrefix as (typeof RESPONSIBLE_PREFIX_OPTIONS)[number]
    );

  return (
    <div className="space-y-2">
      <div className="text-[16px] font-medium text-slate-700">{label}</div>
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
        <div>
          <label className="block text-[15px] font-medium text-slate-600 mb-1.5">
            คำนำหน้า
          </label>
          <select
            value={currentPrefix || 'นาย'}
            disabled={disabled}
            onChange={(e) => onChange({ prefix: e.target.value })}
            className={inputClass}
          >
            {hasCustomPrefix && <option value={currentPrefix}>{currentPrefix}</option>}
            {RESPONSIBLE_PREFIX_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[15px] font-medium text-slate-600 mb-1.5">
            ชื่อ
          </label>
          <input
            type="text"
            disabled={disabled}
            value={s(item.firstName)}
            onChange={(e) => onChange({ firstName: e.target.value })}
            placeholder="ชื่อ"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-[15px] font-medium text-slate-600 mb-1.5">
            สกุล
          </label>
          <input
            type="text"
            disabled={disabled}
            value={s(item.lastName)}
            onChange={(e) => onChange({ lastName: e.target.value })}
            placeholder="สกุล"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-[15px] font-medium text-slate-600 mb-1.5">
            ตำแหน่ง
          </label>
          <input
            type="text"
            disabled={disabled}
            value={s(item.position)}
            onChange={(e) => onChange({ position: e.target.value })}
            placeholder="ตำแหน่ง"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-[15px] font-medium text-slate-600 mb-1.5">
            ระดับ
          </label>
          <input
            type="text"
            disabled={disabled}
            value={s(item.level)}
            onChange={(e) => onChange({ level: e.target.value })}
            placeholder="ชำนาญการ / ปฏิบัติการ"
            className={inputClass}
          />
        </div>
      </div>
    </div>
  );
}

const MAX_PLAN_ITEMS = 50;

type DurationFormatMode = 'dmy' | 'my';

const THAI_FULL_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const THAI_WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

function PlanDurationField({
  value,
  onChange,
  inputClass,
}: {
  value: string;
  onChange: (next: string) => void;
  inputClass: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  const isMonthYearOnly = /^\d{1,2}\/\d{4}$/.test(value.trim());
  const [mode, setMode] = useState<DurationFormatMode>(isMonthYearOnly ? 'my' : 'dmy');
  const [lastFullIsoDate, setLastFullIsoDate] = useState<string>(() =>
    parseThaiSlashDateToIso(value)
  );

  const now = new Date();
  const initialIsoDate = parseThaiSlashDateToIso(value);
  const initialIsoMonth = parseThaiMonthYearToIso(value);
  const getInitialYearMonth = () => {
    if (initialIsoDate) {
      const [y, m] = initialIsoDate.split('-').map(Number);
      if (y && m) return { year: y, month: m - 1 };
    }
    if (initialIsoMonth) {
      const [y, m] = initialIsoMonth.split('-').map(Number);
      if (y && m) return { year: y, month: m - 1 };
    }
    return { year: now.getFullYear(), month: now.getMonth() };
  };

  const [viewYear, setViewYear] = useState<number>(() => getInitialYearMonth().year);
  const [viewMonth, setViewMonth] = useState<number>(() => getInitialYearMonth().month);

  useEffect(() => {
    const trimmed = value.trim();
    const hasFullThaiMonth = THAI_FULL_MONTHS.some((m) => trimmed.includes(m));
    const hasLeadingDay = /^\d{1,2}\s+/.test(trimmed);
    if (/^\d{1,2}[\/\s]+\d{4}$/.test(trimmed) || (hasFullThaiMonth && !hasLeadingDay)) {
      setMode('my');
    } else if (/^\d{1,2}[\/\s]+\d{1,2}[\/\s]+\d{4}$/.test(trimmed) || (hasFullThaiMonth && hasLeadingDay)) {
      setMode('dmy');
      const parsed = parseThaiSlashDateToIso(trimmed);
      if (parsed) setLastFullIsoDate(parsed);
    } else if (!trimmed) {
      setLastFullIsoDate('');
    }
  }, [value]);

  useEffect(() => {
    if (!isCalendarOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsCalendarOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isCalendarOpen]);

  const handleModeChange = (nextMode: DurationFormatMode) => {
    setMode(nextMode);
    const trimmed = value.trim();
    if (!trimmed) return;

    if (nextMode === 'my') {
      const fullIso = parseThaiSlashDateToIso(trimmed);
      if (fullIso) {
        setLastFullIsoDate(fullIso);
      }
      const ym = parseThaiMonthYearToIso(trimmed);
      if (ym) {
        onChange(formatThaiMonthYear(ym));
      }
    } else {
      const ym = parseThaiMonthYearToIso(trimmed);
      if (ym) {
        const [yy, mm] = ym.split('-');
        const beYear = Number(yy) + 543;
        const monthName = THAI_FULL_MONTHS[Number(mm) - 1];
        if (monthName) {
          const day =
            lastFullIsoDate && lastFullIsoDate.startsWith(ym)
              ? Number(lastFullIsoDate.split('-')[2])
              : 1;
          onChange(`${day} ${monthName} ${beYear}`);
        }
      }
    }
  };

  const handleToggleCalendar = () => {
    if (!isCalendarOpen) {
      const { year, month } = getInitialYearMonth();
      setViewYear(year);
      setViewMonth(month);
    }
    setIsCalendarOpen((prev) => !prev);
  };

  const handleSelectDay = (day: number) => {
    const dd = String(day).padStart(2, '0');
    const mm = String(viewMonth + 1).padStart(2, '0');
    const beYear = viewYear + 543;
    const isoStr = `${String(viewYear).padStart(4, '0')}-${mm}-${dd}`;
    const monthName = THAI_FULL_MONTHS[viewMonth];
    setLastFullIsoDate(isoStr);
    if (mode === 'my') {
      onChange(`${monthName} ${beYear}`);
    } else {
      onChange(`${day} ${monthName} ${beYear}`);
    }
    setIsCalendarOpen(false);
  };

  const handleSelectMonth = (monthIndex: number) => {
    const beYear = viewYear + 543;
    const monthName = THAI_FULL_MONTHS[monthIndex];
    onChange(`${monthName} ${beYear}`);
    setIsCalendarOpen(false);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const selectedIsoDate = parseThaiSlashDateToIso(value);
  const selectedIsoMonth = parseThaiMonthYearToIso(value);
  const currentYear = now.getFullYear();
  const yearOptions = Array.from({ length: 11 }, (_, idx) => currentYear - 4 + idx);
  if (!yearOptions.includes(viewYear)) {
    yearOptions.push(viewYear);
    yearOptions.sort((a, b) => a - b);
  }

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
        ระยะเวลาดำเนินการ
      </label>
      <div>
        <button
          type="button"
          onClick={handleToggleCalendar}
          aria-expanded={isCalendarOpen}
          aria-label="ระยะเวลาดำเนินการ เลือกปฏิทิน"
          title="เลือกจากปฏิทิน"
          className={`${inputClass} flex items-center justify-between gap-2 text-left cursor-pointer`}
        >
          <span className={value ? 'font-mono text-slate-900 font-medium truncate' : 'text-slate-400 truncate'}>
            {value || 'เลือกปฏิทิน'}
          </span>
          <Calendar className="w-4 h-4 text-blue-700 shrink-0" />
        </button>
      </div>

      {isCalendarOpen && (
        <div
          role="dialog"
          aria-label={mode === 'dmy' ? 'ปฏิทินเลือก วัน/เดือน/ปี พ.ศ.' : 'ปฏิทินเลือก เดือน/ปี พ.ศ.'}
          className="absolute left-0 top-full mt-1.5 z-50 w-72 bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-slate-900 space-y-2.5"
        >
          <div>
            <div className="text-xs font-medium text-slate-600 mb-1">รูปแบบวันที่</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleModeChange('dmy')}
                className={`px-2 py-1 rounded border text-xs font-medium transition-colors ${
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
                className={`px-2 py-1 rounded border text-xs font-medium transition-colors ${
                  mode === 'my'
                    ? 'bg-blue-50 border-blue-600 text-blue-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                2. เดือน/ปี พ.ศ.
              </button>
            </div>
          </div>

          {mode === 'dmy' ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="เดือนก่อนหน้า"
                  className="p-1 rounded-md text-slate-600 hover:bg-slate-100"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="เลือกเดือน"
                    value={viewMonth}
                    onChange={(e) => setViewMonth(Number(e.target.value))}
                    className="px-1.5 py-1 text-sm font-medium bg-slate-50 border border-slate-200 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    {THAI_FULL_MONTHS.map((mName, mIdx) => (
                      <option key={mName} value={mIdx}>
                        {mName}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="เลือกปี พ.ศ."
                    value={viewYear}
                    onChange={(e) => setViewYear(Number(e.target.value))}
                    className="px-1.5 py-1 text-sm font-mono font-medium bg-slate-50 border border-slate-200 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y + 543}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="เดือนถัดไป"
                  className="p-1 rounded-md text-slate-600 hover:bg-slate-100"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-600">
                {THAI_WEEKDAYS.map((wd) => (
                  <div key={wd} className="py-1 text-xs">
                    {wd}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-sm">
                {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
                  <div key={`empty-${idx}`} />
                ))}
                {Array.from({ length: daysInMonth }, (_, idx) => idx + 1).map((day) => {
                  const isoStr = `${String(viewYear).padStart(4, '0')}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const isSelected = selectedIsoDate === isoStr;
                  const isToday =
                    now.getFullYear() === viewYear &&
                    now.getMonth() === viewMonth &&
                    now.getDate() === day;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => handleSelectDay(day)}
                      className={`py-1.5 rounded-md font-mono text-xs transition-colors ${
                        isSelected
                          ? 'bg-blue-700 text-white font-semibold'
                          : isToday
                            ? 'bg-blue-50 text-blue-700 font-semibold border border-blue-200 hover:bg-blue-100'
                            : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    const dd = String(now.getDate()).padStart(2, '0');
                    const mm = String(now.getMonth() + 1).padStart(2, '0');
                    setLastFullIsoDate(`${String(now.getFullYear()).padStart(4, '0')}-${mm}-${dd}`);
                    onChange(`${dd}/${mm}/${now.getFullYear() + 543}`);
                    setIsCalendarOpen(false);
                  }}
                  className="text-xs text-blue-700 hover:text-blue-900 font-medium"
                >
                  วันนี้
                </button>
                {value ? (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('');
                      setIsCalendarOpen(false);
                    }}
                    className="text-xs text-rose-600 hover:text-rose-800 font-medium"
                  >
                    ล้างค่า
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsCalendarOpen(false)}
                    className="text-xs text-slate-600 hover:text-slate-800"
                  >
                    ปิด
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => setViewYear((y) => y - 1)}
                  aria-label="ปีก่อนหน้า"
                  className="p-1 rounded-md text-slate-600 hover:bg-slate-100"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-600">ปี พ.ศ.</span>
                  <select
                    aria-label="เลือกปี พ.ศ."
                    value={viewYear}
                    onChange={(e) => setViewYear(Number(e.target.value))}
                    className="px-2 py-1 text-sm font-mono font-semibold bg-slate-50 border border-slate-200 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y + 543}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setViewYear((y) => y + 1)}
                  aria-label="ปีถัดไป"
                  className="p-1 rounded-md text-slate-600 hover:bg-slate-100"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {THAI_SHORT_MONTHS.map((mLabel, mIdx) => {
                  const ymStr = `${String(viewYear).padStart(4, '0')}-${String(mIdx + 1).padStart(2, '0')}`;
                  const isSelected = selectedIsoMonth === ymStr;
                  const isCurrentMonth =
                    now.getFullYear() === viewYear && now.getMonth() === mIdx;
                  return (
                    <button
                      key={mLabel}
                      type="button"
                      onClick={() => handleSelectMonth(mIdx)}
                      className={`py-2 px-1 rounded-md text-xs font-medium transition-colors ${
                        isSelected
                          ? 'bg-blue-700 text-white font-semibold'
                          : isCurrentMonth
                            ? 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
                            : 'text-slate-700 bg-slate-50 hover:bg-slate-100'
                      }`}
                    >
                      {mLabel}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onChange(`${THAI_FULL_MONTHS[now.getMonth()]} ${now.getFullYear() + 543}`);
                    setIsCalendarOpen(false);
                  }}
                  className="text-blue-700 hover:text-blue-900 font-medium"
                >
                  เดือนนี้
                </button>
                {value ? (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('');
                      setIsCalendarOpen(false);
                    }}
                    className="text-rose-600 hover:text-rose-800 font-medium"
                  >
                    ล้างค่า
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsCalendarOpen(false)}
                    className="text-slate-500 hover:text-slate-800"
                  >
                    ปิด
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function PlanDetailsEditor({
  planType,
  details,
  fiscalYear = '2568',
  readOnly = false,
  hideResponsibleInHeader = false,
  onChange,
  onApplyBudget,
}: PlanDetailsEditorProps) {
  const meta = getPlanTemplateMeta(planType);
  const totalCalculated = calculatePlanDetailsBudget(planType, details);

  const updateFirstItemResponsible = (patch: Partial<PlanItemMap>) => {
    if (!onChange || readOnly) return;
    const baseItems =
      details.items.length > 0
        ? [...details.items]
        : [createDefaultPlanItem(planType, details.header.budgetYear || fiscalYear || '2568')];
    const merged: PlanItemMap = { ...baseItems[0] };
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) {
        merged[k] = v;
      }
    }
    baseItems[0] = merged;
    onChange({
      ...details,
      items: baseItems,
    });
  };

  const updateHeader = (patch: Partial<PlanHeaderMeta>) => {
    if (!onChange || readOnly) return;
    onChange({
      ...details,
      header: {
        ...details.header,
        ...patch,
      },
    });
  };

  const updateItem = (index: number, patch: Partial<PlanItemMap>) => {
    if (!onChange || readOnly) return;
    const nextItems = details.items.map((item, idx) => {
      if (idx !== index) return item;
      const merged: PlanItemMap = { ...item };
      for (const [k, v] of Object.entries(patch)) {
        if (v !== undefined) {
          merged[k] = v;
        }
      }

      if (
        planType === 'plan2_office_equip' ||
        planType === 'plan3_office_equip_2' ||
        planType === 'plan4_construction' ||
        planType === 'plan5_medical_equip'
      ) {
        if ('quantity' in patch || 'unitPrice' in patch) {
          const qty = Number(merged.quantity ?? 0);
          const price = Number(merged.unitPrice ?? 0);
          merged.totalAmount =
            Number.isFinite(qty) && Number.isFinite(price)
              ? Math.round(qty * price * 100) / 100
              : 0;
        }
      }

      if (planType === 'plan6_computer_equip') {
        if ('newQuantity' in patch || 'replaceQuantity' in patch || 'unitPrice' in patch) {
          const newQty = Number(merged.newQuantity ?? 0);
          const repQty = Number(merged.replaceQuantity ?? 0);
          const activeQty = newQty > 0 ? newQty : repQty;
          const price = Number(merged.unitPrice ?? 0);
          merged.totalAmount =
            Number.isFinite(activeQty) && Number.isFinite(price)
              ? Math.round(activeQty * price * 100) / 100
              : 0;
        }
      }

      return merged;
    });

    onChange({
      ...details,
      items: nextItems,
    });
  };

  const handleAddItem = () => {
    if (!onChange || readOnly || details.items.length >= MAX_PLAN_ITEMS) return;
    onChange({
      ...details,
      items: [
        ...details.items,
        createDefaultPlanItem(planType, details.header.budgetYear || fiscalYear || '2568'),
      ],
    });
  };

  const handleRemoveItem = (index: number) => {
    if (!onChange || readOnly || details.items.length <= 1) return;
    onChange({
      ...details,
      items: details.items.filter((_, idx) => idx !== index),
    });
  };

  const str = (val: unknown) => (typeof val === 'string' ? val : String(val ?? ''));
  const num = (val: unknown) => {
    const n = Number(val ?? 0);
    return Number.isFinite(n) ? n : 0;
  };
  const bool = (val: unknown) => Boolean(val);

  const inputClass =
    'w-full px-3 py-2 text-[15px] leading-relaxed text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-50';
  const textareaClass =
    'w-full px-3 py-2 text-[15px] leading-relaxed text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 resize-y min-h-[64px]';

  return (
    <div className="font-sans leading-relaxed border border-slate-200 rounded-xl bg-slate-50/50 overflow-hidden text-slate-800">
      {/* Header Banner */}
      <div className="px-4 py-3.5 bg-white border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <div className="text-base font-semibold text-slate-900 leading-relaxed">{meta.title}</div>
          <p className="text-sm text-slate-600 leading-relaxed">{meta.contactNote}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[15px]">
          <span className="text-slate-600">
            ยอดรวมตามแบบฟอร์ม:{' '}
            <strong className="font-mono tabular-nums text-slate-900">
              {formatCurrencyTHB(totalCalculated)} บาท
            </strong>
          </span>
          {!readOnly && onApplyBudget && (
            <button
              type="button"
              onClick={() => onApplyBudget(totalCalculated)}
              className="px-3 py-1.5 text-sm font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap"
            >
              นำยอดรวมใส่ข้อ 2
            </button>
          )}
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Form Header Section (especially Plan 1 Action Plan + Budget Year across forms) */}
        {planType === 'plan1_action' ? (
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3">
            <div className="text-[16px] font-semibold text-slate-800">
              ข้อมูลหัวข้อแบบฟอร์มแผนปฏิบัติการกลุ่มงาน
            </div>
            {readOnly ? (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-[16px]">
                <div>
                  <dt className="text-slate-500">ยุทธศาสตร์</dt>
                  <dd className="text-slate-900 font-medium mt-0.5">
                    {details.header.strategy || '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">เป้าประสงค์</dt>
                  <dd className="text-slate-900 font-medium mt-0.5">
                    {details.header.goal || '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">แผนงาน</dt>
                  <dd className="text-slate-900 font-medium mt-0.5">
                    {details.header.planTitle || '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">โครงการ</dt>
                  <dd className="text-slate-900 font-medium mt-0.5">
                    {details.header.projectTitle || '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">ประจำปีงบประมาณ</dt>
                  <dd className="text-slate-900 font-mono mt-0.5">
                    {details.header.budgetYear || '-'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-slate-500">ผู้รับผิดชอบโครงการ</dt>
                  <dd className="text-slate-900 font-medium mt-0.5">
                    {(() => {
                      const first = details.items[0] ?? {};
                      const prefix = str(first.prefix).trim();
                      const firstName = str(first.firstName).trim();
                      const lastName = str(first.lastName).trim();
                      const position = str(first.position).trim();
                      const level = str(first.level).trim();
                      const legacy = str(first.responsiblePerson).trim();
                      const fullName =
                        firstName || lastName
                          ? `${prefix}${firstName}${lastName ? ` ${lastName}` : ''}`.trim()
                          : legacy;
                      const posLevel = [position, level].filter(Boolean).join(' ').trim();
                      if (fullName && posLevel) {
                        return `${fullName} (${posLevel})`;
                      }
                      return fullName || posLevel || '-';
                    })()}
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[16px] font-medium text-slate-700 mb-1">
                    ยุทธศาสตร์
                  </label>
                  <select
                    value={details.header.strategy}
                    onChange={(e) => updateHeader({ strategy: e.target.value })}
                    className={inputClass}
                  >
                    <option value="">-- เลือกยุทธศาสตร์ --</option>
                    {details.header.strategy &&
                      !STRATEGY_OPTIONS.includes(
                        details.header.strategy as (typeof STRATEGY_OPTIONS)[number]
                      ) && (
                        <option value={details.header.strategy}>
                          {details.header.strategy}
                        </option>
                      )}
                    {STRATEGY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[16px] font-medium text-slate-700 mb-1">
                    เป้าประสงค์
                  </label>
                  <select
                    value={details.header.goal}
                    onChange={(e) => updateHeader({ goal: e.target.value })}
                    className={inputClass}
                  >
                    <option value="">-- เลือกเป้าประสงค์ --</option>
                    {details.header.goal &&
                      !GOAL_OPTIONS.includes(
                        details.header.goal as (typeof GOAL_OPTIONS)[number]
                      ) && (
                        <option value={details.header.goal}>
                          {details.header.goal}
                        </option>
                      )}
                    {GOAL_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[16px] font-medium text-slate-700 mb-1">
                    แผนงาน
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={details.header.planTitle}
                    onChange={(e) => updateHeader({ planTitle: e.target.value })}
                    placeholder="เช่น แผนงานพัฒนาและเสริมสร้างความรู้ด้านการเงินบุคลากร"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[16px] font-medium text-slate-700 mb-1">
                    ประจำปีงบประมาณ
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={details.header.budgetYear}
                    onChange={(e) => updateHeader({ budgetYear: e.target.value })}
                    placeholder="2570"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                {!hideResponsibleInHeader && (
                  <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                    <ResponsiblePersonFields
                      item={details.items[0] ?? {}}
                      onChange={updateFirstItemResponsible}
                      inputClass={inputClass}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[16px]">
            <div>
              <label className="block text-[16px] font-medium text-slate-700 mb-1">
                ประจำปีงบประมาณ (ตามแบบฟอร์ม)
              </label>
              {readOnly ? (
                <div className="font-mono text-slate-900">{details.header.budgetYear || '-'}</div>
              ) : (
                <input
                  type="text"
                  maxLength={20}
                  value={details.header.budgetYear}
                  onChange={(e) => updateHeader({ budgetYear: e.target.value })}
                  placeholder="2568"
                  className={`${inputClass} font-mono`}
                />
              )}
            </div>
            <div>
              <label className="block text-[16px] font-medium text-slate-700 mb-1">
                หมายเหตุเพิ่มเติมของแบบฟอร์ม
              </label>
              {readOnly ? (
                <div className="text-slate-900">{details.header.note || '-'}</div>
              ) : (
                <input
                  type="text"
                  maxLength={500}
                  value={details.header.note}
                  onChange={(e) => updateHeader({ note: e.target.value })}
                  placeholder="หมายเหตุ (ถ้ามี)"
                  className={inputClass}
                />
              )}
            </div>
          </div>
        )}

        {/* Items List / Official Columns */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[16px] font-semibold text-slate-800">
              รายการตามหัวข้อแบบฟอร์ม ({details.items.length} รายการ)
            </span>
          </div>

          {details.items.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-[16px] text-slate-500">
              ยังไม่มีรายการย่อยในแบบฟอร์ม
            </div>
          ) : readOnly ? (
            <ReadOnlyPlanTable planType={planType} items={details.items} />
          ) : (
            <div className="space-y-3">
              {details.items.map((item, idx) => (
                <div
                  key={idx}
                  className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <span className="text-[16px] font-semibold text-slate-800 font-mono">
                      กิจกรรมที่ {idx + 1}
                    </span>
                    {!readOnly && idx >= 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="inline-flex items-center gap-1 text-[16px] font-medium text-rose-600 hover:text-rose-800 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>ลบกิจกรรม</span>
                      </button>
                    )}
                  </div>

                  {/* Plan 1: Action Plan */}
                  {planType === 'plan1_action' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                          ชื่อกิจกรรม
                        </label>
                        <input
                          type="text"
                          value={str(item.activityName)}
                          onChange={(e) => updateItem(idx, { activityName: e.target.value })}
                          placeholder={`ระบุชื่อกิจกรรมที่ ${idx + 1}`}
                          className={inputClass}
                        />
                      </div>
                      {idx === 0 && (
                        <>
                          <div>
                            <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                              หลักการและเหตุผล
                            </label>
                            <textarea
                              value={str(item.rationale)}
                              onChange={(e) => updateItem(idx, { rationale: e.target.value })}
                              placeholder="ระบุหลักการและเหตุผล..."
                              className={textareaClass}
                            />
                          </div>
                          <div className="sm:col-span-2 space-y-2.5">
                            <label className="block text-[16px] font-medium text-slate-700">
                              วัตถุประสงค์
                            </label>
                            {(() => {
                              const list = str(item.objectives)
                                ? str(item.objectives).split('\n').map((l) => l.replace(/^\d+\.\s?/, ''))
                                : [''];
                              const updateList = (nextList: string[]) => {
                                if (nextList.length <= 1 && !nextList[0]?.trim()) {
                                  updateItem(idx, { objectives: '' });
                                  return;
                                }
                                const combined = nextList
                                  .map((v, i) => `${i + 1}. ${v.replace(/^\d+\.\s?/, '')}`)
                                  .join('\n');
                                updateItem(idx, { objectives: combined });
                              };
                              return (
                                <div className="space-y-2">
                                  {list.map((val, lIdx) => (
                                    <div key={lIdx} className="flex items-center gap-1">
                                      <span className="text-[16px] font-medium text-slate-600 shrink-0">{lIdx + 1}.</span>
                                      <input
                                        type="text"
                                        value={val}
                                        onChange={(e) => {
                                          const next = [...list];
                                          next[lIdx] = e.target.value;
                                          updateList(next);
                                        }}
                                        placeholder={`วัตถุประสงค์ข้อที่ ${lIdx + 1}`}
                                        className={inputClass}
                                      />
                                      {list.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const next = list.filter((_, i) => i !== lIdx);
                                            updateList(next);
                                          }}
                                          className="px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 rounded border border-rose-200 text-sm font-medium shrink-0"
                                        >
                                          ลบ
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                  <button
                                    type="button"
                                    onClick={() => updateList([...list, ''])}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>เพิ่มข้อวัตถุประสงค์</span>
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                          <div>
                            <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                              พื้นที่เป้าหมาย
                            </label>
                            <input
                              type="text"
                              value={str(item.targetArea)}
                              onChange={(e) => updateItem(idx, { targetArea: e.target.value })}
                              placeholder="ระบุพื้นที่เป้าหมาย"
                              className={inputClass}
                            />
                          </div>
                        </>
                      )}
                      <div className="sm:col-span-2 space-y-2.5">
                        <label className="block text-[16px] font-medium text-slate-700">
                          กลุ่มเป้าหมาย
                        </label>
                        {(() => {
                          const raw = str(item.targetGroup);
                          let desc = raw;
                          let count = str(item.targetCount ?? '');
                          if (raw.includes(' - จำนวน ')) {
                            const parts = raw.split(' - จำนวน ');
                            desc = parts[0];
                            if (!('targetCount' in item)) {
                              count = parts[1];
                            }
                          }
                          const updateTarget = (nextDesc: string, nextCount: string) => {
                            const combined = nextCount.trim()
                              ? `${nextDesc} - จำนวน ${nextCount}`
                              : nextDesc;
                            updateItem(idx, { targetGroup: combined, targetCount: nextCount });
                          };
                          return (
                            <div className="space-y-2">
                              <div className="flex items-center gap-1">
                                <span className="text-[16px] font-medium text-slate-600 shrink-0">1.</span>
                                <input
                                  type="text"
                                  value={desc}
                                  onChange={(e) => updateTarget(e.target.value, count)}
                                  placeholder="ระบุกลุ่มเป้าหมาย (เช่น เจ้าหน้าที่โรงพยาบาล)"
                                  className={inputClass}
                                />
                              </div>
                              <div className="flex items-center gap-1">
                                <span className="text-[16px] font-medium text-slate-600 shrink-0">2.</span>
                                <input
                                  type="text"
                                  value={count}
                                  onChange={(e) => updateTarget(desc, e.target.value)}
                                  placeholder="ระบุจำนวน (คน)"
                                  className={inputClass}
                                />
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                      <PlanDurationField
                        value={str(item.duration)}
                        onChange={(nextDuration) => updateItem(idx, { duration: nextDuration })}
                        inputClass={inputClass}
                      />
                      <div className="sm:col-span-2 grid grid-cols-1 gap-3">
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            งบประมาณจาก
                          </label>
                          <select
                            value={str(item.budgetSource)}
                            onChange={(e) => updateItem(idx, { budgetSource: e.target.value })}
                            className={inputClass}
                          >
                            <option value="">-- เลือกแหล่งงบประมาณ --</option>
                            {str(item.budgetSource) &&
                              !BUDGET_SOURCE_OPTIONS.includes(
                                str(item.budgetSource) as (typeof BUDGET_SOURCE_OPTIONS)[number]
                              ) && (
                                <option value={str(item.budgetSource)}>
                                  {str(item.budgetSource)}
                                </option>
                              )}
                            {BUDGET_SOURCE_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            รายละเอียดดังนี้
                          </label>
                          <BudgetDetailMultiSelect
                            value={str(item.budgetDetail)}
                            onChange={(nextDetail, calculatedTotal) => {
                              const prevTotal = calculateBudgetDetailTotal(str(item.budgetDetail));
                              if (calculatedTotal > 0 || (prevTotal > 0 && calculatedTotal === 0)) {
                                updateItem(idx, {
                                  budgetDetail: nextDetail,
                                  budgetAmount: calculatedTotal,
                                });
                              } else {
                                updateItem(idx, { budgetDetail: nextDetail });
                              }
                            }}
                            selectClassName={inputClass}
                            disabled={readOnly}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            งบประมาณ (บาท)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={num(item.budgetAmount)}
                            onChange={(e) =>
                              updateItem(idx, { budgetAmount: Number(e.target.value || 0) })
                            }
                            className={`${inputClass} font-mono tabular-nums`}
                          />
                        </div>
                      </div>
                      {idx === 0 && (
                        <>
                          <div className="sm:col-span-2 space-y-2.5">
                            <label className="block text-[16px] font-medium text-slate-700">
                              ผลผลิต (Outputs)
                            </label>
                            {(() => {
                              const list = str(item.outputs)
                                ? str(item.outputs).split('\n').map((l) => l.replace(/^\d+\.\s?/, ''))
                                : [''];
                              const updateList = (nextList: string[]) => {
                                if (nextList.length <= 1 && !nextList[0]?.trim()) {
                                  updateItem(idx, { outputs: '' });
                                  return;
                                }
                                const combined = nextList
                                  .map((v, i) => `${i + 1}. ${v.replace(/^\d+\.\s?/, '')}`)
                                  .join('\n');
                                updateItem(idx, { outputs: combined });
                              };
                              return (
                                <div className="space-y-2">
                                  {list.map((val, lIdx) => (
                                    <div key={lIdx} className="flex items-center gap-2">
                                      <span className="text-[16px] font-medium text-slate-600 w-6">{lIdx + 1}.</span>
                                      <input
                                        type="text"
                                        value={val}
                                        onChange={(e) => {
                                          const next = [...list];
                                          next[lIdx] = e.target.value;
                                          updateList(next);
                                        }}
                                        placeholder={`ผลผลิตข้อที่ ${lIdx + 1}`}
                                        className={inputClass}
                                      />
                                      {list.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const next = list.filter((_, i) => i !== lIdx);
                                            updateList(next);
                                          }}
                                          className="px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 rounded border border-rose-200 text-sm font-medium shrink-0"
                                        >
                                          ลบ
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                  <button
                                    type="button"
                                    onClick={() => updateList([...list, ''])}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>เพิ่มข้อผลผลิต</span>
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                          <div className="sm:col-span-2 space-y-2.5">
                            <label className="block text-[16px] font-medium text-slate-700">
                              ผลลัพธ์ (Outcomes)
                            </label>
                            {(() => {
                              const list = str(item.outcomes)
                                ? str(item.outcomes).split('\n').map((l) => l.replace(/^\d+\.\s?/, ''))
                                : [''];
                              const updateList = (nextList: string[]) => {
                                if (nextList.length <= 1 && !nextList[0]?.trim()) {
                                  updateItem(idx, { outcomes: '' });
                                  return;
                                }
                                const combined = nextList
                                  .map((v, i) => `${i + 1}. ${v.replace(/^\d+\.\s?/, '')}`)
                                  .join('\n');
                                updateItem(idx, { outcomes: combined });
                              };
                              return (
                                <div className="space-y-2">
                                  {list.map((val, lIdx) => (
                                    <div key={lIdx} className="flex items-center gap-1">
                                      <span className="text-[16px] font-medium text-slate-600 shrink-0">{lIdx + 1}.</span>
                                      <input
                                        type="text"
                                        value={val}
                                        onChange={(e) => {
                                          const next = [...list];
                                          next[lIdx] = e.target.value;
                                          updateList(next);
                                        }}
                                        placeholder={`ผลลัพธ์ข้อที่ ${lIdx + 1}`}
                                        className={inputClass}
                                      />
                                      {list.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const next = list.filter((_, i) => i !== lIdx);
                                            updateList(next);
                                          }}
                                          className="px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 rounded border border-rose-200 text-sm font-medium shrink-0"
                                        >
                                          ลบ
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                  <button
                                    type="button"
                                    onClick={() => updateList([...list, ''])}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>เพิ่มข้อผลลัพธ์</span>
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                          <div className="sm:col-span-2 space-y-2.5">
                            <label className="block text-[16px] font-medium text-slate-700">
                              การประเมินผล: KPI (ตัวชี้วัด)
                            </label>
                            {(() => {
                              const list = str(item.kpi)
                                ? str(item.kpi).split('\n').map((l) => l.replace(/^\d+\.\s?/, ''))
                                : [''];
                              const updateList = (nextList: string[]) => {
                                if (nextList.length <= 1 && !nextList[0]?.trim()) {
                                  updateItem(idx, { kpi: '' });
                                  return;
                                }
                                const combined = nextList
                                  .map((v, i) => `${i + 1}. ${v.replace(/^\d+\.\s?/, '')}`)
                                  .join('\n');
                                updateItem(idx, { kpi: combined });
                              };
                              return (
                                <div className="space-y-2">
                                  {list.map((val, lIdx) => (
                                    <div key={lIdx} className="flex items-center gap-1">
                                      <span className="text-[16px] font-medium text-slate-600 shrink-0">{lIdx + 1}.</span>
                                      <input
                                        type="text"
                                        value={val}
                                        onChange={(e) => {
                                          const next = [...list];
                                          next[lIdx] = e.target.value;
                                          updateList(next);
                                        }}
                                        placeholder={`ตัวชี้วัด (KPI) ข้อที่ ${lIdx + 1}`}
                                        className={inputClass}
                                      />
                                      {list.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const next = list.filter((_, i) => i !== lIdx);
                                            updateList(next);
                                          }}
                                          className="px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 rounded border border-rose-200 text-sm font-medium shrink-0"
                                        >
                                          ลบ
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                  <button
                                    type="button"
                                    onClick={() => updateList([...list, ''])}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>เพิ่มข้อ KPI</span>
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                          <div className="sm:col-span-2 space-y-2.5">
                            <label className="block text-[16px] font-medium text-slate-700">
                              วิธีการประเมินผล
                            </label>
                            {(() => {
                              const list = str(item.evalMethod)
                                ? str(item.evalMethod).split('\n').map((l) => l.replace(/^\d+\.\s?/, ''))
                                : [''];
                              const updateList = (nextList: string[]) => {
                                if (nextList.length <= 1 && !nextList[0]?.trim()) {
                                  updateItem(idx, { evalMethod: '' });
                                  return;
                                }
                                const combined = nextList
                                  .map((v, i) => `${i + 1}. ${v.replace(/^\d+\.\s?/, '')}`)
                                  .join('\n');
                                updateItem(idx, { evalMethod: combined });
                              };
                              return (
                                <div className="space-y-2">
                                  {list.map((val, lIdx) => (
                                    <div key={lIdx} className="flex items-center gap-1">
                                      <span className="text-[16px] font-medium text-slate-600 shrink-0">{lIdx + 1}.</span>
                                      <input
                                        type="text"
                                        value={val}
                                        onChange={(e) => {
                                          const next = [...list];
                                          next[lIdx] = e.target.value;
                                          updateList(next);
                                        }}
                                        placeholder={`วิธีการประเมินผลข้อที่ ${lIdx + 1}`}
                                        className={inputClass}
                                      />
                                      {list.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const next = list.filter((_, i) => i !== lIdx);
                                            updateList(next);
                                          }}
                                          className="px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 rounded border border-rose-200 text-sm font-medium shrink-0"
                                        >
                                          ลบ
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                  <button
                                    type="button"
                                    onClick={() => updateList([...list, ''])}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>เพิ่มวิธีการประเมินผล</span>
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                        </>
                      )}

                      {!readOnly && details.items.length < MAX_PLAN_ITEMS && idx === details.items.length - 1 && (
                        <div className="sm:col-span-2 pt-2">
                          <button
                            type="button"
                            onClick={handleAddItem}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[16px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors shadow-sm"
                          >
                            <Plus className="w-4 h-4" />
                            <span>เพิ่มกิจกรรม</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Plan 2 & Plan 3: Office Equipment */}
                  {(planType === 'plan2_office_equip' || planType === 'plan3_office_equip_2') && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                          รายการ
                        </label>
                        <input
                          type="text"
                          value={str(item.itemName)}
                          onChange={(e) => updateItem(idx, { itemName: e.target.value })}
                          placeholder="ระบุชื่อรายการครุภัณฑ์สำนักงาน"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                          หน่วยนับ
                        </label>
                        <select
                          value={str(item.unit)}
                          onChange={(e) => updateItem(idx, { unit: e.target.value })}
                          className={inputClass}
                        >
                          <option value="">-- เลือกหน่วยนับ --</option>
                          {str(item.unit) &&
                            !OFFICE_EQUIP_UNIT_OPTIONS.includes(
                              str(item.unit) as (typeof OFFICE_EQUIP_UNIT_OPTIONS)[number]
                            ) && <option value={str(item.unit)}>{str(item.unit)}</option>}
                          {OFFICE_EQUIP_UNIT_OPTIONS.map((unitOpt) => (
                            <option key={unitOpt} value={unitOpt}>
                              {unitOpt}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                          จำนวนที่ตั้งขอ
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={num(item.quantity)}
                          onChange={(e) =>
                            updateItem(idx, { quantity: Number(e.target.value || 0) })
                          }
                          className={`${inputClass} font-mono tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                          ราคาต่อหน่วย (บาท)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={num(item.unitPrice)}
                          onChange={(e) =>
                            updateItem(idx, { unitPrice: Number(e.target.value || 0) })
                          }
                          className={`${inputClass} font-mono tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                          รวมเงิน (บาท)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={num(item.totalAmount)}
                          onChange={(e) =>
                            updateItem(idx, { totalAmount: Number(e.target.value || 0) })
                          }
                          className={`${inputClass} font-mono tabular-nums bg-slate-50`}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                          คำชี้แจงและเหตุผล
                        </label>
                        <input
                          type="text"
                          value={str(item.reason)}
                          onChange={(e) => updateItem(idx, { reason: e.target.value })}
                          placeholder="ระบุคำชี้แจงและความจำเป็น"
                          className={inputClass}
                        />
                      </div>
                    </div>
                  )}

                  {/* Plan 4 (Construction) & Plan 5 (Medical Equipment ME-001) */}
                  {(planType === 'plan4_construction' || planType === 'plan5_medical_equip') && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            ปี งปม.
                          </label>
                          <input
                            type="text"
                            value={str(item.budgetYear)}
                            onChange={(e) => updateItem(idx, { budgetYear: e.target.value })}
                            placeholder="2568"
                            className={`${inputClass} font-mono`}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            {planType === 'plan5_medical_equip'
                              ? 'รายการครุภัณฑ์ (เรียงลำดับความสำคัญ)'
                              : 'รายการ'}
                          </label>
                          <input
                            type="text"
                            value={str(item.itemName)}
                            onChange={(e) => updateItem(idx, { itemName: e.target.value })}
                            placeholder="ระบุชื่อรายการ"
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            อยู่ในบัญชี กบรส.
                          </label>
                          <select
                            value={str(item.inGbrs || 'ไม่มี')}
                            onChange={(e) => updateItem(idx, { inGbrs: e.target.value })}
                            className={inputClass}
                          >
                            <option value="มี">มี</option>
                            <option value="ไม่มี">ไม่มี</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            รหัสครุภัณฑ์ (กรณีอยู่ในบัญชี กบรส.)
                          </label>
                          <input
                            type="text"
                            value={str(item.assetCode)}
                            onChange={(e) => updateItem(idx, { assetCode: e.target.value })}
                            placeholder="เช่น 6515-001-0001"
                            className={`${inputClass} font-mono`}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            จำนวน
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={num(item.quantity)}
                            onChange={(e) =>
                              updateItem(idx, { quantity: Number(e.target.value || 0) })
                            }
                            className={`${inputClass} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            ราคาต่อหน่วย (ตามบัญชี กบรส.)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={num(item.unitPrice)}
                            onChange={(e) =>
                              updateItem(idx, { unitPrice: Number(e.target.value || 0) })
                            }
                            className={`${inputClass} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            รวมเงิน (บาท)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={num(item.totalAmount)}
                            onChange={(e) =>
                              updateItem(idx, { totalAmount: Number(e.target.value || 0) })
                            }
                            className={`${inputClass} font-mono tabular-nums bg-slate-50`}
                          />
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-5 gap-3">
                        <div className="flex items-end pb-1.5">
                          <label className="inline-flex items-center gap-2 text-[16px] text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={bool(item.isNewPurchase)}
                              onChange={(e) =>
                                updateItem(idx, { isNewPurchase: e.target.checked })
                              }
                              className="w-4 h-4 rounded border-slate-300 text-blue-700"
                            />
                            <span>ซื้อใหม่</span>
                          </label>
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            ทดแทน: จำนวนที่มีอยู่เดิม
                          </label>
                          <input
                            type="text"
                            value={str(item.existingCount)}
                            onChange={(e) => updateItem(idx, { existingCount: e.target.value })}
                            placeholder="จำนวน"
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            ทดแทน: ปีที่ซื้อ
                          </label>
                          <input
                            type="text"
                            value={str(item.purchaseYear)}
                            onChange={(e) => updateItem(idx, { purchaseYear: e.target.value })}
                            placeholder="พ.ศ."
                            className={`${inputClass} font-mono`}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            ทดแทน: เลขครุภัณฑ์
                          </label>
                          <input
                            type="text"
                            value={str(item.existingAssetNo)}
                            onChange={(e) => updateItem(idx, { existingAssetNo: e.target.value })}
                            placeholder="เลขครุภัณฑ์เดิม"
                            className={`${inputClass} font-mono`}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            สภาพของครุภัณฑ์
                          </label>
                          <select
                            value={str(item.condition)}
                            onChange={(e) => updateItem(idx, { condition: e.target.value })}
                            className={inputClass}
                          >
                            <option value="">-- ระบุสภาพ --</option>
                            <option value="ดี">ดี</option>
                            <option value="พอใช้">พอใช้</option>
                            <option value="ชำรุด">ชำรุด</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                          เหตุผลและความจำเป็นในการจัดหา
                        </label>
                        <textarea
                          value={str(item.reason)}
                          onChange={(e) => updateItem(idx, { reason: e.target.value })}
                          placeholder="ระบุเหตุผลและความจำเป็นในการจัดหา"
                          className={textareaClass}
                        />
                      </div>
                    </div>
                  )}

                  {/* Plan 6: Computer Equipment (COM-001) */}
                  {planType === 'plan6_computer_equip' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            ปี งปม.
                          </label>
                          <input
                            type="text"
                            value={str(item.budgetYear)}
                            onChange={(e) => updateItem(idx, { budgetYear: e.target.value })}
                            placeholder="2568"
                            className={`${inputClass} font-mono`}
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            รายการครุภัณฑ์ (เรียงลำดับความสำคัญ) (*)
                          </label>
                          <input
                            type="text"
                            value={str(item.itemName)}
                            onChange={(e) => updateItem(idx, { itemName: e.target.value })}
                            placeholder="ระบุรายการครุภัณฑ์คอมพิวเตอร์"
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100">
                        <div className="text-[16px] font-semibold text-slate-800 mb-2">
                          สำรวจความคุ้มค่า
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                              จำนวนผู้ใช้งาน (คน) (*)
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={num(item.userCount)}
                              onChange={(e) =>
                                updateItem(idx, { userCount: Number(e.target.value || 0) })
                              }
                              className={`${inputClass} font-mono tabular-nums`}
                            />
                          </div>
                          <div>
                            <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                              จำนวนอุปกรณ์ที่มีอยู่เดิม (*)
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={num(item.existingDeviceCount)}
                              onChange={(e) =>
                                updateItem(idx, {
                                  existingDeviceCount: Number(e.target.value || 0),
                                })
                              }
                              className={`${inputClass} font-mono tabular-nums`}
                            />
                          </div>
                          <div>
                            <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                              ปริมาณการใช้งานอุปกรณ์ที่ต้องการ (*)
                            </label>
                            <select
                              value={str(item.usagePeriod || 'ในเวลาราชการ')}
                              onChange={(e) => updateItem(idx, { usagePeriod: e.target.value })}
                              className={inputClass}
                            >
                              <option value="ในเวลาราชการ">ในเวลาราชการ</option>
                              <option value="นอกเวลาราชการ">นอกเวลาราชการ</option>
                              <option value="ตลอด 24 ชั่วโมง">ตลอด 24 ชั่วโมง</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            กรณีจัดซื้อจัดหาใหม่: จำนวนขอใหม่ (*)
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={num(item.newQuantity)}
                            onChange={(e) =>
                              updateItem(idx, { newQuantity: Number(e.target.value || 0) })
                            }
                            className={`${inputClass} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            ราคาต่อหน่วย (บาท) (*)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={num(item.unitPrice)}
                            onChange={(e) =>
                              updateItem(idx, { unitPrice: Number(e.target.value || 0) })
                            }
                            className={`${inputClass} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            รวมเงิน (บาท)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={num(item.totalAmount)}
                            onChange={(e) =>
                              updateItem(idx, { totalAmount: Number(e.target.value || 0) })
                            }
                            className={`${inputClass} font-mono tabular-nums bg-slate-50`}
                          />
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            ทดแทนของเดิม: จำนวนขอทดแทน (*)
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={num(item.replaceQuantity)}
                            onChange={(e) =>
                              updateItem(idx, { replaceQuantity: Number(e.target.value || 0) })
                            }
                            className={`${inputClass} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            ปีที่ซื้อ (*)
                          </label>
                          <input
                            type="text"
                            value={str(item.purchaseYear)}
                            onChange={(e) => updateItem(idx, { purchaseYear: e.target.value })}
                            placeholder="พ.ศ."
                            className={`${inputClass} font-mono`}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            เลขครุภัณฑ์ (*)
                          </label>
                          <input
                            type="text"
                            value={str(item.existingAssetNo)}
                            onChange={(e) => updateItem(idx, { existingAssetNo: e.target.value })}
                            placeholder="เลขครุภัณฑ์เดิม"
                            className={`${inputClass} font-mono`}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            สภาพของครุภัณฑ์
                          </label>
                          <select
                            value={str(item.condition)}
                            onChange={(e) => updateItem(idx, { condition: e.target.value })}
                            className={inputClass}
                          >
                            <option value="">-- ระบุสภาพ --</option>
                            <option value="ดี">ดี</option>
                            <option value="พอใช้">พอใช้</option>
                            <option value="ชำรุด">ชำรุด</option>
                          </select>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100">
                        <div className="text-[16px] font-medium text-slate-700 mb-1.5">
                          ช่วงเวลาที่ต้องการใช้งาน (*)
                        </div>
                        <div className="flex flex-wrap gap-4 text-[16px] text-slate-700">
                          {[
                            { key: 'quarter1', label: 'ไตรมาสที่ 1' },
                            { key: 'quarter2', label: 'ไตรมาสที่ 2' },
                            { key: 'quarter3', label: 'ไตรมาสที่ 3' },
                            { key: 'quarter4', label: 'ไตรมาสที่ 4' },
                          ].map((q) => (
                            <label key={q.key} className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={bool(item[q.key])}
                                onChange={(e) => updateItem(idx, { [q.key]: e.target.checked })}
                                className="w-4 h-4 rounded border-slate-300 text-blue-700"
                              />
                              <span>{q.label}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                          เหตุผลและความจำเป็นในการจัดหา (*)
                        </label>
                        <div className="space-y-1 text-slate-600 text-[15px] mb-1.5">
                          <div>1. สภาพปัญหา/ความจำเป็นในการจัดหา</div>
                          <div>2. ประโยชน์ที่ได้รับ</div>
                        </div>
                        <textarea
                          value={str(item.reason)}
                          onChange={(e) => updateItem(idx, { reason: e.target.value })}
                          placeholder="1. ...&#10;2. ..."
                          className={textareaClass}
                        />
                      </div>
                    </div>
                  )}

                  {/* Plan 7: HR Development Plan */}
                  {planType === 'plan7_hr_dev' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            หมวดการพัฒนา
                          </label>
                          <select
                            value={str(item.category || HR_DEV_CATEGORIES[0])}
                            onChange={(e) => updateItem(idx, { category: e.target.value })}
                            className={inputClass}
                          >
                            {HR_DEV_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            หลักสูตร/เรื่อง/กิจกรรมที่ต้องพัฒนา
                          </label>
                          <input
                            type="text"
                            value={str(item.courseTitle)}
                            onChange={(e) => updateItem(idx, { courseTitle: e.target.value })}
                            placeholder="ระบุชื่อหลักสูตรหรือกิจกรรม"
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            ระยะเวลา
                          </label>
                          <input
                            type="text"
                            value={str(item.duration)}
                            onChange={(e) => updateItem(idx, { duration: e.target.value })}
                            placeholder="เช่น 3 วัน / ต.ค. 2568"
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            จำนวนคนที่ส่งอบรม
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={num(item.traineeCount)}
                            onChange={(e) =>
                              updateItem(idx, { traineeCount: Number(e.target.value || 0) })
                            }
                            className={`${inputClass} font-mono tabular-nums`}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            รายชื่อผู้อบรม (หากสามารถระบุได้)
                          </label>
                          <input
                            type="text"
                            value={str(item.traineeNames)}
                            onChange={(e) => updateItem(idx, { traineeNames: e.target.value })}
                            placeholder="ระบุรายชื่อบุคลากรที่จะส่งเข้าอบรม"
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            งบประมาณ (บาท)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={num(item.budgetAmount)}
                            onChange={(e) =>
                              updateItem(idx, { budgetAmount: Number(e.target.value || 0) })
                            }
                            className={`${inputClass} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                            แหล่งงบประมาณ
                          </label>
                          <input
                            type="text"
                            value={str(item.budgetSource)}
                            onChange={(e) => updateItem(idx, { budgetSource: e.target.value })}
                            placeholder="เช่น เงินบำรุงโรงพยาบาล"
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4 text-[16px]">
                        <div>
                          <div className="text-[16px] font-medium text-slate-700 mb-1.5">
                            รูปแบบการอบรม
                          </div>
                          <div className="space-y-1.5">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={bool(item.formatSelf)}
                                onChange={(e) => updateItem(idx, { formatSelf: e.target.checked })}
                                className="w-4 h-4 rounded border-slate-300 text-blue-700"
                              />
                              <span>หน่วยงานจัดเอง/เรียนรู้หน้างาน</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={bool(item.formatHospital)}
                                onChange={(e) =>
                                  updateItem(idx, { formatHospital: e.target.checked })
                                }
                                className="w-4 h-4 rounded border-slate-300 text-blue-700"
                              />
                              <span>ให้ รพ.จัด</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={bool(item.formatExternal)}
                                onChange={(e) =>
                                  updateItem(idx, { formatExternal: e.target.checked })
                                }
                                className="w-4 h-4 rounded border-slate-300 text-blue-700"
                              />
                              <span>หน่วยงานภายนอก รพ.</span>
                            </label>
                          </div>
                        </div>

                        <div>
                          <div className="text-[16px] font-medium text-slate-700 mb-1.5">
                            เหตุผลการพัฒนา
                          </div>
                          <div className="space-y-1.5">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={bool(item.reasonServicePlan)}
                                onChange={(e) =>
                                  updateItem(idx, { reasonServicePlan: e.target.checked })
                                }
                                className="w-4 h-4 rounded border-slate-300 text-blue-700"
                              />
                              <span>Service Plan</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={bool(item.reasonStrategy)}
                                onChange={(e) =>
                                  updateItem(idx, { reasonStrategy: e.target.checked })
                                }
                                className="w-4 h-4 rounded border-slate-300 text-blue-700"
                              />
                              <span>แผนยุทธศาสตร์</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={bool(item.reasonProblem)}
                                onChange={(e) =>
                                  updateItem(idx, { reasonProblem: e.target.checked })
                                }
                                className="w-4 h-4 rounded border-slate-300 text-blue-700"
                              />
                              <span>สภาพปัญหาในหน่วยงาน</span>
                            </label>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[16px] font-medium text-slate-700 mb-1.5">
                          หมายเหตุ
                        </label>
                        <input
                          type="text"
                          value={str(item.note)}
                          onChange={(e) => updateItem(idx, { note: e.target.value })}
                          placeholder="หมายเหตุเพิ่มเติม"
                          className={inputClass}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {planType !== 'plan1_action' && !readOnly && details.items.length < MAX_PLAN_ITEMS && (
            <div className="pt-1">
              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[16px] font-medium text-blue-700 bg-white border border-blue-200 rounded-lg hover:bg-blue-50 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>เพิ่มรายการ</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ReadOnlyPlanTable({ planType, items }: { planType: PlanType; items: PlanItemMap[] }) {
  const str = (val: unknown) => (val === undefined || val === null || val === '' ? '-' : String(val));
  const num = (val: unknown) => {
    const n = Number(val ?? 0);
    return Number.isFinite(n) ? n : 0;
  };

  if (planType === 'plan1_action') {
    return (
      <div className="space-y-3">
        {items.map((item, idx) => (
          <div key={idx} className="bg-white border border-slate-200 rounded-lg p-4 text-[16px] leading-snug space-y-2.5">
            <div className="font-semibold text-slate-900 pb-2 border-b border-slate-100">
              กิจกรรมที่ {idx + 1}. {str(item.activityName)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {idx === 0 && (
                <>
                  <div>
                    <span className="text-slate-500 block">หลักการและเหตุผล</span>
                    <p className="text-slate-800 whitespace-pre-line mt-0.5">{str(item.rationale)}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 block">วัตถุประสงค์</span>
                    <p className="text-slate-800 whitespace-pre-line mt-0.5">{str(item.objectives)}</p>
                  </div>
                </>
              )}
              <div>
                <span className="text-slate-500 block">
                  {idx === 0 ? 'พื้นที่เป้าหมาย / กลุ่มเป้าหมาย' : 'กลุ่มเป้าหมาย'}
                </span>
                <p className="text-slate-800 mt-0.5">
                  {idx === 0 ? `${str(item.targetArea)} · ` : ''}
                  {str(item.targetGroup)}
                </p>
              </div>
              <div>
                <span className="text-slate-500 block">ระยะเวลา / งบประมาณ / แหล่งงบ</span>
                <p className="text-slate-800 mt-0.5">
                  {str(item.duration)} ·{' '}
                  <span className="font-mono tabular-nums font-medium">
                    {formatCurrencyTHB(num(item.budgetAmount))} บ.
                  </span>{' '}
                  ({str(item.budgetSource)})
                </p>
                {item.budgetDetail && (
                  <div className="mt-1 text-xs text-slate-700 whitespace-pre-line bg-slate-50 p-2 rounded border border-slate-200">
                    <span className="font-semibold text-slate-600 block mb-0.5">รายละเอียดงบประมาณ:</span>
                    {str(item.budgetDetail)}
                  </div>
                )}
              </div>
              {idx === 0 && (
                <>
                  <div>
                    <span className="text-slate-500 block">ผลผลิต / ผลลัพธ์</span>
                    <p className="text-slate-800 whitespace-pre-line mt-0.5">
                      ผลผลิต: {str(item.outputs)}
                      {'\n'}ผลลัพธ์: {str(item.outcomes)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 block">KPI ตัวชี้วัด / วิธีประเมินผล</span>
                    <p className="text-slate-800 whitespace-pre-line mt-0.5">
                      KPI: {str(item.kpi)}
                      {'\n'}ประเมินผล: {str(item.evalMethod)}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (planType === 'plan2_office_equip' || planType === 'plan3_office_equip_2') {
    return (
      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-left border-collapse text-[16px] leading-snug">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="py-2 px-3">ลำดับ</th>
              <th className="py-2 px-3">รายการ</th>
              <th className="py-2 px-3">หน่วยนับ</th>
              <th className="py-2 px-3 text-right">จำนวน</th>
              <th className="py-2 px-3 text-right">ราคา/หน่วย</th>
              <th className="py-2 px-3 text-right">รวมเงิน</th>
              <th className="py-2 px-3">คำชี้แจงและเหตุผล</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item, idx) => (
              <tr key={idx}>
                <td className="py-2 px-3 font-mono">{idx + 1}</td>
                <td className="py-2 px-3 font-medium text-slate-900">{str(item.itemName)}</td>
                <td className="py-2 px-3">{str(item.unit)}</td>
                <td className="py-2 px-3 text-right font-mono tabular-nums">{num(item.quantity)}</td>
                <td className="py-2 px-3 text-right font-mono tabular-nums">
                  {formatCurrencyTHB(num(item.unitPrice))}
                </td>
                <td className="py-2 px-3 text-right font-mono tabular-nums font-medium">
                  {formatCurrencyTHB(num(item.totalAmount))}
                </td>
                <td className="py-2 px-3 text-slate-700">{str(item.reason)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (planType === 'plan4_construction' || planType === 'plan5_medical_equip') {
    return (
      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-left border-collapse text-[16px] leading-snug">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="py-2 px-2.5">ลำดับ</th>
              <th className="py-2 px-2.5">ปี งปม.</th>
              <th className="py-2 px-2.5">รายการ</th>
              <th className="py-2 px-2.5">กบรส. / รหัส</th>
              <th className="py-2 px-2.5 text-right">จำนวน</th>
              <th className="py-2 px-2.5 text-right">รวมเงิน</th>
              <th className="py-2 px-2.5">ประเภทจัดหา / ของเดิม / สภาพ</th>
              <th className="py-2 px-2.5">เหตุผลและความจำเป็น</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item, idx) => (
              <tr key={idx} className="align-top">
                <td className="py-2 px-2.5 font-mono">{idx + 1}</td>
                <td className="py-2 px-2.5 font-mono">{str(item.budgetYear)}</td>
                <td className="py-2 px-2.5 font-medium text-slate-900">{str(item.itemName)}</td>
                <td className="py-2 px-2.5">
                  <div>{str(item.inGbrs)}</div>
                  {item.assetCode ? <div className="font-mono text-slate-500">{str(item.assetCode)}</div> : null}
                </td>
                <td className="py-2 px-2.5 text-right font-mono tabular-nums">{num(item.quantity)}</td>
                <td className="py-2 px-2.5 text-right font-mono tabular-nums font-medium">
                  {formatCurrencyTHB(num(item.totalAmount))}
                </td>
                <td className="py-2 px-2.5 text-slate-700">
                  <div>{item.isNewPurchase ? 'ซื้อใหม่' : 'ทดแทนของเดิม'}</div>
                  {!item.isNewPurchase && (
                    <div className="text-[16px] text-slate-500">
                      เดิม {str(item.existingCount)} · ปี {str(item.purchaseYear)} · {str(item.existingAssetNo)} · {str(item.condition)}
                    </div>
                  )}
                </td>
                <td className="py-2 px-2.5 text-slate-700">{str(item.reason)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (planType === 'plan6_computer_equip') {
    return (
      <div className="space-y-3">
        {items.map((item, idx) => {
          const quarters = [
            item.quarter1 ? 'Q1' : '',
            item.quarter2 ? 'Q2' : '',
            item.quarter3 ? 'Q3' : '',
            item.quarter4 ? 'Q4' : '',
          ]
            .filter(Boolean)
            .join(', ');

          return (
            <div key={idx} className="bg-white border border-slate-200 rounded-lg p-3.5 text-[16px] leading-snug space-y-2">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <span className="font-semibold text-slate-900">
                  {idx + 1}. {str(item.itemName)} (ปี งปม. {str(item.budgetYear)})
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatCurrencyTHB(num(item.totalAmount))} บ.
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-slate-700">
                <div>
                  ความคุ้มค่า: ผู้ใช้ {num(item.userCount)} คน · เดิม {num(item.existingDeviceCount)} · {str(item.usagePeriod)}
                </div>
                <div>
                  ขอใหม่ {num(item.newQuantity)} ({formatCurrencyTHB(num(item.unitPrice))}/หน่วย) · ทดแทน {num(item.replaceQuantity)}
                </div>
                <div>
                  ไตรมาสที่ใช้งาน: {quarters || '-'} · สภาพเดิม: {str(item.condition)}
                </div>
              </div>
              <div className="text-slate-600">เหตุผลและความจำเป็น: {str(item.reason)}</div>
            </div>
          );
        })}
      </div>
    );
  }

  // plan7_hr_dev
  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
      <table className="w-full text-left border-collapse text-[16px] leading-snug">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <th className="py-2 px-2.5">ลำดับ</th>
            <th className="py-2 px-2.5">หมวด / หลักสูตร</th>
            <th className="py-2 px-2.5">ระยะเวลา / จำนวนคน</th>
            <th className="py-2 px-2.5 text-right">งบประมาณ</th>
            <th className="py-2 px-2.5">รูปแบบ / เหตุผลการพัฒนา</th>
            <th className="py-2 px-2.5">หมายเหตุ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((item, idx) => {
            const formats = [
              item.formatSelf ? 'หน่วยงานจัดเอง' : '',
              item.formatHospital ? 'ให้ รพ.จัด' : '',
              item.formatExternal ? 'ภายนอก รพ.' : '',
            ]
              .filter(Boolean)
              .join(', ');
            const reasons = [
              item.reasonServicePlan ? 'Service Plan' : '',
              item.reasonStrategy ? 'แผนยุทธศาสตร์' : '',
              item.reasonProblem ? 'สภาพปัญหาในหน่วยงาน' : '',
            ]
              .filter(Boolean)
              .join(', ');
            return (
              <tr key={idx} className="align-top">
                <td className="py-2 px-2.5 font-mono">{idx + 1}</td>
                <td className="py-2 px-2.5">
                  <div className="text-[16px] text-slate-500">{str(item.category)}</div>
                  <div className="font-medium text-slate-900">{str(item.courseTitle)}</div>
                  {item.traineeNames ? (
                    <div className="text-[16px] text-slate-600 mt-0.5">
                      ผู้อบรม: {str(item.traineeNames)}
                    </div>
                  ) : null}
                </td>
                <td className="py-2 px-2.5">
                  <div>{str(item.duration)}</div>
                  <div className="font-mono">{num(item.traineeCount)} คน</div>
                </td>
                <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                  <div className="font-medium text-slate-900">
                    {formatCurrencyTHB(num(item.budgetAmount))}
                  </div>
                  <div className="text-[16px] text-slate-500">{str(item.budgetSource)}</div>
                </td>
                <td className="py-2 px-2.5 text-slate-700">
                  <div>รูปแบบ: {formats || '-'}</div>
                  <div>เหตุผล: {reasons || '-'}</div>
                </td>
                <td className="py-2 px-2.5 text-slate-700">{str(item.note)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
