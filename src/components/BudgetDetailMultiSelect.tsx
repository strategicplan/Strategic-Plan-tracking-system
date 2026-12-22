import { Fragment, useId, useMemo, useState } from 'react';
import { BUDGET_DETAIL_OPTIONS } from '../data/planTemplates';
import { formatCurrencyTHB } from '../types/project';

interface ParsedBudgetTemplate {
  template: string;
  literals: string[];
  dots: string[];
  regex: RegExp;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const PARSED_TEMPLATES: ParsedBudgetTemplate[] = BUDGET_DETAIL_OPTIONS.map((template) => {
  const segments = template.split(/(\.{2,})/);
  const literals: string[] = [];
  const dots: string[] = [];
  let pattern = '^';
  segments.forEach((seg, idx) => {
    if (idx % 2 === 0) {
      literals.push(seg);
      pattern += escapeRegExp(seg);
    } else {
      dots.push(seg);
      pattern += '(.*?)';
    }
  });
  pattern += '$';
  return {
    template,
    literals,
    dots,
    regex: new RegExp(pattern),
  };
});

interface MatchedBudgetItem {
  template: string;
  literals: string[];
  dots: string[];
  values: string[];
}

function matchBudgetDetailTemplate(itemText: string): MatchedBudgetItem | null {
  for (const parsed of PARSED_TEMPLATES) {
    if (parsed.dots.length === 0) {
      if (itemText === parsed.template) {
        return {
          template: parsed.template,
          literals: parsed.literals,
          dots: parsed.dots,
          values: [],
        };
      }
      continue;
    }
    if (parsed.template === BUDGET_DETAIL_OPTIONS[2] && itemText === 'ค่าวัสดุ/อุปกรณ์') {
      return {
        template: parsed.template,
        literals: parsed.literals,
        dots: parsed.dots,
        values: [''],
      };
    }
    const match = itemText.match(parsed.regex);
    if (match) {
      const values = parsed.dots.map((_, idx) => {
        const raw = match[idx + 1] ?? '';
        return /^\.{2,}$/.test(raw) ? '' : raw;
      });
      return {
        template: parsed.template,
        literals: parsed.literals,
        dots: parsed.dots,
        values,
      };
    }
  }
  return null;
}

function buildBudgetDetailText(matched: MatchedBudgetItem, nextValues: string[]): string {
  let result = '';
  for (let i = 0; i < matched.literals.length; i += 1) {
    result += matched.literals[i];
    if (i < matched.dots.length) {
      const val = (nextValues[i] ?? '').trim();
      result += val !== '' ? val : matched.dots[i];
    }
  }
  return result;
}

const THAI_DIGIT_MAP: Record<string, string> = {
  '๐': '0',
  '๑': '1',
  '๒': '2',
  '๓': '3',
  '๔': '4',
  '๕': '5',
  '๖': '6',
  '๗': '7',
  '๘': '8',
  '๙': '9',
};

function parseNumericSlot(raw: string | undefined): number {
  if (!raw) return 0;
  const arabic = raw.replace(/[๐-๙]/g, (ch) => THAI_DIGIT_MAP[ch] ?? ch).replace(/,/g, '').trim();
  if (!arabic) return 0;
  const num = Number(arabic);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

const SPEAKER_FEE_TEMPLATE = BUDGET_DETAIL_OPTIONS[10];

const BUDGET_AMOUNT_FORMULAS = new Map<string, (vals: number[]) => number>([
  [BUDGET_DETAIL_OPTIONS[0], (v) => v[0] * v[1] * v[2]],
  [BUDGET_DETAIL_OPTIONS[1], (v) => v[0] * v[1] * v[2]],
  [BUDGET_DETAIL_OPTIONS[2], (v) => v[0]],
  [BUDGET_DETAIL_OPTIONS[3], (v) => v[0] * v[1] * v[2]],
  [BUDGET_DETAIL_OPTIONS[4], (v) => v[0]],
  [SPEAKER_FEE_TEMPLATE, (v) => (v[2] > 0 ? v[2] : v[0] * v[1])],
  [BUDGET_DETAIL_OPTIONS[15], (v) => v[1] * v[2] * v[3]],
  [BUDGET_DETAIL_OPTIONS[20], (v) => v[0] * v[1] * v[2]],
  [BUDGET_DETAIL_OPTIONS[21], (v) => v[0] * v[1] * v[2]],
]);

export function calculateBudgetDetailItemAmount(itemText: string): number {
  const matched = matchBudgetDetailTemplate(itemText);
  if (!matched) return 0;
  const formula = BUDGET_AMOUNT_FORMULAS.get(matched.template);
  if (!formula) return 0;
  const numericValues = matched.values.map((v) => parseNumericSlot(v));
  const raw = formula(numericValues);
  return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) / 100 : 0;
}

export function calculateBudgetDetailTotal(raw: string | undefined | null): number {
  const items = parseBudgetDetailItems(raw);
  const total = items.reduce((sum, item) => sum + calculateBudgetDetailItemAmount(item), 0);
  return Math.round(total * 100) / 100;
}

export function parseBudgetDetailItems(raw: string | undefined | null): string[] {
  if (!raw || !raw.trim()) return [];
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const items: string[] = [];
  for (const line of lines) {
    // Strip leading number prefixes like "1. ", "1) ", "ข้อ 1. "
    const cleaned = line.replace(/^(\d+[\.\)]\s*|ข้อ\s*\d+[\.\:]\s*)/, '').trim();
    if (cleaned) {
      items.push(cleaned);
    }
  }
  return items;
}

export function formatBudgetDetailItems(items: string[]): string {
  if (items.length === 0) return '';
  return items.map((item, idx) => `${idx + 1}. ${item}`).join('\n');
}

interface BudgetDetailMultiSelectProps {
  value: string;
  onChange: (nextValue: string, calculatedTotal: number) => void;
  className?: string;
  selectClassName?: string;
  compact?: boolean;
  disabled?: boolean;
}

export function BudgetDetailMultiSelect({
  value,
  onChange,
  className = '',
  selectClassName = '',
  compact = false,
  disabled = false,
}: BudgetDetailMultiSelectProps) {
  const selectId = useId();
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [customText, setCustomText] = useState('');

  const selectedItems = useMemo(() => parseBudgetDetailItems(value), [value]);
  const itemAmounts = useMemo(
    () => selectedItems.map((item) => calculateBudgetDetailItemAmount(item)),
    [selectedItems]
  );
  const totalCalculatedAmount = useMemo(
    () => Math.round(itemAmounts.reduce((sum, a) => sum + a, 0) * 100) / 100,
    [itemAmounts]
  );

  const emitChange = (nextItems: string[]) => {
    const formatted = formatBudgetDetailItems(nextItems);
    const nextTotal = calculateBudgetDetailTotal(formatted);
    onChange(formatted, nextTotal);
  };

  const findSelectedIndexForOption = (optionText: string): number =>
    selectedItems.findIndex((item) => {
      if (item === optionText) return true;
      const matched = matchBudgetDetailTemplate(item);
      return matched?.template === optionText;
    });

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selected = e.target.value;
    if (!selected) return;

    const existingIdx = findSelectedIndexForOption(selected);
    if (existingIdx !== -1) {
      const next = selectedItems.filter((_, idx) => idx !== existingIdx);
      emitChange(next);
    } else {
      // Append as the next numbered item in order
      const next = [...selectedItems, selected];
      emitChange(next);
    }
    e.target.value = '';
  };

  const handleToggleItem = (itemText: string) => {
    const existingIdx = findSelectedIndexForOption(itemText);
    if (existingIdx !== -1) {
      const next = selectedItems.filter((_, idx) => idx !== existingIdx);
      emitChange(next);
    } else {
      const next = [...selectedItems, itemText];
      emitChange(next);
    }
  };

  const handleSlotChange = (itemIndex: number, slotIndex: number, rawInput: string) => {
    const numericOnly = rawInput.replace(/[^0-9.,๐-๙]/g, '');
    const currentText = selectedItems[itemIndex];
    if (currentText === undefined) return;
    const matched = matchBudgetDetailTemplate(currentText);
    if (!matched) return;
    const nextValues = [...matched.values];
    nextValues[slotIndex] = numericOnly;

    if (matched.template === SPEAKER_FEE_TEMPLATE && (slotIndex === 0 || slotIndex === 1)) {
      const hours = parseNumericSlot(nextValues[0]);
      const rate = parseNumericSlot(nextValues[1]);
      if (hours > 0 && rate > 0) {
        nextValues[2] = String(Math.round(hours * rate * 100) / 100);
      } else if (!nextValues[0] && !nextValues[1]) {
        nextValues[2] = '';
      }
    }

    const rebuilt = buildBudgetDetailText(matched, nextValues);
    const nextItems = selectedItems.map((it, idx) => (idx === itemIndex ? rebuilt : it));
    emitChange(nextItems);
  };

  const handleRemoveItem = (indexToRemove: number) => {
    const next = selectedItems.filter((_, idx) => idx !== indexToRemove);
    emitChange(next);
  };

  const handleMoveItem = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= selectedItems.length) return;
    const next = [...selectedItems];
    const temp = next[index];
    next[index] = next[targetIndex];
    next[targetIndex] = temp;
    emitChange(next);
  };

  const handleAddCustom = () => {
    const trimmed = customText.trim();
    if (!trimmed) return;
    if (!selectedItems.includes(trimmed)) {
      const next = [...selectedItems, trimmed];
      emitChange(next);
    }
    setCustomText('');
  };

  const filteredOptions = useMemo(() => {
    if (!searchQuery.trim()) return BUDGET_DETAIL_OPTIONS;
    const q = searchQuery.toLowerCase();
    return BUDGET_DETAIL_OPTIONS.filter((opt) => opt.toLowerCase().includes(q));
  }, [searchQuery]);

  // Combine default options and any custom items (not matching a built-in template)
  const allKnownOptions = useMemo(() => {
    const customOnly = selectedItems.filter((item) => !matchBudgetDetailTemplate(item));
    return [...customOnly, ...BUDGET_DETAIL_OPTIONS];
  }, [selectedItems]);

  return (
    <div className={`space-y-1.5 ${className}`}>
      {/* Selected Items List with Sequence Badges & Inline Numeric Inputs */}
      {selectedItems.length > 0 && (
        <div
          className={`bg-blue-50/70 border border-blue-200 rounded-lg ${
            compact ? 'p-2 space-y-1.5' : 'p-3 space-y-2'
          }`}
        >
          <div
            className={`flex items-center justify-between text-slate-700 ${
              compact ? 'text-xs' : 'text-[15px]'
            }`}
          >
            <span className="font-semibold">
              รายการที่เลือก ({selectedItems.length} รายการตามลำดับ):
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange('', 0)}
              className={`${
                compact ? 'text-[11px]' : 'text-sm'
              } text-rose-600 hover:text-rose-800 disabled:opacity-50 transition-colors`}
            >
              ล้างทั้งหมด
            </button>
          </div>

          <div
            className={`${
              compact ? 'space-y-1.5 max-h-60' : 'space-y-2 max-h-80'
            } overflow-y-auto pr-0.5`}
          >
            {selectedItems.map((itemText, i) => {
              const matched = matchBudgetDetailTemplate(itemText);
              const hasSlots = Boolean(matched && matched.dots.length > 0);
              const itemAmount = itemAmounts[i] ?? 0;
              return (
                <div
                  key={i}
                  className={`flex items-start justify-between bg-white border border-slate-200 rounded shadow-2xs ${
                    compact
                      ? 'gap-1.5 text-xs px-2 py-1.5'
                      : 'gap-2.5 text-[16px] px-3 py-2.5'
                  }`}
                >
                  <span className="font-bold text-blue-700 font-mono shrink-0 pt-0.5">
                    {i + 1}.
                  </span>
                  {hasSlots && matched ? (
                    <div className="text-slate-800 flex-1 leading-relaxed break-words">
                      <div className="leading-relaxed">
                        {matched.literals.map((lit, litIdx) => (
                          <Fragment key={litIdx}>
                            <span>{lit}</span>
                            {litIdx < matched.dots.length && (
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={disabled}
                                value={matched.values[litIdx] ?? ''}
                                onChange={(e) => handleSlotChange(i, litIdx, e.target.value)}
                                placeholder="......"
                                aria-label={`กรอกตัวเลขช่องที่ ${litIdx + 1} ของข้อ ${i + 1}`}
                                className={`inline-block mx-1 my-0.5 text-center font-mono text-slate-900 bg-blue-50/50 border border-blue-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-600 focus:bg-white disabled:bg-slate-100 disabled:text-slate-500 ${
                                  compact
                                    ? 'w-16 px-1.5 py-0.5 text-xs'
                                    : 'w-20 px-2 py-0.5 text-[15px]'
                                }`}
                              />
                            )}
                          </Fragment>
                        ))}
                      </div>
                      {itemAmount > 0 && (
                        <div
                          className={`mt-1.5 font-mono font-semibold text-emerald-700 tabular-nums ${
                            compact ? 'text-[11px]' : 'text-sm'
                          }`}
                        >
                          รวมเป็นเงิน {formatCurrencyTHB(itemAmount)} บาท
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-slate-800 flex-1 leading-relaxed break-words">
                      {itemText}
                    </span>
                  )}
                  <div className="flex items-center gap-1 shrink-0 ml-1 pt-0.5">
                    {i > 0 && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleMoveItem(i, 'up')}
                        title="เลื่อนขึ้น"
                        className={`text-slate-400 hover:text-slate-800 p-0.5 ${
                          compact ? 'text-[10px]' : 'text-xs'
                        }`}
                      >
                        ▲
                      </button>
                    )}
                    {i < selectedItems.length - 1 && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleMoveItem(i, 'down')}
                        title="เลื่อนลง"
                        className={`text-slate-400 hover:text-slate-800 p-0.5 ${
                          compact ? 'text-[10px]' : 'text-xs'
                        }`}
                      >
                        ▼
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleRemoveItem(i)}
                      title="ลบรายการนี้"
                      className={`text-slate-400 hover:text-rose-600 p-0.5 font-bold ${
                        compact ? 'text-xs' : 'text-sm'
                      }`}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {totalCalculatedAmount > 0 && (
            <div
              className={`flex items-center justify-between pt-2 border-t border-blue-200/80 ${
                compact ? 'text-xs' : 'text-[15px]'
              }`}
            >
              <span className="font-medium text-slate-700">ยอดรวมที่คำนวณได้:</span>
              <span className="font-mono font-bold tabular-nums text-blue-800">
                {formatCurrencyTHB(totalCalculatedAmount)} บาท
              </span>
            </div>
          )}
        </div>
      )}

      {/* Main Select Dropdown (Matches CSS selector in Focus Mode) */}
      <select
        id={selectId}
        aria-label="รายละเอียดดังนี้"
        value=""
        onChange={handleSelectChange}
        disabled={disabled}
        className={
          selectClassName ||
          'w-full text-[16px] text-slate-900 bg-white border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer'
        }
      >
        <option value="">
          {selectedItems.length === 0
            ? '-- เลือกรายละเอียด (เลือกได้หลายข้อ) --'
            : `+ เลือกเพิ่มเป็นลำดับที่ ${selectedItems.length + 1}...`}
        </option>
        {allKnownOptions.map((opt) => {
          const orderIndex = findSelectedIndexForOption(opt);
          const isSelected = orderIndex !== -1;
          return (
            <option key={opt} value={opt}>
              {isSelected ? `✓ [ลำดับที่ ${orderIndex + 1}] ${opt}` : opt}
            </option>
          );
        })}
      </select>

      {/* Quick Toggle for Multi-select Checklist Panel */}
      <div
        className={`flex items-center justify-between text-slate-500 pt-0.5 ${
          compact ? 'text-xs' : 'text-sm'
        }`}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={() => setIsPanelOpen(!isPanelOpen)}
          className="text-blue-700 hover:text-blue-900 font-medium inline-flex items-center gap-1 transition-colors"
        >
          <span>{isPanelOpen ? '▲ ซ่อนแผงเลือกหลายข้อ' : '▼ เปิดแผงเลือกหลายข้อพร้อมกัน'}</span>
          <span className="text-slate-500 font-mono">({selectedItems.length}/{BUDGET_DETAIL_OPTIONS.length})</span>
        </button>

        {selectedItems.length > 0 && !compact && (
          <span className="text-xs text-slate-400">
            เลือกได้หลายข้อตามลำดับ 1, 2, ...
          </span>
        )}
      </div>

      {/* Checklist Panel */}
      {isPanelOpen && (
        <div
          className={`border border-slate-200 rounded-lg p-3 bg-slate-50 space-y-2.5 ${
            compact ? 'text-xs' : 'text-[15px]'
          }`}
        >
          <input
            type="text"
            placeholder="ค้นหารายละเอียด..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-600 ${
              compact ? 'text-xs' : 'text-sm'
            }`}
          />

          <div className="max-h-64 overflow-y-auto space-y-1 divide-y divide-slate-100">
            {filteredOptions.map((opt) => {
              const orderIndex = findSelectedIndexForOption(opt);
              const isSelected = orderIndex !== -1;
              return (
                <label
                  key={opt}
                  className={`flex items-start gap-2.5 p-2 rounded cursor-pointer transition-colors ${
                    isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-100'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    disabled={disabled}
                    onChange={() => handleToggleItem(opt)}
                    className="mt-1 rounded border-slate-300 text-blue-700 focus:ring-blue-600 shrink-0"
                  />
                  <div className="flex-1 leading-relaxed">
                    <span className="text-slate-800">{opt}</span>
                  </div>
                  {isSelected && (
                    <span className="shrink-0 px-2 py-0.5 text-xs font-bold font-mono text-blue-700 bg-blue-100 rounded-full">
                      ลำดับที่ {orderIndex + 1}
                    </span>
                  )}
                </label>
              );
            })}
          </div>

          {/* Custom text input */}
          <div className="pt-2 border-t border-slate-200 flex gap-1.5">
            <input
              type="text"
              placeholder="ระบุข้อความอื่นๆ เพิ่มเติม..."
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustom();
                }
              }}
              className="flex-1 px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
            <button
              type="button"
              disabled={disabled || !customText.trim()}
              onClick={handleAddCustom}
              className="px-2.5 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded transition-colors"
            >
              เพิ่ม
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
