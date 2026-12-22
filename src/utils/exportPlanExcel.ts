import ExcelJS from 'exceljs';
import {
  createDefaultPlanDetails,
  getPlanTemplateMeta,
  HR_DEV_CATEGORIES,
  type PlanDetails,
  type PlanItemMap,
} from '../data/planTemplates';
import { formatThaiDurationDisplay, type ProjectRecord } from '../types/project';

const THAI_FONT_NAME = 'AngsanaUPC';
const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

const RED_BOX_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'medium', color: { argb: 'FFDC2626' } },
  left: { style: 'medium', color: { argb: 'FFDC2626' } },
  bottom: { style: 'medium', color: { argb: 'FFDC2626' } },
  right: { style: 'medium', color: { argb: 'FFDC2626' } },
};

function strVal(v: unknown): string {
  if (v === undefined || v === null) return '';
  return String(v);
}

function numVal(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function sanitizeSheetName(raw: string, usedNames: Set<string>): string {
  const cleaned = raw.replace(/[\\/?*[\]:]/g, ' ').trim() || 'แผนงาน';
  let candidate = cleaned.slice(0, 31);
  let counter = 2;
  while (usedNames.has(candidate)) {
    const suffix = `_${counter}`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }
  usedNames.add(candidate);
  return candidate;
}

function applyCellStyle(
  cell: ExcelJS.Cell,
  options: {
    bold?: boolean;
    size?: number;
    align?: ExcelJS.Alignment['horizontal'];
    vertical?: ExcelJS.Alignment['vertical'];
    border?: Partial<ExcelJS.Borders>;
    fillArgb?: string;
    colorArgb?: string;
    numFmt?: string;
  } = {}
) {
  cell.font = {
    name: THAI_FONT_NAME,
    size: options.size ?? 16,
    bold: options.bold ?? false,
    color: options.colorArgb ? { argb: options.colorArgb } : { argb: 'FF000000' },
  };
  cell.alignment = {
    horizontal: options.align ?? 'left',
    vertical: options.vertical ?? 'middle',
    wrapText: true,
  };
  if (options.border) {
    cell.border = options.border;
  }
  if (options.fillArgb) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: options.fillArgb },
    };
  }
  if (options.numFmt) {
    cell.numFmt = options.numFmt;
  }
}

function applyBorderToRange(
  ws: ExcelJS.Worksheet,
  startRow: number,
  startCol: number,
  endRow: number,
  endCol: number,
  border: Partial<ExcelJS.Borders> = THIN_BORDER
) {
  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      ws.getCell(r, c).border = border;
    }
  }
}

export function formatResponsiblePerson(item: PlanItemMap, fallbackName = ''): string {
  const prefix = strVal(item.prefix).trim();
  const firstName = strVal(item.firstName).trim();
  const lastName = strVal(item.lastName).trim();
  const position = strVal(item.position).trim();
  const level = strVal(item.level).trim();

  const legacy = strVal(item.responsiblePerson).trim();
  const nameFromFields =
    firstName || lastName
      ? `${prefix}${firstName}${lastName ? ` ${lastName}` : ''}`.trim()
      : '';
  const fullName = nameFromFields || legacy || fallbackName.trim();
  const posLevel = [position, level].filter(Boolean).join(' ').trim();

  if (fullName || posLevel) {
    if (fullName && posLevel) {
      return `${fullName}\n${posLevel}`;
    }
    return fullName || posLevel;
  }
  return '';
}

export function formatTargetGroup(item: PlanItemMap): string {
  const group = strVal(item.targetGroup).trim();
  const count = strVal(item.targetCount).trim();
  if (group) {
    const cleaned = group.replace(/^-\s*/, '').trim();
    if (count && !cleaned.includes('จำนวน')) {
      return `${cleaned} - จำนวน ${count}`;
    }
    return cleaned;
  }
  return count ? `จำนวน ${count}` : '';
}

function estimateWrappedLines(text: string, colWidth: number): number {
  const charsPerLine = Math.max(8, Math.floor(colWidth * 1.15));
  return text.split(/\r?\n/).reduce((total, line) => {
    const len = line.trim().length;
    return total + Math.max(1, Math.ceil(len / charsPerLine));
  }, 0);
}

function getEffectiveDetails(project: ProjectRecord): PlanDetails {
  const defaultDetails = createDefaultPlanDetails(project.planType, project.fiscalYear || '2568');
  const details = project.planDetails;
  if (details && Array.isArray(details.items)) {
    return {
      header: { ...defaultDetails.header, ...details.header },
      items: details.items,
    };
  }
  return defaultDetails;
}

function buildPlan1Sheet(ws: ExcelJS.Worksheet, project: ProjectRecord, details: PlanDetails) {
  ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  ws.columns = [
    { width: 22 }, // 1. แผนงาน/โครงการ/กิจกรรม
    { width: 26 }, // 2. หลักการและเหตุผล
    { width: 24 }, // 3. วัตถุประสงค์
    { width: 16 }, // 4. พื้นที่เป้าหมาย
    { width: 18 }, // 5. กลุ่มเป้าหมาย
    { width: 16 }, // 6. ระยะเวลาดำเนินการ
    { width: 24 }, // 7. งบประมาณ/แหล่งงบประมาณ
    { width: 24 }, // 8. ผลผลิต/ผลลัพธ์
    { width: 24 }, // 9. การประเมินผล
    { width: 20 }, // 10. ผู้รับผิดชอบ
  ];

  const unitLabel = project.responsibleUnit || '............................';
  const yearLabel = details.header.budgetYear || project.fiscalYear || '2568-2569 (15 เดือน)';

  ws.mergeCells(1, 1, 1, 10);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = `แผนปฏิบัติการกลุ่มงาน ${unitLabel}   ประจำปีงบประมาณ พ.ศ. ${yearLabel}`;
  applyCellStyle(titleCell, { bold: true, size: 16, align: 'center' });
  ws.getRow(1).height = 28;

  const headers = [
    'แผนงาน/โครงการ/\nกิจกรรม',
    'หลักการและเหตุผล',
    'วัตถุประสงค์',
    'พื้นที่เป้าหมาย',
    'กลุ่มเป้าหมาย',
    'ระยะเวลา\nดำเนินการ',
    'งบประมาณ (บาท)/ แหล่งงบประมาณ',
    'ผลผลิต/ผลลัพธ์',
    'การประเมินผล(ตัวชี้วัด/\nวิธีการประเมินผล)',
    'ผู้รับผิดชอบ',
  ];
  const headerRow = ws.getRow(2);
  headerRow.height = 46;
  headers.forEach((text, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = text;
    applyCellStyle(cell, { bold: true, size: 16, align: 'center', border: THIN_BORDER });
  });

  const metaRows: Array<{ label: string; value: string; fillArgb: string; boldValue?: boolean }> = [
    { label: 'ยุทธศาสตร์', value: details.header.strategy, fillArgb: 'FFDDEBF7' },
    { label: 'เป้าประสงค์', value: details.header.goal, fillArgb: 'FFFCE4D6' },
    { label: 'แผนงาน', value: details.header.planTitle, fillArgb: 'FFF2DCDB' },
    {
      label: 'โครงการ',
      value: details.header.projectTitle || project.projectName,
      fillArgb: 'FFFFFF00',
      boldValue: true,
    },
  ];

  metaRows.forEach((meta, idx) => {
    const r = 3 + idx;
    ws.getRow(r).height = 24;
    const labelCell = ws.getCell(r, 1);
    labelCell.value = meta.label;
    applyCellStyle(labelCell, {
      bold: true,
      size: 16,
      fillArgb: meta.fillArgb,
      border: THIN_BORDER,
    });
    ws.mergeCells(r, 2, r, 10);
    const valCell = ws.getCell(r, 2);
    valCell.value = meta.value;
    applyCellStyle(valCell, {
      bold: Boolean(meta.boldValue),
      size: 16,
      fillArgb: meta.fillArgb,
      border: THIN_BORDER,
    });
    applyBorderToRange(ws, r, 1, r, 10);
  });

  const items = details.items.length > 0 ? details.items : [{} as PlanItemMap];
  const rowCount = items.length;
  const currentRow = 7;

  const isTailEmpty = (predicate: (it: PlanItemMap) => boolean): boolean =>
    rowCount > 1 && items.slice(1).every((it) => !predicate(it));

  const mergeRationale = isTailEmpty((it) => Boolean(strVal(it.rationale).trim()));
  const mergeObjectives = isTailEmpty((it) => Boolean(strVal(it.objectives).trim()));
  const mergeTargetArea = isTailEmpty((it) => Boolean(strVal(it.targetArea).trim()));
  const mergeOutputs = isTailEmpty(
    (it) => Boolean(strVal(it.outputs).trim()) || Boolean(strVal(it.outcomes).trim())
  );
  const mergeEval = isTailEmpty(
    (it) => Boolean(strVal(it.kpi).trim()) || Boolean(strVal(it.evalMethod).trim())
  );
  const mergeResponsible = isTailEmpty((it) => Boolean(formatResponsiblePerson(it)));

  const colWidths = [22, 26, 24, 16, 18, 16, 24, 24, 24, 20];
  const mergedColFlags = [
    false,
    mergeRationale,
    mergeObjectives,
    mergeTargetArea,
    false,
    false,
    false,
    mergeOutputs,
    mergeEval,
    mergeResponsible,
  ];

  const rowValuesMatrix: string[][] = items.map((item, i) => {
    const activityTitle = strVal(item.activityName)
      ? `กิจกรรมที่ ${i + 1}\n${strVal(item.activityName)}`
      : `กิจกรรมที่ ${i + 1}`;
    const detailStr = strVal(item.budgetDetail).trim();
    const formattedDetail = detailStr ? `\n${detailStr}` : ' ...........';
    const amt = numVal(item.budgetAmount);
    const amtFormatted = amt.toLocaleString('th-TH', {
      minimumFractionDigits: amt % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
    const budgetText =
      amt > 0 || strVal(item.budgetSource) || strVal(item.budgetDetail)
        ? `งบประมาณจาก${strVal(item.budgetSource) ? strVal(item.budgetSource) : '...........'}\nรายละเอียดดังนี้${formattedDetail}${
            amt > 0 ? `\nรวม ${amtFormatted} บาท` : ''
          }`
        : 'งบประมาณจาก...........\nรายละเอียดดังนี้\n1.\n2.\n3.';
    const outputOutcomeText =
      strVal(item.outputs) || strVal(item.outcomes)
        ? `ผลผลิต\n${strVal(item.outputs) || '-'}\n\nผลลัพธ์\n${strVal(item.outcomes) || '-'}`
        : 'ผลผลิต\n1.\n2.\nผลลัพธ์\n1.\n2.';
    const evalText =
      strVal(item.kpi) || strVal(item.evalMethod)
        ? `KPI ตัวชี้วัด\n${strVal(item.kpi) || '-'}\n\nวิธีการประเมินผล\n${strVal(item.evalMethod) || '-'}`
        : 'KPI เช่น ตัวชี้วัด..\n1.\n2.\nวิธีการประเมินผล\n1.\n2.';

    return [
      activityTitle,
      strVal(item.rationale),
      strVal(item.objectives) || '1.\n2.\n3.',
      strVal(item.targetArea),
      formatTargetGroup(item),
      formatThaiDurationDisplay(strVal(item.duration)) || 'วว เดือน ปี พ.ศ.',
      budgetText,
      outputOutcomeText,
      evalText,
      formatResponsiblePerson(item, i === 0 ? project.submitterName : '') || 'ชื่อ.../ตำแหน่ง...',
    ];
  });

  // Compute balanced row heights accounting for vertically merged columns
  const rowHeights = rowValuesMatrix.map((vals) => {
    const maxSingleColLines = vals.reduce((max, v, cIdx) => {
      if (mergedColFlags[cIdx]) return max;
      return Math.max(max, estimateWrappedLines(v, colWidths[cIdx]));
    }, 1);
    return Math.max(85, Math.min(409, maxSingleColLines * 20 + 16));
  });

  const maxMergedHeight = rowValuesMatrix[0].reduce((maxH, v, cIdx) => {
    if (!mergedColFlags[cIdx]) return maxH;
    const h = estimateWrappedLines(v, colWidths[cIdx]) * 20 + 16;
    return Math.max(maxH, h);
  }, 0);

  const currentTotalHeight = rowHeights.reduce((sum, h) => sum + h, 0);
  if (maxMergedHeight > currentTotalHeight) {
    const extraPerRow = Math.ceil((maxMergedHeight - currentTotalHeight) / rowCount);
    for (let i = 0; i < rowCount; i++) {
      rowHeights[i] = Math.min(409, rowHeights[i] + extraPerRow);
    }
  }

  for (let i = 0; i < rowCount; i++) {
    const r = currentRow + i;
    ws.getRow(r).height = rowHeights[i];

    rowValuesMatrix[i].forEach((v, cIdx) => {
      if (mergedColFlags[cIdx] && i > 0) {
        return;
      }
      const cell = ws.getCell(r, cIdx + 1);
      cell.value = v;
      applyCellStyle(cell, {
        bold: cIdx === 0,
        size: 16,
        vertical: 'top',
        align: cIdx === 9 ? 'center' : 'left',
        border: THIN_BORDER,
      });
    });
  }

  // Apply vertical merges for shared columns across all activities
  if (rowCount > 1) {
    const endRow = currentRow + rowCount - 1;
    mergedColFlags.forEach((shouldMerge, cIdx) => {
      if (shouldMerge) {
        const col = cIdx + 1;
        ws.mergeCells(currentRow, col, endRow, col);
        applyBorderToRange(ws, currentRow, col, endRow, col, THIN_BORDER);
      }
    });
  }

  const noteRow = currentRow + rowCount + 1;
  ws.mergeCells(noteRow, 1, noteRow, 10);
  const noteCell = ws.getCell(noteRow, 1);
  noteCell.value = '* ถ้ามีมากกว่า 1 แผนงาน/โครงการ ให้เพิ่ม ชีทงาน แยกออกมา';
  applyCellStyle(noteCell, { bold: true, size: 16, colorArgb: 'FFDC2626' });
  ws.getRow(noteRow).height = 24;

  const legendRow = noteRow + 1;
  ws.getRow(legendRow).height = 24;
  ws.mergeCells(legendRow, 1, legendRow, 4);
  const stratLegend = ws.getCell(legendRow, 1);
  stratLegend.value = '**ยุทธศาสตร์';
  applyCellStyle(stratLegend, { bold: true, size: 16, fillArgb: 'FF9BC2E6', border: THIN_BORDER });
  applyBorderToRange(ws, legendRow, 1, legendRow, 4);

  ws.mergeCells(legendRow, 5, legendRow, 10);
  const goalLegend = ws.getCell(legendRow, 5);
  goalLegend.value = '***เป้าประสงค์';
  applyCellStyle(goalLegend, { bold: true, size: 16, fillArgb: 'FF9BC2E6', border: THIN_BORDER });
  applyBorderToRange(ws, legendRow, 5, legendRow, 10);
}

function buildPlan2Or3Sheet(ws: ExcelJS.Worksheet, project: ProjectRecord, details: PlanDetails) {
  ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  ws.columns = [
    { width: 9 },  // ลำดับ
    { width: 38 }, // รายการ
    { width: 12 }, // หน่วยนับ
    { width: 14 }, // จำนวนที่ตั้งขอ
    { width: 18 }, // ราคาต่อหน่วย (บาท)
    { width: 18 }, // รวมเงิน (บาท)
    { width: 42 }, // คำชี้แจงและเหตุผล
  ];

  const yearLabel = details.header.budgetYear || project.fiscalYear || '๒๕๖๘';
  ws.mergeCells(1, 1, 1, 7);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = `แผนคำขอรายการครุภัณฑ์สำนักงาน ปีงบประมาณ ${yearLabel} โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช`;
  applyCellStyle(titleCell, { bold: true, size: 16, align: 'center' });
  ws.getRow(1).height = 26;

  ws.mergeCells(2, 1, 2, 7);
  const unitCell = ws.getCell(2, 1);
  unitCell.value = `หน่วยงาน ${project.responsibleUnit || '................................'}`;
  applyCellStyle(unitCell, { bold: true, size: 16, align: 'left' });
  ws.getRow(2).height = 26;

  const headers = [
    'ลำดับ',
    'รายการ',
    'หน่วยนับ',
    'จำนวนที่ตั้งขอ',
    'ราคาต่อหน่วย\n(บาท)',
    'รวมเงิน (บาท)',
    'คำชี้แจงและเหตุผล',
  ];
  ws.getRow(3).height = 38;
  headers.forEach((h, i) => {
    const cell = ws.getCell(3, i + 1);
    cell.value = h;
    applyCellStyle(cell, { bold: true, size: 16, align: 'center', border: THIN_BORDER });
  });

  const rowCount = Math.max(details.items.length, 8);
  for (let i = 0; i < rowCount; i++) {
    const r = 4 + i;
    const item = details.items[i];
    ws.getRow(r).height = 26;

    const c1 = ws.getCell(r, 1);
    const c2 = ws.getCell(r, 2);
    const c3 = ws.getCell(r, 3);
    const c4 = ws.getCell(r, 4);
    const c5 = ws.getCell(r, 5);
    const c6 = ws.getCell(r, 6);
    const c7 = ws.getCell(r, 7);

    if (item) {
      const qty = numVal(item.quantity);
      const price = numVal(item.unitPrice);
      const total = numVal(item.totalAmount) || qty * price;
      c1.value = i + 1;
      c2.value = strVal(item.itemName);
      c3.value = strVal(item.unit);
      c4.value = qty;
      c5.value = price;
      c6.value = { formula: `D${r}*E${r}`, result: total };
      c7.value = strVal(item.reason);
    }

    applyCellStyle(c1, { align: 'center', border: THIN_BORDER });
    applyCellStyle(c2, { align: 'left', border: THIN_BORDER });
    applyCellStyle(c3, { align: 'center', border: THIN_BORDER });
    applyCellStyle(c4, { align: 'right', border: THIN_BORDER, numFmt: '#,##0' });
    applyCellStyle(c5, { align: 'right', border: THIN_BORDER, numFmt: '#,##0.00' });
    applyCellStyle(c6, { align: 'right', border: THIN_BORDER, numFmt: '#,##0.00' });
    applyCellStyle(c7, { align: 'left', border: THIN_BORDER });
  }

  const totalRowIdx = 4 + rowCount;
  ws.getRow(totalRowIdx).height = 24;
  ws.mergeCells(totalRowIdx, 1, totalRowIdx, 5);
  const sumLabel = ws.getCell(totalRowIdx, 1);
  sumLabel.value = 'รวมทั้งสิ้น';
  applyCellStyle(sumLabel, { bold: true, align: 'right', border: THIN_BORDER, fillArgb: 'FFF8FAFC' });
  applyBorderToRange(ws, totalRowIdx, 1, totalRowIdx, 5);

  const sumVal = ws.getCell(totalRowIdx, 6);
  const preSum = details.items.reduce(
    (acc, it) => acc + (numVal(it.totalAmount) || numVal(it.quantity) * numVal(it.unitPrice)),
    0
  );
  sumVal.value = { formula: `SUM(F4:F${3 + rowCount})`, result: preSum };
  applyCellStyle(sumVal, {
    bold: true,
    align: 'right',
    border: THIN_BORDER,
    fillArgb: 'FFF8FAFC',
    numFmt: '#,##0.00',
  });
  applyCellStyle(ws.getCell(totalRowIdx, 7), { border: THIN_BORDER, fillArgb: 'FFF8FAFC' });

  const noteRow = totalRowIdx + 2;
  ws.mergeCells(noteRow, 1, noteRow, 7);
  const noteCell = ws.getCell(noteRow, 1);
  noteCell.value = 'หมายเหตุ (*) หากมีข้อสงสัย ติดต่อ งานพัสดุ เบอร์ 1046';
  applyCellStyle(noteCell, { bold: true, size: 16 });
}

function buildPlan4Or5Sheet(ws: ExcelJS.Worksheet, project: ProjectRecord, details: PlanDetails) {
  ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  ws.columns = [
    { width: 9 },  // 1. ปี งปม.
    { width: 7 },  // 2. ลำดับ
    { width: 28 }, // 3. รายการ
    { width: 6 },  // 4. มี
    { width: 7 },  // 5. ไม่มี
    { width: 18 }, // 6. รหัสครุภัณฑ์
    { width: 8 },  // 7. จำนวน
    { width: 14 }, // 8. ราคาต่อหน่วย
    { width: 15 }, // 9. รวมเงิน
    { width: 8 },  // 10. ซื้อใหม่
    { width: 12 }, // 11. จำนวนที่มีอยู่เดิม
    { width: 9 },  // 12. ปีที่ซื้อ
    { width: 16 }, // 13. เลขครุภัณฑ์
    { width: 6 },  // 14. ดี
    { width: 7 },  // 15. พอใช้
    { width: 7 },  // 16. ชำรุด
    { width: 32 }, // 17. เหตุผลและความจำเป็น
  ];

  const isMedical = project.planType === 'plan5_medical_equip';
  const yearLabel = details.header.budgetYear || project.fiscalYear || '๒๕๖๘';

  ws.mergeCells(1, 1, 1, isMedical ? 15 : 17);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = isMedical
    ? `แผนคำขอรายการครุภัณฑ์การแพทย์ ปีงบประมาณ ${yearLabel} โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช`
    : `แผนคำขอรายการสิ่งก่อสร้าง ปีงบประมาณ ${yearLabel} โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช`;
  applyCellStyle(titleCell, { bold: true, size: 16, align: 'center' });
  ws.getRow(1).height = 26;

  if (isMedical) {
    ws.mergeCells(1, 16, 1, 17);
    const codeCell = ws.getCell(1, 16);
    codeCell.value = 'ME-001';
    applyCellStyle(codeCell, {
      bold: true,
      size: 16,
      align: 'center',
      colorArgb: 'FFDC2626',
      border: RED_BOX_BORDER,
    });
    applyBorderToRange(ws, 1, 16, 1, 17, RED_BOX_BORDER);
  }

  ws.mergeCells(2, 1, 2, 17);
  const unitCell = ws.getCell(2, 1);
  unitCell.value = `หน่วยงาน ${project.responsibleUnit || '………………………….'}`;
  applyCellStyle(unitCell, { bold: true, size: 16 });
  ws.getRow(2).height = 26;

  // Header Row 3 & Row 4 (2-row merged structure)
  ws.getRow(3).height = 30;
  ws.getRow(4).height = 28;

  const singleSpanCols: Array<{ col: number; label: string }> = [
    { col: 1, label: 'ปี งปม.' },
    { col: 2, label: 'ลำดับ' },
    {
      col: 3,
      label: isMedical ? 'รายการครุภัณฑ์ (เรียงลำดับความสำคัญ)' : 'รายการ',
    },
    { col: 6, label: 'รหัสครุภัณฑ์\n(กรณีอยู่ในบัญชี กบรส.)' },
    { col: 7, label: 'จำนวน' },
    { col: 8, label: 'ราคาต่อหน่วย\n(ตามบัญชี กบรส.)' },
    { col: 9, label: 'รวมเงิน\n(บาท)' },
    { col: 10, label: 'ซื้อใหม่' },
    { col: 17, label: 'เหตุผลและความจำเป็นในการจัดหา' },
  ];
  singleSpanCols.forEach(({ col, label }) => {
    ws.mergeCells(3, col, 4, col);
    const cell = ws.getCell(3, col);
    cell.value = label;
    applyCellStyle(cell, { bold: true, size: 16, align: 'center', border: THIN_BORDER });
  });

  // Group headers
  ws.mergeCells(3, 4, 3, 5);
  applyCellStyle(Object.assign(ws.getCell(3, 4), { value: 'อยู่ในบัญชี กบรส.' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });
  applyCellStyle(Object.assign(ws.getCell(4, 4), { value: 'มี' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });
  applyCellStyle(Object.assign(ws.getCell(4, 5), { value: 'ไม่มี' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });

  ws.mergeCells(3, 11, 3, 13);
  applyCellStyle(Object.assign(ws.getCell(3, 11), { value: 'กรณีทดแทนของเดิม' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });
  ['จำนวนที่มีอยู่เดิม', 'ปีที่ซื้อ', 'เลขครุภัณฑ์'].forEach((sub, idx) => {
    applyCellStyle(Object.assign(ws.getCell(4, 11 + idx), { value: sub }), {
      bold: true,
      size: 16,
      align: 'center',
      border: THIN_BORDER,
    });
  });

  ws.mergeCells(3, 14, 3, 16);
  applyCellStyle(Object.assign(ws.getCell(3, 14), { value: 'สภาพของครุภัณฑ์' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });
  ['ดี', 'พอใช้', 'ชำรุด'].forEach((sub, idx) => {
    applyCellStyle(Object.assign(ws.getCell(4, 14 + idx), { value: sub }), {
      bold: true,
      size: 16,
      align: 'center',
      border: THIN_BORDER,
    });
  });

  applyBorderToRange(ws, 3, 1, 4, 17);

  const rowCount = Math.max(details.items.length, 8);
  for (let i = 0; i < rowCount; i++) {
    const r = 5 + i;
    const item = details.items[i];
    ws.getRow(r).height = 26;

    if (item) {
      const qty = numVal(item.quantity);
      const price = numVal(item.unitPrice);
      const total = numVal(item.totalAmount) || qty * price;
      const inGbrs = strVal(item.inGbrs);
      const cond = strVal(item.condition);

      ws.getCell(r, 1).value = strVal(item.budgetYear) || yearLabel;
      ws.getCell(r, 2).value = i + 1;
      ws.getCell(r, 3).value = strVal(item.itemName);
      ws.getCell(r, 4).value = inGbrs === 'มี' ? '✓' : '';
      ws.getCell(r, 5).value = inGbrs === 'ไม่มี' ? '✓' : '';
      ws.getCell(r, 6).value = strVal(item.assetCode);
      ws.getCell(r, 7).value = qty;
      ws.getCell(r, 8).value = price;
      ws.getCell(r, 9).value = { formula: `G${r}*H${r}`, result: total };
      ws.getCell(r, 10).value = item.isNewPurchase ? '✓' : '';
      ws.getCell(r, 11).value = strVal(item.existingCount);
      ws.getCell(r, 12).value = strVal(item.purchaseYear);
      ws.getCell(r, 13).value = strVal(item.existingAssetNo);
      ws.getCell(r, 14).value = cond === 'ดี' ? '✓' : '';
      ws.getCell(r, 15).value = cond === 'พอใช้' ? '✓' : '';
      ws.getCell(r, 16).value = cond === 'ชำรุด' ? '✓' : '';
      ws.getCell(r, 17).value = strVal(item.reason);
    } else {
      ws.getCell(r, 2).value = i + 1;
    }

    for (let c = 1; c <= 17; c++) {
      const align: ExcelJS.Alignment['horizontal'] =
        c === 3 || c === 17 ? 'left' : c === 7 || c === 8 || c === 9 ? 'right' : 'center';
      const numFmt = c === 7 ? '#,##0' : c === 8 || c === 9 ? '#,##0.00' : undefined;
      applyCellStyle(ws.getCell(r, c), {
        size: 16,
        align,
        border: THIN_BORDER,
        colorArgb: c === 1 ? 'FFDC2626' : 'FF000000',
        numFmt,
      });
    }
  }

  const noteRow = 5 + rowCount + 1;
  ws.mergeCells(noteRow, 1, noteRow, 17);
  const noteCell = ws.getCell(noteRow, 1);
  noteCell.value = isMedical
    ? 'หมายเหตุ (*) หากมีข้อสงสัย ติดต่อ งาน ศูนย์เครื่องมือแพทย์ เบอร์ 1059'
    : 'หมายเหตุ (*) หากมีข้อสงสัย ติดต่อ งานพัสดุ เบอร์ 1046';
  applyCellStyle(noteCell, { bold: true, size: 16 });
}

function buildPlan6Sheet(ws: ExcelJS.Worksheet, project: ProjectRecord, details: PlanDetails) {
  ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  ws.columns = [
    { width: 8 },  // 1. ปี งปม.
    { width: 6 },  // 2. ลำดับ
    { width: 26 }, // 3. รายการครุภัณฑ์
    { width: 10 }, // 4. จำนวนผู้ใช้งาน
    { width: 10 }, // 5. อุปกรณ์เดิม
    { width: 10 }, // 6. ในเวลาราชการ
    { width: 11 }, // 7. นอกเวลาราชการ
    { width: 11 }, // 8. ตลอด 24 ชม.
    { width: 10 }, // 9. จำนวนขอใหม่
    { width: 13 }, // 10. ราคาต่อหน่วย
    { width: 10 }, // 11. จำนวนขอทดแทน
    { width: 9 },  // 12. ปีที่ซื้อ
    { width: 14 }, // 13. เลขครุภัณฑ์
    { width: 6 },  // 14. ดี
    { width: 7 },  // 15. พอใช้
    { width: 7 },  // 16. ชำรุด
    { width: 11 }, // 17. Q1
    { width: 11 }, // 18. Q2
    { width: 11 }, // 19. Q3
    { width: 11 }, // 20. Q4
    { width: 28 }, // 21. เหตุผลและความจำเป็น
  ];

  const yearLabel = details.header.budgetYear || project.fiscalYear || '๒๕๖๘';
  ws.mergeCells(1, 1, 1, 19);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = `แผนคำขอรายการครุภัณฑ์ คอมพิวเตอร์ ปีงบประมาณ ${yearLabel} โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช`;
  applyCellStyle(titleCell, { bold: true, size: 16, align: 'center' });
  ws.getRow(1).height = 26;

  ws.mergeCells(1, 20, 1, 21);
  const codeCell = ws.getCell(1, 20);
  codeCell.value = 'COM-001';
  applyCellStyle(codeCell, {
    bold: true,
    size: 16,
    align: 'center',
    colorArgb: 'FFDC2626',
    border: RED_BOX_BORDER,
  });
  applyBorderToRange(ws, 1, 20, 1, 21, RED_BOX_BORDER);

  ws.mergeCells(2, 1, 2, 21);
  const unitCell = ws.getCell(2, 1);
  unitCell.value = `หน่วยงาน ${project.responsibleUnit || '………………………….'} (*)`;
  applyCellStyle(unitCell, { bold: true, size: 16 });
  ws.getRow(2).height = 26;

  // 3-row merged header (Rows 3, 4, 5)
  ws.getRow(3).height = 28;
  ws.getRow(4).height = 30;
  ws.getRow(5).height = 34;

  [
    { col: 1, label: 'ปี งปม.' },
    { col: 2, label: 'ลำดับ' },
    { col: 3, label: 'รายการครุภัณฑ์\n(เรียงลำดับความสำคัญ) (*)' },
    { col: 21, label: 'เหตุผลและความจำเป็นในการ\nจัดหา (*)' },
  ].forEach(({ col, label }) => {
    ws.mergeCells(3, col, 5, col);
    applyCellStyle(Object.assign(ws.getCell(3, col), { value: label }), {
      bold: true,
      size: 16,
      align: 'center',
      border: THIN_BORDER,
    });
  });

  ws.mergeCells(3, 4, 3, 8);
  applyCellStyle(
    Object.assign(ws.getCell(3, 4), { value: 'สำรวจความคุ้มค่าของความต้องการใช้อุปกรณ์ดังกล่าว' }),
    { bold: true, size: 16, align: 'center', border: THIN_BORDER }
  );
  ws.mergeCells(4, 4, 5, 4);
  applyCellStyle(Object.assign(ws.getCell(4, 4), { value: 'จำนวน\nผู้ใช้งาน\n(คน) (*)' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });
  ws.mergeCells(4, 5, 5, 5);
  applyCellStyle(Object.assign(ws.getCell(4, 5), { value: 'จำนวนอุปกรณ์\nที่มีอยู่เดิม (*)' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });
  ws.mergeCells(4, 6, 4, 8);
  applyCellStyle(
    Object.assign(ws.getCell(4, 6), { value: 'ปริมาณการใช้งานอุปกรณ์ที่ต้องการ (*) (✓)' }),
    { bold: true, size: 16, align: 'center', border: THIN_BORDER }
  );
  ['ในเวลาราชการ', 'นอกเวลาราชการ', 'ตลอด 24 ชั่วโมง'].forEach((s, i) => {
    applyCellStyle(Object.assign(ws.getCell(5, 6 + i), { value: s }), {
      bold: true,
      size: 16,
      align: 'center',
      border: THIN_BORDER,
    });
  });

  ws.mergeCells(3, 9, 3, 10);
  applyCellStyle(Object.assign(ws.getCell(3, 9), { value: 'กรณีจัดซื้อจัดหาใหม่' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });
  ws.mergeCells(4, 9, 5, 9);
  applyCellStyle(Object.assign(ws.getCell(4, 9), { value: 'จำนวนขอ\nใหม่\n(*)' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });
  ws.mergeCells(4, 10, 5, 10);
  applyCellStyle(Object.assign(ws.getCell(4, 10), { value: 'ราคาต่อหน่วย\n(*)' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });

  ws.mergeCells(3, 11, 3, 16);
  applyCellStyle(Object.assign(ws.getCell(3, 11), { value: 'กรณีทดแทนของเดิม' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });
  [
    { col: 11, label: 'จำนวนขอ\nทดแทน (*)' },
    { col: 12, label: 'ปีที่ซื้อ\n(*)' },
    { col: 13, label: 'เลขครุภัณฑ์\n(*)' },
  ].forEach(({ col, label }) => {
    ws.mergeCells(4, col, 5, col);
    applyCellStyle(Object.assign(ws.getCell(4, col), { value: label }), {
      bold: true,
      size: 16,
      align: 'center',
      border: THIN_BORDER,
    });
  });
  ws.mergeCells(4, 14, 4, 16);
  applyCellStyle(Object.assign(ws.getCell(4, 14), { value: 'สภาพของครุภัณฑ์ (✓)' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });
  ['ดี', 'พอใช้', 'ชำรุด'].forEach((s, i) => {
    applyCellStyle(Object.assign(ws.getCell(5, 14 + i), { value: s }), {
      bold: true,
      size: 16,
      align: 'center',
      border: THIN_BORDER,
    });
  });

  ws.mergeCells(3, 17, 3, 20);
  applyCellStyle(
    Object.assign(ws.getCell(3, 17), { value: 'ช่วงเวลาที่ความต้องการใช้งาน (*) (✓)' }),
    { bold: true, size: 16, align: 'center', border: THIN_BORDER }
  );
  [
    'ไตรมาสที่ 1\n(ต.ค.-ธ.ค.)',
    'ไตรมาสที่ 2\n(ม.ค.-มี.ค.)',
    'ไตรมาสที่ 3\n(เม.ย.-มิ.ย.)',
    'ไตรมาสที่ 4\n(ก.ค.-ก.ย.)',
  ].forEach((qLabel, i) => {
    ws.mergeCells(4, 17 + i, 5, 17 + i);
    applyCellStyle(Object.assign(ws.getCell(4, 17 + i), { value: qLabel }), {
      bold: true,
      size: 16,
      align: 'center',
      border: THIN_BORDER,
    });
  });

  applyBorderToRange(ws, 3, 1, 5, 21);

  const rowCount = Math.max(details.items.length, 8);
  for (let i = 0; i < rowCount; i++) {
    const r = 6 + i;
    const item = details.items[i];
    ws.getRow(r).height = 26;

    if (item) {
      const usage = strVal(item.usagePeriod);
      const cond = strVal(item.condition);

      ws.getCell(r, 1).value = strVal(item.budgetYear) || yearLabel;
      ws.getCell(r, 2).value = i + 1;
      ws.getCell(r, 3).value = strVal(item.itemName);
      ws.getCell(r, 4).value = numVal(item.userCount);
      ws.getCell(r, 5).value = numVal(item.existingDeviceCount);
      ws.getCell(r, 6).value = usage === 'ในเวลาราชการ' ? '✓' : '';
      ws.getCell(r, 7).value = usage === 'นอกเวลาราชการ' ? '✓' : '';
      ws.getCell(r, 8).value = usage === 'ตลอด 24 ชั่วโมง' ? '✓' : '';
      ws.getCell(r, 9).value = numVal(item.newQuantity);
      ws.getCell(r, 10).value = numVal(item.unitPrice);
      ws.getCell(r, 11).value = numVal(item.replaceQuantity);
      ws.getCell(r, 12).value = strVal(item.purchaseYear);
      ws.getCell(r, 13).value = strVal(item.existingAssetNo);
      ws.getCell(r, 14).value = cond === 'ดี' ? '✓' : '';
      ws.getCell(r, 15).value = cond === 'พอใช้' ? '✓' : '';
      ws.getCell(r, 16).value = cond === 'ชำรุด' ? '✓' : '';
      ws.getCell(r, 17).value = item.quarter1 ? '✓' : '';
      ws.getCell(r, 18).value = item.quarter2 ? '✓' : '';
      ws.getCell(r, 19).value = item.quarter3 ? '✓' : '';
      ws.getCell(r, 20).value = item.quarter4 ? '✓' : '';
      ws.getCell(r, 21).value = strVal(item.reason);
    } else {
      ws.getCell(r, 2).value = i + 1;
    }

    for (let c = 1; c <= 21; c++) {
      const align: ExcelJS.Alignment['horizontal'] =
        c === 3 || c === 21 ? 'left' : c === 10 ? 'right' : 'center';
      const numFmt =
        c === 4 || c === 5 || c === 9 || c === 11 ? '#,##0' : c === 10 ? '#,##0.00' : undefined;
      applyCellStyle(ws.getCell(r, c), {
        size: 16,
        align,
        border: THIN_BORDER,
        colorArgb: c === 1 ? 'FFDC2626' : 'FF000000',
        numFmt,
      });
    }
  }

  const noteRow = 6 + rowCount + 1;
  ws.mergeCells(noteRow, 1, noteRow, 21);
  const noteCell = ws.getCell(noteRow, 1);
  noteCell.value =
    'หมายเหตุ (*) หมายถึง ต้องป้อนข้อมูลให้ครบถ้วนประกอบการพิจารณา หากมีผู้สงสัยติดต่อศูนย์คอมพิวเตอร์ เบอร์ 1037';
  applyCellStyle(noteCell, { bold: true, size: 16 });
}

function buildPlan7Sheet(ws: ExcelJS.Worksheet, project: ProjectRecord, details: PlanDetails) {
  ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  ws.columns = [
    { width: 7 },  // 1. ลำดับ
    { width: 30 }, // 2. หลักสูตร
    { width: 12 }, // 3. ระยะเวลา
    { width: 9 },  // 4. จำนวนคน
    { width: 24 }, // 5. รายชื่อผู้อบรม
    { width: 14 }, // 6. งบประมาณ
    { width: 16 }, // 7. แหล่งงบประมาณ
    { width: 13 }, // 8. หน่วยงานจัดเอง
    { width: 9 },  // 9. ให้ รพ.จัด
    { width: 12 }, // 10. ภายนอก รพ.
    { width: 9 },  // 11. Service Plan
    { width: 11 }, // 12. แผนยุทธศาสตร์
    { width: 12 }, // 13. สภาพปัญหา
    { width: 18 }, // 14. หมายเหตุ
  ];

  const yearLabel = details.header.budgetYear || project.fiscalYear || '2568';
  ws.mergeCells(1, 1, 1, 14);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = `แผนพัฒนาศักยภาพบุคลากร ระดับหน่วยงาน โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช ประจำปีงบประมาณ ${yearLabel}`;
  applyCellStyle(titleCell, { bold: true, size: 16, align: 'center' });
  ws.getRow(1).height = 26;

  ws.mergeCells(2, 1, 2, 14);
  const unitCell = ws.getCell(2, 1);
  unitCell.value = `หน่วยงาน ${project.responsibleUnit || '…………………………………………'}`;
  applyCellStyle(unitCell, { bold: true, size: 16, align: 'left' });
  ws.getRow(2).height = 26;

  ws.getRow(3).height = 28;
  ws.getRow(4).height = 48;

  [
    { col: 1, label: 'ลำดับ' },
    { col: 2, label: 'หลักสูตร/เรื่อง/กิจกรรมที่ต้องพัฒนา' },
    { col: 3, label: 'ระยะเวลา' },
    { col: 4, label: 'จำนวน\nคนที่ส่ง\nอบรม' },
    { col: 5, label: 'รายชื่อผู้อบรม (หาก\nสามารถระบุได้)' },
    { col: 6, label: 'งบประมาณ' },
    { col: 7, label: 'แหล่ง\nงบประมาณ' },
    { col: 14, label: 'หมายเหตุ' },
  ].forEach(({ col, label }) => {
    ws.mergeCells(3, col, 4, col);
    applyCellStyle(Object.assign(ws.getCell(3, col), { value: label }), {
      bold: true,
      size: 16,
      align: 'center',
      border: THIN_BORDER,
    });
  });

  ws.mergeCells(3, 8, 3, 10);
  applyCellStyle(Object.assign(ws.getCell(3, 8), { value: 'รูปแบบการอบรม (✓)' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });
  ['หน่วยงานจัด\nเอง/เรียนรู้หน้า\nงาน', 'ให้\nรพ.จัด', 'หน่วยงาน\nภายนอก รพ.'].forEach((s, i) => {
    applyCellStyle(Object.assign(ws.getCell(4, 8 + i), { value: s }), {
      bold: true,
      size: 16,
      align: 'center',
      border: THIN_BORDER,
    });
  });

  ws.mergeCells(3, 11, 3, 13);
  applyCellStyle(Object.assign(ws.getCell(3, 11), { value: 'เหตุผลการพัฒนา' }), {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
  });
  ['Service\nPlan', 'แผน\nยุทธศาสตร์', 'สภาพปัญหา\nในหน่วยงาน'].forEach((s, i) => {
    applyCellStyle(Object.assign(ws.getCell(4, 11 + i), { value: s }), {
      bold: true,
      size: 16,
      align: 'center',
      border: THIN_BORDER,
    });
  });

  applyBorderToRange(ws, 3, 1, 4, 14);

  let rowIdx = 5;
  const budgetRowIndices: number[] = [];
  let runningBudgetTotal = 0;

  HR_DEV_CATEGORIES.forEach((cat) => {
    // Category header row
    ws.mergeCells(rowIdx, 1, rowIdx, 14);
    const catCell = ws.getCell(rowIdx, 1);
    catCell.value = cat;
    applyCellStyle(catCell, {
      bold: true,
      size: 16,
      fillArgb: 'FFD9D9D9',
      border: THIN_BORDER,
    });
    applyBorderToRange(ws, rowIdx, 1, rowIdx, 14);
    ws.getRow(rowIdx).height = 24;
    rowIdx += 1;

    const matching = details.items.filter((it) => strVal(it.category) === cat);
    const count = Math.max(matching.length, 2);

    for (let i = 0; i < count; i++) {
      const item = matching[i];
      ws.getRow(rowIdx).height = 26;
      if (item) {
        const amt = numVal(item.budgetAmount);
        runningBudgetTotal += amt;
        ws.getCell(rowIdx, 1).value = i + 1;
        ws.getCell(rowIdx, 2).value = strVal(item.courseTitle);
        ws.getCell(rowIdx, 3).value = strVal(item.duration);
        ws.getCell(rowIdx, 4).value = numVal(item.traineeCount);
        ws.getCell(rowIdx, 5).value = strVal(item.traineeNames);
        ws.getCell(rowIdx, 6).value = amt;
        ws.getCell(rowIdx, 7).value = strVal(item.budgetSource);
        ws.getCell(rowIdx, 8).value = item.formatSelf ? '✓' : '';
        ws.getCell(rowIdx, 9).value = item.formatHospital ? '✓' : '';
        ws.getCell(rowIdx, 10).value = item.formatExternal ? '✓' : '';
        ws.getCell(rowIdx, 11).value = item.reasonServicePlan ? '✓' : '';
        ws.getCell(rowIdx, 12).value = item.reasonStrategy ? '✓' : '';
        ws.getCell(rowIdx, 13).value = item.reasonProblem ? '✓' : '';
        ws.getCell(rowIdx, 14).value = strVal(item.note);
        budgetRowIndices.push(rowIdx);
      }

      for (let c = 1; c <= 14; c++) {
        const align: ExcelJS.Alignment['horizontal'] =
          c === 2 || c === 5 || c === 14 ? 'left' : c === 6 ? 'right' : 'center';
        const numFmt = c === 4 ? '#,##0' : c === 6 ? '#,##0.00' : undefined;
        applyCellStyle(ws.getCell(rowIdx, c), {
          size: 16,
          align,
          border: THIN_BORDER,
          numFmt,
        });
      }
      rowIdx += 1;
    }
  });

  // Orange summary row matching PDF
  ws.getRow(rowIdx).height = 26;
  for (let c = 1; c <= 14; c++) {
    applyCellStyle(ws.getCell(rowIdx, c), {
      bold: true,
      size: 16,
      border: THIN_BORDER,
      fillArgb: 'FFF4B183',
    });
  }
  const totalLabelCell = ws.getCell(rowIdx, 5);
  totalLabelCell.value = 'รวมค่าใช้จ่าย';
  applyCellStyle(totalLabelCell, {
    bold: true,
    size: 16,
    align: 'center',
    border: THIN_BORDER,
    fillArgb: 'FFF4B183',
  });
  const totalValCell = ws.getCell(rowIdx, 6);
  totalValCell.value = {
    formula: `SUM(F5:F${rowIdx - 1})`,
    result: runningBudgetTotal,
  };
  applyCellStyle(totalValCell, {
    bold: true,
    size: 16,
    align: 'right',
    border: THIN_BORDER,
    fillArgb: 'FFF4B183',
    numFmt: '#,##0.00',
  });
  rowIdx += 2;

  const legends = [
    'หมายเหตุ',
    'หมวด Competency (สำหรับพัฒนาบุคลากรทุกสายอาชีพ ตามหลักการบริหารแบบใช้สมรรถนะ คือหลักสูตรผู้บริหารต่างๆ เช่น หลักสูตรผู้บริหารระดับต้น, หลักสูตรผู้นำองค์กร)',
    'หมวด Continuing Nurse Education (พัฒนาศักยภาพของบุคลากรสายงานพยาบาลทั้งในส่วนของการอบรมระยะสั้น และการศึกษาต่อเนื่องตามวิชาชีพโดยใช้ระยะเวลาในการอบรมตั้งแต่ 1 เดือนขึ้นไป)',
    'หมวด Continuing Non Nurse Education (การพัฒนาศักยภาพของบุคลากรสายงานที่ไม่ใช่สายพยาบาลทุกสายงานทั้งในส่วนของการอบรมระยะสั้น และการศึกษาต่อเนื่องตามวิชาชีพโดยใช้ระยะเวลาในการอบรมตั้งแต่ 1 เดือนขึ้นไป)',
    'หมวดการพัฒนาเฉพาะด้านในหน่วยงาน (การพัฒนาบุคลากร ในเรื่องที่เกี่ยวข้องกับงานที่รับผิดชอบ)',
    'หมวดด้านคุณภาพ (การพัฒนาระบบคุณภาพของโรงพยาบาล และการตรวจประเมินคุณภาพทั้งหมด)',
    'หมวดวิจัย (พัฒนาบุคลากรด้านงานวิจัยและงบสนับสนุนการทำวิจัย การนำเสนอผลงานวิชาการในระดับต่างๆ การเข้าร่วมประชุมวิชาการเกี่ยวกับงานวิจัย)',
  ];
  legends.forEach((line, i) => {
    ws.mergeCells(rowIdx, 1, rowIdx, 14);
    const cell = ws.getCell(rowIdx, 1);
    cell.value = line;
    applyCellStyle(cell, { bold: i === 0, size: 16 });
    rowIdx += 1;
  });
}

function appendProjectWorksheet(
  workbook: ExcelJS.Workbook,
  project: ProjectRecord,
  usedSheetNames: Set<string>
) {
  const meta = getPlanTemplateMeta(project.planType);
  const details = getEffectiveDetails(project);
  const baseName = `${meta.shortTitle} - ${project.projectName}`.slice(0, 31);
  const sheetName = sanitizeSheetName(baseName, usedSheetNames);
  const ws = workbook.addWorksheet(sheetName);

  switch (project.planType) {
    case 'plan1_action':
      buildPlan1Sheet(ws, project, details);
      break;
    case 'plan2_office_equip':
    case 'plan3_office_equip_2':
      buildPlan2Or3Sheet(ws, project, details);
      break;
    case 'plan4_construction':
    case 'plan5_medical_equip':
      buildPlan4Or5Sheet(ws, project, details);
      break;
    case 'plan6_computer_equip':
      buildPlan6Sheet(ws, project, details);
      break;
    case 'plan7_hr_dev':
      buildPlan7Sheet(ws, project, details);
      break;
  }
}

async function downloadWorkbook(workbook: ExcelJS.Workbook, filename: string) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportProjectToExcel(project: ProjectRecord): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ระบบติดตามสถานะแผนงานและโครงการ';
  workbook.created = new Date();
  const used = new Set<string>();
  appendProjectWorksheet(workbook, project, used);

  const meta = getPlanTemplateMeta(project.planType);
  const safeTitle = (project.projectName || meta.shortTitle)
    .replace(/[\\/?*[\]:"<>|]/g, '_')
    .slice(0, 40);
  await downloadWorkbook(workbook, `${meta.shortTitle}_${safeTitle}.xlsx`);
}

export async function exportProjectsBatchToExcel(projects: ProjectRecord[]): Promise<void> {
  if (projects.length === 0) return;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ระบบติดตามสถานะแผนงานและโครงการ';
  workbook.created = new Date();
  const used = new Set<string>();

  projects.forEach((proj) => {
    appendProjectWorksheet(workbook, proj, used);
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  await downloadWorkbook(workbook, `แบบฟอร์มแผนงานโครงการ_${dateTag}.xlsx`);
}
