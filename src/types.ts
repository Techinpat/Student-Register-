export interface Registration {
  _row?: number;
  appId: string;
  academicYear: string;
  round: string;
  level: string;
  department: string;
  deptCode: string;
  createdAt: string;
  title: string;
  firstName: string;
  lastName: string;
  firstNameEn?: string;
  lastNameEn?: string;
  gender: string;
  birthDate: string;
  age: number;
  idCard: string;
  nationality?: string;
  ethnicity?: string;
  religion?: string;
  congenitalDisease?: string;
  bloodGroup?: string;
  weight?: string | number;
  height?: string | number;
  disability?: string;
  specialAbility?: string;
  hobby?: string;
  addressNo?: string;
  moo?: string;
  soi?: string;
  road?: string;
  subdistrict?: string;
  district?: string;
  province?: string;
  zipcode?: string;
  phone: string;
  lineId?: string;
  email?: string;
  prevSchool: string;
  prevSchoolProvince?: string;
  eduLevel?: string;
  prevMajor?: string;
  gradYear?: string;
  gpa: number;
  fatherName?: string;
  fatherOccupation?: string;
  fatherIncome?: string;
  fatherPhone?: string;
  motherName?: string;
  motherOccupation?: string;
  motherIncome?: string;
  motherPhone?: string;
  familyStatus?: string;
  guardianName?: string;
  guardianRelation?: string;
  guardianPhone?: string;
  nameChangedDetail?: string;
  contactAddressSame?: boolean;
  contactAddressNo?: string;
  contactMoo?: string;
  contactSoi?: string;
  contactRoad?: string;
  contactSubdistrict?: string;
  contactDistrict?: string;
  contactProvince?: string;
  contactZipcode?: string;
  refPersonName?: string;
  refPersonRelation?: string;
  refPersonPhone?: string;
  customFields?: Record<string, any>;
  status: 'รอตรวจสอบ' | 'รอเอกสาร' | 'ผ่านการตรวจสอบ' | 'ผู้มีสิทธิ์สอบสัมภาษณ์' | 'มีสิทธิ์รายงานตัว/มอบตัว' | 'มอบตัวแล้ว' | 'ไม่ผ่านการพิจารณา';
  isPendingDocuments?: boolean;
  pendingDocReason?: string;
  notes?: string;
  photoUrl?: string;
  pdpaConsentRequired?: boolean;
  pdpaConsentMedia?: boolean;
  pdpaConsentMarketing?: boolean;
  pdpaStudentSignatureName?: string;
  pdpaGuardianSignatureName?: string;
  pdpaMaskingAcknowledged?: boolean;
  goodConductDocUrl?: string;
  goodConductDocName?: string;
  transcriptDocUrl?: string;
  transcriptDocName?: string;
  idCardDocUrl?: string;
  idCardDocName?: string;
  houseRegDocUrl?: string;
  houseRegDocName?: string;
  parentIdCardDocUrl?: string;
  parentIdCardDocName?: string;
  sportsDocUrl?: string;
  sportsDocName?: string;
  channel?: 'LINE OA' | 'Facebook Messenger' | 'Telegram Bot' | 'Web Direct' | string;
}

export interface TelegramConfig {
  enabled: boolean;
  botToken: string;
  botUsername: string;
  botUrl: string;
  title: string;
  description: string;
  welcomeMessage: string;
  enableAiAssistant: boolean;
  persistentMenuEnabled: boolean;
  menuButtons?: {
    row1: string[];
    row2: string[];
    row3: string[];
  };
  webhookActive?: boolean;
  webhookUrl?: string;
  lastConnected?: string;
  botFirstName?: string;
}

export interface SocialChannelsConfig {
  lineOa: {
    enabled: boolean;
    lineId: string;
    addFriendUrl: string;
    title: string;
    description: string;
    welcomeMessage: string;
  };
  facebook: {
    enabled: boolean;
    pageName: string;
    pageUrl: string;
    messengerUrl: string;
    title: string;
    description: string;
    welcomeMessage: string;
  };
  telegram?: TelegramConfig;
  updatedAt?: string;
}

export interface Department {
  level: 'ปวช.' | 'ปวส.';
  code: string;
  name: string;
  active: boolean;
}

export interface AdminUser {
  email: string;
  role: 'แอดมินหลัก' | 'ผู้อำนวยการ' | 'รองผู้อำนวยการ' | 'กลุ่มงานวิชาการ' | 'กลุ่มงานพัฒนานักเรียน นักศึกษา' | 'กลุ่มงานบริหารทรัพยากร' | 'กลุ่มงานแผนงานและงบประมาณ' | 'กลุ่มงานกลยุทธ์และความร่วมมือ' | 'งานทะเบียนและงานแนะแนว' | 'งานแนะแนว' | 'งานทะเบียน' | 'งานการเงิน' | string;
  active: boolean;
  name: string;
  createdAt: string;
  password?: string;
}

export interface CustomField {
  id: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'checkbox';
  required: boolean;
  active: boolean;
  options?: string[]; // for select dropdown
  createdAt: string;
}

const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
];

export function formatThaiBirthDate(dateStr?: string): string {
  if (!dateStr) return "-";
  const parts = dateStr.split(/[-/]/);
  if (parts.length === 3) {
    if (parts[0].length === 2 && parts[2].length === 4) {
      return dateStr;
    }
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const d = parseInt(parts[2], 10);
    if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
      const yearBE = y < 2400 ? y + 543 : y;
      const dStr = d.toString().padStart(2, "0");
      const mStr = m.toString().padStart(2, "0");
      return `${dStr}/${mStr}/${yearBE}`;
    }
  }
  return dateStr;
}

export function formatThaiBirthDateFull(dateStr?: string): string {
  if (!dateStr) return "-";
  const parts = dateStr.split(/[-/]/);
  if (parts.length === 3) {
    let y = parseInt(parts[0], 10);
    let m = parseInt(parts[1], 10);
    let d = parseInt(parts[2], 10);
    
    if (parts[0].length === 2 && parts[2].length === 4) {
      d = parseInt(parts[0], 10);
      m = parseInt(parts[1], 10);
      y = parseInt(parts[2], 10);
    }

    if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
      const yearBE = y < 2400 ? y + 543 : y;
      const monthThai = THAI_MONTHS[m - 1] || "";
      return `${d} ${monthThai} พ.ศ. ${yearBE}`;
    }
  }
  return dateStr;
}

export interface AdmissionRoundInfo {
  name: string;
  fullName: string;
  startDate: string;
  endDate: string;
  dateDisplay: string;
  isOpen: boolean;
  status: 'open' | 'closed' | 'upcoming';
  statusNotice: string;
  description: string;
}

export interface AdmissionConfig {
  academicYear: string;
  quotaRound: AdmissionRoundInfo;
  generalRound: AdmissionRoundInfo;
  announcementBanner: {
    enabled: boolean;
    badge: string;
    title: string;
    details: string;
  };
  teacherRecruitment?: {
    isOpen: boolean;
    status: 'open' | 'closed';
    closedNoticeTitle?: string;
    closedNoticeDetails?: string;
    contactInfo?: string;
    updatedAt?: string;
  };
  updatedAt: string;
}

/**
 * Returns a permanent, non-expiring public URL for application sharing,
 * QR codes, printouts, and embeds by automatically mapping transient `ais-dev-` URLs to permanent `ais-pre-` preview URLs.
 */
export function getPersistentAppUrl(): string {
  if (typeof window === "undefined") return "https://admission.trct.ac.th";
  let url = window.location.origin;
  if (url.includes("ais-dev-")) {
    url = url.replace("ais-dev-", "ais-pre-");
  }
  return url;
}

export interface TeacherPosition {
  id: string;
  code: string;
  title: string;
  category: 'ครูผู้สอน' | 'บุคลากรทางการศึกษา' | 'เจ้าหน้าที่สายสนับสนุน';
  department: string;
  degreeRequired: string;
  hasLicenseRequired: boolean;
  vacancies: number;
  salary?: string;
  active: boolean;
  description?: string;
}

export interface TeacherApplication {
  _row?: number;
  appId: string; // e.g. "TRCT-T2570-001"
  createdAt: string;
  positionId: string;
  positionTitle: string;
  category: string;
  title: string;
  firstName: string;
  lastName: string;
  idCard: string;
  birthDate: string;
  age: number;
  gender: string;
  phone: string;
  email: string;
  lineId?: string;
  address: string;
  province?: string;
  educationLevel: string; // ปริญญาตรี, ปริญญาโท, ปริญญาเอก
  major: string;
  university: string;
  gpa: number;
  gradYear?: string;
  hasTeacherLicense: boolean;
  teacherLicenseNo?: string;
  experienceYears?: number;
  experienceDetail?: string;
  specialSkills?: string;
  photoUrl?: string;
  resumeUrl?: string;
  resumeName?: string;
  transcriptUrl?: string;
  transcriptName?: string;
  idCardDocUrl?: string;
  idCardDocName?: string;
  portfolioUrl?: string;
  portfolioName?: string;
  teacherLicenseDocUrl?: string;
  teacherLicenseDocName?: string;
  status: 'รอตรวจสอบเอกสาร' | 'ผ่านการคัดกรองคุณสมบัติ' | 'มีสิทธิ์สอบข้อเขียน/สอนสาธิต' | 'มีสิทธิ์สอบสัมภาษณ์' | 'ผ่านการคัดเลือก (ตัวจริง)' | 'สำรอง' | 'ไม่ผ่านการพิจารณา';
  notes?: string;
  channel?: 'LINE OA' | 'Facebook Messenger' | 'Web Direct' | string;
}
