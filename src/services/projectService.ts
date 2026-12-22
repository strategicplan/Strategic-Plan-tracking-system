import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  createEmptyPlanHeader,
  PLAN_TEMPLATES,
  type PlanDetails,
  type PlanItemMap,
  type PlanType,
} from '../data/planTemplates';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  deriveOverallStatus,
  type ProjectDraft,
  type ProjectRecord,
  type WorkflowStep,
} from '../types/project';

const PROJECTS_COLLECTION = 'projects';

const VALID_PLAN_TYPES: PlanType[] = PLAN_TEMPLATES.map((t) => t.type);

function clampString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function clampAmount(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(Math.round(num * 100) / 100, BLUEPRINT_LIMITS.maxAmount);
}

function sanitizeStep(step: WorkflowStep | undefined): WorkflowStep {
  const validStatuses = ['pending', 'in_progress', 'completed', 'returned'] as const;
  const status =
    step && validStatuses.includes(step.status) ? step.status : 'pending';
  return {
    status,
    date: clampString(step?.date ?? '', BLUEPRINT_LIMITS.date),
    note: clampString(step?.note ?? '', BLUEPRINT_LIMITS.note),
  };
}

function sanitizePlanType(value: unknown): PlanType {
  if (typeof value === 'string' && VALID_PLAN_TYPES.includes(value as PlanType)) {
    return value as PlanType;
  }
  return 'plan1_action';
}

function sanitizePlanItem(item: unknown): PlanItemMap {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return {};
  const result: PlanItemMap = {};
  for (const [key, val] of Object.entries(item as Record<string, unknown>)) {
    if (typeof val === 'string') {
      result[key] = val.trim().slice(0, 4000);
    } else if (typeof val === 'number') {
      result[key] = Number.isFinite(val) ? val : 0;
    } else if (typeof val === 'boolean') {
      result[key] = val;
    }
  }
  return result;
}

function sanitizePlanDetails(details: unknown): PlanDetails {
  const d =
    details && typeof details === 'object' && !Array.isArray(details)
      ? (details as Partial<PlanDetails>)
      : {};
  const rawHeader =
    d.header && typeof d.header === 'object' ? d.header : createEmptyPlanHeader();
  const header = {
    strategy: clampString(rawHeader.strategy, 300),
    goal: clampString(rawHeader.goal, 300),
    planTitle: clampString(rawHeader.planTitle, 300),
    projectTitle: clampString(rawHeader.projectTitle, 300),
    budgetYear: clampString(rawHeader.budgetYear, 20),
    note: clampString(rawHeader.note, 500),
  };
  const items = Array.isArray(d.items)
    ? d.items.slice(0, 50).map(sanitizePlanItem)
    : [];
  return { header, items };
}

export function sanitizeProjectDraft(draft: ProjectDraft, preserveArchived = false): ProjectDraft {
  const sanitizedSteps = {
    step3_projectApproval: sanitizeStep(draft.step3_projectApproval),
    step4_finance: sanitizeStep(draft.step4_finance),
    step5_legal: sanitizeStep(draft.step5_legal),
    step6_director: sanitizeStep(draft.step6_director),
    step7_ssj: sanitizeStep(draft.step7_ssj),
    step8_unitReturn1: sanitizeStep(draft.step8_unitReturn1),
    step9_operationApproval: sanitizeStep(draft.step9_operationApproval),
    step10_unitReturn2: sanitizeStep(draft.step10_unitReturn2),
    step11_financialSummary: sanitizeStep(draft.step11_financialSummary),
  };

  const projectName = clampString(draft.projectName, BLUEPRINT_LIMITS.projectName) || 'โครงการไม่มีชื่อ';

  const overallStatus = deriveOverallStatus(
    {
      ...sanitizedSteps,
      overallStatus: draft.overallStatus,
    },
    preserveArchived
  );

  return {
    projectName,
    projectCode: clampString(draft.projectCode, BLUEPRINT_LIMITS.projectCode),
    missionGroup: clampString(draft.missionGroup, BLUEPRINT_LIMITS.missionGroup),
    responsibleUnit: clampString(draft.responsibleUnit, BLUEPRINT_LIMITS.responsibleUnit),
    submitterName: clampString(draft.submitterName, BLUEPRINT_LIMITS.submitterName),
    planType: sanitizePlanType(draft.planType),
    planDetails: sanitizePlanDetails(draft.planDetails),
    fiscalYear: clampString(draft.fiscalYear, BLUEPRINT_LIMITS.fiscalYear),
    budgetAmount: clampAmount(draft.budgetAmount),
    ...sanitizedSteps,
    submittedFinanceAmount: clampAmount(draft.submittedFinanceAmount),
    financeReceivedDate: clampString(draft.financeReceivedDate, BLUEPRINT_LIMITS.date),
    overallStatus,
  };
}

function generateValidProjectId(): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `proj_${Date.now()}_${randomPart}`;
}

export function subscribeToProjects(
  userId: string,
  isAdmin: boolean,
  onData: (projects: ProjectRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = isAdmin
    ? query(collection(db, PROJECTS_COLLECTION), limit(500))
    : query(collection(db, PROJECTS_COLLECTION), where('ownerId', '==', userId), limit(500));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ProjectRecord[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(data.ownerId ?? ''),
          projectName: String(data.projectName ?? ''),
          projectCode: String(data.projectCode ?? ''),
          missionGroup: String(data.missionGroup ?? ''),
          responsibleUnit: String(data.responsibleUnit ?? ''),
          submitterName: String(data.submitterName ?? ''),
          planType: sanitizePlanType(data.planType),
          planDetails: sanitizePlanDetails(data.planDetails),
          fiscalYear: String(data.fiscalYear ?? ''),
          budgetAmount: Number(data.budgetAmount ?? 0),
          step3_projectApproval: sanitizeStep(data.step3_projectApproval),
          step4_finance: sanitizeStep(data.step4_finance),
          step5_legal: sanitizeStep(data.step5_legal),
          step6_director: sanitizeStep(data.step6_director),
          step7_ssj: sanitizeStep(data.step7_ssj),
          step8_unitReturn1: sanitizeStep(data.step8_unitReturn1),
          step9_operationApproval: sanitizeStep(data.step9_operationApproval),
          step10_unitReturn2: sanitizeStep(data.step10_unitReturn2),
          step11_financialSummary: sanitizeStep(data.step11_financialSummary),
          submittedFinanceAmount: Number(data.submittedFinanceAmount ?? 0),
          financeReceivedDate: String(data.financeReceivedDate ?? ''),
          overallStatus: (data.overallStatus ?? 'in_progress') as ProjectRecord['overallStatus'],
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });

      items.sort((a, b) => {
        const getMillis = (ts: unknown): number => {
          if (
            ts &&
            typeof ts === 'object' &&
            'toMillis' in ts &&
            typeof (ts as { toMillis: () => number }).toMillis === 'function'
          ) {
            return (ts as { toMillis: () => number }).toMillis();
          }
          return 0;
        };
        return getMillis(b.updatedAt) - getMillis(a.updatedAt);
      });

      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, PROJECTS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createProject(
  userId: string,
  draft: ProjectDraft,
  isAdmin = false
): Promise<string> {
  const id = generateValidProjectId();
  const sanitized = sanitizeProjectDraft(draft, false);

  const payload: ProjectDraft = isAdmin
    ? {
        ...sanitized,
        overallStatus: sanitized.overallStatus === 'archived' ? 'completed' : sanitized.overallStatus,
      }
    : {
        ...sanitized,
        step3_projectApproval: {
          ...sanitized.step3_projectApproval,
          status:
            sanitized.step3_projectApproval.status === 'pending' ? 'pending' : 'in_progress',
        },
        step4_finance: { status: 'pending', date: '', note: '' },
        step5_legal: { status: 'pending', date: '', note: '' },
        step6_director: { status: 'pending', date: '', note: '' },
        step7_ssj: { status: 'pending', date: '', note: '' },
        step8_unitReturn1: { status: 'pending', date: '', note: '' },
        step9_operationApproval: { status: 'pending', date: '', note: '' },
        step10_unitReturn2: { status: 'pending', date: '', note: '' },
        step11_financialSummary: { status: 'pending', date: '', note: '' },
        submittedFinanceAmount: 0,
        financeReceivedDate: '',
        overallStatus: 'in_progress',
      };

  const ref = doc(db, PROJECTS_COLLECTION, id);

  try {
    await setDoc(ref, {
      ownerId: userId,
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    const debugContext = {
      mode: isAdmin ? 'admin' : 'user',
      ownerPrefix: userId.slice(0, 8),
      ownerLen: userId.length,
      planType: payload.planType,
      budgetAmount: payload.budgetAmount,
      overallStatus: payload.overallStatus,
      step3Status: payload.step3_projectApproval.status,
      itemsCount: payload.planDetails.items.length,
    };
    console.error('CreateProject payload summary:', { id, ...debugContext });
    handleFirestoreError(error, OperationType.CREATE, `${PROJECTS_COLLECTION}/${id}`, debugContext);
  }
}

export async function updateProject(
  projectId: string,
  draft: ProjectDraft,
  preserveArchived = false
): Promise<void> {
  const sanitized = sanitizeProjectDraft(draft, preserveArchived);
  const ref = doc(db, PROJECTS_COLLECTION, projectId);

  try {
    await updateDoc(ref, {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${PROJECTS_COLLECTION}/${projectId}`);
  }
}

export async function updateProjectMetadata(
  projectId: string,
  draft: ProjectDraft
): Promise<void> {
  const sanitized = sanitizeProjectDraft(draft, false);
  const ref = doc(db, PROJECTS_COLLECTION, projectId);
  try {
    await updateDoc(ref, {
      ...sanitized,
      overallStatus: sanitized.overallStatus === 'completed' ? 'in_progress' : sanitized.overallStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${PROJECTS_COLLECTION}/${projectId}`);
  }
}

export async function updateProjectPlanDetails(
  projectId: string,
  planDetails: PlanDetails
): Promise<void> {
  const sanitizedDetails = sanitizePlanDetails(planDetails);
  const ref = doc(db, PROJECTS_COLLECTION, projectId);
  try {
    await updateDoc(ref, {
      planDetails: sanitizedDetails,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${PROJECTS_COLLECTION}/${projectId}`);
  }
}

export async function submitUserStageUpdate(
  projectId: string,
  draft: ProjectDraft
): Promise<void> {
  const sanitized = sanitizeProjectDraft(draft, false);
  const safeStep = (next: WorkflowStep): WorkflowStep => ({
    ...next,
    status: next.status === 'completed' || next.status === 'returned' ? 'in_progress' : next.status,
  });

  const step3 =
    draft.step3_projectApproval.status === 'completed'
      ? draft.step3_projectApproval
      : safeStep(sanitized.step3_projectApproval);
  const step9 =
    draft.step9_operationApproval.status === 'completed'
      ? draft.step9_operationApproval
      : safeStep(sanitized.step9_operationApproval);
  const step11 =
    draft.step11_financialSummary.status === 'completed'
      ? draft.step11_financialSummary
      : safeStep(sanitized.step11_financialSummary);

  const nextOverall = deriveOverallStatus({
    ...sanitized,
    step3_projectApproval: step3,
    step9_operationApproval: step9,
    step11_financialSummary: step11,
  });

  const ref = doc(db, PROJECTS_COLLECTION, projectId);
  try {
    await updateDoc(ref, {
      submitterName: sanitized.submitterName,
      missionGroup: sanitized.missionGroup,
      planType: sanitized.planType,
      planDetails: sanitized.planDetails,
      fiscalYear: sanitized.fiscalYear,
      budgetAmount: sanitized.budgetAmount,
      step3_projectApproval: step3,
      step9_operationApproval: step9,
      step11_financialSummary: step11,
      submittedFinanceAmount: sanitized.submittedFinanceAmount,
      overallStatus: nextOverall === 'completed' ? 'in_progress' : nextOverall,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${PROJECTS_COLLECTION}/${projectId}`);
  }
}

export async function archiveProject(projectId: string): Promise<void> {
  const ref = doc(db, PROJECTS_COLLECTION, projectId);
  try {
    await updateDoc(ref, {
      overallStatus: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${PROJECTS_COLLECTION}/${projectId}`);
  }
}

export async function deleteProject(projectId: string): Promise<void> {
  const ref = doc(db, PROJECTS_COLLECTION, projectId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${PROJECTS_COLLECTION}/${projectId}`);
  }
}

export async function seedSampleProjects(userId: string): Promise<void> {
  const samples: ProjectDraft[] = [
    {
      projectName: 'โครงการพัฒนาระบบบริการสุขภาพปฐมภูมิและคลินิกหมอครอบครัว',
      projectCode: 'สธ 0432/102',
      missionGroup: '5. กลุ่มพัฒนาระบบบริการและสนับสนุนบริการสุขภาพ',
      responsibleUnit: 'พัฒนาคุณภาพบริการและมาตรฐาน',
      submitterName: 'น.ส.วิภาวี ศรีสุข',
      planType: 'plan1_action',
      planDetails: {
        header: {
          strategy: 'ยุทธศาสตร์การพัฒนาระบบบริการสุขภาพปฐมภูมิ',
          goal: 'ประชาชนเข้าถึงบริการสุขภาพใกล้บ้านอย่างมีคุณภาพ',
          planTitle: 'แผนพัฒนาระบบบริการสุขภาพปฐมภูมิ',
          projectTitle: 'โครงการพัฒนาระบบบริการสุขภาพปฐมภูมิและคลินิกหมอครอบครัว',
          budgetYear: '2568-2569',
          note: '',
        },
        items: [
          {
            activityName: 'กิจกรรมที่ 1 อบรมเชิงปฏิบัติการทีมหมอครอบครัว',
            rationale: 'เพื่อเพิ่มศักยภาพการดูแลผู้ป่วยต่อเนื่องในชุมชน',
            objectives: '1. พัฒนาทักษะทีมสหวิชาชีพ\n2. เพิ่มความครอบคลุมการเยี่ยมบ้าน',
            targetArea: 'เครือข่ายบริการปฐมภูมิ',
            targetGroup: 'บุคลากรคลินิกหมอครอบครัว 60 คน',
            duration: 'ต.ค. 2568 - มี.ค. 2569',
            budgetAmount: 450000,
            budgetSource: 'งบค่าบริการทางการแพทย์',
            outputs: '1. บุคลากรผ่านการอบรม 60 คน',
            outcomes: '1. ผู้ป่วยเรื้อรังได้รับการติดตามต่อเนื่อง 90%',
            kpi: '1. อัตราการเยี่ยมบ้านครบตามเกณฑ์ >= 90%',
            evalMethod: '1. ทะเบียนการเยี่ยมบ้านและแบบประเมิน',
            responsiblePerson: 'น.ส.วิภาวี ศรีสุข / พยาบาลวิชาชีพชำนาญการ',
          },
        ],
      },
      fiscalYear: '2570',
      budgetAmount: 450000,
      step3_projectApproval: { status: 'completed', date: '2026-10-05', note: 'ส่งเรื่องผ่านระบบสารบรรณ' },
      step4_finance: { status: 'completed', date: '2026-10-09', note: 'ตรวจหมวดงบดำเนินงานครบถ้วน' },
      step5_legal: { status: 'completed', date: '2026-10-12', note: 'ไม่ขัดต่อระเบียบพัสดุ' },
      step6_director: { status: 'completed', date: '2026-10-15', note: 'ผอ. ลงนามอนุมัติแล้ว' },
      step7_ssj: { status: 'completed', date: '2026-10-22', note: 'สสจ. อนุมัติเลขที่ พช 0033/245' },
      step8_unitReturn1: { status: 'completed', date: '2026-10-25', note: 'คุณวิภาวี รับเอกสารคืน' },
      step9_operationApproval: { status: 'completed', date: '2026-11-02', note: 'ขออนุมัติดำเนินการอบรม 2 รุ่น' },
      step10_unitReturn2: { status: 'completed', date: '2026-11-06', note: 'คุณวิภาวี รับคืนเพื่อจัดอบรม' },
      step11_financialSummary: { status: 'completed', date: '2026-11-24', note: 'นำส่งใบสำคัญรับเงินครบถ้วน' },
      submittedFinanceAmount: 432850,
      financeReceivedDate: '2026-11-26',
      overallStatus: 'completed',
    },
    {
      projectName: 'คำขอจัดหาเครื่องติดตามสัญญาณชีพผู้ป่วยหนัก MICU (ME-001)',
      projectCode: 'สธ 0432/118',
      missionGroup: '2. กลุ่มการพยาบาล',
      responsibleUnit: 'MICU',
      submitterName: 'นายธนากร มั่นคง',
      planType: 'plan5_medical_equip',
      planDetails: {
        header: {
          strategy: '',
          goal: '',
          planTitle: '',
          projectTitle: '',
          budgetYear: '2568',
          note: '',
        },
        items: [
          {
            budgetYear: '2568',
            itemName: 'เครื่องติดตามสัญญาณชีพข้างเตียงผู้ป่วยวิกฤต',
            inGbrs: 'มี',
            assetCode: '6515-001-0001',
            quantity: 2,
            unitPrice: 142500,
            totalAmount: 285000,
            isNewPurchase: false,
            existingCount: '4',
            purchaseYear: '2558',
            existingAssetNo: '7440-001-0021',
            condition: 'ชำรุด',
            reason: 'เครื่องเดิมใช้งานเกิน 10 ปี มีความคลาดเคลื่อนในการวัดค่าสัญญาณชีพ',
          },
        ],
      },
      fiscalYear: '2570',
      budgetAmount: 285000,
      step3_projectApproval: { status: 'completed', date: '2026-10-18', note: 'ยื่นแผนคำขอครุภัณฑ์การแพทย์' },
      step4_finance: { status: 'completed', date: '2026-10-21', note: 'กันเงินงบประมาณเรียบร้อย' },
      step5_legal: { status: 'completed', date: '2026-10-24', note: 'ผ่านการตรวจสอบข้อกำหนด TOR' },
      step6_director: { status: 'completed', date: '2026-10-28', note: 'ผอ. อนุมัติตามเสนอ' },
      step7_ssj: { status: 'completed', date: '2026-11-04', note: 'สสจ. ลงนามรับทราบ' },
      step8_unitReturn1: { status: 'completed', date: '2026-11-07', note: 'คุณธนากร รับเอกสารคืน' },
      step9_operationApproval: { status: 'in_progress', date: '2026-11-18', note: 'อยู่ระหว่างรออนุมัติจัดซื้อ' },
      step10_unitReturn2: { status: 'pending', date: '', note: '' },
      step11_financialSummary: { status: 'pending', date: '', note: '' },
      submittedFinanceAmount: 0,
      financeReceivedDate: '',
      overallStatus: 'in_progress',
    },
    {
      projectName: 'แผนพัฒนาศักยภาพบุคลากร ด้านความปลอดภัยห้องปฏิบัติการ',
      projectCode: 'สธ 0432/129',
      missionGroup: '1. กลุ่มทุติยภูมิและตติยภูมิ',
      responsibleUnit: 'เทคนิคการแพทย์และพยาธิวิทยาคลินิก',
      submitterName: 'พญ.ศศิธร รุ่งเรือง',
      planType: 'plan7_hr_dev',
      planDetails: {
        header: {
          strategy: '',
          goal: '',
          planTitle: '',
          projectTitle: '',
          budgetYear: '2568',
          note: '',
        },
        items: [
          {
            category: 'หมวด Continuing Non Nurse Education',
            courseTitle: 'อบรมมาตรฐานความปลอดภัยทางห้องปฏิบัติการ ISO 15189',
            duration: '3 วัน',
            traineeCount: 5,
            traineeNames: 'ทนพ.สมชาย, ทนพ.กนกวรรณ และคณะ',
            budgetAmount: 165000,
            budgetSource: 'เงินบำรุงโรงพยาบาล',
            formatSelf: false,
            formatHospital: false,
            formatExternal: true,
            reasonServicePlan: true,
            reasonStrategy: true,
            reasonProblem: false,
            note: 'เตรียมความพร้อมตรวจประเมินคุณภาพประจำปี',
          },
        ],
      },
      fiscalYear: '2570',
      budgetAmount: 165000,
      step3_projectApproval: { status: 'completed', date: '2026-11-01', note: 'ส่งโครงการฉบับปรับปรุง' },
      step4_finance: { status: 'completed', date: '2026-11-05', note: 'ผ่านการเงิน' },
      step5_legal: { status: 'in_progress', date: '2026-11-12', note: 'นิติกรกำลังตรวจรายละเอียดการอบรม' },
      step6_director: { status: 'pending', date: '', note: '' },
      step7_ssj: { status: 'pending', date: '', note: '' },
      step8_unitReturn1: { status: 'pending', date: '', note: '' },
      step9_operationApproval: { status: 'pending', date: '', note: '' },
      step10_unitReturn2: { status: 'pending', date: '', note: '' },
      step11_financialSummary: { status: 'pending', date: '', note: '' },
      submittedFinanceAmount: 0,
      financeReceivedDate: '',
      overallStatus: 'in_progress',
    },
    {
      projectName: 'แผนคำขอรายการครุภัณฑ์สำนักงาน กลุ่มงานเวชกรรมสังคม',
      projectCode: 'สธ 0432/134',
      missionGroup: '4. กลุ่มปฐมภูมิ',
      responsibleUnit: 'เวชกรรมสังคม',
      submitterName: 'นางปวีณา ใจดี',
      planType: 'plan2_office_equip',
      planDetails: {
        header: {
          strategy: '',
          goal: '',
          planTitle: '',
          projectTitle: '',
          budgetYear: '2568',
          note: '',
        },
        items: [
          {
            itemName: 'เครื่องปรับอากาศแบบแยกส่วน ขนาด 24,000 บีทียู',
            unit: 'เครื่อง',
            quantity: 4,
            unitPrice: 38000,
            totalAmount: 152000,
            reason: 'ทดแทนเครื่องเดิมที่ชำรุดในห้องตรวจคัดกรองผู้สูงอายุ',
          },
        ],
      },
      fiscalYear: '2570',
      budgetAmount: 152000,
      step3_projectApproval: { status: 'completed', date: '2026-10-10', note: 'ส่งคำขออนุมัติโครงการ' },
      step4_finance: { status: 'returned', date: '2026-10-14', note: 'ขอแนบใบเสนอราคาอ้างอิงเพิ่มเติม' },
      step5_legal: { status: 'pending', date: '', note: '' },
      step6_director: { status: 'pending', date: '', note: '' },
      step7_ssj: { status: 'pending', date: '', note: '' },
      step8_unitReturn1: { status: 'pending', date: '', note: '' },
      step9_operationApproval: { status: 'pending', date: '', note: '' },
      step10_unitReturn2: { status: 'pending', date: '', note: '' },
      step11_financialSummary: { status: 'pending', date: '', note: '' },
      submittedFinanceAmount: 0,
      financeReceivedDate: '',
      overallStatus: 'returned',
    },
    {
      projectName: 'คำขอครุภัณฑ์คอมพิวเตอร์ ระบบสารสนเทศโรงพยาบาล (COM-001)',
      projectCode: 'สธ 0432/141',
      missionGroup: '6. กลุ่มสุขภาพดิจิทัล',
      responsibleUnit: 'เทคโนโลยีสารสนเทศ',
      submitterName: 'นายศิริพร ชัยวัฒน์',
      planType: 'plan6_computer_equip',
      planDetails: {
        header: {
          strategy: '',
          goal: '',
          planTitle: '',
          projectTitle: '',
          budgetYear: '2568',
          note: '',
        },
        items: [
          {
            budgetYear: '2568',
            itemName: 'เครื่องคอมพิวเตอร์สำหรับงานประมวลผล (All-in-One)',
            userCount: 15,
            existingDeviceCount: 10,
            usagePeriod: 'ตลอด 24 ชั่วโมง',
            newQuantity: 10,
            unitPrice: 28000,
            totalAmount: 280000,
            replaceQuantity: 5,
            purchaseYear: '2561',
            existingAssetNo: '7440-001-0112',
            condition: 'ชำรุด',
            quarter1: true,
            quarter2: true,
            quarter3: false,
            quarter4: false,
            reason: 'รองรับระบบเวชระเบียนอิเล็กทรอนิกส์ (EMR) และทดแทนเครื่องที่เสื่อมสภาพ',
          },
        ],
      },
      fiscalYear: '2570',
      budgetAmount: 280000,
      step3_projectApproval: { status: 'completed', date: '2026-10-08', note: 'ยื่นแผน COM-001' },
      step4_finance: { status: 'completed', date: '2026-10-12', note: 'ผ่านการเงิน' },
      step5_legal: { status: 'completed', date: '2026-10-16', note: 'ผ่านนิติกร' },
      step6_director: { status: 'completed', date: '2026-10-19', note: 'ผอ. อนุมัติ' },
      step7_ssj: { status: 'completed', date: '2026-10-27', note: 'สสจ. อนุมัติ' },
      step8_unitReturn1: { status: 'completed', date: '2026-10-30', note: 'คุณศิริพร รับคืน' },
      step9_operationApproval: { status: 'completed', date: '2026-11-05', note: 'อนุมัติดำเนินการแล้ว' },
      step10_unitReturn2: { status: 'completed', date: '2026-11-08', note: 'ส่งมอบงานงวด 1' },
      step11_financialSummary: { status: 'in_progress', date: '2026-11-28', note: 'กำลังรวบรวมใบเสร็จส่งการเงิน' },
      submittedFinanceAmount: 274000,
      financeReceivedDate: '',
      overallStatus: 'in_progress',
    },
  ];

  const batch = writeBatch(db);
  samples.forEach((sample, index) => {
    const id = `proj_sample_${Date.now()}_${index + 1}`;
    const sanitized = sanitizeProjectDraft(sample, false);
    const ref = doc(db, PROJECTS_COLLECTION, id);
    batch.set(ref, {
      ownerId: userId,
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, PROJECTS_COLLECTION);
  }
}
