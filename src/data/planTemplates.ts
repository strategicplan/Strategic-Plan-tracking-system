export type PlanType =
  | 'plan1_action'
  | 'plan2_office_equip'
  | 'plan3_office_equip_2'
  | 'plan4_construction'
  | 'plan5_medical_equip'
  | 'plan6_computer_equip'
  | 'plan7_hr_dev';

export interface PlanHeaderMeta {
  strategy: string;
  goal: string;
  planTitle: string;
  projectTitle: string;
  budgetYear: string;
  note: string;
}

export type PlanItemMap = Record<string, string | number | boolean>;

export interface PlanDetails {
  header: PlanHeaderMeta;
  items: PlanItemMap[];
}

export interface PlanTemplateMeta {
  type: PlanType;
  number: number;
  title: string;
  shortTitle: string;
  formCode?: string;
  contactNote: string;
  description: string;
}

export const PLAN_TEMPLATES: PlanTemplateMeta[] = [
  {
    type: 'plan1_action',
    number: 1,
    title: '1. แผนปฏิบัติการกลุ่มงาน (แผนงาน/โครงการ/กิจกรรม)',
    shortTitle: 'แผนปฏิบัติการกลุ่มงาน',
    contactNote: '* ถ้ามีมากกว่า 1 แผนงาน/โครงการ ให้แยกเป็นแต่ละรายการโครงการ',
    description:
      'ยุทธศาสตร์, เป้าประสงค์, แผนงาน, โครงการ และตารางกิจกรรม (หลักการและเหตุผล, วัตถุประสงค์, พื้นที่/กลุ่มเป้าหมาย, ระยะเวลา, งบประมาณ, ผลผลิต/ผลลัพธ์, KPI, ผู้รับผิดชอบ)',
  },
  {
    type: 'plan2_office_equip',
    number: 2,
    title: '2. แผนคำขอรายการครุภัณฑ์สำนักงาน',
    shortTitle: 'ครุภัณฑ์สำนักงาน',
    contactNote: 'หมายเหตุ (*) หากมีข้อสงสัย ติดต่อ งานพัสดุ เบอร์ 1046',
    description:
      'ลำดับ, รายการ, หน่วยนับ, จำนวนที่ตั้งขอ, ราคาต่อหน่วย (บาท), รวมเงิน (บาท), คำชี้แจงและเหตุผล',
  },
  {
    type: 'plan3_office_equip_2',
    number: 3,
    title: '3. แผนคำขอรายการครุภัณฑ์สำนักงาน (แบบฟอร์มชุดที่ 2)',
    shortTitle: 'ครุภัณฑ์สำนักงาน (ชุด 2)',
    contactNote: 'หมายเหตุ (*) หากมีข้อสงสัย ติดต่อ งานพัสดุ เบอร์ 1046',
    description:
      'ลำดับ, รายการ, หน่วยนับ, จำนวนที่ตั้งขอ, ราคาต่อหน่วย (บาท), รวมเงิน (บาท), คำชี้แจงและเหตุผล',
  },
  {
    type: 'plan4_construction',
    number: 4,
    title: '4. แผนคำขอรายการสิ่งก่อสร้าง',
    shortTitle: 'รายการสิ่งก่อสร้าง',
    contactNote: 'หมายเหตุ (*) หากมีข้อสงสัย ติดต่อ งานพัสดุ เบอร์ 1046',
    description:
      'ปี งปม., ลำดับ, รายการ, บัญชี กบรส., รหัสครุภัณฑ์, จำนวน, ราคาต่อหน่วย, รวมเงิน, ซื้อใหม่/ทดแทนของเดิม, สภาพครุภัณฑ์, เหตุผลและความจำเป็น',
  },
  {
    type: 'plan5_medical_equip',
    number: 5,
    title: '5. แผนคำขอรายการครุภัณฑ์การแพทย์ (ME-001)',
    shortTitle: 'ครุภัณฑ์การแพทย์ (ME-001)',
    formCode: 'ME-001',
    contactNote: 'หมายเหตุ (*) หากมีข้อสงสัย ติดต่อ งานศูนย์เครื่องมือแพทย์ เบอร์ 1059',
    description:
      'ปี งปม., ลำดับ, รายการครุภัณฑ์ (เรียงลำดับความสำคัญ), บัญชี กบรส., รหัสครุภัณฑ์, จำนวน, ราคาต่อหน่วย, รวมเงิน, ซื้อใหม่/ทดแทนของเดิม, สภาพ, เหตุผลและความจำเป็น',
  },
  {
    type: 'plan6_computer_equip',
    number: 6,
    title: '6. แผนคำขอรายการครุภัณฑ์คอมพิวเตอร์ (COM-001)',
    shortTitle: 'ครุภัณฑ์คอมพิวเตอร์ (COM-001)',
    formCode: 'COM-001',
    contactNote:
      'หมายเหตุ (*) ต้องป้อนข้อมูลให้ครบถ้วนประกอบการพิจารณา หากมีข้อสงสัยติดต่อศูนย์คอมพิวเตอร์ เบอร์ 1037',
    description:
      'ปี งปม., ลำดับ, รายการครุภัณฑ์ (*), สำรวจความคุ้มค่า (จำนวนผู้ใช้, อุปกรณ์เดิม, ปริมาณใช้งาน), จัดซื้อใหม่/ทดแทน, ไตรมาสที่ต้องการใช้งาน (Q1-Q4), เหตุผลและความจำเป็น (*)',
  },
  {
    type: 'plan7_hr_dev',
    number: 7,
    title: '7. แผนพัฒนาศักยภาพบุคลากร ระดับหน่วยงาน',
    shortTitle: 'พัฒนาศักยภาพบุคลากร',
    contactNote: 'แบ่งตาม 6 หมวด (Competency, CNE, Non-Nurse, เฉพาะด้าน, คุณภาพ, วิจัย)',
    description:
      'ลำดับ, หมวด, หลักสูตร/เรื่อง/กิจกรรม, ระยะเวลา, จำนวนคนที่ส่งอบรม, รายชื่อผู้อบรม, งบประมาณ, แหล่งงบประมาณ, รูปแบบการอบรม, เหตุผลการพัฒนา, หมายเหตุ',
  },
];

export const HR_DEV_CATEGORIES = [
  'หมวด Competency (หลักสูตรผู้บริหาร)',
  'หมวด Continuing Nurse Education',
  'หมวด Continuing Non Nurse Education',
  'หมวดการพัฒนาเฉพาะด้านในหน่วยงาน',
  'หมวดด้านคุณภาพ',
  'หมวดวิจัย',
] as const;

export const STRATEGY_OPTIONS = [
  '1. พัฒนาคุณภาพบริการทางการแพทย์ร่วมกับภาคีเครือข่าย',
  '2. สร้างเสริมพลังการแพทย์ปฐมภูมิและภาคีเครือข่ายในการจัดการสุขภาพ',
  '3. พัฒนาระบบบริหารจัดการสู่ Digital Health (สุขภาพดิจิทัล)',
  '4. เพิ่มประสิทธิภาพการบริหารทางการเงินการคลังให้มีเสถียรภาพ',
  '5. พัฒนาบุคลากรให้มีสมรรถนะสุขภาพดีมีความสุขในการทำงาน',
] as const;

export const GOAL_OPTIONS = [
  '1. บริการทางการแพทย์และสาธารณสุขที่มีคุณภาพได้มาตรฐาน',
  '2. ประชาชนมีความรอบรู้ด้านสุขภาพสามารถดูแลสุขภาพตนเองและครอบครัวได้',
  '3. ระบบเทคโนโลยีสารสนเทศมีความมั่นคงปลอดภัย',
  '4. สถานะทางการเงินการคลังมีความมั่นคงเพียงพอต่อการดำเนินงานและการพัฒนาโรงพยาบาลให้เติบโตอย่างยั่งยืน',
  '5. เป็นองค์กรแห่งการเรียนรู้(Learning Organization) บุคลากรมีสมรรถนะเพียงพอและเหมาะสมในการปฏิบัติงานให้มีประสิทธิภาพสูงมีความสุขสุขภาพดีและมีความสุขในการทำงาน',
] as const;

export const BUDGET_SOURCE_OPTIONS = [
  'เงินนอกงบประมาณเงินบำรุงโรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช',
  'เงินรับฝากโรงพยาบาลฯ',
  'โครงการอาชีวเวชศาสตร์ สำหรับการบริการทุติยภูมิ:คลินิกโรคจากการทำงาน (คลินิคโรค)',
  'เงินกองทุนประกันสังคม(ค่าใช้จ่ายในการพัฒนาสถานบริการ โรงพยาบาลสมเด็จพระเจ้าตากสินมหาราช 5%)',
] as const;

export interface BudgetDetailCategory {
  id: string;
  label: string;
  options: readonly string[];
}

export const BUDGET_DETAIL_GROUPS: readonly BudgetDetailCategory[] = [
  {
    id: 'speaker',
    label: '1. ค่าวิทยากร',
    options: [
      'ค่าของสมนาคุณวิทยากร จำนวน ...... ชิ้น ...... บาท',
      'ค่าชดเชยน้ำมันเชื้อเพลิง (รถส่วนบุคคลวิทยากร) ...... บาท',
      'ค่าเดินทางสำหรับวิทยากร ...... บาท',
      'ค่าที่พักสำหรับวิทยากร ...... คืน ๆ ละ ...... บาท',
      'ค่าสมนาคุณวิทยากร ภายนอกภาครัฐ (บรรยาย/ปฏิบัติ) จำนวน.....ชม.ๆ ละ.....บาท เป็นเงิน.....บาท',
    ],
  },
  {
    id: 'food',
    label: '2. ค่าอาหาร',
    options: [
      'ค่าอาหารว่างและเครื่องดื่ม จำนวน ......  มื้อ ๆ ละ ...... บาท จำนวน ...... คน',
      'ค่าอาหารกลางวัน จำนวน ...... มื้อ ๆ ละ ...... บาท จำนวน ...... คน',
      'ค่าอาหารครบทุกมื้อ ....... วัน ๆ ละ ...... บาท/คน จำนวน ...... คน',
      'ค่าอาหารไม่ครบทุกมื้อ ....... วัน ๆละ ...... บาท/คน จำนวน ...... คน',
    ],
  },
  {
    id: 'venue',
    label: '3. ค่าสถานที่',
    options: [
      'ค่าจ้างเหมาจัดสถานที่ ...... บาท',
      'ค่าเช่าสถานที่ จำนวน ...... วัน ...... บาท',
    ],
  },
  {
    id: 'other',
    label: '4. ค่าใช้จ่ายอื่น ๆ',
    options: [
      'ค่าของสมนาคุณในการดูงาน จำนวน ...... แห่ง(ไม่เกิน ๑,๕๐๐ ต่อแห่ง) ...... บาท',
      'ค่าเงินรางวัล จำนวน ...... รางวัล ...... บาท',
      'ค่าจัดทำป้ายโครงการ จำนวน ...... ป้าย ...... บาท',
      'ค่าจัดทำป้ายประชาสัมพันธ์ จำนวน ...... ป้าย ...... บาท',
      'ค่าจัดทำ/วัสดุ ประชาสัมพันธ์ ...... บาท',
      'ค่าจ้างที่ปรึกษา ...... บาท',
      'ค่าจ้างแปลเอกสาร จำนวน ...... แผ่น ...... บาท',
      'ค่าจ้างเหมารถยนต์ขนาดไม่เกิน ...... ที่นั่งจำนวน ...... คัน ...... วัน ๆ ละ ...... บาท',
      'ค่าชดเชยน้ำมันเชื้อเพลิง (รถส่วนบุคคลเจ้าหน้าที่) ...... บาท',
      'ค่าใช้จ่ายในพิธีเปิด - ปิด ...... บาท',
      'ค่าตอบแทนคณะกรรมการตัดสินการประกวด จำนวน ...... บาทต่อวัน',
      'ค่าตอบแทนปฏิบัติงานนอกเวลาราชการ ...... บาท',
      'ค่าเบี้ยเลี้ยง ...... วัน ๆ ละ ......... บาท จำนวน ........ คน',
      'ค่าโล่รางวัล จำนวน ...... รางวัล ...... บาท',
      'ค่าวัสดุ/อุปกรณ์ จำนวน ...... บาท',
    ],
  },
] as const;

export const BUDGET_DETAIL_OPTIONS: readonly string[] = BUDGET_DETAIL_GROUPS.flatMap(
  (group) => group.options
);

export const OFFICE_EQUIP_UNIT_OPTIONS = [
  'เครื่อง',
  'ตัว',
  'ชุด',
  'อัน',
  'ชิ้น',
  'ตู้',
  'โต๊ะ',
  'เก้าอี้',
  'เตียง',
  'คัน',
  'หลัง',
  'แผ่น',
  'บาน',
  'แผง',
  'เส้น',
  'ม้วน',
  'ใบ',
  'กล่อง',
  'คู่',
  'หลอด',
  'ดวง',
  'ระบบ',
  'งาน',
] as const;

export function getPlanTemplateMeta(planType: PlanType): PlanTemplateMeta {
  return PLAN_TEMPLATES.find((t) => t.type === planType) ?? PLAN_TEMPLATES[0];
}

export function createEmptyPlanHeader(budgetYear = '2568'): PlanHeaderMeta {
  return {
    strategy: '',
    goal: '',
    planTitle: '',
    projectTitle: '',
    budgetYear,
    note: '',
  };
}

export function createDefaultPlanItem(planType: PlanType, budgetYear = '2568'): PlanItemMap {
  switch (planType) {
    case 'plan1_action':
      return {
        activityName: '',
        rationale: '',
        objectives: '',
        targetArea: '',
        targetGroup: '',
        targetCount: '',
        duration: '',
        budgetAmount: 0,
        budgetSource: '',
        budgetDetail: '',
        outputs: '',
        outcomes: '',
        kpi: '',
        evalMethod: '',
        prefix: 'นาย',
        firstName: '',
        lastName: '',
        position: '',
        level: '',
        responsiblePerson: '',
      };
    case 'plan2_office_equip':
    case 'plan3_office_equip_2':
      return {
        itemName: '',
        unit: '',
        quantity: 1,
        unitPrice: 0,
        totalAmount: 0,
        reason: '',
      };
    case 'plan4_construction':
    case 'plan5_medical_equip':
      return {
        budgetYear,
        itemName: '',
        inGbrs: 'ไม่มี',
        assetCode: '',
        quantity: 1,
        unitPrice: 0,
        totalAmount: 0,
        isNewPurchase: true,
        existingCount: '',
        purchaseYear: '',
        existingAssetNo: '',
        condition: '',
        reason: '',
      };
    case 'plan6_computer_equip':
      return {
        budgetYear,
        itemName: '',
        userCount: 1,
        existingDeviceCount: 0,
        usagePeriod: 'ในเวลาราชการ',
        newQuantity: 1,
        unitPrice: 0,
        totalAmount: 0,
        replaceQuantity: 0,
        purchaseYear: '',
        existingAssetNo: '',
        condition: '',
        quarter1: true,
        quarter2: false,
        quarter3: false,
        quarter4: false,
        reason: '',
      };
    case 'plan7_hr_dev':
      return {
        category: HR_DEV_CATEGORIES[0],
        courseTitle: '',
        duration: '',
        traineeCount: 1,
        traineeNames: '',
        budgetAmount: 0,
        budgetSource: '',
        formatSelf: false,
        formatHospital: true,
        formatExternal: false,
        reasonServicePlan: false,
        reasonStrategy: true,
        reasonProblem: false,
        note: '',
      };
  }
}

export function createDefaultPlanDetails(planType: PlanType, budgetYear = '2568'): PlanDetails {
  return {
    header: createEmptyPlanHeader(budgetYear),
    items: [createDefaultPlanItem(planType, budgetYear)],
  };
}

export function calculatePlanDetailsBudget(planType: PlanType, details: PlanDetails): number {
  return details.items.reduce((sum, item) => {
    if (planType === 'plan1_action' || planType === 'plan7_hr_dev') {
      const amt = Number(item.budgetAmount ?? 0);
      return sum + (Number.isFinite(amt) ? amt : 0);
    }
    if (planType === 'plan6_computer_equip') {
      const qty = Number(item.newQuantity ?? 0) > 0
        ? Number(item.newQuantity ?? 0)
        : Number(item.replaceQuantity ?? 0);
      const price = Number(item.unitPrice ?? 0);
      const explicit = Number(item.totalAmount ?? 0);
      const val = explicit > 0 ? explicit : qty * price;
      return sum + (Number.isFinite(val) ? val : 0);
    }
    const total = Number(item.totalAmount ?? 0);
    const calc = Number(item.quantity ?? 0) * Number(item.unitPrice ?? 0);
    const val = total > 0 ? total : calc;
    return sum + (Number.isFinite(val) ? val : 0);
  }, 0);
}
