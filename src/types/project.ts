import type { PlanDetails, PlanType } from '../data/planTemplates';

export type StepStatus = 'pending' | 'in_progress' | 'completed' | 'returned';

export type OverallStatus = 'in_progress' | 'returned' | 'completed' | 'archived';

export interface WorkflowStep {
  status: StepStatus;
  date: string;
  note: string;
}

export type StepKey =
  | 'step3_projectApproval'
  | 'step4_finance'
  | 'step5_legal'
  | 'step6_director'
  | 'step7_ssj'
  | 'step8_unitReturn1'
  | 'step9_operationApproval'
  | 'step10_unitReturn2'
  | 'step11_financialSummary';

export interface ProjectRecord {
  id: string;
  ownerId: string;
  projectName: string;
  projectCode: string;
  missionGroup: string;
  responsibleUnit: string;
  submitterName: string;
  planType: PlanType;
  planDetails: PlanDetails;
  fiscalYear: string;
  budgetAmount: number;
  step3_projectApproval: WorkflowStep;
  step4_finance: WorkflowStep;
  step5_legal: WorkflowStep;
  step6_director: WorkflowStep;
  step7_ssj: WorkflowStep;
  step8_unitReturn1: WorkflowStep;
  step9_operationApproval: WorkflowStep;
  step10_unitReturn2: WorkflowStep;
  step11_financialSummary: WorkflowStep;
  submittedFinanceAmount: number;
  financeReceivedDate: string;
  overallStatus: OverallStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ProjectDraft = Omit<ProjectRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

export interface StepDefinition {
  key: StepKey;
  number: number;
  label: string;
  shortLabel: string;
  description: string;
  notePlaceholder: string;
}

export const STEP_DEFINITIONS: StepDefinition[] = [
  {
    key: 'step3_projectApproval',
    number: 1,
    label: 'ขออนุมัติโครงการ/แผนงาน',
    shortLabel: 'ขออนุมัติฯ',
    description: 'จัดทำและส่งเรื่องขออนุมัติโครงการ/แผนงานเข้าระบบ',
    notePlaceholder: 'เลขที่หนังสือขออนุมัติ / ผู้รับผิดชอบ',
  },
  {
    key: 'step4_finance',
    number: 2,
    label: 'การเงิน',
    shortLabel: 'การเงิน',
    description: 'กลุ่มงานการเงินตรวจสอบความถูกต้องด้านงบประมาณและหมวดรายจ่าย',
    notePlaceholder: 'ความเห็นการเงิน / ผู้ตรวจสอบ',
  },
  {
    key: 'step5_legal',
    number: 3,
    label: 'นิติกร',
    shortLabel: 'นิติกร',
    description: 'นิติกรตรวจสอบความถูกต้องตามระเบียบและข้อกฎหมาย',
    notePlaceholder: 'ความเห็นนิติกร / เลขรับเรื่อง',
  },
  {
    key: 'step6_director',
    number: 4,
    label: 'ผอ. อนุมัติ',
    shortLabel: 'ผอ. อนุมัติ',
    description: 'ผู้อำนวยการพิจารณาลงนามอนุมัติแผนงาน/โครงการ',
    notePlaceholder: 'ผลการพิจารณา / วันที่ลงนาม',
  },
  {
    key: 'step7_ssj',
    number: 5,
    label: 'สสจ.',
    shortLabel: 'สสจ.',
    description: 'สำนักงานสาธารณสุขจังหวัดพิจารณาและอนุมัติตามลำดับขั้น',
    notePlaceholder: 'เลขรับ สสจ. / สถานะการส่งต่อ',
  },
  {
    key: 'step8_unitReturn1',
    number: 6,
    label: 'หน่วยงานรับคืน (อนุมัติโครงการ)',
    shortLabel: 'รับคืน (1)',
    description: 'หน่วยงานเจ้าของเรื่องรับเอกสารโครงการที่อนุมัติแล้วคืน',
    notePlaceholder: 'ชื่อผู้รับคืน / หน่วยงานที่รับเอกสาร',
  },
  {
    key: 'step9_operationApproval',
    number: 7,
    label: 'ขออนุมัติดำเนินการ',
    shortLabel: 'ขอดำเนินการ',
    description: 'ยื่นเรื่องขออนุมัติดำเนินการตามแผนงาน/โครงการที่ได้รับอนุมัติ',
    notePlaceholder: 'เลขที่บันทึกขออนุมัติดำเนินการ',
  },
  {
    key: 'step10_unitReturn2',
    number: 8,
    label: 'หน่วยงานรับคืน (ดำเนินการ)',
    shortLabel: 'รับคืน (2)',
    description: 'หน่วยงานรับเอกสารอนุมัติดำเนินการคืนเพื่อจัดกิจกรรม/จัดซื้อจัดจ้าง',
    notePlaceholder: 'ชื่อผู้รับคืน / วันที่รับเอกสารไปดำเนินการ',
  },
  {
    key: 'step11_financialSummary',
    number: 9,
    label: 'ส่งสรุปการเงิน',
    shortLabel: 'สรุปการเงิน',
    description: 'รวบรวมหลักฐานการเบิกจ่ายและส่งสรุปผลการดำเนินงานให้กลุ่มงานการเงิน',
    notePlaceholder: 'เลขที่หนังสือนำส่งสรุปการเงิน / หมายเหตุ',
  },
];

export const BLUEPRINT_LIMITS = {
  projectName: 300,
  projectCode: 60,
  missionGroup: 150,
  responsibleUnit: 150,
  submitterName: 120,
  fiscalYear: 10,
  date: 20,
  note: 300,
  maxAmount: 10_000_000_000,
} as const;

export const STEP_STATUS_META: Record<
  StepStatus,
  { label: string; shortLabel: string; textClass: string; surfaceClass: string; borderClass: string }
> = {
  pending: {
    label: 'รอดำเนินการ',
    shortLabel: 'รอ',
    textClass: 'text-slate-600',
    surfaceClass: 'bg-slate-100',
    borderClass: 'border-slate-200',
  },
  in_progress: {
    label: 'กำลังดำเนินการ',
    shortLabel: 'กำลังทำ',
    textClass: 'text-amber-700',
    surfaceClass: 'bg-amber-50',
    borderClass: 'border-amber-200',
  },
  completed: {
    label: 'เสร็จสิ้น/ผ่าน',
    shortLabel: 'ผ่าน',
    textClass: 'text-emerald-700',
    surfaceClass: 'bg-emerald-50',
    borderClass: 'border-emerald-200',
  },
  returned: {
    label: 'ส่งกลับแก้ไข',
    shortLabel: 'แก้ไข',
    textClass: 'text-rose-700',
    surfaceClass: 'bg-rose-50',
    borderClass: 'border-rose-200',
  },
};

export const OVERALL_STATUS_META: Record<
  OverallStatus,
  { label: string; textClass: string; surfaceClass: string; borderClass: string }
> = {
  in_progress: {
    label: 'อยู่ระหว่างดำเนินการ',
    textClass: 'text-amber-800',
    surfaceClass: 'bg-amber-50',
    borderClass: 'border-amber-200',
  },
  returned: {
    label: 'ส่งกลับแก้ไข',
    textClass: 'text-rose-700',
    surfaceClass: 'bg-rose-50',
    borderClass: 'border-rose-200',
  },
  completed: {
    label: 'ส่งสรุปการเงินแล้ว',
    textClass: 'text-emerald-700',
    surfaceClass: 'bg-emerald-50',
    borderClass: 'border-emerald-200',
  },
  archived: {
    label: 'ปิดงานเข้าแฟ้มถาวร',
    textClass: 'text-slate-700',
    surfaceClass: 'bg-slate-100',
    borderClass: 'border-slate-300',
  },
};

export function createEmptyStep(): WorkflowStep {
  return { status: 'pending', date: '', note: '' };
}

export function deriveOverallStatus(
  draft: Pick<
    ProjectDraft,
    | 'step3_projectApproval'
    | 'step4_finance'
    | 'step5_legal'
    | 'step6_director'
    | 'step7_ssj'
    | 'step8_unitReturn1'
    | 'step9_operationApproval'
    | 'step10_unitReturn2'
    | 'step11_financialSummary'
    | 'overallStatus'
  >,
  preserveArchived = false
): OverallStatus {
  if (preserveArchived && draft.overallStatus === 'archived') {
    return 'archived';
  }
  const steps = STEP_DEFINITIONS.map((def) => draft[def.key]);
  if (steps.some((s) => s.status === 'returned')) {
    return 'returned';
  }
  if (draft.step11_financialSummary.status === 'completed') {
    return 'completed';
  }
  return 'in_progress';
}

export function getActiveStepInfo(project: ProjectRecord): {
  currentStep: StepDefinition | null;
  completedCount: number;
  totalSteps: number;
} {
  let completedCount = 0;
  let currentStep: StepDefinition | null = null;

  for (const def of STEP_DEFINITIONS) {
    const step = project[def.key];
    if (step.status === 'completed') {
      completedCount += 1;
    } else if (!currentStep) {
      currentStep = def;
    }
  }

  return {
    currentStep,
    completedCount,
    totalSteps: STEP_DEFINITIONS.length,
  };
}

export function formatCurrencyTHB(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatThaiDate(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return isoDate;
  }
  const beYear = year < 2400 ? year + 543 : year;
  const thaiMonths = [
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
  const monthLabel = thaiMonths[month - 1] ?? String(month);
  return `${day} ${monthLabel} ${beYear}`;
}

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
] as const;

function parseThaiMonthToken(token: string): number {
  const num = Number(token);
  if (Number.isFinite(num) && num >= 1 && num <= 12) return num;
  const idx = THAI_FULL_MONTHS.findIndex((m) => m === token.trim());
  return idx >= 0 ? idx + 1 : 0;
}

export function formatThaiSlashDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return isoDate;
  }
  const beYear = year < 2400 ? year + 543 : year;
  const monthName = THAI_FULL_MONTHS[month - 1];
  if (!monthName) return isoDate;
  return `${day} ${monthName} ${beYear}`;
}

export function formatThaiDurationDisplay(value: string): string {
  if (!value) return '';
  const trimmed = value.trim();
  const fullMatch = trimmed.match(/^(\d{1,2})[\/\s]+(\d{1,2})[\/\s]+(\d{4})$/);
  if (fullMatch) {
    const day = Number(fullMatch[1]);
    const month = Number(fullMatch[2]);
    const year = Number(fullMatch[3]);
    const beYear = Number.isFinite(year) && year < 2400 ? year + 543 : year;
    const monthName = THAI_FULL_MONTHS[month - 1];
    if (monthName && Number.isFinite(day) && day >= 1 && day <= 31) {
      return `${day} ${monthName} ${beYear}`;
    }
  }
  const myMatch = trimmed.match(/^(\d{1,2})[\/\s]+(\d{4})$/);
  if (myMatch) {
    const month = Number(myMatch[1]);
    const year = Number(myMatch[2]);
    const beYear = Number.isFinite(year) && year < 2400 ? year + 543 : year;
    const monthName = THAI_FULL_MONTHS[month - 1];
    if (monthName) {
      return `${monthName} ${beYear}`;
    }
  }
  return trimmed;
}

export function parseThaiSlashDateToIso(value: string): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const monthPattern = THAI_FULL_MONTHS.join('|');
  const thaiNameMatch = trimmed.match(new RegExp(`(\\d{1,2})\\s+(${monthPattern})\\s+(\\d{4})`));
  if (thaiNameMatch) {
    const day = Number(thaiNameMatch[1]);
    const month = parseThaiMonthToken(thaiNameMatch[2]);
    let year = Number(thaiNameMatch[3]);
    if (Number.isFinite(day) && month >= 1 && month <= 12 && Number.isFinite(year)) {
      if (year >= 2400) year -= 543;
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const match = trimmed.match(/(\d{1,2})[\/\s]+(\d{1,2})[\/\s]+(\d{4})/);
  if (!match) return '';
  const day = Number(match[1]);
  const month = Number(match[2]);
  let year = Number(match[3]);
  if (!Number.isFinite(day) || !Number.isFinite(month) || !Number.isFinite(year)) {
    return '';
  }
  if (year >= 2400) {
    year -= 543;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return '';
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatThaiMonthYear(monthValue: string): string {
  if (!monthValue) return '';
  const parts = monthValue.split('-');
  if (parts.length !== 2) return monthValue;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return monthValue;
  }
  const beYear = year < 2400 ? year + 543 : year;
  const monthName = THAI_FULL_MONTHS[month - 1];
  return monthName ? `${monthName} ${beYear}` : monthValue;
}

export function parseThaiMonthYearToIso(value: string): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const monthPattern = THAI_FULL_MONTHS.join('|');
  const thaiNameMatch = trimmed.match(new RegExp(`(${monthPattern})\\s+(\\d{4})`));
  if (thaiNameMatch) {
    const month = parseThaiMonthToken(thaiNameMatch[1]);
    let year = Number(thaiNameMatch[2]);
    if (month >= 1 && month <= 12 && Number.isFinite(year)) {
      if (year >= 2400) year -= 543;
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
    }
  }
  const fullMatch = trimmed.match(/(\d{1,2})[\/\s]+(\d{1,2})[\/\s]+(\d{4})/);
  if (fullMatch) {
    const month = Number(fullMatch[2]);
    let year = Number(fullMatch[3]);
    if (Number.isFinite(month) && Number.isFinite(year) && month >= 1 && month <= 12) {
      if (year >= 2400) year -= 543;
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
    }
  }
  const monthYearMatch = trimmed.match(/(\d{1,2})[\/\s]+(\d{4})/);
  if (!monthYearMatch) return '';
  const month = Number(monthYearMatch[1]);
  let year = Number(monthYearMatch[2]);
  if (!Number.isFinite(month) || !Number.isFinite(year) || month < 1 || month > 12) {
    return '';
  }
  if (year >= 2400) {
    year -= 543;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
